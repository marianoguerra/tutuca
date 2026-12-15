import { EventContext, eventData, reactionTo } from "../message.js";
import { Element, PathNode, Text } from "../node.js";
import { FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { ProvidedStep } from "../provide.js";
import { Target } from "../target.js";
import { DRAG_EVENTS, DragTracker } from "./drag.js";
import { morph, mount, VComment, VElement, VFragment, VText } from "./vdom.js";

const OPEN = "§";
const PATH_NODE_CLOSE_TEXT = "§/§";
const COMMENT_NODE = 8; // A DOM node's nodeType when it is a comment.

const stepToData = (step) => {
	if (step instanceof FieldStep) return { field: step.name };
	if (step instanceof IndexStep) return { index: [step.field, step.index] };
	if (step instanceof KeyStep) return { key: [step.field, step.key] };
	if (step instanceof ProvidedStep) return { provided: [step.name, step.key] };
	throw new TypeError(`Not a step a tree's PathNode holds: ${step}`);
};
const stepFromData = (data) => {
	if ("field" in data) return new FieldStep(data.field);
	if ("index" in data) return new IndexStep(...data.index);
	if ("provided" in data) return new ProvidedStep(...data.provided);
	return new KeyStep(...data.key);
};

const pathNodeOpenText = (pathNode) =>
	`${OPEN}${JSON.stringify(pathNode.steps.map(stepToData))}${OPEN}`;
const isComment = (domNode) => domNode.nodeType === COMMENT_NODE;
const isPathNodeClose = (domNode) => isComment(domNode) && domNode.data === PATH_NODE_CLOSE_TEXT;
const isPathNodeOpen = (domNode) =>
	isComment(domNode) && domNode.data !== PATH_NODE_CLOSE_TEXT && domNode.data.startsWith(OPEN);
const stepsOfPathNodeOpen = (comment) =>
	JSON.parse(comment.data.slice(OPEN.length, -OPEN.length)).map(stepFromData);

export const pathOfDomNode = (domNode, container) => {
	const groups = [];
	let closed = 0;
	let current = domNode;
	while (current !== container) {
		const previous = current.previousSibling;
		if (previous === null) {
			current = current.parentNode;
		} else {
			if (isPathNodeClose(previous)) closed += 1;
			else if (isPathNodeOpen(previous)) {
				if (closed > 0) closed -= 1;
				else groups.unshift(stepsOfPathNodeOpen(previous));
			}
			current = previous;
		}
	}
	return new Path(groups.flat());
};

const isTargetAttr = (name) => name === "focused" || name === "key";

// How a tree becomes vnodes. A subclass may give the vnode of a node some other way (one it
// kept: extra/lowering), and lowers what is inside with it too.
export class Lowering {
	lower(node) {
		if (node instanceof Text) return new VText(node.value);
		if (node instanceof PathNode)
			return new VFragment(
				[
					new VComment(pathNodeOpenText(node)),
					...this.lowerAll(node.children),
					new VComment(PATH_NODE_CLOSE_TEXT),
				],
				node.identity,
			);
		if (node instanceof Element) {
			const attrs = {};
			for (const [name, value] of Object.entries(node.attrs))
				if (!isTargetAttr(name)) attrs[name] = value;
			// A `key` says which element it is among those beside it: it is moved, not rewritten.
			const key = node.attrs.key ?? null;
			return new VElement(node.tag, node.ns, attrs, this.lowerAll(node.children), key);
		}
		throw new TypeError(`Not a node of a static tree: ${node}`);
	}
	lowerAll(nodes) {
		return nodes.map((node) => this.lower(node));
	}
}

// What an event's arguments are resolved in: the event as plain data (`event`, all an
// `EventArg` reads), and the DOM's own event and the element reacting, for an argument that
// reads what the data leaves out. They are read while the event happens, and stay here.
export class DomEventContext extends EventContext {
	constructor(event, domEvent, domElement) {
		super(event);
		this.domEvent = domEvent;
		this.domElement = domElement;
	}
	// The boxes of the elements in the reacting one that can be dragged as a dragtype (their
	// `data-dragtype`), in order, on the page: what `DropAmong` counts.
	boundsOf(dragtype) {
		const selector = `[data-dragtype="${String(dragtype).replace(/["\\]/g, "\\$&")}"]`;
		return [...(this.domElement?.querySelectorAll(selector) ?? [])].map((element) => {
			const { left, top, width, height } = element.getBoundingClientRect();
			return { left, top, width, height };
		});
	}
}

export class DomTarget extends Target {
	constructor(container, name = "dom") {
		super(name);
		this.container = container;
		this.document = container.ownerDocument;
		this.elementOf = new WeakMap(); // The tree element each DOM element stands for: where its events' messages are.
		this.listenedTypes = new Set();
		this.listener = (domEvent) => this.handleDomEvent(domEvent); // The one function given to the page, so it can be taken back.
		this.isDisplaying = false;
		this.vnodes = null; // The vnodes of the display before: what the DOM that is there was made from.
		this.lowering = new Lowering(); // Set by whoever wants vnodes kept (extra/lowering).
		this.drags = new DragTracker(container, {
			pathOf: (domElement) => pathOfDomNode(domElement, container),
			dragOf: (path, dragtype) => this.dragOf(path, dragtype),
			dropElementOf: (domNode) => this.reactingTo(domNode, { type: "drop" })?.domElement ?? null,
		});
	}
	display(tree) {
		// Changing the DOM makes events of its own (an element removed while it has the focus
		// loses it): those aren't something the user did, and don't become messages.
		this.isDisplaying = true;
		try {
			this.show(tree);
		} finally {
			this.isDisplaying = false;
		}
		const focused = this.bindElements(this.container, [tree]);
		// What has the focus where the container is: a shadow root has its own.
		if (focused !== null && this.container.getRootNode().activeElement !== focused) focused.focus();
	}
	show(tree) {
		const vnodes = [this.lowering.lower(tree)];
		if (this.vnodes === null) mount(this.document, this.container, vnodes);
		else morph(this.document, this.container, this.vnodes, vnodes);
		this.vnodes = vnodes;
	}
	bindElements(domParent, treeNodes) {
		let cursor = domParent.firstChild;
		let focused = null;
		const walk = (nodes) => {
			for (const node of nodes) {
				if (node instanceof PathNode) {
					cursor = cursor.nextSibling;
					walk(node.children);
					cursor = cursor.nextSibling;
				} else if (node instanceof Element) {
					const domElement = cursor;
					cursor = cursor.nextSibling;
					// The very element it stood for: it and what is in it are bound already.
					if (this.elementOf.get(domElement) === node) continue;
					this.elementOf.set(domElement, node);
					for (const eventType of Object.keys(node.events)) this.listenTo(eventType);
					if (node.attrs.focused === true) focused = domElement;
					focused = this.bindElements(domElement, node.children) ?? focused;
				} else cursor = cursor.nextSibling;
			}
		};
		walk(treeNodes);
		return focused;
	}
	listenTo(eventType) {
		if (this.listenedTypes.has(eventType)) return;
		this.listenedTypes.add(eventType);
		this.container.addEventListener(eventType, this.listener, true);
		if (eventType === "drop") for (const dragEventType of DRAG_EVENTS) this.listenTo(dragEventType);
	}
	// Stops listening to the page: nothing that happens on it is a message any more. What it
	// shows stays, and it listens again if it is given something to show.
	detach() {
		for (const eventType of this.listenedTypes)
			this.container.removeEventListener(eventType, this.listener, true);
		this.listenedTypes.clear();
		// Its dragend won't be heard: a drag going on ends here, and leaves nothing marked.
		this.drags.end();
		// So that what it shows next is bound again, and listened to, whatever was bound before.
		this.elementOf = new WeakMap();
	}
	handleDomEvent(domEvent) {
		if (this.isDisplaying) return;
		this.drags.before(domEvent);
		const event = this.eventData(domEvent);
		const reacting = this.reactingTo(domEvent.target, event);
		if (reacting !== null) {
			const { domElement, reaction } = reacting;
			// Done now, while the event is happening: by the time a handler runs it is over.
			if (reaction.prevent === true) domEvent.preventDefault();
			if (reaction.stop === true) domEvent.stopPropagation();
			const message = reaction.resolve(this.eventContext(event, domEvent, domElement));
			this.emit(pathOfDomNode(domElement, this.container), message);
		}
		this.drags.after(domEvent);
	}
	reactingTo(domNode, event) {
		for (let current = domNode; current !== this.container; current = current.parentNode) {
			if (current === null) return null;
			const reaction = reactionTo(this.elementOf.get(current)?.events[event.type], event);
			if (reaction !== null) return { domElement: current, reaction };
		}
		return null;
	}
	eventData(domEvent) {
		const { type, key, ctrlKey, altKey, shiftKey, metaKey } = domEvent;
		return { type, key, ctrl: !!ctrlKey, alt: !!altKey, shift: !!shiftKey, meta: !!metaKey };
	}
	eventContext(event, domEvent, domElement) {
		const hasPointer = typeof domEvent.clientX === "number";
		const box = domElement.getBoundingClientRect();
		const data = eventData({
			...event,
			value: domElement.value,
			checked: domElement.checked,
			drag: this.drags.drag,
			pointer: hasPointer ? { x: domEvent.clientX, y: domEvent.clientY } : null,
			rect: { left: box.left, top: box.top, width: box.width, height: box.height },
		});
		return new DomEventContext(data, domEvent, domElement);
	}
}
