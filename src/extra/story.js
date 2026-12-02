import { textOf } from "../node.js";
import { Path } from "../path.js";
import { isSaid, quoted, shown, Within } from "../util/find.js";
import { Driver, nameOfAsk } from "./driver.js";

const isObject = (value) => value !== null && typeof value === "object";
// Whether two pieces of plain data say the same.
const sameData = (a, b) => {
	if (a === b) return true;
	if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
	const keys = Object.keys(a);
	return (
		keys.length === Object.keys(b).length &&
		keys.every((key) => Object.hasOwn(b, key) && sameData(a[key], b[key]))
	);
};

// Something done to what a story is about, or something expected of it: a step of a story.
// A subclass says what it does with a driver (`run`: what isn't as expected throws) and what
// it is called (`toString`).
export class Act {
	run(_driver) {
		throw new Error(`${this.constructor.name} doesn't say what it does`);
	}
	// The same act, with what it finds looked for inside what a locator finds. One that finds
	// nothing is itself.
	inside(_locator) {
		return this;
	}
}

// A message from outside, at a path: the root's when none is given.
export class Sends extends Act {
	constructor(message, path = new Path()) {
		super();
		this.message = message;
		this.path = path;
	}
	run(driver) {
		driver.send(this.message, this.path);
	}
	toString() {
		return `sends ${this.message.name} at ${this.path}`;
	}
}

// A pure message applied to the component at a path.
export class Applies extends Act {
	constructor(path, messageName, args = {}) {
		super();
		this.path = path;
		this.messageName = messageName;
		this.args = args;
	}
	run(driver) {
		driver.apply(this.path, this.messageName, this.args);
	}
	toString() {
		return `applies ${this.messageName} at ${this.path}`;
	}
}

// An event on something shown, with what it carries.
export class Fires extends Act {
	constructor(locator, type, event = {}) {
		super();
		this.locator = locator;
		this.type = type;
		this.event = event;
	}
	run(driver) {
		driver.fire(this.locator, this.type, this.event);
	}
	inside(locator) {
		return new Fires(new Within(locator, this.locator), this.type, this.event);
	}
	toString() {
		const carried = Object.keys(this.event).length === 0 ? "" : ` ${quoted(this.event)}`;
		return `fires ${this.type}${carried} on ${this.locator}`;
	}
}

// The answer to an ask the driver holds.
export class Answers extends Act {
	constructor(ask, outcome = "ok", value = undefined) {
		super();
		this.ask = ask;
		this.outcome = outcome;
		this.value = value;
	}
	run(driver) {
		driver.answer(this.ask, this.outcome, this.value);
	}
	toString() {
		return `answers ${nameOfAsk(this.ask)}: ${this.outcome}`;
	}
}

// Time passes.
export class Elapses extends Act {
	constructor(milliseconds) {
		super();
		this.milliseconds = milliseconds;
	}
	run(driver) {
		driver.elapse(this.milliseconds);
	}
	toString() {
		return `${this.milliseconds} ms pass`;
	}
}

// Acts, each with what it finds looked for inside what a locator finds.
export class Inside extends Act {
	constructor(locator, acts) {
		super();
		this.locator = locator;
		this.acts = acts;
	}
	run(driver) {
		for (const act of this.acts) {
			try {
				act.inside(this.locator).run(driver);
			} catch (error) {
				throw new Error(`${act}: ${error.message}`);
			}
		}
	}
	inside(locator) {
		return new Inside(new Within(locator, this.locator), this.acts);
	}
	toString() {
		return `in ${this.locator}: ${this.acts.join("; ")}`;
	}
}

