import type { TreeNode } from "../node.js";
import type { ProvidedValues } from "../provide.js";
import type { AnyInstance, RecordInfo } from "../record.js";
import { Inherited, TreeCache } from "../target.js";
import type { ViewChild } from "../view.js";
// The provided values read, by name: the value, or what stands for nothing being provided.
export type Reads = Map<string, unknown>;
export declare class TrackingInherited extends Inherited {
	reads: Reads;
	constructor(viewStack: readonly string[], provided: ProvidedValues, reads: Reads);
	override pushView(viewName: string): TrackingInherited;
	override lookupProvided(name: string): {
		value: unknown;
	} | null;
	noteReadsOf(kept: KeptTree): void;
}
export declare class KeptTree {
	instance: AnyInstance;
	view: ViewChild;
	viewStack: readonly string[];
	reads: Reads;
	tree: TreeNode;
	constructor(
		instance: AnyInstance,
		view: ViewChild,
		viewStack: readonly string[],
		reads: Reads,
		tree: TreeNode,
	);
	isAt(view: ViewChild, viewStack: readonly string[]): boolean;
	holds(instance: AnyInstance, provided: ProvidedValues): boolean;
}
export declare class IdentityCache extends TreeCache {
	places: number;
	kept: WeakMap<RecordInfo, KeptTree[]>;
	making: TrackingInherited | null;
	hits: number;
	misses: number;
	constructor(options?: { places?: number });
	override clear(): void;
	override treeOf(
		instance: AnyInstance,
		view: ViewChild,
		inherited: Inherited,
		evaluate: (inherited: Inherited) => TreeNode,
	): TreeNode;
	make(
		instance: AnyInstance,
		view: ViewChild,
		inherited: Inherited,
		evaluate: (inherited: Inherited) => TreeNode,
	): KeptTree;
}
