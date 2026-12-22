// Exploring: what a book's rules say of runs nobody wrote. From where its stories start and
// from where they end, what can be done next (its moves) is done: at random, the first run
// that fails made as simple as can be, or every way, the nearest failure first. What is
// found is a run, as a story's is, and reads as a story.
import { infoOf } from "../record.js";
import { Choices, Discard, every, trial } from "./choice.js";
import { Memory, Tree } from "./environment.js";
import { Transition } from "./host.js";
import { componentPaths, MOVE_KINDS, movesAt, Weighted } from "./moves.js";
import { NumberType, StringType } from "./schema.js";
import { ActResult, Run, STORY_KINDS, Story } from "./story.js";
import { Names, Start } from "./story-acts.js";
import { CanAlways, LeadsTo } from "./story-rules.js";
import { Values } from "./values.js";
import { DATA, isA, Kind, listOf, orNull, Vocabulary } from "./vocabulary.js";

// An instance of a spec of the scope, made from choices: where a run starts when it starts
// from anywhere a component may be, and not from where a story says.
export class Drawn extends Start {
	constructor(spec, choices = [], size = "wide") {
		super();
		this.spec = spec;
		this.choices = choices;
		this.size = size;
	}
	make(names) {
		if (names.scope === null) throw new Error(`No scope to make a ${this.spec} in`);
		const values = new Values({ scope: names.scope, size: this.size });
		return values.instance(values.specNamed(this.spec), Choices.replay(this.choices));
	}
	toString() {
		return `some ${this.spec}`;
	}
}

// Which messages each component handled and which of its fields changed, over every run it
// was told of: by the name of the spec.
export class Coverage {
	constructor() {
		this.specs = {}; // name → { messages: every message it takes, fields: every field }
		this.messages = {}; // name → the messages handled
		this.fields = {}; // name → the fields that changed
	}
	see(root) {
		for (const [, component] of componentPaths(root)) {
			const { spec } = infoOf(component);
			if (Object.hasOwn(this.specs, spec.name)) continue;
			this.specs[spec.name] = { messages: Object.keys(spec.on), fields: Object.keys(spec.fields) };
			this.messages[spec.name] = [];
			this.fields[spec.name] = [];
		}
	}
	// What a driver's records say happened.
	note(driver) {
		this.see(driver.root);
		const add = (list, name) => {
			if (!list.includes(name)) list.push(name);
		};
		for (const record of driver.records) {
			if (!(record instanceof Transition) || record.before === null || record.after === null)
				continue;
			this.see(record.before);
			this.see(record.after);
			if (record.outcome === "handled" && record.to !== null) {
				const spec = infoOf(record.to.getIn(record.before))?.spec ?? null;
				if (spec !== null && Object.hasOwn(spec.on, record.name))
					add(this.messages[spec.name], record.name);
			}
			if (record.before === record.after) continue;
			const before = new Map(
				componentPaths(record.before).map(([path, held]) => [String(path), held]),
			);
			for (const [path, held] of componentPaths(record.after)) {
				const was = before.get(String(path));
				if (was === undefined || was === held || infoOf(was).spec !== infoOf(held).spec) continue;
				const { spec } = infoOf(held);
				for (const field of Object.keys(spec.fields))
					if (was[field] !== held[field]) add(this.fields[spec.name], field);
			}
		}
		// A pure message a handler applied to what it holds was handled too.
		for (const { spec, name } of driver.applied)
			if (Object.hasOwn(this.messages, spec)) add(this.messages[spec], name);
		return this;
	}
	// What never happened, a line each: the messages no component handled, and at "fields"
	// the fields that never changed too.
	missing(cover = "fields") {
		if (cover === "none") return [];
		const lines = [];
		for (const [name, { messages, fields }] of Object.entries(this.specs)) {
			for (const message of messages)
				if (!this.messages[name].includes(message))
					lines.push(`${name}.${message} was never handled`);
			if (cover !== "fields") continue;
			for (const field of fields)
				if (!this.fields[name].includes(field)) lines.push(`${name}.${field} never changed`);
		}
		return lines;
	}
}

