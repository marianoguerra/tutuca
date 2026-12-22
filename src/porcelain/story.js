import { Answering, Events, Messages, NamedMove, Time, Weighted, When } from "../extra/moves.js";
import { Book, Story } from "../extra/story.js";
import {
	Answers,
	Applies,
	Arrives,
	Asks,
	Changes,
	Elapses,
	Fires,
	Has,
	Holds,
	Inside,
	Makes,
	NamedStart,
	Names,
	Queries,
	Receives,
	Sends,
	Shows,
	ShowsNo,
} from "../extra/story-acts.js";
import {
	Agrees,
	Always,
	CanAlways,
	EndsClean,
	Handled,
	LeadsTo,
	Never,
	OnlyAfter,
} from "../extra/story-rules.js";
import { Message } from "../message.js";
import { EntryStep, FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { isPlainObject } from "../schema.js";
import { Drag } from "../target.js";
import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	Nth,
	Within,
} from "../util/find.js";

// What was written with a function: the function, and the section of the names it goes in.
// A story and a book take them from here, so that what they hold is only data.
const GIVEN = new WeakMap();
const giving = (thing, section, given) => {
	if (given !== null) GIVEN.set(thing, { section, given });
	return thing;
};
// Everything in something that was written with a function: in its acts, its rules, and
// what those hold.
const givenIn = (thing, found = []) => {
	if (thing === null || typeof thing !== "object") return found;
	if (Array.isArray(thing)) {
		for (const item of thing) givenIn(item, found);
		return found;
	}
	if (GIVEN.has(thing)) found.push(thing);
	// Plain data holds nothing written with a function, and a book is gone into by its stories.
	if (isPlainObject(thing)) return found;
	for (const [key, held] of Object.entries(thing))
		if (key !== "book" && key !== "names") givenIn(held, found);
	return found;
};
// The functions of what was written, put in sections under the name each has. A name already
// taken by another function is told apart: `apart` is what is put before it.
const collect = (things, sections, apart) => {
	for (const thing of givenIn(things)) {
		const { section, given } = GIVEN.get(thing);
		const key = section === "views" ? "view" : "name";
		if (Object.hasOwn(sections[section], thing[key]) && sections[section][thing[key]] !== given)
			thing[key] = `${apart}: ${thing[key]}`;
		sections[section][thing[key]] = given;
	}
};

// Where a story starts, as data: a component of a spec of the book's scope, by its name or
// given, made with values.
export const start = (spec, values = {}) =>
	new Makes(typeof spec === "string" ? spec : spec.name, values);

// A story, written short. `make` is a function that gives the root: it is named as the story
// is, and the story starts from that name. `start` is said in its place when the root is a
// component of the book's scope. What `holds` and `changes` were written with is named too.
export const story = (title, { make = null, values = {}, acts = [], ...said } = {}) => {
	const sections = { starts: {}, checks: {}, views: {} };
	if (make !== null) sections.starts[title] = make;
	const from = said.start ?? (make === null ? undefined : new NamedStart(title, values));
	const written = { ...said, start: from, acts: acts.flat() };
	collect([written.acts, written.rules ?? [], written.expect ?? null], sections, title);
	return new Story(title, { ...written, names: new Names(sections) });
};

// A book, written short. Besides what a `Book` takes, it says its functions: `target` (what
// makes the target a tree is shown on), `on` (the host's handlers), `scope` (where what a
// `start` names is made), and `names`, `{ starts, checks, views, moves }`, for what is named in it
// and wasn't written with its function.
export const book = (
	title,
	{ target = null, on = {}, scope = null, names = {}, stories = [], ...said } = {},
) => {
	const sections = {
		starts: { ...names.starts },
		checks: { ...names.checks },
		views: { ...names.views },
		moves: { ...names.moves },
	};
	for (const one of stories) {
		// Two stories of one title, each with its own start, start from two names.
		if (one.start instanceof NamedStart && one.names?.has("starts", one.start.name)) {
			const make = one.names.starts[one.start.name];
			const { name } = one.start;
			for (let n = 2; Object.hasOwn(sections.starts, one.start.name); n += 1) {
				if (sections.starts[one.start.name] === make) break;
				one.start.name = `${name} (${n})`;
			}
			sections.starts[one.start.name] = make;
		}
		collect([one.acts, one.rules, one.expect], sections, one.title);
	}
	collect([said.rules ?? [], said.moves ?? [], said.bounds ?? null], sections, title);
	return new Book(title, { ...said, stories }, new Names({ ...sections, on, target, scope }));
};

