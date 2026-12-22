import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "../src/component.js";
import { DropAmong, DropHalf } from "../src/extra/event-args.js";
import { EventArg } from "../src/message.js";
import { Element, pathAt } from "../src/node.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { tui } from "../src/porcelain/tags.js";
import { update } from "../src/record.js";
import { ArrayType, BooleanType, StringType } from "../src/schema.js";
import {
	attachTerminal,
	eventsOf,
	LaidBox,
	LaidText,
	MouseDown,
	MouseMove,
	MouseUp,
	Region,
	Screen,
	Style,
	TuiTarget,
	Wheel,
} from "../src/target/tui.js";
import { Drag, RenderEach } from "../src/target.js";
import { Each, Field, If, Local, On, Send } from "../src/view.js";

const { box, text, button, checkbox, input } = tui.tags;

// A component with one view, shown on a small screen. `arrived` is what the target said
// happened; a handler in `on` is run on the spot, and the result shown, as a host would.
const show = (view, values = {}, { fields = {}, on = {}, columns = 30, rows = 8 } = {}) => {
	const spec = component({ name: "Shown", model: Schema.Struct(fields) }).make({ on });
	const target = new TuiTarget({ columns, rows });
	target.define(spec, { main: view });
	let root = spec.make(values);
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push({ path: String(path), name: message.name, ...message.args });
		const handler = spec.handlerFor(message.name);
		if (handler !== null) root = handler.handle(root, path, message.args, null);
		target.render(root);
	};
	target.render(root);
	return { target, arrived, root: () => root };
};
const lines = (...rows) => rows.join("\n");

test("a screen is a grid of cells: text is written from a cell on, and clipped", () => {
	const screen = new Screen(6, 2);
	screen.put(1, 0, "hello!!", new Style());
	screen.put(-1, 1, "ab", new Style());
	screen.put(0, 5, "nowhere", new Style());
	assert.equal(screen.toText(), lines(" hello", "b"));
});

test("a style is what attrs say over what was said around, as codes for a terminal", () => {
	const plain = new Style();
	assert.equal(plain.with({ class: "x" }), plain);
	const loud = plain.with({ bold: true, color: "red" });
	assert.equal(loud.codes, "1;31");
	assert.equal(loud.with({ color: "gray", underline: true }).codes, "1;4;90");
	assert.equal(plain.with({ background: "blue", inverse: true, dim: true }).codes, "2;7;44");
	assert.equal(plain.codes, "");
	// Beyond the eight: one of 256, and any by its red, green and blue.
	assert.equal(plain.with({ color: 208 }).codes, "38;5;208");
	assert.equal(plain.with({ background: "#ff8000" }).codes, "48;2;255;128;0");
	assert.equal(plain.with({ background: "gray" }).codes, "100");
	assert.equal(plain.with({ italic: true, strikethrough: true }).codes, "3;9");
});

test("a wide character takes two cells; written over in part, what is left is a space", () => {
	const screen = new Screen(6, 1);
	screen.put(0, 0, "a中b", new Style());
	assert.equal(screen.toText(), "a中b");
	assert.equal(screen.cells[0][2].char, "");
	screen.put(2, 0, "x", new Style());
	assert.equal(screen.toText(), "a xb");
	// One that doesn't fit whole isn't written.
	screen.put(5, 0, "中", new Style());
	assert.equal(screen.cells[0][5].char, " ");
});

test("a screen as a terminal takes it, after another: only the cells that changed", () => {
	const before = new Screen(6, 2);
	before.put(0, 0, "abcdef", new Style());
	const after = new Screen(6, 2);
	after.put(0, 0, "abXYef", new Style());
	after.put(5, 1, "z", new Style({ bold: true }));
	assert.equal(after.toAnsi(before), "\x1b[1;3H\x1b[0mXY\x1b[0m\x1b[2;6H\x1b[0;1mz\x1b[0m");
	assert.equal(after.toAnsi(after), "");
	// Of another size, it is the whole screen.
	assert.ok(after.toAnsi(new Screen(3, 2)).startsWith("\x1b[H"));
});

