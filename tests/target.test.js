import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "../src/component.js";
import { StructType } from "../src/extra/schema.js";
import { TextTarget } from "../src/extra/to-html.js";
import { Loop } from "../src/loop.js";
import { EventContext, Message } from "../src/message.js";
import { Element, messageAt, PathNode, pathAt, Text, textOf } from "../src/node.js";
import { AbstractPath, FieldStep, IndexStep, Path, SelectedItemStep } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html, tui } from "../src/porcelain/tags.js";
import { Provided, ProvidedStep, providedAt } from "../src/provide.js";
import { infoOf } from "../src/record.js";
import { ArrayType, NumberType, RecordType, StringType } from "../src/schema.js";
import {
	Drag,
	focusedIn,
	Inherited,
	itemsOf,
	join,
	PushView,
	Render,
	RenderEach,
	RenderItem,
	TARGET_ATTRS,
	Target,
	TreeCache,
	TreeItem,
} from "../src/target.js";
import {
	Call,
	Each,
	evalView,
	Field,
	Local,
	LoopOf,
	Property,
	Send,
	ViewContext,
	WithLocals,
} from "../src/view.js";

const { div, ul, li, span, button, h1 } = html.tags;

const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: new NumberType() }),
}).make();
const boardSpec = component({
	name: "Board",
	model: Schema.Struct({
		title: new StringType(),
		main: new ComponentType(counterSpec),
		current: new NumberType(),
		counters: new ArrayType(new ComponentType(counterSpec)),
		named: new RecordType(new ComponentType(counterSpec)),
	}),
}).make();
const makeBoard = () =>
	boardSpec.make({
		title: "Board",
		main: counterSpec.make({ count: 1 }),
		current: 1,
		counters: [counterSpec.make({ count: 10 }), counterSpec.make({ count: 20 })],
		named: { a: counterSpec.make({ count: 100 }) },
	});

const makeTarget = () => {
	const target = new TextTarget();
	target.define(counterSpec, {
		main: li({}, span({}, new Field("count")), button({ on: { click: new Send("inc") } }, "+")),
		short: span({}, new Field("count")),
	});
	return target;
};

test("render evaluates the root's main view and displays the tree", () => {
	const target = makeTarget();
	target.render(counterSpec.make({ count: 3 }));
	assert.equal(target.text, "<li><span>3</span><button>+</button></li>");
	assert.equal(target.tree.tag, "li");
});

test("a render that throws is tried again with the same root, and what showed stays", () => {
	const target = makeTarget();
	const shown = counterSpec.make({ count: 3 });
	target.render(shown);
	const tree = target.tree;
	const root = counterSpec.make({ count: 4 });
	const display = target.display;
	target.display = () => {
		throw new Error("display failed");
	};
	assert.throws(() => target.render(root), /display failed/);
	assert.equal(target.renderedRoot, shown);
	assert.equal(target.tree, tree);
	target.display = display;
	target.render(root);
	assert.equal(target.renderedRoot, root);
	assert.equal(target.text, "<li><span>4</span><button>+</button></li>");
});

test("a component with no view for the target is an error", () => {
	const target = makeTarget();
	assert.throws(() => target.render(makeBoard()), /Board has no view named main for text/);
	assert.throws(() => target.treeOf(counterSpec.make(), "nope"), /no view named nope/);
	assert.throws(() => new Target("bare").display(null));
});

test("Render shows a component the root holds, in the path node of its steps", () => {
	const target = makeTarget();
	target.define(boardSpec, {
		main: div(
			{},
			h1({}, new Field("title")),
			new Render(new AbstractPath([new FieldStep("main")])),
		),
	});
	target.render(makeBoard());
	assert.equal(target.text, "<div><h1>Board</h1><li><span>1</span><button>+</button></li></div>");
	// div > PathNode > li > button
	assert.equal(String(pathAt(target.tree, [1, 0, 1])), ".main");
	const message = messageAt(target.tree, [1, 0, 1], "click", new EventContext({}));
	assert.equal(message.name, "inc");
});

