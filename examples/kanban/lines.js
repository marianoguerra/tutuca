// How much of the board is shared by every way of showing it, and how much is each one's own:
// node examples/kanban/lines.js. Lines of code (no blank lines, no comment lines), and all lines.
// Tests and stories aren't counted: they are the board's, not a way of showing it.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const PARTS = [
	{ name: "shared", files: ["kanban.js"], what: "components: state, messages, what each does" },
	{ name: "web", files: ["web-views.js", "main.js", "index.html"], what: "DOM views, page" },
	{ name: "terminal", files: ["tui-views.js", "tui.js"], what: "terminal views, start" },
	{ name: "gtk", files: ["gtk-views.js", "gtk.js"], what: "GTK views, window" },
	{ name: "gpui", files: ["gpui-views.js", "gpui-app.js", "gpui.js"], what: "GPUI views, window" },
];

// Lines of a file: all of them, and those that are code.
export const linesOf = (text) => {
	const lines = text.split("\n");
	if (lines.at(-1) === "") lines.pop();
	let inComment = false;
	let code = 0;
	for (const line of lines) {
		const trimmed = line.trim();
		if (inComment) inComment = !trimmed.includes("-->");
		else if (trimmed.startsWith("<!--")) inComment = !trimmed.includes("-->");
		else if (trimmed !== "" && !trimmed.startsWith("//")) code++;
	}
	return { all: lines.length, code };
};

const counted = PARTS.map((part) => {
	const lines = part.files.map((file) => linesOf(readFileSync(join(here, file), "utf8")));
	return {
		...part,
		code: lines.reduce((sum, { code }) => sum + code, 0),
		all: lines.reduce((sum, { all }) => sum + all, 0),
	};
});
const [shared, ...ways] = counted;
const pad = (value, width) => String(value).padStart(width);
const percent = (part, whole) => `${Math.round((100 * part) / whole)}%`;

console.log(`${"".padEnd(10)}${pad("code", 6)}${pad("all", 6)}   files`);
for (const part of counted)
	console.log(
		`${part.name.padEnd(10)}${pad(part.code, 6)}${pad(part.all, 6)}   ${part.files.join(", ")} (${part.what})`,
	);
console.log();
for (const way of ways) {
	const whole = shared.code + way.code;
	console.log(
		`${way.name.padEnd(10)}${pad(whole, 4)} lines of code: ${percent(shared.code, whole)} shared, ${percent(way.code, whole)} its own`,
	);
}
const everything = counted.reduce((sum, part) => sum + part.code, 0);
console.log(
	`all of them ${pad(everything, 4)} lines of code, ${shared.code} of them written once (${percent(shared.code, everything)})`,
);
