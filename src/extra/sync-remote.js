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
		// "detached"; "live", told of changes and hearing the remote; or "resyncing", loading what
		// the remote has: what arrives meanwhile is held, and nothing is pushed.
		this.state = "detached";
		this.resyncs = 0; // How many were started: one given up knows it by this.
		// Whether messages may have been missed, or changes made with nobody told: it says so from
		// a detach, or a connection lost, until a resync has looked.
		this.isAway = false;
		this.held = []; // What arrived during a resync, or between load and attach.
	}
	get isResyncing() {
		return this.state === "resyncing";
	}
	async load() {
		// Subscribed before loading, so nothing sent meanwhile is missed: attach goes over it.
		this.unsubscribe ??= this.transport.subscribe((message) => this.receive(message));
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
		// What it had when it was detached is what tells what changed since: attach looks.
		if (this.isAway) return stored.value;
		this.acked = stored.version;
		this.copy = structuredClone(stored.value);
		return stored.value;
	}
	attach(link) {
		this.link = link;
		this.unsubscribe ??= this.transport.subscribe((message) => this.receive(message));
		this.state = "live";
		if (this.isAway) {
			this.resync();
			return;
		}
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
		if (!this.isAway) this.flush();
		const dropped = this.pending.splice(0).map((op) => op.toData());
		if (dropped.length > 0) this.link?.rejected(dropped);
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.held = [];
		this.state = "detached";
		this.isAway = true;
		this.link = null;
	}
	// For a transport that lost its connection and has it again: what was sent, or its answer, may
	// be lost. What changed here goes on, unless the remote took something else meanwhile.
	reconnected() {
		this.isAway = true;
		if (this.state !== "detached") this.resync();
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
		if (this.state !== "live") return;
		if (this.isAway) {
			this.resync();
			return;
		}
		if (this.inflight !== null) return;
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
		try {
			this.transport.push(this.inflight);
		} catch (error) {
			// Whether it got there isn't known: the next change, or message, looks.
			this.isAway = true;
			this.link.failed(error);
		}
	}
	// Loads what the remote has, and goes on from it. Detached meanwhile, or started again, it is
	// given up. One that can't load leaves the engine away: the next change, or message, tries again.
	resync() {
		this.state = "resyncing";
		this.resyncs += 1;
		const { resyncs } = this;
		const isOver = () => this.state !== "resyncing" || this.resyncs !== resyncs;
		Promise.resolve()
			.then(() => this.transport.load())
			.then(
				(stored) => {
					if (isOver()) return;
					this.state = "live";
					try {
						this.resynced(stored);
					} catch (error) {
						this.held = [];
						this.link?.failed(error);
					}
				},
				(error) => {
					if (isOver()) return;
					this.state = "live";
					this.held = [];
					this.isAway = true;
					this.link.failed(error);
				},
			);
	}
	// Whether the remote took nothing but what this engine sent: what it has is what it had, or
	// that with the batch in flight.
	hasOnlyOurs({ version, value }) {
		if (version === this.acked) return true;
		const isNext = this.inflight !== null && version === this.acked + 1;
		return isNext && this.link.diff(this.copy, value).length === 0;
	}
	// What changed here and the remote doesn't have, when it took something else: what waited for
	// it, and what changed while nobody told this engine.
	lost(stored, isAway) {
		const inflight = this.inflight?.ops ?? [];
		if (!isAway) return [...inflight, ...this.pending.map((op) => op.toData())];
		const here = this.link.project();
		if (this.copy === null || this.link.diff(stored.value, here).length === 0) return [];
		return [...inflight, ...this.link.diff(this.copy, here).map((op) => op.toData())];
	}
	// The remote's is taken, and what it didn't confirm is given up: what came first won. After
	// being away, when nobody else came first, what changed here is sent instead.
	resynced(stored) {
		const { isAway } = this;
		const goesOn = isAway && stored !== null && this.hasOnlyOurs(stored);
		const lost = stored === null || goesOn ? [] : this.lost(stored, isAway);
		this.isAway = false;
		this.inflight = null;
		this.pending = [];
		this.acked = stored?.version ?? 0;
		this.copy = stored === null ? null : structuredClone(stored.value);
		if (lost.length > 0) this.link.rejected(lost);
		if (stored === null) this.pushRoot();
		else if (goesOn) this.pending = this.link.diff(this.copy, this.link.project());
		else this.link.applyPlain(this.copy);
		for (const message of this.held.splice(0)) this.receive(message);
		this.askFlush();
	}
	receive(message) {
		if (this.state !== "live") {
			if (this.unsubscribe !== null) this.held.push(message);
			return;
		}
		if (this.isAway) {
			this.resync();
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
		const { acked, copy } = this;
		try {
			const ops = message.ops.map(opFromData);
			this.copy = applyOps(structuredClone(copy), ops);
			this.acked = message.version;
			this.link.applyOps(ops);
		} catch (error) {
			// Not taken: a resync that fails too must not take the root for what is there.
			this.acked = acked;
			this.copy = copy;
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
