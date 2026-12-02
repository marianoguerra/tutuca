import { Lowering } from "../target/dom.js";

// A Lowering that keeps the vnode of each tree node it lowered, for as long as the node
// lives: the same node gives the same vnode, which a morph leaves as it is.
export class MemoLowering extends Lowering {
	constructor() {
		super();
		this.vnodes = new WeakMap(); // Tree node -> its vnode.
	}
	lower(node) {
		const kept = this.vnodes.get(node);
		if (kept !== undefined) return kept;
		const vnode = super.lower(node);
		this.vnodes.set(node, vnode);
		return vnode;
	}
}
