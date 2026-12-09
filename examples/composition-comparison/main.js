// Ty Overby's composition challenges, one at a time, beside their source. Which one is in the
// address, after the #, so a link opens it.
import "../playground/boot.js";
import { pickExample } from "../playground/tour.js";

const CHALLENGES = [
	["01-counter", "01 · A component"],
	["02-parallel", "02 · Parallel composition"],
	["03-sequential", "03 · Sequential composition"],
	["04-multiplicity", "04 · Multiplicity"],
];

const playground = document.querySelector("tutuca-playground");

await pickExample(
	document.getElementById("example"),
	(name) => playground.load(`./${name}.js`),
	CHALLENGES,
);