// Expected: something is shown. One thing, or `count` of them; with a `text`, a `value` and
// `attrs` when they are said.
export class Shows extends Act {
	constructor(locator, { text = null, value = null, attrs = {}, count = null } = {}) {
		super();
		this.locator = locator;
		this.text = text;
		this.value = value;
		this.attrs = attrs;
		this.count = count;
	}
	run(driver) {
		const found =
			this.count === null ? [this.locator.one(driver.tree)] : this.locator.all(driver.tree);
		if (this.count !== null && found.length !== this.count)
			throw new Error(`${found.length} are shown, not ${this.count}`);
		for (const { node } of found) {
			if (this.text !== null && !isSaid(textOf(node), this.text))
				throw new Error(`it shows ${quoted(shown(textOf(node)))}, not ${quoted(this.text)}`);
			const expected = this.value === null ? this.attrs : { ...this.attrs, value: this.value };
			for (const [name, value] of Object.entries(expected))
				if (!sameData(node.attrs[name] ?? null, value))
					throw new Error(
						`its ${name} is ${quoted(node.attrs[name] ?? null)}, not ${quoted(value)}`,
					);
		}
	}
	inside(locator) {
		const { text, value, attrs, count } = this;
		return new Shows(new Within(locator, this.locator), { text, value, attrs, count });
	}
	toString() {
		const parts = [];
		if (this.count !== null) parts.push(`${this.count} of`);
		parts.push(`${this.locator}`);
		if (this.text !== null) parts.push(`with the text ${quoted(this.text)}`);
		if (this.value !== null) parts.push(`with the value ${quoted(this.value)}`);
		if (Object.keys(this.attrs).length > 0) parts.push(`with ${quoted(this.attrs)}`);
		return `shows ${parts.join(" ")}`;
	}
}

// Expected: nothing a locator finds is shown.
export class ShowsNo extends Act {
	constructor(locator) {
		super();
		this.locator = locator;
	}
	run(driver) {
		const found = this.locator.all(driver.tree);
		if (found.length > 0) throw new Error(`${found.length} shown`);
	}
	inside(locator) {
		return new ShowsNo(new Within(locator, this.locator));
	}
	toString() {
		return `doesn't show ${this.locator}`;
	}
}

// Expected: something holds of the root, said in words and as a function of it.
export class Holds extends Act {
	constructor(label, check) {
		super();
		this.label = label;
		this.check = check;
	}
	run(driver) {
		if (this.check(driver.root, driver) !== true) throw new Error("it doesn't hold");
	}
	toString() {
		return `holds: ${this.label}`;
	}
}

// Expected: a message reached the host: one of that name, with those args when it has any.
export class Receives extends Act {
	constructor(message) {
		super();
		this.message = message;
	}
	run(driver) {
		const { name, args } = this.message;
		const named = driver.received.filter((received) => received.name === name);
		if (named.length === 0) {
			const got = driver.received.map((received) => received.name);
			throw new Error(`the host got ${got.length === 0 ? "nothing" : got.join(", ")}`);
		}
		if (Object.keys(args).length > 0 && !named.some((received) => sameData(received.args, args)))
			throw new Error(
				`the host got it with ${named.map((received) => quoted(received.args)).join(", ")}`,
			);
	}
	toString() {
		const args = Object.keys(this.message.args).length === 0 ? "" : ` ${quoted(this.message.args)}`;
		return `the host receives ${this.message.name}${args}`;
	}
}

// Expected: an ask waits for its answer, with those args when they are said.
export class Asks extends Act {
	constructor(ask, args = null) {
		super();
		this.ask = ask;
		this.args = args;
	}
	run(driver) {
		const name = nameOfAsk(this.ask);
		const waiting = driver.asked.filter((asked) => asked.ask === name);
		if (waiting.length === 0) {
			const others = driver.asked.map((asked) => asked.ask);
			throw new Error(`${others.length === 0 ? "nothing" : others.join(", ")} is asked`);
		}
		if (this.args !== null && !waiting.some((asked) => sameData(asked.args, this.args)))
			throw new Error(`it is asked with ${waiting.map((asked) => quoted(asked.args)).join(", ")}`);
	}
	toString() {
		return `asks ${nameOfAsk(this.ask)}${this.args === null ? "" : ` ${quoted(this.args)}`}`;
	}
}

