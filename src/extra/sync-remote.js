// An engine that sends each change's ops to a remote, which puts everyone's in one order.
import { Engine } from "./sync.js";
import { applyOps, OpConflictError, opFromData, SetOp } from "./sync-ops.js";

export class RemoteEngine extends Engine {
	constructor({
		transport,
		level = "shared",
		clientId = crypto.randomUUID(),
		later = (run) => queueMicrotask(run),
	}) {
		super("remote", level);
		this.transport = transport;
		this.clientId = clientId;
		this.later = later;
		this.link = null;
		this.unsubscribe = null;
		this.acked = 0; // The last version the remote confirmed.
		this.copy = null; // What the remote has at acked, with the batch in flight applied.
		this.inflight = null; // The batch pushed and not confirmed yet.
		this.pending = []; // The ops of the changes since the last push.
		this.seq = 0;
		this.isFlushAsked = false;
		this.isResyncing = false; // What arrives meanwhile is held, and nothing is pushed.
		this.held = []; // What arrived during a resync, or between load and attach.
	}
	async load() {
		// Subscribed before loading, so nothing sent meanwhile is missed: attach goes over it.
		this.unsubscribe = this.transport.subscribe((message) => this.receive(message));
		let stored;
		try {
			stored = await this.transport.load();
		} catch (error) {
			this.unsubscribe();
			this.unsubscribe = null;
			this.held = [];
			throw error;
		}
		if (stored === null) return null;
		this.acked = stored.version;
		this.copy = structuredClone(stored.value);
		return stored.value;
	}
	attach(link) {
		this.link = link;
		this.unsubscribe ??= this.transport.subscribe((message) => this.receive(message));
		// Nothing kept there yet: the remote starts from this root.
		if (this.copy === null) this.pushRoot();
		for (const message of this.held.splice(0)) this.receive(message);
	}
	prepare(change) {
		return change.opsAt(this.link.plain);
	}
	commit(_change, ops) {
		if (ops.length === 0) return;
		this.pending.push(...ops);
		this.askFlush();
	}
	// Pushes what waited. With a batch not confirmed yet, or a resync going on, it can't be: it
	// is given up, and said so.
	detach() {
		this.flush();
		const dropped = this.pending.splice(0).map((op) => op.toData());
		if (dropped.length > 0) this.link?.rejected(dropped);
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.held = [];
		this.isResyncing = false;
		this.link = null;
	}
	askFlush() {
		if (this.isFlushAsked) return;
		this.isFlushAsked = true;
		// One batch for all the changes made together.
		this.later(() => this.flush());
	}
	pushRoot() {
		this.pending = [new SetOp([], this.link.project())];
		this.askFlush();
	}
	flush() {
		this.isFlushAsked = false;
		if (this.link === null || this.inflight !== null || this.isResyncing) return;
		if (this.pending.length === 0) return;
		let ops = this.pending;
		this.pending = [];
		try {
			this.copy = applyOps(structuredClone(this.copy), ops);
		} catch (error) {
			if (!(error instanceof OpConflictError)) throw error;
			// The copy isn't what the ops were made against: it becomes what the root is.
			ops = [new SetOp([], this.link.project())];
			this.copy = structuredClone(ops[0].value);
		}
		const { clientId, acked } = this;
		this.inflight = { clientId, seq: ++this.seq, base: acked, ops: ops.map((op) => op.toData()) };
		this.transport.push(this.inflight);
	}
	// Takes what the remote has. What it didn't confirm is given up: what came first won.
	// Detached meanwhile, it is given up.
	resync() {
		this.isResyncing = true;
		const discarded = [...(this.inflight?.ops ?? [])];
		this.inflight = null;
		// What is left of one that failed, loading or taking what was loaded: it is over, and said.
		const failed = (error) => {
			this.held = [];
			this.link?.failed(error);
		};
		Promise.resolve()
			.then(() => this.transport.load())
			.then(
				(stored) => {
					if (!this.isResyncing) return;
					this.isResyncing = false;
					try {
						this.resynced(stored, discarded);
					} catch (error) {
						failed(error);
					}
				},
				(error) => {
					if (!this.isResyncing) return;
					this.isResyncing = false;
					failed(error);
				},
			);
	}
	resynced(stored, discarded) {
		discarded.push(...this.pending.map((op) => op.toData()));
		this.pending = [];
		if (discarded.length > 0) this.link.rejected(discarded);
		this.acked = stored?.version ?? 0;
		this.copy = stored === null ? null : structuredClone(stored.value);
		if (this.copy === null) this.pushRoot();
		else this.link.applyPlain(this.copy);
		for (const message of this.held.splice(0)) this.receive(message);
		this.askFlush();
	}
	receive(message) {
		if (this.link === null || this.isResyncing) {
			if (this.unsubscribe !== null) this.held.push(message);
			return;
		}
		const isOurs = message.clientId === this.clientId && message.seq === this.inflight?.seq;
		if (message.type === "reject") {
			if (isOurs) this.resync();
			return;
		}
		if (message.version <= this.acked) return; // Seen already, or in what a resync loaded.
		const isNext = message.version === this.acked + 1;
		if (isOurs && isNext) {
			this.acked = message.version;
			this.inflight = null;
			this.askFlush();
			return;
		}
		// A gap, or a change that got in before ours: the remote will refuse ours, made against
		// what was there before it.
		if (!isNext || this.inflight !== null || this.pending.length > 0) {
			this.resync();
			return;
		}
		this.acked = message.version;
		try {
			const ops = message.ops.map(opFromData);
			this.copy = applyOps(this.copy, ops);
			this.link.applyOps(ops);
		} catch (error) {
			this.link.failed(error);
			this.resync();
		}
	}
}

// The remote's side: what it keeps and its version. It applies the batches made against that
// version and refuses the rest.
export class Relay {
	constructor({ version = 0, value = null, save = () => {} } = {}) {
		this.version = version;
		this.value = value;
		this.save = save;
	}
	load() {
		return this.value === null
			? null
			: structuredClone({ version: this.version, value: this.value });
	}
	// What to send every subscriber for a batch.
	receive(batch) {
		const { clientId, seq, ops } = batch;
		const reject = { type: "reject", clientId, seq };
		if (batch.base !== this.version || !Array.isArray(ops)) return reject;
		try {
			this.value = applyOps(structuredClone(this.value), ops.map(opFromData));
		} catch (error) {
			if (error instanceof OpConflictError) return reject;
			throw error;
		}
		this.version++;
		this.save(structuredClone({ version: this.version, value: this.value }));
		return { type: "batch", clientId, seq, version: this.version, ops };
	}
}

export class MemoryTransport {
	constructor(remote) {
		this.remote = remote;
	}
	push(batch) {
		const { relay, subscribers, later } = this.remote;
		later(() => {
			const message = relay.receive(structuredClone(batch));
			for (const callback of [...subscribers]) callback(structuredClone(message));
		});
	}
	subscribe(callback) {
		this.remote.subscribers.add(callback);
		return () => {
			this.remote.subscribers.delete(callback);
		};
	}
	load() {
		return Promise.resolve(this.remote.relay.load());
	}
}

// One relay in this very process, and a transport to it for each client.
export class MemoryRemote {
	constructor({ later = (run) => queueMicrotask(run), ...options } = {}) {
		this.relay = new Relay(options);
		this.subscribers = new Set();
		this.later = later;
	}
	connect() {
		return new MemoryTransport(this);
	}
}
