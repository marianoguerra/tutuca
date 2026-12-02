import { Element, PathNode, Text } from "../node.js";
import { evalPart, ViewExpression } from "../view.js";

// An expression with what it may give said beside it. It gives what its source gives; to
// whoever goes over a view without evaluating it, it says the values that may be, which a
// source that reads the component can't. A value that isn't among them throws: the list is
// what is true.
export class Among extends ViewExpression {
	constructor(source, values) {
		super();
		this.source = source;
		this.values = values;
	}
	parts() {
		return [this.source, ...this.values];
	}
	eval(context) {
		const value = evalPart(this.source, context);
		if (!this.values.includes(value))
			throw new Error(`${JSON.stringify(value)} isn't among ${JSON.stringify(this.values)}`);
		return value;
	}
}

export class Walker {
	visit(part) {
		if (part instanceof Element) return this.element(part);
		if (part instanceof PathNode) return this.pathNode(part);
		if (part instanceof Text) return this.text(part);
		if (part instanceof ViewExpression) return this.viewExpression(part);
		if (Array.isArray(part)) return this.list(part);
		return this.constant(part);
	}
	element(element) {
		for (const [name, value] of Object.entries(element.attrs)) this.attr(element, name, value);
		for (const [type, value] of Object.entries(element.events)) this.event(element, type, value);
		for (const child of element.children) this.child(element, child);
	}
	attr(_element, _name, value) {
		this.visit(value);
	}
	event(_element, _type, value) {
		this.visit(value);
	}
	child(_element, child) {
		this.visit(child);
	}
	pathNode(pathNode) {
		for (const child of pathNode.children) this.visit(child);
	}
	viewExpression(viewExpression) {
		for (const part of viewExpression.parts()) this.visit(part);
	}
	list(parts) {
		for (const part of parts) this.visit(part);
	}
	text(text) {
		this.constant(text.value);
	}
	constant(_value) {}
}

export const walkViews = (target, walker) => {
	for (const [spec, views] of target.views)
		for (const [viewName, view] of Object.entries(views)) {
			if (typeof walker.view === "function") walker.view(spec, viewName, view);
			else walker.visit(view);
		}
};
