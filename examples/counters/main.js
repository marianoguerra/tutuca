// The list of counters in a page: a host, a DOM target, and the three lines that join them.
import { DomTarget, Host, IdentityCache, MemoLowering } from "../../dist/tutuca.full.js";
import { pageSync } from "../sync/sync.js";
import { defineViews, makeRoot, makeScope } from "./counters.js";

// Kept and shared as the page's ?sync= says (examples/sync): with none, nothing is.
const scope = makeScope();
const synced = await pageSync(window, {
	key: "tutuca-counters",
	scope,
	make: () => makeRoot(scope),
});
const host = new Host(synced.root, { requestTurn: (run) => setTimeout(run, 0), budget: 16 });
synced.attach(host);
const target = new DomTarget(document.getElementById("app"));
// What didn't change is kept from one display to the next: leave these two out to keep nothing.
target.cache = new IdentityCache();
target.lowering = new MemoLowering();
defineViews(target);

// Show the root now, and again after each turn.
target.render(host.root);
host.afterTurn((root) => target.render(root));

// An event on the page arrives as a message at a path, delivered and shown at once. What it
// caused (a counter's "remove" going up to the list) runs in the turn that follows.
target.onMessage = (path, message) => host.arrive(path, message);

// To look around from the console.
globalThis.host = host;
globalThis.target = target;
