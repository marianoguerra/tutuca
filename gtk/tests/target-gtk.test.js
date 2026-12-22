// GtkTarget on a backend with no GTK: what it makes, keeps, writes and connects, and the
// messages a widget's signals become.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	component,
	defineViews,
	Element,
	eventChecked,
	eventValue,
	Host,
	html,
	join,
	Schema,
	send,
	Text,
} from "tutuca";
import { makeRoot } from "../../examples/counters/counters.js";
import { defineGtkViews } from "../../examples/counters/gtk-views.js";
import { FakeBackend } from "../src/backend-fake.js";
import { GtkTarget } from "../src/target.js";

// The counters, on a fake window, joined to a host as an app joins them.
const counters = () => {
	const backend = new FakeBackend();
	const window = backend.window();
	const target = new GtkTarget(window, backend);
	defineGtkViews(target);
	const host = new Host(makeRoot(), { requestTurn: (run) => run() });
	join(host, target);
	const find = (predicate, from = window) => {
		for (const { widget } of from.children) {
			if (predicate(widget)) return widget;
			const inside = find(predicate, widget);
			if (inside !== null) return inside;
		}
		return null;
	};
	const all = (predicate, from = window) =>
		from.children.flatMap(({ widget }) => [
			...(predicate(widget) ? [widget] : []),
			...all(predicate, widget),
		]);
	return { backend, window, target, host, find, all };
};

// The widgets of the counters, by what says them: a button by its tooltip, a count by its
// `numeric` label in a counter's row.
const tipped = (all, tooltip) => all((widget) => widget.props.tooltipText === tooltip);
const counts = (all) =>
	all((widget) => widget.tag === "AdwActionRow" && widget.props.title === "Count").map(
		(row) => row.children[0].widget,
	);

test("a tree is shown as widgets: text in the widget that says it, slots where they go", () => {
	const { backend, window } = counters();
	const row = (count) =>
		`AdwActionRow(suffix:GtkLabel "${count}", suffix:GtkButton, suffix:GtkButton, suffix:GtkButton)`;
	assert.equal(
		backend.describe(window),
		"AdwApplicationWindow(AdwToolbarView(top:AdwHeaderBar(start:GtkButton), AdwClamp(GtkBox(" +
			`GtkListBox(${row(0)}, ${row(5)}), ` +
			'GtkListBox(AdwActionRow(suffix:GtkLabel "5"))))))',
	);
	const label = backend.log.find(
		([op, , props]) => op === "create" && props?.cssClasses?.[0] === "numeric",
	);
	assert.deepEqual(label[2], { cssClasses: ["numeric"] });
});

test("a signal is a message at the path of the component, and what it changed is all written", () => {
	const { backend, all } = counters();
	const [label] = counts(all);
	const total = all((widget) => widget.props.title === "Total")[0].children[0].widget;
	backend.log.length = 0;
	backend.emit(tipped(all, "Increase")[0], "clicked");
	assert.equal(label.text, "1");
	assert.equal(total.text, "6");
	// Two texts changed, and nothing else: no widget made, moved or connected again.
	assert.deepEqual(backend.log, [
		["text", String(label), "1"],
		["text", String(total), "6"],
	]);
});

test("a class follows what the view says of it", () => {
	const { backend, all } = counters();
	const [label] = counts(all);
	backend.emit(tipped(all, "Decrease")[0], "clicked");
	assert.deepEqual(label.props.cssClasses, ["numeric", "error"]);
	backend.emit(tipped(all, "Increase")[0], "clicked");
	assert.deepEqual(label.props.cssClasses, ["numeric"]);
});

test("a component's widgets are kept with it: removing one keeps the others' as they are", () => {
	const { backend, find, all } = counters();
	const [firstRow, secondRow] = all((widget) => widget.props.title === "Count");
	const list = find((widget) => widget.childWidgets.includes(firstRow));
	backend.log.length = 0;
	backend.emit(tipped(all, "Remove")[0], "clicked");
	assert.deepEqual(list.childWidgets, [secondRow]);
	assert.equal(firstRow.discarded, true);
	assert.equal(secondRow.discarded, false);
	// The second one's widgets aren't made again: they move up, as they are.
	assert.equal(backend.log.filter(([op]) => op === "create").length, 0);
	// And its buttons still send to it, now at index 0.
	backend.emit(tipped(all, "Increase")[0], "clicked");
	assert.equal(counts(all)[0].text, "6");
});

