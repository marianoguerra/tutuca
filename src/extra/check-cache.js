import { TreeCache } from "../target.js";

const isObject = (value) => value !== null && typeof value === "object";

// Where two values differ, as the keys that lead there ("" when they differ themselves); null
// when they don't. The same is the very same, or two lists of the same, or two objects of one
// class with the same under every key: what a tree is made of (nodes, steps, messages) is that.
export const differenceOf = (a, b, where = "") => {
	if (a === b || Object.is(a, b)) return null;
	if (!isObject(a) || !isObject(b)) return where;
	if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return where;
	const keys = Object.keys(a);
	if (keys.length !== Object.keys(b).length) return where;
	for (const key of keys) {
		if (!Object.hasOwn(b, key)) return where;
		const found = differenceOf(a[key], b[key], `${where}.${key}`);
		if (found !== null) return found;
	}
	return null;
};

// A cache that checks another: each tree asked of it from outside (a render's root) is asked
// of the other, then made again with nothing kept, and the two must be the same.
export class CheckCache extends TreeCache {
	constructor(inner) {
		super();
		this.inner = inner;
		this.depth = 0; // How many trees are being made inside one another.
		this.isMakingAgain = false;
		this.checked = 0;
	}
	clear() {
		this.inner.clear();
	}
	treeOf(instance, view, inherited, evaluate) {
		if (this.isMakingAgain) return evaluate(inherited);
		this.depth += 1;
		let tree;
		try {
			tree = this.inner.treeOf(instance, view, inherited, evaluate);
		} finally {
			this.depth -= 1;
		}
		if (this.depth === 0) this.check(tree, inherited, evaluate);
		return tree;
	}
	check(tree, inherited, evaluate) {
		this.isMakingAgain = true;
		let again;
		try {
			again = evaluate(inherited);
		} finally {
			this.isMakingAgain = false;
		}
		this.checked += 1;
		const where = differenceOf(tree, again, "tree");
		if (where !== null)
			throw new Error(`A kept tree differs from the tree made again, at ${where}`);
	}
}
