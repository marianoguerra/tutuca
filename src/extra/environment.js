// What a run is given to be shown on, as one level: each has all the one before it has, and
// what is done or expected says the least it needs. Nothing is imported here: a window and a
// page are given by whoever has them.
export const LEVELS = ["memory", "tree", "dom", "browser"];

// Whether a level has all that another needs.
export const reaches = (level, needed) => {
	for (const one of [level, needed]) if (!LEVELS.includes(one)) throw new Error(`No level ${one}`);
	return LEVELS.indexOf(level) >= LEVELS.indexOf(needed);
};

// Where a root is shown while it is driven. A subclass says its `level` and gives a `target()`
// for each run: a new one each time, so that no run sees what another showed.
export class Environment {
	get level() {
		throw new Error(`${this.constructor.name} doesn't say its level`);
	}
	target() {
		return null;
	}
	toString() {
		return this.level;
	}
}

// Nothing is shown: state, messages, queries, asks and time.
export class Memory extends Environment {
	get level() {
		return "memory";
	}
}

// A tree is shown, on a target that takes no page: `makeTarget()` gives it, with its views.
export class Tree extends Environment {
	constructor(makeTarget) {
		super();
		if (typeof makeTarget !== "function")
			throw new TypeError("A Tree is given what makes its target");
		this.makeTarget = makeTarget;
	}
	get level() {
		return "tree";
	}
	target() {
		return this.makeTarget();
	}
}

// A page is shown, in a window that is given (jsdom's, happy-dom's): `makeTarget(window)`
// gives a target on it.
export class Dom extends Environment {
	constructor(window, makeTarget) {
		super();
		if (typeof makeTarget !== "function")
			throw new TypeError("A Dom is given what makes its target");
		this.window = window;
		this.makeTarget = makeTarget;
	}
	get level() {
		return "dom";
	}
	target() {
		return this.makeTarget(this.window);
	}
}

// A page of a browser, which is given with its window: what is laid out and drawn.
export class Browser extends Dom {
	constructor(page, window, makeTarget) {
		super(window, makeTarget);
		this.page = page;
	}
	get level() {
		return "browser";
	}
}