// What an exploration found. `mode` is "random", "exhaustive" or "anywhere"; `runs` how many
// runs were made and `states` how many states were reached; `failure` the run that failed,
// null when none did; `complete` whether every state there is was reached (only every way
// says so); `reachable` what is known of a failure found from anywhere: the number of acts
// that lead from a story to where it started, false when no way there was found, and null
// when it wasn't looked for.
export class Exploration {
	constructor(
		mode,
		{ runs = 0, states = 0, failure = null, complete = false, reachable = null } = {},
	) {
		this.mode = mode;
		this.runs = runs;
		this.states = states;
		this.failure = failure;
		this.complete = complete;
		this.reachable = reachable;
	}
	get ok() {
		return this.failure === null;
	}
	get verdict() {
		if (this.failure === null) return "ok";
		return this.failure.failure?.outcome === "error" ? "error" : "broken";
	}
	toString() {
		const tried =
			this.mode === "exhaustive"
				? `${this.states} states${this.complete ? ", which is all there are" : ""}`
				: `${this.runs} runs`;
		if (this.failure === null) return `${this.mode}: nothing wrong in ${tried}`;
		const reach =
			this.reachable === null
				? ""
				: this.reachable === false
					? "\n  no story was found to lead to where it starts: something that always holds may be unsaid"
					: `\n  a story leads to where it starts, in ${this.reachable} acts`;
		return `${this.mode}: ${tried}, then\n${this.failure}${reach}`;
	}
}

// What a failure throws inside a trial: the result that failed.
class Broke extends Error {
	constructor(result) {
		super(String(result));
		this.result = result;
	}
}

// A result that says a rule is broken where one run can't tell: what exploring found.
const brokenBy = (rule, why) =>
	new ActResult(null, 0, "failed", `${rule}: ${why}`, { at: "end", rule: String(rule) });

