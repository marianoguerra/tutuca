import assert from "node:assert/strict";
import { test } from "node:test";
import { Ask } from "../src/ask.js";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Change, ComponentSpec, Contract, PureChange, Query } from "../src/extra/component.js";
import { DropHalf, DropIndex } from "../src/extra/event-args.js";
import { TargetFiles } from "../src/extra/files.js";
import { Lint, LintIssue, lint } from "../src/extra/lint.js";
import { MetaSchema } from "../src/extra/meta.js";
import {
	ArrayType,
	NumberType,
	RecordType,
	StringType,
	StructType,
	Type,
} from "../src/extra/schema.js";
import { Loop } from "../src/loop.js";
import { EventArg } from "../src/message.js";
import { AbstractPath, EntryStep, FieldStep, IndexStep, SelectedItemStep } from "../src/path.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { uses } from "../src/porcelain/uses.js";
import { Provided } from "../src/provide.js";
import { PushView, Render, RenderEach, RenderItem, Target } from "../src/target.js";
import { Among } from "../src/util/walk.js";
import { Call, Each, Field, If, Local, LoopOf, On, Send, WithLocals } from "../src/view.js";

const { div, p, ul, li, button, input, span } = html.tags;

// The lines of what lint finds in components written with their views beside them.
const linesOf = (specs, options = {}) =>
	lint(defineViews(new Target("dom"), specs), options).map(String);

const itemSpec = component({
	name: "Item",
	model: Schema.Struct({ title: Schema.String, done: Schema.Boolean }),
}).make({
	on: { toggle: () => {} },
	views: { main: li(new Field("title")), edit: li("editing") },
});

test("components whose views say only what is there have no issues", () => {
	const listSpec = component({
		name: "List",
		model: Schema.Struct({
			items: Schema.Array(Schema.Component(itemSpec)),
			tags: Schema.Array(Schema.String),
			first: Schema.Component(itemSpec),
			text: Schema.String,
			selected: Schema.Number,
		}),
		provides: {
			first: "first",
			chosen: new AbstractPath([new SelectedItemStep("items", "selected")]),
		},
		messages: {
			add: new StructType({ text: new StringType() }),
			clear: null,
			pressed: null,
			stamp: null,
		},
	}).make({
		methods: {
			get count() {
				return this.items.length;
			},
			shout(text) {
				return text.toUpperCase();
			},
		},
		queries: {
			get isEmpty() {
				return this.items.length === 0;
			},
			startsWith(text) {
				return this.text.startsWith(text);
			},
		},
		loops: { open: { of: "items", filter: (_list, item) => !item.done } },
		locals: { totals: (list) => ({ total: list.items.length }) },
		on: {
			add: { run: () => {}, pure: true },
			clear: () => {},
			pressed: () => {},
			stamp: (draft, _args, context) => {
				draft.text = String(context.now());
			},
		},
		view: div(
			{ class: new If(new Field("isEmpty"), "list empty", "list") },
			p({ class: new Among(new Field("text"), ["", "big"]) }, new Field("count")),
			p(new Call("shout", new Field("text")), new Call("startsWith", "a")),
			input({
				on: {
					input: new Send("add", { text: new EventArg("value") }),
					keydown: [
						new On(new Send("clear"), { key: "Escape" }),
						new Send("pressed", { key: new EventArg("key") }),
					],
				},
			}),
			button({ on: { click: new Send("add", { text: "new" }) } }, "Add"),
			ul(new Each("items", li({ on: { click: new Send("toggle") } }, new RenderItem("edit")))),
			ul(new Each("tags", li({ on: { click: new Send("clear") } }, new Local("value")))),
			ul(new Each(new LoopOf("open"), li(new Local("key"), new Local("anything")))),
			ul(new RenderEach("items", "edit")),
			new WithLocals("totals", span(new Local("total"))),
			new Render(new AbstractPath([new FieldStep("first")]), "edit"),
			new Render(new AbstractPath([new IndexStep("items", 0)])),
			new Render(new Provided("first")),
			new PushView("edit", new RenderEach("items")),
			span(new Provided("missing", "a fallback")),
		),
	});
	assert.deepEqual(linesOf([itemSpec, listSpec]), []);
});