// What became of an act of a story: "ok", "failed" with why, or "skipped" because one before
// it failed. `act` is null for what was wrong before any act ran.
export class ActResult {
	constructor(act, number, outcome, why = "") {
		this.act = act;
		this.number = number;
		this.outcome = outcome;
		this.why = why;
	}
	toString() {
		const what = this.act === null ? "at the start" : `${this.number}. ${this.act}`;
		return this.why === "" ? `${what}: ${this.outcome}` : `${what}: ${this.outcome}: ${this.why}`;
	}
}

// A story, run: its driver as the run left it, and what became of each act.
export class StoryRun {
	constructor(story, driver, results) {
		this.story = story;
		this.driver = driver;
		this.results = results;
	}
	// The first that failed: null when none did.
	get failure() {
		return this.results.find((result) => result.outcome === "failed") ?? null;
	}
	get ok() {
		return this.failure === null;
	}
	toString() {
		return [this.story.fullTitle, ...this.results.map((result) => `  ${result}`)].join("\n");
	}
}

// Where something starts and what is done to it, as data: run in a test, and what a page
// that shows stories would show.
// - `make(values)` gives the root; `values` is what it starts with, which a run may give
//   others of.
// - `acts` are done in order. One that throws, or that leaves a problem (a task that failed,
//   something the checks found), fails, and those after it are skipped.
// - `target()` gives what shows it, with its views; `hold` is the asks its driver holds, and
//   `on` the host's handlers. What a story doesn't say is its book's.
export class Story {
	constructor(title, { make, acts = [], values = {}, target = null, hold = null, on = null } = {}) {
		if (typeof make !== "function") throw new TypeError(`${title}: a story says what it makes`);
		this.title = title;
		this.make = make;
		this.acts = acts;
		this.values = values;
		this.target = target;
		this.hold = hold;
		this.on = on;
		this.book = null; // The book it is in, said by the book.
	}
	get fullTitle() {
		return this.book === null ? this.title : `${this.book.title} › ${this.title}`;
	}
	// A driver of what it makes, before any act.
	start({ values = {}, target = null } = {}) {
		const makeTarget = target ?? this.target ?? this.book?.target ?? null;
		return new Driver(this.make({ ...this.values, ...values }), {
			target: makeTarget === null ? null : makeTarget(),
			hold: this.hold ?? this.book?.hold ?? [],
			on: this.on ?? this.book?.on ?? {},
		});
	}
	run(options = {}) {
		const driver = this.start(options);
		const results = [];
		const problemsFrom = (count) => driver.problems.slice(count).map(String).join("; ");
		let failed = problemsFrom(0) !== "";
		if (failed) results.push(new ActResult(null, 0, "failed", problemsFrom(0)));
		for (const [index, act] of this.acts.entries()) {
			const before = driver.problems.length;
			let why = "";
			if (!failed) {
				try {
					act.run(driver);
				} catch (error) {
					why = error.message;
				}
				why = [why, problemsFrom(before)].filter((part) => part !== "").join("; ");
			}
			const outcome = failed ? "skipped" : why === "" ? "ok" : "failed";
			results.push(new ActResult(act, index + 1, outcome, why));
			failed = failed || outcome === "failed";
		}
		return new StoryRun(this, driver, results);
	}
	// Runs it, and throws at the first act that failed, saying which and why.
	check(options = {}) {
		const run = this.run(options);
		if (!run.ok) throw new Error(`${this.fullTitle} › ${run.failure}`);
		return run;
	}
}

// Stories about the same thing, and what they share: what shows them, the asks their driver
// holds, the host's handlers.
export class Book {
	constructor(title, { stories = [], target = null, hold = [], on = {} } = {}) {
		this.title = title;
		this.target = target;
		this.hold = hold;
		this.on = on;
		this.stories = stories;
		for (const story of stories) story.book = this;
	}
	// Every story, run: throws at the first that fails.
	check(options = {}) {
		return this.stories.map((story) => story.check(options));
	}
}
