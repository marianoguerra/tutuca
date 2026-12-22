// What a story is made of: where it starts, what is done to it (an Action) and what holds now
// (a Claim), as data. Nothing here holds a function: what needs one is named, and the Names of a
// book have it.
import { textOf } from "../node.js";
import { Path } from "../path.js";
import { infoOf } from "../record.js";
import { isSaid, quoted, shown, Within } from "../util/find.js";
import { nameOfAsk } from "./driver.js";
import { Transition } from "./host.js";
import { hydrate } from "./sync-plain.js";
import { sameData } from "./vocabulary.js";

// A value as plain data: a component with every field, and nothing said of which it is.
export const plainOf = (value) => {
	if (value === undefined) return null;
	if (value === null || typeof value !== "object") return value;
	if (Array.isArray(value)) return value.map(plainOf);
	const fields = infoOf(value)?.spec.fields;
	const plain = {};
	for (const key of Object.keys(fields ?? value)) plain[key] = plainOf(value[key]);
	return plain;
};

// Whether what is there says at least what is expected: every key expected of an object is
// there and says it, and a list says each of its items.
const hasAll = (held, expected) => {
	if (expected === null || typeof expected !== "object") return held === expected;
	if (held === null || typeof held !== "object") return false;
	if (Array.isArray(expected))
		return (
			Array.isArray(held) &&
			held.length === expected.length &&
			expected.every((item, i) => hasAll(held[i], item))
		);
	return Object.keys(expected).every(
		(key) => Object.hasOwn(held, key) && hasAll(held[key], expected[key]),
	);
};

// The functions of a book, each under a name: the only place a function is. What a story
// starts from (`starts`), what holds of a root (`checks`), what of a root two runs are
// compared by (`views`), the host's handlers (`on`), what makes the target a tree is shown on
// (`target`), and the scope its components are made in (`scope`). And `moves`: what can be
// done next that no move of `extra/moves` makes.
export class Names {
	constructor({
		starts = {},
		checks = {},
		views = {},
		moves = {},
		on = {},
		target = null,
		scope = null,
	} = {}) {
		this.starts = starts;
		this.checks = checks;
		this.views = views;
		this.moves = moves;
		this.on = on;
		this.target = target;
		this.scope = scope;
	}
	named(section, name) {
		if (!Object.hasOwn(this[section], name))
			throw new Error(`Nothing is named ${quoted(name)} among the ${section}`);
		return this[section][name];
	}
	has(section, name) {
		return Object.hasOwn(this[section], name);
	}
	// These and another's: what the other names is over what these do.
	merged(other) {
		return new Names({
			starts: { ...this.starts, ...other.starts },
			checks: { ...this.checks, ...other.checks },
			views: { ...this.views, ...other.views },
			moves: { ...this.moves, ...other.moves },
			on: { ...this.on, ...other.on },
			target: other.target ?? this.target,
			scope: other.scope ?? this.scope,
		});
	}
}

// Where a story starts: what gives the root. `uses()` is what it names, as `[section, name]`.
export class Start {
	make(_names, _values = {}) {
		throw new Error(`${this.constructor.name} doesn't say what it makes`);
	}
	uses() {
		return [];
	}
}

// A component of a spec of the scope, by its ref, made with values written as plain data.
export class Makes extends Start {
	constructor(spec, values = {}) {
		super();
		this.spec = spec;
		this.values = values;
	}
	make(names, values = {}) {
		if (names.scope === null)
			throw new Error(`No scope to make a ${this.spec} in: the names say none`);
		return names.scope.makeRef(this.spec, hydrate({ ...this.values, ...values }, names.scope));
	}
	toString() {
		return `a ${this.spec}`;
	}
}

// What a function the names have gives, from values.
export class NamedStart extends Start {
	constructor(name, values = {}) {
		super();
		this.name = name;
		this.values = values;
	}
	make(names, values = {}) {
		return names.named("starts", this.name)({ ...this.values, ...values });
	}
	uses() {
		return [["starts", this.name]];
	}
	toString() {
		return `the start ${quoted(this.name)}`;
	}
}

// A step of a story: something done to what it is about, or something expected of it.
// `perform` does it: it gives why it failed, or null. `needs` is the least level it runs at.
export class Act {
	get needs() {
		return "memory";
	}
	perform(_driver, _names) {
		throw new Error(`${this.constructor.name} doesn't say what it does`);
	}
	// The same act, with what it finds looked for inside what a locator finds. One that finds
	// nothing is itself.
	inside(_locator) {
		return this;
	}
	// Whether it only looks: what a claim does, and what holds only claims.
	get looks() {
		return false;
	}
	uses() {
		return [];
	}
}

