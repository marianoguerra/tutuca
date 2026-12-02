import assert from "node:assert/strict";
import { test } from "node:test";
import { State } from "../src/state.js";

test("get, set and update", () => {
	const state = new State(1);
	assert.equal(state.get(), 1);
	state.set(5);
	assert.equal(state.get(), 5);
	state.update((n) => n * 2);
	assert.equal(state.get(), 10);
});

test("subscribers hear each change, with the value before", () => {
	const state = new State({ count: 0 });
	const heard = [];
	state.subscribe((newValue, oldValue) => heard.push([newValue.count, oldValue.count]));
	state.update((value) => ({ count: value.count + 1 }));
	state.update((value) => ({ count: value.count + 1 }));
	assert.deepEqual(heard, [
		[1, 0],
		[2, 1],
	]);
});

test("the same value is no change", () => {
	const value = { count: 0 };
	const state = new State(value);
	let calls = 0;
	state.subscribe(() => calls++);
	state.set(value);
	state.update((same) => same);
	assert.equal(calls, 0);
	state.set({ count: 0 });
	assert.equal(calls, 1);
});

test("unsubscribing stops the calls", () => {
	const state = new State(0);
	const heard = [];
	const unsubscribe = state.subscribe((n) => heard.push(n));
	state.set(1);
	unsubscribe();
	state.set(2);
	assert.deepEqual(heard, [1]);
});

test("every subscriber is called, and sees the new value in the state", () => {
	const state = new State(0);
	const seen = [];
	state.subscribe(() => seen.push(["a", state.get()]));
	state.subscribe(() => seen.push(["b", state.get()]));
	state.set(1);
	assert.deepEqual(seen, [
		["a", 1],
		["b", 1],
	]);
});

test("before is called ahead of the change, and a throw keeps the value", () => {
	const state = new State(0);
	const seen = [];
	const stop = state.before((now, was) => {
		seen.push([now, was, state.get()]);
		if (now === 2) throw new Error("not 2");
	});
	const heard = [];
	state.subscribe((n) => heard.push(n));
	state.set(1);
	assert.throws(() => state.set(2), /not 2/);
	assert.equal(state.get(), 1);
	state.set(1);
	stop();
	state.set(2);
	assert.deepEqual(seen, [
		[1, 0, 0],
		[2, 1, 1],
	]);
	assert.deepEqual(heard, [1, 2]);
});
