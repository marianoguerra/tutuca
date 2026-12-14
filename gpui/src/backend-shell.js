// The backend on gpui-shell: builders and states of the modules the shell gives a script. It
// loads only in the shell (or in a bundle made for it): these modules are nowhere else.
import * as base from "gpui-base";
import * as kit from "gpui-kit";
import { STATES } from "./dialect.js";

// The shell's script engine can come into a callback with an error of its own still pending,
// and then fails the callback's first property read ("invalid JIT helper state"). Throwing
// and catching one clears it. Called as each callback of the shell's starts, and once more
// after it, for what the callback left to run later.
const clearPending = () => {
	try {
		throw undefined;
	} catch {}
};
export const entered = () => {
	clearPending();
	queueMicrotask(clearPending);
};
// Whether an error is that one, when it comes later in a callback all the same: what was
// being done didn't happen, and whoever did it says what to do then.
export const isEngineError = (error) => /invalid JIT helper state/.test(String(error));
// Runs what a callback of the shell's does. When the engine fails it, it is cleared and said,
// and `failed` is called: nothing is thrown at the shell, which would only log it.
export const guarded = (run, failed = () => {}) => {
	entered();
	try {
		return run();
	} catch (error) {
		if (!isEngineError(error)) throw error;
		clearPending();
		console.warn("The shell's script engine failed a callback (invalid JIT helper state)");
		return failed(error);
	}
};

export class ShellBackend {
	// modules: where a tag's name is looked up, in turn. An app that wants gpui-component's
	// styled controls gives `[component, base, kit]`: each `Input` goes with its own module's
	// `InputState`, as the shell asks.
	constructor(modules = [base, kit]) {
		this.modules = modules;
		// The shell's theme as it is for the render going on: what `theme.…` values are read of.
		this.theme = null;
	}
	// What a builder is given for an attr's value. One that starts with `theme.` is read of the
	// shell's theme, by the names after it (`theme.colors.surface`, `theme.spacing.md`): light
	// or dark as the system is. The shell takes a color of the theme as that and not by name.
	resolve(value) {
		if (typeof value !== "string" || !value.startsWith("theme.")) return value;
		let found = this.theme;
		for (const name of value.split(".").slice(1)) found = found?.[name];
		if (found === undefined || found === null)
			throw new Error(`The theme has no ${value.slice("theme.".length)}`);
		return found;
	}
	// Called as a callback of the shell's starts.
	entered() {
		entered();
	}
	moduleOf(tag) {
		const found = this.modules.find((module) => module[tag] !== undefined);
		if (found === undefined) throw new Error(`Unknown GPUI element: ${tag}`);
		return found;
	}
	// A type (`Button.new(id)`), or a function (`div()`) whose element is then given its id.
	element(tag, id, state) {
		const make = this.moduleOf(tag)[tag];
		if (state !== null) return make.new(state);
		if (typeof make.new === "function") return make.new(id);
		const element = make();
		element.id(id);
		return element;
	}
	stateOf(tag) {
		return Object.hasOwn(STATES, tag) ? STATES[tag] : null;
	}
	makeState(tag, { value, placeholder }) {
		const options = {};
		if (value !== null && value !== undefined) options.value = value;
		if (placeholder !== null && placeholder !== undefined) options.placeholder = placeholder;
		const State = this.moduleOf(tag)[STATES[tag]];
		// gpui-base's takes options; gpui-component's takes them in order.
		return this.moduleOf(tag) === base
			? State.new(options)
			: State.new(options.placeholder, options.value);
	}
	onState(state, type, handler) {
		state.on(type, handler);
	}
	valueOf(state) {
		return state.value();
	}
	setValue(state, value) {
		state.set_value(value);
	}
	releaseState(state) {
		state.release();
	}
}