// Each: what it is about, the sections of a component with its views, and the lines.
const CASES = [
	[
		"a send nobody handles",
		{ view: button({ on: { click: new Send("go") } }) },
		["error unknown-handler Bad.main > button > [on:click] > Send(go): Bad doesn't handle go"],
	],
	[
		"a send in a loop over components, against the item",
		{
			fields: { items: Schema.Array(Schema.Component(itemSpec)) },
			on: { clear: () => {} },
			view: ul(new Each("items", li({ on: { click: new Send("clear") } }))),
		},
		[
			"error unknown-handler Bad.main > ul > Each(items) > li > [on:click] > Send(clear): Item doesn't handle clear",
		],
	],
	[
		"args a contract refuses",
		{
			messages: { add: new StructType({ amount: new NumberType() }) },
			on: { add: { run: () => {}, pure: true } },
			view: div(
				button({ on: { click: new Send("add", { amount: "one" }) } }),
				button({ on: { click: new Send("add", { by: new EventArg("value") }) } }),
				button({ on: { click: new Send("add", { amount: new EventArg("value") }) } }),
			),
		},
		[
			'error send-args Bad.main > div > button > [on:click] > Send(add): add takes Struct(amount:Number), not {"amount":"one"}',
			"error send-args Bad.main > div > button > [on:click] > Send(add): add takes amount, not by",
		],
	],
	[
		"a send that is no reaction, and an event with none",
		{
			on: { go: () => {} },
			view: div({ on: { click: "go" } }, new Send("go"), new On(new Send("go"))),
		},
		[
			'error event-needs-send Bad.main > div > [on:click]: on:click takes a Send, an On or a message, not "go"',
			"error send-not-event Bad.main > div > Send(go): Send is what an element reacts with: it goes under an event",
			"error send-not-event Bad.main > div > On(): On is what an element reacts with: it goes under an event",
			"error send-not-event Bad.main > div > On() > Send(go): Send is what an element reacts with: it goes under an event",
		],
	],
	[
		"an event type not in lower case",
		{
			on: { go: () => {} },
			view: div({ on: { Click: new Send("go"), "emoji-click": new Send("go") } }),
		},
		[
			"warning unknown-event Bad.main > div > [on:Click]: Click isn't a type of event in lower case",
		],
	],
	[
		"event args where there is no event, or not that one",
		{
			on: { go: () => {} },
			view: div(
				{ title: new EventArg("value") },
				input({
					on: {
						click: new Send("go", { key: new EventArg("key"), files: new TargetFiles() }),
						input: new Send("go", { half: new DropHalf(), at: new DropIndex(3) }),
						drop: new Send("go", { half: new DropHalf(), at: new DropIndex(3) }),
					},
				}),
			),
		},
		[
			"error event-arg-outside-send Bad.main > div > [title]: EventArg reads an event: it is an arg of a Send",
			"error event-arg-in-wrong-event Bad.main > div > input > [on:click] > Send(go): the key is only in key events (keydown, keyup), not on:click",
			"error event-arg-in-wrong-event Bad.main > div > input > [on:click] > Send(go): TargetFiles is only in an input's change and input events, not on:click",
			"error event-arg-in-wrong-event Bad.main > div > input > [on:input] > Send(go): DropHalf reads where the pointer is: only mouse, pointer and drag events say, not on:input",
			"error event-arg-in-wrong-event Bad.main > div > input > [on:input] > Send(go): DropIndex reads where the pointer is: only mouse, pointer and drag events say, not on:input",
			"error event-arg-in-wrong-event Bad.main > div > input > [on:drop] > Send(go): DropIndex takes the selector of the elements it counts, as text, not on:drop",
		],
	],
	[
		"fields that aren't there, and functions read as fields",
		{
			fields: { text: Schema.String },
			methods: {
				shout() {
					return this.text.toUpperCase();
				},
			},
			queries: {
				startsWith(text) {
					return this.text.startsWith(text);
				},
			},
			view: p(new Field("txet"), new Field("shout"), new Field("startsWith")),
		},
		[
			"warning unknown-field Bad.main > p > Field(txet): Bad has no field txet",
			"error field-reads-function Bad.main > p > Field(shout): Field reads shout itself, not what it gives: it is a function, and a Call calls it",
			"error field-reads-function Bad.main > p > Field(startsWith): Field reads startsWith itself, not what it gives: it is a function, and a Call calls it",
		],
	],
	[
		"calls of what isn't a function, and with args its types refuse",
		{
			fields: { text: Schema.String },
			queries: {
				padded: new Query(
					function padded(width) {
						return this.text.padEnd(width);
					},
					{ args: [new NumberType()] },
				),
			},
			view: p(
				new Call("text"),
				new Call("nothing"),
				new Call("padded", "wide"),
				new Call("padded", 2, 3),
				new Call("padded", new Field("text")),
			),
		},
		[
			"error not-callable Bad.main > p > Call(text): text isn't something to call",
			"error not-callable Bad.main > p > Call(nothing): nothing isn't something to call",
			"error call-args Bad.main > p > Call(padded): padded's arg 0 is a Number",
			"error call-args Bad.main > p > Call(padded): padded takes 1 args, not 2",
		],
	],
	[
		"loops that aren't there or say nothing, and what is no collection",
		{
			fields: { text: Schema.String, items: Schema.Array(Schema.String) },
			loops: { empty: {}, lost: { of: "nothing" } },
			view: div(
				new Each(new LoopOf("visibel"), li()),
				new Each(new LoopOf("empty"), li()),
				new Each(new LoopOf("lost"), li()),
				new Each("text", li()),
				new RenderEach("items"),
				new Each("items", new RenderItem()),
			),
		},
		[
			"error unknown-loop Bad.main > div > Each(visibel): Bad has no loop named visibel",
			"error unknown-loop Bad.main > div > Each(empty): The loop empty doesn't say what it is of",
			"error not-a-collection Bad.main > div > Each(lost): Bad has no field nothing to go over",
			"error not-a-collection Bad.main > div > Each(text): Bad's text is a String, not an array or a record to go over",
			"error not-a-collection Bad.main > div > RenderEach(items): Bad's items there are a String: RenderEach shows components",
			"error not-a-collection Bad.main > div > Each(items) > RenderItem(): The loop's items aren't components: RenderItem shows a component",
		],
	],
	[
		"locals that aren't there",
		{
			fields: { items: Schema.Array(Schema.String) },
			view: div(
				new Local("value"),
				new Local("total"),
				new WithLocals("totals", span(new Local("total"))),
				new Each("items", li(new Local("value"), new Local("rank"))),
				new RenderItem(),
			),
		},
		[
			"error local-outside-loop Bad.main > div > Local(value): No local named value here: it is an Each's",
			"error unknown-local Bad.main > div > Local(total): No local named total here: no WithLocals or loop above gives it",
			"error unknown-locals Bad.main > div > WithLocals(totals): Bad has no locals named totals",
			"error unknown-local Bad.main > div > Each(items) > li > Local(rank): No local named rank here: no WithLocals or loop above gives it",
			"error render-item-outside-loop Bad.main > div > RenderItem(): No loop item here: RenderItem is for an Each",
		],
	],
	[
		"views that aren't there",
		{
			fields: {
				first: Schema.Component(itemSpec),
				items: Schema.Array(Schema.Component(itemSpec)),
				any: Schema.Component(),
			},
			view: div(
				new Render(new AbstractPath([new FieldStep("first")]), "compact"),
				new RenderEach("items", "compact"),
				new Each("items", new RenderItem("compact")),
				new Render(new AbstractPath([new FieldStep("any")]), "compact"),
				new Render(new AbstractPath([new FieldStep("any")]), "edit"),
				new PushView("compact", span()),
			),
		},
		[
			"error unknown-view Bad.main > div > Render(compact): Item has no view named compact for dom",
			"error unknown-view Bad.main > div > RenderEach(compact): Item has no view named compact for dom",
			"error unknown-view Bad.main > div > Each(items) > RenderItem(compact): Item has no view named compact for dom",
			"warning unknown-view Bad.main > div > Render(compact): No component has a view named compact for dom",
			"warning unknown-view Bad.main > div > PushView(compact): No component has a view named compact for dom",
		],
	],
	[
		"abstract paths that lead nowhere",
		{
			fields: {
				first: Schema.Component(itemSpec),
				text: Schema.String,
				byName: Schema.Record(Schema.String, Schema.String),
			},
			provides: {
				gone: "frist",
				deep: ["first", "titel"],
				self: new AbstractPath(),
				item: new AbstractPath([new IndexStep("byName", 0)]),
				inText: new AbstractPath([new FieldStep("text"), new EntryStep(0)]),
			},
			view: div(
				new Render(new AbstractPath([new FieldStep("frist")])),
				new Render(new AbstractPath([new FieldStep("text")])),
				span(new Provided("nothing")),
			),
		},
		[
			"error bad-provide Bad: provides.gone: Bad has no field frist (it has first, text, byName)",
			"error bad-provide Bad: provides.deep: first has no field titel (it has title, done)",
			"error bad-provide Bad: provides.self is the component itself",
			"error bad-provide Bad: provides.item: byName isn't an array to take item 0 of",
			"error bad-provide Bad: provides.inText: text has no items",
			"error bad-abstract-path Bad.main > div > Render(): Render: Bad has no field frist (it has first, text, byName)",
			"error bad-abstract-path Bad.main > div > Render(): Render shows a component, and .text leads to a String",
			"warning unknown-provided Bad.main > div > span > Provided(nothing): No component with views for dom provides nothing",
		],
	],
	[
		"a class an expression works out",
		{
			fields: { kind: Schema.String },
			view: div({ class: new Field("kind") }, p({ class: new Among(new Field("kind"), ["a"]) })),
		},
		[
			"warning undeclared-dynamic-class Bad.main > div > [class]: class reads Field(kind), whose classes can't be read here: say what it may give with Among",
		],
	],
	[
		"handlers and queries that read the world, or do what they may not",
		{
			fields: { text: Schema.String, $: Schema.String },
			queries: {
				get stamped() {
					this.text = String(Date.now());
					return this.text;
				},
			},
			on: {
				roll: (draft) => {
					draft.text = String(Math.random());
				},
				tell: new PureChange((_draft, _args, context) => {
					context.notify("told");
				}),
				wonder: new Contract(new Change(() => {}), { emits: { ask: ["now"] } }),
				make: new PureChange((draft, _args, context) => {
					draft.text = context.make("Item").title;
				}),
				// What is taken apart before it doesn't hide the context.
				spread: new PureChange((_draft, { a = Math.max(1, 2), b }, ctx) => {
					ctx.notify(String(a + b));
				}),
			},
			view: div(),
		},
		[
			"error reserved-field Bad: fields.$: $ says a component's ref where it is kept",
			"warning nondeterministic-call Bad: on.roll: Math.random() changes between runs, context.random() gives what the host was given",
			"error pure-uses-context Bad: on.tell is pure: its context only makes components, what else it needs comes as args",
			"warning unanswered-ask Bad: on.wonder asks now, and answers has no now: its answer is dropped",
			"error pure-uses-context Bad: on.spread is pure: its ctx only makes components, what else it needs comes as args",
			"warning nondeterministic-call Bad: queries.stamped: Date.now() changes between runs, context.now() gives what the host was given",
			"error query-changes-this Bad: queries.stamped assigns to this: a query reads, a message changes",
		],
	],
];

