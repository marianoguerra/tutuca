// The drawing in a page: a host and a target joined, with the css margaui makes for the class
// names the views use (../margaui/page.js), and what is outside the component tree: who saves
// a file.
import { styledPage } from "../margaui/page.js";
import { defineDrawingViews, makeHouse, makeScope } from "./drawing.js";

// Saving is the page's: the text becomes a file the browser downloads.
const save = ({ name, text, type }) => {
	const url = URL.createObjectURL(new Blob([text], { type }));
	const link = Object.assign(document.createElement("a"), { href: url, download: name });
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
	return name;
};

// Kept and shared as the page's ?sync= says (examples/sync): the shapes are everyone's, the
// tool and the colors this person's.
const scope = makeScope(save);
await styledPage({
	key: "tutuca-drawing",
	scope,
	make: () => makeHouse(scope),
	views: defineDrawingViews,
});
