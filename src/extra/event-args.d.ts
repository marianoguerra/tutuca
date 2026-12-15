import { AbstractMessage, type Args, type EventContext, type EventData } from "../message.js";
import type { ViewContext } from "../view.js";
import { type NeedsOf, type Sendable, type SendsOf, ViewExpression } from "../view.js";
// Message arguments, like `EventArg`, for what the event as plain data leaves out. Each gives
// plain data: the handler never gets the DOM. DropHalf reads the event as any target gives it;
// the others read the DOM's event and the element reacting, which the DOM target has in the
// context (`domEvent`, `domElement`).
// What DropHalf reads of an event: where the pointer is, and the box of the element reacting.
export interface DropEvent {
	pointer?: {
		x: number;
		y: number;
	} | null;
	rect?: {
		left: number;
		top: number;
		width: number;
		height: number;
	} | null;
}
export declare class DropHalf {
	axis: "x" | "y";
	constructor(axis?: "x" | "y");
	resolve(context: { event: DropEvent }): "before" | "after";
}
// Where the target says the elements of a dragtype are, in the pointer's coordinates.
export interface BoundsContext {
	event?: DropEvent;
	boundsOf?(
		dragtype: string,
	): readonly { left: number; top: number; width: number; height: number }[];
}
export declare class DropAmong {
	dragtype: string;
	axis: "x" | "y";
	constructor(dragtype: string, axis?: "x" | "y");
	resolve(context: BoundsContext): number;
}
// What these read of the context a DOM target resolves arguments in (its `DomEventContext`).
export interface DomContext {
	domEvent?: (Event & Partial<Pick<PointerEvent, "clientX" | "clientY" | "pointerId">>) | null;
	domElement?: Element | null;
}
export declare class EventProperty<K extends string = string> {
	name: K;
	constructor(name: K);
	resolve(context: DomContext): unknown;
}
export declare class DropIndex {
	selector: string;
	axis: "x" | "y";
	constructor(selector: string, axis?: "x" | "y");
	resolve(context: DomContext): number;
}
export declare class SvgPoint {
	resolve(context: DomContext): {
		x: number;
		y: number;
	} | null;
}
export declare class Capture<Sd extends Sendable = Sendable> extends ViewExpression<
	AbstractMessage,
	NeedsOf<Sd>,
	SendsOf<Sd>
> {
	send: Sd;
	constructor(send: Sd);
	parts(): unknown[];
	eval(context: ViewContext): AbstractMessage;
}
export declare class CapturingMessage<
	N extends string = string,
	A extends Args = Args,
> extends AbstractMessage<N, A> {
	message: AbstractMessage<N, A>;
	constructor(message: AbstractMessage<N, A>);
	takes(event: EventData): boolean;
	// The DOM target's context: the event as data, and the DOM's event it captures the pointer of.
	resolve(context: EventContext & DomContext): ReturnType<AbstractMessage<N, A>["resolve"]>;
}
