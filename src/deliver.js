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

// Where the component with that id is in the root, or null when it is nowhere in it: through
// the fields of records, the lists and maps in them, and the plain data those hold.
const pathToId = (root, id) => {
	const seen = new Set();
	const visit = (value, path) => {
		if (!(isRecord(value) || isPlain(value)) || seen.has(value)) return null;
		seen.add(value);
		if (!isRecord(value)) return visitEntries(value, path, (key) => new EntryStep(key));
		if (infoOf(value).id === id) return path;
		for (const field of Object.keys(infoOf(value).spec.fields)) {
			const held = value[field];
			const found = isPlain(held)
				? visitEntries(held, path, (key) => stepOf(held, field, key))
				: visit(held, path.append(new FieldStep(field)));
			if (found !== null) return found;
		}
		return null;
	};
	const visitEntries = (held, path, stepTo) => {
		for (const [key, item] of Array.isArray(held) ? held.entries() : Object.entries(held)) {
			const found = visit(item, path.append(stepTo(key)));
			if (found !== null) return found;
		}
		return null;
	};
	return visit(root, new Path());
};

export class Address {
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
		return this.leadsTo(root) ? this.path : pathToId(root, this.id);
	}
	toString() {
		return `${this.path}#${this.id}`;
	}
}
