import { Loop } from "./loop.js";
import { AbstractMessage, Reaction } from "./message.js";
import { Element, PathNode, Text } from "./node.js";
import { stepOf } from "./path.js";

export class ViewContext {
	constructor(it, locals = {}) {
		this.it = it;
		this.locals = locals;
	}
	withLocals(locals) {
		return new ViewContext(this.it, { ...this.locals, ...locals });
	}
	loopFor(loopName) {
		throw new Error(`No loop named ${loopName} here: this context knows no loops`);
	}
	localsFor(localsName) {
		throw new Error(`No locals named ${localsName} here: this context knows no locals`);
	}
	lookupProvided(name) {
		throw new Error(`Nothing is provided here, ${name} or other: this context knows no providers`);
	}
}

export class ViewExpression {
	parts() {
		return [];
	}
	eval(_context) {
		throw new Error(`${this.constructor.name} doesn't say how it is evaluated`);
	}
}

const evalValues = (object, context) => {
	const result = {};
	for (const [name, value] of Object.entries(object)) result[name] = evalPart(value, context);
	return result;
};

export const evalPart = (part, context) => {
	if (part instanceof ViewExpression) return part.eval(context);
	if (part instanceof Element)
		return new Element(
			part.tag,
			evalValues(part.attrs, context),
			evalValues(part.events, context),
			evalChildren(part.children, context),
			part.ns,
		);
	if (part instanceof PathNode)
		return new PathNode(part.steps, evalChildren(part.children, context), part.identity);
	// A list of parts (an element's reactions to one type of event) is each of them.
	if (Array.isArray(part)) return part.map((item) => evalPart(item, context));
	return part;
};

const toNodes = (result) => {
	if (Array.isArray(result)) return result.flatMap(toNodes);
	if (result === null || result === undefined || typeof result === "boolean") return [];
	if (typeof result === "string" || typeof result === "number") return [new Text(String(result))];
	return [result];
};

const evalChildren = (children, context) =>
	children.flatMap((child) => toNodes(evalPart(child, context)));

export const evalNodes = (view, context) => toNodes(evalPart(view, context));

export const evalView = (view, context) => {
	const nodes = evalNodes(view, context);
	if (nodes.length !== 1) throw new Error(`A view gives one node; this one gave ${nodes.length}`);
	return nodes[0];
};

export class Field extends ViewExpression {
	constructor(name) {
		super();
		this.name = name;
	}
	eval(context) {
		return context.it[this.name];
	}
}

export class Local extends ViewExpression {
	constructor(name) {
		super();
		this.name = name;
	}
	eval(context) {
		if (!Object.hasOwn(context.locals, this.name))
			throw new Error(`No local named ${this.name} here`);
		return context.locals[this.name];
	}
}

export class Property extends ViewExpression {
	constructor(source, name) {
		super();
		this.source = source;
		this.name = name;
	}
	parts() {
		return [this.source];
	}
	eval(context) {
		return evalPart(this.source, context)[this.name];
	}
}

// A function of `it`, called with what its parts give: a query that takes something.
export class Call extends ViewExpression {
	constructor(name, ...args) {
		super();
		this.name = name;
		this.args = args;
	}
	parts() {
		return this.args;
	}
	eval(context) {
		const called = context.it[this.name];
		if (typeof called !== "function") throw new Error(`${this.name} isn't something to call`);
		const args = this.args.map((arg) => evalPart(arg, context));
		return called.apply(context.it, args);
	}
}

export class If extends ViewExpression {
	constructor(test, whenTrue, otherwise = null) {
		super();
		this.test = test;
		this.whenTrue = whenTrue;
		this.otherwise = otherwise;
	}
	parts() {
		return [this.test, this.whenTrue, this.otherwise];
	}
	eval(context) {
		return evalPart(evalPart(this.test, context) ? this.whenTrue : this.otherwise, context);
	}
}

export class Send extends ViewExpression {
	constructor(name, args = {}, expects = null) {
		super();
		this.name = name;
		this.args = args;
		this.expects = expects; // What its args are expected to look like: the message keeps it.
	}
	parts() {
		return Object.values(this.args);
	}
	eval(context) {
		return new AbstractMessage(this.name, evalValues(this.args, context), this.expects);
	}
}

export class On extends ViewExpression {
	constructor(send, options = {}) {
		super();
		this.send = send;
		this.options = options;
	}
	parts() {
		return [this.send];
	}
	eval(context) {
		return new Reaction(evalPart(this.send, context), this.options);
	}
}

export const collectionOf = (context, source) =>
	typeof source === "string" ? context.it[source] : source.collectionIn(context);

export const stepIn = (context, source, collection, key) =>
	typeof source === "string"
		? stepOf(collection, source, key)
		: source.stepFor(collection, key, context);

// A source that names no loop is gone over as a loop that says nothing does: every entry.
const everyEntry = new Loop();

export const loopEntries = (context, source, collection) =>
	typeof source !== "string" && typeof source.entriesIn === "function"
		? source.entriesIn(context, collection)
		: everyEntry.entries(context.it, collection);

export const sourceEntries = (context, source) => {
	const collection = collectionOf(context, source);
	return loopEntries(context, source, collection).map((entry) => ({
		...entry,
		step: stepIn(context, source, collection, entry.key),
	}));
};

export class Each extends ViewExpression {
	constructor(source, body) {
		super();
		this.source = source;
		this.body = body;
	}
	parts() {
		return this.source instanceof ViewExpression ? [this.source, this.body] : [this.body];
	}
	eval(context) {
		return sourceEntries(context, this.source).map(
			({ step, locals, identity }) =>
				new PathNode([step], evalNodes(this.body, context.withLocals(locals)), identity),
		);
	}
}

export class LoopOf {
	constructor(loopName) {
		this.loopName = loopName;
	}
	loopIn(context) {
		const loop = context.loopFor(this.loopName);
		if (loop.of === null || loop.of === undefined)
			throw new Error(`The loop ${this.loopName} doesn't say what it is of`);
		return loop;
	}
	collectionIn(context) {
		return collectionOf(context, this.loopIn(context).of);
	}
	stepFor(collection, key, context) {
		return stepIn(context, this.loopIn(context).of, collection, key);
	}
	entriesIn(context, collection) {
		return this.loopIn(context).entries(context.it, collection);
	}
}

export class WithLocals extends ViewExpression {
	constructor(name, child) {
		super();
		this.name = name;
		this.child = child;
	}
	parts() {
		return [this.child];
	}
	eval(context) {
		const { value: _value, key: _key, ...locals } = context.localsFor(this.name);
		return evalNodes(this.child, context.withLocals(locals));
	}
}