test("adding a component makes its widgets, connected, at the end", () => {
	const { backend, all } = counters();
	backend.emit(tipped(all, "Add a counter")[0], "clicked");
	assert.equal(counts(all).length, 3);
	backend.emit(tipped(all, "Increase")[2], "clicked");
	assert.deepEqual(
		counts(all).map((widget) => widget.text),
		["0", "5", "1"],
	);
});

// One component with its GTK view written beside it, joined to a host on a fake window.
const show = (said, values, written) => {
	const spec = component(said).make(written);
	const backend = new FakeBackend();
	const window = backend.window();
	const target = defineViews(new GtkTarget(window, backend), spec);
	const host = new Host(spec.make(values), { requestTurn: (run) => run() });
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push(message.name);
		host.arrive(path, message);
	};
	host.afterTurn((root) => target.render(root));
	target.render(host.root);
	return { backend, window, target, host, arrived, first: () => window.children[0].widget };
};

test("a view written beside its component is made in the gtk dialect", () => {
	const { backend, window } = show(
		{ name: "Hello", model: Schema.Struct({ who: Schema.String }) },
		{ who: "gtk" },
		{ renders: { gtk: (h, m) => h.GtkLabel("hello ", m.who) } },
	);
	assert.equal(backend.describe(window), 'AdwApplicationWindow(GtkLabel "hello gtk")');
});

test("what an entry holds is the event's value, and the write back isn't done again", () => {
	const { backend, host, arrived, first } = show(
		{
			name: "Typed",
			model: Schema.Struct({ name: Schema.String }),
			messages: { typed: { text: Schema.String } },
		},
		{ name: "" },
		{
			on: {
				typed: (draft, { text }) => {
					draft.name = text;
				},
			},
			renders: {
				gtk: (h, m) =>
					h.GtkEntry({ text: m.name, on: { changed: send("typed", { text: eventValue() }) } }),
			},
		},
	);
	const entry = first();
	backend.log.length = 0;
	backend.type(entry, "ada");
	assert.deepEqual(arrived, ["typed"]);
	assert.equal(host.root.name, "ada");
	// The entry holds what the view says already: it isn't written, and the cursor stays.
	assert.deepEqual(backend.log, []);
});

test("what a check button holds is the event's checked", () => {
	const { backend, host, first } = show(
		{
			name: "Done",
			model: Schema.Struct({ done: Schema.Boolean }),
			messages: { set: { done: Schema.Boolean } },
		},
		{ done: false },
		{
			on: {
				set: (draft, { done }) => {
					draft.done = done;
				},
			},
			renders: {
				gtk: (h, m) =>
					h.GtkCheckButton({
						active: m.done,
						on: { toggled: send("set", { done: eventChecked() }) },
					}),
			},
		},
	);
	backend.toggle(first(), true);
	assert.equal(host.root.done, true);
});

test("signals are connected once, and let go of with the widget", () => {
	const { backend, host, target } = show(
		{ name: "Toggle", model: Schema.Struct({ on: Schema.Boolean }), messages: { flip: {} } },
		{ on: true },
		{
			on: {
				flip: (draft) => {
					draft.on = !draft.on;
				},
			},
			renders: {
				gtk: (h, m) =>
					h.GtkBox(
						h.if(m.on, h.GtkButton({ on: { clicked: send("flip") } }, "on"), h.GtkLabel("off")),
					),
			},
		},
	);
	const button = target.shown[0].children[0].widget;
	backend.emit(button, "clicked");
	assert.equal(host.root.on, false);
	assert.deepEqual(
		backend.log.filter(([op]) => op === "connect" || op === "disconnect" || op === "discard"),
		[
			["connect", String(button), "clicked"],
			["disconnect", String(button), "clicked"],
			["discard", String(button)],
		],
	);
});

test("a widget with focused takes the focus once it is shown", () => {
	const { first } = show(
		{ name: "Focus", model: Schema.Struct({}) },
		{},
		{ renders: { gtk: (h) => h.GtkEntry({ focused: true }) } },
	);
	assert.equal(first().focused, true);
	assert.equal("focused" in first().props, false);
});

