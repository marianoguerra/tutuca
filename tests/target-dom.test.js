import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { ComponentType } from "../src/component.js";
import { Host } from "../src/host.js";
import { AbstractMessage, EventArg, Message } from "../src/message.js";
import { Element, PathNode, pathAt, Text } from "../src/node.js";
import { AbstractPath, FieldStep, IndexStep, KeyStep } from "../src/path.js";
import { component } from "../src/porcelain/component.js";
import { message } from "../src/porcelain/message.js";
import { Schema } from "../src/porcelain/schema.js";
import { html, svg } from "../src/porcelain/tags.js";
import { $if, field, renderEach, send } from "../src/porcelain/view.js";
import { Provided } from "../src/provide.js";
import { ArrayType, NumberType, StringType } from "../src/schema.js";
import { DomTarget, Lowering, pathOfDomNode } from "../src/target/dom.js";
import { VComment, VElement, VFragment, VText } from "../src/target/vdom.js";
import { RenderEach } from "../src/target.js";
import { Each, Field, Local, On, Send } from "../src/view.js";

// The list of counters of examples/counters, written here against src/.
const counterSpec = component({
	name: "Counter",
	model: Schema.Struct({ count: Schema.Number }),
}).make({
	methods: {
		get isNegative() {
			return this.count < 0;
		},
	},
	on: {
		inc: (draft) => {
			draft.count += 1;
		},
		dec: (draft) => {
			draft.count -= 1;
		},
		// A counter can't remove itself: it isn't in itself. It says so upwards.
		remove: (_draft, _args, context) => {
			context.notify(message("removeCounter"));
		},
	},
});

const counterListSpec = component({
	name: "CounterList",
	model: Schema.Struct({ counters: Schema.Array(Schema.Component(counterSpec)) }),
}).make({
	methods: {
		get total() {
			return this.counters.reduce((sum, counter) => sum + counter.count, 0);
		},
	},
	on: {
		add: (draft) => {
			draft.counters.push(counterSpec.make());
		},
		// context.sourceStep is the step to the child the notification came from.
		removeCounter: (draft, _args, context) => {
			draft.counters.splice(context.sourceStep.index, 1);
			context.stopNotification();
		},
	},
});

const { section, h1, p, ul, li, span, button } = html.tags;

const defineViews = (target) => {
	target.define(counterSpec, {
		main: li(
			{ class: $if(field("isNegative"), "counter negative", "counter") },
			button({ on: { click: send("dec") } }, "-"),
			span({ class: "count" }, field("count")),
			button({ on: { click: send("inc") } }, "+"),
			button({ class: "remove", on: { click: send("remove") } }, "remove"),
		),
	});
	target.define(counterListSpec, {
		main: section(
			{},
			h1({}, "Counters"),
			p({ class: "total" }, "Total: ", field("total")),
			button({ class: "add", on: { click: send("add") } }, "Add a counter"),
			ul({}, renderEach("counters")),
		),
	});
};

const makeRoot = () =>
	counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make({ count: 5 })] });

const makeContainer = () => {
	const { document } = new JSDOM('<div id="app"></div>').window;
	return document.getElementById("app");
};
const click = (domElement) => {
	const { MouseEvent } = domElement.ownerDocument.defaultView;
	domElement.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};

// The counters example, joined as its main.js joins it.
const startCounters = () => {
	const container = makeContainer();
	const host = new Host(makeRoot());
	const target = new DomTarget(container);
	defineViews(target);
	target.render(host.root);
	host.afterTurn((root) => target.render(root));
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push(`${path} ${message.name}`);
		host.arrive(path, message);
		host.turn();
	};
	const counts = () => [...container.querySelectorAll(".count")].map((span) => span.textContent);
	const buttons = (index) =>
		container.querySelectorAll(".counter")[index].querySelectorAll("button");
	return { container, host, target, arrived, counts, buttons };
};