test("a region writes only in its cells, and shows the rows of the layout it is shifted to", () => {
	const screen = new Screen(8, 3);
	const region = new Region(screen, { left: 0, top: 0, right: 8, bottom: 3 }, 10);
	region.put(0, 10, "top", new Style());
	region.put(0, 9, "above", new Style());
	const inner = region.within(2, 11, 3, 2, 5);
	inner.put(0, 16, "abcdefgh", new Style());
	inner.put(2, 20, "far", new Style());
	assert.equal(screen.toText(), lines("top", "  cde"));
	inner.restyle(0, 16, 8, 1, { bold: true });
	assert.equal(screen.cells[1][1].style.bold, false);
	assert.equal(screen.cells[1][2].style.bold, true);
});

test("a screen as a terminal takes it: a style per run, rows from the top left", () => {
	const screen = new Screen(4, 2);
	screen.put(0, 0, "ab", new Style({ bold: true }));
	assert.equal(
		screen.toAnsi(),
		"\x1b[H\x1b[0;1mab\x1b[0m  \x1b[0m\x1b[K\r\n\x1b[0m    \x1b[0m\x1b[K",
	);
});

test("a box puts its children one under the other, or side by side", () => {
	const { target } = show(
		box(
			{},
			text({}, "one"),
			box({ direction: "row", gap: 2 }, text({}, "a"), text({}, "b")),
			"three",
		),
	);
	assert.equal(target.text, lines("one", "a  b", "three"));
});

test("gap, padding and a border with a title; in a column a box is as wide as it may be", () => {
	const { target } = show(
		box({ border: true, title: "T", padding: 1, gap: 1 }, text({}, "a"), text({}, "b")),
		{},
		{ columns: 12 },
	);
	assert.equal(
		target.text,
		lines(
			"┌─ T ──────┐",
			"│          │",
			"│ a        │",
			"│          │",
			"│ b        │",
			"│          │",
			"└──────────┘",
		),
	);
});

test("in a row a box is as wide as it wants, a width is kept, and what grows takes the rest", () => {
	const { target } = show(
		box(
			{ direction: "row" },
			box({ border: true }, text({}, "a")),
			box({ width: 4 }, text({}, "wide text")),
			box({ grow: 1 }),
			text({}, "end"),
		),
		{},
		{ columns: 20 },
	);
	assert.equal(target.text, lines("┌─┐wide          end", "│a│", "└─┘"));
});

test("align end puts the children of a row at its bottom", () => {
	const { target } = show(box({ direction: "row", align: "end" }, text({}, "a\nb"), text({}, ",")));
	assert.equal(target.text, lines("a", "b,"));
});

test("a text has as many lines as it says, and text by itself in a box is a text", () => {
	const { target } = show(
		box({}, text({}, "a\nbc"), "d ", new Field("n")),
		{ n: "e" },
		{
			fields: { n: new StringType() },
		},
	);
	assert.equal(target.text, lines("a", "bc", "d", "e"));
	assert.ok(target.root.children[0] instanceof LaidBox);
	assert.ok(target.root.children[0].children[0] instanceof LaidText);
});

test("a button, a checkbox and an input show what their attrs say", () => {
	const { target } = show(
		box(
			{},
			button({}, "Go"),
			checkbox({ checked: true }, "done"),
			checkbox({}),
			input({ value: "milk", width: 8 }),
			input({ placeholder: "What?", width: 8 }),
		),
	);
	assert.equal(target.text, lines("[Go]", "[x] done", "[ ]", "milk", "What?"));
});

test("an element styles its text and its children's; the focused one is inverse", () => {
	const { target } = show(box({ color: "red" }, text({ bold: true }, "a"), button({}, "b")));
	const cell = (x, y) => target.screen.cells[y][x];
	assert.equal(cell(0, 0).style.codes, "1;31");
	assert.equal(cell(0, 1).style.codes, "7;31");
});

test("Tab moves the focus over what can have it, around, and Shift+Tab back", () => {
	const { target } = show(
		box({}, button({}, "a"), text({}, "no"), button({ disabled: true }, "off"), button({}, "b")),
	);
	const focusedText = () => target.focused.lines[0];
	assert.equal(focusedText(), "[a]");
	target.key({ key: "Tab" });
	assert.equal(focusedText(), "[b]");
	target.key({ key: "Tab" });
	assert.equal(focusedText(), "[a]");
	target.key({ key: "Tab", shift: true });
	assert.equal(focusedText(), "[b]");
	// The arrows up and down move it too, where the node has no use for them.
	target.key({ key: "ArrowUp" });
	assert.equal(focusedText(), "[a]");
	target.key({ key: "ArrowDown" });
	assert.equal(focusedText(), "[b]");
});

