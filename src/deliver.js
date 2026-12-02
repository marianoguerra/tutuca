import { isComponent } from "./component.js";
import { infoOf } from "./record.js";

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
	toString() {
		return `${this.path}#${this.id}`;
	}
}
