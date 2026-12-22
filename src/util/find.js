import { Element, textOf } from "../node.js";

// Text as it is shown: runs of space are one, and none at the ends.
export const shown = (text) => String(text).replace(/\s+/g, " ").trim();

// Whether text is what was asked for: the same text, or one a pattern matches.
export const isSaid = (text, asked) => {
	if (!(asked instanceof RegExp)) return shown(text) === shown(asked);
	// One with `g` or `y` goes on from where it matched last: each text is looked at whole.
	asked.lastIndex = 0;
	const matches = asked.test(shown(text));
	asked.lastIndex = 0;
	return matches;
};

// What was asked for, or any value, as an error or a title says it: a pattern as it is
// written, the rest as JSON.
export const quoted = (asked) => (asked instanceof RegExp ? String(asked) : JSON.stringify(asked));

// Something found in a tree: the node, and where it is from the tree it was looked for in,
// as `node`'s `nodeAt` and `pathAt` take it.
export class Found {
	constructor(node, location) {
		this.node = node;
		this.location = location;
	}
}

// Every element in a tree, itself included, in the order they are shown.
export const elementsIn = (node, location = []) => {
	const below = (node?.children ?? []).flatMap((child, i) => elementsIn(child, [...location, i]));
	return node instanceof Element ? [new Found(node, location), ...below] : below;
};

// What takes no event while it is `disabled`, nor lets one on what is in it through.
const DISABLEABLE = ["button", "input", "select", "textarea", "checkbox"];
// The control a location is of or in that is disabled, by its own attr or by that of a
// `fieldset` around it; null when none is.
export const disabledAt = (tree, location) => {
	let node = tree;
	let isInDisabled = false;
	for (const index of [...location, null]) {
		if (node instanceof Element) {
			const isDisabled = Boolean(node.attrs.disabled);
			if (DISABLEABLE.includes(node.tag) && (isDisabled || isInDisabled)) return node;
			if (node.tag === "fieldset" && isDisabled) isInDisabled = true;
		}
		if (index !== null) node = node.children[index];
	}
	return null;
};

const attrOf = (element, ...names) => {
	for (const name of names)
		if (Object.hasOwn(element.attrs, name) && element.attrs[name] !== undefined)
			return element.attrs[name];
	return null;
};

// The label a control is known by: what it says of itself (`aria-label`), the text of the
// `label` that names it (`for`) or that it is in.
const labelOf = (found, all) => {
	const own = attrOf(found.node, "aria-label");
	if (own !== null) return String(own);
	const isAbove = (label) =>
		label.location.length < found.location.length &&
		label.location.every((index, i) => found.location[i] === index);
	const id = attrOf(found.node, "id");
	const label = all.find(({ node, location }) => {
		if (node.tag !== "label") return false;
		const names = attrOf(node, "for", "htmlFor");
		return names === null ? isAbove({ location }) : names === id;
	});
	return label === undefined ? null : textOf(label.node);
};

// What a tag is to whoever uses the page, when it doesn't say (`role`).
const ROLES = {
	__proto__: null,
	a: "link",
	button: "button",
	textarea: "textbox",
	select: "combobox",
	option: "option",
	ul: "list",
	ol: "list",
	li: "listitem",
	img: "img",
	nav: "navigation",
	main: "main",
	form: "form",
	table: "table",
	tr: "row",
	td: "cell",
	th: "columnheader",
	dialog: "dialog",
	h1: "heading",
	h2: "heading",
	h3: "heading",
	h4: "heading",
	h5: "heading",
	h6: "heading",
	// The terminal's.
	checkbox: "checkbox",
};
const INPUT_ROLES = {
	__proto__: null,
	checkbox: "checkbox",
	radio: "radio",
	button: "button",
	submit: "button",
	reset: "button",
	range: "slider",
	number: "spinbutton",
	search: "searchbox",
};
const roleOf = (element) => {
	const own = attrOf(element, "role");
	if (own !== null) return own;
	if (element.tag === "input") return INPUT_ROLES[attrOf(element, "type")] ?? "textbox";
	return ROLES[element.tag] ?? null;
};
const CONTROLS = ["textbox", "checkbox", "radio", "combobox", "slider", "spinbutton", "searchbox"];

