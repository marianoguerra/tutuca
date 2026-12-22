import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentScope, ComponentType } from "../src/component.js";
import { Element, PathNode, Text } from "../src/node.js";
import { component, defineViews } from "../src/porcelain/component.js";
import { Schema } from "../src/porcelain/schema.js";
import { html, md } from "../src/porcelain/tags.js";
import { each, field, local, renderEach } from "../src/porcelain/view.js";
import { ArrayType, BooleanType, StringType } from "../src/schema.js";
import { MdError, MdTarget, toMarkdown, toMdast } from "../src/target/md.js";

const {
	root,
	paragraph,
	heading,
	thematicBreak,
	blockquote,
	list,
	listItem,
	code,
	table,
	tableRow,
	tableCell,
	emphasis,
	strong,
	inlineCode,
	link,
	image,
	definition,
	text,
} = md.tags;

const printed = (tree) => toMarkdown(toMdast(tree));

test("an element is an mdast node: its tag the type, its attrs the fields", () => {
	assert.deepEqual(
		toMdast(root(heading({ depth: 2 }, "Todo"), paragraph("Some ", strong("thing")))),
		{
			type: "root",
			children: [
				{ type: "heading", depth: 2, children: [{ type: "text", value: "Todo" }] },
				{
					type: "paragraph",
					children: [
						{ type: "text", value: "Some " },
						{ type: "strong", children: [{ type: "text", value: "thing" }] },
					],
				},
			],
		},
	);
});

test("blocks print a blank line apart, phrasing on its line", () => {
	const tree = root(
		heading({ depth: 1 }, "Title"),
		paragraph("A ", emphasis("b"), " ", strong("c"), " ", inlineCode("d`e"), "."),
		thematicBreak(),
		blockquote(paragraph("quoted"), paragraph("twice")),
		paragraph(
			link({ url: "https://x.org", title: "X" }, "x"),
			" ",
			image({ url: "a.png", alt: "A" }),
		),
		definition({ identifier: "x", url: "https://x.org" }),
	);
	assert.equal(
		printed(tree),
		[
			"# Title",
			"",
			"A *b* **c** ``d`e``.",
			"",
			"***",
			"",
			"> quoted",
			">",
			"> twice",
			"",
			'[x](https://x.org "X") ![A](a.png)',
			"",
			"[x]: https://x.org",
			"",
		].join("\n"),
	);
});

test("lists: bullets, numbers, tasks, and what an item holds indented under it", () => {
	const tree = root(
		list(listItem({ checked: false }, "Buy milk"), listItem({ checked: true }, "Eggs")),
		list({ ordered: true, start: 3 }, listItem(paragraph("three"), list(listItem("nested")))),
	);
	assert.equal(printed(tree), "- [ ] Buy milk\n- [x] Eggs\n\n3. three\n\n   - nested\n");
});

test("a table with no row prints nothing", () => {
	assert.equal(toMarkdown({ type: "root", children: [{ type: "table", children: [] }] }), "");
});

test("code is fenced longer than what it holds, and a table is GFM's", () => {
	assert.equal(printed(root(code({ lang: "js" }, "a ```b```"))), "````js\na ```b```\n````\n");
	const tree = root(
		table(
			{ align: ["left", null, "right"] },
			tableRow(tableCell("a"), tableCell("b"), tableCell("c")),
			tableRow(tableCell("1"), tableCell("x|y"), tableCell("3")),
		),
	);
	assert.equal(printed(tree), "| a | b | c |\n| :-- | --- | --: |\n| 1 | x\\|y | 3 |\n");
});

test("text that would mean something else is escaped", () => {
	assert.equal(printed(paragraph("# not *a* heading")), "\\# not \\*a\\* heading\n");
	assert.equal(printed(paragraph("1. not a list")), "1\\. not a list\n");
	assert.equal(printed(root()), "");
});

test("text where flow goes is a paragraph; next to text, one text", () => {
	assert.deepEqual(toMdast(root("loose", "  ")).children, [
		{ type: "paragraph", children: [{ type: "text", value: "loose" }] },
	]);
	const tree = paragraph("a", text({ value: "b" }), new PathNode([], [new Text("c")]));
	assert.deepEqual(toMdast(tree).children[0].children, [{ type: "text", value: "abc" }]);
});