test("Enter or space on a button is a click, at the path of where the button is", () => {
	const { target, arrived } = show(
		box(
			{},
			new Each(
				"items",
				button({ on: { click: new Send("pick", { key: new Local("key") }) } }, new Local("value")),
			),
		),
		{ items: ["a", "b"] },
		{ fields: { items: new ArrayType(new StringType()) } },
	);
	target.key({ key: "Enter" });
	target.key({ key: "Tab" });
	target.key({ key: " " });
	assert.deepEqual(arrived, [
		{ path: ".items[0]", name: "pick", key: 0 },
		{ path: ".items[1]", name: "pick", key: 1 },
	]);
});

test("the element that reacts is the nearest one up from the node with the focus", () => {
	const { target, arrived } = show(
		box(
			{ on: { click: new Send("outer") } },
			button({}, "inner has none"),
			button({ on: { click: new Send("inner") } }, "x"),
		),
	);
	target.key({ key: "Enter" });
	target.key({ key: "Tab" });
	target.key({ key: "Enter" });
	assert.deepEqual(
		arrived.map((message) => message.name),
		["outer", "inner"],
	);
});

test("a checkbox's change says what checked would become; it shows what its attr says", () => {
	const { target, arrived } = show(
		checkbox(
			{
				checked: new Field("on"),
				on: { change: new Send("set", { checked: new EventArg("checked") }) },
			},
			"on",
		),
		{},
		{
			fields: { on: new BooleanType() },
			on: {
				set: (draft, args) => {
					draft.on = args.checked;
				},
			},
		},
	);
	target.key({ key: "Enter" });
	assert.equal(target.text, "[x] on");
	target.key({ key: " " });
	assert.equal(target.text, "[ ] on");
	assert.deepEqual(
		arrived.map((message) => message.checked),
		[true, false],
	);
});

test("typing in an input is an input event with the value that would give", () => {
	const { target, arrived, root } = show(
		input({
			value: new Field("text"),
			on: { input: new Send("type", { text: new EventArg("value") }) },
		}),
		{ text: "ab" },
		{
			fields: { text: new StringType() },
			on: {
				type: (draft, args) => {
					draft.text = args.text;
				},
			},
		},
	);
	target.key({ key: "c" });
	target.key({ key: " " });
	target.key({ key: "é" });
	target.key({ key: "Backspace" });
	target.key({ key: "x", ctrl: true });
	assert.equal(root().text, "abc ");
	assert.deepEqual(
		arrived.map((message) => message.text),
		["abc", "abc ", "abc é", "abc "],
	);
	// The caret is after the text, the other way around.
	assert.equal(target.screen.cells[0][4].style.inverse, true);
});

test("an input that nobody listens to shows its value, whatever is typed", () => {
	const { target } = show(input({ value: "fixed" }));
	target.key({ key: "x" });
	assert.equal(target.text, "fixed");
});

test("a key is a keydown first: a reaction takes it, and may prevent what it does by itself", () => {
	const { target, arrived } = show(
		input({
			value: new Field("text"),
			on: {
				input: new Send("type", { text: new EventArg("value") }),
				keydown: [
					new On(new Send("add", { text: new EventArg("value") }), { key: "Enter" }),
					new On(new Send("swallow"), { key: "x", prevent: true }),
					new On(new Send("all"), { key: "a", held: ["ctrl"] }),
				],
			},
		}),
		{ text: "milk" },
		{ fields: { text: new StringType() } },
	);
	target.key({ key: "Enter" });
	target.key({ key: "x" });
	target.key({ key: "a", ctrl: true });
	target.key({ key: "y" });
	assert.deepEqual(arrived, [
		{ path: "·", name: "add", text: "milk" },
		{ path: "·", name: "swallow" },
		{ path: "·", name: "all" },
		{ path: "·", name: "type", text: "milky" },
	]);
});

test("the node that loses the focus says so: a blur, with what it had", () => {
	const { target, arrived } = show(
		box(
			{},
			input({ value: "tea", on: { blur: new Send("left", { text: new EventArg("value") }) } }),
			button({}, "ok"),
		),
	);
	target.key({ key: "Tab" });
	assert.deepEqual(arrived, [{ path: "·", name: "left", text: "tea" }]);
});

test("the focused attr gives the focus", () => {
	const { target } = show(
		box({}, button({}, "a"), new If(new Field("editing"), input({ focused: true, value: "x" }))),
		{ editing: true },
		{ fields: { editing: new BooleanType() } },
	);
	assert.equal(target.focused.constructor.name, "LaidInput");
});