// The component of a case: what it says, and how it is written, from sections given together.
const badOf = ({ fields = {}, messages, provides, ...written }) =>
	component({ name: "Bad", model: Schema.Struct(fields), messages, provides }).make(written);

for (const [name, sections, lines] of CASES)
	test(`lint reports ${name}`, () => {
		const badSpec = badOf(sections);
		assert.deepEqual(linesOf([itemSpec, badSpec]), lines);
	});

test("what a spec's constructor doesn't check is reported", () => {
	const spec = new ComponentSpec("Loose", {
		loops: { rows: { of: "rows" } },
		locals: { totals: 3 },
		init: "later",
	});
	const target = new Target("text");
	target.define(spec, { main: div() });
	assert.deepEqual(lint(target).map(String), [
		"error section-shape Loose: loops.rows is a Loop",
		"error section-shape Loose: locals.totals is a function of the component",
		"error section-shape Loose: init is a function: init(draft, scope)",
	]);
});

test("a named component is looked up in the scope given, and its views checked", () => {
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({
			item: Schema.Component("Item"),
			other: Schema.Array(Schema.Component("Itme")),
		}),
	}).make({
		view: div(new Render(new AbstractPath([new FieldStep("item")]), "compact")),
	});
	// With no scope the name says nothing: only that no component has the view.
	assert.deepEqual(linesOf([itemSpec, holderSpec]), [
		"warning unknown-view Holder.main > div > Render(compact): No component has a view named compact for dom",
	]);
	const scope = new ComponentScope("app");
	scope.registerComponent(itemSpec);
	assert.deepEqual(linesOf([itemSpec, holderSpec], { scope }), [
		"warning unknown-component Holder: fields.other: no component named Itme in app",
		"error unknown-view Holder.main > div > Render(compact): Item has no view named compact for dom",
	]);
});