// What explores a book. `environment` is where its runs are shown: its names' target, or
// memory. `size` is how big the values it makes are (`extra/values`).
export class Explorer {
	constructor(book, { environment = null, names = null, size = null } = {}) {
		this.book = book;
		this.names = names ?? book.names ?? new Names();
		this.environment =
			environment ?? (this.names.target === null ? new Memory() : new Tree(this.names.target));
		this.size = size;
		this.moves =
			book.moves.length === 0 ? movesAt(this.environment.level) : new Weighted([...book.moves]);
		this.coverage = new Coverage();
		// Where a run may start: each story's start, and where each story ends.
		this.starts = [];
		const seen = new Set();
		for (const story of book.stories) {
			if (story.expect !== null) continue;
			for (const acts of [[], story.acts]) {
				const session = this.open({ start: story.start, acts });
				if (session !== null && !seen.has(session.key)) {
					seen.add(session.key);
					this.starts.push({ start: story.start, acts, title: story.title });
				}
				session?.stop();
			}
		}
	}
	valuesFor(driver, size) {
		const scope = this.names.scope ?? infoOf(driver.root)?.scope ?? null;
		return new Values({ scope, size: this.size ?? size });
	}
	// A session at a starting place, with what led to it done: null when that failed, which
	// is its story's to say.
	open({ start, acts }, rules = this.book.rules) {
		const { names, environment, book } = this;
		const story = new Story("explored", { start });
		story.book = { title: book.title, names, hold: book.hold, rules };
		const session = story.session({ names, environment });
		for (const act of acts) session.take(act);
		if (session.failed) {
			session.stop();
			return null;
		}
		return session;
	}
	// Whether exploring stops here: past the book's bounds nothing more is done.
	isPastBounds(session) {
		const { bounds } = this.book;
		return bounds !== null && !bounds.holds(session.driver, this.names);
	}
	// The run of a session that started somewhere, as a run of a story from there.
	runOf(from, session, choices = null) {
		const story = new Story("explored", {
			start: from.start,
			acts: session.results.map((result) => result.act).filter((act) => act !== null),
		});
		story.book = this.book;
		return new Run(story, session, { choices });
	}
	// One run that chooses what it does: it throws what failed. `steps` things are done at most.
	walk(choices, { steps, from = null, onEnd = null }) {
		const place = from ?? choices.of(this.starts);
		// A run that merely stops says nothing of what leads where with no time said: that is
		// told from every run there is, not from one.
		const rules = this.book.rules.filter(
			(rule) => !(rule instanceof LeadsTo && rule.within === null),
		);
		const session = this.open(place, rules);
		if (session === null) throw new Discard("it doesn't start");
		try {
			const values = this.valuesFor(session.driver, "wide");
			for (let done = 0; done < steps && !this.isPastBounds(session); done += 1) {
				// Each thing done is a part of the run: a failing one is made simpler a step at a time.
				choices.mark();
				const action = this.moves.next(session.driver, choices, values, this.names);
				if (action === null) break;
				const result = session.take(action);
				if (session.failed) throw new Broke(result);
			}
			session.finish();
			if (session.failed) throw new Broke(session.results.at(-1));
			return { place, session };
		} finally {
			onEnd?.(place, session);
			session.stop();
		}
	}
	// The run choices make, whatever became of it: what a failure is shown as.
	replay(list, options = {}) {
		let found = null;
		const onEnd = (place, session) => {
			found = this.runOf(place, session, list);
		};
		try {
			this.walk(Choices.replay(list), { steps: 20, ...options, onEnd });
		} catch (error) {
			if (!(error instanceof Broke)) throw error;
		}
		return found;
	}
	// Runs made at random, each of `steps` things done at most. The first that fails is made as
	// simple as can be.
	random({ seed = 1, runs = 100, steps = 20 } = {}) {
		if (this.starts.length === 0) return new Exploration("random");
		let made = 0;
		const failure = trial(
			(choices) => {
				made += 1;
				this.walk(choices, { steps, onEnd: (_, session) => this.coverage.note(session.driver) });
			},
			{ seed, runs },
		);
		if (failure !== null && !(failure.error instanceof Broke)) throw failure.error;
		return new Exploration("random", {
			// How many were made before one failed: making it simpler is no run of the trial's.
			runs: failure === null ? made : failure.run + 1,
			failure: failure === null ? null : this.replay(failure.choices, { steps }),
		});
	}
	// Every way, breadth first: every state within `depth` things done of where a story starts
	// or ends, `states` of them at most, each reached once. The first failure found is the
	// nearest there is. What one run can't tell is told from all of them: that a claim can
	// always be got to, and that one thing leads to another with no time said.
	exhaustive({ depth = 6, states = 2000 } = {}) {
		const nodes = new Map(); // key → { from, actions, depth, next: keys, expanded, session facts }
		const queue = [];
		const liveness = this.book.rules.filter(
			(rule) => rule instanceof CanAlways || (rule instanceof LeadsTo && rule.within === null),
		);
		const reach = (node) => {
			const session = this.open(node.from);
			for (const action of node.actions) session.take(action);
			return session;
		};
		// What the rules that one run can't judge need to know of a state.
		const factsOf = (session) =>
			liveness.map((rule) =>
				rule instanceof CanAlways
					? rule.claim.holds(session.driver, this.names)
					: session.monitors.find((one) => one.rule === rule)?.monitor.state !== null,
			);
		const enter = (session, from, actions, at) => {
			const key = session.key;
			if (nodes.has(key)) return key;
			// One past the bounds is looked at and nothing is done from it: it is all there is of it.
			const bounded = this.isPastBounds(session);
			const facts = factsOf(session);
			const node = { key, from, actions, depth: at, next: [], expanded: false, bounded, facts };
			nodes.set(key, node);
			if (at < depth && !bounded) queue.push(node);
			return key;
		};
		const failed = (from, session) => {
			this.coverage.note(session.driver);
			const failure = this.runOf(from, session);
			session.stop();
			return new Exploration("exhaustive", { runs: nodes.size, states: nodes.size, failure });
		};
		for (const from of this.starts) {
			const session = this.open(from);
			if (session === null) continue;
			enter(session, from, [], 0);
			session.stop();
		}
		let complete = true;
		while (queue.length > 0) {
			if (nodes.size >= states) {
				complete = false;
				break;
			}
			const node = queue.shift();
			const here = reach(node);
			const values = this.valuesFor(here.driver, "small");
			const actions = [];
			const said = new Set();
			for (const { value } of every((choices) =>
				this.moves.next(here.driver, choices, values, this.names),
			)) {
				if (value === null) continue;
				const text = `${value.constructor.name} ${String(value)} ${JSON.stringify(VOCABULARY.said(value))}`;
				if (!said.has(text)) {
					said.add(text);
					actions.push(value);
				}
			}
			here.stop();
			node.expanded = true;
			for (const action of actions) {
				const session = reach(node);
				session.take(action);
				if (session.failed) return failed(node.from, session);
				node.next.push(enter(session, node.from, [...node.actions, action], node.depth + 1));
				this.coverage.note(session.driver);
				session.stop();
			}
		}
		if ([...nodes.values()].some((node) => !node.expanded && !node.bounded)) complete = false;
		const broken = this.judge(nodes, liveness);
		if (broken !== null) {
			const session = reach(broken.node);
			session.record(brokenBy(broken.rule, broken.why));
			return failed(broken.node.from, session);
		}
		return new Exploration("exhaustive", { runs: nodes.size, states: nodes.size, complete });
	}
	// What the rules one run can't judge say of every state reached: the nearest state that
	// breaks one, or null. A state nothing was done from yet says nothing, nor does one that
	// leads to such a state.
	judge(nodes, liveness) {
		const all = [...nodes.values()].sort((a, b) => a.depth - b.depth);
		// The states that lead to one of `targets`, themselves included.
		const leadingTo = (targets) => {
			const found = new Set(targets.map((node) => node.key));
			for (let grew = true; grew; ) {
				grew = false;
				for (const node of all)
					if (!found.has(node.key) && node.next.some((key) => found.has(key))) {
						found.add(node.key);
						grew = true;
					}
			}
			return found;
		};
		const unknown = leadingTo(all.filter((node) => !node.expanded));
		for (const [at, rule] of liveness.entries()) {
			if (rule instanceof CanAlways) {
				const can = leadingTo(all.filter((node) => node.facts[at]));
				const stuck = all.find((node) => !can.has(node.key) && !unknown.has(node.key));
				if (stuck !== undefined)
					return { node: stuck, rule, why: "nothing that can be done from here leads to it" };
				continue;
			}
			// Still waiting, with nothing more to do, or going round without ever getting there.
			// What is done and changes nothing is no step: it neither goes on nor goes round.
			const waiting = all.filter((node) => node.facts[at] && node.expanded);
			const onward = (node) => node.next.filter((key) => key !== node.key);
			const end = waiting.find((node) => onward(node).length === 0);
			if (end !== undefined)
				return { node: end, rule, why: "nothing more can be done, and it never did" };
			const keys = new Set(waiting.map((node) => node.key));
			const state = new Map(); // key → "on" while it is gone through, "done" after
			const loops = (node) => {
				state.set(node.key, "on");
				for (const key of onward(node)) {
					if (!keys.has(key)) continue;
					if (state.get(key) === "on") return true;
					if (state.get(key) === undefined && loops(nodes.get(key))) return true;
				}
				state.set(node.key, "done");
				return false;
			};
			const round = waiting.find((node) => state.get(node.key) === undefined && loops(node));
			if (round !== undefined)
				return { node: round, rule, why: "what can be done goes round, and never gets there" };
		}
		return null;
	}
	// Runs from anywhere a component of a spec may be, and not only from where a story leads:
	// what holds then holds whatever came before. A failure found there may start where nothing
	// leads, so a way to where it starts is looked for from the stories, every way: `reachable`
	// says in how many acts one was found, or null.
	anywhere(spec, { seed = 1, runs = 100, steps = 10, depth = 6, states = 2000 } = {}) {
		const name = typeof spec === "string" ? spec : spec.name;
		let made = 0;
		const walk = (choices, options = {}) => {
			const size = this.size ?? "wide";
			const scope = this.names.scope;
			if (scope === null) throw new Error("No scope to make instances in: the names say none");
			const values = new Values({ scope, size });
			// The start is made from the first choices, which are kept as what makes it again.
			values.instance(values.specNamed(name), choices);
			const from = { start: new Drawn(name, [...choices.taken], size), acts: [], title: name };
			return this.walk(choices, { steps, from, ...options });
		};
		const failure = trial(
			(choices) => {
				made += 1;
				walk(choices);
			},
			{ seed, runs },
		);
		if (failure === null) return new Exploration("anywhere", { runs: made });
		if (!(failure.error instanceof Broke)) throw failure.error;
		let found = null;
		let started = null;
		const onEnd = (place, session) => {
			found = this.runOf(place, session, failure.choices);
		};
		try {
			walk(Choices.replay(failure.choices), { onEnd });
		} catch (error) {
			if (!(error instanceof Broke)) throw error;
		}
		// Where it started, as a state: what a way from a story has to lead to.
		const first = this.open({ start: found.story.start, acts: [] }, []);
		if (first !== null) {
			started = first.driver.signature();
			first.stop();
		}
		return new Exploration("anywhere", {
			runs: failure.run + 1,
			failure: found,
			reachable: (started === null ? null : this.actsTo(started, { depth, states })) ?? false,
		});
	}
	// How many acts lead from where a story starts or ends to a state: null when none of the
	// states within `depth` is it.
	actsTo(signature, { depth = 6, states = 2000 } = {}) {
		const seen = new Set();
		let queue = this.starts.map((from) => ({ from, actions: [] }));
		for (let at = 0; at <= depth && queue.length > 0; at += 1) {
			const next = [];
			for (const node of queue) {
				const session = this.open(node.from, []);
				if (session === null) continue;
				for (const action of node.actions) session.take(action);
				const here = session.driver.signature();
				if (here === signature) {
					session.stop();
					return node.from.acts.length + node.actions.length;
				}
				if (seen.has(here) || session.failed || seen.size >= states) {
					session.stop();
					continue;
				}
				seen.add(here);
				const values = this.valuesFor(session.driver, "small");
				const move = (choices) => this.moves.next(session.driver, choices, values, this.names);
				for (const { value } of every(move))
					if (value !== null) next.push({ from: node.from, actions: [...node.actions, value] });
				session.stop();
			}
			queue = next;
		}
		return null;
	}
}