test("Render takes a view name, and an abstract path that depends on the root", () => {
	const target = makeTarget();
	const abstractPath = new AbstractPath([new SelectedItemStep("counters", "current")]);
	target.define(boardSpec, { main: div({}, new Render(abstractPath, "short")) });
	target.render(makeBoard());
	assert.equal(target.text, "<div><span>20</span></div>");
	assert.equal(String(pathAt(target.tree, [0, 0])), ".counters[1]");
});

test("RenderEach shows every component of a list or a map, each in the path node of its step", () => {
	const target = makeTarget();
	target.define(boardSpec, {
		main: div({}, ul({}, new RenderEach("counters")), new RenderEach("named", "short")),
	});
	target.render(makeBoard());
	assert.equal(
		target.text,
		"<div><ul><li><span>10</span><button>+</button></li><li><span>20</span><button>+</button></li></ul><span>100</span></div>",
	);
	// div > ul > PathNode > li > button
	assert.equal(String(pathAt(target.tree, [0, 1, 0, 1])), ".counters[1]");
	assert.equal(String(pathAt(target.tree, [1, 0])), '.named{"a"}');
});

test("path nodes nest: a path is rebuilt through several components", () => {
	const groupSpec = component({
		name: "Group",
		model: Schema.Struct({
			boards: new ArrayType(new ComponentType(boardSpec)),
		}),
	}).make();
	const target = makeTarget();
	target.define(boardSpec, { main: ul({}, new RenderEach("counters")) });
	target.define(groupSpec, { main: div({}, new RenderEach("boards")) });
	target.render(groupSpec.make({ boards: [makeBoard(), makeBoard()] }));
	// div > PathNode(boards[1]) > ul > PathNode(counters[0]) > li > button
	assert.equal(String(pathAt(target.tree, [1, 0, 0, 0, 1])), ".boards[1].counters[0]");
});

test("the target reaches expressions inside an Each too", () => {
	const target = makeTarget();
	target.define(boardSpec, {
		main: ul(
			{},
			new Each(
				"counters",
				li({}, new Local("key"), new Render(new AbstractPath([new FieldStep("main")]), "short")),
			),
		),
	});
	target.render(makeBoard());
	assert.equal(target.text, "<ul><li>0<span>1</span></li><li>1<span>1</span></li></ul>");
});

test("the same component has other views on another target", () => {
	const { box, text } = tui.tags;
	const terminal = new TextTarget("tui");
	terminal.define(counterSpec, { main: box({ border: "single" }, text({}, new Field("count"))) });
	const web = makeTarget();
	const counter = counterSpec.make({ count: 7 });
	web.render(counter);
	terminal.render(counter);
	assert.equal(web.text, "<li><span>7</span><button>+</button></li>");
	assert.equal(terminal.text, '<box border="single"><text>7</text></box>');
	assert.equal(terminal.tree.ns, "tui");
});

test("Render and RenderEach give their path nodes the component's id as identity", () => {
	const target = makeTarget();
	target.define(boardSpec, {
		main: div(
			{},
			new Render(new AbstractPath([new FieldStep("main")])),
			new RenderEach("counters"),
		),
	});
	const board = makeBoard();
	target.render(board);
	const [main, first, second] = target.tree.children;
	assert.equal(main.identity, infoOf(board.main).id);
	assert.equal(first.identity, infoOf(board.counters[0]).id);
	assert.notEqual(first.identity, second.identity);
});

