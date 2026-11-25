import { SYNC_MODES } from "./sync/engines.js";

// The demos, in the order the demo index and the site's landing page list them. dir is the
// demo's folder here and the component folders its source is in; story opens in the storybook.
export const demos = [
	{
		dir: "todo",
		emoji: "✅",
		title: "Todo",
		blurb: "Projects, labels, priorities, subtasks and quick add that reads “tomorrow p1 #Work”.",
		story: "Todo/App/Today",
		sources: ["todo"],
	},
	{
		dir: "thing-tracker",
		emoji: "📈",
		title: "Thing tracker",
		blurb: "Log habits, moods and drinks with a tap; see insights by day, week or month.",
		story: "Thing tracker/App/Track",
		sources: ["thing-tracker"],
		fullscreen: true,
	},
	{
		dir: "json-schema",
		emoji: "📝",
		title: "Payload → Schema",
		blurb: "Edit an example API payload and get a documented JSON Schema for it.",
		story: "JSON Schema studio/Order payload",
		sources: ["json-schema", "json"],
	},
	{
		dir: "drawing",
		emoji: "🎨",
		title: "Sketchpad",
		blurb: "Draw rectangles, ellipses, lines and polylines; move, layer, undo and save as SVG.",
		story: "Drawing/Drawing/House",
		sources: ["drawing"],
		help: "Draw shapes, arrange them and save the picture as SVG. Keys: S R E L P pick a tool, Enter ends a polyline, Ctrl+Z undoes, Del deletes.",
	},
	{
		dir: "kanban",
		emoji: "🗂️",
		title: "Kanban",
		blurb: "Drag cards within a column or across columns; add and remove them as you go.",
		story: "Kanban/Board/Week",
		sources: ["kanban"],
	},
	{
		dir: "math",
		emoji: "➗",
		title: "Algebra workbench",
		blurb: "Solve quadratics with their plot, invert 2×2 matrices and keep the problems you saved.",
		story: "Math workbench/Two saved problems",
		sources: ["math"],
	},
	{
		dir: "canvas",
		emoji: "🖼️",
		title: "Canvas",
		blurb:
			"An SVG canvas of the other demos' components in foreignObjects, and shapes between them: put a hole, pick what it becomes, drag, resize and collapse it; draw lines, arrows, boxes and text. ?bundle=llm loads the parts of an LLM request instead, to explain inference with, ?bundle=http an HTTP exchange checked against its OpenAPI operation, and ?bundle=music the circle of fifths, intervals, chords and a piano.",
		story: null,
		sources: ["canvas", "llm", "http", "music"],
		help: "An SVG canvas of HTML components, each in a foreignObject, and shapes drawn between them. The bundle picks which components: the notebook's, with ?bundle=llm the parts of an LLM request and response (messages, tool definitions, calls and results, structured output, JSON and JSON Schema), or with ?bundle=http an HTTP request, its response, the OpenAPI operation they follow and the exchange that checks them against it (its path and parameters, the bodies' schemas, the documented statuses, Content-Type and CORS), with what caches may do and each message as it goes over the wire, or with ?bundle=music the circle of fifths, an interval picker, a chord explorer and a piano whose octaves its edit view sets. With ▢, click anywhere to put a hole there and press its + to pick what it becomes, maybe a vertical box, horizontal box, grid or tabs holding holes of its own. An item's chrome shows while the pointer is over it or something in it has the focus (a collapsed one keeps its header): give it a title in its header, drag it by its header, resize it by its corner, collapse it with ▾, remove it with ✕, and toggle editing a layout with ✎ (adding, removing and resizing its slots) and back to using it with 👁. The other tools draw lines, arrows, rectangles (Shift: squares), ellipses (Shift: circles) and text; ⬉ selects and moves shapes, Delete removes the selected one.",
	},
	{
		dir: "lang",
		emoji: "🌳",
		title: "AST notations",
		blurb:
			"A small language's syntax tree as components: read or edit it as Lisp, Python, JavaScript or Forth, and see what it evaluates to.",
		story: "Lang/Editor/Lisp",
		sources: ["lang"],
		help: "One small program, shown as Lisp, Python, JavaScript or Forth: every node of its syntax tree is a component with a view and an edit view per notation, and the editor pushes the pair you pick over the whole tree. Switch to Edit to change values, operators and functions, clear a node with ✕ and fill a ? with a new one.",
	},
	{
		dir: "tree-spec",
		emoji: "🧭",
		title: "Tree spec explorer",
		blurb:
			"Step through the PLT Redex model of a component tree: pick which event or response comes next and watch where each message's address leads.",
		story: "Tree spec/Explorer/Ping and reply",
		sources: ["tree-spec"],
	},
	{
		dir: "skateboard",
		emoji: "🛹",
		title: "Skateboard configurator",
		blurb:
			"Lume's 3D skateboard configurator as a component: a WebGL scene of Lume's elements rendered by the view, a deck picture projected on the board and trucks in the color you pick. Shift + move slides the picture.",
		story: null,
		sources: ["skateboard"],
		fullscreen: true,
		sync: false, // Its state is a few picks, not worth keeping: no sync engines.
	},
	{
		dir: "paths",
		emoji: "🛤️",
		title: "Paths tour",
		blurb:
			"How a component is reached, one kind of path step at a time: each example live next to its path tree, and a click played back as its path is read from the page and its message goes up or down the tree.",
		story: null,
		sources: [],
		help: "How a component is reached: one kind of path step at a time, live next to its path tree. Click something to see its path read from the page and where its message goes.",
	},
	{
		dir: "workshop",
		emoji: "🛠️",
		title: "Workshop",
		blurb:
			"Agents on the component tree that grow the app while it runs: they check a pure-tutuca component's source where it would go, define it in that component's scope, add one by its name and define it again to change it, with what's there keeping its state.",
		story: null,
		sources: [],
		help: "Agents on the component tree that grow the app while it runs: they check a component's source where it would go, define it there, add one by its name, and define it again to change it.",
	},
	{
		dir: "renders",
		emoji: "🪞",
		title: "Renders",
		blurb:
			"One component, several outputs: the counter, the todo list, the cart, the kanban board and the JSON tree next to the same app in a terminal preview, the JavaScript that makes them, the markdown that describes them, them printed as PostScript and PDF, a Word document of them, and what a model is told and the tools it gets (call them here), following as you use them.",
		story: null,
		sources: [],
		help: "A component's view on the left, and what else it renders on the right: what a terminal shows (renders.tui, the same app: use either), the same on a canvas (in pixels with a proportional font, and in a terminal's grid), the JavaScript that makes it (renders.js), markdown about it (renders.md), it printed (renders.ps, as PostScript and as a PDF), a Word document of it (renders.docx), what a model is told about it (renders.llmContext) and the tools a model is given to change it (renders.llmTools, which you can call here). Use it and watch them follow: the tools offered change with the state. The cart, the kanban board and the JSON tree are components inside components: each renders its children's renders where they go, as its view does, and a child's tools are its parent's, called on that child. A panel's title collapses it; Ctrl+click (⌘+click) collapses or expands them all.",
	},
	{
		dir: "notes",
		emoji: "🔀",
		title: "Notes",
		blurb:
			"A notes list for trying sync: the title and notes are shared, the filter stays on this device, the new note's text isn't kept.",
		story: null,
		sources: ["notes"],
		help: "Pick a sync engine above, then open the page in another tab. The title and notes are shared, the filter stays on this device, and the new note's text isn't kept.",
	},
];

