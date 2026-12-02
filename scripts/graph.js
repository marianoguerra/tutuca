// The modules and what each imports, as a graph in dot: `node scripts/graph.js > graph.dot`,
// or `node scripts/graph.js extra/lint` for one module and everything it stands on. It is read
// from the imports in src/, which tests/imports.test.js holds its table to, and README.md to that.
import { globSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The repository's root, wherever this is run from.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

// A path as "/" separates it, on any system.
const slashed = (file) => file.split(sep).join("/");
const nameOf = (file) => slashed(relative("src", file)).replace(/\.js$/, "");
const importsOf = (file) =>
	[
		...readFileSync(file, "utf8").matchAll(
			/^\s*(?:import|export)\b[^"']*\bfrom\s+["']([^"']+)["']/gm,
		),
	]
		// A package ("effect") is no module of src/: only what is named by a path is.
		.filter((match) => match[1].startsWith("."))
		.map((match) => slashed(join(dirname(file), match[1])))
		.filter((imported) => imported.startsWith("src/"))
		.map(nameOf);

const graph = {};
for (const file of globSync("src/**/*.js").sort()) graph[nameOf(file)] = importsOf(file);

// A module and everything it stands on.
const under = (module, found = []) => {
	if (found.includes(module)) return found;
	found.push(module);
	for (const imported of graph[module] ?? []) under(imported, found);
	return found;
};
const [only] = process.argv.slice(2);
if (only !== undefined && graph[only] === undefined) {
	console.error(`No module named ${only}: one of ${Object.keys(graph).join(", ")}`);
	process.exit(1);
}
const shown = only === undefined ? Object.keys(graph) : under(only);

const kindOf = (module) => (module.includes("/") ? module.split("/")[0] : "modules");
const COLORS = {
	modules: "#dbeafe",
	target: "#dcfce7",
	util: "#fef9c3",
	extra: "#fce7f3",
	porcelain: "#ede9fe",
	playground: "#ffedd5",
	effect: "#cffafe",
};
// A folder of src/ with no color of its own yet is still a cluster, in grey.
const OTHER = "#f1f5f9";
const kinds = [...new Set([...Object.keys(COLORS), ...Object.keys(graph).map(kindOf)])];
const lines = [
	"digraph tutuca {",
	"\trankdir=BT;",
	'\tnode [shape=box, style=filled, fontname="sans-serif"];',
];
for (const kind of kinds) {
	const members = shown.filter((module) => kindOf(module) === kind);
	if (members.length === 0) continue;
	lines.push(`\tsubgraph "cluster_${kind}" {`, `\t\tlabel="${kind}";`, '\t\tcolor="#cbd5e1";');
	for (const module of members)
		lines.push(`\t\t"${module}" [fillcolor="${COLORS[kind] ?? OTHER}"];`);
	lines.push("\t}");
}
for (const module of shown)
	for (const imported of graph[module]) lines.push(`\t"${module}" -> "${imported}";`);
lines.push("}");
console.log(lines.join("\n"));
