import type { TreeNode } from "../node.js";
import { Lowering } from "../target/dom.js";
import type { VNode } from "../target/vdom.js";
export declare class MemoLowering extends Lowering {
	vnodes: WeakMap<TreeNode, VNode>;
	constructor();
	override lower(node: TreeNode): VNode;
}
