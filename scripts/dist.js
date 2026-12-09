// Bundles src/ into ES modules, for a page (or a terminal) that loads Tutuca from a CDN or a
// file, each readable and minified (.min.js), immer (from deps/) included. What two of them have
// is in a chunk both import (dist/chunks/), so that any of them are loaded together and there is
// one copy of every module: a bundle is its file and the chunks beside it.
//
// - dist/tutuca.core.js: every module of src/, and the DOM target (target/dom) with what it
//   stands on.
// - dist/tutuca.full.js: those, and the modules of src/util/, src/extra/ and src/porcelain/ an
//   app runs with, and the markdown target (target/md), which takes no input. A name an extra
//   has that a module has too is the extra's (`StringType`: extra/schema's, the complete one).
//   Inside, each module still uses what it imports.
// - dist/tutuca.tui.js: the full one with the terminal's target (target/tui) instead of the
//   DOM's, and without what is of use only with the DOM's.
// - dist/tutuca.dev.js, dist/tutuca.lint.js, dist/tutuca.test.js: what an app is looked at,
//   linted and tested with, loaded beside one of the two above.
// - dist/tutuca.playground.js: a page that shows an app and its source (src/playground/),
//   loaded beside the full one.
// - dist/tutuca.effect.js: components written with Effect's schemas and asks answered by
//   Effect services (src/effect/), loaded beside the full one. Effect isn't in it: it imports
//   "effect", which the page provides (an import map, or a bundler).
//
// What each exports is said in entries/, one file each (tutuca.<name>.js; modules.js and app.js
// are what several of them share); what is in a bundle is what its entry
// exports and whatever that imports. src/ has no entry, as nothing in it is the whole.
// dist/modules.json says which modules of src/ each ended up with (tests/entries.test.js reads
// it).
//
// Each has its types beside it (dist/tutuca.<name>.d.ts, and a .min.d.ts that is the same):
// the names its entry exports, each from the .d.ts of the module of src/ it is of. The types
// are of src/, then, and the package has both.
//
// And one more that isn't Tutuca: dist/automerge.js, Automerge and automerge-repo with what
// examples/sync uses of it, for the examples that sync through a document. extra/sync-automerge
// is given Automerge; none of the bundles above has it. And dist/codemirror.js, the editor the
// examples give a playground (examples/playground), which is given its editor and has none.
// And dist/effect.js, Effect for the examples written with it, which a page names "effect" in
// an import map. And dist/margaui.js with dist/margaui-light.css, the components and the theme
// the margaui examples' pages load. And dist/fonts/, Geist and Geist Mono, the faces every page
// of the site is set in (examples/site.css). All are written from node_modules each time: nothing
// of them is kept in the repository. Every build is independent of the others: they run at once.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

// The repository's root, wherever this is run from.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const banner = `/*! ${pkg.name} ${pkg.version} (includes immer, see deps/immer.js), ${pkg.license}. Bundled by scripts/dist.js. */`;

const bundles = ["core", "full", "tui", "dev", "lint", "test", "playground", "effect"].map(
	(name) => `tutuca.${name}`,
);

// The modules of src/ an output has: its own, and those of every chunk it imports.
const modulesOf = (outputs, file, seen = new Set()) => {
	if (seen.has(file)) return [];
	seen.add(file);
	const { inputs, imports } = outputs[file];
	return [
		...Object.keys(inputs).filter((path) => path.startsWith("src/")),
		...imports.flatMap(({ path }) => (path in outputs ? modulesOf(outputs, path, seen) : [])),
	];
};

// The chunks of a build that is gone are nobody's.
rmSync("dist/chunks", { recursive: true, force: true });

const versionOf = (name) =>
	JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8")).version;

const buildTutuca = async (minify) => {
	const suffix = minify ? ".min" : "";
	const { metafile } = await esbuild.build({
		entryPoints: bundles.map((name) => ({ in: `entries/${name}.js`, out: `${name}${suffix}` })),
		outdir: "dist",
		chunkNames: `chunks/[name]-[hash]${suffix}`,
		bundle: true,
		// Effect is the page's own: the schemas and layers it writes are made with the one it loads.
		external: ["effect"],
		splitting: true,
		format: "esm",
		platform: "browser",
		target: "es2022",
		charset: "utf8",
		minify,
		sourcemap: minify,
		legalComments: "none",
		banner: { js: banner },
		metafile: true,
		logLevel: "warning",
	});
	const modules = {};
	for (const name of bundles) {
		const outfile = `dist/${name}${suffix}.js`;
		modules[name] = modulesOf(metafile.outputs, outfile).sort();
		console.log(`${outfile}: ${modules[name].length} modules`);
	}
	if (!minify) writeFileSync("dist/modules.json", `${JSON.stringify(modules, null, "\t")}\n`);
};

