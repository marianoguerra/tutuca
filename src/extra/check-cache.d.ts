import type { TreeNode } from "../node.js";
import type { AnyInstance } from "../record.js";
import { type Inherited, TreeCache } from "../target.js";
import type { ViewChild } from "../view.js";
// Where two values differ, as the keys that lead there; null when they don't.
export declare const differenceOf: (a: unknown, b: unknown, where?: string) => string | null;
export declare class CheckCache extends TreeCache {
	inner: TreeCache;
	depth: number;
	isMakingAgain: boolean;
	checked: number;
	constructor(inner: TreeCache);
	override clear(): void;
	override treeOf(
		instance: AnyInstance,
		view: ViewChild,
		inherited: Inherited,
		evaluate: (inherited: Inherited) => TreeNode,
	): TreeNode;
	check(tree: TreeNode, inherited: Inherited, evaluate: (inherited: Inherited) => TreeNode): void;
}
