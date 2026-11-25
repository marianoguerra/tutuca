// pure-js's structural recursion over a JSON value (a helper calling itself on a part of its
// argument: get, itemsOf), a message with an optional argument, String, padEnd and Math.sqrt.
import { get, itemsOf, keysOf, kindOf } from "tutuca/data";
import { div, field } from "tutuca/view";

function depth(value: unknown): number {
	const kind = kindOf(value);
	let most = 0;
	if (kind === "list") {
		for (const item of itemsOf(value)) most = Math.max(most, depth(item));
		return most + 1;
	}
	if (kind === "object") {
		for (const key of keysOf(value)) most = Math.max(most, depth(get(value, key)));
		return most + 1;
	}
	return 0;
}
function leaves(value: unknown): string[] {
	const kind = kindOf(value);
	if (kind === "list") return itemsOf(value).flatMap((item) => leaves(item));
	if (kind === "object") return keysOf(value).flatMap((key) => leaves(get(value, key)));
	return [String(value)];
}

export type JsonWalk = {
	data: unknown;
	label: string;
	readonly depth: number;
	readonly shown: string;
};
export const JsonWalk = {
	defaults: { data: { a: [1, { b: [true, null] }], c: "x" }, label: "" },
	queries: {
		get depth(): number {
			return depth(this.data);
		},
		get shown(): string {
			return `${this.label.padEnd(6, ".")}${leaves(this.data).join(" ")} √${Math.sqrt(depth(this.data))}`;
		},
	},
	on: {
		load: {
			pure: true,
			run(next, [data, label = "loaded"]: [unknown, string?]) {
				next.data = data;
				next.label = label;
			},
		},
	},
	view: div({}, field("shown")),
};