// Something done. A subclass says what it does with a driver (`run`): one that can't be done
// throws, and that is why it failed.
export class Action extends Act {
	run(_driver, _names) {
		throw new Error(`${this.constructor.name} doesn't say what it does`);
	}
	perform(driver, names) {
		try {
			this.run(driver, names);
			return null;
		} catch (error) {
			return error.message;
		}
	}
}

// Something that holds now. A subclass says `check`: why it doesn't hold, or null. It changes
// nothing; one that throws couldn't be told either way, which is an error of its own.
export class Claim extends Act {
	check(_driver, _names, _step = null) {
		throw new Error(`${this.constructor.name} doesn't say what holds`);
	}
	get looks() {
		return true;
	}
	perform(driver, names) {
		return this.check(driver, names, null);
	}
	holds(driver, names, step = null) {
		return this.check(driver, names, step) === null;
	}
}

// The args of a message as they are said after its name: nothing, when it has none.
const argsSaid = (args) =>
	args === null || args === undefined || Object.keys(args).length === 0
		? ""
		: ` ${JSON.stringify(args)}`;

// A message from outside, at a path: the root's when none is given.
export class Sends extends Action {
	constructor(message, path = new Path()) {
		super();
		this.message = message;
		this.path = path;
	}
	run(driver) {
		driver.send(this.message, this.path);
	}
	toString() {
		return `sends ${this.message.name}${argsSaid(this.message.args)} at ${this.path}`;
	}
}

// A pure message applied to the component at a path.
export class Applies extends Action {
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
		return `applies ${this.messageName}${argsSaid(this.args)} at ${this.path}`;
	}
}

