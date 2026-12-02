import assert from "node:assert/strict";
import { test } from "node:test";
import { Capture, DropHalf, DropIndex, EventProperty, SvgPoint } from "../src/extra/event-args.js";
import { DroppedFiles, TargetFiles } from "../src/extra/files.js";
import { signatureOf } from "../src/extra/schema.js";
import { TextTarget } from "../src/extra/to-html.js";
import { EventArg } from "../src/message.js";
import { component, defineViews, viewsOf } from "../src/porcelain/component.js";
import { messages } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { html } from "../src/porcelain/tags.js";
import { uses } from "../src/porcelain/uses.js";
import * as view from "../src/porcelain/view.js";
import {
	$if,
	call,
	each,
	eventChecked,
	eventDrag,
	eventKey,
	eventValue,
	field,
	local,
	loopOf,
	on,
	property,
	provided,
	pushView,
	render,
	renderEach,
	renderItem,
	send,
	typeOfExpression,
	withLocals,
} from "../src/porcelain/view.js";
import { Provided } from "../src/provide.js";
import { PushView, Render, RenderEach, RenderItem } from "../src/target.js";
import { Among } from "../src/util/walk.js";
import {
	Call,
	Each,
	Field,
	If,
	Local,
	LoopOf,
	On,
	Property,
	Send,
	WithLocals,
} from "../src/view.js";

test("each builder gives the expression written out", () => {
	const body = html.tags.li();
	assert.deepEqual(field("count"), new Field("count"));
	assert.deepEqual(local("value"), new Local("value"));
	assert.deepEqual(property(local("value"), "text"), new Property(new Local("value"), "text"));
	assert.deepEqual(call("plus", field("step"), 1), new Call("plus", new Field("step"), 1));
	assert.deepEqual($if(field("done"), "yes"), new If(new Field("done"), "yes"));
	assert.deepEqual($if(field("done"), "yes", "no"), new If(new Field("done"), "yes", "no"));
	assert.deepEqual(each("items", body), new Each("items", body));
	assert.deepEqual(each(loopOf("visible"), body), new Each(new LoopOf("visible"), body));
	assert.deepEqual(withLocals("stats", body), new WithLocals("stats", body));
	assert.deepEqual(render("main"), new Render("main"));
	assert.deepEqual(render("main", "edit"), new Render("main", "edit"));
	assert.deepEqual(renderEach("items", "row"), new RenderEach("items", "row"));
	assert.deepEqual(renderItem(), new RenderItem());
	assert.deepEqual(pushView("edit", body), new PushView("edit", body));
	assert.ok(provided("goal") instanceof Provided);
	assert.equal(provided("goal", 3).fallback, 3);
	assert.deepEqual(send("add", { by: 1 }), new Send("add", { by: 1 }));
	assert.deepEqual(send("inc").args, {});
	assert.deepEqual(on(send("add"), { key: "Enter" }), new On(new Send("add"), { key: "Enter" }));
	assert.ok(view.capture(send("press")) instanceof Capture);
});

test("the event args, by what they read", () => {
	assert.deepEqual(eventValue(), new EventArg("value"));
	assert.deepEqual(eventChecked(), new EventArg("checked"));
	assert.deepEqual(eventKey(), new EventArg("key"));
	assert.deepEqual(eventDrag(), new EventArg("drag"));
	assert.deepEqual(view.eventArg("pointer"), new EventArg("pointer"));
	assert.deepEqual(view.eventProperty("detail"), new EventProperty("detail"));
	assert.deepEqual(view.dropHalf("x"), new DropHalf("x"));
	assert.deepEqual(view.dropIndex("li"), new DropIndex("li", "y"));
	assert.ok(view.svgPoint() instanceof SvgPoint);
	assert.ok(view.targetFiles() instanceof TargetFiles);
	assert.ok(view.droppedFiles() instanceof DroppedFiles);
});

test("a whole component written with them is shown as the same written out", () => {
	const { ul, li, span, section, h1 } = html.tags;
	const todo = component({
		name: "Todo",
		model: Schema.Struct({ text: Schema.String, done: Schema.Boolean }),
	}).make({
		view: li({ class: $if(field("done"), "done", "open") }, field("text")),
	});
	const list = component({
		name: "List",
		model: Schema.Struct({ title: Schema.String, todos: Schema.Array(Schema.Component(todo)) }),
	}).make({
		queries: {
			left() {
				return this.todos.filter((item) => !item.done).length;
			},
			titled(suffix) {
				return `${this.title}${suffix}`;
			},
		},
		loops: { open: { of: "todos", filter: (_list, item) => !item.done } },
		locals: { stats: (it) => ({ all: it.todos.length }) },
		view: section(
			h1(call("titled", "!")),
			withLocals("stats", span(field("left"), " of ", local("all"))),
			ul(renderEach("todos")),
			ul(each(loopOf("open"), li(property(local("value"), "text")))),
		),
	});
	const target = defineViews(new TextTarget("dom"), todo, list);
	target.render(
		list.make({
			title: "Today",
			todos: [todo.make({ text: "write" }), todo.make({ text: "read", done: true })],
		}),
	);
	assert.equal(
		target.text,
		"<section><h1>Today!</h1><span>1 of 2</span>" +
			'<ul><li class="open">write</li><li class="done">read</li></ul>' +
			"<ul><li>write</li></ul></section>",
	);
});

