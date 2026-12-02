export class Task {
	constructor() {
		// The group of tasks it is in; null when it is in none.
		this.group = null;
	}
	get shouldRun() {
		return true;
	}
	run() {
		throw new Error(`${this.constructor.name} doesn't say what it does`);
	}
}

export class TaskQueue {
	constructor() {
		this.tasks = [];
	}
	get isEmpty() {
		return this.tasks.length === 0;
	}
	get size() {
		return this.tasks.length;
	}
	// Gives up everything that waits: the tasks there were.
	clear() {
		const dropped = this.tasks;
		this.tasks = [];
		return dropped;
	}
	enter(task) {
		return task.group === null || task.group.enter(task);
	}
	push(task) {
		if (!this.enter(task)) return false;
		this.tasks.push(task);
		return true;
	}
	runNow(task) {
		if (this.enter(task)) this.run(task);
	}
	step() {
		if (this.isEmpty) return false;
		this.run(this.tasks.shift());
		return true;
	}
	run(task) {
		const group = task.group;
		try {
			if (group?.isCancelled !== true && task.shouldRun) {
				task.run();
				group?.ran();
			}
		} finally {
			group?.leave();
		}
	}
}
