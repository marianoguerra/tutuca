import { EventContext, type EventData, type Reaction } from "../message.js";
import { Element, type TreeNode } from "../node.js";
import { Path } from "../path.js";
import { Target } from "../target.js";
import { type DragDomEvent, DragTracker } from "./drag.js";
import { type VNode } from "./vdom.js";

type DomNode = globalThis.Node;
type DomElement = globalThis.Element;
export declare const pathOfDomNode: (domNode: DomNode, container: DomNode) => Path;
export declare class Lowering {
	lower(node: TreeNode): VNode;
	lowerAll(nodes: readonly TreeNode[]): VNode[];
}
export type DomEvent = DragDomEvent &
	Partial<
		Pick<
			KeyboardEvent & MouseEvent,
			"key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey" | "clientX" | "clientY"
		>
	>;
type TypedEventData = EventData & {
	type: string;
};
export declare class DomEventContext extends EventContext {
	domEvent: DomEvent;
	domElement: DomElement;
	constructor(event: EventData, domEvent: DomEvent, domElement: DomElement);
	// The boxes of the elements in the reacting one with that `data-dragtype`, in order.
	boundsOf(dragtype: string): { left: number; top: number; width: number; height: number }[];
}
export declare class DomTarget extends Target {
	container: DomElement;
	document: Document;
	// The tree element each DOM element stands for: where its events' messages are.
	elementOf: WeakMap<DomNode, Element>;
	listenedTypes: Set<string>;
	listener: (domEvent: DomEvent) => void;
	isDisplaying: boolean;
	// The vnodes of the display before: what the DOM that is there was made from.
	vnodes: VNode[] | null;
	// Set by whoever wants vnodes kept (extra/lowering).
	lowering: Lowering;
	drags: DragTracker<Path>;
	constructor(container: DomElement, name?: string);
	display(tree: TreeNode): void;
	show(tree: TreeNode): void;
	bindElements(domParent: DomNode, treeNodes: readonly TreeNode[]): DomElement | null;
	listenTo(eventType: string): void;
	detach(): void;
	handleDomEvent(domEvent: DomEvent): void;
	reactingTo(
		domNode: DomNode | null,
		event: TypedEventData,
	): {
		domElement: DomElement;
		reaction: Reaction;
	} | null;
	eventData(domEvent: DomEvent): TypedEventData;
	eventContext(event: TypedEventData, domEvent: DomEvent, domElement: DomElement): DomEventContext;
}