test("among is an Among", () => {
	assert.deepEqual(view.among(field("kind"), ["a", "b"]), new Among(new Field("kind"), ["a", "b"]));
});

// A view written as a function of what it reads.
const { div } = html.tags;
const Count = Schema.Struct({ many: Schema.Int });
const Msg = messages({ Took: Count, Typed: { text: Schema.String } });
const lidSpec = component({ name: "Lid", model: Schema.Struct({ color: Schema.String }) }).make({
	view: (h, m) => h.i(m.color),
	views: { big: (h, m) => h.b(m.color) },
});
const Jar = component({
	name: "Jar",
	model: Schema.Struct({
		cookies: Schema.Int.annotate({ default: 3 }),
		note: Schema.NullOr(Schema.String),
		tags: Schema.Array(Schema.String).annotate({ default: ["a", "b"] }),
		byDay: Schema.Record(Schema.String, Schema.Number).annotate({ default: { mon: 1 } }),
		at: Schema.Struct({ x: Schema.Number, y: Schema.Number }),
		crumbs: Schema.Array(Schema.Struct({ size: Schema.Number })).annotate({
			default: [{ size: 2 }],
		}),
		lid: Schema.Component(lidSpec),
		lids: Schema.Array(Schema.Component(lidSpec)),
	}),
	messages: Msg,
	queries: { isEmpty: Schema.Boolean, plus: { args: [Schema.Number], returns: Schema.Number } },
	uses: {
		log: uses.message("Logged", { text: Schema.String }),
		theme: uses.provided("theme", Schema.String, { optional: true }),
	},
});
const jarWritten = {
	queries: {
		get isEmpty() {
			return this.cookies === 0;
		},
		plus(n) {
			return this.cookies + n;
		},
	},
	on: { Took: () => {}, Typed: () => {} },
};
const shown = (view, values = {}, targetName = "dom", key = "view") => {
	const spec = Jar.make({
		...jarWritten,
		...(key === "view" ? { view } : { renders: { [targetName]: view } }),
	});
	const target = defineViews(new TextTarget(targetName), spec, lidSpec);
	target.render(spec.make(values));
	return target.text;
};

test("m stands for the component: reading it gives the expression that reads it", () => {
	const made = {};
	Jar.make({
		...jarWritten,
		view: (h, m) => {
			Object.assign(made, { cookies: m.cookies, isEmpty: m.isEmpty, plus: m.plus(2), x: m.at.x });
			Object.assign(made, { at: m.at.$, tags: m.tags, lid: m.lid });
			return h.div();
		},
	});
	// The same expressions as one written out.
	assert.ok(made.cookies instanceof Field);
	assert.equal(made.cookies.name, "cookies");
	assert.ok(made.isEmpty instanceof Field);
	assert.ok(made.plus instanceof Call);
	assert.deepEqual([made.plus.name, made.plus.args], ["plus", [2]]);
	assert.ok(made.x instanceof Property);
	assert.deepEqual([made.x.source.name, made.x.name], ["at", "x"]);
	assert.ok(made.at instanceof Field);
	assert.ok(made.tags instanceof Field);
	assert.ok(made.lid instanceof Field);
	// And the type of what each gives.
	assert.equal(signatureOf(typeOfExpression(made.cookies)), "Number{int}");
	assert.equal(typeOfExpression(made.isEmpty), Schema.Boolean);
	assert.equal(typeOfExpression(made.plus), Schema.Number);
	assert.equal(signatureOf(typeOfExpression(made.x)), "Number");
	assert.equal(signatureOf(typeOfExpression(made.tags)), "Array(String)");
	assert.equal(typeOfExpression(new Field("cookies")), null);
});

