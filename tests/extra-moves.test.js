import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope } from "../src/component.js";
import { Choices, every } from "../src/extra/choice.js";
import { Driver } from "../src/extra/driver.js";
import { Memory, Tree } from "../src/extra/environment.js";
import {
	Answering,
	componentPaths,
	Events,
	Messages,
	MOVE_KINDS,
	movesAt,
	NamedMove,
	Time,
	Weighted,
	When,
} from "../src/extra/moves.js";
import { STORY_KINDS } from "../src/extra/story.js";
import { Answers, Elapses, Fires, Has, Names, Sends } from "../src/extra/story-acts.js";
import { TextTarget } from "../src/extra/to-html.js";
import { Values } from "../src/extra/values.js";
import { Vocabulary } from "../src/extra/vocabulary.js";
import { Message } from "../src/message.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { eventValue, field, on, renderEach, send } from "../src/porcelain/view.js";

const { div, ul, li, span, button, input, select, option } = html.tags;
const save = new Ask("save");
const itemSpec = component({
	name: "Item",
	model: Schema.Struct({ title: Schema.String, done: Schema.Boolean }),
	messages: { toggle: {}, rename: { title: Schema.String } },
}).make({
	on: {
		toggle: (draft) => {
			draft.done = !draft.done;
		},
		rename: (draft, { title }) => {
			draft.title = title;
		},
	},
	renders: {
		text: li(input({ type: "checkbox", on: { change: send("toggle") } }), span(field("title"))),
	},
});
const listSpec = component({
	name: "List",
	model: Schema.Struct({
		items: Schema.Array(Schema.Component(itemSpec)),
		show: Schema.Literals(["all", "done"]),
		status: Schema.String,
	}),
	messages: {
		add: { title: Schema.String },
		show: { which: Schema.Literals(["all", "done"]) },
		save: {},
	},
}).make({
	on: {
		add: (draft, { title }) => {
			draft.items.push(itemSpec.make({ title }));
		},
		show: (draft, { which }) => {
			draft.show = which;
		},
		save: (draft, _args, context) => {
			draft.status = "saving";
			context.ask(save, {}, { timeout: 300 });
		},
	},
	answers: {
		save: {
			ok: (draft) => {
				draft.status = "saved";
			},
			error: (draft) => {
				draft.status = "failed";
			},
			timeout: (draft) => {
				draft.status = "late";
			},
		},
	},
	renders: {
		text: div(
			input({
				placeholder: "Add one",
				maxlength: "3",
				on: { keydown: on(send("add", { title: eventValue() }), { key: "Enter" }) },
			}),
			select(
				{ "aria-label": "Show", on: { change: send("show", { which: eventValue() }) } },
				option({ value: "all" }, "All"),
				option({ value: "done" }, "Done"),
			),
			ul(renderEach("items")),
			button({ on: { click: send("save") } }, "Save"),
			span({ class: "status" }, field("status")),
		),
	},
});
const scope = new ComponentScope("app");
scope.registerComponent(itemSpec);
scope.registerComponent(listSpec);
const makeList = (titles = ["milk", "tea"]) =>
	listSpec.make({ items: titles.map((title) => itemSpec.make({ title })), show: "all" });
const makeTarget = () => defineViews(new TextTarget(), [itemSpec, listSpec]);
const names = new Names({ scope, target: makeTarget });
const values = new Values({ scope, size: "small" });
const driverOf = (environment = new Tree(makeTarget), root = makeList()) =>
	new Driver(root, { environment, hold: [save] });
// Every action a move may make from where a driver is, as texts.
const all = (move, driver, given = names) =>
	[...every((choices) => move.next(driver, choices, values, given))]
		.map(({ value }) => String(value))
		.filter((text, i, texts) => texts.indexOf(text) === i);

test("every component of a root, with the path to it", () => {
	const found = componentPaths(makeList());
	assert.deepEqual(
		found.map(([path]) => String(path)),
		["·", ".items[0]", ".items[1]"],
	);
	assert.deepEqual(componentPaths(null), []);
});

