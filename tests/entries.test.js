// The entries of the bundles (entries/, which scripts/dist.js bundles into dist/): that each
// names every module it is of, that a name is the module's it should be, and what is in each.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as core from "../entries/tutuca.core.js";
import * as dev from "../entries/tutuca.dev.js";
import * as effect from "../entries/tutuca.effect.js";
import * as full from "../entries/tutuca.full.js";
import * as lint from "../entries/tutuca.lint.js";
import * as playground from "../entries/tutuca.playground.js";
import * as testing from "../entries/tutuca.test.js";
import * as tui from "../entries/tutuca.tui.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// The modules of folders (or the one a path to a file names), in order: all but those left out.
const filesIn = (path) =>
	path.endsWith(".js")
		? [path]
		: readdirSync(join(root, path))
				.filter((name) => name.endsWith(".js"))
				.map((name) => `${path}/${name}`);
const modulesIn = (paths, without = []) =>
	paths.flatMap(filesIn).filter((name) => !without.includes(name));

// What an entry should export of modules: each name, from the last module that has it.
const expectedOf = async (modules) => {
	const expected = new Map();
	for (const module of modules)
		for (const [exported, value] of Object.entries(await import(join(root, module))))
			expected.set(exported, { value, module });
	return expected;
};

const assertExports = async (entry, entryName, modules) => {
	const expected = await expectedOf(modules);
	for (const [name, { value, module }] of expected) {
		assert.ok(name in entry, `${entryName} doesn't export ${name}, which ${module} has`);
		assert.equal(entry[name], value, `${entryName}'s ${name} isn't ${module}'s`);
	}
	const extra = Object.keys(entry).filter((name) => !expected.has(name));
	assert.deepEqual(extra, [], `${entryName} exports what none of its modules has`);
};

// What an app is looked at with while it is made.
const DEV = ["src/extra/checks.js", "src/extra/check-cache.js", "src/extra/path-tree.js"];
const LINT = ["src/extra/lint-spec.js", "src/extra/lint.js"];
// What lint reads with, of no use to whoever runs it: no entry exports it.
const LINT_READS = ["src/extra/lint-source.js", "src/extra/lint-types.js"];
// What an app is tested with.
const TEST = [
	"src/extra/choice.js",
	"src/extra/driver.js",
	"src/extra/environment.js",
	"src/extra/explore.js",
	"src/extra/moves.js",
	"src/extra/story-acts.js",
	"src/extra/story-rules.js",
	"src/extra/story.js",
	"src/extra/seeded.js",
	"src/extra/values.js",
	"src/extra/vocabulary.js",
	"src/util/find.js",
	"src/porcelain/story.js",
];
// What is of use only with the DOM's target, which it imports.
const OF_THE_DOM = ["src/extra/lowering.js", "src/porcelain/app.js"];
// What the DOM's target stands on, and the full exports with it: a drag on a page.
const DRAG = "src/target/drag.js";
// What an app runs with: every other module of the folders. A later folder's name is over an
// earlier one's: an extra's over a module's.
const REST = modulesIn(
	["src/util", "src/extra", "src/porcelain"],
	[...DEV, ...LINT, ...LINT_READS, ...TEST],
);
// The markdown target: it takes no input, so it is in both, beside the one that does.
const MD = "src/target/md.js";
// What a target, or lint, stands on and no entry exports.
const STOOD_ON = [...LINT_READS, "src/target/vdom.js", "src/target/cells.js"];

test("the core exports every name of every module and of the DOM target, and no other", async () => {
	await assertExports(core, "entries/tutuca.core.js", modulesIn(["src", "src/target/dom.js"]));
});

test("the full exports the core's and what an app runs with, an extra's over a module's", async () => {
	const modules = modulesIn(["src", "src/target/dom.js", DRAG, MD, ...REST]);
	await assertExports(full, "entries/tutuca.full.js", modules);
});

test("the playground exports every name of every module of src/bench/ and src/playground/, and no other", async () => {
	const modules = modulesIn(["src/bench", "src/playground"]);
	await assertExports(playground, "entries/tutuca.playground.js", modules);
});

test("the effect one exports every name of every module of src/effect/, and no other", async () => {
	await assertExports(effect, "entries/tutuca.effect.js", modulesIn(["src/effect"]));
});

test("the tui exports what the full does, of the terminal's target instead of the DOM's", async () => {
	const modules = modulesIn(["src", "src/target/tui.js", MD, ...REST], OF_THE_DOM);
	await assertExports(tui, "entries/tutuca.tui.js", modules);
});

test("dev, lint and test export what an app is looked at, linted and tested with", async () => {
	await assertExports(dev, "entries/tutuca.dev.js", DEV);
	await assertExports(lint, "entries/tutuca.lint.js", LINT);
	await assertExports(testing, "entries/tutuca.test.js", TEST);
});

test("every module of src/ is exported by an entry, but what a target or lint stands on", () => {
	const exported = new Set([
		...modulesIn(["src", "src/target/dom.js", "src/target/tui.js", DRAG, MD, ...REST]),
		...[...DEV, ...LINT, ...TEST],
		...modulesIn(["src/bench", "src/playground", "src/effect"]),
	]);
	const all = readdirSync(join(root, "src"), { recursive: true })
		.filter((name) => name.endsWith(".js"))
		.map((name) => `src/${name.split("\\").join("/")}`);
	const left = all.filter((module) => !exported.has(module) && !STOOD_ON.includes(module));
	assert.deepEqual(left.sort(), [], "no entry exports these");
});