test("the focused attr gives the focus when a tree is shown, and Tab still leaves it", () => {
	const { target } = show(box({}, button({ focused: true }, "a"), button({}, "b")));
	assert.equal(target.focused.lines[0], "[a]");
	target.key({ key: "Tab" });
	assert.equal(target.focused.lines[0], "[b]");
	target.resize(40, 10);
	assert.equal(target.focused.lines[0], "[b]");
	target.display(target.tree);
	assert.equal(target.focused.lines[0], "[a]");
});

// A list of notes, each a component: what the focus is known by when the list changes.
const noteSpec = component({
	name: "Note",
	model: Schema.Struct({ title: new StringType() }),
}).make();
const notesSpec = component({
	name: "Notes",
	model: Schema.Struct({ notes: new ArrayType(new ComponentType(noteSpec)) }),
}).make();
const showNotes = (titles) => {
	const target = new TuiTarget({ columns: 20, rows: 3 });
	target.define(noteSpec, {
		main: box(
			{ direction: "row" },
			button({ on: { click: new Send("open") } }, new Field("title")),
		),
	});
	target.define(notesSpec, { main: box({}, new RenderEach("notes")) });
	const make = (list) => notesSpec.make({ notes: list.map((title) => noteSpec.make({ title })) });
	target.render(make(titles));
	return { target, make };
};

test("the focus stays where it is when the tree is shown again, and goes near when it is gone", () => {
	const { target, make } = showNotes(["a", "b", "c"]);
	target.key({ key: "Tab" });
	target.key({ key: "Tab" });
	assert.equal(target.focused.lines[0], "[c]");
	target.render(make(["a", "b", "c", "d"]));
	assert.equal(target.focused.lines[0], "[c]");
	target.render(make(["a"]));
	assert.equal(target.focused.lines[0], "[a]");
	target.render(make([]));
	assert.equal(target.focused, null);
	target.key({ key: "Tab" });
	target.key({ key: "Enter" });
});

test("a tree taller than the screen: the focus is brought into view, and PageDown moves it", () => {
	const { target } = showNotes(["a", "b", "c", "d", "e", "f"]);
	assert.equal(target.text, lines("[a]", "[b]", "[c]"));
	target.key({ key: "Tab", shift: true });
	assert.equal(target.text, lines("[d]", "[e]", "[f]"));
	target.key({ key: "PageUp" });
	assert.equal(target.text, lines("[b]", "[c]", "[d]"));
	target.key({ key: "PageUp" });
	assert.equal(target.scrollTop, 0);
	target.key({ key: "PageDown" });
	target.key({ key: "PageDown" });
	assert.equal(target.scrollTop, 3);
});

test("a click on a cell focuses and clicks what is there, at its path", () => {
	const { target } = showNotes(["a", "b", "c"]);
	const arrived = [];
	target.onMessage = (path, message) => arrived.push(`${path} ${message.name}`);
	target.click(1, 1);
	assert.equal(target.focused.lines[0], "[b]");
	target.click(15, 2);
	target.click(1, 7);
	assert.deepEqual(arrived, [".notes[1] open"]);
});

test("a click on an input gives it the focus and nothing else; on a checkbox it is a change", () => {
	const { target, arrived } = show(
		box({}, button({}, "a"), input({ value: "v" }), checkbox({ on: { change: new Send("set") } })),
	);
	target.click(0, 1);
	assert.equal(target.focused.constructor.name, "LaidInput");
	target.click(1, 2);
	assert.deepEqual(
		arrived.map((message) => message.name),
		["set"],
	);
});

test("the path of every laid node is pathAt of the tree: the `PathNode`s are kept", () => {
	const { target } = showNotes(["a", "b"]);
	// Every element of the tree, with the path the tree says it has.
	const fromTree = [];
	const visit = (node, location) => {
		if (node instanceof Element) fromTree.push(`${node.tag} ${pathAt(target.tree, location)}`);
		(node.children ?? []).forEach((child, index) => {
			visit(child, [...location, index]);
		});
	};
	visit(target.tree, []);
	// The laid nodes, but for the box everything is in and the texts made of bare text.
	const laid = target.root
		.all()
		.slice(1)
		.map((node) => `${node.element.tag} ${node.path}`);
	assert.deepEqual(laid, fromTree);
	assert.ok(laid.includes("button .notes[1]"));
});