test("text outside of a widget, and an element of another dialect, say what is wrong", () => {
	const backend = new FakeBackend();
	const target = new GtkTarget(backend.window(), backend);
	const loose = component({ name: "Loose", model: Schema.Struct({}) }).make({});
	target.define(loose, { main: new Text("loose") });
	assert.throws(() => target.render(loose.make()), /outside of a widget/);
	const page = component({ name: "Page", model: Schema.Struct({}) }).make({});
	target.define(page, { main: html.tags.div() });
	assert.throws(() => target.render(page.make()), /div is not a GTK widget/);
});

// The board on a fake window, laid out as a test says: each card row 40 high, from the top.
const board = async () => {
	const { defineKanbanGtkViews } = await import("../../examples/kanban/gtk-views.js");
	const { makeBoard, makeScope } = await import("../../examples/kanban/kanban.js");
	const backend = new FakeBackend();
	const window = backend.window();
	const target = defineKanbanGtkViews(new GtkTarget(window, backend));
	const host = new Host(makeBoard({}, makeScope()), { requestTurn: (run) => run() });
	join(host, target);
	const nodes = (predicate, from = target.shown) =>
		from.flatMap((node) => [
			...(predicate(node) ? [node] : []),
			...nodes(predicate, node.children),
		]);
	const lists = () => nodes((node) => Object.hasOwn(node.element.events, "drop"));
	const layOut = () => {
		for (const list of lists()) {
			list.widget.size = { width: 300, height: 400 };
			nodes((node) => node.element.attrs.dragtype === "card", list.children).forEach((card, i) => {
				card.widget.bounds = { left: 0, top: 40 + 40 * i, width: 300, height: 40 };
			});
		}
	};
	layOut();
	return { backend, target, host, nodes, lists, layOut };
};
const titles = (host) =>
	host.root.lists.map((list) => [list.title, list.cards.map((card) => card.title)]);

test("a card dragged onto a list goes where it is dropped among the list's cards", async () => {
	const { backend, host, nodes, lists } = await board();
	const before = titles(host);
	const card = nodes((node) => node.element.attrs.dragtype === "card")[0];
	// Onto the second list, below the middle of its one card: after it.
	assert.equal(backend.dragOnto(card.widget, lists()[1].widget, 150, 70), true);
	const [[todo, todoCards], [doing, doingCards], ...rest] = before;
	assert.deepEqual(titles(host), [
		[todo, todoCards.slice(1)],
		[doing, [...doingCards, todoCards[0]]],
		...rest,
	]);
});

test("a card dropped above the first card of a list goes first", async () => {
	const { backend, host, nodes, lists } = await board();
	const moved = host.root.lists[0].cards[1].title;
	const card = nodes((node) => node.element.attrs.dragtype === "card")[1];
	backend.dragOnto(card.widget, lists()[2].widget, 150, 10);
	assert.equal(host.root.lists[2].cards[0].title, moved);
});

test("a list dragged by its header goes before or after another, by the half it is dropped on", async () => {
	const { backend, host, nodes, lists } = await board();
	const names = () => host.root.lists.map((list) => list.title);
	const [a, b, c] = names();
	const header = nodes((node) => node.element.attrs.dragtype === "list")[0];
	backend.dragOnto(header.widget, lists()[2].widget, 250, 10);
	assert.deepEqual(names(), [b, c, a]);
});

test("a drag is let go of as it ends, and a drop with none is no move", async () => {
	const { backend, target, host, lists } = await board();
	const before = titles(host);
	assert.equal(lists()[0].widget.dropTarget.drop(10, 10), true);
	assert.equal(target.drag, null);
	assert.deepEqual(titles(host), before);
	assert.ok(backend.log.some(([op]) => op === "drag source"));
});

test("a widget whose text is gone says none, or what a property says", () => {
	const backend = new FakeBackend();
	const window = backend.window();
	const target = new GtkTarget(window, backend);
	const label = (attrs, ...children) => new Element("GtkLabel", attrs, {}, children, "gtk");
	target.display(label({}, new Text("hello")));
	const [{ widget }] = window.children;
	assert.equal(widget.text, "hello");
	target.display(label({}));
	assert.equal(widget.text, "");
	assert.equal(window.children[0].widget, widget);
});