// What checking a book found: its stories' runs, what exploring found, what was covered and
// what wasn't (`missing`, when the book says how much must be), the level it ran at, and how
// many acts were left out for needing more than that.
export class Report {
	constructor(
		book,
		{ level, stories = [], explorations = [], coverage = new Coverage(), missing = [] },
	) {
		this.title = book.title;
		this.level = level;
		this.stories = stories;
		this.explorations = explorations;
		this.coverage = coverage;
		this.missing = missing;
	}
	get skipped() {
		return this.stories.reduce((count, run) => count + run.skipped.length, 0);
	}
	// "ok", "broken" when something doesn't hold or isn't covered, "error" when something
	// couldn't be told.
	get verdict() {
		const verdicts = [...this.stories, ...this.explorations].map((one) => one.verdict);
		if (verdicts.includes("error")) return "error";
		return verdicts.includes("broken") || this.missing.length > 0 ? "broken" : "ok";
	}
	get ok() {
		return this.verdict === "ok";
	}
	toString() {
		const lines = [`${this.title}: ${this.verdict}, at ${this.level}`];
		for (const run of this.stories) {
			lines.push(`  ${run.ok ? "✓" : "✗"} ${run.story.title}`);
			if (!run.ok) for (const result of run.results) lines.push(`      ${result}`);
		}
		for (const exploration of this.explorations)
			lines.push(String(exploration).replace(/^/gm, "  "));
		for (const line of this.missing) lines.push(`  not covered: ${line}`);
		if (this.skipped > 0) lines.push(`  ${this.skipped} acts need more than ${this.level}`);
		return lines.join("\n");
	}
}

