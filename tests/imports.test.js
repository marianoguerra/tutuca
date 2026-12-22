// Keeps the dependency graph true: what each module imports, and what README.md and the
// module's doc say it does.
//
// The rows are in the order the modules are introduced. A module (src/<name>.js) imports only
// the modules its row allows. Its tests (tests/<name>.test.js) may also use any module introduced
// before it, to build what they test with, and any extra (src/extra/).
//
// The table is about what runs: a module's types (src/<name>.d.ts) may name any module, and
// tests/declarations.test.js is what holds them to the module.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ALLOWED = {
	// What is held, and where.
	schema: [],
	record: ["immer"],
	path: [],
	// A tree, from a value.
	message: [],
	node: ["path", "message"],
	loop: [],
	view: ["node", "path", "message", "loop"],
	// Components.
	scope: [],
	handler: ["record"],
	ask: [],
	component: ["record", "schema", "scope", "ask"],
	// A tree of components, on a target.
	provide: ["component", "path", "record", "view"],
	target: ["node", "path", "provide", "view", "record"],
	// A message changes the root.
	deliver: ["component", "path", "record"],
	// Running: messages in turns, and what a handler asks for.
	state: [],
	"task-group": [],
	queue: [],
	tasks: ["ask", "deliver", "message", "path", "provide", "queue", "record", "task-group"],
	host: ["state", "queue", "task-group", "tasks", "deliver"],
	// Targets, in src/target/: each one, and what only it is made of. The DOM's: a page.
	"target/vdom": [],
	"target/drag": [],
	"target/dom": ["target", "node", "path", "message", "provide", "target/vdom", "target/drag"],
	// The terminal's: the cells it writes in.
	"target/cells": [],
	"target/tui": ["target", "node", "path", "message", "target/cells"],
	// Markdown's: an mdast tree, and its text.
	"target/md": ["target", "node"],
	// Utilities, in src/util/: what is built on the modules rather than being one of them.
	"util/walk": ["node", "view"],
	"util/margaui": ["util/walk", "view"],
	"util/find": ["node"],
	// Extras, in src/extra/: what a page may want, which no module needs.
	// A tree as HTML text, and the plainest target, which keeps it so.
	"extra/to-html": ["node", "target"],
	// Sync: the root kept the same as what is kept elsewhere.
	"extra/sync-ops": [],
	"extra/sync-plain": ["record", "schema", "extra/sync-ops"],
	"extra/sync-diff": ["record", "extra/sync-ops"],
	"extra/sync": ["extra/sync-plain", "extra/sync-diff"],
	"extra/sync-remote": ["extra/sync", "extra/sync-ops"],
	// The roots a root was, gone back and forth through as a change from elsewhere.
	"extra/history": ["extra/sync"],
	// Message arguments for what the event as plain data leaves out: the half of the element a
	// drop landed on, and what the DOM's own event and element say, which target/dom hands them.
	"extra/event-args": ["message", "view"],
	"extra/files": [],
	// The complete schema: schema's types again, each with more to say, and the ones it lacks.
	"extra/schema": ["schema"],
	// What comes from another version of the app, made to fit this one.
	"extra/sync-versions": [
		"component",
		"record",
		"schema",
		"extra/schema",
		"extra/sync",
		"extra/sync-ops",
		"extra/sync-plain",
	],
	"extra/sync-automerge": [
		"record",
		"extra/sync",
		"extra/sync-diff",
		"extra/sync-ops",
		"extra/sync-plain",
	],
	// What a component says about itself, and what it offers: said, read and checked.
	"extra/meta": ["record", "schema", "extra/schema"],
	// What a component needs from others, by name and by the shape it expects.
	"extra/uses": ["message", "view", "extra/schema"],
	"extra/component": [
		"component",
		"handler",
		"record",
		"tasks",
		"extra/schema",
		"extra/uses",
		"immer",
	],
	// What a spec says, read in one place.
	"extra/describe": ["extra/schema"],
	"extra/interface": ["component", "record", "extra/describe", "extra/schema"],
	"extra/checks": ["component", "path", "record", "schema", "extra/component"],
	// What is wrong in components and views, found without running them: what the text of a
	// function and the types of the fields say, a component against itself, and its views.
	"extra/lint-source": [],
	"extra/lint-types": ["path", "component"],
	"extra/lint-spec": [
		"path",
		"loop",
		"extra/schema",
		"extra/uses",
		"extra/component",
		"extra/lint-source",
		"extra/lint-types",
	],
	"extra/lint": [
		"message",
		"node",
		"view",
		"provide",
		"target",
		"util/walk",
		"util/margaui",
		"extra/event-args",
		"extra/files",
		"extra/schema",
		"extra/lint-types",
		"extra/lint-spec",
	],
	// The places a tree shows, as an outline.
	"extra/path-tree": ["component", "node", "path", "record"],
	// The complete host: what became of each task, to whoever listens.
	"extra/host": ["component", "deliver", "host", "queue", "task-group", "tasks", "extra/component"],
	// What a host is given to read the world with, the same every time: for tests.
	"extra/seeded": [],
	// What a run chose, as a list of numbers: tried at random, every way, and again.
	"extra/choice": ["extra/seeded"],
	// Values made from choices, as the components say what they take.
	"extra/values": ["extra/choice", "extra/component"],
	// Classes that go to plain data and back, and to components and back.
	"extra/vocabulary": [
		"component",
		"record",
		"schema",
		"extra/component",
		"extra/schema",
		"extra/sync-plain",
	],
	// What a run is shown on, as one level.
	"extra/environment": [],
	// A host and what it is given, joined for a test.
	"extra/driver": [
		"message",
		"node",
		"path",
		"record",
		"schema",
		"target",
		"tasks",
		"util/find",
		"extra/component",
		"extra/checks",
		"extra/environment",
		"extra/host",
		"extra/lint",
		"extra/seeded",
	],
	// What is done to something and what holds of it, what holds over a run, and stories, as
	// data: run in a test.
	"extra/story-acts": [
		"record",
		"path",
		"node",
		"util/find",
		"extra/sync-plain",
		"extra/host",
		"extra/vocabulary",
		"extra/driver",
	],
	"extra/story-rules": [
		"util/find",
		"extra/host",
		"extra/vocabulary",
		"extra/environment",
		"extra/story-acts",
	],
	"extra/story": [
		"path",
		"message",
		"target",
		"util/find",
		"extra/schema",
		"extra/vocabulary",
		"extra/environment",
		"extra/driver",
		"extra/story-acts",
		"extra/story-rules",
	],
	// What can be done next from where a driver is, chosen with choices.
	"extra/moves": [
		"record",
		"path",
		"message",
		"node",
		"util/find",
		"extra/schema",
		"extra/describe",
		"extra/vocabulary",
		"extra/story-acts",
		"extra/story",
	],
	// A book's rules, tried on runs nobody wrote: at random, and every way.
	"extra/explore": [
		"record",
		"extra/schema",
		"extra/host",
		"extra/choice",
		"extra/values",
		"extra/vocabulary",
		"extra/environment",
		"extra/story-acts",
		"extra/story-rules",
		"extra/story",
		"extra/moves",
	],
	// Trees kept from one render to the next, and a check that what is kept is right.
	"extra/tree-cache": ["record", "target"],
	"extra/check-cache": ["target"],
	// Vnodes kept too, so that the page is left alone where the tree is the one before.
	"extra/lowering": ["target/dom"],
	// Porcelain, in src/porcelain/: a shorter way to write what the modules and the extras
	// take, which adds no concept. Nothing outside it imports it.
	"porcelain/tags": ["message", "node", "view", "extra/event-args"],
	"porcelain/message": ["ask", "message", "schema", "extra/schema", "extra/uses"],
	"porcelain/uses": ["ask", "extra/uses", "porcelain/message"],
	"porcelain/path": ["path"],
	"porcelain/view": [
		"message",
		"path",
		"view",
		"provide",
		"target",
		"util/walk",
		"extra/event-args",
		"extra/files",
		"extra/uses",
		"porcelain/tags",
	],
	"porcelain/component": [
		"ask",
		"loop",
		"path",
		"schema",
		"extra/component",
		"extra/interface",
		"extra/schema",
		"extra/uses",
		"porcelain/message",
		"porcelain/uses",
		"porcelain/path",
		"porcelain/tags",
		"porcelain/view",
	],
	"porcelain/schema": ["extra/schema", "extra/component", "extra/interface"],
	"porcelain/app": [
		"ask",
		"record",
		"target",
		"target/dom",
		"extra/host",
		"extra/tree-cache",
		"extra/lowering",
		"porcelain/component",
	],
	"porcelain/story": [
		"schema",
		"path",
		"message",
		"target",
		"util/find",
		"extra/story-acts",
		"extra/story-rules",
		"extra/story",
		"extra/moves",
	],
	// The bench, in src/bench/: components that host an example live, with what is known of it
	// around it. It and the playground are the layers written as apps, so what is after
	// porcelain may import them.
	"bench/app-element": [],
	"bench/example": [
		"record",
		"component",
		"extra/environment",
		"extra/lint",
		"extra/sync-versions",
		"extra/to-html",
		"porcelain/app",
		"porcelain/component",
	],
	"bench/subject": [
		"record",
		"message",
		"deliver",
		"extra/to-html",
		"extra/environment",
		"extra/story-acts",
		"extra/story",
		"extra/explore",
		"porcelain/app",
		"porcelain/story",
		"bench/example",
	],
	"bench/ui": [
		"component",
		"porcelain/component",
		"porcelain/message",
		"porcelain/tags",
		"porcelain/schema",
	],
	"bench/element": [
		"extra/environment",
		"porcelain/app",
		"porcelain/message",
		"porcelain/path",
		"bench/app-element",
		"bench/example",
		"bench/subject",
		"bench/ui",
		"util/margaui",
	],
	// The playground, in src/playground/: a page that shows an example and its source: the
	// bench, and an editor beside it.
	"playground/sources": [],
	"playground/ui": ["porcelain/component", "porcelain/message", "porcelain/schema", "bench/ui"],
	"playground/element": [
		"porcelain/message",
		"porcelain/path",
		"bench/app-element",
		"bench/example",
		"bench/ui",
		"bench/element",
		"playground/sources",
		"playground/ui",
	],
	// Effect's schemas and services, over the porcelain: in src/effect/. It is the one layer
	// that imports something that isn't Tutuca's ("effect").
	"effect/schema": ["effect", "extra/component", "extra/interface", "extra/schema"],
	"effect/component": [
		"effect",
		"schema",
		"extra/schema",
		"extra/uses",
		"porcelain/component",
		"porcelain/message",
		"porcelain/uses",
		"effect/schema",
	],
	"effect/app": ["effect", "record", "porcelain/app"],
};
// What only tests may import, besides the modules introduced before theirs.
// And what the bench's tests put on a bench: an example of their own (tests/bench-jar.js).
const TEST_ONLY = ["jsdom", "@automerge/automerge", "./bench-jar.js"];
// Test files not named after the module they test.
const TESTED_BY = {
	routes: "host",
	"util-walk": "util/walk",
	"util-margaui": "util/margaui",
	"util-find": "util/find",
	"target-vdom": "target/vdom",
	"target-drag": "target/drag",
	"target-dom": "target/dom",
	"target-cells": "target/cells",
	"target-tui": "target/tui",
	"target-md": "target/md",
	"extra-to-html": "extra/to-html",
	"extra-sync-ops": "extra/sync-ops",
	"extra-sync-plain": "extra/sync-plain",
	"extra-sync-diff": "extra/sync-diff",
	"extra-sync": "extra/sync",
	"extra-sync-remote": "extra/sync-remote",
	"extra-sync-automerge": "extra/sync-automerge",
	"extra-sync-versions": "extra/sync-versions",
	"extra-history": "extra/history",
	"extra-event-args": "extra/event-args",
	"extra-files": "extra/files",
	"extra-schema": "extra/schema",
	"extra-meta": "extra/meta",
	"extra-component": "extra/component",
	"extra-uses": "extra/uses",
	"extra-describe": "extra/describe",
	"porcelain-uses": "porcelain/uses",
	"extra-interface": "extra/interface",
	"extra-checks": "extra/checks",
	"extra-lint-source": "extra/lint-source",
	"extra-lint-types": "extra/lint-types",
	"extra-lint-spec": "extra/lint-spec",
	"extra-lint": "extra/lint",
	"extra-path-tree": "extra/path-tree",
	"extra-host": "extra/host",
	"extra-seeded": "extra/seeded",
	"extra-choice": "extra/choice",
	"extra-values": "extra/values",
	"extra-vocabulary": "extra/vocabulary",
	"extra-environment": "extra/environment",
	"extra-driver": "extra/driver",
	"extra-story-acts": "extra/story-acts",
	"extra-story-rules": "extra/story-rules",
	"extra-story": "extra/story",
	"extra-moves": "extra/moves",
	"extra-explore": "extra/explore",
	"extra-tree-cache": "extra/tree-cache",
	"extra-check-cache": "extra/check-cache",
	"extra-lowering": "extra/lowering",
	"porcelain-tags": "porcelain/tags",
	"porcelain-component": "porcelain/component",
	"porcelain-path": "porcelain/path",
	"porcelain-message": "porcelain/message",
	"porcelain-view": "porcelain/view",
	"porcelain-schema": "porcelain/schema",
	"porcelain-app": "porcelain/app",
	"porcelain-story": "porcelain/story",
	"bench-app-element": "bench/app-element",
	"bench-example": "bench/example",
	"bench-subject": "bench/subject",
	"bench-ui": "bench/ui",
	"bench-element": "bench/element",
	"playground-sources": "playground/sources",
	"playground-ui": "playground/ui",
	"playground-element": "playground/element",
	"effect-schema": "effect/schema",
	"effect-component": "effect/component",
	"effect-app": "effect/app",
};

