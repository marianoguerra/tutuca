// Choices: a list of whole numbers that says everything a run chose. What is tried at random,
// what is tried every way, what is made smaller once it fails and what is run again are the
// same run, told apart only by where its choices come from.
import { Seeded } from "./seeded.js";

// Thrown to give a run up: what was chosen made nothing valid, and it says nothing either way.
export class Discard extends Error {
	constructor(why = "nothing valid was made") {
		super(why);
		this.name = "Discard";
	}
}

// Where choices are taken from, and those taken. `next(n)` gives one from 0 up to n, never n.
// `taken` is every choice in order, and `sizes` how many there were to choose from each time.
// `marks` are where whoever chooses said a part of the run begins (`mark()`): a step of a
// walk, an item of a list. A failing run is made simpler a whole part at a time first.
export class Choices {
	constructor(next) {
		this.next = next;
		this.taken = [];
		this.sizes = [];
		this.marks = [];
	}
	// What is chosen from here on is another part of the run.
	mark() {
		if (this.marks.at(-1) !== this.taken.length) this.marks.push(this.taken.length);
	}
	// Choices that follow from a seed: the same seed, the same choices.
	static random(seed = 1) {
		const seeded = new Seeded({ seed });
		return new Choices((n) => Math.floor(seeded.random() * n));
	}
	// The choices of a list, in order: one that is too high for what there is to choose from is
	// the highest there is, and past the end of the list every choice is the first.
	static replay(list) {
		let at = 0;
		return new Choices((n) => {
			const chosen = at < list.length ? Math.min(list[at], n - 1) : 0;
			at += 1;
			return chosen;
		});
	}
	// One of n, from 0: the lower, the simpler. Nothing to choose from gives the run up.
	pick(n) {
		if (!Number.isInteger(n) || n < 1) throw new Discard("there was nothing to choose from");
		const chosen = this.next(n);
		this.taken.push(chosen);
		this.sizes.push(n);
		return chosen;
	}
	// A whole number from min to max, both included: min is the simplest.
	int(min, max) {
		return min + this.pick(max - min + 1);
	}
	// One of the items: the first is the simplest.
	of(items) {
		return items[this.pick(items.length)];
	}
	bool() {
		return this.pick(2) === 1;
	}
}

// Whether a list of choices is simpler than another: shorter, or as long and lower at the
// first place they differ.
export const isSimpler = (a, b) => {
	if (a.length !== b.length) return a.length < b.length;
	for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] < b[i];
	return false;
};

// A list with another value at a place.
const lowered = (list, at, value) => [...list.slice(0, at), value, ...list.slice(at + 1)];

// The simplest list found that still fails, from one that does. `fails(list)` runs a list and
// gives the choices it really took when it failed, and null when it didn't. The parts of the
// run are taken out first, one and two at a time (`marks` says where they begin in `list`,
// and what `fails` gives may say where they begin in what it took, as its own `marks`): a
// chunk that isn't a part leaves what follows it to mean something else. Then chunks are
// taken out, then each choice is lowered, until nothing more can be, or `tries` runs were made.
export const shrink = (list, fails, { tries = 2000, marks = [] } = {}) => {
	let best = list;
	let parts = marks;
	let left = tries;
	const attempt = (candidate) => {
		if (left <= 0 || !isSimpler(candidate, best)) return false;
		left -= 1;
		const taken = fails(candidate);
		if (taken === null || !isSimpler(taken, best)) return false;
		best = taken;
		parts = taken.marks ?? [];
		return true;
	};
	const without = (from, to) => [...best.slice(0, from), ...best.slice(to)];
	for (let improved = true; improved && left > 0; ) {
		improved = false;
		for (const many of [2, 1])
			for (let at = parts.length - many; at >= 0; at -= 1) {
				const ends = [...parts, best.length];
				if (at + many < ends.length && attempt(without(ends[at], ends[at + many]))) improved = true;
			}
		for (let size = 8; size >= 1; size = Math.floor(size / 2))
			for (let at = best.length - size; at >= 0; at -= 1)
				if (attempt([...best.slice(0, at), ...best.slice(at + size)])) improved = true;
		for (let at = 0; at < best.length; at += 1) {
			if (best[at] === 0) continue;
			if (attempt(lowered(best, at, 0))) {
				improved = true;
				continue;
			}
			// The lowest that still fails, looked for by halves.
			let low = 0;
			let high = best[at];
			while (high - low > 1 && left > 0) {
				const middle = low + Math.floor((high - low) / 2);
				if (at < best.length && attempt(lowered(best, at, middle))) {
					improved = true;
					high = best[at] ?? 0;
				} else low = middle;
			}
		}
	}
	return best;
};

