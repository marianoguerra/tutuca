// A tree as HTML text, for looking at one and comparing two, and the target that keeps it.
// `PathNode`s and events leave no trace.
import { type TreeNode } from "../node.js";
import { Target } from "../target.js";
export declare const toHTML: (node: TreeNode) => string;
// A target that keeps the tree as HTML text, in `target.text`. It takes no input.
export declare class TextTarget extends Target {
	text: string;
	constructor(name?: string);
	display(tree: TreeNode): void;
}
