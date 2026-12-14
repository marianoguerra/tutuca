// A backend with no shell: a builder is a plain object that keeps what was called on it (its
// methods are any name), and a state one that keeps its value. For testing GpuiTarget
// anywhere. `type(state, text)` is the user typing.
import { STATES } from "./dialect.js";

export class FakeBuilder {
	constructor(tag, id, state) {
		this.tag = tag;
		this.id = id;
		this.state = state;
		this.calls = []; // [name, ...args], in order
		this.children = [];
		// Any other name is a method of the builder, as the shell's take many: it is noted.
		// biome-ignore lint/correctness/noConstructorReturn: a builder whose methods are any name
		return new Proxy(this, {
			get: (target, name, receiver) => {
				if (name in target || typeof name !== "string") return Reflect.get(target, name, receiver);
				if (target.missing?.has(name)) return undefined;
				return (...args) => {
					target.calls.push([name, ...args]);
					return receiver;
				};
			},
		});
	}
	child(child) {
		this.children.push(child);
		return this;
	}
	// The args of the last call of a method, or null when it wasn't called.
	argsOf(name) {
		return this.calls.findLast((call) => call[0] === name)?.slice(1) ?? null;
	}
	get text() {
		return this.children.filter((child) => typeof child === "string").join("");
	}
}

export class FakeState {
	constructor(kind, { value = null, placeholder = null }) {
		this.kind = kind;
		this.text = value ?? "";
		this.placeholder = placeholder;
		this.handlers = new Map(); // type → [handler]
		this.released = false;
		this.written = []; // What set_value was given, in order.
	}
}

export class FakeBackend {
	constructor() {
		this.states = [];
	}
	entered() {}
	// What is read of a theme stays as it was said: there is no theme here.
	resolve(value) {
		return value;
	}
	element(tag, id, state) {
		return new FakeBuilder(tag, id, state);
	}
	stateOf(tag) {
		return Object.hasOwn(STATES, tag) ? STATES[tag] : null;
	}
	makeState(tag, options) {
		const state = new FakeState(STATES[tag], options);
		this.states.push(state);
		return state;
	}
	onState(state, type, handler) {
		if (!state.handlers.has(type)) state.handlers.set(type, []);
		state.handlers.get(type).push(handler);
	}
	valueOf(state) {
		return state.text;
	}
	setValue(state, value) {
		state.written.push(value);
		state.text = value;
	}
	releaseState(state) {
		state.released = true;
	}

	// The user doing something to a state.
	emit(state, type, payload = {}) {
		for (const handler of state.handlers.get(type) ?? []) handler(payload);
	}
	type(state, text) {
		state.text = text;
		this.emit(state, "change");
	}
	// The builders under one, as text: `v_flex(div "2", Button "+")`.
	describe(builder) {
		if (typeof builder === "string") return JSON.stringify(builder);
		const elements = builder.children.filter((child) => typeof child !== "string");
		const text = builder.text === "" ? "" : ` ${JSON.stringify(builder.text)}`;
		const inside = elements.map((child) => this.describe(child));
		return `${builder.tag}${text}${inside.length > 0 ? `(${inside.join(", ")})` : ""}`;
	}
}
