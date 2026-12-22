import { isComponent } from "./component.js";
import { EntryStep, FieldStep, Path, stepOf } from "./path.js";
import { infoOf, isRecord } from "./record.js";

export class Delivery {
	constructor(root, handled) {
		this.root = root;
		this.handled = handled;
	}
}

const handleWith = (root, path, handlerIn, what, context) => {
	const instance = path.getIn(root);
	if (!isComponent(instance)) return new Delivery(root, false);
	const handler = handlerIn(infoOf(instance).spec);
	if (handler === null) return new Delivery(root, false);
	return new Delivery(handler.handle(root, path, what, context), true);
};

export const deliverMessage = (root, path, message, context) =>
	handleWith(root, path, (spec) => spec.handlerFor(message.name), message.args, context);

export const componentPathAt = (root, path) =>
	[path, ...path.ancestors()].find((candidate) => isComponent(candidate.getIn(root))) ?? path;

export const deliverAnswer = (root, path, answer, context) => {
	const handlerIn = (spec) => spec.answerHandlerFor(answer.askName, answer.outcome);
	return handleWith(root, path, handlerIn, answer.value, context);
};

// Data written as it is, whose entries may hold components. Anything else (a date, a node of a
// page) is a value of its own, and isn't looked into.
const isPlain = (value) => {
	if (value === null || typeof value !== "object") return false;
	if (Array.isArray(value)) return true;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
};

const mayHold = (value) => isRecord(value) || isPlain(value);

// What a collection holds that may be or hold a component, each with its path.
const entriesOf = (held, path, stepTo) =>
	(Array.isArray(held) ? [...held.entries()] : Object.entries(held))
		.filter(([, item]) => mayHold(item))
		.map(([key, item]) => [item, path.append(stepTo(key))]);

const inField = (record, path, field) => {
	const held = record[field];
	if (isPlain(held)) return entriesOf(held, path, (key) => stepOf(held, field, key));
	return isRecord(held) ? [[held, path.append(new FieldStep(field))]] : [];
};

const contentsOf = (value, path) =>
	isRecord(value)
		? Object.keys(infoOf(value).spec.fields).flatMap((field) => inField(value, path, field))
		: entriesOf(value, path, (key) => new EntryStep(key));

// Where the component with that id is in the root, or null when it is nowhere in it: through
// the fields of records, the lists and maps in them, and the plain data those hold. It is
// looked for around `was`, where it used to be: in the list or map that was in, then in all
// that what holds that has, and so on up to the root; in each, what is less deep first.
const pathToId = (root, id, was) => {
	const seen = new Set();
	const search = (level) => {
		while (level.length > 0) {
			const fresh = [];
			for (const [value, path] of level) {
				if (infoOf(value)?.id === id) return path;
				// What is in many places is looked into once.
				if (seen.has(value)) continue;
				seen.add(value);
				fresh.push([value, path]);
			}
			level = fresh.flatMap(([value, path]) => contentsOf(value, path));
		}
		return null;
	};
	// Its place in the root itself, when it was reached through what a component provides.
	const place = was.walk(root).place ?? new Path();
	for (let at = place; !at.isRoot; at = at.parent()) {
		const above = at.parent();
		const holder = above.getIn(root);
		if (!mayHold(holder)) continue;
		const { field } = at.steps.at(-1);
		const beside = isRecord(holder) && field !== undefined ? inField(holder, above, field) : [];
		const found = search(beside) ?? search([[holder, above]]);
		if (found !== null) return found;
	}
	return place.isRoot ? search([[root, place]]) : null;
};

export class Address {
	// What `find` found in the roots it looked in: who asks whether it is there asks next where.
	#found = null;
	constructor(path, id) {
		this.path = path;
		this.id = id;
	}
	static of(root, path) {
		const instance = path.getIn(root);
		return isComponent(instance) ? new Address(path, infoOf(instance).id) : null;
	}
	leadsTo(root) {
		return infoOf(this.path.getIn(root))?.id === this.id;
	}
	// The path to it in this root: the one it had, or the one it has now if it moved (an item
	// whose list lost, got or sorted others). Null when it is no longer there.
	find(root) {
		if (this.leadsTo(root)) return this.path;
		if (!mayHold(root)) return null;
		this.#found ??= new WeakMap();
		if (!this.#found.has(root)) this.#found.set(root, pathToId(root, this.id, this.path));
		return this.#found.get(root);
	}
	toString() {
		return `${this.path}#${this.id}`;
	}
}
