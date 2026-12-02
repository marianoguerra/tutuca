// The events over where something may be dropped.
export declare const DROP_EVENTS: string[];
export declare const DRAG_EVENTS: string[];
export declare class Drag<P = unknown> {
	readonly path: P;
	readonly type: string | null;
	readonly value: unknown;
	constructor(path: P, type: string | null, value: unknown);
}
export interface DragOwner<P> {
	// The path of where an element is shown.
	pathOf(domElement: Element): P;
	// What is there now.
	valueAt(path: P): unknown;
	// The nearest element, from a node up, that reacts to `drop`; null when none does.
	dropElementOf(domNode: Node | null): Element | null;
}
export type DragDomEvent = Event & {
	readonly dataTransfer?: DataTransfer | null;
	readonly relatedTarget?: EventTarget | null;
};
export declare class DragTracker<P = unknown> {
	container: Node;
	pathOf: DragOwner<P>["pathOf"];
	valueAt: DragOwner<P>["valueAt"];
	dropElementOf: DragOwner<P>["dropElementOf"];
	// The Drag under way; null when nothing of the container's is being dragged.
	drag: Drag<P> | null;
	dragged: Element | null;
	over: Element | null;
	constructor(container: Node, { pathOf, valueAt, dropElementOf }: DragOwner<P>);
	before(domEvent: DragDomEvent): void;
	after(domEvent: DragDomEvent): void;
	start(domEvent: DragDomEvent): void;
	moveOver(domEvent: DragDomEvent): void;
	mark(dropElement: Element | null): void;
	end(): void;
}