test("a message to a component, with args of the type its spec says", () => {
	const driver = driverOf(new Memory());
	const sent = all(new Messages(), driver);
	assert.ok(sent.includes('sends add {"title":"ab"} at ·'));
	assert.ok(sent.includes('sends show {"which":"done"} at ·'));
	assert.ok(sent.includes("sends toggle at .items[1]"));
	assert.ok(sent.includes('sends rename {"title":""} at .items[0]'));
	assert.ok(all(new Messages(["Item"]), driver).every((text) => / at \.items\[\d\]$/.test(text)));
	const action = new Messages().next(driver, Choices.random(3), values, names);
	assert.ok(action instanceof Sends);
	assert.equal(action.perform(driver, names), null);
	assert.equal(
		new Messages().next(driverOf(new Memory(), null), Choices.random(1), values, names),
		null,
	);
	assert.equal(String(new Messages(["Item"])), "any message to Item");
	driver.stop();
});

test("an event on something shown, found again as whoever uses it would name it", () => {
	const driver = driverOf();
	const fired = all(new Events(), driver);
	assert.deepEqual(fired, [
		'fires keydown {"value":"","key":"Enter"} on the one with placeholder "Add one"',
		'fires keydown {"value":"a","key":"Enter"} on the one with placeholder "Add one"',
		'fires keydown {"value":"b","key":"Enter"} on the one with placeholder "Add one"',
		'fires keydown {"value":"aa","key":"Enter"} on the one with placeholder "Add one"',
		'fires keydown {"value":"ab","key":"Enter"} on the one with placeholder "Add one"',
		'fires keydown {"value":"ba","key":"Enter"} on the one with placeholder "Add one"',
		'fires keydown {"value":"bb","key":"Enter"} on the one with placeholder "Add one"',
		'fires change {"value":"all"} on the one labelled "Show"',
		'fires change {"value":"done"} on the one labelled "Show"',
		'fires change {"checked":false} on <input> number 2',
		'fires change {"checked":true} on <input> number 2',
		'fires change {"checked":false} on <input> number 3',
		'fires change {"checked":true} on <input> number 3',
		'fires click on the text "Save"',
	]);
	assert.deepEqual(all(new Events(["click"]), driver), ['fires click on the text "Save"']);
	// What it makes is done as it says: the element it meant is the one it finds.
	const toggle = [
		...every((choices) => new Events(["change"]).next(driver, choices, values, names)),
	]
		.map(({ value }) => value)
		.find((action) => String(action).includes("<input> number 3"));
	assert.ok(toggle instanceof Fires);
	assert.equal(toggle.perform(driver, names), null);
	assert.deepEqual(
		driver.root.items.map((item) => item.done),
		[false, true],
	);
	// A text is cut to what its control takes.
	const wide = new Values({ scope });
	for (let seed = 1; seed <= 30; seed += 1) {
		const action = new Events(["keydown"]).next(driver, Choices.random(seed), wide, names);
		assert.ok(action.event.value.length <= 3);
	}
	// Nothing is shown in memory: nothing reacts.
	assert.equal(new Events().next(driverOf(new Memory()), Choices.random(1), values, names), null);
	driver.stop();
});

test("the answer to an ask that waits, and the time something waits for", () => {
	const driver = driverOf();
	assert.equal(new Answering().next(driver, Choices.random(1), values, names), null);
	assert.equal(new Time().next(driver), null);
	driver.send(new Message("save"));
	assert.deepEqual(all(new Answering(), driver), [
		"answers save: ok",
		"answers save: error refused",
		"answers save: unhandled",
	]);
	const wait = new Time().next(driver);
	assert.ok(wait instanceof Elapses);
	assert.equal(wait.milliseconds, 300);
	driver.elapse(100);
	assert.equal(new Time().next(driver).milliseconds, 200);
	const answer = new Answering().next(driver, Choices.replay([0, 0]), values, names);
	assert.ok(answer instanceof Answers);
	assert.equal(answer.perform(driver, names), null);
	assert.equal(driver.root.status, "saved");
	driver.stop();
});

