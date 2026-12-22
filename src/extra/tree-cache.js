import { infoOf } from "../record.js";
import { Inherited, TreeCache } from "../target.js";

// What reading a name nobody provides is noted as: nothing provided is something to depend on.
const ABSENT = Symbol("nothing provided");
const valueIn = (provided, name) => (Object.hasOwn(provided, name) ? provided[name] : ABSENT);

const sameStack = (a, b) => a.length === b.length && a.every((name, i) => name === b[i]);

// An Inherited that notes each provided value read through it: `reads`, a Map of name to the
// value read (ABSENT when nothing is provided under it). It is what a tree being made is given
// to read from, and so what knows what its making has read so far.
export class TrackingInherited extends Inherited {
	constructor(viewStack, provided, reads) {
		super(viewStack, provided);
		this.reads = reads;
	}
	pushView(viewName) {
		return new TrackingInherited([viewName, ...this.viewStack], this.provided, this.reads);
	}
	lookupProvided(name) {
		this.reads.set(name, valueIn(this.provided, name));
		return super.lookupProvided(name);
	}
	// What a component in the tree being made read is that tree's own read too, when it is of
	// the very value this one inherits: a value the two don't share was provided in between, by
	// this one or by what it holds, and follows from its instance.
	noteReadsOf(kept) {
		for (const [name, value] of kept.reads)
			if (valueIn(this.provided, name) === value) this.reads.set(name, value);
	}
}

// A tree kept: of which instance, with which view under which view stack, and the provided
// values its making read, its own and those of every component in it.
export class KeptTree {
	constructor(instance, view, viewStack, reads, tree) {
		this.instance = instance;
		this.view = view;
		this.viewStack = viewStack;
		this.reads = reads;
		this.tree = tree;
	}
	// Whether it was made in this place: the same view, under the same stack.
	isAt(view, viewStack) {
		return this.view === view && sameStack(this.viewStack, viewStack);
	}
	// Whether making it again would give the same: the very instance, and everything read as
	// it was.
	holds(instance, provided) {
		if (this.instance !== instance) return false;
		for (const [name, value] of this.reads) if (valueIn(provided, name) !== value) return false;
		return true;
	}
}

// Keeps the last tree of each component, by what it is (its RecordInfo, the same through
// every update) and where it was made (KeptTree.isAt), a few places each.
export class IdentityCache extends TreeCache {
	constructor({ places = 4 } = {}) {
		super();
		this.places = places;
		this.kept = new WeakMap(); // RecordInfo -> KeptTree[]
		this.making = null; // What the tree being made now reads through; null between renders.
		this.hits = 0;
		this.misses = 0;
	}
	clear() {
		this.kept = new WeakMap();
	}
	treeOf(instance, view, inherited, evaluate) {
		const info = infoOf(instance);
		const keptOfIt = this.kept.get(info) ?? [];
		const at = keptOfIt.findIndex((kept) => kept.isAt(view, inherited.viewStack));
		let kept = at === -1 ? null : keptOfIt[at];
		if (kept?.holds(instance, inherited.provided)) this.hits += 1;
		else {
			this.misses += 1;
			kept = this.make(instance, view, inherited, evaluate);
			if (at !== -1) keptOfIt[at] = kept;
			else {
				keptOfIt.push(kept);
				if (keptOfIt.length > this.places) keptOfIt.shift();
			}
			this.kept.set(info, keptOfIt);
		}
		this.making?.noteReadsOf(kept);
		return kept.tree;
	}
	make(instance, view, inherited, evaluate) {
		const { viewStack, provided } = inherited;
		const outer = this.making;
		const making = new TrackingInherited(viewStack, provided, new Map());
		this.making = making;
		try {
			const tree = evaluate(making);
			return new KeptTree(instance, view, viewStack, making.reads, tree);
		} finally {
			this.making = outer;
		}
	}
}
