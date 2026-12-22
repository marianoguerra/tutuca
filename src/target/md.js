// A target whose views say what a component is as markdown: the tree is an mdast tree
// (https://github.com/syntax-tree/mdast, with GFM's tables, task items and delete), kept in
// `target.mdast`, and printed as markdown text, kept in `target.text`.
//
// An element is an mdast node: its tag is the node's type (`heading`), its attrs the node's
// fields (`depth`), its children the node's. Text in a node that holds phrasing (a paragraph, a
// heading, a link) is a text node; text where flow goes (the root, a list item) is a paragraph of
// it. A component's tree is spliced in where it is rendered.
import { Element, PathNode, Text } from "../node.js";
import { Target } from "../target.js";

// The namespace of its elements: what `porcelain/tags`' `md` makes them in.
const MD_NS = "md";

// What a tree that isn't markdown says it isn't, with where: the indexes of the children to it.
export class MdError extends Error {
	constructor(why, location = []) {
		super(location.length === 0 ? why : `${why}, at ${location.join("/")}`);
		this.name = "MdError";
		this.location = location;
	}
}

// What a node holds: flow (blocks), phrasing (what is in a line), or nodes of some types.
const FLOW = "flow";
const PHRASING = "phrasing";

// A kind of mdast node: its type, where it may be (flow, phrasing, or only in its parent), the
// fields its attrs give, and how it prints.
export class MdKind {
	constructor(type, { place = null, fields = [], print }) {
		this.type = type;
		this.place = place;
		this.fields = fields;
		this.print = print;
	}
	mayBeIn(parent) {
		if (parent === null) return this.type === "root" || this.place === FLOW;
		if (parent.holds === FLOW || parent.holds === PHRASING) return this.place === parent.holds;
		return parent.holds.includes(this.type);
	}
	fieldsOf(element, location) {
		const node = { type: this.type };
		for (const [name, value] of Object.entries(element.attrs)) {
			if (!this.fields.includes(name))
				throw new MdError(
					`A ${this.type} has no ${name}: it has ${this.fields.join(", ") || "none"}`,
					location,
				);
			if (value !== null && value !== undefined) node[name] = value;
		}
		return node;
	}
	// The mdast node of an element of this kind: each subclass says how.
	lower(_element, _location, _lowering) {
		throw new Error(
			`${this.constructor.name} doesn't implement lower(element, location, lowering)`,
		);
	}
}
// One that holds others.
export class ParentKind extends MdKind {
	constructor(type, { holds, ...options }) {
		super(type, options);
		this.holds = holds;
	}
	lower(element, location, lowering) {
		const node = this.fieldsOf(element, location);
		node.children = lowering.childrenOf(element.children, this, location);
		return node;
	}
}
// One whose content is a text: its value, from its attr or its text children.
export class LiteralKind extends MdKind {
	lower(element, location, lowering) {
		const node = this.fieldsOf(element, location);
		// A field that holds a number says a text too.
		node.value =
			node.value === undefined ? lowering.textOf(element.children, location) : String(node.value);
		return node;
	}
}
// One with no content.
export class VoidKind extends MdKind {
	lower(element, location) {
		if (element.children.some((child) => !(child instanceof Text) || child.value.trim() !== ""))
			throw new MdError(`A ${this.type} holds nothing`, location);
		return this.fieldsOf(element, location);
	}
}

const fenceFor = (text, least) => {
	const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
	return "`".repeat(Math.max(least, longest + 1));
};
// Where a link leads: between angles when it has what would end it, or mean something else.
const destination = (url) =>
	/^$|[\s()<>\\]/.test(url) ? `<${url.replace(/[<>\\]/g, "\\$&").replace(/\r?\n/g, "%0A")}>` : url;
const titled = (url, title) =>
	title === undefined
		? destination(url)
		: `${destination(url)} "${title.replace(/["\\]/g, "\\$&")}"`;
// Whether a block may come right after a paragraph and be no part of it: a list may, unless it
// is a numbered one that doesn't start at 1.
const mayFollow = (node) => node.type === "list" && (!node.ordered || (node.start ?? 1) === 1);
const ALIGN = { __proto__: null, left: ":--", right: "--:", center: ":-:" };

