import assert from "node:assert/strict";
import { test } from "node:test";
import { Answer, AnswerHandler, Ask } from "../src/ask.js";

test("an ask is its name", () => {
	const price = new Ask("price");
	assert.equal(price.name, "price");
	assert.equal(String(price), "price");
	assert.equal(`ask(${price})`, "ask(price)");
});

test("an answer says which ask it is of, how it came out, and the value with it", () => {
	const answer = new Answer("price", "ok", 12);
	assert.equal(answer.askName, "price");
	assert.equal(answer.outcome, "ok");
	assert.equal(answer.value, 12);
});

test("an answer handler is for an ask, and holds a handler for each outcome it handles", () => {
	const price = new Ask("price");
	const ok = { handle: (root) => root };
	const handler = new AnswerHandler(price, { ok });
	assert.equal(handler.ask, price);
	assert.deepEqual(handler.handlers, { ok });
	assert.deepEqual(new AnswerHandler(price).handlers, {});
	assert.throws(() => new AnswerHandler("price", { ok }), /An AnswerHandler is for an Ask/);
});