// The lines of an entry, with those of the entries it names in their place (./modules.js,
// ./app.js), and without its comments: `export … from "../src/<module>.js"` and nothing else.
const exportsOf = (name) =>
	readFileSync(`entries/${name}.js`, "utf8")
		.replace(/^\/\/.*\n/gm, "")
		.replace(/^export \* from "\.\/(.+)\.js";\n/gm, (_, shared) => exportsOf(shared));

// What a module's .d.ts exports, each name with whether it is a value (a class, a const, a
// function) or only a type. Every export of src/ is one declaration that starts its line.
const DECLARED =
	/^export (?:declare (?:abstract )?(class|const|function)|type|interface) ([\w$]+)/gm;
const declaredBy = (module) => {
	const names = new Map();
	const text = readFileSync(module.replace(/\.js$/, ".d.ts"), "utf8");
	for (const [, value, name] of text.matchAll(DECLARED))
		names.set(name, names.get(name) === true || value !== undefined);
	return names;
};

// The types of a bundle: each module its entry names, with the names the bundle has of it. They
// are said one by one, as `export *` can't be: a .d.ts has types the .js has not, and two
// modules may each have one of a name. Whose a name is:
// - the module's the entry says it by name of (an extra's over a module's);
// - or the only module's that has it;
// - or, of several, the only one's whose it is a value: that is the one the bundle exports.
// A type several modules have, and none as a value, is nobody's, as a name two `export *` have
// is: it is left out, and said at the top, to be imported from the module that has it.
const typesOf = (name) => {
	const entry = exportsOf(name);
	const modules = [
		...new Set([...entry.matchAll(/from "\.\.\/(src\/.+\.js)"/g)].map(([, m]) => m)),
	];
	const said = new Map();
	for (const [, names, module] of entry.matchAll(/^export \{([^}]+)\} from "\.\.\/(.+)";/gm))
		for (const exported of names
			.split(",")
			.map((each) => each.trim())
			.filter(Boolean))
			said.set(exported, module);
	const declared = new Map(modules.map((module) => [module, declaredBy(module)]));
	const having = new Map();
	for (const [module, names] of declared)
		for (const exported of names.keys())
			having.set(exported, [...(having.get(exported) ?? []), module]);
	const owned = new Map(modules.map((module) => [module, []]));
	const left = [];
	for (const [exported, among] of [...having].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const values = among.filter((module) => declared.get(module).get(exported));
		const owner =
			said.get(exported) ??
			(among.length === 1 ? among[0] : values.length === 1 ? values[0] : null);
		if (owner === null) left.push(`//   ${exported}: ${among.join(", ")}`);
		else owned.get(owner).push(exported);
	}
	return [
		`// The types of dist/${name}.js: what entries/${name}.js exports, from each module's .d.ts.`,
		"// Written by scripts/dist.js.",
		...(left.length === 0
			? []
			: [
					"// Left out, as several modules have a type of the name: import it from the one meant",
					'// (`import type { … } from "tutuca/src/<module>.js"`).',
					...left,
				]),
		...modules
			.filter((module) => owned.get(module).length > 0)
			.map((module) => `export {\n\t${owned.get(module).join(",\n\t")},\n} from "../${module}";`),
		"",
	].join("\n");
};

const writeTypes = () => {
	mkdirSync("dist", { recursive: true });
	for (const name of bundles) {
		writeFileSync(`dist/${name}.d.ts`, typesOf(name));
		writeFileSync(`dist/${name}.min.d.ts`, `export * from "./${name}.js";\n`);
	}
	console.log(`dist/tutuca.*.d.ts: the types of ${bundles.length} bundles`);
};