test("display builds the DOM of the tree, path nodes as comments", () => {
	const { container } = startCounters();
	assert.equal(container.querySelector("h1").textContent, "Counters");
	assert.equal(container.querySelector(".total").textContent, "Total: 5");
	assert.equal(
		container.querySelector("ul").innerHTML,
		'<!--§[{"index":["counters",0]}]§-->' +
			'<li class="counter"><button>-</button><span class="count">0</span><button>+</button><button class="remove">remove</button></li>' +
			"<!--§/§-->" +
			'<!--§[{"index":["counters",1]}]§-->' +
			'<li class="counter"><button>-</button><span class="count">5</span><button>+</button><button class="remove">remove</button></li>' +
			"<!--§/§-->",
	);
});

test("a click becomes a message at the path read from the comments", () => {
	const { arrived, counts, buttons, container } = startCounters();
	click(buttons(1)[1]);
	assert.deepEqual(arrived, [".counters[1] inc"]);
	assert.deepEqual(counts(), ["0", "6"]);
	click(buttons(0)[0]);
	assert.deepEqual(counts(), ["-1", "6"]);
	assert.equal(container.querySelector(".counter").className, "counter negative");
	assert.equal(container.querySelector(".total").textContent, "Total: 5");
});

test("a click at the root's own element has the root's path", () => {
	const { arrived, counts, container } = startCounters();
	click(container.querySelector(".add"));
	assert.deepEqual(arrived, ["· add"]);
	assert.deepEqual(counts(), ["0", "5", "0"]);
});

test("remove: the counter notifies, the list removes it", () => {
	const { counts, buttons, host } = startCounters();
	click(buttons(0)[2]);
	assert.deepEqual(counts(), ["5"]);
	assert.equal(host.root.counters.length, 1);
	click(buttons(0)[1]);
	assert.deepEqual(counts(), ["6"]);
});

test("the element that reacts is the nearest one up from where the event happened", () => {
	const container = makeContainer();
	const { button, b, p } = html.tags;
	const spec = component({ name: "Thing" }).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: p({}, button({ on: { click: new Send("go") } }, b({}, "Go")), "text"),
	});
	const arrived = [];
	target.onMessage = (path, message) => arrived.push(`${path} ${message.name}`);
	target.render(spec.make());
	click(container.querySelector("b"));
	click(container.querySelector("p"));
	assert.deepEqual(arrived, ["· go"]);
});

test("event args read the reacting element and the event", () => {
	const container = makeContainer();
	const { input } = html.tags;
	const spec = component({
		name: "Field",
		model: Schema.Struct({ text: new StringType() }),
	}).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: input({
			value: new Field("text"),
			on: { keydown: new Send("typed", { text: new EventArg("value"), key: new EventArg("key") }) },
		}),
	});
	const arrived = [];
	target.onMessage = (_path, message) => arrived.push(message.args);
	target.render(spec.make({ text: "abc" }));
	const domInput = container.querySelector("input");
	domInput.value = "abcd";
	const { KeyboardEvent } = container.ownerDocument.defaultView;
	domInput.dispatchEvent(new KeyboardEvent("keydown", { key: "d", bubbles: true }));
	assert.deepEqual(arrived, [{ text: "abcd", key: "d" }]);
});

test("attrs that are off are left out, and elements are made in their namespace", () => {
	const container = makeContainer();
	const { div } = html.tags;
	const { svg: icon, circle } = svg.tags;
	const target = new DomTarget(container);
	target.display(div({ hidden: true, title: null, open: false }, icon({}, circle({ r: 2 }))));
	const domDiv = container.firstChild;
	assert.equal(domDiv.outerHTML, '<div hidden=""><svg><circle r="2"></circle></svg></div>');
	assert.equal(domDiv.namespaceURI, "http://www.w3.org/1999/xhtml");
	assert.equal(domDiv.querySelector("circle").namespaceURI, "http://www.w3.org/2000/svg");
});

