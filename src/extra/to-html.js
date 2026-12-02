// A tree as HTML text, for looking at one and comparing two, and the target that keeps it.
// `PathNode`s and events leave no trace.
import { PathNode, Text } from "../node.js";
import { Target } from "../target.js";

const escapeText = (text) =>
	String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const escapeAttr = (text) => escapeText(text).replaceAll('"', "&quot;");

// An attr may be named as the DOM's property is: its attribute has another name.
const ATTRIBUTE_NAME = { __proto__: null, className: "class", htmlFor: "for" };

export const toHTML = (node) => {
	if (node instanceof Text) return escapeText(node.value);
	if (node instanceof PathNode) return node.children.map(toHTML).join("");
	let attrs = "";
	for (const [attr, value] of Object.entries(node.attrs)) {
		const name = ATTRIBUTE_NAME[attr] ?? attr;
		// aria-pressed, data-open: there true and false are values to write, "true" and "false".
		if (typeof value === "boolean" && name.includes("-")) attrs += ` ${name}="${value}"`;
		else if (value === false || value === null || value === undefined) continue;
		else attrs += value === true ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
	}
	return `<${node.tag}${attrs}>${node.children.map(toHTML).join("")}</${node.tag}>`;
};

// A target that keeps the tree as HTML text, in `target.text`. It takes no input.
export class TextTarget extends Target {
	constructor(name = "text") {
		super(name);
		this.text = "";
	}
	display(tree) {
		this.text = toHTML(tree);
	}
}
