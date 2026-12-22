import type { Element, TreeNode } from "../node.js";
export declare class Found {
	node: Element;
	location: number[];
	constructor(node: Element, location: number[]);
}
// Every element in a tree, itself included, in the order they are shown.
export declare const elementsIn: (node: TreeNode, location?: number[]) => Found[];
// Text asked for: the same text, or one a pattern matches.
export type Asked = string | RegExp;
export declare const shown: (text: unknown) => string;
export declare const isSaid: (text: unknown, asked: Asked) => boolean;
// The control at or around a location that is disabled, and so takes no event; null when none is.
export declare const disabledAt: (tree: TreeNode, location: readonly number[]) => Element | null;
// A value as an error or a title says it: a pattern as it is written, the rest as JSON.
export declare const quoted: (asked: unknown) => string;
export declare class Locator {
	takes(_found: Found, _all: readonly Found[]): boolean;
	all(tree: unknown): Found[];
	one(tree: unknown): Found;
}
export declare class ByTag extends Locator {
	tag: string;
	constructor(tag: string);
	takes({ node }: Found): boolean;
	toString(): string;
}
export declare class ByAttr extends Locator {
	name: string;
	value: Asked | null;
	constructor(name: string, value?: Asked | null);
	takes({ node }: Found): boolean;
	toString(): string;
}
export declare class ByPlaceholder extends ByAttr {
	constructor(text: Asked);
	toString(): string;
}
// By the text it shows: the innermost element that shows it.
export declare class ByText extends Locator {
	text: Asked;
	constructor(text: Asked);
	takes({ node }: Found): boolean;
	toString(): string;
}
export declare class ByLabel extends Locator {
	text: Asked;
	constructor(text: Asked);
	takes(found: Found, all: readonly Found[]): boolean;
	toString(): string;
}
// By what it is to whoever uses it: its `role`, or the one its tag has.
export declare class ByRole extends Locator {
	role: string;
	name: Asked | null;
	constructor(role: string, { name }?: { name?: Asked | null });
	takes(found: Found, all: readonly Found[]): boolean;
	toString(): string;
}
export declare class Nth extends Locator {
	locator: Locator;
	index: number;
	constructor(locator: Locator, index: number);
	all(tree: unknown): Found[];
	toString(): string;
}
export declare class Within extends Locator {
	outer: Locator;
	inner: Locator;
	constructor(outer: Locator, inner: Locator);
	all(tree: unknown): Found[];
	toString(): string;
}