test("the path read back from the DOM is pathAt, for every element of a tree", () => {
	const leafSpec = component({ name: "Leaf" }).make();
	const branchSpec = component({
		name: "Branch",
		model: Schema.Struct({
			leaves: new ArrayType(new ComponentType(leafSpec)),
		}),
	}).make();
	const { div, span, i } = html.tags;
	// Hand-written, to nest path nodes in every way: siblings, one inside another, several steps in
	// one, an empty one, text between.
	const tree = div(
		{},
		new PathNode([new IndexStep("a", 0)], [span({}, i({})), span({})]),
		"between",
		new PathNode([], []),
		new PathNode(
			[new FieldStep("b"), new KeyStep("c", "k")],
			[div({}, new PathNode([new IndexStep("d", 2)], [span({}, i({}))]), span({}))],
		),
		span({}),
	);
	const container = makeContainer();
	const target = new DomTarget(container);
	target.display(tree);
	const domOf = new Map(
		[...container.querySelectorAll("*")].map((dom) => [target.elementOf.get(dom), dom]),
	);

	let checked = 0;
	const check = (node, location) => {
		if (node instanceof Element) {
			assert.equal(
				String(pathOfDomNode(domOf.get(node), container)),
				String(pathAt(tree, location)),
				`at ${JSON.stringify(location)}`,
			);
			checked += 1;
		}
		(node.children ?? []).forEach((child, index) => {
			check(child, [...location, index]);
		});
	};
	check(tree, []);
	assert.equal(checked, 9);
	assert.equal(
		String(pathOfDomNode(container.querySelectorAll("i")[1], container)),
		'.b.c{"k"}.d[2]',
	);

	// And through real views.
	const viewTarget = new DomTarget(makeContainer());
	viewTarget.define(leafSpec, { main: span({ class: "leaf" }) });
	viewTarget.define(branchSpec, { main: div({}, new RenderEach("leaves")) });
	viewTarget.render(branchSpec.make({ leaves: [leafSpec.make(), leafSpec.make()] }));
	const leaves = viewTarget.container.querySelectorAll(".leaf");
	assert.equal(String(pathOfDomNode(leaves[1], viewTarget.container)), ".leaves[1]");
});

test("events that don't bubble are heard too", () => {
	const container = makeContainer();
	const { input } = html.tags;
	const spec = component({ name: "Field" }).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: input({ on: { blur: new Send("left"), focus: new Send("entered") } }),
	});
	const arrived = [];
	target.onMessage = (_path, message) => arrived.push(message.name);
	target.render(spec.make());
	container.querySelector("input").focus();
	container.querySelector("input").blur();
	assert.deepEqual(arrived, ["entered", "left"]);
});

test("the focused attr gives the focus, and is not written to the DOM", () => {
	const container = makeContainer();
	const { div, input } = html.tags;
	const spec = component({ name: "Form" }).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: div({}, input({ class: "a" }), div({}, input({ class: "b", focused: true }))),
	});
	target.render(spec.make());
	const focused = container.querySelector(".b");
	assert.equal(container.ownerDocument.activeElement, focused);
	assert.equal(focused.hasAttribute("focused"), false);
});

test("what the DOM does while it is being changed doesn't become a message", () => {
	const container = makeContainer();
	const { div, input } = html.tags;
	const spec = component({
		name: "Form",
		model: Schema.Struct({ editing: new StringType() }),
	}).make();
	const target = new DomTarget(container);
	target.define(spec, { main: div({}, input({ on: { blur: new Send("left") } })) });
	const arrived = [];
	target.onMessage = (_path, message) => arrived.push(message.name);
	const form = spec.make();
	target.render(form);
	container.querySelector("input").focus();
	// Showing again removes the input that has the focus.
	target.render(form);
	assert.deepEqual(arrived, []);
});