test("another element is a class and a tag", () => {
	class LaidRule extends LaidText {
		get lines() {
			return ["-".repeat(this.attrs.length)];
		}
	}
	const spec = component({ name: "Ruled" }).make();
	const target = new TuiTarget({ columns: 10, rows: 2 });
	target.elements.rule = LaidRule;
	target.define(spec, { main: box({}, tui.tags.rule({ length: 4 }), "x") });
	target.render(spec.make());
	assert.equal(target.text, lines("----", "x"));
});

test("write gets each display as a terminal takes it, and resize shows it again", () => {
	const written = [];
	const spec = component({ name: "Hello" }).make();
	const target = new TuiTarget({ columns: 5, rows: 1, write: (data) => written.push(data) });
	target.define(spec, { main: text({}, "hello world") });
	target.render(spec.make());
	assert.equal(written.at(-1), "\x1b[H\x1b[0mhello\x1b[0m\x1b[K");
	target.resize(11, 1);
	assert.equal(target.text, "hello world");
	assert.equal(written.length, 2);
});

test("after the first display, write gets only what changed", () => {
	const written = [];
	const spec = component({ name: "Count", model: Schema.Struct({ n: new StringType() }) }).make({
		on: {
			set: (draft) => {
				draft.n = "2";
			},
		},
	});
	const target = new TuiTarget({ columns: 10, rows: 1, write: (data) => written.push(data) });
	target.define(spec, { main: button({ on: { click: new Send("set") } }, "n=", new Field("n")) });
	target.render(spec.make({ n: "1" }));
	target.render(spec.make({ n: "2" }));
	assert.equal(written.length, 2);
	assert.equal(written[1], "\x1b[1;4H\x1b[0;7m2\x1b[0m");
	// Shown again as it is, there is nothing to write.
	target.redraw();
	assert.equal(written.length, 2);
});

test("eventsOf: the keys and clicks in what a terminal sent", () => {
	assert.deepEqual(eventsOf("a\r\t\x7f"), [
		{ key: "a" },
		{ key: "Enter" },
		{ key: "Tab" },
		{ key: "Backspace" },
	]);
	assert.deepEqual(eventsOf("\x1b[A\x1b[B\x1b[Z\x1b[5~\x1b[6~\x1b"), [
		{ key: "ArrowUp" },
		{ key: "ArrowDown" },
		{ key: "Tab", shift: true },
		{ key: "PageUp" },
		{ key: "PageDown" },
		{ key: "Escape" },
	]);
	assert.deepEqual(eventsOf("\x01é"), [{ key: "a", ctrl: true }, { key: "é" }]);
	// A key is what is seen as one character; a control character that is no key is left out.
	assert.deepEqual(eventsOf("👨‍👩‍👧e\u0301"), [{ key: "👨‍👩‍👧" }, { key: "e\u0301" }]);
	assert.deepEqual(eventsOf("\x00a\x1c\x1f"), [{ key: "a" }]);
	// A long paste is a key for each character, each found without going over the rest.
	const pasted = eventsOf("ab".repeat(50_000));
	assert.equal(pasted.length, 100_000);
	assert.deepEqual(pasted.at(-1), { key: "b" });
	// The first button pressed and let go, on cells counted from 0; the others are left out.
	const events = eventsOf("\x1b[<0;5;3M\x1b[<0;5;3m\x1b[<2;1;1M\x1b[99zq");
	assert.equal(events.length, 3);
	assert.ok(events[0] instanceof MouseDown);
	assert.deepEqual({ ...events[0] }, { x: 4, y: 2 });
	assert.ok(events[1] instanceof MouseUp);
	assert.deepEqual(events[2], { key: "q" });
	// Moved with the button held, the wheel down and up; the keys some terminals send otherwise.
	const [moved, down, up] = eventsOf("\x1b[<32;2;2M\x1b[<65;1;1M\x1b[<64;1;1M");
	assert.ok(moved instanceof MouseMove);
	assert.ok(down instanceof Wheel && down.rows === 3);
	assert.equal(up.rows, -3);
	assert.deepEqual(eventsOf("\x1bOA\x1bOH\x1b[4~\x1b[3~"), [
		{ key: "ArrowUp" },
		{ key: "Home" },
		{ key: "End" },
		{ key: "Delete" },
	]);
});

