// The counters with margaui: as ../counters/main.js, and one thing more, which ./page.js does
// for every page styled this way: the css of the class names the views use is made by margaui
// before anything is shown.
import { makeRoot, makeScope } from "../counters/counters.js";
import { styledPage } from "./page.js";
import { defineViews } from "./views.js";

// Kept and shared as the page's ?sync= says (examples/sync).
const scope = makeScope();
await styledPage({
	key: "tutuca-margaui",
	scope,
	make: () => makeRoot(scope),
	views: defineViews,
});