test("what isn't markdown says what and where", () => {
	const fails = (tree, pattern) =>
		assert.throws(
			() => toMdast(tree),
			(error) => error instanceof MdError && pattern.test(error.message),
		);
	fails(root(html.tags.div()), /<div> isn't markdown.*at 0/);
	fails(root(new Element("nothing", {}, {}, [], "md")), /no nothing in markdown/);
	fails(root(paragraph(heading("x"))), /heading can't be in a paragraph, at 0\/0/);
	fails(list("x"), /list holds no text/);
	fails(root(heading({ level: 2 }, "x")), /heading has no level/);
	fails(root(thematicBreak("x")), /thematicBreak holds nothing/);
	fails(paragraph(inlineCode(strong("x"))), /literal holds only text/);
});

test("MdTarget: a component's markdown, its children's spliced in where they are rendered", () => {
	const todoSpec = component({
		name: "Todo",
		model: Schema.Struct({ title: new StringType(), done: new BooleanType() }),
	}).make({
		renders: { md: listItem({ checked: field("done") }, paragraph(field("title"))) },
	});
	const listSpec = component({
		name: "TodoList",
		model: Schema.Struct({
			name: new StringType(),
			todos: new ArrayType(new ComponentType(todoSpec)),
			tags: new ArrayType(new StringType()),
		}),
	}).make({
		renders: {
			md: root(
				heading({ depth: 2 }, field("name")),
				list(renderEach("todos")),
				paragraph(each("tags", [md.tags.inlineCode(local("value")), " "])),
			),
		},
	});
	const scope = new ComponentScope("app");
	scope.registerComponent(todoSpec);
	scope.registerComponent(listSpec);
	const target = defineViews(new MdTarget(), todoSpec, listSpec);
	target.render(
		scope.make(listSpec, {
			name: "Today",
			todos: [
				scope.make(todoSpec, { title: "Buy milk" }),
				scope.make(todoSpec, { title: "Call", done: true }),
			],
			tags: ["home", "work"],
		}),
	);
	assert.equal(target.text, "## Today\n\n- [ ] Buy milk\n- [x] Call\n\n`home` `work` \n");
	assert.equal(target.mdast.type, "root");
});

test("what means something at the start of a line, or beside what comes next, is escaped", () => {
	const cases = [
		["---", "\\---"],
		["- - -", "\\- - -"],
		["## x", "\\## x"],
		["#tag", "#tag"],
		["a\n---", "a\n\\---"],
		["a\n===", "a\n\\==="],
		["1. x", "1\\. x"],
		["&copy; & co", "\\&copy; & co"],
		["-5 = x", "-5 = x"],
	];
	for (const [said, wanted] of cases)
		assert.equal(printed(root(paragraph(said))), `${wanted}\n`, said);
	assert.equal(
		printed(root(paragraph("Hi!", link({ url: "u" }, "x"), " Hi!"))),
		"Hi\\![x](u) Hi!\n",
	);
});

test("where a link leads and its title are what they were, whatever is in them", () => {
	const linked = (attrs) => printed(root(paragraph(link(attrs, "x"))));
	assert.equal(linked({ url: "my file.md" }), "[x](<my file.md>)\n");
	assert.equal(linked({ url: "a)b" }), "[x](<a)b>)\n");
	assert.equal(linked({ url: "a>b c" }), "[x](<a\\>b c>)\n");
	assert.equal(linked({ url: "" }), "[x](<>)\n");
	assert.equal(linked({ url: "u", title: 'a"b\\' }), '[x](u "a\\"b\\\\")\n');
});

test("a heading and a cell are one line, and a cell ends where it does", () => {
	assert.equal(printed(root(heading({ depth: 2 }, "a\nb"))), "## a b\n");
	const row = (...cells) => tableRow(...cells.map((cell) => tableCell(cell)));
	assert.equal(
		printed(root(table({}, row(inlineCode("a|b"), "c\nd"), row("e|f", md.tags.break())))),
		"| `a\\|b` | c d |\n| --- | --- |\n| e\\|f |   |\n",
	);
	assert.equal(printed(root(paragraph(inlineCode("a|b")))), "`a|b`\n");
});

test("a literal's value may be a number; an item that isn't spread holds its list tight", () => {
	assert.equal(
		printed(root(code({ value: 5 }), paragraph(inlineCode({ value: 5 })))),
		"```\n5\n```\n\n`5`\n",
	);
	const nested = (attrs) => root(list(listItem(attrs, paragraph("a"), list(listItem("b")))));
	assert.equal(printed(nested({ spread: false })), "- a\n  - b\n");
	assert.equal(printed(nested({})), "- a\n\n  - b\n");
});