// Test files that are about every module, not one.
const ABOUT_ALL = ["imports.test.js", "declarations.test.js", "entries.test.js"];

// The folders of src/ that hold modules of their own: "<folder>/<name>".
const FOLDERS = ["target", "util", "extra", "porcelain", "bench", "playground", "effect"];

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "src");
const order = Object.keys(ALLOWED);
// Any test may use an extra: toHTML and TextTarget are the plainest way to look at a tree.
// And porcelain: it is how a view and a component are written short.
const EXTRAS = order.filter(
	(module) => module.startsWith("extra/") || module.startsWith("porcelain/"),
);

// What a specifier names: null for node's, "immer" for the vendored immer, a module's name, or
// the specifier itself when it is none of these. A module's file is "./<name>.js" from src/,
// "../<name>.js" from a folder of src/ (whose own are "./<name>.js", named "<folder>/<name>")
// and "../src/<name>.js" from tests/. from: "test", "src", or the folder.
const importedModule = (specifier, from) => {
	if (specifier.startsWith("node:")) return null;
	// From src/, and from a folder of it.
	if (specifier === "../deps/immer.js" || specifier === "../../deps/immer.js") return "immer";
	const name = `((?:(?:${FOLDERS.join("|")})/)?[a-z-]+)`;
	if (from === "test")
		return new RegExp(`^\\.\\./src/${name}\\.js$`).exec(specifier)?.[1] ?? specifier;
	if (FOLDERS.includes(from)) {
		const own = /^\.\/([a-z-]+)\.js$/.exec(specifier);
		if (own !== null) return `${from}/${own[1]}`;
		// A module of src/, or one of another of its folders.
		return new RegExp(`^\\.\\./${name}\\.js$`).exec(specifier)?.[1] ?? specifier;
	}
	return /^\.\/([a-z-]+)\.js$/.exec(specifier)?.[1] ?? specifier;
};