const startMorphing = () => {
	const container = makeContainer();
	const host = new Host(makeRoot());
	const target = new DomTarget(container);
	defineViews(target);
	target.render(host.root);
	host.afterTurn((root) => target.render(root));
	target.onMessage = (path, message) => {
		host.arrive(path, message);
		host.turn();
	};
	return { container, host, target };
};
const clickAll = (container, selectorsAndIndexes) => {
	for (const [selector, index] of selectorsAndIndexes)
		container.querySelectorAll(selector)[index].click();
};

test("lower: a text, an element and a path node become their vnodes", () => {
	const { li } = html.tags;
	const { circle } = svg.tags;
	const tree = li(
		{ class: "a", focused: true },
		"hi",
		new PathNode([new IndexStep("xs", 1)], [circle({ r: 1 })], 7),
	);
	const vnode = new Lowering().lower(tree);
	assert.ok(vnode instanceof VElement);
	assert.equal(vnode.tag, "li");
	assert.equal(vnode.ns, null);
	// focused is the target's business, not the DOM's.
	assert.deepEqual(vnode.attrs, { class: "a" });
	const [text, fragment] = vnode.children;
	assert.ok(text instanceof VText);
	assert.ok(fragment instanceof VFragment);
	assert.equal(fragment.key, 7);
	const [open, circleVnode, close] = fragment.children;
	assert.ok(open instanceof VComment);
	assert.equal(open.text, '§[{"index":["xs",1]}]§');
	assert.equal(circleVnode.ns, "http://www.w3.org/2000/svg");
	assert.equal(close.text, "§/§");
	assert.throws(() => new Lowering().lower({}), TypeError);
});

test("what didn't change is the same node after a change", () => {
	const { container } = startMorphing();
	const h1 = container.querySelector("h1");
	const [first, second] = container.querySelectorAll(".counter");
	clickAll(container, [[".counter button", 1]]);
	assert.equal(container.querySelector("h1"), h1);
	assert.deepEqual([...container.querySelectorAll(".counter")], [first, second]);
	assert.equal(first.querySelector(".count").textContent, "1");
});

test("removing an item keeps the others' nodes, by their keys", () => {
	const { container } = startMorphing();
	clickAll(container, [[".add", 0]]);
	const [, second, third] = container.querySelectorAll(".counter");
	clickAll(container, [[".remove", 0]]);
	assert.deepEqual([...container.querySelectorAll(".counter")], [second, third]);
	assert.equal(second.querySelector(".count").textContent, "5");
});

test("paths read back from the DOM are pathAt, before and after a morph", () => {
	const { container, target } = startMorphing();
	const check = () => {
		const domOf = new Map(
			[...container.querySelectorAll("*")].map((dom) => [target.elementOf.get(dom), dom]),
		);
		let checked = 0;
		const walk = (node, location) => {
			if (node instanceof Element) {
				assert.equal(
					String(pathOfDomNode(domOf.get(node), container)),
					String(pathAt(target.tree, location)),
				);
				checked += 1;
			}
			if (!(node instanceof Text))
				node.children.forEach((child, index) => {
					walk(child, [...location, index]);
				});
		};
		walk(target.tree, []);
		return checked;
	};
	assert.equal(check(), 15);
	clickAll(container, [
		[".add", 0],
		[".remove", 0],
		[".counter button", 1],
	]);
	assert.equal(check(), 15);
});