// What is found.
export const byRole = (role, name = null) => new ByRole(role, { name });
export const byLabel = (text) => new ByLabel(text);
export const byText = (text) => new ByText(text);
export const byPlaceholder = (text) => new ByPlaceholder(text);
export const byAttr = (name, value = null) => new ByAttr(name, value);
export const byTag = (tag) => new ByTag(tag);
export const within = (outer, inner) => new Within(outer, inner);
export const nth = (locator, index) => new Nth(locator, index);

// What is done. A message is said by its name and args, or given.
const toMessage = (named, args) => (typeof named === "string" ? new Message(named, args) : named);
// A message that is given takes the path as what follows it: `sends(Msg.inc(), at)`.
export const sends = (named, ...rest) =>
	typeof named === "string"
		? new Sends(new Message(named, rest[0] ?? {}), rest[1] ?? new Path())
		: new Sends(named, rest[0] ?? new Path());
export const applies = (path, messageName, args = {}) => new Applies(path, messageName, args);
export const fires = (locator, type, event = {}) => new Fires(locator, type, event);
export const clicks = (locator) => new Fires(locator, "click");
// What a user typing does: the value changes, and an input event says so.
export const types = (locator, text) => new Fires(locator, "input", { value: text });
// A key, with what the element holds when the reaction reads it:
// `presses(box, "Enter", { value })`.
export const presses = (locator, key, event = {}) =>
	new Fires(locator, "keydown", { key, ...event });
export const checks = (locator, checked = true) => new Fires(locator, "change", { checked });
export const elapses = (milliseconds) => new Elapses(milliseconds);
// The answer to an ask: `answers(now).ok("12:00")`, `.error(new Error("No"))`, `.unhandled()`.
export const answers = (ask) => ({
	ok: (value) => new Answers(ask, "ok", value),
	error: (error) => new Answers(ask, "error", error),
	unhandled: () => new Answers(ask, "unhandled"),
});
export const inside = (locator, ...acts) => new Inside(locator, acts.flat());

// What is expected.
export const shows = (locator, expected = {}) => new Shows(locator, expected);
export const showsNo = (locator) => new ShowsNo(locator);
// What is at a path, as plain data, says at least this: `has({ count: 2 })`.
export const has = (expected, path = new Path()) => new Has(expected, path);
// A query gives this: `queries("total", 12)`, `queries("line", "Tea × 1", { args: [0] })`.
export const queries = (queryName, expected, said = {}) => new Queries(queryName, expected, said);
// Something holds of the root, said in words and as a function of it and the driver. With
// no function it is one the book names.
export const holds = (label, check = null) => giving(new Holds(label), "checks", check);
// Something holds of each step, as a function of the root before, the root after, what was
// done and the driver: only in a rule, `always(changes("the count grows", …))`.
export const changes = (label, check = null) => giving(new Changes(label), "checks", check);
export const receives = (named, args = {}) => new Receives(toMessage(named, args));
export const asks = (ask, args = null) => new Asks(ask, args);
export const arrives = (messageName, path = null) => new Arrives(messageName, path);

// What holds over a whole run.
export const always = (claim) => new Always(claim);
export const never = (claim) => new Never(claim);
// `leadsTo(a, b)`, `leadsTo(a, b, { steps: 3 })`, `leadsTo(a, b, { ms: 500 })`.
export const leadsTo = (from, to, within = null) => new LeadsTo(from, to, within);
export const onlyAfter = (claim, earlier) => new OnlyAfter(claim, earlier);
export const canAlways = (claim) => new CanAlways(claim);
// `agrees()`: the same done twice gives the same. `agrees(start(otherSpec))`: another
// component is left the same. `agrees(other, "the titles", (root) => …)`: as that says them.
export const agrees = (other = null, label = null, view = null) =>
	giving(new Agrees(other, label), "views", view);
export const handled = () => new Handled();
export const endsClean = () => new EndsClean();

// What can be done next, for a book's `moves`. A message to a component (of the specs named,
// or of any), an event on something shown (of the types named, or of any), the answer to an
// ask that waits, and time passing until what waits for it is due.
export const anyMessage = (...specs) => new Messages(specs.length === 0 ? null : specs.flat());
export const anyEvent = (...types) => new Events(types.length === 0 ? null : types.flat());
export const anyAnswer = () => new Answering();
export const anyTimer = () => new Time();
// One of several moves, each with how likely it is: `weighted([3, anyEvent()], [1, anyTimer()])`.
export const weighted = (...pairs) =>
	new Weighted(
		pairs.map(([, move]) => move),
		pairs.map(([weight]) => weight),
	);
