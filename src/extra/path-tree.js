import { isComponent } from "../component.js";
import { PathNode } from "../node.js";
import { Path } from "../path.js";
import { infoOf } from "../record.js";

// A place a tree shows something from, and the places shown from inside it: the path there,
// what is there in the root, and the name of its spec when it is a component.
export class PathTree {
	constructor(path, value, children = []) {
		this.path = path;
		this.value = value;
		this.children = children;
	}
	get component() {
		return isComponent(this.value) ? infoOf(this.value).specName : null;
	}
	// Itself and every place under it, the outer ones first.
	all() {
		return [this, ...this.children.flatMap((child) => child.all())];
	}
	// The place a path leads to, when the tree shows it: the first, if it shows it twice.
	at(path) {
		return this.all().find((place) => place.path.equals(path)) ?? null;
	}
	lines(depth = 0) {
		const said = this.component === null ? `${this.path}` : `${this.path} ${this.component}`;
		return [`${"  ".repeat(depth)}${said}`, ...this.children.flatMap((c) => c.lines(depth + 1))];
	}
	toString() {
		return this.lines().join("\n");
	}
}

const placesIn = (nodes, path, root) =>
	nodes.flatMap((node) => {
		const children = node?.children ?? [];
		if (!(node instanceof PathNode)) return placesIn(children, path, root);
		const there = path.concat(new Path(node.steps));
		// A path node with no steps is the same place again (the item of a loop, rendered).
		if (node.steps.length === 0) return placesIn(children, path, root);
		return [new PathTree(there, there.getIn(root), placesIn(children, there, root))];
	});

// The places a static tree shows, as its `PathNode`s say them: the root, and under each place
// those shown from inside it. `tree` is what a target made of `root` (`target.tree`).
export const pathTree = (tree, root) =>
	new PathTree(new Path(), root, placesIn([tree], new Path(), root));
