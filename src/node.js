import { reactionTo } from "./message.js";
import { Path } from "./path.js";

export class Text {
	constructor(value) {
		this.value = value;
	}
}

export class Element {
	constructor(tag, attrs = {}, events = {}, children = [], ns = null) {
		this.tag = tag;
		this.attrs = attrs;
		this.events = events;
		this.children = children;
		this.ns = ns;
	}
}

export class PathNode {
	constructor(steps, children = [], identity = null) {
		this.steps = steps;
		this.children = children;
		this.identity = identity;
	}
}

// The text a node shows: its own, or that of everything in it.
export const textOf = (node) => {
	if (node instanceof Text) return String(node.value);
	return (node?.children ?? []).map(textOf).join("");
};

export const nodeAt = (tree, location) => {
	let node = tree;
	for (const index of location) node = node?.children?.[index];
	return node;
};

export const pathAt = (tree, location) => {
	const steps = [];
	let node = tree;
	for (const index of location) {
		if (node instanceof PathNode) steps.push(...node.steps);
		node = node.children[index];
	}
	return new Path(steps);
};

export const messageAt = (tree, location, eventType, eventContext) => {
	const node = nodeAt(tree, location);
	if (!(node instanceof Element)) return null;
	const reaction = reactionTo(node.events[eventType], eventContext.event);
	return reaction === null ? null : reaction.resolve(eventContext);
};
