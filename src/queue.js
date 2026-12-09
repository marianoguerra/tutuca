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

// Tasks wait in two lines. What a task pushes as it runs, it caused: it goes in `caused`, and
// runs before anything in `tasks`, what came from outside. So a task and all it causes run
// one after the other, and nothing that waited meanwhile comes between them: the next task
// from outside sees them all done. In each line, first in is first out.
export class TaskQueue {
	constructor() {
		this.tasks = []; // What came from outside, waiting.
		this.caused = []; // What the tasks that ran caused, still to run.
		this.depth = 0; // How many tasks are running now: more than one when one runs another now.
	}
	get isEmpty() {
		return this.caused.length === 0 && this.tasks.length === 0;
	}
	get size() {
		return this.caused.length + this.tasks.length;
	}
	// Whether something a task caused is still to run: the task it came from isn't done.
	get hasCaused() {
		return this.caused.length > 0;
	}
	// Gives up everything that waits: the tasks there were, what was caused first.
	clear() {
		const dropped = [...this.caused, ...this.tasks];
		this.caused = [];
		this.tasks = [];
		return dropped;
	}
	enter(task) {
		return task.group === null || task.group.enter(task);
	}
	push(task) {
		if (!this.enter(task)) return false;
		(this.depth > 0 ? this.caused : this.tasks).push(task);
		return true;
	}
	runNow(task) {
		if (this.enter(task)) this.run(task);
	}
	step() {
		if (this.isEmpty) return false;
		this.run(this.hasCaused ? this.caused.shift() : this.tasks.shift());
		return true;
	}
	// Runs what was caused until nothing is left of it; returns how many ran.
	runCaused() {
		let ran = 0;
		while (this.hasCaused) {
			this.step();
			ran += 1;
		}
		return ran;
	}
	run(task) {
		const group = task.group;
		this.depth += 1;
		try {
			if (group?.isCancelled !== true && task.shouldRun) {
				task.run();
				group?.ran();
			}
		} finally {
			group?.leave();
			this.depth -= 1;
		}
	}
}
