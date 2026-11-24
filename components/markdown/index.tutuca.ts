// A markdown document (index.js as a pure-tutuca module): shown rendered, GitHub flavored, by
// the <md-view> element (element.js, which the page imports: it defines the element), and
// written in its edit view, a textarea beside what it renders to. Its meta says the same as
// index.js's: how to show it, how an agent writes it and what its data is.
import { div, field, h, p, send, targetValue, textarea, when } from "tutuca/view";

const README = `# Markdown

Write in the **edit view** (✎), see it rendered here.

## What it shows

- *Emphasis*, **strong**, ~~struck~~ and \`code\`
- [Links](https://github.com/marianoguerra/tutuca)
- [x] Task lists
- [ ] Tables and code blocks

| Kind | Example |
| ---- | ------- |
| Heading | \`# Title\` |
| List | \`- item\` |

\`\`\`js
const hello = (name) => \`Hello, \${name}!\`;
\`\`\`

> Raw HTML is escaped, never run.
`;
const NOTES = `# Notes

- [ ] Something to do
- An idea to keep
`;
const PREVIEW = 400;
const MD = "block min-w-0";
const DIGITS = "0123456789";
// Latin-1's letters and digits that have no case: ª º ² ³ ¹ ¼ ½ ¾.
const LATIN1_WORD = "\u00aa\u00ba\u00b2\u00b3\u00b9\u00bc\u00bd\u00be";
// The blocks past Latin-1 that hold no letters or digits a word runs through: general
// punctuation, currency, arrows, math operators, technical symbols, box drawing, shapes,
// symbols, dingbats, CJK punctuation and variation selectors.
const NON_WORD: string[][] = [
	["\u2000", "\u206f"],
	["\u20a0", "\u20cf"],
	["\u2190", "\u23ff"],
	["\u2500", "\u27bf"],
	["\u2900", "\u2bff"],
	["\u3000", "\u303f"],
	["\ufe00", "\ufe0f"],
	["\ufeff", "\ufeff"],
];

/** The leading spaces of line, when they're spaces only; -1 when a tab or another blank is among them. */
function indentOf(line: string): number {
	const rest = line.trimStart();
	const indent = line.length - rest.length;
	return line.slice(0, indent).split(" ").join("") === "" ? indent : -1;
}

/** The fence a line opens or closes (``` or ~~~, three or more, after at most three spaces), or "". */
function markerOf(line: string): string {
	const indent = indentOf(line);
	if (indent < 0 || indent > 3) return "";
	const rest = line.slice(indent);
	const first = rest.slice(0, 1);
	if (first !== "`" && first !== "~") return "";
	const end = rest.split("").findIndex((c) => c !== first);
	const marker = end === -1 ? rest : rest.slice(0, end);
	return marker.length >= 3 ? marker : "";
}

/** Whether line is an ATX heading: one to six #, after at most three spaces, then a blank or its end. */
function isHeading(line: string): boolean {
	const indent = indentOf(line);
	if (indent < 0 || indent > 3) return false;
	const rest = line.slice(indent);
	const end = rest.split("").findIndex((c) => c !== "#");
	const hashes = end === -1 ? rest.length : end;
	if (hashes < 1 || hashes > 6) return false;
	return end === -1 || rest.slice(hashes, hashes + 1).trim() === "";
}

type Scan = { fence: string; headings: string[] };

/** The heading lines of a markdown text, outside fenced code blocks. */
function headingsOf(text: string): string[] {
	const start: Scan = { fence: "", headings: [] };
	const scanned = text.split("\n").reduce((acc: Scan, line: string) => {
		const marker = markerOf(line);
		if (acc.fence !== "") {
			const closes =
				marker !== "" &&
				marker.slice(0, 1) === acc.fence.slice(0, 1) &&
				marker.length >= acc.fence.length;
			return closes ? { fence: "", headings: acc.headings } : acc;
		}
		if (marker !== "") return { fence: marker, headings: acc.headings };
		return isHeading(line) ? { fence: "", headings: acc.headings.concat([line.trim()]) } : acc;
	}, start);
	return scanned.headings;
}

/** Whether c, one UTF-16 unit, is part of a word: a letter or a digit, as \p{L} and \p{N} read
 * them, but for letters past the BMP (a surrogate isn't). */
function isWordChar(c: string): boolean {
	if (DIGITS.includes(c) || LATIN1_WORD.includes(c)) return true;
	if (c.toLowerCase() !== c.toUpperCase()) return true;
	// A surrogate (emoji, mostly) isn't: tested between its neighbours, as tutuca-wasm can't
	// load a lone surrogate in a literal.
	if (c > "\ud7ff" && c < "\ue000") return false;
	return (
		c > "\u00ff" && c.trim() !== "" && !NON_WORD.some((r) => c >= (r[0] ?? "") && c <= (r[1] ?? ""))
	);
}