test("a focused input in an item stays focused, with its text, as items before it go", () => {
	const noteSpec = component({
		name: "Note",
		model: Schema.Struct({ text: new StringType() }),
	}).make({
		on: {
			type: (draft, args) => {
				draft.text = args.text;
			},
		},
	});
	const notesSpec = component({
		name: "Notes",
		model: Schema.Struct({ notes: new ArrayType(new ComponentType(noteSpec)) }),
	}).make({
		on: {
			dropFirst: (draft) => {
				draft.notes.shift();
			},
		},
	});
	const { div, input, button } = html.tags;
	const container = makeContainer();
	const { document } = container.ownerDocument.defaultView;
	const host = new Host(
		notesSpec.make({ notes: [noteSpec.make(), noteSpec.make(), noteSpec.make()] }),
	);
	const target = new DomTarget(container);
	target.define(noteSpec, {
		main: input({
			value: new Field("text"),
			on: { input: new Send("type", { text: new EventArg("value") }) },
		}),
	});
	target.define(notesSpec, {
		main: div(
			{},
			button({ on: { click: new Send("dropFirst") } }, "drop"),
			new RenderEach("notes"),
		),
	});
	target.render(host.root);
	host.afterTurn((root) => target.render(root));
	target.onMessage = (path, message) => host.arrive(path, message);

	const last = container.querySelectorAll("input")[2];
	last.focus();
	last.value = "kept";
	last.dispatchEvent(new document.defaultView.Event("input", { bubbles: true }));
	assert.equal(host.root.notes[2].text, "kept");
	container.querySelector("button").click();
	assert.equal(container.querySelectorAll("input").length, 2);
	assert.equal(container.querySelectorAll("input")[1], last);
	assert.equal(document.activeElement, last);
	assert.equal(last.value, "kept");
});

test("a path through a provided value is kept in the comments and read back on an event", () => {
	const thingSpec = component({
		name: "DomThing",
		model: Schema.Struct({ id: new StringType(), count: new NumberType() }),
	}).make({
		on: {
			log: (draft, _args, context) => {
				draft.count += 1;
				context.notify(new Message("logged"));
			},
		},
	});
	const sectionSpec = component({
		name: "DomSection",
		model: Schema.Struct({ taps: new NumberType() }),
	}).make({
		on: {
			logged: (draft) => {
				draft.taps += 1;
			},
		},
	});
	const trackerSpec = component({
		name: "DomTracker",
		model: Schema.Struct({
			things: new ArrayType(new ComponentType(thingSpec)),
			sections: new ArrayType(new ComponentType(sectionSpec)),
		}),
		provides: { things: new AbstractPath([new FieldStep("things")]) },
	}).make();
	const container = makeContainer();
	const host = new Host(
		trackerSpec.make({
			things: ["water", "walk"].map((id) => thingSpec.make({ id })),
			sections: [sectionSpec.make(), sectionSpec.make()],
		}),
	);
	const target = new DomTarget(container);
	const { div, button, span } = html.tags;
	target.define(trackerSpec, { main: div({}, new RenderEach("sections")) });
	target.define(sectionSpec, {
		main: div(
			{ class: "section" },
			span({ class: "taps" }, new Field("taps")),
			new RenderEach(new Provided("things")),
		),
	});
	target.define(thingSpec, {
		main: button({ on: { click: new Send("log") } }, new Field("id"), " ", new Field("count")),
	});
	target.render(host.root);
	host.afterTurn((root) => target.render(root));
	const arrived = [];
	target.onMessage = (path, message) => {
		arrived.push(`${path} ${message.name}`);
		host.arrive(path, message);
		host.turn();
	};
	const sections = () => [...container.querySelectorAll(".section")];
	// Walk, in the second section.
	click(sections()[1].querySelectorAll("button")[1]);
	assert.deepEqual(arrived, [".sections[1]⟨things⟩[1] log"]);
	assert.equal(host.root.things[1].count, 1);
	// Both sections show it changed; only the one it was clicked in heard of it.
	assert.deepEqual(
		sections().map((section) => section.querySelectorAll("button")[1].textContent),
		["walk 1", "walk 1"],
	);
	assert.deepEqual(
		sections().map((section) => section.querySelector(".taps").textContent),
		["0", "1"],
	);
});

