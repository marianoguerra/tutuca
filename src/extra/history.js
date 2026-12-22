// Going back and forth through what a root was: a Timeline of roots with a cursor, and a
// HistoryEngine that records one for a Sync and travels by applying a recorded root as a
// change from elsewhere, so the other engines (a storage, peers) follow.
import { Engine } from "./sync.js";

// A root the timeline had, when, and what made it.
export class Entry {
	// origin: "initial", the root before the first change; "change", one made here;
	// "external", one that came from an engine. label: what says more.
	constructor(root, { at = 0, origin = "change", label = "" } = {}) {
		this.root = root;
		this.at = at;
		this.origin = origin;
		this.label = label;
	}
}

// Roots in order, and a cursor at the one shown. Recording after going back drops what was
// after the cursor. Past max entries, the left one of the two closest in time is dropped, so a
// burst of changes thins out and the history keeps its spread; the first and the current stay.
export class Timeline {
	constructor({ max = 1000 } = {}) {
		this.max = max;
		this.entries = [];
		this.cursor = 0;
	}
	get size() {
		return this.entries.length;
	}
	get current() {
		return this.entries[this.cursor] ?? null;
	}
	get atStart() {
		return this.cursor === 0;
	}
	get atEnd() {
		return this.cursor >= this.entries.length - 1;
	}
	begin(entry) {
		this.entries = [entry];
		this.cursor = 0;
		return entry;
	}
	record(entry) {
		this.entries.length = this.cursor + 1;
		this.entries.push(entry);
		this.cursor = this.entries.length - 1;
		while (this.entries.length > this.max) {
			const i = this.closestLeft();
			if (i < 0) break;
			this.entries.splice(i, 1);
			if (i < this.cursor) this.cursor--;
		}
		return entry;
	}
	// The left entry of the two closest in time, sparing the first and the current; -1 when
	// every one is spared. Of pairs as close, the latest.
	closestLeft() {
		let found = -1;
		let closest = Infinity;
		for (let i = 2; i < this.entries.length; i++) {
			const left = i - 1;
			if (left === this.cursor) continue;
			const gap = this.entries[i].at - this.entries[left].at;
			if (gap <= closest) {
				closest = gap;
				found = left;
			}
		}
		return found;
	}
	goto(index) {
		this.cursor = Math.max(0, Math.min(Math.trunc(Number(index)) || 0, this.entries.length - 1));
		return this.current;
	}
	back() {
		return this.goto(this.cursor - 1);
	}
	forward() {
		return this.goto(this.cursor + 1);
	}
	toStart() {
		return this.goto(0);
	}
	toEnd() {
		return this.goto(this.entries.length - 1);
	}
}

// Records the timeline of the root of the Sync it is attached to: an entry per change, made
// here or come from another engine. Travelling applies an entry's root as a change from it:
// it isn't recorded, and every other engine is told. A change made after going back starts a
// new branch from there. clock: what `at` is read from. onChange(timeline): after each change
// and each move. label(change): what an entry made here says.
export class HistoryEngine extends Engine {
	constructor({
		max = 1000,
		clock = () => Date.now(),
		onChange = () => {},
		label = () => "",
	} = {}) {
		super("history", "none");
		this.timeline = new Timeline({ max });
		this.clock = clock;
		this.onChange = onChange;
		this.label = label;
		this.link = null;
	}
	attach(link) {
		this.link = link;
		if (this.timeline.size === 0)
			this.timeline.begin(new Entry(link.root, { at: this.clock(), origin: "initial" }));
		else if (this.timeline.current.root !== link.root)
			// Changed while nobody told it.
			this.timeline.record(new Entry(link.root, { at: this.clock(), origin: "external" }));
	}
	detach() {
		this.link = null;
	}
	commit(change) {
		const { source } = change;
		const entry = new Entry(change.next, {
			at: this.clock(),
			origin: source === null ? "change" : "external",
			label: source === null ? this.label(change) : source.name,
		});
		this.timeline.record(entry);
		this.onChange(this.timeline);
	}
	// Shows the entry the timeline's move leads to.
	travel(move) {
		if (this.link === null || this.timeline.size === 0) return null;
		const before = this.timeline.cursor;
		const entry = move(this.timeline);
		if (this.timeline.cursor !== before || entry.root !== this.link.root)
			this.link.apply(() => entry.root);
		this.onChange(this.timeline);
		return entry;
	}
	goto(index) {
		return this.travel((timeline) => timeline.goto(index));
	}
	back() {
		return this.travel((timeline) => timeline.back());
	}
	forward() {
		return this.travel((timeline) => timeline.forward());
	}
	toStart() {
		return this.travel((timeline) => timeline.toStart());
	}
	toEnd() {
		return this.travel((timeline) => timeline.toEnd());
	}
}