// What a file imports to run: `import type` and `export type` lines are left out.
const importsOf = (file) =>
	[
		...readFileSync(file, "utf8").matchAll(
			/^\s*(?:import|export)\b(?!\s+type\b)[^"']*\bfrom\s+["']([^"']+)["']/gm,
		),
	].map((match) => match[1]);

const testsOf = (module) =>
	readdirSync(here)
		.filter((name) => name.endsWith(".test.js") && !ABOUT_ALL.includes(name))
		.filter((name) => {
			const base = name.slice(0, -".test.js".length);
			return (TESTED_BY[base] ?? base) === module;
		});

test("every module has a row", () => {
	const namesIn = (dir, prefix) =>
		readdirSync(dir)
			.filter((name) => name.endsWith(".js"))
			.map((name) => prefix + name.slice(0, -".js".length));
	const modules = [
		...namesIn(src, ""),
		...FOLDERS.flatMap((folder) => namesIn(join(src, folder), `${folder}/`)),
	];
	assert.deepEqual(modules.sort(), [...order].sort());
});

test("porcelain has no name a module or an extra has", async () => {
	const names = async (module) => Object.keys(await import(join(src, `${module}.js`)));
	const taken = new Map();
	const before = order.slice(
		0,
		order.findIndex((name) => name.startsWith("porcelain/")),
	);
	for (const module of before) for (const name of await names(module)) taken.set(name, module);
	for (const module of order.filter((name) => name.startsWith("porcelain/")))
		for (const name of await names(module))
			assert.equal(taken.get(name), undefined, `${module}'s ${name} is also ${taken.get(name)}'s`);
});