const escapeHtml = (s) =>
	s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SOURCE = "https://github.com/marianoguerra/tutuca/tree/main/components/";
const DEMO_SOURCE = "https://github.com/marianoguerra/tutuca/tree/main/demos/";
const storyHref = (story) =>
	`./storybook.html#${story.split("/").map(encodeURIComponent).join("/")}`;
// Links to a demo with each sync engine (see sync/engines.js), from its folder's parent; none
// for a demo that says sync: false.
const syncLinks = (href, sync = true) =>
	!sync
		? "none"
		: Object.entries(SYNC_MODES)
				.map(([mode, label]) => `<a href="${href}?sync=${mode}">${label}</a>`)
				.join(' <span aria-hidden="true">·</span> ');

// The demo list of the site's landing page, from its root.
export const siteList = () =>
	demos
		.map(({ dir, emoji, title, blurb, story, sources, sync }) => {
			const links =
				sources.length === 0
					? `<a href="${DEMO_SOURCE}${dir}">demos/${escapeHtml(dir)}</a>`
					: sources.map((s) => `<a href="${SOURCE}${s}">${escapeHtml(s)}</a>`).join(" ");
			const storybook =
				story === null
					? ""
					: `<a href="${storyHref(story)}">Storybook</a> <span aria-hidden="true">·</span> `;
			return `<li>
	<a class="demo-title" href="./demos/${dir}/"><span aria-hidden="true">${emoji}</span> ${escapeHtml(title)} <span class="arrow">↗</span></a>
	<p>${escapeHtml(blurb)}</p>
	<p class="demo-links">${storybook}Source: ${links}</p>
	<p class="demo-links">Sync: ${syncLinks(`./demos/${dir}/`, sync)}</p>
</li>`;
		})
		.join("\n");

// The demo index, from the demos folder.
export const indexList = () =>
	demos
		.map(
			({ dir, title, blurb, sync }) =>
				`<div class="demo-card"><a href="./${dir}/"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(blurb)}</p></a><p class="demo-sync">Sync: ${syncLinks(`./${dir}/`, sync)}</p></div>`,
		)
		.join("\n");