test("a view as a function gives the tree a view written out is", () => {
	const text = shown((h, m) =>
		h.section(
			h.p({ class: "cookies" }, m.cookies, " cookies at ", m.at.x, ",", m.at.y),
			h.ul(m.tags.each((tag, index) => h.li(index, ":", tag))),
			h.ul(m.byDay.each((count, day) => h.li(day, "=", count))),
			h.ul(m.crumbs.each((crumb) => h.li(crumb.size))),
			h.if(m.isEmpty, h.span("none"), h.span("some")),
			h.span(m.plus(4)),
			m.lid.render(),
			m.lid.render("big"),
			h.ol(m.lids.renderEach("big")),
		),
	);
	assert.equal(
		text,
		'<section><p class="cookies">3 cookies at 0,0</p><ul><li>0:a</li><li>1:b</li></ul>' +
			"<ul><li>mon=1</li></ul><ul><li>2</li></ul><span>some</span><span>7</span>" +
			"<i></i><b></b><ol></ol></section>",
	);
	assert.equal(
		shown((h, m) => h.ol(m.lids.renderEach()), { lids: [lidSpec.make({ color: "red" })] }),
		"<ol><i>red</i></ol>",
	);
});

test("a name the component doesn't have is said as the view is made", () => {
	const making = (view) => () => Jar.make({ ...jarWritten, view });
	assert.throws(
		making((h, m) => h.p(m.cookeis)),
		/Jar's model has no cookeis \(it has cookies, note, tags, byDay, at, crumbs, lid, lids, isEmpty, plus\)/,
	);
	assert.throws(
		making((h, m) => h.p(m.at.z)),
		/the struct has no z \(it has \$, x, y\)/,
	);
	assert.throws(
		making((h) => h.p(h.uses.lgo({ text: "a" }))),
		/Jar's uses in a view has no lgo \(it has log, theme\)/,
	);
});

test("h has the tags of the target's dialect, and what else a view is made of", () => {
	// A message is a send of it; `with` reads the event; one it uses is made the same way.
	const spec = Jar.make({
		...jarWritten,
		view: (h, m) =>
			h.div(
				h.button({ "on:click": Msg.Took({ many: 1 }) }, "Take"),
				h.input({ "on:input": Msg.Typed.with({ text: h.event.value }) }),
				h.input({ "on:change": h.uses.log.with({ text: h.event.property("id") }) }),
				h.svg.circle({ r: 2 }),
				h.span(h.uses.theme),
				h.span(m.note),
			),
	});
	const [button, typed, logged, circle] = viewsOf(spec, "dom").main.children;
	assert.ok(button.events.click instanceof Send);
	assert.deepEqual([button.events.click.name, button.events.click.args], ["Took", { many: 1 }]);
	assert.equal(button.events.click.expects, Count);
	assert.ok(typed.events.input.args.text instanceof EventArg);
	assert.equal(logged.events.change.name, "Logged");
	assert.equal(circle.ns, "http://www.w3.org/2000/svg");
	// What is provided is read, and one that is optional gives nothing where nobody provides.
	const target = defineViews(new TextTarget("dom"), spec, lidSpec);
	target.render(spec.make());
	assert.match(target.text, /<span><\/span><span><\/span><\/div>$/);
	// For a target of another name, the tags of its dialect.
	assert.equal(
		shown((h, m) => h.text(m.cookies), {}, "tui", "renders"),
		"<text>3</text>",
	);
});

test("h is no promise, and nothing to write down: only a name of its own or a tag's", () => {
	Jar.make({
		...jarWritten,
		view: (h) => {
			assert.equal(h.then, undefined);
			assert.equal(h.toJSON, undefined);
			assert.equal(h.loop.then, undefined);
			assert.equal(h.locals.then, undefined);
			assert.equal(h.locals[Symbol.iterator], undefined);
			assert.equal(typeof h.section, "function");
			return h.div();
		},
	});
});

test("what a struct holds is read as a property of it: a collection in one has no each", () => {
	const Order = component({
		name: "Order",
		model: Schema.Struct({ to: Schema.Struct({ lines: Schema.Array(Schema.String) }) }),
	});
	Order.make({
		view: (h, m) => {
			assert.ok(m.to.lines instanceof Property);
			assert.equal(m.to.lines.each, undefined);
			return h.div();
		},
	});
});

test("a query that takes nothing and gives a struct is read as a field holding one is", () => {
	const Spot = component({
		name: "Spot",
		model: Schema.Struct({ x: Schema.Number }),
		queries: { here: Schema.Struct({ x: Schema.Number, y: Schema.Number }) },
	});
	Spot.make({
		queries: {
			get here() {
				return { x: this.x, y: 0 };
			},
		},
		view: (h, m) => {
			assert.ok(m.here.$ instanceof Field);
			assert.ok(m.here.y instanceof Property);
			assert.deepEqual([m.here.y.source.name, m.here.y.name], ["here", "y"]);
			return h.div();
		},
	});
});

