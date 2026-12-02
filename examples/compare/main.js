// Each example of the tour three ways, side by side: written with the core alone
// (`<name>.core.js`), with the extras and the short syntax (`<name>.js`), and with Effect's
// schemas (`<name>.effect.js`). Which one is in the address, after the #, so a link opens it.
// Beside each way, the lines of its source that are code: not blank, and not a comment.
import "../playground/boot.js";
import { pickExample } from "../playground/tour.js";

// Each way, and the file of an example written that way.
const WAYS = {
	core: (name) => `../tour/${name}.core.js`,
	full: (name) => `../tour/${name}.js`,
	effect: (name) => `../tour/${name}.effect.js`,
};

const codeLines = (text) =>
	text.split("\n").filter((line) => line.trim() !== "" && !line.trim().startsWith("//")).length;

// The lines of the example a playground was given, read from the files it fetched: what is
// counted is what is shown, once the last example picked is.
const count = (way, playground) => {
	const said = document.querySelector(`.lines[data-way="${way}"]`);
	const { sources } = playground;
	const text = sources?.files.get(sources.entry) ?? null;
	said.textContent = text === null ? "" : `${codeLines(text)} lines`;
};

await pickExample(document.getElementById("example"), (name) =>
	Promise.all(
		Object.entries(WAYS).map(async ([way, fileOf]) => {
			const playground = document.querySelector(`tutuca-playground[data-way="${way}"]`);
			document.querySelector(`.lines[data-way="${way}"]`).textContent = "";
			await playground.load(fileOf(name));
			count(way, playground);
		}),
	),
);
