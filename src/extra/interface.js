import { isComponent } from "../component.js";
import { infoOf } from "../record.js";
import { describe } from "./describe.js";
import { NoDefaultError, signatureOf, Type } from "./schema.js";

const signaturesOf = (types) => `(${types.map(signatureOf).join(", ")})`;

// What a component offers others, by name: messages and the type of their args, which of them
// are pure, queries with the types of their args and of what they give, and the messages it
// notifies its ancestors with, with the type of their args. A type left null isn't asked for.
// A spec says it implements one (`implements`), and is checked as it is made.
export class Interface {
	constructor(name, { messages = {}, pure = {}, queries = {}, notifies = {} } = {}) {
		this.name = name;
		this.notifies = notifies;
		this.messages = messages;
		this.pure = pure;
		this.queries = queries;
	}
	// What a spec lacks to implement it, as sentences: none when it lacks nothing. It is read
	// off what the spec says (`describe`), which may be `component`'s and say less.
	problems(spec) {
		const said = describe(spec);
		const messages = new Map(said.messages.map((message) => [message.name, message]));
		const queries = new Map(said.queries.map((query) => [query.name, query]));
		const problems = [];
		const checkMessage = (messageName, args, mustBePure) => {
			const message = messages.get(messageName);
			if (message === undefined) {
				problems.push(`its message ${messageName} is missing (${this.name})`);
				return;
			}
			if (mustBePure && !message.pure)
				problems.push(`its message ${messageName} isn't pure, ${this.name}'s is`);
			if (args === null) return;
			if (message.args === null)
				problems.push(`its message ${messageName} doesn't say its args, ${this.name}'s does`);
			else if (signatureOf(message.args) !== signatureOf(args))
				problems.push(
					`its message ${messageName} takes ${signatureOf(message.args)}, ${this.name}'s takes ${signatureOf(args)}`,
				);
		};
		for (const [messageName, args] of Object.entries(this.messages))
			checkMessage(messageName, args, false);
		for (const [messageName, args] of Object.entries(this.pure))
			checkMessage(messageName, args, true);
		for (const [queryName, { args = null, returns = null }] of Object.entries(this.queries)) {
			const query = queries.get(queryName);
			if (query === undefined) {
				problems.push(`its query ${queryName} is missing (${this.name})`);
				continue;
			}
			const taken = query.args ?? [];
			if (args !== null && signaturesOf(taken) !== signaturesOf(args))
				problems.push(
					`its query ${queryName} takes ${signaturesOf(taken)}, ${this.name}'s takes ${signaturesOf(args)}`,
				);
			if (returns === null) continue;
			if (query.returns === null)
				problems.push(`its query ${queryName} doesn't say what it gives, ${this.name}'s does`);
			else if (signatureOf(query.returns) !== signatureOf(returns))
				problems.push(
					`its query ${queryName} gives ${signatureOf(query.returns)}, ${this.name}'s gives ${signatureOf(returns)}`,
				);
		}
		// What it notifies with: the names its spec says, and those its handlers say they may.
		for (const [messageName, args] of Object.entries(this.notifies)) {
			if (!said.notifies.includes(messageName)) {
				problems.push(`it doesn't say it notifies ${messageName}, ${this.name}'s does`);
				continue;
			}
			if (args === null) continue;
			const types = said.notifyTypes;
			const sent = Object.hasOwn(types, messageName) ? types[messageName] : null;
			if (sent === null)
				problems.push(
					`it doesn't say the args it notifies ${messageName} with, ${this.name}'s does`,
				);
			else if (signatureOf(sent) !== signatureOf(args))
				problems.push(
					`it notifies ${messageName} with ${signatureOf(sent)}, ${this.name}'s with ${signatureOf(args)}`,
				);
		}
		return problems;
	}
	// Whether a value is a component whose spec says it implements this.
	isImplementedBy(value) {
		return isComponent(value) && (infoOf(value).spec.implements ?? []).includes(this);
	}
	toString() {
		return this.name;
	}
}

// The type of a field holding any component that implements an interface. It has no default.
export class ImplementsType extends Type {
	constructor(face, options = {}) {
		super(options);
		this.face = face;
	}
	get kind() {
		return "Implements";
	}
	kindSaid() {
		return `Implements(${this.face.name})`;
	}
	accepts(value) {
		return this.face.isImplementedBy(value);
	}
	ownDefault() {
		throw new NoDefaultError(
			`A field that holds any ${this.face.name} has no default: give it one`,
		);
	}
}
