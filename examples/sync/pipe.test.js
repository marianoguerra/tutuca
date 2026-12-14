// PipeEngine: two hosts kept the same over a pipe, one of them the keeper.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fittingPlain, Host, loadFitted, message, Path, Sync } from "../../dist/tutuca.full.js";
import { makeRoot, makeScope } from "../counters/counters.js";
import { decoder, encode, PipeEngine } from "./pipe.js";

// A keeper and another host joined by a pipe that carries lines, as a socket does. `hold`
// keeps what is sent until `flush`, for what the two do at once.
const pair = async () => {
	const scope = makeScope();
	const queue = [];
	let isHeld = false;
	const carry = (to) => {
		const take = decoder((said) => to().receive(said));
		return (said) => {
			const line = encode(said);
			if (isHeld) queue.push(() => take(line));
			else take(line);
		};
	};
	const failed = [];
	const on = { failed: ({ error }) => failed.push(error) };
	const join = (root, engine) => {
		const host = new Host(root, { requestTurn: (run) => run() });
		new Sync(host, { scope, plain: fittingPlain, on }).attach(engine);
		return host;
	};
	let other = null;
	const keeperEngine = new PipeEngine({ isKeeper: true, send: carry(() => other) });
	const keeper = join(makeRoot(scope), keeperEngine);
	other = new PipeEngine({ send: carry(() => keeperEngine) });
	const window = join(await loadFitted([other], { scope, make: () => makeRoot(scope) }), other);
	const counts = (host) => host.root.counters.map((counter) => counter.count);
	const send = (host, name, at = null) =>
		host.arrive(at === null ? new Path() : new Path().concat(at), message(name));
	return {
		keeper,
		window,
		counts,
		send,
		failed,
		hold: () => {
			isHeld = true;
		},
		flush: () => {
			isHeld = false;
			for (const deliver of queue.splice(0)) deliver();
		},
	};
};

test("the other host starts with the keeper's root", async () => {
	const { keeper, window, counts } = await pair();
	assert.deepEqual(counts(window), [0, 5]);
	assert.deepEqual(counts(window), counts(keeper));
});

test("a change on either side is on the other", async () => {
	const { keeper, window, counts, send } = await pair();
	send(window, "add");
	assert.deepEqual(counts(keeper), [0, 5, 0]);
	send(keeper, "add");
	assert.deepEqual(counts(window), [0, 5, 0, 0]);
});

test("a message is a line, whole however it comes", () => {
	const got = [];
	const take = decoder((said) => got.push(said));
	const line = encode({ type: "ops", ops: [] }) + encode({ type: "load" });
	take(line.slice(0, 7));
	take(line.slice(7, 30));
	take(line.slice(30));
	assert.deepEqual(got, [{ type: "ops", ops: [] }, { type: "load" }]);
});

test("what the two change at once ends the same on both", async () => {
	const { keeper, window, counts, send, hold, flush } = await pair();
	hold();
	send(window, "add");
	send(keeper, "add");
	send(keeper, "add");
	flush();
	assert.deepEqual(counts(window), counts(keeper));
});