test("attachTerminal joins a target to what is typed and where it is shown", () => {
	const listeners = {};
	const calls = [];
	const input = {
		setRawMode: (on) => calls.push(`raw ${on}`),
		on: (type, listener) => {
			listeners[type] = listener;
		},
		off: (type) => {
			delete listeners[type];
		},
	};
	const written = [];
	const output = { columns: 12, rows: 2, write: (data) => written.push(data) };
	const { target, arrived } = show(button({ on: { click: new Send("go") } }, "Go"));
	let quits = 0;
	const detach = attachTerminal(target, input, output, () => {
		quits += 1;
	});
	assert.equal(target.columns, 12);
	assert.ok(written[0].includes("\x1b[?1049h"));
	assert.match(written.at(-1), /\[Go\]/);
	listeners.data("\r");
	assert.deepEqual(
		arrived.map((message) => message.name),
		["go"],
	);
	listeners.data("\x1b[<0;2;1M\x1b[<0;2;1m");
	assert.equal(arrived.length, 2);
	listeners.data("\x03");
	assert.equal(quits, 1);
	detach();
	assert.deepEqual(calls, ["raw true", "raw false"]);
	assert.equal(listeners.data, undefined);
	assert.equal(target.write, null);
	assert.ok(written.at(-1).includes("\x1b[?1049l"));
});

test("a text that wraps is broken into lines as wide as it is given", () => {
	const { target } = show(
		box(
			{},
			text({ wrap: true }, "the quick brown fox jumps"),
			text({}, "the quick brown fox jumps"),
			box(
				{ direction: "row", gap: 1 },
				text({}, ">"),
				text({ wrap: true, grow: 1 }, "over the lazy dog"),
			),
		),
		{},
		{ columns: 12 },
	);
	assert.equal(
		target.text,
		lines("the quick", "brown fox", "jumps", "the quick br", "> over the", "  lazy dog"),
	);
});

test("wide characters are laid out by the cells they take", () => {
	const { target } = show(
		box(
			{},
			box({ direction: "row" }, text({}, "中文"), text({}, "|")),
			box({ border: true }, "🎉"),
		),
		{},
		{ columns: 6 },
	);
	assert.equal(target.text, lines("中文|", "┌────┐", "│🎉  │", "└────┘"));
});

// An input whose value is the component's, changed by what is typed.
const typing = (value, attrs = {}) =>
	show(
		box(
			{},
			input({
				value: new Field("text"),
				on: { input: new Send("type", { text: new EventArg("value") }) },
				...attrs,
			}),
			button({}, "next"),
		),
		{ text: value },
		{
			fields: { text: new StringType() },
			on: {
				type: (draft, args) => {
					draft.text = args.text;
				},
			},
		},
	);

test("the caret moves in an input, and what is typed goes where it is", () => {
	const { target, root } = typing("ac", { width: 8 });
	const caret = () => target.screen.cells[0].findIndex((cell) => cell.style.inverse);
	assert.equal(caret(), 2);
	target.key({ key: "ArrowLeft" });
	assert.equal(caret(), 1);
	target.key({ key: "b" });
	assert.equal(root().text, "abc");
	assert.equal(caret(), 2);
	target.key({ key: "Home" });
	target.key({ key: "Delete" });
	assert.equal(root().text, "bc");
	target.key({ key: "End" });
	target.key({ key: "Backspace" });
	assert.equal(root().text, "b");
	target.key({ key: "ArrowLeft" });
	target.key({ key: "Backspace" });
	assert.equal(root().text, "b");
	assert.equal(caret(), 0);
	// Somewhere else and back, it is at the end again.
	target.key({ key: "Tab" });
	target.key({ key: "Tab" });
	assert.equal(caret(), 1);
});

test("a click in an input puts the caret where it lands, and a long value shows the caret", () => {
	const { target } = typing("abcdef", { width: 4 });
	// The end, and the caret after it: what fits of the value is its end.
	assert.equal(target.text, lines("def", "[next]"));
	target.key({ key: "Home" });
	assert.equal(target.text, lines("abcd", "[next]"));
	target.click(2, 0);
	target.key({ key: "X" });
	assert.equal(target.text, lines("abXc", "[next]"));
	// Wide characters count as the cells they take.
	const wide = typing("中文字", { width: 5 }).target;
	assert.equal(wide.text, lines("文字", "[next]"));
});