test("of an element's reactions the one that takes the event reacts, and does what it says", () => {
	const container = makeContainer();
	const { form, input } = html.tags;
	const spec = component({ name: "Adder" }).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: form(
			{ on: { keydown: new Send("anyKey", { key: new EventArg("key") }) } },
			input({
				on: {
					keydown: [
						new On(new Send("add", { text: new EventArg("value") }), {
							key: "Enter",
							prevent: true,
							stop: true,
						}),
						new On(new Send("all"), { key: "a", held: ["ctrl"] }),
					],
				},
			}),
		),
	});
	const arrived = [];
	target.onMessage = (_path, message) => arrived.push(message.name);
	target.render(spec.make());
	const domInput = container.querySelector("input");
	domInput.value = "milk";
	const { KeyboardEvent } = container.ownerDocument.defaultView;
	const press = (init) => {
		const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
		let reachedBody = false;
		const note = () => {
			reachedBody = true;
		};
		container.ownerDocument.body.addEventListener("keydown", note);
		domInput.dispatchEvent(event);
		container.ownerDocument.body.removeEventListener("keydown", note);
		return { prevented: event.defaultPrevented, reachedBody };
	};
	assert.deepEqual(press({ key: "Enter" }), { prevented: true, reachedBody: false });
	assert.deepEqual(press({ key: "a", ctrlKey: true }), { prevented: false, reachedBody: true });
	// A key the input has no reaction for goes on up to the nearest element that takes it.
	assert.deepEqual(press({ key: "a" }), { prevented: false, reachedBody: true });
	assert.deepEqual(arrived, ["add", "all", "anyKey"]);
});

test("a drag is kept from dragstart to dragend, and a drop's arguments read it", () => {
	const container = makeContainer();
	const { ul, li } = html.tags;
	const spec = component({
		name: "List",
		model: Schema.Struct({ items: new ArrayType(new StringType()) }),
	}).make();
	const target = new DomTarget(container);
	target.define(spec, {
		main: ul(
			{},
			new Each(
				"items",
				li(
					{
						draggable: "true",
						"data-dragtype": "item",
						on: {
							drop: new Send("move", {
								drag: new EventArg("drag"),
								to: new Local("key"),
								pointer: new EventArg("pointer"),
								rect: new EventArg("rect"),
							}),
						},
					},
					new Local("value"),
				),
			),
		),
	});
	const arrived = [];
	target.onMessage = (path, message) => arrived.push({ path: String(path), ...message.args });
	target.render(spec.make({ items: ["a", "b", "c"] }));
	const [first, , third] = container.querySelectorAll("li");
	const { Event } = container.ownerDocument.defaultView;
	const fire = (domElement, type) => {
		const event = new Event(type, { bubbles: true, cancelable: true });
		domElement.dispatchEvent(event);
		return event;
	};
	fire(first, "dragstart");
	assert.equal(first.hasAttribute("data-dragging"), true);
	assert.equal(String(target.drags.drag.path), ".items[0]");
	assert.equal(target.drags.drag.value, "a");
	// Over something that reacts to drop, the drop is allowed and the element marked.
	assert.equal(fire(third, "dragover").defaultPrevented, true);
	assert.equal(third.getAttribute("data-draggingover"), "item");
	assert.equal(fire(container, "dragover").defaultPrevented, false);
	assert.equal(third.hasAttribute("data-draggingover"), false);
	fire(third, "dragover");
	assert.equal(fire(third, "drop").defaultPrevented, true);
	assert.equal(third.hasAttribute("data-draggingover"), false);
	assert.equal(arrived.length, 1);
	assert.equal(arrived[0].path, ".items[2]");
	assert.equal(arrived[0].to, 2);
	// What a drop's arguments may read of where it happened: no pointer for an event without one.
	assert.equal(arrived[0].pointer, null);
	assert.deepEqual(Object.keys(arrived[0].rect), ["left", "top", "width", "height"]);
	assert.equal(String(arrived[0].drag.path), ".items[0]");
	assert.equal(arrived[0].drag.type, "item");
	fire(first, "dragend");
	assert.equal(target.drags.drag, null);
	assert.equal(first.hasAttribute("data-dragging"), false);
	// Detached mid-drag, its dragend isn't heard: the drag ends there, and nothing stays marked.
	fire(first, "dragstart");
	fire(third, "dragover");
	target.detach();
	assert.equal(target.drags.drag, null);
	assert.equal(first.hasAttribute("data-dragging"), false);
	assert.equal(third.hasAttribute("data-draggingover"), false);
});