// A book, checked: its stories run, and explored as `explore` says: `{ random: { seed, runs,
// steps }, exhaustive: { depth, states }, anywhere: { spec, … } }`, each when it is said. With
// nothing given it runs in memory, or on the tree its names say how to show: nothing more is
// needed to know whether a book holds.
export const check = (
	book,
	{ environment = null, names = null, explore = {}, size = null } = {},
) => {
	const explorer = new Explorer(book, { environment, names, size });
	const stories = book.stories.map((story) => {
		const run = story.run({ names: explorer.names, environment: explorer.environment });
		explorer.coverage.note(run.driver);
		run.driver.stop();
		return run;
	});
	const explorations = [];
	if (explore.random)
		explorations.push(explorer.random(explore.random === true ? {} : explore.random));
	if (explore.exhaustive)
		explorations.push(explorer.exhaustive(explore.exhaustive === true ? {} : explore.exhaustive));
	if (explore.anywhere) {
		const { spec, ...options } = explore.anywhere;
		explorations.push(explorer.anywhere(spec, options));
	}
	return new Report(book, {
		level: explorer.environment.level,
		stories,
		explorations,
		coverage: explorer.coverage,
		missing: explorer.coverage.missing(book.cover),
	});
};

// Everything a story, a book and what is found of them is made of, as one vocabulary: what
// goes to plain data and back, and to components and back (`extra/vocabulary`).
const TEXT = new StringType();
const NUMBER = new NumberType();
export const VOCABULARY = new Vocabulary([
	...STORY_KINDS,
	...MOVE_KINDS,
	new Kind("Drawn", Drawn, { spec: TEXT, choices: listOf(NUMBER), size: TEXT }),
	new Kind("Coverage", Coverage, { specs: DATA, messages: DATA, fields: DATA }),
	new Kind("Exploration", Exploration, {
		mode: TEXT,
		runs: NUMBER,
		states: NUMBER,
		failure: orNull(isA(Run)),
		complete: DATA,
		reachable: DATA,
	}),
	new Kind("Report", Report, {
		title: TEXT,
		level: TEXT,
		stories: listOf(isA(Run)),
		explorations: listOf(isA(Exploration)),
		coverage: isA(Coverage),
		missing: listOf(TEXT),
	}),
]);