// A way of finding elements in a static tree, as whoever uses what it shows would name them.
// A subclass says which elements it `takes`; what it is called (`toString`) is how a test that
// didn't find it says so.
export class Locator {
	takes(_found, _all) {
		throw new Error(`${this.constructor.name} doesn't say what it finds`);
	}
	// Everything it finds in a tree, in the order it is shown.
	all(tree) {
		const all = elementsIn(tree);
		return all.filter((found) => this.takes(found, all));
	}
	// The one it finds: none, or several, throws.
	one(tree) {
		const found = this.all(tree);
		if (found.length === 1) return found[0];
		if (found.length === 0) throw new Error(`Nothing shown is ${this}`);
		throw new Error(`${found.length} things shown are ${this}, not one`);
	}
}

export class ByTag extends Locator {
	constructor(tag) {
		super();
		this.tag = tag;
	}
	takes({ node }) {
		return node.tag === this.tag;
	}
	toString() {
		return `<${this.tag}>`;
	}
}

// By an attr: that it has it, or that it has it with a value.
export class ByAttr extends Locator {
	constructor(name, value = null) {
		super();
		this.name = name;
		this.value = value;
	}
	takes({ node }) {
		const held = attrOf(node, this.name);
		if (held === null || held === false) return false;
		return this.value === null || isSaid(held, this.value);
	}
	toString() {
		return this.value === null ? `[${this.name}]` : `[${this.name}=${quoted(this.value)}]`;
	}
}

export class ByPlaceholder extends ByAttr {
	constructor(text) {
		super("placeholder", text);
	}
	toString() {
		return `the one with placeholder ${quoted(this.value)}`;
	}
}

// By the text it shows: the innermost element that shows it, not everything around it.
export class ByText extends Locator {
	constructor(text) {
		super();
		this.text = text;
	}
	takes({ node }) {
		if (!isSaid(textOf(node), this.text)) return false;
		// The innermost that say it: none of what is in it does.
		return !node.children.some((child) =>
			elementsIn(child).some((inner) => isSaid(textOf(inner.node), this.text)),
		);
	}
	toString() {
		return `the text ${quoted(this.text)}`;
	}
}

// A control by its label: `aria-label`, or the `label` that names it or that it is in.
export class ByLabel extends Locator {
	constructor(text) {
		super();
		this.text = text;
	}
	takes(found, all) {
		if (found.node.tag === "label") return false;
		const label = labelOf(found, all);
		if (label === null || !isSaid(label, this.text)) return false;
		// In a label, what it names is the control, not what is around it.
		return attrOf(found.node, "aria-label") !== null || CONTROLS.includes(roleOf(found.node));
	}
	toString() {
		return `the one labelled ${quoted(this.text)}`;
	}
}

// By what it is to whoever uses it: its `role`, or the one its tag has. `name` narrows it to
// the one called so: by its label when it has one, by its text when it has none.
export class ByRole extends Locator {
	constructor(role, { name = null } = {}) {
		super();
		this.role = role;
		this.name = name;
	}
	takes(found, all) {
		if (roleOf(found.node) !== this.role) return false;
		if (this.name === null) return true;
		const called =
			labelOf(found, all) ?? (textOf(found.node) || attrOf(found.node, "value", "title"));
		return called !== null && isSaid(called, this.name);
	}
	toString() {
		return this.name === null ? `a ${this.role}` : `the ${this.role} ${quoted(this.name)}`;
	}
}

// One of what a locator finds, by its place among them: the first is 0.
export class Nth extends Locator {
	constructor(locator, index) {
		super();
		this.locator = locator;
		this.index = index;
	}
	all(tree) {
		return this.locator.all(tree).slice(this.index, this.index + 1);
	}
	toString() {
		return `${this.locator} number ${this.index + 1}`;
	}
}

// What one locator finds inside what another does.
export class Within extends Locator {
	constructor(outer, inner) {
		super();
		this.outer = outer;
		this.inner = inner;
	}
	all(tree) {
		return this.outer
			.all(tree)
			.flatMap((around) =>
				this.inner
					.all(around.node)
					.map(({ node, location }) => new Found(node, [...around.location, ...location])),
			);
	}
	toString() {
		return `${this.inner} in ${this.outer}`;
	}
}
