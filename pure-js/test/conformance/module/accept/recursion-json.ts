// @run {"entry": "Walk.stats", "args": [{"a": [1, 2, {"b": null}], "c": "x"}]}
import { get, itemsOf, keysOf, kindOf } from "app/json";

// What a JSON value holds, walked through the host's parts of it.
function count(v: unknown): number {
	const kind = kindOf(v);
	if (kind === "list") return 1 + itemsOf(v).reduce((n, x) => n + count(x), 0);
	if (kind === "object") return 1 + keysOf(v).reduce((n, k) => n + count(get(v, k)), 0);
	return 1;
}
function deepest(v: unknown): number {
	const items = itemsOf(v);
	let most = 0;
	for (const x of items) most = Math.max(most, deepest(x));
	for (const k of keysOf(v)) most = Math.max(most, deepest(get(v, k)));
	return kindOf(v) === "list" || kindOf(v) === "object" ? most + 1 : 0;
}

export const Walk = {
	stats(v: unknown): number[] {
		return [count(v), deepest(v)];
	},
};