// Automerge for the examples: one copy, which automerge-repo's documents are made with and the
// engine is given. Its wasm is inlined (the base64 entry), so a page needs no loader.
const buildAutomerge = async () => {
	await esbuild.build({
		stdin: {
			contents: [
				'export * from "@automerge/automerge";',
				'export { isValidAutomergeUrl, Repo } from "@automerge/automerge-repo";',
				'export { BroadcastChannelNetworkAdapter } from "@automerge/automerge-repo-network-broadcastchannel";',
				'export { BrowserWebSocketClientAdapter } from "@automerge/automerge-repo-network-websocket";',
				'export { IndexedDBStorageAdapter } from "@automerge/automerge-repo-storage-indexeddb";',
			].join("\n"),
			resolveDir: ".",
			sourcefile: "automerge-entry.js",
		},
		outfile: "dist/automerge.js",
		bundle: true,
		format: "esm",
		platform: "browser",
		target: "es2022",
		minify: true,
		legalComments: "none",
		banner: {
			js: `/*! @automerge/automerge ${versionOf("@automerge/automerge")}, @automerge/automerge-repo ${versionOf("@automerge/automerge-repo")} (MIT, Ink & Switch and the Automerge contributors), for the examples. Bundled by scripts/dist.js. */`,
		},
		plugins: [
			{
				name: "automerge-base64",
				setup(build) {
					build.onResolve({ filter: /^@automerge\/automerge$/ }, () => ({
						path: `${process.cwd()}/node_modules/@automerge/automerge/dist/mjs/entrypoints/fullfat_base64.js`,
					}));
				},
			},
		],
		logLevel: "warning",
	});
	console.log("dist/automerge.js: for the examples");
};

// CodeMirror for the playground of the examples: one copy of each package, so that the state
// an extension is made with is the one the view reads.
const buildCodemirror = async () => {
	await esbuild.build({
		stdin: {
			contents: [
				'export { basicSetup, EditorView } from "codemirror";',
				'export { Compartment, EditorState } from "@codemirror/state";',
				'export { keymap } from "@codemirror/view";',
				'export { indentWithTab } from "@codemirror/commands";',
				'export { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";',
				'export { tags } from "@lezer/highlight";',
				'export { javascript } from "@codemirror/lang-javascript";',
			].join("\n"),
			resolveDir: ".",
			sourcefile: "codemirror-entry.js",
		},
		outfile: "dist/codemirror.js",
		bundle: true,
		format: "esm",
		platform: "browser",
		target: "es2022",
		minify: true,
		legalComments: "none",
		banner: {
			js: `/*! codemirror ${versionOf("codemirror")}, @codemirror/lang-javascript ${versionOf("@codemirror/lang-javascript")} (MIT, Marijn Haverbeke and others), for the examples. Bundled by scripts/dist.js. */`,
		},
		logLevel: "warning",
	});
	console.log("dist/codemirror.js: for the examples");
};

// Effect for the examples written with it: what dist/tutuca.effect.js imports as "effect", and
// what an example writes its schemas and layers with. One copy, which a page names in an import
// map (`{ "imports": { "effect": "./dist/effect.js" } }`), so that both are made with the same.
const buildEffect = async () => {
	await esbuild.build({
		stdin: {
			contents:
				'export { Cause, Context, Effect, Exit, Layer, ManagedRuntime, Option, Schema, SchemaAST } from "effect";',
			resolveDir: ".",
			sourcefile: "effect-entry.js",
		},
		outfile: "dist/effect.js",
		bundle: true,
		format: "esm",
		platform: "browser",
		target: "es2022",
		minify: true,
		legalComments: "none",
		banner: {
			js: `/*! effect ${versionOf("effect")} (MIT, Effectful Technologies Inc and the Effect contributors), for the examples. Bundled by scripts/dist.js. */`,
		},
		logLevel: "warning",
	});
	console.log("dist/effect.js: for the examples");
};

// margaui for the examples that show with it: its one file, and the theme they use.
const copyMargaui = () => {
	mkdirSync("dist", { recursive: true });
	copyFileSync("node_modules/margaui/dist/margaui.min.js", "dist/margaui.js");
	copyFileSync("node_modules/margaui/dist/themes/light.css", "dist/margaui-light.css");
	console.log(
		`dist/margaui.js, dist/margaui-light.css: margaui ${versionOf("margaui")}, for the examples`,
	);
};

// Geist and Geist Mono for the pages of the site, as variable fonts: the latin subsets, and
// their license (SIL OFL 1.1) beside them.
const copyFonts = () => {
	mkdirSync("dist/fonts", { recursive: true });
	const from = "node_modules/@fontsource-variable";
	const files = [
		["geist", "geist-latin-wght-normal.woff2"],
		["geist", "geist-latin-wght-italic.woff2"],
		["geist-mono", "geist-mono-latin-wght-normal.woff2"],
	];
	for (const [pkg, file] of files)
		copyFileSync(`${from}/${pkg}/files/${file}`, `dist/fonts/${file}`);
	copyFileSync(`${from}/geist/LICENSE`, "dist/fonts/LICENSE");
	console.log(`dist/fonts/: Geist ${versionOf("@fontsource-variable/geist")}, for the site`);
};

await Promise.all([
	buildTutuca(false),
	buildTutuca(true),
	buildAutomerge(),
	buildCodemirror(),
	buildEffect(),
	copyMargaui(),
	copyFonts(),
	writeTypes(),
]);
