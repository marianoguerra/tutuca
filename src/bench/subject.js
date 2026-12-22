// What a bench has on it: an example, live. One run on one driver, where its story's acts are
// taken one at a time, forwards and back, and where whatever is done by hand (an event on what
// is shown, an answer, time let through) is an act too, so that what was done reads, runs
// again and is kept as a story. Beside it, the example's book checked and explored.
// It shows on whatever it is given (`extra/environment`): nothing here needs a page, and what
// it says of itself (`said()`) is plain data.
import { componentPathAt } from "../deliver.js";
import { reaches, Tree } from "../extra/environment.js";
import { check, Explorer, VOCABULARY } from "../extra/explore.js";
import { Book, Story } from "../extra/story.js";
import { Answers, Elapses, Names, Sends, Start } from "../extra/story-acts.js";
import { toHTML } from "../extra/to-html.js";
import { Message } from "../message.js";
import { registerAnswerers } from "../porcelain/app.js";
import { sourceOf } from "../porcelain/story.js";
import { infoOf } from "../record.js";
import { APP_TITLE } from "./example.js";

// A root that is given: where a run goes on from what was left, by another run or by the
// example itself when it has no story. It isn't data: it is a start of the bench's own.
export class Given extends Start {
	constructor(root) {
		super();
		this.root = root;
	}
	make() {
		return this.root;
	}
	toString() {
		return "where it was left";
	}
}

const resultSaid = (result) => ({
	text:
		result.act === null
			? result.at === "end"
				? "at the end"
				: "at the start"
			: `${result.number}. ${result.act}`,
	outcome: result.outcome,
	why: result.why,
});
// A run as values: what became of each act, and why.
export const runSaid = (run) => ({
	title: run.story.title,
	ok: run.ok,
	acts: run.results.map(resultSaid),
});
// Something lint found, as values.
export const issueSaid = (issue) => ({
	level: issue.level,
	place: issue.place,
	message: issue.message,
});
const pretty = (value) => {
	try {
		return JSON.stringify(VOCABULARY.said(value), null, 2) ?? "";
	} catch (error) {
		return `It can't be written down: ${error.message}`;
	}
};
// An act as it is written short, and as it says itself when there is no way to write it.
const written = (act) => {
	try {
		return sourceOf(act);
	} catch {
		return String(act);
	}
};
// The value an answer was typed as: data when it reads as data, and the text when not.
const typedValue = (text) => {
	if (text.trim() === "") return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
};

