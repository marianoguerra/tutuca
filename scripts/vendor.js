// Bundles immer into deps/immer.js, so pages run without a bundler: src/record.js and
// src/extra/component.js import it by path. Bump immer in package.json, `npm install`, then `npm run vendor` (and the tests).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

// The repository's root, wherever this is run from.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const pkg = JSON.parse(readFileSync("node_modules/immer/package.json", "utf8"));
const title = `immer ${pkg.version} (${pkg.homepage?.replace(/#.*$/, "") ?? "https://github.com/immerjs/immer"})`;
const license = readFileSync("node_modules/immer/LICENSE", "utf8").trim();

// The development build keeps immer's readable errors and checks; esbuild drops the branches
// for production and the process.env reads a browser doesn't have.
const { outputFiles } = await esbuild.build({
	entryPoints: ["node_modules/immer/dist/immer.mjs"],
	define: { "process.env.NODE_ENV": '"development"' },
	bundle: true,
	format: "esm",
	platform: "browser",
	charset: "utf8",
	legalComments: "none",
	logLevel: "warning",
	write: false,
});

const header = [
	`/*! ${title}, vendored by scripts/vendor.js.`,
	" *",
	...license.split("\n").map((line) => ` * ${line}`.trimEnd()),
	" */",
].join("\n");
writeFileSync("deps/immer.js", `${header}\n${outputFiles[0].text}`);
console.log(`deps/immer.js: ${title}`);