test("a box that scrolls shows what fits, brings the focus into view, and scrolls by the page and the wheel", () => {
	const items = ["a", "b", "c", "d", "e", "f"];
	const { target, arrived } = show(
		box(
			{},
			text({}, "top"),
			box(
				{ overflow: "scroll", height: 4, border: true },
				new Each(
					"items",
					button(
						{ on: { click: new Send("pick", { key: new Local("key") }) } },
						new Local("value"),
					),
				),
			),
			text({}, "bottom"),
		),
		{ items },
		{ fields: { items: new ArrayType(new StringType()) }, columns: 8, rows: 8 },
	);
	assert.equal(target.text, lines("top", "┌──────┐", "│[a]   ┃", "│[b]   │", "└──────┘", "bottom"));
	target.key({ key: "Tab" });
	target.key({ key: "Tab" });
	assert.equal(target.focused.lines[0], "[c]");
	assert.equal(target.text, lines("top", "┌──────┐", "│[b]   ┃", "│[c]   │", "└──────┘", "bottom"));
	target.key({ key: "PageDown" });
	assert.equal(target.text, lines("top", "┌──────┐", "│[c]   │", "│[d]   ┃", "└──────┘", "bottom"));
	target.wheel(1, 2, 3);
	assert.equal(target.text, lines("top", "┌──────┐", "│[e]   │", "│[f]   ┃", "└──────┘", "bottom"));
	// What is clicked is what is shown there; what is scrolled out can't be.
	target.click(1, 3);
	assert.deepEqual(arrived.at(-1), { path: ".items[5]", name: "pick", key: 5 });
	assert.equal(target.nodeAt(1, 5).element.tag, "text");
	// Shown again, it is scrolled where it was.
	target.redraw();
	assert.match(target.text, /\[e\]/);
});

test("a drag: pressed on what can be dragged, moved, and let go where it can be dropped", () => {
	const items = ["a", "b", "c"];
	const { target, arrived } = show(
		box(
			{},
			new Each(
				"items",
				box(
					{
						draggable: true,
						dragtype: "letter",
						height: 3,
						on: {
							dragstart: new Send("started"),
							drop: new Send("dropped", { drag: new EventArg("drag"), half: new DropHalf() }),
							dragend: new Send("ended"),
						},
					},
					new Local("value"),
				),
			),
		),
		{ items },
		{ fields: { items: new ArrayType(new StringType()) }, rows: 10 },
	);
	target.input("\x1b[<0;1;1M");
	target.input("\x1b[<0;1;1m");
	assert.deepEqual(arrived, []);
	target.mouseDown(0, 0);
	target.mouseMove(0, 4);
	assert.equal(target.drag.type, "letter");
	// What is dragged is dim, where it would be dropped underlined.
	assert.equal(target.screen.cells[0][0].style.dim, true);
	assert.equal(target.screen.cells[3][0].style.underline, true);
	target.mouseMove(0, 8);
	target.mouseUp(0, 8);
	const [started, dropped, ended] = arrived;
	assert.equal(started.path, ".items[0]");
	assert.equal(dropped.path, ".items[2]");
	assert.ok(dropped.drag instanceof Drag);
	assert.equal(String(dropped.drag.path), ".items[0]");
	assert.equal(dropped.drag.value, "a");
	assert.equal(dropped.half, "after");
	assert.equal(ended.name, "ended");
	assert.equal(target.drag, null);
	assert.equal(target.screen.cells[0][0].style.dim, false);
});

test("an event's arguments are resolved with the laid node reacting", () => {
	// How many of the reacting node's children are above the pointer: what the data leaves out.
	const above = {
		resolve: ({ event, laid }) =>
			laid.children.filter((child) => child.y + child.height <= event.pointer.y).length,
	};
	const { target, arrived } = show(
		box(
			{ on: { drop: new Send("dropped", { at: above }) } },
			box({ draggable: true, height: 2 }, "a"),
			box({ height: 2 }, "b"),
			box({ height: 2 }, "c"),
		),
		{},
		{ rows: 10 },
	);
	target.mouseDown(0, 0);
	target.mouseMove(0, 5);
	target.mouseUp(0, 5);
	assert.deepEqual(
		arrived.map(({ name, at }) => [name, at]),
		[["dropped", 2]],
	);
});

