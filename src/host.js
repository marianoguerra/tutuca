import { componentPathAt } from "./deliver.js";
import { TaskQueue } from "./queue.js";
import { State } from "./state.js";
import { TaskGroups, Watcher } from "./task-group.js";
import { SendTask } from "./tasks.js";

export class HostWatcher extends Watcher {
	constructor(settled = null, progress = null) {
		super();
		this.onSettled = settled;
		this.onProgress = progress;
	}
	settled(group) {
		this.onSettled?.(group.settledReport());
	}
	progressed(group) {
		this.onProgress?.(group.progressReport());
		return false;
	}
}

export class Host {
	constructor(
		root,
		{
			on = {},
			requestTurn = null,
			clock = () => performance.now(),
			budget = Number.POSITIVE_INFINITY,
			wait = null,
			now = () => Date.now(),
			uuid = () => crypto.randomUUID(),
			random = () => Math.random(),
			// What its groups' ids start with: an id as any other, so a host given its own is the same every run.
			session = uuid(),
		} = {},
	) {
		this.state = new State(root);
		this.queue = new TaskQueue();
		this.on = on;
		this.requestTurn = requestTurn;
		this.clock = clock;
		this.budget = budget;
		this.wait = wait;
		// What a handler reads of the world through its context: given, so a test gives its own.
		this.now = now;
		this.uuid = uuid;
		this.random = random;
		this.isStopped = false;
		this.asks = new Set(); // The asks waiting for their answer: PendingAsks.
		this.groups = new TaskGroups(session, wait); // The groups of tasks someone watches, by id. An id of another session names none.
		this.isTurnRequested = false;
		this.isInTurn = false;
		this.afterTurnCallbacks = new Set();
	}
	get root() {
		return this.state.get();
	}
	push(task) {
		if (this.isStopped) return false;
		const isQueued = this.queue.push(task);
		this.requestTurnIfNeeded();
		return isQueued;
	}
	step() {
		return this.queue.step();
	}
	turn() {
		if (this.isStopped) return;
		const start = this.clock();
		// What a task pushes while the turn goes on may run in this very turn: no need to ask
		// for another until it is over and something is left. The budget ends a turn only
		// between a task from outside and the next: what one caused is never left for later.
		this.isInTurn = true;
		try {
			while (this.step() && (this.queue.hasCaused || this.clock() - start < this.budget));
		} finally {
			this.isInTurn = false;
			this.endTurn();
		}
	}
	// What was done is shown and what waits has its turn asked for, also when a task threw: one
	// that fails doesn't hold up the others.
	endTurn() {
		try {
			this.callAfterTurn();
		} finally {
			this.requestTurnIfNeeded();
		}
	}
	requestTurnIfNeeded() {
		if (this.requestTurn === null || this.isTurnRequested || this.isInTurn) return;
		if (this.isStopped) return;
		if (this.queue.isEmpty) return;
		this.isTurnRequested = true;
		this.requestTurn(() => {
			this.isTurnRequested = false;
			this.turn();
		});
	}
	afterTurn(callback) {
		this.afterTurnCallbacks.add(callback);
		return () => {
			this.afterTurnCallbacks.delete(callback);
		};
	}
	callAfterTurn() {
		for (const callback of [...this.afterTurnCallbacks]) callback(this.root);
	}
	send(path, message, { settled = null, progress = null, timeout = null } = {}) {
		if (this.isStopped) return null;
		const task = new SendTask(this, path, message, this);
		if (settled !== null || progress !== null || timeout !== null)
			task.group = this.groups.open(null, new HostWatcher(settled, progress), timeout);
		this.push(task);
		return task.group?.id ?? null;
	}
	arrive(path, message) {
		if (this.isStopped) return;
		const componentPath = componentPathAt(this.root, path);
		// The event and all it caused, now: what is shown after it, and the next event, see it
		// done. What waited before it still waits.
		const wasInTurn = this.isInTurn;
		this.isInTurn = true;
		try {
			this.queue.runNow(new SendTask(this, componentPath, message, this));
			this.queue.runCaused();
		} finally {
			this.isInTurn = wasInTurn;
			this.endTurn();
		}
	}
	change(change) {
		if (this.isStopped) return;
		this.state.update(change);
		if (!this.isInTurn) this.callAfterTurn();
	}
	receive(message) {
		if (!Object.hasOwn(this.on, message.name)) return false;
		this.on[message.name](message.args);
		return true;
	}
	cancelGroup(id) {
		return this.groups.cancel(id);
	}
	// The end of it: what waits is given up, whoever answers an ask is told it is no longer
	// wanted, and nothing runs or is taken from then on. The root stays as it is.
	stop() {
		if (this.isStopped) return;
		this.isStopped = true;
		this.queue.clear();
		for (const group of [...this.groups.byId.values()]) {
			group.cancel();
			group.stopWaiting?.();
		}
		for (const pending of [...this.asks]) pending.settle("cancelled");
	}
}