test("one of several by its weight, one only where a claim holds, and one of one's own", () => {
	const driver = driverOf();
	const clicks = new Events(["click"]);
	const time = new Time();
	// With nothing waiting for time, the other is what is done whatever was chosen.
	assert.deepEqual(all(new Weighted([time, clicks], [3, 1]), driver), [
		'fires click on the text "Save"',
	]);
	driver.send(new Message("save"));
	const chosen = [0, 1, 2, 3].map((n) =>
		String(new Weighted([time, clicks], [3, 1]).next(driver, Choices.replay([n]), values, names)),
	);
	assert.deepEqual(chosen, [
		"300 ms pass",
		"300 ms pass",
		"300 ms pass",
		'fires click on the text "Save"',
	]);
	assert.equal(new Weighted([]).next(driver, Choices.random(1), values, names), null);
	const saving = new When(new Has({ status: "saving" }), time);
	assert.equal(String(saving.next(driver, Choices.random(1), values, names)), "300 ms pass");
	const saved = new When(new Has({ status: "saved" }), time);
	assert.equal(saved.next(driver, Choices.random(1), values, names), null);
	assert.equal(String(saving), 'time passes, when has {"status":"saving"}');
	const own = new Names({
		scope,
		moves: { "adds tea": () => new Sends(new Message("add", { title: "tea" })) },
	});
	const named = new NamedMove("adds tea");
	assert.deepEqual(named.uses(), [["moves", "adds tea"]]);
	assert.deepEqual(new Weighted([saving, named]).uses(), [["moves", "adds tea"]]);
	assert.equal(
		String(named.next(driver, Choices.random(1), values, own)),
		'sends add {"title":"tea"} at ·',
	);
	assert.throws(
		() => named.next(driver, Choices.random(1), values, names),
		/Nothing is named "adds tea" among the moves/,
	);
	driver.stop();
});

test("what is done to something nobody said the moves of follows from the level", () => {
	assert.equal(String(movesAt("memory")), "one of: any message; any answer; time passes");
	assert.equal(String(movesAt("tree")), "one of: any event; any answer; time passes");
	assert.equal(String(movesAt("dom")), "one of: any event; any answer; time passes");
});

test("a move is a kind: it goes to plain data and back", () => {
	const vocabulary = new Vocabulary([...STORY_KINDS, ...MOVE_KINDS]);
	const moves = new Weighted(
		[
			new Messages(["Item"]),
			new Events(),
			new When(new Has({ status: "saving" }), new Answering()),
			new Time(),
			new NamedMove("adds tea"),
		],
		[3, 2, 1],
	);
	const said = vocabulary.said(moves);
	assert.deepEqual(said, JSON.parse(JSON.stringify(said)));
	assert.deepEqual(said.moves[0], { $: "Messages", specs: ["Item"] });
	const back = vocabulary.read(said);
	assert.ok(back instanceof Weighted);
	assert.ok(back.moves[2].move instanceof Answering);
	assert.equal(String(back), String(moves));
	assert.deepEqual(vocabulary.said(vocabulary.fromComponent(vocabulary.toComponent(moves))), said);
});

test("what is disabled is no event to choose", () => {
	const { div, button } = html.tags;
	const spec = component({ name: "Pair", model: Schema.Struct({}) }).make({
		on: { go: () => {} },
		renders: {
			text: div(
				button({ disabled: true, on: { click: send("go") } }, "off"),
				button({ on: { click: send("go") } }, "on"),
			),
		},
	});
	const driver = new Driver(spec.make(), {
		environment: new Tree(() => {
			const target = new TextTarget();
			defineViews(target, [spec]);
			return target;
		}),
	});
	const values = new Values({ scope: new ComponentScope("none"), size: "small" });
	const made = every((choices) => String(new Events().next(driver, choices, values)));
	assert.deepEqual(
		[...made].map(({ value }) => value),
		['fires click on the text "on"'],
	);
});