test("every test file tests a module", () => {
	for (const name of readdirSync(here).filter((name) => name.endsWith(".test.js"))) {
		if (ABOUT_ALL.includes(name)) continue;
		const base = name.slice(0, -".test.js".length);
		assert.ok(order.includes(TESTED_BY[base] ?? base), `${name} names no module`);
	}
});

test("a module imports every module of its row: the table says no more than is so", () => {
	for (const [module, allowed] of Object.entries(ALLOWED)) {
		const folder = module.includes("/") ? module.split("/")[0] : "src";
		const imported = importsOf(join(src, `${module}.js`)).map((specifier) =>
			importedModule(specifier, folder),
		);
		for (const name of allowed)
			assert.ok(imported.includes(name), `${module} is allowed ${name}, which it doesn't import`);
	}
});

test("a module is allowed only modules introduced before it", () => {
	for (const [module, allowed] of Object.entries(ALLOWED))
		for (const name of allowed)
			assert.ok(
				name === "immer" || order.indexOf(name) < order.indexOf(module),
				`${module} is allowed ${name}, which comes after it`,
			);
});

for (const [module, allowed] of Object.entries(ALLOWED)) {
	const earlier = order.slice(0, order.indexOf(module));
	test(`${module} imports only ${allowed.join(", ") || "nothing"}`, () => {
		const files = [
			{ path: join(src, `${module}.js`), name: `src/${module}.js`, mayImport: allowed },
			...testsOf(module).map((name) => ({
				path: join(here, name),
				name: `tests/${name}`,
				mayImport: [module, ...allowed, ...earlier, ...EXTRAS, ...TEST_ONLY],
			})),
		];
		for (const { path, name, mayImport } of files)
			for (const specifier of importsOf(path)) {
				const folder = module.includes("/") ? module.split("/")[0] : "src";
				const from = path.startsWith(here) ? "test" : folder;
				const imported = importedModule(specifier, from);
				if (imported === null) continue;
				assert.ok(
					mayImport.includes(imported),
					`${name} imports ${specifier}; it may import only ${mayImport.join(", ") || "nothing"}`,
				);
			}
	});
}