const KINDS = new Map(
	[
		new ParentKind("root", { holds: FLOW, print: (node, p) => p.blocks(node.children) }),
		new ParentKind("paragraph", {
			place: FLOW,
			holds: PHRASING,
			print: (node, p) => p.line(node.children),
		}),
		new ParentKind("heading", {
			place: FLOW,
			holds: PHRASING,
			fields: ["depth"],
			print: (node, p) => `${"#".repeat(node.depth ?? 1)} ${p.oneLine(node.children)}`,
		}),
		new VoidKind("thematicBreak", { place: FLOW, print: () => "***" }),
		new ParentKind("blockquote", {
			place: FLOW,
			holds: FLOW,
			print: (node, p) =>
				p
					.blocks(node.children)
					.split("\n")
					.map((line) => (line === "" ? ">" : `> ${line}`))
					.join("\n"),
		}),
		new ParentKind("list", {
			place: FLOW,
			holds: ["listItem"],
			fields: ["ordered", "start", "spread"],
			print: (node, p) =>
				node.children
					.map((item, i) => {
						const marker = node.ordered ? `${(node.start ?? 1) + i}.` : "-";
						const indent = " ".repeat(marker.length + 1);
						const [first, ...rest] = p.print(item).split("\n");
						const lines = rest.map((line) => (line === "" ? "" : indent + line));
						return [`${marker} ${first}`.trimEnd(), ...lines].join("\n");
					})
					.join(node.spread ? "\n\n" : "\n"),
		}),
		new ParentKind("listItem", {
			holds: FLOW,
			fields: ["checked", "spread"],
			print: (node, p) => {
				const task = node.checked === true ? "[x] " : node.checked === false ? "[ ] " : "";
				// Not spread, a list in it is right under what is before it.
				return node.children.reduce((text, child, i) => {
					const gap = i === 0 ? "" : node.spread === false && mayFollow(child) ? "\n" : "\n\n";
					return text + gap + p.print(child);
				}, task);
			},
		}),
		new LiteralKind("code", {
			place: FLOW,
			fields: ["lang", "meta", "value"],
			print: (node) => {
				const fence = fenceFor(node.value, 3);
				const info = [node.lang, node.meta].filter((part) => part !== undefined).join(" ");
				return `${fence}${info}\n${node.value}\n${fence}`;
			},
		}),
		new LiteralKind("html", { place: FLOW, fields: ["value"], print: (node) => node.value }),
		new VoidKind("definition", {
			place: FLOW,
			fields: ["identifier", "label", "url", "title"],
			print: (node) => `[${node.label ?? node.identifier}]: ${titled(node.url, node.title)}`,
		}),
		new ParentKind("table", {
			place: FLOW,
			holds: ["tableRow"],
			fields: ["align"],
			print: (node, p) => {
				// A table with no row has no columns to say: it prints nothing.
				if (node.children.length === 0) return "";
				const rows = node.children.map((row) => p.print(row));
				const columns = node.children[0].children.length;
				const aligns = Array.from({ length: columns }, (_, i) => ALIGN[node.align?.[i]] ?? "---");
				return [rows[0], `| ${aligns.join(" | ")} |`, ...rows.slice(1)].join("\n");
			},
		}),
		new ParentKind("tableRow", {
			holds: ["tableCell"],
			print: (node, p) => `| ${node.children.map((cell) => p.print(cell)).join(" | ")} |`,
		}),
		new ParentKind("tableCell", {
			holds: PHRASING,
			print: (node, p) => p.oneLine(node.children, { inCell: true }),
		}),
		new LiteralKind("text", {
			place: PHRASING,
			fields: ["value"],
			print: (node, p) => p.escape(node.value),
		}),
		new ParentKind("emphasis", {
			place: PHRASING,
			holds: PHRASING,
			print: (node, p) => `*${p.line(node.children)}*`,
		}),
		new ParentKind("strong", {
			place: PHRASING,
			holds: PHRASING,
			print: (node, p) => `**${p.line(node.children)}**`,
		}),
		new ParentKind("delete", {
			place: PHRASING,
			holds: PHRASING,
			print: (node, p) => `~~${p.line(node.children)}~~`,
		}),
		new LiteralKind("inlineCode", {
			place: PHRASING,
			fields: ["value"],
			print: (node, p) => {
				const value = p.codeOf(node.value);
				const fence = fenceFor(value, 1);
				const pad = /^`|`$/.test(value) ? " " : "";
				return `${fence}${pad}${value}${pad}${fence}`;
			},
		}),
		new VoidKind("break", { place: PHRASING, print: (_node, p) => (p.isOneLine ? " " : "\\\n") }),
		new ParentKind("link", {
			place: PHRASING,
			holds: PHRASING,
			fields: ["url", "title"],
			print: (node, p) => `[${p.line(node.children)}](${titled(node.url, node.title)})`,
		}),
		new VoidKind("image", {
			place: PHRASING,
			fields: ["url", "alt", "title"],
			print: (node, p) => `![${p.escape(node.alt ?? "")}](${titled(node.url, node.title)})`,
		}),
	].map((kind) => [kind.type, kind]),
);
export const kindOf = (type) => KINDS.get(type) ?? null;

