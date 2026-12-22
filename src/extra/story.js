// Stories: where something starts and what is done to it and expected of it, as data. An act
// is something done (an Action) or something that holds now (a Claim); a Rule is what holds
// over a whole run. They are run on a Driver, by a Session, which a written story, an
// exploration and a replay all are. Nothing here holds a function: what needs one is named,
// and the Names of a book have it.
import { Message } from "../message.js";
import { textOf } from "../node.js";
import { EntryStep, FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { infoOf } from "../record.js";
import { Drag } from "../target.js";
import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	isSaid,
	Locator,
	Nth,
	quoted,
	shown,
	Within,
} from "../util/find.js";
import { Driver, nameOfAsk } from "./driver.js";
import { Memory, reaches, Tree } from "./environment.js";
import { Transition } from "./host.js";
import { NumberType, StringType } from "./schema.js";
import { hydrate } from "./sync-plain.js";
import { DATA, isA, Kind, listOf, orNull, sameData } from "./vocabulary.js";

const TEXT = new StringType();
const NUMBER = new NumberType();

// A value as plain data: a component with every field, and nothing said of which it is.
const plainOf = (value) => {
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

// What holds over a whole run. `start(stage)` gives what follows one run: a monitor, with
// `after(step)` for the start (`step.act` is null) and each thing done, and `end()`. Each
// gives why the rule is broken, or null. One whose `end` lets time pass says `passesTime`: it is
// asked after the others. One that drives something of its own says `stop()`. `state` is what the monitor remembers, as plain
// data: two runs at the same state of the driver are at the same place only when their
// monitors remember the same.
export class Rule {
	start(_stage) {
		throw new Error(`${this.constructor.name} doesn't say what it follows`);
	}
	uses() {
		return [];
	}
}

// A claim as a rule judges it: what needs more than the run has says nothing.
const judged = (claim, { driver, names }, step) =>
	reaches(driver.level, claim.needs) ? claim.check(driver, names, step) : null;
const holdsNow = (claim, stage, step) =>
	reaches(stage.driver.level, claim.needs) && claim.check(stage.driver, stage.names, step) === null;

// A claim holds at the start and after everything done.
export class Always extends Rule {
	constructor(claim) {
		super();
		this.claim = claim;
	}
	start(stage) {
		return { state: null, after: (step) => judged(this.claim, stage, step), end: () => null };
	}
	uses() {
		return this.claim.uses();
	}
	toString() {
		return `always ${this.claim}`;
	}
}

// A claim never holds.
export class Never extends Rule {
	constructor(claim) {
		super();
		this.claim = claim;
	}
	start(stage) {
		const after = (step) => (holdsNow(this.claim, stage, step) ? "it does" : null);
		return { state: null, after, end: () => null };
	}
	uses() {
		return this.claim.uses();
	}
	toString() {
		return `never ${this.claim}`;
	}
}

// Once one claim holds, another comes to: within `{ steps }` things done that changed
// something, or `{ ms }` of the driver's clock, when `within` says one. With none, it is
// judged at the end, once what waits for time has run. A run that ends before its deadline is
// judged as if that time had passed; none is at its end while an ask waits, whose answer nobody
// said.
export class LeadsTo extends Rule {
	constructor(from, to, within = null) {
		super();
		this.from = from;
		this.to = to;
		this.within = within;
	}
	start(stage) {
		const { driver } = stage;
		const { steps: mostSteps = null, ms: mostTime = null } = this.within ?? {};
		// What is said of a step is judged only after one, and not as time passes.
		const isOfStep = (claim) => claim instanceof Changes;
		let late = null; // Why it is broken, when time passing within a step told it.
		// While it waits: how many steps ago, or when, `from` held, as its deadline is said in.
		// With none it only says that it waits, so that waiting longer is no other state.
		const waiting = () => {
			if (mostSteps !== null) return { steps: 0 };
			return mostTime !== null ? { since: driver.seeded.now() } : {};
		};
		const elapsed = () => driver.seeded.now() - monitor.state.since;
		const isLate = () => mostTime !== null && monitor.state !== null && elapsed() > mostTime;
		// As time passes: a claim that holds for a while in the middle of a step is seen, and so
		// is one that comes to hold too late.
		const look = () => {
			if (late !== null || isOfStep(this.to)) return;
			if (isLate()) {
				const did = holdsNow(this.to, stage, null);
				late = did ? `it did only ${elapsed()} ms later` : `${elapsed()} ms later it hasn't`;
				return;
			}
			if (monitor.state === null && mostTime !== null && !isOfStep(this.from))
				if (holdsNow(this.from, stage, null)) monitor.state = waiting();
			if (monitor.state !== null && holdsNow(this.to, stage, null)) monitor.state = null;
		};
		const isMet = () => monitor.state === null || holdsNow(this.to, stage, null);
		const monitor = {
			state: null,
			passesTime: true,
			after: (step) => {
				if (late !== null) return late;
				if (monitor.state?.steps !== undefined && step.changed) monitor.state.steps += 1;
				if (monitor.state === null && holdsNow(this.from, stage, step)) monitor.state = waiting();
				if (monitor.state === null) return null;
				if (holdsNow(this.to, stage, step) && (isOfStep(this.to) || !isLate())) {
					monitor.state = null;
					return null;
				}
				if (mostSteps !== null && monitor.state.steps >= mostSteps)
					return `${monitor.state.steps} steps later it hasn't`;
				if (mostTime !== null && elapsed() >= mostTime) return `${elapsed()} ms later it hasn't`;
				return null;
			},
			end: () => {
				if (late !== null || monitor.state === null) return late;
				const until = mostTime === null ? Infinity : monitor.state.since + mostTime;
				// What waits for time runs, the earliest first: a bound keeps what waits again from
				// going on for ever.
				for (let turns = 0; driver.timers.length > 0 && turns < 100; turns += 1) {
					const next = Math.min(...driver.timers.map((timer) => timer.due));
					if (next > until) break;
					driver.elapse(Math.max(0, next - driver.seeded.now()));
					if (isMet()) return null;
				}
				if (isMet() || driver.asked.length > 0) return null;
				return mostTime === null ? "it never did" : `${mostTime} ms later it hasn't`;
			},
			stop: driver.onTime(look),
		};
		return monitor;
	}
	uses() {
		return [...this.from.uses(), ...this.to.uses()];
	}
	toString() {
		const within =
			this.within === null
				? ""
				: this.within.steps !== undefined
					? ` within ${this.within.steps} steps`
					: ` within ${this.within.ms} ms`;
		return `${this.from} leads to ${this.to}${within}`;
	}
}

// A claim holds only once another has held.
export class OnlyAfter extends Rule {
	constructor(claim, earlier) {
		super();
		this.claim = claim;
		this.earlier = earlier;
	}
	start(stage) {
		const monitor = {
			state: false, // Whether `earlier` has held.
			after: (step) => {
				if (!monitor.state && holdsNow(this.earlier, stage, step)) monitor.state = true;
				return !monitor.state && holdsNow(this.claim, stage, step)
					? "nothing came before it"
					: null;
			},
			end: () => null,
		};
		return monitor;
	}
	uses() {
		return [...this.claim.uses(), ...this.earlier.uses()];
	}
	toString() {
		return `${this.claim} only after ${this.earlier}`;
	}
}

// From wherever a run gets to, something that can be done leads to where a claim holds. One
// run says nothing of it: it is judged by what explores (`extra/explore`).
export class CanAlways extends Rule {
	constructor(claim) {
		super();
		this.claim = claim;
	}
	start() {
		return { state: null, after: () => null, end: () => null };
	}
	uses() {
		return this.claim.uses();
	}
	toString() {
		return `can always get to: ${this.claim}`;
	}
}

// What is done here, done to another too, leaves both the same: the other starts from
// `other` (from the same as this one when it is null: then the rule is that the same done
// twice gives the same). They are compared by the view the names have under `view`, a function
// of the root and the driver, or as plain data when it is null.
export class Agrees extends Rule {
	constructor(other = null, view = null) {
		super();
		this.other = other;
		this.view = view;
	}
	start(stage) {
		const other = stage.open(this.other ?? stage.start);
		const viewOf = (driver) =>
			this.view === null
				? JSON.parse(driver.signature()).root
				: plainOf(stage.names.named("views", this.view)(driver.root, driver));
		return {
			state: null,
			after: (step) => {
				if (step.act !== null) step.act.perform(other, stage.names);
				const [here, there] = [viewOf(stage.driver), viewOf(other)];
				return sameData(here, there) ? null : `here it is ${quoted(here)}, there ${quoted(there)}`;
			},
			end: () => null,
			stop: () => other.stop(),
		};
	}
	uses() {
		return [...(this.other?.uses() ?? []), ...(this.view === null ? [] : [["views", this.view]])];
	}
	toString() {
		const what = this.other === null ? "itself, done again" : `${this.other}`;
		return `agrees with ${what}${this.view === null ? "" : ` by ${this.view}`}`;
	}
}

// Nothing sent or notified is left with nobody handling it.
export class Handled extends Rule {
	start({ driver }) {
		let seen = 0;
		const after = () => {
			const unhandled = driver.records
				.slice(seen)
				.filter((record) => record instanceof Transition && record.outcome === "unhandled");
			seen = driver.records.length;
			return unhandled.length === 0 ? null : unhandled.map(String).join("; ");
		};
		return { state: null, after, end: () => null };
	}
	toString() {
		return "nothing is left unhandled";
	}
}

// At the end nothing waits: no ask, and nothing for time to pass.
export class EndsClean extends Rule {
	start({ driver }) {
		const end = () => {
			const waiting = [
				...driver.asked.map((asked) => `the ask ${asked.ask}`),
				...(driver.timers.length === 0 ? [] : [`${driver.timers.length} waiting for time`]),
			];
			return waiting.length === 0 ? null : `${waiting.join(", ")} still waits`;
		};
		return { state: null, after: () => null, end };
	}
	toString() {
		return "it ends with nothing waiting";
	}
}

// What can be done next, from where a driver is: `next` gives an Action, chosen with the
// choices, or null when it has nothing to do there. The ones there are are in `extra/moves`.
export class Move {
	next(_driver, _choices, _values, _names) {
		throw new Error(`${this.constructor.name} doesn't say what can be done`);
	}
	uses() {
		return [];
	}
}

// What became of an act: "ok", "failed" with why, "error" when it couldn't be told, or
// "skipped": because one before it failed, or because it needs more than the run was given
// (`why` says what). `at` is "act", or "start" and "end" for what was wrong before any act
// and after the last (`act` is null then). `rule` is the rule that was broken, as it is said.
export class ActResult {
	constructor(act, number, outcome, why = "", { at = "act", rule = null } = {}) {
		this.act = act;
		this.number = number;
		this.outcome = outcome;
		this.why = why;
		this.at = at;
		this.rule = rule;
	}
	toString() {
		const what = this.act === null ? `at the ${this.at}` : `${this.number}. ${this.act}`;
		return this.why === "" ? `${what}: ${this.outcome}` : `${what}: ${this.outcome}: ${this.why}`;
	}
}

// One run under way: a driver, the monitors of its rules, and what became of each act so
// far. A story's acts are taken one by one, and so is what an exploration chooses.
export class Session {
	constructor({ start, names, environment, hold = [], rules = [], values = {} }) {
		this.start = start;
		this.names = names;
		this.environment = environment;
		this.hold = hold;
		this.rules = rules;
		this.values = values;
		this.results = [];
		this.actions = []; // What was done, in order: the acts that don't only look.
		this.failed = false;
		this.driver = this.open(start);
		this.stage = {
			driver: this.driver,
			names,
			start,
			open: (from) => this.open(from),
		};
		this.monitors = [];
		this.lacks = null; // The level something to do needed and the run has not, once it did.
		const wrong = this.problemsFrom(0);
		if (wrong !== "") this.record(new ActResult(null, 0, "failed", wrong, { at: "start" }));
		else {
			try {
				this.monitors = rules.map((rule) => ({ rule, monitor: rule.start(this.stage) }));
			} catch (error) {
				this.record(new ActResult(null, 0, "error", error.message, { at: "start" }));
			}
			if (!this.failed)
				this.follow(
					{ act: null, before: null, after: this.driver.root, changed: true },
					0,
					"start",
				);
		}
	}
	// A driver of what a start makes, as this session's is.
	open(start) {
		return new Driver(start.make(this.names, this.values), {
			environment: this.environment,
			hold: this.hold,
			on: this.names.on,
		});
	}
	problemsFrom(count) {
		return this.driver.problems.slice(count).map(String).join("; ");
	}
	record(result) {
		this.results.push(result);
		if (result.outcome === "failed" || result.outcome === "error") this.failed = true;
		return result;
	}
	// The monitors are told of a step: the first that says its rule is broken fails it.
	follow(step, number, at) {
		// At the end, those that let time pass come last: the others say how the run left it.
		const inOrder =
			at === "end"
				? [
						...this.monitors.filter(({ monitor }) => monitor.passesTime !== true),
						...this.monitors.filter(({ monitor }) => monitor.passesTime === true),
					]
				: this.monitors;
		for (const { rule, monitor } of inOrder) {
			let outcome = "failed";
			let why;
			try {
				why = at === "end" ? monitor.end() : monitor.after(step);
			} catch (error) {
				outcome = "error";
				why = error.message;
			}
			if (why === null) continue;
			const said = `${rule}: ${why}`;
			const act = at === "act" ? step.act : null;
			return this.record(new ActResult(act, number, outcome, said, { at, rule: String(rule) }));
		}
		return null;
	}
	// What the driver's state is told by, with what each monitor remembers.
	get key() {
		const remembered = this.monitors.map(({ monitor }) => monitor.state);
		return `${this.driver.signature()}${JSON.stringify(remembered)}`;
	}
	// An act is done, and what became of it is given.
	take(act) {
		const number = this.results.filter((result) => result.act !== null).length + 1;
		if (this.failed) return this.record(new ActResult(act, number, "skipped"));
		// What follows something that wasn't done is said of where it would have led, not of
		// here: it is left out too.
		if (this.lacks !== null)
			return this.record(new ActResult(act, number, "skipped", `follows what needs ${this.lacks}`));
		if (!reaches(this.driver.level, act.needs)) {
			if (!act.looks) this.lacks = act.needs;
			return this.record(new ActResult(act, number, "skipped", `needs ${act.needs}`));
		}
		const { driver } = this;
		const [problems, before] = [driver.problems.length, driver.root];
		const waiting = driver.asked.length + driver.timers.length;
		let outcome = "ok";
		let why = "";
		try {
			why = act.perform(driver, this.names) ?? "";
		} catch (error) {
			outcome = "error";
			why = error.message;
		}
		why = [why, this.problemsFrom(problems)].filter((part) => part !== "").join("; ");
		if (outcome === "ok" && why !== "") outcome = "failed";
		const isClaim = act.looks;
		if (!isClaim) this.actions.push(act);
		if (outcome !== "ok") return this.record(new ActResult(act, number, outcome, why));
		if (!isClaim) {
			const changed =
				driver.root !== before || driver.asked.length + driver.timers.length !== waiting;
			const broken = this.follow({ act, before, after: driver.root, changed }, number, "act");
			if (broken !== null) return broken;
		}
		return this.record(new ActResult(act, number, "ok"));
	}
	// The end of the run: what the rules say once nothing more is done.
	finish() {
		if (!this.failed && this.lacks === null) this.follow(null, 0, "end");
		return this;
	}
	// The end of it: the driver, and what its monitors drove beside it, are stopped.
	stop() {
		for (const { monitor } of this.monitors) monitor.stop?.();
		this.driver.stop();
	}
}

// A story, run: its driver as the run left it, and what became of each act. `level` is what
// it ran at, `actions` what was done, and `choices` what chose them, when something did.
export class Run {
	constructor(story, session, { choices = null } = {}) {
		this.story = story;
		this.driver = session.driver;
		this.results = session.results;
		this.actions = session.actions;
		this.level = session.driver.level;
		this.choices = choices;
	}
	// The first that failed, or couldn't be told: null when none did.
	get failure() {
		return (
			this.results.find((result) => result.outcome === "failed" || result.outcome === "error") ??
			null
		);
	}
	// Whether it went as its story expects: with nothing failing, or, for a story that expects
	// a rule to be broken, with that rule broken.
	get ok() {
		const { expect } = this.story;
		if (expect === null) return this.failure === null;
		return this.failure !== null && this.failure.rule === String(expect);
	}
	// "ok", "broken" when something doesn't hold, "error" when something couldn't be told.
	get verdict() {
		if (this.ok) return "ok";
		return this.failure?.outcome === "error" ? "error" : "broken";
	}
	// What wasn't run because it needs more than the run was given.
	get skipped() {
		return this.results.filter(
			(result) => result.outcome === "skipped" && /^(follows what )?needs /.test(result.why),
		);
	}
	// What was done, as a story of its own: from the same start, with nothing expected.
	asStory(title = this.story.title) {
		return new Story(title, { start: this.story.start, acts: [...this.actions] });
	}
	toString() {
		return [this.story.fullTitle, ...this.results.map((result) => `  ${result}`)].join("\n");
	}
}

// Everything named by what something holds: its acts, its rules, and what is in them.
const usedBy = (things) => things.flatMap((thing) => thing?.uses?.() ?? []);

// Where something starts, what is done to it and what holds of it, as data: run in a test,
// and what a page that shows stories shows.
// - `start` gives the root. `acts` are done in order: one that fails, or that leaves a problem
//   (a task that failed, something the checks found), fails the story, and those after it
//   are skipped. One that needs more than the run is given is skipped alone.
// - `rules` hold over the run, with its book's.
// - `expect` is null, or a rule the story is there to break: it is ok when that rule is.
// - `names` are the functions it brings: its book's are over them.
export class Story {
	constructor(title, { start, acts = [], rules = [], expect = null, names = null } = {}) {
		if (!(start instanceof Start)) throw new TypeError(`${title}: a story says where it starts`);
		this.title = title;
		this.start = start;
		this.acts = acts;
		this.rules = rules;
		this.expect = expect;
		this.names = names;
		this.book = null; // The book it is in, said by the book.
	}
	get fullTitle() {
		return this.book === null ? this.title : `${this.book.title} › ${this.title}`;
	}
	uses() {
		return [
			...this.start.uses(),
			...usedBy(this.acts),
			...usedBy(this.rules),
			...usedBy([this.expect]),
		];
	}
	// A session of it, before any act. What isn't given is its book's: the names, and with
	// them what shows it. `values` are over what its start is made with.
	session({ names = null, environment = null, values = {} } = {}) {
		const given = names ?? this.book?.names ?? this.names ?? new Names();
		return new Session({
			start: this.start,
			names: given,
			environment: environment ?? (given.target === null ? new Memory() : new Tree(given.target)),
			hold: this.book?.hold ?? [],
			rules: [
				...(this.book?.rules ?? []),
				...this.rules,
				...(this.expect === null ? [] : [this.expect]),
			],
			values,
		});
	}
	run(options = {}) {
		const session = this.session(options);
		for (const act of this.acts) session.take(act);
		session.finish();
		return new Run(this, session);
	}
	// Runs it, and throws when it didn't go as expected, saying where and why.
	check(options = {}) {
		const run = this.run(options);
		if (!run.ok)
			throw new Error(
				`${this.fullTitle} › ${run.failure ?? `nothing broke the rule it expects: ${this.expect}`}`,
			);
		return run;
	}
}

// How much of what its components take and hold a book's runs must reach, as one level.
export const COVERS = ["none", "messages", "fields"];

// Stories about the same thing, and what they share: the rules that hold over every run, what
// can be done next when it is explored (`moves`), a claim past which nothing more is explored
// (`bounds`), how much its runs must cover (`cover`), the asks its driver holds (`hold`, by
// name), and its names: the functions, which aren't data.
export class Book {
	constructor(
		title,
		{ stories = [], rules = [], moves = [], bounds = null, cover = "none", hold = [] } = {},
		names = null,
	) {
		if (!COVERS.includes(cover)) throw new Error(`${title}: no cover ${cover}`);
		this.title = title;
		this.stories = stories;
		this.rules = rules;
		this.moves = moves;
		this.bounds = bounds;
		this.cover = cover;
		this.hold = hold.map(nameOfAsk);
		let brought = null;
		for (const story of stories) {
			story.book = this;
			if (story.names !== null) brought = (brought ?? new Names()).merged(story.names);
		}
		this.names = names === null ? brought : (brought ?? new Names()).merged(names);
		if (this.names !== null) {
			const missing = this.uses().filter(([section, name]) => !this.names.has(section, name));
			if (missing.length > 0)
				throw new Error(
					`${title}: nothing is named ${missing.map(([section, name]) => `${quoted(name)} among the ${section}`).join(", ")}`,
				);
		}
	}
	uses() {
		return [
			...usedBy(this.stories),
			...usedBy(this.rules),
			...usedBy(this.moves),
			...usedBy([this.bounds]),
		];
	}
	// The same book with names: what one read from data is given to be run.
	named(names) {
		const { title, rules, moves, bounds, cover, hold } = this;
		const stories = this.stories.map(
			({ title: of, start, acts, rules: own, expect }) =>
				new Story(of, { start, acts, rules: own, expect }),
		);
		return new Book(title, { stories, rules, moves, bounds, cover, hold }, names);
	}
	// Every story, run: throws at the first that doesn't go as expected.
	check(options = {}) {
		return this.stories.map((story) => story.check(options));
	}
}

// The kinds of what a story is made of (`extra/vocabulary`): each class, and the type of each
// of its fields. What holds text may hold a pattern, and what holds an error holds what was
// thrown: both are kinds too, as a message and a path are.
const ACT = isA(Act);
const CLAIM = isA(Claim);
const LOCATOR = isA(Locator);
const PATH = isA(Path);
export const STORY_KINDS = [
	new Kind(
		"RegExp",
		RegExp,
		{ source: TEXT, flags: TEXT },
		{ make: ({ source, flags }) => new RegExp(source, flags) },
	),
	new Kind(
		"Error",
		Error,
		{ message: TEXT },
		{ make: ({ message }) => new Error(message), inherited: true },
	),
	new Kind(
		"Message",
		Message,
		{ name: TEXT, args: DATA },
		{ make: ({ name, args }) => new Message(name, args) },
	),
	// What a drop carries: where it was dragged from, its type and its value.
	new Kind(
		"Drag",
		Drag,
		{ path: DATA, type: orNull(TEXT), value: DATA },
		{ make: ({ path, type, value }) => new Drag(path, type, value) },
	),
	new Kind("FieldStep", FieldStep, { name: TEXT }),
	new Kind("EntryStep", EntryStep, { key: DATA }),
	new Kind("IndexStep", IndexStep, { field: TEXT, index: NUMBER }),
	new Kind("KeyStep", KeyStep, { field: TEXT, key: DATA }),
	new Kind("Path", Path, { steps: DATA }, { make: ({ steps }) => new Path(steps) }),
	new Kind("ByTag", ByTag, { tag: TEXT }),
	new Kind("ByAttr", ByAttr, { name: TEXT, value: DATA }),
	new Kind("ByPlaceholder", ByPlaceholder, { name: TEXT, value: DATA }),
	new Kind("ByText", ByText, { text: DATA }),
	new Kind("ByLabel", ByLabel, { text: DATA }),
	new Kind("ByRole", ByRole, { role: TEXT, name: DATA }),
	new Kind("Nth", Nth, { locator: LOCATOR, index: NUMBER }),
	new Kind("Within", Within, { outer: LOCATOR, inner: LOCATOR }),
	new Kind("Makes", Makes, { spec: TEXT, values: DATA }),
	new Kind("NamedStart", NamedStart, { name: TEXT, values: DATA }),
	new Kind("Sends", Sends, { message: isA(Message), path: PATH }),
	new Kind("Applies", Applies, { path: PATH, messageName: TEXT, args: DATA }),
	new Kind("Fires", Fires, { locator: LOCATOR, type: TEXT, event: DATA }),
	new Kind("Answers", Answers, { ask: TEXT, outcome: TEXT, value: DATA }),
	new Kind("Elapses", Elapses, { milliseconds: NUMBER }),
	new Kind("Inside", Inside, { locator: LOCATOR, acts: listOf(ACT) }),
	new Kind("Shows", Shows, {
		locator: LOCATOR,
		text: DATA,
		value: DATA,
		attrs: DATA,
		count: orNull(NUMBER),
	}),
	new Kind("ShowsNo", ShowsNo, { locator: LOCATOR }),
	new Kind("Has", Has, { expected: DATA, path: PATH }),
	new Kind("Queries", Queries, { queryName: TEXT, expected: DATA, path: PATH, args: DATA }),
	new Kind("Holds", Holds, { label: TEXT, name: TEXT }),
	new Kind("Changes", Changes, { label: TEXT, name: TEXT }),
	new Kind("Receives", Receives, { message: isA(Message) }),
	new Kind("Asks", Asks, { ask: TEXT, args: DATA }),
	new Kind("Arrives", Arrives, { messageName: TEXT, path: orNull(PATH) }),
	new Kind("Always", Always, { claim: CLAIM }),
	new Kind("Never", Never, { claim: CLAIM }),
	new Kind("LeadsTo", LeadsTo, { from: CLAIM, to: CLAIM, within: DATA }),
	new Kind("OnlyAfter", OnlyAfter, { claim: CLAIM, earlier: CLAIM }),
	new Kind("CanAlways", CanAlways, { claim: CLAIM }),
	new Kind("Agrees", Agrees, { other: orNull(isA(Start)), view: orNull(TEXT) }),
	new Kind("Handled", Handled, {}),
	new Kind("EndsClean", EndsClean, {}),
	new Kind("ActResult", ActResult, {
		act: orNull(ACT),
		number: NUMBER,
		outcome: TEXT,
		why: TEXT,
		at: TEXT,
		rule: orNull(TEXT),
	}),
	new Kind("Run", Run, {
		story: isA(Story),
		results: listOf(isA(ActResult)),
		actions: listOf(ACT),
		level: TEXT,
		choices: DATA,
	}),
	new Kind(
		"Story",
		Story,
		{
			title: TEXT,
			start: isA(Start),
			acts: listOf(ACT),
			rules: listOf(isA(Rule)),
			expect: orNull(isA(Rule)),
		},
		{ make: ({ title, ...said }) => new Story(title, said) },
	),
	new Kind(
		"Book",
		Book,
		{
			title: TEXT,
			stories: listOf(isA(Story)),
			rules: listOf(isA(Rule)),
			moves: listOf(isA(Move)),
			bounds: orNull(CLAIM),
			cover: TEXT,
			hold: listOf(TEXT),
		},
		{ make: ({ title, ...said }) => new Book(title, said) },
	),
];
