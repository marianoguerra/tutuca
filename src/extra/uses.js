// What a component needs from others, said by name and by the shape it expects: a message it
// sends, an ask it asks, a component it makes, a value it is provided. The other side may be
// one it doesn't know: nothing here names a component it imports. Each use says whether it is
// met in a scope, and gives a handler what it uses it with.
import { Message } from "../message.js";
import { Send } from "../view.js";
import { signatureOf } from "./schema.js";

// What makes the messages of a name and a shape: called with the args, it gives the message,
// checked against the shape and remembering it; `with` gives the send for a view, where some
// args are read later. It says its `name` and its `shape`.
export const messageMaker = (name, shape) => {
	const make = (args = {}) => {
		if (shape !== null && !shape.is(args))
			throw new TypeError(`${name} takes ${signatureOf(shape)}, not ${JSON.stringify(args)}`);
		return new Message(name, args, shape);
	};
	Object.defineProperties(make, {
		name: { value: name },
		shape: { value: shape },
		with: { value: (args = {}) => new Send(name, args, shape) },
	});
	return make;
};

export class Use {
	constructor({ optional = false } = {}) {
		this.optional = optional;
	}
	// Why it isn't met in a scope, in words; null when it is, or when a scope can't say.
	problemIn(_scope) {
		return null;
	}
	// What a handler uses it with.
	bind(_context) {
		throw new Error(`${this.constructor.name} doesn't say what a handler gets`);
	}
	// What it is, as data, under the key a spec has it by: what kind of thing it needs, by which
	// name, and what it expects of it (`extra/describe`).
	said(key) {
		return { key, optional: this.optional, kind: this.constructor.name, name: null };
	}
}

// A message it sends to someone it may not know: a name, and the shape it expects the args to
// have (null: not said). It is met anywhere: whoever receives it checks it as it arrives.
export class MessageUse extends Use {
	constructor(name, shape = null, options = {}) {
		super(options);
		this.name = name;
		this.shape = shape;
	}
	bind() {
		return messageMaker(this.name, this.shape);
	}
	said(key) {
		return { ...super.said(key), kind: "message", name: this.name, shape: this.shape };
	}
}

// An ask it asks: met where someone in the scope answers it.
export class AskUse extends Use {
	constructor(ask, options = {}) {
		super(options);
		this.ask = ask;
	}
	problemIn(scope) {
		return scope.askHandlerFor(this.ask) === null ? `nobody answers ${this.ask.name}` : null;
	}
	// Called with the args, it asks. `cancel` gives up what it asked and waits for.
	bind(context) {
		const asking = (args = {}, options = {}) => context.ask(this.ask, args, options);
		asking.cancel = () => context.cancelAsk(this.ask);
		return asking;
	}
	said(key) {
		const { name, args, success, error } = this.ask;
		return { ...super.said(key), kind: "ask", name, args, success, error };
	}
}

// A component it makes or holds, by the name its scope has it under, and what it expects it
// to implement (null: nothing). Met where the scope has one of that name that lacks nothing of
// the interface.
export class ComponentUse extends Use {
	constructor(name, { implements: face = null, ...options } = {}) {
		super(options);
		this.name = name;
		this.implements = face;
	}
	// The spec a scope has under the name, and why it doesn't meet this: null when it does.
	lookIn(scope) {
		const spec = scope.find("components", this.name);
		if (spec === null) return { spec, problem: `no component is named ${this.name}` };
		const lacks = this.implements === null ? [] : this.implements.problems(spec);
		const problem =
			lacks.length === 0
				? null
				: `${this.name} isn't a ${this.implements.name}: ${lacks.join("; ")}`;
		return { spec, problem };
	}
	problemIn(scope) {
		return this.lookIn(scope).problem;
	}
	// The spec the scope has under the name, and `make(values)`, which makes one there. Null for
	// an optional one that isn't met; one that must be met and isn't is thrown.
	bind(context) {
		const { spec, problem } =
			context.scope === null
				? { spec: null, problem: "it was made in no scope" }
				: this.lookIn(context.scope);
		if (problem !== null) {
			if (this.optional) return null;
			throw new Error(`uses ${this.name}: ${problem}`);
		}
		return { spec, make: (values = {}) => context.make(this.name, values) };
	}
	said(key) {
		return { ...super.said(key), kind: "component", name: this.name, implements: this.implements };
	}
}

// A value provided from above, by name, of the type it expects (null: any). Whether it is met
// depends on where the component is in the tree, so it is known as it is read.
export class ProvidedUse extends Use {
	constructor(name, type = null, options = {}) {
		super(options);
		this.name = name;
		this.type = type;
	}
	// The value. Null for an optional one nobody provides; one that must be there and isn't, or
	// that isn't of the type, is thrown.
	bind(context) {
		let value;
		try {
			value = context.provided(this.name);
		} catch (error) {
			if (this.optional) return null;
			throw error;
		}
		if (this.type !== null && !this.type.is(value))
			throw new TypeError(`uses ${this.name}: what is provided isn't a ${signatureOf(this.type)}`);
		return value;
	}
	said(key) {
		return { ...super.said(key), kind: "provided", name: this.name, type: this.type };
	}
}

// What a spec uses that isn't met in a scope: `{ key, use, problem }` for each. One that is
// optional is left out: it may not be met.
export const unmetUses = (spec, scope) =>
	Object.entries(spec.uses ?? {})
		.filter(([, use]) => !use.optional)
		.map(([key, use]) => ({ key, use, problem: use.problemIn(scope) }))
		.filter(({ problem }) => problem !== null);
