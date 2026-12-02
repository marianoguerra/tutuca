import { Ask } from "../ask.js";
import { Host } from "../extra/host.js";
import { MemoLowering } from "../extra/lowering.js";
import { IdentityCache } from "../extra/tree-cache.js";
import { infoOf } from "../record.js";
import { DomTarget } from "../target/dom.js";
import { defineViews } from "./component.js";

// Who answers an ask, said to be given to `app`: `answer(SaveJar, async (args, { signal }) =>
// ...)`.
export class Answerer {
	constructor(ask, handler) {
		if (!(ask instanceof Ask)) throw new TypeError("answer takes an Ask and who answers it");
		this.ask = ask;
		this.handler = handler;
	}
}
export const answer = (ask, handler) => new Answerer(ask, handler);

// Says, in the scope a root was made in, who answers each ask: what `app` does with `asks`.
// It is `scope.registerAskHandler` for each, and no more: a scope further in may still say
// another. A root made in no scope has nowhere to say it, and it is refused.
export const registerAnswerers = (root, answerers) => {
	if (answerers.length === 0) return;
	const scope = infoOf(root)?.scope ?? null;
	if (scope === null)
		throw new Error("asks are answered in the scope the root was made in, and it was made in none");
	for (const { ask, handler } of answerers) scope.registerAskHandler(ask, handler);
};

// A page's app: a host and a DOM target, joined as every page joins them. The target is given
// the views the specs were written with, shows the root now and after each turn, and what
// happens on the page arrives at the host. `asks` says who answers each ask, in the scope
// the root was made in. What is left is the host's to be given: `on`, `wait`, `budget`.
// `requestTurn` runs a turn soon, unless another is given.
// What didn't change is kept from one display to the next, its tree and its vnodes, unless
// `cache: false` says not to.
// `views(target)` gives the target the views of specs written without them, the core's, with
// `target.define(spec, { main: view })`: views belong to a target.
// It gives the host, the target and `stop()`, what a page does with an app it no longer shows:
// what waits is given up, and nothing that happens there is a message any more.
export const app = ({
	root,
	container,
	specs = [],
	views = null,
	asks = [],
	cache = true,
	requestTurn = (run) => setTimeout(run, 0),
	...hostOptions
}) => {
	registerAnswerers(root, asks);
	const host = new Host(root, { requestTurn, ...hostOptions });
	const target = defineViews(new DomTarget(container), specs);
	views?.(target);
	if (cache) {
		target.cache = new IdentityCache();
		target.lowering = new MemoLowering();
	}
	target.onMessage = (path, message) => host.arrive(path, message);
	host.afterTurn((shown) => target.render(shown));
	target.render(host.root);
	const stop = () => {
		host.stop();
		target.detach();
	};
	return { host, target, stop };
};