test("loops and locals the component has, by name", () => {
	const spec = component({
		name: "List",
		model: Schema.Struct({ items: Schema.Array(Schema.Number).annotate({ default: [1, 2, 3] }) }),
	}).make({
		loops: { odd: { of: "items", filter: (_list, item) => item % 2 === 1 } },
		locals: { totals: (list) => ({ total: list.items.length }) },
		view: (h) =>
			h.div(
				h.ul(h.loop.odd.each((item, index) => h.li(index, ":", item))),
				h.locals.totals(h.p(h.local("total"))),
			),
	});
	const target = defineViews(new TextTarget("dom"), spec);
	target.render(spec.make());
	assert.equal(target.text, "<div><ul><li>0:1</li><li>2:3</li></ul><p>3</p></div>");
});

test("a view that isn't a function is the view itself", () => {
	const written = div(field("cookies"));
	const spec = Jar.make({ ...jarWritten, view: written });
	assert.equal(viewsOf(spec, "dom").main, written);
});

test("a declaration says what its loops go over and its locals: their bodies read them typed", () => {
	const made = {};
	const List = component({
		name: "List",
		model: Schema.Struct({
			items: Schema.Array(Schema.Struct({ title: Schema.String, size: Schema.Number })).annotate({
				default: [
					{ title: "a", size: 1 },
					{ title: "b", size: 2 },
					{ title: "c", size: 3 },
				],
			}),
			byDay: Schema.Record(Schema.String, Schema.Number),
		}),
		loops: {
			big: { of: "items", locals: { isLast: Schema.Boolean } },
			days: "byDay",
		},
		locals: { totals: { total: Schema.Number } },
	});
	const spec = List.make({
		// Only the hooks: what each is of is the declaration's to say.
		loops: {
			big: {
				filter: (_list, item) => item.size > 1,
				enrich: (list, _item, index) => ({ isLast: index === list.items.length - 1 }),
			},
		},
		locals: { totals: (list) => ({ total: list.items.length }) },
		view: (h) =>
			h.div(
				h.ul(
					h.loop.big.each((item, index, locals) => {
						Object.assign(made, { title: item.title, isLast: locals.isLast });
						return h.li(index, ":", item.title, h.if(locals.isLast, "!"));
					}),
				),
				h.locals.totals((locals) => {
					made.total = locals.total;
					return h.p(locals.total);
				}),
			),
	});
	const target = defineViews(new TextTarget("dom"), spec);
	target.render(spec.make());
	assert.equal(target.text, "<div><ul><li>1:b</li><li>2:c!</li></ul><p>3</p></div>");
	// An item's field is read from the item, and each says the type of what it reads.
	assert.ok(made.title instanceof Property);
	assert.equal(typeOfExpression(made.title), Schema.String);
	assert.equal(typeOfExpression(made.isLast), Schema.Boolean);
	assert.equal(typeOfExpression(made.total), Schema.Number);
	// A loop that says no hooks is still one: every item.
	assert.equal(spec.loopFor("days").of, "byDay");
	const making = (view) => () => List.make({ locals: { totals: () => ({ total: 0 }) }, view });
	assert.throws(
		making((h) => h.loop.bgi.each(() => h.li())),
		/List has no loop bgi \(it has big, days\)/,
	);
	assert.throws(
		making((h) => h.loop.big.each((_item, _key, locals) => h.li(locals.isLats))),
		/the loop big's locals has no isLats \(it has isLast\)/,
	);
	assert.throws(
		making((h) => h.locals.totlas(h.p())),
		/List has no locals totlas \(it has totals\)/,
	);
});

test("the loops and locals a declaration says are exactly those written", () => {
	const said = { name: "List", model: Schema.Struct({ items: Schema.Array(Schema.Number) }) };
	assert.throws(
		() => component({ ...said, loops: { all: "itmes" } }),
		/List: the loop all is of itmes, which is no array and no record of its model/,
	);
	const List = component({
		...said,
		loops: { all: "items" },
		locals: { totals: { n: Schema.Number } },
	});
	const locals = { totals: () => ({ n: 1 }) };
	assert.throws(
		() => List.make({ locals, loops: { odd: { filter: () => true } } }),
		/List: it has the loop odd, which isn't among those it says it has/,
	);
	assert.throws(
		() => List.make({ locals, loops: { all: { of: "other" } } }),
		/List: the loop all is of items, as its declaration says/,
	);
	assert.throws(() => List.make({}), /List: it says it has the locals totals and doesn't/);
	assert.throws(
		() => List.make({ locals: { ...locals, more: () => ({}) } }),
		/List: it has the locals more, which aren't among those it says it has/,
	);
	// One that says neither takes what is written, each loop saying what it is of.
	const loose = component(said).make({
		loops: { odd: { of: "items", filter: (_list, item) => item % 2 === 1 } },
		view: (h) => h.ul(h.loop.odd.each((item) => h.li(item))),
	});
	const target = defineViews(new TextTarget("dom"), loose);
	target.render(loose.make({ items: [1, 2, 3] }));
	assert.equal(target.text, "<ul><li>1</li><li>3</li></ul>");
});