// The modules a bundle has in it, its own and those of the chunks it imports, exported or not:
// scripts/dist.js writes them down.
const bundled = JSON.parse(readFileSync(join(root, "dist", "modules.json"), "utf8"));
const targetsIn = (bundle) =>
	bundled[bundle].filter((module) => module.startsWith("src/target/")).sort();
const has = (bundle, modules) => modules.filter((module) => bundled[bundle].includes(module));

test("a bundle has one target that takes input in it, what it stands on, and markdown's", () => {
	const ofTheDom = ["src/target/dom.js", "src/target/drag.js", "src/target/vdom.js"];
	assert.deepEqual(targetsIn("tutuca.core"), ofTheDom);
	assert.deepEqual(targetsIn("tutuca.full"), [...ofTheDom, MD].sort());
	assert.deepEqual(targetsIn("tutuca.tui"), [
		"src/target/cells.js",
		"src/target/md.js",
		"src/target/tui.js",
	]);
	for (const bundle of ["tutuca.dev", "tutuca.lint"])
		assert.deepEqual(targetsIn(bundle), [], `${bundle} has a target in it`);
	// A story writes down what a drop carries, a `Drag`: the core's, and no target.
	assert.deepEqual(targetsIn("tutuca.test"), []);
	// A playground shows on a page: its target is the DOM's, from the chunk the full one has.
	assert.deepEqual(targetsIn("tutuca.playground"), ofTheDom);
	// So does an app written with Effect, which porcelain/app makes.
	assert.deepEqual(targetsIn("tutuca.effect"), ofTheDom);
});

test("what an app runs with has nothing it is looked at, linted or tested with", () => {
	for (const bundle of ["tutuca.core", "tutuca.full", "tutuca.tui", "tutuca.effect"])
		assert.deepEqual(
			has(bundle, [...DEV, ...LINT, ...LINT_READS, ...TEST]),
			[],
			`${bundle} has these in it`,
		);
});

test("the core has no utility, extra, porcelain, bench or playground in it", () => {
	const others = bundled["tutuca.core"].filter((module) =>
		/^src\/(util|extra|porcelain|bench|playground)\//.test(module),
	);
	assert.deepEqual(others, []);
});

test("only the playground's bundle has the bench and the playground in it", () => {
	for (const bundle of Object.keys(bundled).filter((name) => name !== "tutuca.playground"))
		assert.deepEqual(
			bundled[bundle].filter((module) => /^src\/(bench|playground)\//.test(module)),
			[],
			`${bundle} has the playground in it`,
		);
});

// What whoever installs the package imports: every path its `exports` names is a file (those
// of dist/ once scripts/dist.js has run, as it has before the tests), and each bundle has its
// path, the full one the package's own.
test("package.json exports each bundle by its name, and every path it names is there", () => {
	const { exports: paths } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	const names = ["core", "full", "tui", "dev", "lint", "test", "playground", "effect"];
	for (const name of names)
		assert.equal(paths[name === "full" ? "." : `./${name}`], `./dist/tutuca.${name}.js`);
	for (const path of Object.values(paths))
		assert.ok(existsSync(join(root, path.replace("/*", ""))), `${path} isn't there`);
});

// The types of a bundle (dist/tutuca.<name>.d.ts, which scripts/dist.js writes from its entry
// and the .d.ts of each module it names): every name the entry exports is in them, from the
// module the entry has it of. What tsc makes of them is said by tests/usage-bundles.test.ts.
test("each bundle has its types beside it, which name every export of its entry", async () => {
	const entries = { core, dev, effect, full, lint, playground, test: testing, tui };
	for (const [name, entry] of Object.entries(entries)) {
		const types = readFileSync(join(root, "dist", `tutuca.${name}.d.ts`), "utf8");
		const typed = new Map();
		for (const [, names, module] of types.matchAll(/^export \{([^}]+)\} from "\.\.\/(.+)";/gm))
			for (const exported of names
				.split(",")
				.map((each) => each.trim())
				.filter(Boolean))
				typed.set(exported, module);
		for (const [exported, value] of Object.entries(entry)) {
			const module = typed.get(exported);
			assert.ok(module !== undefined, `tutuca.${name}.d.ts doesn't have ${exported}`);
			const from = await import(join(root, module));
			assert.equal(from[exported], value, `tutuca.${name}.d.ts has ${exported} of ${module}`);
		}
		assert.ok(existsSync(join(root, "dist", `tutuca.${name}.min.d.ts`)));
	}
});

// A minified bundle renames classes: what reads a class's name finds another, and two may be
// named alike. Each loads, and a story is written with the names it says, as unminified.
test("every minified bundle loads, and writes a story as the unminified one does", async () => {
	for (const name of ["core", "full", "tui", "dev", "lint", "test", "playground", "effect"])
		await import(join(root, "dist", `tutuca.${name}.min.js`));
	const said = async (file) => {
		const { VOCABULARY, NamedStart, byText, shows, Story } = await import(join(root, "dist", file));
		const start = new NamedStart("one");
		return VOCABULARY.said(new Story("shows", { start, acts: [shows(byText("1"))] }));
	};
	assert.deepEqual(await said("tutuca.test.min.js"), await said("tutuca.test.js"));
});
