// Rules: what holds over a whole run, told of each thing done and of the end.
import { quoted } from "../util/find.js";
import { reaches } from "./environment.js";
import { Transition } from "./host.js";
import { Changes, plainOf } from "./story-acts.js";
import { sameData } from "./vocabulary.js";

// What holds over a whole run. `start(stage)` gives what follows one run: a monitor, with
// `after(step)` for the start (`step.act` is null) and each thing done, and `end()`. Each
// gives why the rule is broken, or null. One whose `end` lets time pass says `passesTime`: it is
// asked after the others. One that drives something of its own says `stop()`. `state` is what
// the monitor remembers, as plain data: two runs at the same state of the driver are at the same
// place only when their monitors remember the same.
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