// What a trial found: the choices of the simplest run that failed, and what it threw.
export class Failure {
	constructor(choices, error, { seed = null, run = null } = {}) {
		this.choices = choices;
		this.error = error;
		this.seed = seed;
		this.run = run; // Which run of the trial failed first, from 0.
	}
	toString() {
		return `Failed with the choices [${this.choices.join(", ")}]: ${this.error?.message ?? this.error}`;
	}
}

// One run of a body with the choices of a list: what it gave, or what it threw. `discarded`
// says the run was given up.
export const runWith = (body, list) => {
	const choices = Choices.replay(list);
	const { taken, marks } = choices;
	try {
		return { choices: taken, marks, value: body(choices), error: null, discarded: false };
	} catch (error) {
		const discarded = error instanceof Discard;
		return { choices: taken, marks, value: undefined, error, discarded };
	}
};

// A body tried on many runs, each with choices of its own. A body that throws has failed
// (one that throws a Discard is given up, and counts for nothing). The first that fails is
// made as simple as can be, and given as a Failure; null when none did. When every run was given
// up nothing was tried, and that is thrown: it isn't that none failed.
export const trial = (body, { seed = 1, runs = 100, tries = 2000 } = {}) => {
	let discarded = 0;
	let lastDiscard = null;
	for (let run = 0; run < runs; run += 1) {
		const choices = Choices.random(seed * 7919 + run);
		try {
			body(choices);
			continue;
		} catch (error) {
			if (error instanceof Discard) {
				discarded += 1;
				lastDiscard = error;
				continue;
			}
		}
		const fails = (list) => {
			const tried = runWith(body, list);
			if (tried.error === null || tried.discarded) return null;
			// The choices it took, with where their parts begin.
			return Object.assign([...tried.choices], { marks: tried.marks });
		};
		const simplest = [...shrink(choices.taken, fails, { tries, marks: choices.marks })];
		return new Failure(simplest, runWith(body, simplest).error, { seed, run });
	}
	if (runs > 0 && discarded === runs)
		throw new Error(`Nothing was tried: all ${runs} runs were given up: ${lastDiscard.message}`);
	return null;
};

// A trial that throws what it found: for a test.
export const mustHold = (body, options = {}) => {
	const failure = trial(body, options);
	if (failure !== null) {
		const error = new Error(String(failure));
		error.cause = failure.error;
		error.failure = failure;
		throw error;
	}
};

// Every way a body can choose, each run once: `{ choices, value }` for each run that wasn't
// given up, in the order of their choices. It ends when what there is to choose from does:
// `most` runs at most.
export function* every(body, { most = Infinity } = {}) {
	let list = [];
	for (let count = 0; count < most; count += 1) {
		const choices = Choices.replay(list);
		let value;
		let discarded = false;
		try {
			value = body(choices);
		} catch (error) {
			if (!(error instanceof Discard)) throw error;
			discarded = true;
		}
		if (!discarded) yield { choices: choices.taken, value };
		// The next: the last choice that had another after it takes it, and what followed is dropped.
		let at = choices.taken.length - 1;
		while (at >= 0 && choices.taken[at] >= choices.sizes[at] - 1) at -= 1;
		if (at < 0) return;
		list = [...choices.taken.slice(0, at), choices.taken[at] + 1];
	}
}
