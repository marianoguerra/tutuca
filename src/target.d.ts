// Types of modules this one doesn't use: a type import runs nothing.
import type { MessageNames } from "./component.js";
import type { Message } from "./message.js";
import { Element, PathNode, Text, type TreeNode } from "./node.js";
import type { AbstractPath, Needs, Path, PathStep } from "./path.js";
import { type ProvidedValues } from "./provide.js";
import { type AnyInstance, type AnyRecordSpec, type InstanceOf } from "./record.js";
import {
	type EachSource,
	type Locals,
	type Looping,
	type NeedsOf,
	type SendsOf,
	type SourceNeeds,
	type ViewChild,
	ViewContext,
	ViewExpression,
	type ViewProblem,
} from "./view.js";
export type Views = Record<string, ViewChild>;
export declare class Inherited {
	viewStack: readonly string[];
	provided: ProvidedValues;
	constructor(viewStack?: readonly string[], provided?: ProvidedValues);
	pushView(viewName: string): Inherited;
	below(it: unknown, steps: readonly PathStep[]): Inherited;
	lookupProvided(name: string): {
		value: unknown;
	} | null;
}
export declare class TargetViewContext extends ViewContext<AnyInstance> {
	target: Target;
	inherited: Inherited;
	constructor(it: AnyInstance, locals: Locals, target: Target, inherited?: Inherited);
	copy({ locals, inherited }: { locals?: Locals; inherited?: Inherited }): TargetViewContext;
	withLocals(locals: Locals): TargetViewContext;
	pushView(viewName: string): TargetViewContext;
	loopFor(loopName: string): Looping;
	localsFor(localsName: string): Locals;
	lookupProvided(name: string): {
		value: unknown;
	} | null;
}
// What a target asks for a component's tree. This one keeps nothing: it has it made each time.
export declare class TreeCache {
	treeOf(
		_instance: AnyInstance,
		_view: ViewChild,
		inherited: Inherited,
		evaluate: (inherited: Inherited) => TreeNode,
	): TreeNode;
	// Forgets the trees it keeps.
	clear(): void;
}
// What is being dragged: the component at a path, as it was shown, and as what.
export declare class Drag<P = unknown> {
	readonly path: P;
	readonly type: string | null;
	readonly value: unknown;
	constructor(path: P, type: string | null, value: unknown);
}
// The attrs a target reads itself, and shows as no property of what it makes.
export declare const TARGET_ATTRS: Set<string>;
export declare class Target {
	name: string;
	// The namespace of the elements its views are made of: null for HTML's. Whoever writes
	// views short (porcelain) writes them in the tags of it.
	ns: string | null;
	views: Map<AnyRecordSpec, Views>;
	// Set by whoever wants trees kept (extra/tree-cache).
	cache: TreeCache;
	tree: TreeNode | null;
	renderedRoot: unknown;
	// Called with (path, message) when something that happened on the target became a
	// message. Whoever joins the target to a host sets it.
	onMessage: ((path: Path, message: Message) => void) | null;
	defineCallbacks: Set<(spec: AnyRecordSpec, views: Views) => void>;
	constructor(name: string);
	define<S extends AnyRecordSpec, V extends Record<string, unknown>>(
		spec: S,
		views: V & {
			[K in keyof V]: ViewProblem<V[K], InstanceOf<S>, MessageNames<S>>;
		},
	): void;
	// Called with (spec, views) after each define, the first ones and those defined later alike.
	onDefine(callback: (spec: AnyRecordSpec, views: Views) => void): () => void;
	viewOf(instance: AnyInstance, viewName?: string | null, viewStack?: readonly string[]): ViewChild;
	treeOf(instance: AnyInstance, viewName?: string | null, inherited?: Inherited): TreeNode;
	render(root: AnyInstance): void;
	emit(path: Path, message: Message): void;
	display(_tree: TreeNode): void;
	// What is dragged when an element of the component at a path is.
	dragOf(path: Path, dragtype?: string | null): Drag<Path>;
	// Stops listening to what it shows.
	detach(): void;
}
// What join needs of a host.
export interface JoinedHost {
	readonly root: unknown;
	arrive(path: Path, message: Message): unknown;
	afterTurn(callback: (root: AnyInstance) => void): () => void;
	stop(): void;
}
// Joins a host and a target, as every app does. Gives `stop()`.
export declare const join: (host: JoinedHost, target: Target) => () => void;
// One element or text of a tree, as a target shows it.
export declare class TreeItem<N extends Element | Text = Element | Text> {
	node: N;
	path: Path;
	identity: string | null;
	id: string;
	within: string;
	constructor(node: N, path: Path, identity: string | null, id: string, within: string);
}
// The elements and texts of a tree's nodes, in order, with the components among them unwrapped.
export declare const itemsOf: (
	nodes: readonly TreeNode[],
	path?: Path,
	id?: string,
	identity?: string | null,
) => TreeItem[];
// The element of a tree that takes the focus: the first whose `focused` attr is true, or null.
export declare const focusedIn: (nodes: readonly TreeNode[]) => Element | null;
// A value and the steps to it from `it`: what a `Render` shows, and where it is.
export interface Placed {
	value: unknown;
	steps: readonly PathStep[];
}
export interface PlaceSource {
	placeIn(context: ViewContext): Placed;
}
export type RenderSource = PlaceSource | AbstractPath;
export type RenderNeeds<Src> = Src extends AbstractPath<infer Ss> ? Needs<Ss> : unknown;
export declare class Render<Src extends RenderSource = RenderSource> extends ViewExpression<
	PathNode,
	RenderNeeds<Src>,
	never
> {
	source: Src;
	viewName: string | null;
	constructor(source: Src, viewName?: string | null);
	parts(): unknown[];
	eval(context: TargetViewContext): PathNode;
}
export declare class RenderEach<Src extends EachSource = EachSource> extends ViewExpression<
	PathNode[],
	SourceNeeds<Src>,
	never
> {
	source: Src;
	viewName: string | null;
	constructor(source: Src, viewName?: string | null);
	parts(): unknown[];
	eval(context: TargetViewContext): PathNode[];
}
export declare class RenderItem extends ViewExpression<PathNode, unknown, never> {
	viewName: string | null;
	constructor(viewName?: string | null);
	eval(context: TargetViewContext): PathNode;
}
export declare class PushView<
	V extends string | ViewExpression = string | ViewExpression,
	B = unknown,
> extends ViewExpression<TreeNode[], NeedsOf<V | B>, SendsOf<B>> {
	viewName: V;
	child: B;
	constructor(viewName: V, child: B);
	parts(): unknown[];
	eval(context: TargetViewContext): TreeNode[];
}
