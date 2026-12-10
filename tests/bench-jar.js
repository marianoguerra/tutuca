// What the bench's tests put on a bench: a jar of cookies that asks what time it is, and
// its book. `planted` gives it a mistake a rule of the book finds: a cookie taken from none.
// `tone` is a class name of its own, for the css made of the class names its view uses.
import { component } from "../src/porcelain/component.js";
import { ask, messages } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import {
	always,
	book,
	byRole,
	byText,
	clicks,
	holds,
	shows,
	story,
} from "../src/porcelain/story.js";

export const WhatTime = ask("clock/Now", { success: Schema.String });
const Msg = messages({ add: {}, take: {}, tell: {} });

export const jarModule = ({ planted = false, withBook = true, tone = "plain" } = {}) => {
	const jar = component({
		name: "Jar",
		model: Schema.Struct({
			cookies: Schema.Int,
			time: Schema.String.annotate({ default: "no time" }),
		}),
		messages: Msg,
		uses: { now: WhatTime },
	}).make({
		on: {
			add: (draft) => {
				draft.cookies += 1;
			},
			take: (draft) => {
				if (planted || draft.cookies > 0) draft.cookies -= 1;
			},
			tell: (_draft, _args, context) => context.uses.now({}, { timeout: 500 }),
		},
		answers: {
			now: {
				ok: (draft, time) => {
					draft.time = time;
				},
				error: (draft) => {
					draft.time = "nobody knows";
				},
				timeout: (draft) => {
					draft.time = "too late";
				},
			},
		},
		view: (h, m) =>
			h.div(
				{ class: `jar ${tone}` },
				h.span({ class: "cookies" }, m.cookies),
				h.span({ class: "time" }, m.time),
				h.button({ "on:click": Msg.add() }, "Add"),
				h.button({ "on:click": Msg.take() }, "Take"),
				h.button({ "on:click": Msg.tell() }, "Time"),
			),
	});
	const stories = [
		story("a cookie is added", {
			make: () => jar.make(),
			acts: [clicks(byRole("button", "Add")), shows(byText("1"))],
		}),
		story("it starts with three", {
			make: () => jar.make({ cookies: 3 }),
			acts: [shows(byText("3"))],
		}),
	];
	const rules = [always(holds("there are no fewer than none", (root) => root.cookies >= 0))];
	return {
		default: {
			root: jar.make(),
			specs: [jar],
			...(withBook ? { book: book("Jar", { stories, rules, cover: "messages" }) } : {}),
		},
	};
};