test("DropAmong: the nodes of a dragtype in the reacting one, where they are on the screen", () => {
	const { target, arrived } = show(
		box(
			{ on: { drop: new Send("dropped", { at: new DropAmong("item") }) } },
			box({ draggable: true, dragtype: "item", height: 2 }, "a"),
			box({ dragtype: "other", height: 2 }, "x"),
			box({ dragtype: "item", height: 2 }, "b"),
			box({ dragtype: "item", height: 2 }, "c"),
		),
		{},
		{ rows: 10 },
	);
	// Let go on the second row of b: past its middle, and before c's.
	target.mouseDown(0, 0);
	target.mouseMove(0, 5);
	target.mouseUp(0, 5);
	assert.deepEqual(
		arrived.map(({ name, at }) => [name, at]),
		[["dropped", 2]],
	);
});

test("a disabled button takes no click; what is around it that reacts to one isn't it", () => {
	const buy = { on: { click: new Send("buy") } };
	const { target, arrived } = show(
		box({}, button({ ...buy, disabled: true }, "Buy"), button(buy, "Buy")),
	);
	target.click(1, 0);
	assert.deepEqual(arrived, []);
	target.click(1, 1);
	assert.equal(arrived.length, 1);
});

test("an input in a screen too narrow for it is not shown, and nothing breaks", () => {
	const { target } = show(box({ border: true, padding: 1 }, input({ value: "abc" })));
	assert.doesNotThrow(() => target.resize(3, 10));
	assert.doesNotThrow(() => target.resize(1, 1));
});

test("Ctrl+C quits with whatever it comes, after what was typed before it", () => {
	const { target, arrived } = show(input({ on: { input: new Send("typed") } }));
	const handlers = {};
	const terminal = { on: (type, handler) => (handlers[type] = handler), off: () => {} };
	let quits = 0;
	attachTerminal(target, terminal, { write: () => {}, columns: 10, rows: 2 }, () => {
		quits += 1;
	});
	handlers.data("a\x03b");
	assert.equal(quits, 1);
	assert.equal(arrived.length, 1);
	handlers.data("\x03");
	assert.equal(quits, 2);
});

test("eventsOf: a wheel that turns sideways and the buttons past the third are nothing", () => {
	assert.deepEqual(eventsOf("\x1b[<66;1;1M\x1b[<67;1;1M\x1b[<128;1;1M\x1b[<128;1;1m"), []);
});

// A list of components, each with a button that takes the focus and can be dragged onto the end.
const itemSpec = component({
	name: "Item",
	model: Schema.Struct({ name: new StringType() }),
}).make();
const queueSpec = component({
	name: "Queue",
	model: Schema.Struct({ items: new ArrayType(new ComponentType(itemSpec)) }),
}).make({
	on: {
		toEnd: (draft) => {
			draft.items.push(draft.items.shift());
		},
	},
});
const showQueue = (names) => {
	const target = new TuiTarget({ columns: 20, rows: 8 });
	target.define(itemSpec, {
		main: box(
			{ draggable: true, on: { dragend: new Send("ended") } },
			button({}, new Field("name")),
		),
	});
	target.define(queueSpec, {
		main: box({}, new RenderEach("items"), text({ on: { drop: new Send("toEnd") } }, "end")),
	});
	const shown = { root: queueSpec.make({ items: names.map((name) => itemSpec.make({ name })) }) };
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push(`${message.name} ${path.getIn(shown.root).name ?? ""}`.trim());
		const handler = queueSpec.handlerFor(message.name);
		if (handler !== null) shown.root = handler.handle(shown.root, path, message.args, null);
		target.render(shown.root);
	};
	target.render(shown.root);
	const change = (edit) => {
		shown.root = update(shown.root, edit);
		target.render(shown.root);
	};
	return { target, arrived, change };
};

test("the focus stays with the component that has it, wherever it is in the list then", () => {
	const { target, change } = showQueue(["a", "b", "c"]);
	target.click(1, 1);
	assert.equal(target.focused.lines[0], "[b]");
	change((draft) => {
		draft.items.shift();
	});
	assert.equal(target.focused.lines[0], "[b]");
	change((draft) => {
		draft.items.reverse();
	});
	assert.equal(target.focused.lines[0], "[b]");
	// Gone, the focus is where it was.
	change((draft) => {
		draft.items.pop();
	});
	assert.equal(target.focused.lines[0], "[c]");
});

test("a dragend is told by what was dragged, wherever the drop put it", () => {
	const { target, arrived } = showQueue(["a", "b", "c"]);
	target.mouseDown(1, 0);
	target.mouseMove(1, 3);
	target.mouseUp(1, 3);
	assert.deepEqual(arrived, ["toEnd", "ended a"]);
});
