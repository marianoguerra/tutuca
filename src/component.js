import { Ask } from "./ask.js";
import { infoOf, isRecord, RecordSpec, update } from "./record.js";
import { Type } from "./schema.js";
import { Scope } from "./scope.js";

// What handles a message is written as what it is: something with `handle`, as
// `new MessageHandler(fn)` is. A function given bare is refused here, so that nothing says later
// that nobody handles it.
const handlerOf = (specName, what, handler) => {
	if (typeof handler?.handle !== "function")
		throw new TypeError(
			`${specName}: ${what} is handled by a MessageHandler, not by a ${typeof handler}`,
		);
	return handler;
};

// What a section has under a name of its own: null for none, and for what every object has.
const own = (section, name) => (Object.hasOwn(section, name) ? section[name] : null);

export class ComponentSpec extends RecordSpec {
	constructor(
		name,
		{
			fields = {},
			methods = {},
			queries = {},
			init = null,
			meta = {},
			on = {},
			loops = {},
			locals = {},
			provides = {},
			answers = [],
		} = {},
	) {
		super(name, fields, methods);
		this.queries = {};
		for (const [queryName, property] of Object.entries(Object.getOwnPropertyDescriptors(queries))) {
			if (Object.hasOwn(fields, queryName) || Object.hasOwn(methods, queryName))
				throw new Error(`${name}: ${queryName} is a query and also a field or a method`);
			const read = property.get ?? property.value;
			this.queries[queryName] = read;
			// One that takes nothing is read as a field is; one that takes something is called.
			const takesNothing = property.get !== undefined || read.length === 0;
			Object.defineProperty(this.proto, queryName, takesNothing ? { get: read } : { value: read });
		}
		this.init = init;
		this.meta = Object.freeze({ ...meta });
		this.on = {};
		for (const [messageName, handler] of Object.entries(on))
			this.on[messageName] = handlerOf(name, messageName, handler);
		this.loops = loops;
		this.locals = locals;
		this.provides = provides;
		this.answers = {};
		for (const { ask, handlers } of answers) {
			this.answers[ask.name] = {};
			for (const [outcome, handler] of Object.entries(handlers))
				this.answers[ask.name][outcome] = handlerOf(name, `${ask.name}.${outcome}`, handler);
		}
	}
	make(values = {}, scope = null) {
		const instance = this.remake(values, scope);
		if (this.init === null) return instance;
		return update(instance, (draft) => {
			this.init(draft, scope);
		});
	}
	remake(values = {}, scope = null) {
		return super.make(values, scope);
	}
	// What a handler gets as `context.uses`. Nothing here: the place where it is asked for, which
	// the complete spec fills (`extra/component`).
	usesIn(_context) {
		return {};
	}
	queryFor(queryName) {
		return own(this.queries, queryName);
	}
	metaFor(key) {
		return own(this.meta, key);
	}
	handlerFor(messageName) {
		return own(this.on, messageName);
	}
	loopFor(loopName) {
		if (!Object.hasOwn(this.loops, loopName))
			throw new Error(`${this.name} has no loop named ${loopName}`);
		return this.loops[loopName];
	}
	localsFor(localsName) {
		if (!Object.hasOwn(this.locals, localsName))
			throw new Error(`${this.name} has no locals named ${localsName}`);
		return this.locals[localsName];
	}
	providesFor(name) {
		return own(this.provides, name);
	}
	answerHandlerFor(askName, outcome) {
		return own(own(this.answers, askName) ?? {}, outcome);
	}
}

export const isComponent = (value) =>
	isRecord(value) && infoOf(value).spec instanceof ComponentSpec;

const specOf = (component, doing) => {
	if (!isComponent(component)) throw new TypeError(`${doing} takes a component`);
	return infoOf(component).spec;
};

export const canQuery = (component, queryName) =>
	isComponent(component) && infoOf(component).spec.queryFor(queryName) !== null;

export const query = (component, queryName, ...args) => {
	const spec = specOf(component, "query");
	const read = spec.queryFor(queryName);
	if (read === null) throw new Error(`${spec.name} has no query ${queryName}`);
	return read.apply(component, args);
};

export class ComponentType extends Type {
	constructor(spec) {
		super();
		this.spec = spec;
	}
	get kind() {
		return "Component";
	}
	is(value) {
		return isRecord(value) && infoOf(value).isOf(this.spec);
	}
	makeDefault(scope = null) {
		return this.spec.make({}, scope);
	}
}

export class AnyComponentType extends Type {
	get kind() {
		return "AnyComponent";
	}
	is(value) {
		return isComponent(value);
	}
	makeDefault() {
		throw new Error("A field that holds any component has no default: give it one");
	}
}

export class ComponentScope extends Scope {
	registerComponent(spec) {
		return this.register("components", spec.name, spec);
	}
	make(name, values = {}) {
		if (name instanceof ComponentSpec) {
			if (this.refFor(name) === null) throw new Error(`${name.name} isn't registered in ${this}`);
			return name.make(values, this);
		}
		const spec = this.find("components", name);
		if (spec === null) throw new Error(`No component named ${name} in ${this}`);
		return spec.make(values, this);
	}
	refFor(spec) {
		for (const scope of this.chain())
			for (const [name, registered] of scope.sections.get("components") ?? [])
				if (registered === spec && this.find("components", name) === spec)
					return [...this.names, name].join("/");
		return null;
	}
	// The scope a ref names and the spec it finds there. Nothing is made on the way: a ref that
	// names a scope there isn't, or a component its scope doesn't find, is refused.
	findRef(ref) {
		const names = ref.split("/");
		const name = names.pop();
		let scope = this.root;
		for (const child of names) {
			if (!scope.children.has(child)) throw new Error(`No scope named ${child} in ${scope}`);
			scope = scope.children.get(child);
		}
		const spec = scope.find("components", name);
		if (spec === null) throw new Error(`No component named ${name} in ${scope}`);
		return { scope, spec };
	}
	makeRef(ref, values = {}) {
		const { scope, spec } = this.findRef(ref);
		return spec.make(values, scope);
	}
	remakeRef(ref, values = {}) {
		const { scope, spec } = this.findRef(ref);
		return spec.remake(values, scope);
	}
	registerAskHandler(ask, handler) {
		if (!(ask instanceof Ask)) throw new TypeError("registerAskHandler takes an Ask");
		return this.register("asks", ask.name, handler);
	}
	askHandlerFor(ask) {
		return this.find("asks", ask.name);
	}
}
