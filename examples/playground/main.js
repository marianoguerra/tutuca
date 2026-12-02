// The playground as a page of its own: one playground, and a list to pick which example of
// the tour it shows. Which one is in the address, after the #, so a link opens it.
import "./boot.js";
import { pickExample } from "./tour.js";

const playground = document.querySelector("tutuca-playground");
await pickExample(document.getElementById("example"), (name) =>
	playground.load(`../tour/${name}.js`),
);