// The going from a tree of elements to an mdast tree. parent is the kind of the node being
// made, null at the top, where what flow has may be and so may a root.
export class MdLowering {
	lower(node, parent, location) {
		if (node instanceof PathNode)
			return node.children.flatMap((child, i) => this.lower(child, parent, [...location, i]));
		if (node instanceof Text) {
			if (parent?.holds === PHRASING) return [{ type: "text", value: node.value }];
			if (node.value.trim() === "") return [];
			if (parent === null || parent.holds === FLOW)
				return [{ type: "paragraph", children: [{ type: "text", value: node.value }] }];
			throw new MdError(`A ${parent.type} holds no text`, location);
		}
		if (!(node instanceof Element))
			throw new MdError("What isn't an element or a text isn't markdown", location);
		if (node.ns !== MD_NS)
			throw new MdError(`<${node.tag}> isn't markdown: it is of ${node.ns ?? "html"}`, location);
		const kind = kindOf(node.tag);
		if (kind === null) throw new MdError(`There is no ${node.tag} in markdown`, location);
		if (!kind.mayBeIn(parent))
			throw new MdError(
				`A ${kind.type} can't be in ${parent === null ? "nothing" : `a ${parent.type}`}`,
				location,
			);
		return [kind.lower(node, location, this)];
	}
	// The mdast nodes of children in a node of kind parent, text next to text one node.
	childrenOf(children, parent, location) {
		const merged = [];
		for (const node of children.flatMap((child, i) =>
			this.lower(child, parent, [...location, i]),
		)) {
			const last = merged.at(-1);
			if (node.type === "text" && last?.type === "text") last.value += node.value;
			else merged.push(node);
		}
		return merged;
	}
	// The text of a literal's children.
	textOf(children, location) {
		return children
			.map((child, i) => {
				if (child instanceof Text) return child.value;
				if (child instanceof PathNode) return this.textOf(child.children, [...location, i]);
				throw new MdError("A literal holds only text", [...location, i]);
			})
			.join("");
	}
}

// A tree of elements as an mdast tree: its root, or a root around what it is.
export const toMdast = (tree) => {
	const nodes = new MdLowering().lower(tree, null, []);
	if (nodes.length === 1 && nodes[0].type === "root") return nodes[0];
	return { type: "root", children: nodes };
};

// Printing mdast as markdown: blocks a blank line apart, phrasing on its line, and the text
// with what would mean something else escaped.
export class MdPrinter {
	constructor() {
		// Whether what is being printed has one line to be in (a heading, a cell), and is a cell's.
		this.isOneLine = false;
		this.inCell = false;
	}
	print(node) {
		const kind = kindOf(node.type);
		if (kind === null) throw new MdError(`There is no ${node.type} in markdown`);
		return kind.print(node, this);
	}
	blocks(nodes) {
		return nodes.map((node) => this.print(node)).join("\n\n");
	}
	line(nodes) {
		return nodes
			.map((node, i) => {
				const text = this.print(node);
				// A link after it would be an image.
				const isBang = node.type === "text" && text.endsWith("!") && nodes[i + 1]?.type === "link";
				return isBang ? `${text.slice(0, -1)}\\!` : text;
			})
			.join("");
	}
	// The same, where a line that ends would end what holds it: what is on two is on one.
	oneLine(nodes, { inCell = false } = {}) {
		const before = [this.isOneLine, this.inCell];
		this.isOneLine = true;
		this.inCell = inCell;
		try {
			return this.line(nodes);
		} finally {
			[this.isOneLine, this.inCell] = before;
		}
	}
	unbroken(text) {
		return this.isOneLine ? text.replace(/\s*\n\s*/g, " ") : text;
	}
	// What is in a code: nothing is escaped there, but what would end the cell it is in.
	codeOf(text) {
		return this.inCell ? this.unbroken(text).replaceAll("|", "\\|") : this.unbroken(text);
	}
	escape(text) {
		return (
			this.unbroken(text)
				.replace(/[\\`*_[\]<>|~]/g, "\\$&")
				// What reads as a character said by its name: &copy;
				.replace(/&(?=#?\w+;)/g, "\\&")
				// What starts a line and says what it is: a heading, an item, a line under a title.
				.replace(/^([ \t]*)(#{1,6}(?=[ \t]|$)|[+-](?=[ \t]|$)|-[- \t]*$|=+[ \t]*$)/gm, "$1\\$2")
				.replace(/^([ \t]*\d+)([.)])(?=[ \t]|$)/gm, "$1\\$2")
		);
	}
}
export const toMarkdown = (mdast) => {
	const text = new MdPrinter().print(mdast);
	return text === "" ? "" : `${text}\n`;
};

export class MdTarget extends Target {
	constructor(name = "md") {
		super(name);
		this.ns = MD_NS;
		this.mdast = null;
		this.text = "";
	}
	display(tree) {
		this.mdast = toMdast(tree);
		this.text = toMarkdown(this.mdast);
	}
}
