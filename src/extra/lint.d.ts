import type { AnyComponentSpec, ComponentScope } from "../component.js";
import type { AbstractPath } from "../path.js";
import type { Provided } from "../provide.js";
import type { Type } from "../schema.js";
import type { PushView, Render, RenderEach, RenderItem, Target } from "../target.js";
import { type WalkedElement, Walker } from "../util/walk.js";
import type { Call, Each, Field, Local, On, Send, ViewExpression, WithLocals } from "../view.js";
import type { Capture } from "./event-args.js";
// What an issue is to whoever reads it: an error is what evaluating the view or running the
// component throws on; a warning is what gives nothing, or what only the tree at run time
// decides.
export type LintLevel = "error" | "warning";
// Something wrong in a component or in one of its views, found without running it. `where` is
// the way down the view to `node`, as labels; for what is wrong in the spec, `view` and `node`
// are null.
export declare class LintIssue {
	level: LintLevel;
	code: string;
	component: string;
	view: string | null;
	where: string[];
	message: string;
	node: unknown;
	constructor(
		level: LintLevel,
		code: string,
		component: string,
		view: string | null,
		where: string[],
		message: string,
		node?: unknown,
	);
	// The component, the view and `where`, as one line.
	get place(): string;
	toString(): string;
}
// What says what is wrong with what a spec says of itself: a `MetaSchema`.
export interface Problematic {
	problems(spec: AnyComponentSpec): string[];
}
export interface LintOptions {
	// Where the names of components are looked up.
	scope?: ComponentScope | null;
	// What the components say of themselves is checked against.
	metas?: readonly Problematic[];
}
// Where an abstract path leads through the types of the fields, and what is wrong with it.
export interface Led {
	type: Type | undefined;
	problem: string | null;
}
// What is wrong in the components a target has views for, and in those views: a `Walker` that
// keeps where it is and collects `LintIssue`s. It evaluates nothing and changes nothing.
export declare class Lint extends Walker {
	target: Target;
	scope: ComponentScope | null;
	metas: readonly Problematic[];
	issues: LintIssue[];
	specs: AnyComponentSpec[];
	viewNames: string[];
	providedNames: string[];
	spec: AnyComponentSpec | null;
	viewName: string | null;
	labels: string[];
	receiver: AnyComponentSpec | null | undefined;
	itemSpec: AnyComponentSpec | undefined;
	inLoop: boolean;
	hasOpenLocals: boolean;
	eventType: string | null;
	inSend: boolean;
	constructor(target: Target, { scope, metas }?: LintOptions);
	run(): LintIssue[];
	report(level: LintLevel, code: string, message: string, node?: unknown): void;
	lintSpec(spec: AnyComponentSpec): void;
	// What it uses is met in the scope: someone answers the asks, and the components it names
	// are there and are what it expects. Without a scope nothing is reported.
	lintUses(spec: AnyComponentSpec): void;
	lintFieldType(name: string, type: Type): void;
	// What a component it holds says it notifies with is what this takes under that name.
	lintNotified(spec: AnyComponentSpec, name: string, type: Type): void;
	// A type lint can't read into: of a kind it doesn't know, at any depth.
	lintOpaque(name: string, type: Type): void;
	lintHandler(label: string, handler: unknown): void;
	lintPure(label: string, run: (...args: never[]) => unknown): void;
	lintWorldReads(label: string, run: (...args: never[]) => unknown): void;
	itemTypeOf(type: Type): Type | null;
	specOfType(type: Type): AnyComponentSpec | null | undefined;
	fieldsOfType(type: Type): Record<string, Type> | undefined;
	leadsTo(spec: AnyComponentSpec, abstractPath: AbstractPath | unknown): Led;
	itemTypeOfSource(source: unknown, node: ViewExpression): Type | undefined;
	receiverOfItems(itemType: Type | undefined): AnyComponentSpec | null | undefined;
	view(spec: AnyComponentSpec, viewName: string, view: unknown): void;
	within(changes: Partial<Lint>, part: unknown): void;
	visit(part: unknown): void;
	attr(element: WalkedElement, name: string, value: unknown): void;
	lintClass(value: unknown): void;
	event(_element: WalkedElement, type: string, value: unknown): void;
	constant(value: unknown): void;
	viewExpression(node: ViewExpression): void;
	lintOutsideEvent(node: Send | On | Capture): void;
	lintSend(send: Send): void;
	lintSent(send: Send): void;
	kindOf(name: string): "field" | "getter" | "function" | null;
	lintField(field: Field): void;
	lintCall(call: Call): void;
	lintLocal(local: Local): void;
	lintProvided(provided: Provided): void;
	lintEach(each: Each): void;
	lintRenderEach(renderEach: RenderEach): void;
	lintWithLocals(withLocals: WithLocals): void;
	lintRender(render: Render): void;
	lintRenderItem(renderItem: RenderItem): void;
	lintPushView(pushView: PushView): void;
	lintViewName(
		node: ViewExpression,
		viewName: string | null,
		spec: AnyComponentSpec | undefined,
	): void;
}
// What is wrong in the components a target has views for, and in those views: none when it is
// clean.
export declare const lint: (target: Target, options?: LintOptions) => LintIssue[];