test("detach: the target stops listening to the page, and listens again once it shows something", () => {
	const container = makeContainer();
	const { button } = html.tags;
	const spec = component({
		name: "Clicker",
		model: Schema.Struct({ count: Schema.Number }),
	}).make();
	const target = new DomTarget(container);
	target.define(spec, { main: button({ on: { click: send("inc") } }, field("count")) });
	const arrived = [];
	target.onMessage = (_path, sent) => arrived.push(sent.name);
	target.render(spec.make());
	click(container.querySelector("button"));
	assert.deepEqual(arrived, ["inc"]);
	target.detach();
	assert.equal(target.listenedTypes.size, 0);
	click(container.querySelector("button"));
	assert.deepEqual(arrived, ["inc"]);
	// What it shows is still there.
	assert.equal(container.querySelector("button").textContent, "0");
	target.render(spec.make({ count: 1 }));
	click(container.querySelector("button"));
	assert.deepEqual(arrived, ["inc", "inc"]);
});

test("Lowering lowers what is inside a node with itself, so a subclass is asked for each", () => {
	const asked = [];
	class Noting extends Lowering {
		lower(node) {
			asked.push(node.constructor.name);
			return super.lower(node);
		}
	}
	const { ul, li } = html.tags;
	const vnode = new Noting().lower(ul(new PathNode([], [li("a")]), "b"));
	assert.deepEqual(asked, ["Element", "PathNode", "Element", "Text", "Text"]);
	assert.deepEqual(vnode, new Lowering().lower(ul(new PathNode([], [li("a")]), "b")));
	// A target lowers with the one it has.
	const target = new DomTarget(makeContainer());
	assert.ok(target.lowering instanceof Lowering);
	target.lowering = new Noting();
	target.display(li("c"));
	assert.deepEqual(asked.slice(5), ["Element", "Text"]);
});

test("a DOM element that stands for the very tree element it stood for is not bound again", () => {
	const container = makeContainer();
	const { div, input, button } = html.tags;
	const target = new DomTarget(container);
	const kept = div(
		input({ focused: true }),
		button({ on: { click: new AbstractMessage("go") } }, "go"),
	);
	const arrived = [];
	target.onMessage = (_path, sent) => arrived.push(sent.name);
	target.display(div(kept, "1"));
	const field = container.querySelector("input");
	assert.equal(container.ownerDocument.activeElement, field);
	// Shown again in a tree that changed around it: it is the element it was, so what is in
	// it is not gone over, and its `focused` doesn't take the focus back.
	container.querySelector("button").focus();
	target.display(div(kept, "2"));
	assert.equal(container.querySelector("input"), field);
	assert.equal(container.ownerDocument.activeElement, container.querySelector("button"));
	click(container.querySelector("button"));
	assert.deepEqual(arrived, ["go"]);
	// Detached, nothing is bound: showing it again binds it all, and listens.
	target.detach();
	target.display(div(kept, "3"));
	assert.equal(container.ownerDocument.activeElement, field);
	click(container.querySelector("button"));
	assert.deepEqual(arrived, ["go", "go"]);
});

test("what an input holds is written after what says what it may hold", () => {
	const { document } = new JSDOM('<div id="app"></div>').window;
	const container = document.getElementById("app");
	const target = new DomTarget(container);
	const range = (value, max) =>
		new Element("input", { value: String(value), type: "range", max: String(max) }, {}, []);
	target.display(range(150, 200));
	assert.equal(container.firstChild.value, "150");
	target.display(range(250, 300));
	assert.equal(container.firstChild.value, "250");
});