export class Subject {
	// `environment` is what the run under way is shown on: the tree of the example's views
	// unless given. `live` says that time passes by itself (`tick`) and that asks go to whoever
	// answers them once the story's acts are done: what a page wants, and a test doesn't.
	// `requestTurn(run)` is how what comes later (a promise's answer) gets its turn when it is
	// live: with none, it waits for `tick`.
	constructor(example, { environment = null, live = false, requestTurn = null } = {}) {
		this.example = example;
		this.requestTurn = requestTurn;
		const said = example.book?.names ?? new Names({ scope: example.scope });
		// What runs beside the one shown is shown on a tree: the book's, or the example's views.
		this.tree = new Tree(said.target ?? (() => example.target()));
		this.environment = environment ?? this.tree;
		this.names = new Names({
			...said,
			on: { ...example.hostOptions.on, ...said.on },
			scope: said.scope ?? example.scope,
		});
		// The example's book, or one of its root alone.
		this.book =
			example.book ??
			new Book(
				APP_TITLE,
				{ stories: [new Story(APP_TITLE, { start: new Given(example.root) })] },
				this.names,
			);
		this.kept = []; // The stories kept of what exploring found.
		this.live = live;
		this.holding = false; // Whether every ask waits to be answered by hand.
		this.onChange = () => {}; // Called when it changed with nobody asking: a tick, an event.
		this.title = "";
		this.story = null;
		this.session = null;
		this.acts = []; // The acts of the run under way, and how many of them were taken.
		this.cursor = 0;
		this.carried = false;
		this.touched = false; // Whether anything was done to it by hand.
		this.changes = []; // What carrying it from another run did to what didn't fit, a line each.
		this.pending = 0; // The time that passed, live, while something waited for it.
		this.report = null; // The book, checked: made when it is first asked for.
		this.found = []; // What exploring found, the last of each mode.
		this.issues = example.lint();
		this.forgetAnswerers = () => {}; // Takes who answers what the run asks out of its scope.
	}
	get stories() {
		return [...this.book.stories, ...this.kept];
	}
	get titles() {
		return this.stories.map((story) => story.title);
	}
	get driver() {
		return this.session?.driver ?? null;
	}
	// Every ask the components answer, and the book holds: what is held when all are.
	get asks() {
		const names = new Set(this.book.hold);
		for (const spec of this.example.specs)
			for (const name of Object.keys(spec.answers ?? {})) names.add(name);
		return [...names];
	}
	// A story is put on the bench, all its acts taken: `upTo` of them when it is said. From
	// `root` it goes on from where something was left, with no acts of its own.
	start(title = this.titles[0], { root = null, upTo = null, changes = [] } = {}) {
		const story = this.stories.find((one) => one.title === title) ?? null;
		if (story === null) throw new Error(`No story named ${title}`);
		this.title = title;
		this.story = story;
		this.carried = root !== null;
		this.changes = changes;
		if (root !== null) {
			this.story = new Story(title, { start: new Given(root), rules: story.rules });
			this.story.book = story.book;
		}
		this.acts = [...this.story.acts];
		this.replay(upTo ?? this.acts.length);
		return this;
	}
	// The run again from its start, with the first `count` acts taken.
	replay(count) {
		this.leave();
		const { names, environment } = this;
		const session = this.story.session({ names, environment });
		this.session = session;
		this.cursor = 0;
		this.pending = 0;
		const { driver } = session;
		this.sayAnswerers();
		// What a page does to what is shown is done as an act: a message, where it arrived.
		if (driver.target !== null && reaches(driver.level, "dom"))
			driver.target.onMessage = (path, message) => {
				this.did(new Sends(message, componentPathAt(driver.root, path)));
				this.onChange();
			};
		if (this.requestTurn !== null)
			driver.host.requestTurn = (run) =>
				this.requestTurn(() => {
					if (this.session !== session) return;
					const { root } = driver;
					run();
					if (driver.root !== root) this.onChange();
				});
		this.hold();
		while (this.cursor < Math.min(count, this.acts.length)) this.step();
		return this;
	}
	// The example's `asks` are said in the scope of the run's root while the run is on the bench,
	// and one run at a time: the next may be in the same scope.
	sayAnswerers() {
		this.forgetAnswerers();
		const root = this.driver?.root ?? null;
		if (root !== null)
			this.forgetAnswerers = registerAnswerers(root, this.example.hostOptions.asks ?? []);
	}
	// Which asks wait for the bench: every one when it holds; else those nobody answers, and
	// with them the book's and those the acts answer, unless the acts are done and it is live.
	hold() {
		const { driver } = this;
		if (driver === null) return;
		const answered = this.acts
			.filter((act) => act instanceof Answers)
			.map((act) => (typeof act.ask === "string" ? act.ask : act.ask.name));
		const atEnd = this.cursor >= this.acts.length;
		// Who answers is said in the scope the root was made in, or in one around it.
		const scope = infoOf(driver.root)?.scope ?? null;
		const unanswered = this.asks.filter((name) => (scope?.find("asks", name) ?? null) === null);
		const held = this.holding
			? this.asks
			: this.live && atEnd
				? unanswered
				: [...new Set([...unanswered, ...this.book.hold, ...answered])];
		driver.host.holds.splice(0, driver.host.holds.length, ...held);
	}
	// The next act is taken.
	step() {
		if (this.cursor >= this.acts.length) return this;
		this.session.take(this.acts[this.cursor]);
		this.cursor += 1;
		this.hold();
		return this;
	}
	back() {
		return this.replay(Math.max(0, this.cursor - 1));
	}
	play() {
		while (this.cursor < this.acts.length) this.step();
		return this;
	}
	restart() {
		return this.replay(0);
	}
	// Something is done by hand: it is the next act, and what was after it is gone.
	did(act) {
		this.settleTime();
		this.acts.length = this.cursor;
		this.acts.push(act);
		this.touched = true;
		return this.step();
	}
	answer(ask, outcome = "ok", text = "") {
		const value =
			outcome === "error" ? new Error(text === "" ? "refused" : text) : typedValue(text);
		return this.did(new Answers(ask, outcome, outcome === "unhandled" ? null : value));
	}
	elapse(milliseconds) {
		return this.did(new Elapses(milliseconds));
	}
	// Time passes until the first thing that waits for it is due.
	letPass() {
		const { driver } = this;
		this.settleTime(); // The time that passed already is part of the wait.
		if (driver.timers.length === 0) return this;
		const due = Math.min(...driver.timers.map((timer) => timer.due));
		return this.elapse(Math.max(0, due - driver.seeded.now()));
	}
	// The time that passed live is an act once something that waited for it is due, or once
	// something else is done: while nothing waits, no time passes.
	settleTime() {
		const passed = Math.floor(this.pending);
		this.pending = 0;
		if (passed <= 0 || this.driver.timers.length === 0) return;
		this.acts.length = this.cursor;
		this.acts.push(new Elapses(passed));
		this.step();
	}
	// Whether time passing would do anything: it is live, every act is taken, and something
	// waits for time.
	get isWaiting() {
		const { driver } = this;
		if (!this.live || driver === null || this.cursor < this.acts.length) return false;
		return driver.timers.length > 0;
	}
	// So much time passed in the world. It says whether anything changed: what waited for the
	// time is run, and what was answered meanwhile (a promise) is taken in.
	tick(milliseconds) {
		const { driver } = this;
		if (!this.live || driver === null || this.cursor < this.acts.length) return false;
		const [root, taken] = [driver.root, this.cursor];
		if (driver.timers.length > 0) {
			this.pending += milliseconds;
			const due = Math.min(...driver.timers.map((timer) => timer.due)) - driver.seeded.now();
			if (this.pending >= due) this.settleTime();
		}
		driver.settle();
		return driver.root !== root || this.cursor !== taken;
	}
	setLive(live) {
		this.live = live;
		this.hold();
		return this;
	}
	setHolding(holding) {
		this.holding = holding;
		this.hold();
		return this;
	}
	// The book, checked: its stories run, and what they cover.
	checked() {
		this.report ??= check(this.book, { environment: this.tree, names: this.names });
		return this.report;
	}
	// The book explored, at random or every way: what was found replaces what that mode found.
	explore(mode = "random", options = {}) {
		const explorer = new Explorer(this.book, { environment: this.tree, names: this.names });
		const found =
			mode === "exhaustive"
				? explorer.exhaustive({ depth: 5, states: 500, ...options })
				: explorer.random({ runs: 100, ...options });
		found.failure?.driver.stop();
		this.found = [...this.found.filter((one) => one.mode !== found.mode), found];
		return found;
	}
	// The run an exploration found, kept as a story of the bench and put on it.
	keep(mode) {
		const found = this.found.find((one) => one.mode === mode && one.failure !== null);
		if (found === undefined) throw new Error(`Nothing was found ${mode}`);
		const title = `found ${this.kept.length + 1}: ${found.failure.failure?.why ?? "it failed"}`;
		const story = found.failure.asStory(title);
		story.book = this.book;
		this.kept.push(story);
		return this.start(title);
	}
	// The run under way as a story, written short: what is saved of it.
	get source() {
		const acts = this.acts.slice(0, this.cursor);
		if (this.story.start instanceof Given) return acts.map(written).join(",\n");
		return sourceOf(new Story(this.title, { start: this.story.start, acts }));
	}
	// Whether anything was done to it by hand, or it goes on from where another was left: what
	// is worth carrying on from when its source changes.
	get isTouched() {
		return this.carried || this.touched;
	}
	// Something asked of it by name, and what it says of itself after: what a bench's ask is
	// answered with.
	perform(op, args = {}) {
		if (this.session === null) throw new Error("Nothing is on the bench");
		const ops = {
			look: () => this,
			start: () => this.start(args.title),
			step: () => this.step(),
			back: () => this.back(),
			play: () => this.play(),
			restart: () => this.restart(),
			// A message sent to the root, and any act at all, given as data (`extra/vocabulary`).
			send: () => this.did(new Sends(new Message(args.name, args.args ?? {}))),
			act: () => this.did(VOCABULARY.read(args.act, { scope: this.names.scope })),
			answer: () => this.answer(args.ask, args.outcome, args.text ?? ""),
			letPass: () => this.letPass(),
			elapse: () => this.elapse(args.milliseconds),
			live: () => this.setLive(args.on),
			holding: () => this.setHolding(args.on),
			explore: () => this.explore(args.mode),
			keep: () => this.keep(args.mode),
		};
		if (!Object.hasOwn(ops, op)) throw new Error(`A bench is asked no ${op}`);
		ops[op]();
		return this.said();
	}
	// What it is now, as plain data: what a bench shows.
	said() {
		const { session, driver } = this;
		const report = this.checked();
		const results = session.results;
		const taken = results.filter((result) => result.act !== null);
		const now = driver.seeded.now();
		const failure = results.find(({ outcome }) => outcome === "failed" || outcome === "error");
		return {
			titles: this.titles,
			shown: this.title,
			level: driver.level,
			carried: this.carried,
			changes: this.changes,
			live: this.live,
			holding: this.holding,
			cursor: this.cursor,
			acts: this.acts.map((act, i) => {
				const result = taken[i] ?? null;
				return {
					text: `${i + 1}. ${act}`,
					outcome: result === null ? "pending" : result.outcome,
					why: result?.why ?? "",
				};
			}),
			// What was found wrong outside any act: at the start, and at the end.
			broken: results.filter((result) => result.act === null).map(String),
			ok: failure === undefined,
			source: this.source,
			text: driver.target !== null && !reaches(driver.level, "dom") ? toHTML(driver.tree) : "",
			state: pretty(driver.root),
			// The last of them: every one is the driver's to keep.
			records: driver.records.slice(-200).map(String),
			asked: driver.asked.map(({ ask, args, path }) => ({
				ask,
				args: JSON.stringify(args ?? {}),
				at: String(path),
			})),
			timers: driver.timers.map((timer) => timer.due - now).sort((a, b) => a - b),
			now,
			rules: session.monitors.map(({ rule, monitor }) => ({
				text: String(rule),
				remembers: monitor.state === null ? "" : JSON.stringify(monitor.state),
				broken: results.some((result) => result.rule === String(rule)),
			})),
			stories: report.stories.map(runSaid),
			covered: Object.entries(report.coverage.messages).flatMap(([spec, messages]) =>
				messages.map((name) => `${spec}.${name}`),
			),
			missing: report.coverage.missing("fields"),
			explorations: this.found.map((found) => ({
				mode: found.mode,
				ok: found.ok,
				text: String(found),
				source: found.failure === null ? "" : written(found.failure.asStory("found")),
			})),
			issues: this.issues.map(issueSaid),
		};
	}
	// The run under way is over: what shows it lets go of the page.
	leave() {
		if (this.session === null) return;
		const { target } = this.session.driver;
		this.session.stop();
		this.forgetAnswerers();
		target?.detach?.();
		this.session = null;
	}
}