test("what a component says of itself is checked against the schemas given", () => {
	const schema = new MetaSchema(
		"https://example.com/card",
		new StructType({ title: new StringType() }),
	);
	const spec = component({ name: "Card", meta: { "https://example.com/card": { title: 3 } } }).make(
		{
			view: div(),
		},
	);
	assert.deepEqual(linesOf([spec], { metas: [schema] }), [
		"error meta Card: Card's meta https://example.com/card: title isn't a String",
	]);
});

test("a component shown with no views for the target is an error", () => {
	const holderSpec = component({
		name: "Holder",
		model: Schema.Struct({
			item: new ComponentType(itemSpec),
			byName: new RecordType(new ComponentType(itemSpec)),
		}),
	}).make({
		renders: { tui: div(new Render(new AbstractPath([new FieldStep("item")]))) },
	});
	const lines = lint(defineViews(new Target("tui"), [itemSpec, holderSpec])).map(String);
	assert.deepEqual(lines, [
		"error unknown-view Holder.main > div > Render(): Item has no views for tui",
	]);
});

test("an issue says where it is, and a Lint keeps what it found", () => {
	const spec = component({ name: "Bad" }).make({ view: p(new Field("gone")) });
	const linter = new Lint(defineViews(new Target("dom"), [spec]));
	const [issue] = linter.run();
	assert.ok(issue instanceof LintIssue);
	assert.equal(issue.level, "warning");
	assert.equal(issue.code, "unknown-field");
	assert.equal(issue.component, "Bad");
	assert.equal(issue.view, "main");
	assert.deepEqual(issue.where, ["p", "Field(gone)"]);
	assert.equal(issue.place, "Bad.main > p > Field(gone)");
	assert.ok(issue.node instanceof Field);
	assert.equal(linter.issues.length, 1);
	// A loop written as a Loop, and lists of lists, are read the same.
	const nested = component({
		name: "Nested",
		model: Schema.Struct({ rows: new ArrayType(new ArrayType(new ComponentType(spec))) }),
	}).make({
		loops: { rows: new Loop({ of: "rows" }) },
		view: ul(new Each(new LoopOf("rows"), li({ on: { click: new Send("anything") } }))),
	});
	assert.deepEqual(linesOf([spec, nested]).slice(1), [
		"error unknown-handler Nested.main > ul > Each(rows) > li > [on:click] > Send(anything): Nested doesn't handle anything",
	]);
});

