export class Watcher {
	settled(_group) {}
	// Whether a telling of it now waits to be read: no more are asked for until it has been.
	progressed(_group) {
		return false;
	}
}

export class TaskGroup {
	constructor(outer = null, watcher = null) {
		this.outer = outer;
		this.watcher = watcher;
		this.id = null; // Given by the TaskGroups it was opened in; null for one nobody refers to.
		this.registry = null;
		this.timeout = null;
		this.stopWaiting = null;
		this.children = new Set();
		this.asks = new Set();
		this.open = 0; // What is left of it: tasks waiting or running, asks waiting, groups inside it.
		this.tasks = 0; // The tasks there were in it and in the groups inside it.
		this.cancelled = null; // Why it was given up, "cancelled" or "timeout"; null when it wasn't.
		this.isRegistered = false;
		this.isDone = false;
		this.isProgressQueued = false;
	}
	get isCancelled() {
		for (let group = this; group !== null; group = group.outer)
			if (group.cancelled !== null) return true;
		return false;
	}
	get outcome() {
		return this.cancelled ?? "ok";
	}
	settledReport() {
		return { id: this.id, outcome: this.outcome, tasks: this.tasks };
	}
	progressReport() {
		return { id: this.id, tasks: this.tasks, open: this.open };
	}
	enter(task) {
		if (this.isDone) {
			task.group = null;
			return true;
		}
		if (this.isCancelled) return false;
		if (!this.isRegistered) this.register();
		this.open++;
		for (let group = this; group !== null; group = group.outer) group.tasks++;
		return true;
	}
	register() {
		this.isRegistered = true;
		if (this.outer !== null) {
			this.outer.open++;
			this.outer.children.add(this);
		}
		this.registry?.started(this);
	}
	leave() {
		this.open--;
		if (this.open === 0) this.settle();
	}
	ran() {
		for (let group = this; group !== null; group = group.outer) {
			if (group.watcher === null || group.isProgressQueued || group.isDone) continue;
			group.isProgressQueued = group.watcher.progressed(group);
		}
	}
	hold(ask) {
		this.asks.add(ask);
		this.open++;
	}
	letGo(ask) {
		if (this.asks.delete(ask)) this.leave();
	}
	settle() {
		this.isDone = true;
		this.stopWaiting?.();
		this.registry?.ended(this);
		this.watcher?.settled(this); // What the watcher pushes is in the outer group, which is released only after.
		if (this.outer !== null) {
			this.outer.children.delete(this);
			this.outer.leave();
		}
	}
	cancel(outcome = "cancelled") {
		if (this.isDone || this.cancelled !== null) return false;
		this.cancelled = outcome;
		for (const child of [...this.children]) child.cancel(outcome);
		for (const ask of [...this.asks]) ask.settle("cancelled");
		return true;
	}
}

export class TaskGroups {
	constructor(session, wait = null) {
		this.session = session;
		this.wait = wait;
		this.serial = 0;
		this.byId = new Map();
	}
	open(outer, watcher, timeout = null) {
		if (timeout !== null && this.wait === null)
			throw new Error("A task group has a time limit, and this host can't wait");
		const group = new TaskGroup(outer, watcher);
		this.serial++;
		group.id = `${this.session}:${this.serial}`;
		group.registry = this;
		group.timeout = timeout;
		return group;
	}
	started(group) {
		this.byId.set(group.id, group);
		if (group.timeout !== null)
			group.stopWaiting = this.wait(group.timeout, () => {
				group.cancel("timeout");
			});
	}
	ended(group) {
		this.byId.delete(group.id);
	}
	cancel(id, outcome = "cancelled") {
		return this.byId.get(id)?.cancel(outcome) ?? false;
	}
}
