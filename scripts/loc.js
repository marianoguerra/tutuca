// Lines per kind of module: src/'s own are the modules, each folder of it its own kind, with
// the types beside them (.d.ts), and the docs and the tests named for them. A doc or a test
// named for no module (docs/types.md, tests/imports.test.js, tests/usage.test.ts) is about the
// whole repository: it is counted in a row of its own. Prints a table, the largest first.
import { globSync, readFileSync } from "node:fs";
import { basename, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The repository's root, wherever this is run from.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const linesOf = (file) => {
	const lines = readFileSync(file, "utf8").split("\n");
	if (lines.at(-1) === "") lines.pop();
	return lines;
};
const isCode = (line) => line.trim() !== "" && !line.trim().startsWith("//");
// A path as "/" separates it, on any system.
const slashed = (file) => file.split(sep).join("/");

// The kind a module is of, by where its file is: "modules", or the folder's name. Its name is
// what its docs and tests are named: "record", "extra-to-html".
const kindOf = (file) => {
	const parts = file.split("/");
	return parts.length === 2 ? "modules" : parts[1];
};
const nameOf = (file) =>
	file
		.replace(/^src\//, "")
		.replace(/\.js$/, "")
		.replaceAll("/", "-");

const WHOLE = "repository";
const rows = {};
const rowOf = (kind) => {
	rows[kind] ??= { files: 0, lines: 0, code: 0, types: 0, docs: 0, tests: 0 };
	return rows[kind];
};
const kindByName = new Map();
for (const file of globSync("src/**/*.js").map(slashed)) {
	const kind = kindOf(file);
	kindByName.set(nameOf(file), kind);
	const row = rowOf(kind);
	const lines = linesOf(file);
	row.files += 1;
	row.lines += lines.length;
	row.code += lines.filter(isCode).length;
	row.types += linesOf(file.replace(/\.js$/, ".d.ts")).length;
}
// A doc or a test goes to the kind of the module it is named for, or to the repository's row.
const count = (pattern, column, nameOfFile) => {
	for (const file of globSync(pattern))
		rowOf(kindByName.get(nameOfFile(basename(file))) ?? WHOLE)[column] += linesOf(file).length;
};
count("docs/*.md", "docs", (name) => name.replace(/\.md$/, ""));
// A test of a module named otherwise, as tests/imports.test.js's TESTED_BY says.
const TEST_OF = { routes: "host" };
count("tests/*.test.*", "tests", (name) => {
	const named = name.replace(/\.test\.[jt]s$/, "");
	return TEST_OF[named] ?? named;
});

const COLUMNS = ["files", "lines", "code", "types", "docs", "tests"];
const sorted = Object.entries(rows).sort(([, a], [, b]) => b.lines - a.lines);
const total = (column) => sorted.reduce((sum, [, row]) => sum + row[column], 0);
const table = [
	["kind", ...COLUMNS],
	...sorted.map(([kind, row]) => [kind, ...COLUMNS.map((column) => row[column])]),
	["total", ...COLUMNS.map(total)],
].map((row) => row.map(String));
const widths = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)));
const cells = (row) =>
	`| ${row.map((cell, i) => (i === 0 ? cell.padEnd(widths[i]) : cell.padStart(widths[i]))).join(" | ")} |`;
const rule = `+${widths.map((width) => "-".repeat(width + 2)).join("+")}+`;

console.log(
	[
		rule,
		cells(table[0]),
		rule,
		...table.slice(1, -1).map(cells),
		rule,
		cells(table.at(-1)),
		rule,
	].join("\n"),
);