// An event on something shown, with what it carries.
export class Fires extends Action {
	constructor(locator, type, event = {}) {
		super();
		this.locator = locator;
		this.type = type;
		this.event = event;
	}
	get needs() {
		return "tree";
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

// The answer to an ask the driver holds: the ask by its name.
export class Answers extends Action {
	constructor(ask, outcome = "ok", value = null) {
		super();
		this.ask = nameOfAsk(ask);
		this.outcome = outcome;
		this.value = value;
	}
	run(driver) {
		driver.answer(this.ask, this.outcome, this.value);
	}
	toString() {
		const value = this.value instanceof Error ? this.value.message : JSON.stringify(this.value);
		return `answers ${this.ask}: ${this.outcome}${this.value === null ? "" : ` ${value}`}`;
	}
}

// Time passes.
export class Elapses extends Action {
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
	get needs() {
		return "tree";
	}
	get looks() {
		return this.acts.every((act) => act.looks);
	}
	perform(driver, names) {
		for (const act of this.acts) {
			const why = act.inside(this.locator).perform(driver, names);
			if (why !== null) return `${act}: ${why}`;
		}
		return null;
	}
	inside(locator) {
		return new Inside(new Within(locator, this.locator), this.acts);
	}
	uses() {
		return this.acts.flatMap((act) => act.uses());
	}
	toString() {
		return `in ${this.locator}: ${this.acts.join("; ")}`;
	}
}

// Expected: something is shown. One thing, or `count` of them; with a `text`, a `value` and
// `attrs` when they are said.
export class Shows extends Claim {
	constructor(locator, { text = null, value = null, attrs = {}, count = null } = {}) {
		super();
		this.locator = locator;
		this.text = text;
		this.value = value;
		this.attrs = attrs;
		this.count = count;
	}
	get needs() {
		return "tree";
	}
	check(driver) {
		let found;
		if (this.count === null) {
			found = this.locator.all(driver.tree);
			if (found.length === 0) return `Nothing shown is ${this.locator}`;
			if (found.length > 1) return `${found.length} things shown are ${this.locator}, not one`;
		} else {
			found = this.locator.all(driver.tree);
			if (found.length !== this.count) return `${found.length} are shown, not ${this.count}`;
		}
		for (const { node } of found) {
			if (this.text !== null && !isSaid(textOf(node), this.text))
				return `it shows ${quoted(shown(textOf(node)))}, not ${quoted(this.text)}`;
			const expected = this.value === null ? this.attrs : { ...this.attrs, value: this.value };
			for (const [name, value] of Object.entries(expected))
				if (!sameData(node.attrs[name] ?? null, value))
					return `its ${name} is ${quoted(node.attrs[name] ?? null)}, not ${quoted(value)}`;
		}
		return null;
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
export class ShowsNo extends Claim {
	constructor(locator) {
		super();
		this.locator = locator;
	}
	get needs() {
		return "tree";
	}
	check(driver) {
		const found = this.locator.all(driver.tree);
		return found.length > 0 ? `${found.length} shown` : null;
	}
	inside(locator) {
		return new ShowsNo(new Within(locator, this.locator));
	}
	toString() {
		return `doesn't show ${this.locator}`;
	}
}

// Expected: what is at a path says at least this, as plain data: the root's when no path is
// given. Of a component, its fields.
export class Has extends Claim {
	constructor(expected, path = new Path()) {
		super();
		this.expected = expected;
		this.path = path;
	}
	check(driver) {
		const held = plainOf(this.path.getIn(driver.root));
		return hasAll(held, this.expected)
			? null
			: `it has ${quoted(held)}, which doesn't say ${quoted(this.expected)}`;
	}
	toString() {
		return `has ${quoted(this.expected)}${this.path.isRoot ? "" : ` at ${this.path}`}`;
	}
}

// Expected: a query of the component at a path gives this, as plain data.
export class Queries extends Claim {
	constructor(queryName, expected, { path = new Path(), args = [] } = {}) {
		super();
		this.queryName = queryName;
		this.expected = expected;
		this.path = path;
		this.args = args;
	}
	check(driver) {
		const given = plainOf(driver.query(this.path, this.queryName, ...this.args));
		return sameData(given, this.expected)
			? null
			: `it gives ${quoted(given)}, not ${quoted(this.expected)}`;
	}
	toString() {
		const at = this.path.isRoot ? "" : ` at ${this.path}`;
		return `${this.queryName}${at} gives ${quoted(this.expected)}`;
	}
}

// Expected: something holds of the root, said in words: the names have the function, which
// is given the root and the driver, under `name` (the label, when no other is said).
export class Holds extends Claim {
	constructor(label, name = label) {
		super();
		this.label = label;
		this.name = name;
	}
	check(driver, names) {
		return names.named("checks", this.name)(driver.root, driver) === true
			? null
			: "it doesn't hold";
	}
	uses() {
		return [["checks", this.name]];
	}
	toString() {
		return `holds: ${this.label}`;
	}
}

// Expected of a step: something holds of what was before it, what was done, and what is
// after. It says nothing of a state alone, so it is only said in a rule.
export class Changes extends Claim {
	constructor(label, name = label) {
		super();
		this.label = label;
		this.name = name;
	}
	check(driver, names, step = null) {
		if (step === null) throw new Error(`${this} is said of a step: it goes in a rule`);
		// Before anything was done there is no step to say anything of.
		if (step.act === null) return null;
		const check = names.named("checks", this.name);
		return check(step.before, step.after, step.act, driver) === true ? null : "it doesn't hold";
	}
	uses() {
		return [["checks", this.name]];
	}
	toString() {
		return `each step: ${this.label}`;
	}
}

// Expected: a message reached the host: one of that name, with those args when it has any.
export class Receives extends Claim {
	constructor(message) {
		super();
		this.message = message;
	}
	check(driver) {
		const { name, args } = this.message;
		const named = driver.received.filter((received) => received.name === name);
		if (named.length === 0) {
			const got = driver.received.map((received) => received.name);
			return `the host got ${got.length === 0 ? "nothing" : got.join(", ")}`;
		}
		if (Object.keys(args).length > 0 && !named.some((received) => sameData(received.args, args)))
			return `the host got it with ${named.map((received) => quoted(received.args)).join(", ")}`;
		return null;
	}
	toString() {
		const args = Object.keys(this.message.args).length === 0 ? "" : ` ${quoted(this.message.args)}`;
		return `the host receives ${this.message.name}${args}`;
	}
}

// Expected: an ask waits for its answer, with those args when they are said.
export class Asks extends Claim {
	constructor(ask, args = null) {
		super();
		this.ask = nameOfAsk(ask);
		this.args = args;
	}
	check(driver) {
		const waiting = driver.asked.filter((asked) => asked.ask === this.ask);
		if (waiting.length === 0) {
			const others = driver.asked.map((asked) => asked.ask);
			return `${others.length === 0 ? "nothing" : others.join(", ")} is asked`;
		}
		if (this.args !== null && !waiting.some((asked) => sameData(asked.args, this.args)))
			return `it is asked with ${waiting.map((asked) => quoted(asked.args)).join(", ")}`;
		return null;
	}
	toString() {
		return `asks ${this.ask}${this.args === null ? "" : ` ${quoted(this.args)}`}`;
	}
}

// Expected: a message of a name was handled by a component: the one at a path, when one is
// said.
export class Arrives extends Claim {
	constructor(messageName, path = null) {
		super();
		this.messageName = messageName;
		this.path = path;
	}
	check(driver) {
		const handled = driver.records.filter(
			(record) =>
				record instanceof Transition && record.outcome === "handled" && record.to !== null,
		);
		const at = this.path === null ? null : String(this.path);
		if (
			handled.some(
				(record) => record.name === this.messageName && (at === null || String(record.to) === at),
			)
		)
			return null;
		const last = handled.slice(-3).map((record) => `${record.name} at ${record.to}`);
		return `what was handled last is ${last.length === 0 ? "nothing" : last.join(", ")}`;
	}
	toString() {
		return `${this.messageName} arrives${this.path === null ? "" : ` at ${this.path}`}`;
	}
}