// A move, only where a claim holds.
export const when = (claim, move) => new When(claim, move);
// A move of one's own: a function of the driver, the choices and the values that gives an
// action or null. It is named in the book; with no function, one the book names.
export const move = (name, next = null) => giving(new NamedMove(name), "moves", next);

// A value as it is written: data as JSON, a pattern as it is, an error by what it says.
const written = (value) => {
	if (value instanceof RegExp) return String(value);
	if (value instanceof Error) return `new Error(${JSON.stringify(value.message)})`;
	if (value instanceof Message)
		return `message(${JSON.stringify(value.name)}, ${written(value.args)})`;
	if (value instanceof Path) return sourceOf(value);
	if (value instanceof Drag)
		return `new Drag(${written(value.path)}, ${written(value.type)}, ${written(value.value)})`;
	if (Array.isArray(value)) return `[${value.map(written).join(", ")}]`;
	if (value !== null && typeof value === "object") {
		const entries = Object.entries(value).map(
			([key, held]) =>
				`${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${written(held)}`,
		);
		return entries.length === 0 ? "{}" : `{ ${entries.join(", ")} }`;
	}
	return JSON.stringify(value ?? null);
};
// The args of a call, without those at the end that say what is said anyway.
const call = (name, args, defaults = []) => {
	const said = [...args];
	while (said.length > 0 && defaults.includes(said.at(-1))) said.pop();
	return `${name}(${said.join(", ")})`;
};
const isEmpty = (value) =>
	value !== null && typeof value === "object" && Object.keys(value).length === 0;
const step = (one) => {
	if (one instanceof FieldStep) return written(one.name);
	if (one instanceof IndexStep) return `index(${written(one.field)}, ${one.index})`;
	if (one instanceof KeyStep) return `key(${written(one.field)}, ${written(one.key)})`;
	if (one instanceof EntryStep) return `new EntryStep(${written(one.key)})`;
	throw new TypeError(`No way to write a ${one?.constructor?.name}`);
};
const pathOr = (path) => (path.isRoot ? "path()" : sourceOf(path));
const acts = (list, indent) =>
	list.length === 0
		? "[]"
		: `[\n${list.map((act) => `${indent}\t${sourceOf(act, `${indent}\t`)},\n`).join("")}${indent}]`;