test("RenderEach with a loop shows what the loop's filter lets through, at its real step", () => {
	const shelfSpec = component({
		name: "Shelf",
		model: Schema.Struct({
			minimum: new NumberType(),
			counters: new ArrayType(new ComponentType(counterSpec)),
		}),
	}).make({
		loops: {
			big: new Loop({
				of: "counters",
				filter: (shelf, counter) => counter.count >= shelf.minimum,
			}),
		},
	});
	const target = makeTarget();
	target.define(shelfSpec, { main: ul({}, new RenderEach(new LoopOf("big"), "short")) });
	const counters = [1, 20, 3, 40].map((count) => counterSpec.make({ count }));
	target.render(shelfSpec.make({ minimum: 10, counters }));
	assert.equal(target.text, "<ul><span>20</span><span>40</span></ul>");
	// The second one shown is the fourth of the list.
	assert.equal(String(pathAt(target.tree, [1, 0])), ".counters[3]");
	target.render(shelfSpec.make({ minimum: 0, counters }));
	assert.equal(target.tree.children.length, 4);

	target.define(shelfSpec, { main: ul({}, new RenderEach(new LoopOf("nope"), "short")) });
	assert.throws(() => target.render(shelfSpec.make()), /Shelf has no loop named nope/);
});

test("LoopOf: a loop that doesn't say what it is of can't be what a view goes over", () => {
	const shelfSpec = component({
		name: "Shelf",
		model: Schema.Struct({ counters: new ArrayType(new ComponentType(counterSpec)) }),
	}).make({
		loops: { all: new Loop() },
	});
	const target = makeTarget();
	target.define(shelfSpec, { main: ul({}, new RenderEach(new LoopOf("all"), "short")) });
	assert.throws(() => target.render(shelfSpec.make()), /The loop all doesn't say what it is of/);
});

// A list of words, shown a page at a time, in order, with the loop's other hooks.
const wordListSpec = component({
	name: "WordList",
	model: Schema.Struct({
		words: new ArrayType(new StructType({ id: new StringType(), text: new StringType() })),
		page: new NumberType(),
	}),
}).make({
	loops: {
		page: new Loop({
			of: "words",
			// Once per render: the keys in alphabetical order, and where the page is in them.
			prepare: (list, words) => {
				const order = [...words.keys()].sort((a, b) => words[a].text.localeCompare(words[b].text));
				return { order, first: list.page * 2, last: Math.min(order.length, list.page * 2 + 2) };
			},
			iter: (_list, words, { order, first, last }) =>
				order.slice(first, last).map((key) => [key, words[key]]),
			identity: (_list, word) => word.id,
			enrich: (_list, _word, key, { order }) => ({ rank: order.indexOf(key) + 1 }),
		}),
		long: new Loop({
			of: "words",
			prepare: () => ({ minimum: 4 }),
			filter: (_list, word, _key, { minimum }) => word.text.length >= minimum,
		}),
	},
});
const WORDS = [
	{ id: "w1", text: "pear" },
	{ id: "w2", text: "fig" },
	{ id: "w3", text: "apple" },
	{ id: "w4", text: "kiwi" },
	{ id: "w5", text: "date" },
];

test("an Each with a loop: prepare, iter, key and enrich", () => {
	const target = new TextTarget();
	target.define(wordListSpec, {
		main: ul(
			{},
			new Each(
				new LoopOf("page"),
				li({}, new Local("rank"), ". ", new Property(new Local("value"), "text")),
			),
		),
	});
	target.render(wordListSpec.make({ words: WORDS, page: 1 }));
	// apple date fig kiwi pear: the second page is fig, kiwi.
	assert.equal(target.text, "<ul><li>3. fig</li><li>4. kiwi</li></ul>");
	// Each is at its real step, and keyed by what the loop's key says.
	assert.equal(String(pathAt(target.tree, [1, 0])), ".words[3]");
	assert.deepEqual(
		target.tree.children.map((pathNode) => pathNode.identity),
		["w2", "w4"],
	);
});

test("a loop's filter gets what was prepared too; without an iter it walks in order", () => {
	const target = new TextTarget();
	target.define(wordListSpec, {
		main: ul({}, new Each(new LoopOf("long"), li({}, new Property(new Local("value"), "text")))),
	});
	target.render(wordListSpec.make({ words: WORDS }));
	assert.equal(target.text, "<ul><li>pear</li><li>apple</li><li>kiwi</li><li>date</li></ul>");
	// Without an identity hook, a PathNode of plain data has no identity.
	assert.equal(target.tree.children[0].identity, null);
});

test("an Each with a loop name needs a context that knows loops", () => {
	const view = ul({}, new Each(new LoopOf("page"), li({}, "x")));
	assert.throws(() => evalView(view, new ViewContext(wordListSpec.make())), /knows no loops/);
});

// The view stack.
const noteSpec = component({
	name: "Note",
	model: Schema.Struct({ text: new StringType() }),
}).make();
const pairSpec = component({
	name: "Pair",
	model: Schema.Struct({
		left: new ComponentType(noteSpec),
		right: new ComponentType(counterSpec),
	}),
}).make();
const folderSpec = component({
	name: "Folder",
	model: Schema.Struct({
		mode: new StringType(),
		pair: new ComponentType(pairSpec),
		notes: new ArrayType(new ComponentType(noteSpec)),
	}),
}).make();
const makeFolder = (mode) =>
	folderSpec.make({
		mode,
		pair: pairSpec.make({
			left: noteSpec.make({ text: "a" }),
			right: counterSpec.make({ count: 2 }),
		}),
		notes: [noteSpec.make({ text: "b" }), noteSpec.make({ text: "c" })],
	});
const stackTarget = () => {
	const target = makeTarget();
	target.define(noteSpec, {
		main: span({}, new Field("text")),
		edit: span({ class: "edit" }, new Field("text")),
		preview: span({ class: "preview" }, new Field("text")),
	});
	// Pair has no edit view: it keeps main, and what it holds still gets the stack.
	target.define(pairSpec, {
		main: div(
			{},
			new Render(new AbstractPath([new FieldStep("left")])),
			new Render(new AbstractPath([new FieldStep("right")])),
		),
	});
	return target;
};

test("PushView: everything below is shown with the pushed view, where it has one", () => {
	const target = stackTarget();
	target.define(folderSpec, {
		main: div(
			{},
			new PushView(
				new Field("mode"),
				div({}, new Render(new AbstractPath([new FieldStep("pair")])), new RenderEach("notes")),
			),
		),
	});
	target.render(makeFolder("edit"));
	assert.equal(
		target.text,
		'<div><div><div><span class="edit">a</span><li><span>2</span><button>+</button></li></div>' +
			'<span class="edit">b</span><span class="edit">c</span></div></div>',
	);
	// A name nobody has is the same as no push.
	target.render(makeFolder("view"));
	assert.equal(
		target.text,
		"<div><div><div><span>a</span><li><span>2</span><button>+</button></li></div>" +
			"<span>b</span><span>c</span></div></div>",
	);
});

test("PushView: the newest push first, falling back to older ones; a named view is exact", () => {
	const target = stackTarget();
	target.define(folderSpec, {
		main: div(
			{},
			new PushView(
				"edit",
				div(
					{},
					// Counter has no preview and no edit: main. Notes have preview.
					new PushView("preview", new Render(new AbstractPath([new FieldStep("pair")]))),
					// The stack is ["edit"] again here.
					new RenderEach("notes"),
					// A view by name is that view, whatever the stack.
					new Render(new AbstractPath([new FieldStep("pair"), new FieldStep("right")]), "short"),
				),
			),
		),
	});
	target.render(makeFolder(""));
	assert.equal(
		target.text,
		'<div><div><div><span class="preview">a</span><li><span>2</span><button>+</button></li>' +
			'</div><span class="edit">b</span><span class="edit">c</span><span>2</span></div></div>',
	);
	assert.throws(
		() => target.treeOf(noteSpec.make(), "nope", new Inherited(["edit"])),
		/Note has no view named nope/,
	);
});

test("RenderItem: the item of an Each over components, with what the body puts around it", () => {
	const target = stackTarget();
	target.define(folderSpec, {
		main: ul({}, new Each("notes", li({}, new RenderItem(), new Local("key")))),
	});
	const folder = makeFolder("");
	target.render(folder);
	assert.equal(target.text, "<ul><li><span>b</span>0</li><li><span>c</span>1</li></ul>");
	// The Each's PathNode has the step; the local's has none, and the component's id.
	assert.equal(String(pathAt(target.tree, [1, 0, 0, 0])), ".notes[1]");
	assert.equal(
		target.tree.children[1].children[0].children[0].identity,
		infoOf(folder.notes[1]).id,
	);
});

test("RenderItem is for an Each: elsewhere there is no item", () => {
	const target = stackTarget();
	target.define(folderSpec, { main: ul({}, new RenderItem()) });
	assert.throws(() => target.render(makeFolder("")), /No loop item here/);
	assert.deepEqual(new RenderItem().parts(), []);
});

test("WithLocals reads the locals of the component's spec", () => {
	const spec = component({
		name: "Basket",
		model: Schema.Struct({ prices: new ArrayType(new NumberType()) }),
	}).make({
		locals: {
			totals: (basket) => ({ sum: basket.prices.reduce((a, b) => a + b, 0), value: "hidden" }),
		},
	});
	const target = new TextTarget();
	target.define(spec, {
		main: div(
			{},
			new WithLocals(
				"totals",
				ul({}, new Each("prices", li({}, new Local("value"), " of ", new Local("sum")))),
			),
		),
	});
	target.render(spec.make({ prices: [1, 2] }));
	assert.equal(target.text, "<div><ul><li>1 of 3</li><li>2 of 3</li></ul></div>");
});

test("parts of the expressions that render components", () => {
	const provided = new Provided("things");
	assert.deepEqual(new Render(new AbstractPath([new FieldStep("main")])).parts(), []);
	assert.deepEqual(new Render(provided).parts(), [provided]);
	assert.deepEqual(new RenderEach("notes").parts(), []);
	assert.deepEqual(new RenderEach(provided).parts(), [provided]);
	assert.deepEqual(new RenderEach(new LoopOf("all")).parts(), []);
	// As an Each's is: what is gone over is a part when it is an expression.
	const item = li({}, "x");
	assert.deepEqual(new Each(provided, item).parts(), [provided, item]);
	const mode = new Field("mode");
	const child = div({});
	assert.deepEqual(new PushView(mode, child).parts(), [mode, child]);
});

// Provided values: a tracker holds the things, its sections show some of them. A section
// provides a goal of its own, which hides the tracker's for what is below it.
const thingSpec = component({
	name: "Thing",
	model: Schema.Struct({ id: new StringType(), count: new NumberType() }),
}).make();
const sectionSpec = component({
	name: "Section",
	model: Schema.Struct({ ids: new ArrayType(new StringType()), goal: new NumberType() }),
	provides: { goal: new AbstractPath([new FieldStep("goal")]) },
}).make({
	loops: {
		mine: new Loop({
			of: new Provided("things"),
			filter: (section, thing) => section.ids.includes(thing.id),
		}),
	},
});
const trackerSpec = component({
	name: "Tracker",
	model: Schema.Struct({
		things: new ArrayType(new ComponentType(thingSpec)),
		sections: new ArrayType(new ComponentType(sectionSpec)),
		goal: new NumberType(),
		featured: new NumberType(),
	}),
	provides: {
		things: new AbstractPath([new FieldStep("things")]),
		goal: new AbstractPath([new FieldStep("goal")]),
		// One of them, found: the thing that `featured` names now.
		featured: new AbstractPath([new SelectedItemStep("things", "featured")]),
	},
}).make();
const makeTracker = () =>
	trackerSpec.make({
		goal: 3,
		featured: 1,
		things: ["water", "walk", "stretch"].map((id, count) => thingSpec.make({ id, count })),
		sections: [
			sectionSpec.make({ ids: ["water", "stretch"], goal: 8 }),
			sectionSpec.make({ ids: ["walk"], goal: 5 }),
		],
	});
// Every component's PathNode in a tree, with where it is: its location and the component's id.
const componentPathNodes = (node, location = [], found = []) => {
	if (typeof node.identity === "number") found.push({ location, id: node.identity });
	(node.children ?? []).forEach((child, index) => {
		componentPathNodes(child, [...location, index], found);
	});
	return found;
};

const trackerTarget = () => {
	const target = new TextTarget();
	target.define(trackerSpec, { main: div({}, new RenderEach("sections")) });
	target.define(sectionSpec, {
		main: ul({}, new RenderEach(new LoopOf("mine"))),
		// A value read from above, and a provided component, rendered.
		featured: div({}, new Provided("goal"), new Render(new Provided("featured"))),
	});
	target.define(thingSpec, {
		main: li({}, new Field("id"), " ", new Field("count"), "/", new Provided("goal")),
	});
	return target;
};

test("a view renders from what a component above provides, and reads its values", () => {
	const target = trackerTarget();
	const tracker = makeTracker();
	target.render(tracker);
	// Each section shows its own things, against its own goal.
	assert.equal(
		target.text,
		"<div><ul><li>water 0/8</li><li>stretch 2/8</li></ul><ul><li>walk 1/5</li></ul></div>",
	);
	// The path read back says how it was reached, and leads to where the thing really is.
	const stretch = pathAt(target.tree, [0, 0, 1, 0]);
	assert.equal(String(stretch), ".sections[0]⟨things⟩[2]");
	assert.equal(stretch.getIn(tracker), tracker.things[2]);
	assert.equal(String(stretch.locate(tracker)), ".things[2]");
});

test("what a view gets from above is one Inherited; nothing provided is an error to read", () => {
	const target = trackerTarget();
	const tracker = makeTracker();
	const inherited = new Inherited([], {
		things: tracker.things,
		goal: 3,
		featured: tracker.things[1],
	});
	assert.equal(inherited.lookupProvided("goal").value, 3);
	assert.equal(inherited.lookupProvided("unit"), null);
	// What a section renders inherits what the section provides besides.
	assert.equal(inherited.below(tracker.sections[0], []).lookupProvided("goal").value, 8);
	assert.equal(inherited.below(tracker.things[0], []), inherited);
	target.define(thingSpec, { main: li({}, new Field("id")) });
	const tree = target.treeOf(tracker.sections[0], "featured", inherited);
	// The section's own view reads what is provided to it: the tracker's goal, not its own.
	assert.equal(tree.children[0].value, "3");
	assert.equal(String(new Path(tree.children[1].steps)), "⟨featured⟩");
	assert.equal(textOf(tree.children[1]), "walk");
	// Followed, the step finds the thing featured is now, where it really is.
	const featured = new Path([new IndexStep("sections", 0), new ProvidedStep("featured")]);
	assert.equal(String(featured.locate(tracker)), ".things[1]");
	target.define(thingSpec, {
		main: li({}, new Field("id"), "/", new Provided("goal")),
	});
	assert.throws(() => target.render(thingSpec.make()), /No component above provides goal/);
});

test("what a view read and what its path resolves agree, for every component rendered", () => {
	const target = trackerTarget();
	const tracker = makeTracker();
	target.render(tracker);
	const pathNodes = componentPathNodes(target.tree);
	assert.equal(pathNodes.length, 5);
	for (const { location, id } of pathNodes) {
		// The path of what is inside the PathNode: its own steps count.
		const path = pathAt(target.tree, [...location, 0]);
		const instance = path.getIn(tracker);
		// The path read back leads to the component rendered there.
		assert.equal(infoOf(instance).id, id, String(path));
		if (!infoOf(instance).isOf(thingSpec)) continue;
		// What a handler at that path reads as goal is what the view showed.
		const goal = providedAt(tracker, path, "goal");
		const pathNode = location.reduce((node, index) => node.children[index], target.tree);
		assert.equal(textOf(pathNode), `${instance.id} ${instance.count}/${goal}`);
	}
});

test("a provided step names what it reads; its String says so", () => {
	assert.equal(
		String(new Path([new IndexStep("sections", 0), new ProvidedStep("things", 1)])),
		".sections[0]⟨things⟩[1]",
	);
});

test("rendering the root that is showing does nothing", () => {
	const target = makeTarget();
	let displays = 0;
	const display = target.display.bind(target);
	target.display = (tree) => {
		displays += 1;
		display(tree);
	};
	const counter = counterSpec.make({ count: 1 });
	target.render(counter);
	target.render(counter);
	assert.equal(displays, 1);
	target.render(counterSpec.make({ count: 1 }));
	assert.equal(displays, 2);
});

test("a component's queries in a view: read as a field, or called with what the view gives", () => {
	const priceSpec = component({
		name: "Price",
		model: Schema.Struct({ amount: new NumberType(), rate: new NumberType() }),
	}).make({
		queries: {
			withTax() {
				return this.amount * (1 + this.rate);
			},
			times(quantity) {
				return this.amount * quantity;
			},
		},
	});
	const target = new TextTarget();
	target.define(priceSpec, {
		main: div({}, span({}, new Field("withTax")), span({}, new Call("times", new Field("rate")))),
	});
	target.render(priceSpec.make({ amount: 10, rate: 0.5 }));
	assert.equal(target.text, "<div><span>15</span><span>5</span></div>");
});

test("a target asks its cache for every component's tree; its own keeps nothing", () => {
	const target = makeTarget();
	target.define(boardSpec, { main: ul({}, new RenderEach("counters")) });
	assert.ok(target.cache instanceof TreeCache);
	const board = makeBoard();
	assert.notEqual(target.treeOf(board), target.treeOf(board));
	// A cache is given the instance, the view found for it and what it inherits, and makes the
	// tree, or not, with what it is handed.
	const asked = [];
	class Noting extends TreeCache {
		treeOf(instance, view, inherited, evaluate) {
			asked.push([infoOf(instance).specName, view === target.viewOf(instance), inherited]);
			return evaluate(inherited);
		}
	}
	target.cache = new Noting();
	const inherited = new Inherited(["short"]);
	target.treeOf(board, null, inherited);
	assert.deepEqual(
		asked.map(([name, isItsView]) => [name, isItsView]),
		[
			["Board", true],
			["Counter", false],
			["Counter", false],
		],
	);
	assert.equal(asked[0][2], inherited);
	assert.deepEqual(asked[1][2].viewStack, ["short"]);
});

// A host as join sees one: what it shows, what arrives at it, and its turns, run by hand.
class FakeHost {
	constructor(root) {
		this.root = root;
		this.arrived = [];
		this.callbacks = new Set();
		this.isStopped = false;
	}
	arrive(path, message) {
		this.arrived.push([String(path), message.name]);
	}
	afterTurn(callback) {
		this.callbacks.add(callback);
		return () => this.callbacks.delete(callback);
	}
	turn(root) {
		this.root = root;
		for (const callback of this.callbacks) callback(root);
	}
	stop() {
		this.isStopped = true;
	}
}

test("join: the root is shown now and after each turn, and messages arrive, until stop", () => {
	const target = new TextTarget();
	const detached = [];
	target.detach = () => detached.push(true);
	const shown = [];
	target.display = (tree) => shown.push(textOf(tree));
	target.define(counterSpec, { main: div(new Field("count")) });
	const host = new FakeHost(counterSpec.make({ count: 1 }));
	const stop = join(host, target);
	target.emit(new Path([new FieldStep("count")]), new Message("inc"));
	host.turn(counterSpec.make({ count: 2 }));
	assert.deepEqual(shown, ["1", "2"]);
	assert.deepEqual(host.arrived, [[".count", "inc"]]);
	stop();
	assert.equal(host.isStopped, true);
	assert.deepEqual(detached, [true]);
	// Parted: a turn shows nothing, and what happens on the target says nothing.
	host.turn(counterSpec.make({ count: 3 }));
	target.emit(new Path(), new Message("inc"));
	assert.deepEqual(shown, ["1", "2"]);
	assert.equal(host.arrived.length, 1);
});

test("itemsOf: elements and texts with their component's path, identity and a stable id", () => {
	const a = new Element("p", { key: "a" }, {}, [new Text("A")]);
	const b = new Element("p", {}, {}, []);
	const inner = new PathNode([new FieldStep("items")], [b], "c2");
	const tree = [new PathNode([new FieldStep("list")], [a, new Text("between"), inner], "c1")];
	const items = itemsOf(tree);
	assert.ok(items.every((item) => item instanceof TreeItem));
	assert.deepEqual(
		items.map(({ node, path, identity, id }) => [
			node.tag ?? node.value,
			String(path),
			identity,
			id,
		]),
		[
			["p", ".list", "c1", "t/c1.ka"],
			["between", ".list", "c1", "t/c1.1"],
			["p", ".list.items", "c2", "t/c1/c2.0"],
		],
	);
	// What is in an element is walked from its item: inside an element, no component's top.
	const [first] = items;
	assert.deepEqual(
		itemsOf(first.node.children, first.path, first.id).map(({ identity, id }) => [identity, id]),
		[[null, "t/c1.ka.0"]],
	);
	assert.throws(() => itemsOf([{}]), TypeError);
});

test("focusedIn: the first element whose focused attr is true, at any depth", () => {
	const wanted = new Element("input", { focused: true }, {}, []);
	const later = new Element("input", { focused: true }, {}, []);
	const tree = new Element("div", {}, {}, [
		new Element("p", { focused: false }, {}, [new Text("x")]),
		new PathNode([new FieldStep("a")], [new Element("div", {}, {}, [wanted])], "c"),
		later,
	]);
	assert.equal(focusedIn([tree]), wanted);
	assert.equal(focusedIn([new Element("div", {}, {}, [])]), null);
});

test("dragOf: the component at a path as it is shown, and as what", () => {
	const target = new TextTarget();
	target.define(counterSpec, { main: div(new Field("count")) });
	const root = counterSpec.make({ count: 4 });
	target.render(root);
	const drag = target.dragOf(new Path([new FieldStep("count")]), "card");
	assert.ok(drag instanceof Drag);
	assert.equal(drag.value, 4);
	assert.equal(drag.type, "card");
	assert.equal(target.dragOf(new Path()).type, null);
	assert.ok(Object.isFrozen(drag));
	assert.deepEqual([...TARGET_ATTRS], ["key", "focused", "draggable", "dragtype"]);
});

test("itemsOf: a component shown twice side by side, and items that are none, have an id each", () => {
	const shown = (step, identity) => new PathNode([step], [new Element("p", {}, {}, [])], identity);
	const list = new FieldStep("list");
	const ids = (nodes) => itemsOf(nodes).map(({ id, within }) => [id, within]);
	assert.deepEqual(ids([shown(list, "c1"), shown(list, "c2"), shown(list, "c1")]), [
		["t/c1.0", "t/c1"],
		["t/c2.0", "t/c2"],
		["t/c1~2.0", "t/c1~2"],
	]);
	const items = [0, 1].map((index) => shown(new IndexStep("words", index), null));
	assert.deepEqual(
		ids(items).map(([id]) => id),
		["t/.words[0].0", "t/.words[1].0"],
	);
	// Inside an element, `within` is still that of the components.
	const holder = new Element("div", {}, {}, [new Element("p", {}, {}, [])]);
	const [item] = itemsOf([new PathNode([list], [holder], "c1")]);
	assert.equal(itemsOf(item.node.children, item.path, item.id)[0].id, "t/c1.0.0");
});
