import { Ask } from "../ask.js";
import { Host } from "../extra/host.js";
import { MemoLowering } from "../extra/lowering.js";
import { IdentityCache } from "../extra/tree-cache.js";
import { infoOf } from "../record.js";
import { DomTarget } from "../target/dom.js";
import { join } from "../target.js";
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
// It gives what takes them out again: the scope may outlive the app they were said for.
export const registerAnswerers = (root, answerers) => {
	if (answerers.length === 0) return () => {};
	const scope = infoOf(root)?.scope ?? null;
	if (scope === null)
		throw new Error("asks are answered in the scope the root was made in, and it was made in none");
	const said = [];
	const forget = () => {
		for (const { ask, handler } of said.splice(0)) scope.unregister("asks", ask.name, handler);
	};
	try {
		for (const answerer of answerers) {
			scope.registerAskHandler(answerer.ask, answerer.handler);
			said.push(answerer);
		}
	} catch (error) {
		forget();
		throw error;
	}
	return forget;
};

// What an app is shown on in a page: a DOM target of a container, given the views the specs were
// written with and those `views(target)` gives it. What didn't change is kept from one display
// to the next, its tree and its vnodes, unless `cache: false` says not to.
export const pageTarget = (container, { specs = [], views = null, cache = true } = {}) => {
	const target = defineViews(new DomTarget(container), specs);
	views?.(target);
	if (cache) {
		target.cache = new IdentityCache();
		target.lowering = new MemoLowering();
	}
	return target;
};

// How time passes in a page: calls back in a while, and gives how it is told not to.
export const waitWithTimeout = (milliseconds, callback) => {
	const timer = setTimeout(callback, milliseconds);
	return () => clearTimeout(timer);
};

// A page's app: a host and a DOM target, joined as every page joins them. The target is given
// the views the specs were written with, shows the root now and after each turn, and what
// happens on the page arrives at the host. `asks` says who answers each ask, in the scope
// the root was made in. What is left is the host's to be given: `on`, `budget`.
// `requestTurn` runs a turn soon, and `wait` is how an ask's time limit passes: the page's
// timers, unless others are given.
// What didn't change is kept from one display to the next, its tree and its vnodes, unless
// `cache: false` says not to.
// `views(target)` gives the target the views of specs written without them, the core's, with
// `target.define(spec, { main: view })`: views belong to a target.
// It gives the host, the target and `stop()`, what a page does with an app it no longer shows:
// what waits is given up, nothing that happens there is a message any more, and the scope is
// left as it was, for another app to be made in it.
export const app = ({
	root,
	container,
	specs = [],
	views = null,
	asks = [],
	cache = true,
	requestTurn = (run) => setTimeout(run, 0),
	wait = waitWithTimeout,
	...hostOptions
}) => {
	const forget = registerAnswerers(root, asks);
	try {
		const host = new Host(root, { requestTurn, wait, ...hostOptions });
		const target = pageTarget(container, { specs, views, cache });
		const leave = join(host, target);
		const stop = () => {
			leave();
			forget();
		};
		return { host, target, stop };
	} catch (error) {
		forget();
		throw error;
	}
};