test("what a component uses that a scope doesn't meet is reported, when a scope is given", () => {
	const save = new Ask("jar/Save");
	const shelfSpec = component({
		name: "Shelf",
		uses: {
			save,
			Jar: uses.component("Jar"),
			Lid: uses.component("Lid", { optional: true }),
			log: uses.message("Logged"),
		},
	}).make({ view: div() });
	// With no scope nothing says who answers or what is there.
	assert.deepEqual(linesOf([shelfSpec]), []);
	const scope = new ComponentScope("app");
	assert.deepEqual(linesOf([shelfSpec], { scope }), [
		"warning unmet-use Shelf: uses.save: nobody answers jar/Save in app",
		"warning unmet-use Shelf: uses.Jar: no component is named Jar in app",
	]);
	scope.registerAskHandler(save, () => 1);
	scope.registerComponent(component({ name: "Jar" }).make());
	assert.deepEqual(linesOf([shelfSpec], { scope }), []);
});

test("what a held component notifies with is what its holder takes under that name", () => {
	const idArgs = { id: Schema.Number };
	const childOf = (notifies) => component({ name: "Row", notifies }).make({ view: div() });
	const holderOf = (child, messages) =>
		component({
			name: "Table",
			model: Schema.Struct({
				rows: Schema.Array(Schema.Component(child)),
				top: Schema.Component(child),
			}),
			messages,
		}).make({ on: { removed: () => {} }, view: div() });
	const lines = (child, messages) => linesOf([child, holderOf(child, messages)]);
	const row = childOf({ removed: idArgs });
	assert.deepEqual(lines(row, { removed: idArgs }), []);
	// Each field that holds one is said: an array of them, and one alone.
	assert.deepEqual(lines(row, { removed: { id: Schema.String } }), [
		"error notify-args Table: on.removed: Row, in fields.rows, notifies removed with Struct(id:Number), and it takes Struct(id:String)",
		"error notify-args Table: on.removed: Row, in fields.top, notifies removed with Struct(id:Number), and it takes Struct(id:String)",
	]);
	// Where one of the two doesn't say the args, or the holder doesn't take it, nothing to compare.
	assert.deepEqual(lines(row, { removed: null }), []);
	assert.deepEqual(lines(childOf({ removed: null }), { removed: idArgs }), []);
	assert.deepEqual(lines(childOf({ closed: idArgs }), { removed: idArgs }), []);
});

test("a field of a type lint can't read into is said", () => {
	class EvenType extends Type {
		is(value) {
			return typeof value === "number" && value % 2 === 0;
		}
		makeDefault() {
			return 0;
		}
	}
	const spec = component({
		name: "Odd",
		model: Schema.Struct({
			count: Schema.Int,
			even: new EvenType(),
			pairs: Schema.Array(Schema.Struct({ left: new EvenType() })),
			any: Schema.NullOr(Schema.Any),
		}),
	}).make({ view: div() });
	assert.deepEqual(linesOf([spec]), [
		"warning opaque-type Odd: fields.even: nothing is read of a EvenType: its kind, EvenType, isn't one of schema's",
		"warning opaque-type Odd: fields.pairs: nothing is read of a EvenType: its kind, EvenType, isn't one of schema's",
	]);
});
