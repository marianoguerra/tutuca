import { Element, PathNode, Text } from "../node.js";
import { type NeedsOf, type ViewContext, ViewExpression } from "../view.js";
// An expression with what it may give said beside it.
export declare class Among<Src = unknown, const V = unknown> extends ViewExpression<
	V,
	NeedsOf<Src>,
	never
> {
	source: Src;
	values: readonly V[];
	constructor(source: Src, values: readonly V[]);
	parts(): unknown[];
	eval(context: ViewContext): V;
}
export type WalkedElement = Element<unknown, unknown>;
export type WalkedPathNode = PathNode<unknown>;
export declare class Walker {
	view?(spec: unknown, viewName: string, view: unknown): void;
	visit(part: unknown): void;
	element(element: WalkedElement): void;
	attr(_element: WalkedElement, _name: string, value: unknown): void;
	event(_element: WalkedElement, _type: string, value: unknown): void;
	child(_element: WalkedElement, child: unknown): void;
	pathNode(pathNode: WalkedPathNode): void;
	viewExpression(viewExpression: ViewExpression): void;
	list(parts: readonly unknown[]): void;
	text(text: Text): void;
	constant(_value: unknown): void;
}
export interface Viewed {
	views: Map<unknown, Record<string, unknown>>;
}
export declare const walkViews: (target: Viewed, walker: Walker) => void;
