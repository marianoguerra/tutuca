import { type EventContext, type Message, type Reactions } from "./message.js";
import { Path, type PathStep } from "./path.js";
export declare class Text {
	value: string;
	constructor(value: string);
}
export type TreeNode = Text | Element<TreeNode, Reactions> | PathNode<TreeNode>;
export type Attrs = Record<string, unknown>;
export declare class Element<C = TreeNode, E = Reactions, A = unknown> {
	tag: string;
	attrs: Record<string, A>;
	events: Record<string, E>;
	children: C[];
	ns: string | null;
	constructor(
		tag: string,
		attrs?: Record<string, A>,
		events?: Record<string, E>,
		children?: C[],
		ns?: string | null,
	);
}
export declare class PathNode<C = TreeNode> {
	steps: readonly PathStep[];
	children: C[];
	identity: unknown;
	constructor(steps: readonly PathStep[], children?: C[], identity?: unknown);
}
export type Location = readonly number[];
export declare const textOf: (node: unknown) => string;
export declare const nodeAt: (tree: TreeNode, location: Location) => TreeNode | undefined;
export declare const pathAt: (tree: TreeNode, location: Location) => Path;
export declare const messageAt: (
	tree: TreeNode,
	location: Location,
	eventType: string,
	eventContext: EventContext,
) => Message | null;