/** How many words text has: runs of letters and digits. */
function wordsIn(text: string): number {
	const chars = text.split("");
	return chars.reduce(
		(n: number, c: string, i: number) =>
			isWordChar(c) && (i === 0 || !isWordChar(chars[i - 1] ?? " ")) ? n + 1 : n,
		0,
	);
}

export type Markdown = {
	text: string;
	readonly markdown: string;
	readonly isEmpty: boolean;
	readonly outline: string;
};

export const Markdown = {
	meta: {
		"https://tutuca.dev/meta/display": {
			title: "Markdown",
			icon: "📄",
			description: "Rich text and notes, written in markdown.",
		},
		"https://tutuca.dev/meta/canvas": { width: 520 },
		// An agent writes the whole text, adds to it or changes part of it; set_state does too.
		"https://tutuca.dev/meta/agent": {
			prompt:
				"A markdown document (GitHub flavored: headings, lists, task lists, tables, code blocks, links), shown rendered. Write it in markdown; raw HTML is shown escaped, not rendered.",
			summary: "outline",
			tools: [
				{
					name: "set_text",
					kind: "message",
					target: "setText",
					description: "Replace the whole text.",
					params: ["text"],
					result: null,
				},
				{
					name: "append_text",
					kind: "message",
					target: "append",
					description: "Add text at the end, after a blank line.",
					params: ["text"],
					result: null,
				},
				{
					name: "replace_text",
					kind: "message",
					target: "replace",
					description: "Replace every occurrence of find, as written, with replacement.",
					params: ["find", "replacement"],
					result: null,
				},
			],
		},
		// Its data is its text, read from and saved as a .md file.
		"https://tutuca.dev/meta/data": {
			load: "load",
			data: "markdown",
			file: { type: "text/markdown", extensions: [".md", ".markdown", ".txt"] },
			samples: { readme: README, notes: NOTES },
		},
	},
	defaults: { text: "" },
	queries: {
		get markdown(): string {
			return this.text;
		},
		get isEmpty(): boolean {
			return this.text.trim() === "";
		},
		// Its size, headings and how it starts, for an agent.
		get outline(): string {
			if (this.isEmpty) return "An empty markdown document.";
			const headings = headingsOf(this.text);
			const lines = this.text.split("\n").length;
			const start = this.text.slice(0, PREVIEW);
			const more =
				this.text.length > PREVIEW ? `\n… (${this.text.length - PREVIEW} more chars)` : "";
			return [
				`A markdown document: ${wordsIn(this.text)} words, ${lines} lines.`,
				headings.length > 0 ? `Headings:\n${headings.join("\n")}` : "No headings.",
				`Starts:\n${start}${more}`,
			].join("\n");
		},
	},
	view: when(
		field("isEmpty"),
		p({ class: "text-sm italic opacity-60" }, "Empty: edit it (✎) to write markdown."),
		h("md-view", { class: MD, content: field("text") }),
	),
	views: {
		// The text and what it renders to, side by side, stacked when it's narrow.
		edit: div(
			{ class: "@container" },
			div(
				{ class: "grid grid-cols-1 gap-3 @lg:grid-cols-2" },
				textarea({
					class: "textarea textarea-bordered min-h-64 w-full font-mono text-sm",
					"aria-label": "Markdown",
					placeholder: "# Title\n\nWrite markdown here.",
					spellcheck: "false",
					value: field("text"),
					"on:input": send("setText", targetValue()),
				}),
				div(
					{ class: "min-w-0 rounded-box border border-base-300 p-3" },
					when(
						field("isEmpty"),
						p({ class: "text-sm italic opacity-60" }, "Preview"),
						h("md-view", { class: MD, content: field("text") }),
					),
				),
			),
		),
	},
	on: {
		load: {
			pure: true,
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		setText: {
			pure: true,
			run(next, [text]: [string]) {
				next.text = text;
			},
		},
		append: {
			pure: true,
			constraints: { text: { minLength: 1 } },
			run(next, [text]: [string]) {
				next.text = this.isEmpty ? text : `${this.text.trimEnd()}\n\n${text}`;
			},
		},
		replace: {
			pure: true,
			constraints: { find: { minLength: 1 } },
			pre(prev, [find, replacement]: [string, string]) {
				return prev.text.includes(find);
			},
			run(next, [find, replacement]: [string, string]) {
				next.text = this.text.replaceAll(find, replacement);
			},
		},
	},
};
