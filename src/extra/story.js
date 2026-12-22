// Stories: where something starts and what is done to it and expected of it, as data. An act
// is something done or something that holds now (./story-acts.js); a rule is what holds over a
// whole run (./story-rules.js). They are run on a Driver, by a Session, which a written story,
// an exploration and a replay all are.
import { Message } from "../message.js";
import { EntryStep, FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { Drag } from "../target.js";
import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	Locator,
	Nth,
	quoted,
	Within,
} from "../util/find.js";
import { Driver, nameOfAsk } from "./driver.js";
import { Memory, reaches, Tree } from "./environment.js";
import { NumberType, StringType } from "./schema.js";
import {
	Act,
	Answers,
	Applies,
	Arrives,
	Asks,
	Changes,
	Claim,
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
	Start,
} from "./story-acts.js";
import {
	Agrees,
	Always,
	CanAlways,
	EndsClean,
	Handled,
	LeadsTo,
	Never,
	OnlyAfter,
	Rule,
} from "./story-rules.js";
import { DATA, isA, Kind, listOf, orNull } from "./vocabulary.js";

const TEXT = new StringType();

const NUMBER = new NumberType();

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
