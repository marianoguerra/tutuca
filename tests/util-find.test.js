import assert from "node:assert/strict";
import { test } from "node:test";
import { Element, nodeAt, PathNode, textOf } from "../src/node.js";
import { html, tui } from "../src/porcelain/tags.js";
import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	disabledAt,
	Found,
	isSaid,
	Locator,
	Nth,
	shown,
	Within,
} from "../src/util/find.js";

const { div, h1, ul, li, label, input, button, span, a, p } = html.tags;

// A static tree: what a view gave, with the path nodes a loop leaves.
const tree = div(
	h1("Todos"),
	label({ for: "new" }, "What  needs doing?"),
	input({ id: "new", placeholder: "Add one", value: "milk" }),
	ul(
		new PathNode(
			[],
			[
				li(
					{ class: "done" },
					label(input({ type: "checkbox", checked: true }), " eggs"),
					button("Remove"),
				),
			],
		),
		new PathNode([], [li(label(input({ type: "checkbox" }), "tea"), button("Remove"))]),
	),
	p(span("2"), " items ", a({ href: "#/all", title: "All of them" }, "left")),
	button({ "aria-label": "Clear the done ones", disabled: true }, "×"),
	div({ role: "alert" }, "Saved"),
);

const tagsOf = (found) => found.map(({ node }) => node.tag);

test("text as it is shown, and whether it is what was asked for", () => {
	assert.equal(shown("  2  items\n left "), "2 items left");
	assert.equal(isSaid(textOf(tree.children[4]), " 2 items  left"), true);
	assert.equal(isSaid(textOf(tree.children[4]), /items/), true);
	assert.equal(isSaid(textOf(tree.children[4]), "2 items"), false);
});

test("what is found is the node and where it is, through the path nodes", () => {
	const found = new ByTag("li").all(tree);
	assert.equal(found.length, 2);
	assert.ok(found[0] instanceof Found);
	assert.deepEqual(found[1].location, [3, 1, 0]);
	assert.equal(nodeAt(tree, found[1].location), found[1].node);
});

test("by text: the innermost element that shows it, space as it is shown", () => {
	assert.deepEqual(tagsOf(new ByText("Todos").all(tree)), ["h1"]);
	assert.deepEqual(tagsOf(new ByText("What needs doing?").all(tree)), ["label"]);
	assert.deepEqual(tagsOf(new ByText("2 items left").all(tree)), ["p"]);
	assert.deepEqual(tagsOf(new ByText(/^Remove$/).all(tree)), ["button", "button"]);
	assert.deepEqual(new ByText("todos").all(tree), []);
});

test("by attr and by placeholder", () => {
	assert.deepEqual(tagsOf(new ByAttr("checked").all(tree)), ["input"]);
	assert.deepEqual(tagsOf(new ByAttr("class", "done").all(tree)), ["li"]);
	assert.deepEqual(tagsOf(new ByAttr("href", /all$/).all(tree)), ["a"]);
	assert.equal(new ByPlaceholder("Add one").one(tree).node.attrs.id, "new");
});

test("by label: the label that names it, the one it is in, or what it says of itself", () => {
	assert.equal(new ByLabel("What needs doing?").one(tree).node.attrs.id, "new");
	assert.deepEqual(new ByLabel("tea").one(tree).location, [3, 1, 0, 0, 0]);
	assert.equal(new ByLabel(/^Clear/).one(tree).node.tag, "button");
});

test("by role: what its tag is, or what it says, narrowed by what it is called", () => {
	assert.equal(new ByRole("heading").one(tree).node.tag, "h1");
	assert.equal(new ByRole("checkbox").all(tree).length, 2);
	assert.equal(new ByRole("checkbox", { name: "eggs" }).one(tree).node.attrs.checked, true);
	assert.equal(new ByRole("textbox", { name: "What needs doing?" }).one(tree).node.attrs.id, "new");
	assert.equal(
		new ByRole("button", { name: "Clear the done ones" }).one(tree).node.attrs.disabled,
		true,
	);
	assert.equal(new ByRole("button", { name: "Remove" }).all(tree).length, 2);
	assert.equal(new ByRole("link", { name: "left" }).one(tree).node.tag, "a");
	assert.equal(new ByRole("alert").one(tree).node.tag, "div");
	assert.equal(new ByRole("listitem").all(tree).length, 2);
	// The terminal's tags.
	const screen = tui.tags.box(tui.tags.button("Add"), tui.tags.checkbox({ checked: true }, "milk"));
	assert.equal(new ByRole("button", { name: "Add" }).one(screen).node.tag, "button");
	assert.equal(new ByRole("checkbox", { name: "milk" }).one(screen).node.tag, "checkbox");
});

test("within: what one finds inside what another does, located from the tree", () => {
	const remove = new Within(new ByAttr("class", "done"), new ByRole("button"));
	const found = remove.one(tree);
	assert.deepEqual(found.location, [3, 0, 0, 1]);
	assert.equal(nodeAt(tree, found.location), found.node);
	const both = new Within(new Within(new ByTag("ul"), new ByTag("li")), new ByRole("checkbox"));
	assert.equal(both.all(tree).length, 2);
	// One of several, by its place among them.
	const second = new Within(new Nth(new ByTag("li"), 1), new ByRole("button"));
	assert.deepEqual(second.one(tree).location, [3, 1, 0, 1]);
	assert.equal(String(second), "a button in <li> number 2");
	assert.deepEqual(new Nth(new ByTag("li"), 2).all(tree), []);
});

test("one: none, or several, throws and says what it looked for", () => {
	assert.throws(() => new ByRole("button", { name: "Remove" }).one(tree), {
		message: '2 things shown are the button "Remove", not one',
	});
	assert.throws(() => new ByText("Gone").one(tree), {
		message: 'Nothing shown is the text "Gone"',
	});
	assert.throws(() => new ByLabel("Email").one(tree), {
		message: 'Nothing shown is the one labelled "Email"',
	});
	assert.equal(String(new Within(new ByTag("li"), new ByRole("checkbox"))), "a checkbox in <li>");
	assert.equal(String(new ByAttr("data-id", "3")), '[data-id="3"]');
	assert.equal(String(new ByPlaceholder(/add/i)), "the one with placeholder /add/i");
	assert.throws(() => new Locator().all(tree), /Locator doesn't say what it finds/);
});

test("no role nor attr is known by a name Object.prototype has", () => {
	const tree = div(input({ type: "constructor" }), new Element("constructor", {}, {}, []));
	assert.equal(new ByRole("textbox").all(tree).length, 1);
	assert.equal(new ByAttr("toString").all(tree).length, 0);
});

test("a pattern that goes on from its last match finds as one that doesn't", () => {
	const tree = html.tags.ul(...["milk", "milk", "milk"].map((said) => html.tags.li(said)));
	assert.equal(new ByText(/milk/g).all(tree).length, 3);
	assert.equal(new ByText(/milk/y).all(tree).length, 3);
});

test("disabledAt: a control that is disabled, by itself or by the fieldset around it", () => {
	const { fieldset, div, button, span } = html.tags;
	const tree = div(
		button({ disabled: true }, span("x")),
		fieldset({ disabled: true }, span("y"), button("z")),
		button({ disabled: false }, "w"),
	);
	assert.equal(disabledAt(tree, [0]).tag, "button");
	assert.equal(disabledAt(tree, [0, 0]).tag, "button");
	assert.equal(disabledAt(tree, [1, 0]), null);
	assert.equal(disabledAt(tree, [1, 1]).tag, "button");
	assert.equal(disabledAt(tree, [2]), null);
});
