// The cache benchmark (scripts/bench/cache.js) on jsdom, whose DOM is slower than a browser's:
// `node scripts/bench-cache.js [items] [updates]`. scripts/bench/cache.html runs it in a browser.
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { benchLines } from "./bench/cache.js";

const { document } = new JSDOM("<body></body>").window;
const lines = benchLines({
	items: Number(process.argv[2] ?? 500),
	updates: Number(process.argv[3] ?? 20),
	makeContainer: () => document.body.appendChild(document.createElement("div")),
});
console.log(lines.join("\n"));