// What is said of a module's imports elsewhere is held to its row: the Imports column of its row
// in README.md's Module reference, and the sentence of its doc that starts with "Imports".
const root = join(here, "..");
const sameAs = (said, allowed) => assert.deepEqual([...said].sort(), [...allowed].sort());

test("README.md's Module reference says of each module the imports of its row", () => {
	const rows = new Map();
	for (const line of readFileSync(join(root, "README.md"), "utf8").split("\n")) {
		const row = /^\| \[`([^`]+)`\]\(docs\/[^)]+\) \|.*\| ([^|]*) \|$/.exec(line);
		if (row === null) continue;
		const said = row[2].trim();
		rows.set(
			row[1],
			said === "none" ? [] : said.split(",").map((name) => name.trim().replace(/`/g, "")),
		);
	}
	assert.deepEqual([...rows.keys()].sort(), [...order].sort());
	for (const [module, allowed] of Object.entries(ALLOWED))
		assert.doesNotThrow(() => sameAs(rows.get(module), allowed), `README.md's row of ${module}`);
});

test("each module's doc says the imports of its row", () => {
	for (const [module, allowed] of Object.entries(ALLOWED)) {
		const name = `docs/${module.replace("/", "-")}.md`;
		const text = readFileSync(join(root, name), "utf8");
		const sentence = /(?:^|\s)Imports\b[^.]*\./.exec(text);
		assert.notEqual(sentence, null, `${name} has no sentence that starts with "Imports"`);
		// What is in brackets is why, not what; and after "nothing" comes no module it imports.
		const said = sentence[0].replace(/\([^)]*\)/g, "").replace(/\s+/g, " ");
		const names = /\bImports nothing\b/.test(said)
			? []
			: [...said.matchAll(/`([a-z/-]+)`|\b(immer)\b/g)].map((found) => found[1] ?? found[2]);
		assert.doesNotThrow(
			() => sameAs(names, allowed),
			`${name} says it imports ${names.join(", ")}`,
		);
	}
});