// How each thing is written short: by its class.
const WRITERS = new Map([
	[Path, (it) => `path(${it.steps.map(step).join(", ")})`],
	[ByRole, (it) => call("byRole", [written(it.role), written(it.name)], ["null"])],
	[ByLabel, (it) => `byLabel(${written(it.text)})`],
	[ByText, (it) => `byText(${written(it.text)})`],
	[ByPlaceholder, (it) => `byPlaceholder(${written(it.value)})`],
	[ByAttr, (it) => call("byAttr", [written(it.name), written(it.value)], ["null"])],
	[ByTag, (it) => `byTag(${written(it.tag)})`],
	[Within, (it) => `within(${sourceOf(it.outer)}, ${sourceOf(it.inner)})`],
	[Nth, (it) => `nth(${sourceOf(it.locator)}, ${it.index})`],
	[Makes, (it) => call("start", [written(it.spec), written(it.values)], ["{}"])],
	[NamedStart, (it) => call("new NamedStart", [written(it.name), written(it.values)], ["{}"])],
	[
		Sends,
		(it) =>
			call(
				"sends",
				[written(it.message.name), written(it.message.args), pathOr(it.path)],
				["path()", "{}"],
			),
	],
	[
		Applies,
		(it) => call("applies", [pathOr(it.path), written(it.messageName), written(it.args)], ["{}"]),
	],
	[
		Fires,
		(it) => {
			const { locator, type, event } = it;
			const on = sourceOf(locator);
			const { value, key, checked, ...rest } = event;
			const only = (name) => Object.keys(event).length === 1 && Object.hasOwn(event, name);
			if (type === "click" && isEmpty(event)) return `clicks(${on})`;
			if (type === "input" && only("value")) return `types(${on}, ${written(value)})`;
			if (type === "change" && only("checked"))
				return call("checks", [on, written(checked)], ["true"]);
			if (type === "keydown" && key !== undefined) {
				const carried = value === undefined ? rest : { value, ...rest };
				return call("presses", [on, written(key), written(carried)], ["{}"]);
			}
			return call("fires", [on, written(type), written(event)], ["{}"]);
		},
	],
	[
		Answers,
		(it) =>
			it.outcome === "unhandled"
				? `answers(${written(it.ask)}).unhandled()`
				: `answers(${written(it.ask)}).${it.outcome}(${it.value === null ? "" : written(it.value)})`,
	],
	[Elapses, (it) => `elapses(${it.milliseconds})`],
	[Inside, (it, indent) => `inside(${sourceOf(it.locator)}, ${acts(it.acts, indent)})`],
	[
		Shows,
		(it) => {
			const expected = {};
			if (it.text !== null) expected.text = it.text;
			if (it.value !== null) expected.value = it.value;
			if (!isEmpty(it.attrs)) expected.attrs = it.attrs;
			if (it.count !== null) expected.count = it.count;
			return call("shows", [sourceOf(it.locator), written(expected)], ["{}"]);
		},
	],
	[ShowsNo, (it) => `showsNo(${sourceOf(it.locator)})`],
	[Has, (it) => call("has", [written(it.expected), pathOr(it.path)], ["path()"])],
	[
		Queries,
		(it) => {
			const said = {};
			if (!it.path.isRoot) said.path = it.path;
			if (it.args.length > 0) said.args = it.args;
			return call("queries", [written(it.queryName), written(it.expected), written(said)], ["{}"]);
		},
	],
	[Holds, (it) => `holds(${written(it.name)})`],
	[Changes, (it) => `changes(${written(it.name)})`],
	[
		Receives,
		(it) => call("receives", [written(it.message.name), written(it.message.args)], ["{}"]),
	],
	[Asks, (it) => call("asks", [written(it.ask), written(it.args)], ["null"])],
	[
		Arrives,
		(it) =>
			call(
				"arrives",
				[written(it.messageName), it.path === null ? "null" : pathOr(it.path)],
				["null"],
			),
	],
	[Always, (it) => `always(${sourceOf(it.claim)})`],
	[Never, (it) => `never(${sourceOf(it.claim)})`],
	[
		LeadsTo,
		(it) => call("leadsTo", [sourceOf(it.from), sourceOf(it.to), written(it.within)], ["null"]),
	],
	[OnlyAfter, (it) => `onlyAfter(${sourceOf(it.claim)}, ${sourceOf(it.earlier)})`],
	[CanAlways, (it) => `canAlways(${sourceOf(it.claim)})`],
	[
		Agrees,
		(it) =>
			call("agrees", [it.other === null ? "null" : sourceOf(it.other), written(it.view)], ["null"]),
	],
	[Handled, () => "handled()"],
	[EndsClean, () => "endsClean()"],
	[Messages, (it) => `anyMessage(${(it.specs ?? []).map(written).join(", ")})`],
	[Events, (it) => `anyEvent(${(it.types ?? []).map(written).join(", ")})`],
	[Answering, () => "anyAnswer()"],
	[Time, () => "anyTimer()"],
	[
		Weighted,
		(it) =>
			`weighted(${it.moves.map((one, i) => `[${it.weights[i] ?? 1}, ${sourceOf(one)}]`).join(", ")})`,
	],
	[When, (it) => `when(${sourceOf(it.claim)}, ${sourceOf(it.move)})`],
	[NamedMove, (it) => `move(${written(it.name)})`],
	[
		Story,
		(it, indent) => {
			const said = [`start: ${sourceOf(it.start)}`, `acts: ${acts(it.acts, `${indent}\t`)}`];
			if (it.rules.length > 0) said.push(`rules: ${acts(it.rules, `${indent}\t`)}`);
			if (it.expect !== null) said.push(`expect: ${sourceOf(it.expect)}`);
			const lines = said.map((line) => `${indent}\t${line},\n`).join("");
			return `story(${written(it.title)}, {\n${lines}${indent}})`;
		},
	],
]);

// Something a story is made of, as it is written short here: what evaluates to it again,
// with the names of this module (and `path`, `index`, `key` and `message` of the porcelain).
// A function isn't written: what was written with one is written by its name, which the book
// has.
export const sourceOf = (thing, indent = "") => {
	const write = WRITERS.get(thing?.constructor);
	if (write === undefined)
		throw new TypeError(`No way to write a ${thing?.constructor?.name ?? typeof thing}`);
	return write(thing, indent);
};
