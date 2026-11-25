// The demo shell (demos/shell): the bar from demos.js, the tree drawer every demo gets, the
// inference check that offers the app an agent, ?agent putting it in one, and what every demo's
// root says about itself to agents.
import assert from "node:assert/strict";
import test from "node:test";
import { kanbanComponents } from "../../components/kanban/index.js";
import { sampleBoard } from "../../components/kanban/stories.js";
import { demos } from "../../demos/demos.js";
import { demo } from "../../demos/shell/index.js";
import { agentProblems, DISPLAY_META, dataProblems, hasAgentMeta } from "../../src/meta/index.js";
import { hasMeta, specOf } from "../../src/tutuca.js";
import { dom } from "../helpers.js";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
// The kanban demo through the shell, on a page at query, its agents' asks answered by asks.
const kanban = (query = "", asks = {}, { bare = false } = {}) => {
	const window = dom('<div id="app"></div>', { url: `http://localhost/demos/kanban/${query}` });
	if (bare) window.document.body.dataset.chrome = "none";
	const host = demo("kanban", {
		document: window.document,
		components: kanbanComponents,
		make: sampleBoard,
		askHandlers: { inferenceAvailable: () => false, models: () => [], ...asks },
	});
	const $ = (selector) => window.document.querySelector(selector);
	return { window, host, $ };
};

test("the demo bar is made from the demo's entry in demos.js, before the app", () => {
	const { $, window } = kanban();
	const entry = demos.find((d) => d.dir === "kanban");
	assert.equal($(".demo-bar h1").textContent, entry.title);
	assert.equal($(".demo-bar p").textContent, entry.blurb);
	// One line; Show more opens the rest (shown only where the line cuts it, which jsdom can't
	// measure).
	const more = $(".demo-more");
	more.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.ok($(".demo-about").classList.contains("demo-about-open"));
	assert.equal(more.textContent, "Show less");
	assert.equal(more.getAttribute("aria-expanded"), "true");
	assert.equal($(".demo-bar a").getAttribute("href"), "../");
	assert.ok($(".demo-bar .demo-bar-toggle"), "it collapses");
	assert.equal($('.sync-modes [aria-current="page"]').textContent, "off");
	assert.equal($("#app").previousElementSibling.className, "time-travel");
});

test("a demo that says sync: false has no sync links, and help says more than the blurb", () => {
	const window = dom('<div id="app"></div>', { url: "http://localhost/demos/skateboard/" });
	demo("skateboard", {
		document: window.document,
		components: kanbanComponents,
		make: sampleBoard,
		askHandlers: { inferenceAvailable: () => false },
	});
	assert.equal(window.document.querySelector(".sync-modes"), null);
	assert.ok(window.document.body.classList.contains("demo-fullscreen"));
	const drawing = dom('<div id="app"></div>', { url: "http://localhost/demos/drawing/" });
	demo("drawing", {
		document: drawing.document,
		components: kanbanComponents,
		make: sampleBoard,
		askHandlers: { inferenceAvailable: () => false },
	});
	assert.match(drawing.document.querySelector(".demo-bar p").textContent, /Keys: S R E L P/);
});

test("a bare page gets the tree and its agents, but no bar or time travel", () => {
	const { $ } = kanban("", {}, { bare: true });
	assert.equal($(".demo-bar"), null);
	assert.equal($(".time-travel"), null);
	assert.ok($(".trail-drawer"));
});

test("every demo gets the component tree in a drawer, read once it's opened", async () => {
	const { host, $, window } = kanban();
	assert.ok($(".trail-drawer-toggle"));
	assert.doesNotMatch($(".trail-drawer-tree").textContent, /Board/, "closed, it isn't read");
	$(".trail-drawer-toggle").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await settle();
	assert.match($(".trail-drawer-tree").textContent, /Board/);
	assert.ok(host.shell.trail.tree.root, "its own host");
	assert.match($(".trail-drawer-tree").textContent, /No inference server/);
});

test("with models to ask and an app that says agent meta, the bar offers it an agent", async () => {
	const none = kanban();
	await settle();
	assert.equal(none.$(".demo-agent"), null, "no server, no link");
	assert.equal(none.host.shell.inference, false);
	const some = kanban("", { inferenceAvailable: () => true });
	await settle();
	const link = some.$(".demo-agent a");
	assert.equal(link.getAttribute("href"), "?agent");
	assert.equal(link.getAttribute("aria-pressed"), "false");
});

test("?agent puts the app in an agent of its own, which the shell's sendApp reaches through", async () => {
	const { host, $ } = kanban("?agent");
	assert.equal(specOf(host.root).name, "Agent");
	assert.equal(specOf(host.root.target).name, "Board");
	assert.equal(host.shell.appTo, "target");
	host.shell.sendApp("add_column", ["Later"], { now: true });
	assert.ok(host.root.target.columns.some((c) => c.title === "Later"));
	assert.ok($('textarea[aria-label="Prompt"]'), "the agent's prompt, beside the board");
	await settle();
	const link = $(".demo-agent a");
	assert.equal(link.getAttribute("aria-pressed"), "true", "the link takes it out");
	assert.equal(link.getAttribute("href"), "/demos/kanban/");
});

// Each demo's root: its components and how the demo makes it.
const ROOTS = {
	todo: ["../../components/todo/index.js", "todoComponents", "TodoApp"],
	"thing-tracker": ["../../components/thing-tracker/index.js", "trackerComponents", "TrackerApp"],
	"json-schema": ["../../components/json-schema/studio.js", "studioComponents", "Studio"],
	drawing: ["../../components/drawing/index.js", "drawingComponents", "Drawing"],
	kanban: ["../../components/kanban/index.js", "kanbanComponents", "Board"],
	math: ["../../components/math/workbench.js", "workbenchComponents", "Workbench"],
	lang: ["../../components/lang/index.js", "langComponents", "Editor"],
	"tree-spec": ["../../components/tree-spec/index.js", "treeSpecComponents", "Explorer"],
	notes: ["../../components/notes/index.js", "notesComponents", "Notes"],
	skateboard: ["../../components/skateboard/index.js", "skateboardComponents", "Skateboard"],
};

test("every app demo's root says what it is and how an agent drives it", async () => {
	for (const [dir, [path, exported, name]] of Object.entries(ROOTS)) {
		assert.ok(
			demos.some((d) => d.dir === dir),
			`${dir} is a demo`,
		);
		const spec = (await import(path))[exported][name];
		assert.ok(hasMeta(spec, DISPLAY_META), `${name} says what it is`);
		assert.ok(hasAgentMeta(spec), `${name} says how an agent drives it`);
		// Its tools and summary are its own messages and queries (agentProblems checks them).
		assert.deepEqual(agentProblems(spec), [], name);
		assert.deepEqual(dataProblems(spec), [], name);
	}
});
