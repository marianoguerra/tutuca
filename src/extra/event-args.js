import { AbstractMessage } from "../message.js";
import { evalPart, ViewExpression } from "../view.js";

// Message arguments, like `EventArg`, for what the event as plain data leaves out. Each gives
// plain data: the handler never gets the DOM. DropHalf reads the event as any target gives it,
// and DropAmong what the target says of where things are; the others read the DOM's event and the element reacting, which the DOM target has in the
// context (`domEvent`, `domElement`).

// The middle of a box along an axis.
const middleOf = (rect, axis) =>
	axis === "x" ? rect.left + rect.width / 2 : rect.top + rect.height / 2;

// The half of the reacting element the pointer is in, as the event says them: `pointer` and
// `rect`, which the DOM target and the terminal's put in every event's context.
export class DropHalf {
	constructor(axis = "y") {
		this.axis = axis;
	}
	resolve(context) {
		const { pointer, rect } = context.event;
		if (pointer === null || pointer === undefined || rect === null || rect === undefined)
			return "before";
		return pointer[this.axis] > middleOf(rect, this.axis) ? "after" : "before";
	}
}

// Where among the elements of a dragtype in the reacting one the pointer is: how many of them
// have their middle before it, along an axis. All of them when there is no pointer. Where they
// are is the target's to say, in the context it resolves args in: `boundsOf(dragtype)`, their
// boxes in order, in the pointer's coordinates. The page's, the terminal's and GTK's say it; in a
// context that doesn't, there are none.
export class DropAmong {
	constructor(dragtype, axis = "y") {
		this.dragtype = dragtype;
		this.axis = axis;
	}
	resolve(context) {
		const bounds = context.boundsOf?.(this.dragtype) ?? [];
		const pointer = context.event?.pointer ?? null;
		if (pointer === null) return bounds.length;
		return bounds.filter((rect) => middleOf(rect, this.axis) < pointer[this.axis]).length;
	}
}

// A property of the DOM event, by name: a CustomEvent's `detail`, a wheel's `deltaY`.
export class EventProperty {
	constructor(name) {
		this.name = name;
	}
	resolve(context) {
		return context.domEvent?.[this.name] ?? null;
	}
}

// Where among the elements a selector matches in the reacting element the pointer is: how
// many of them have their middle before it. All of them without a pointer.
export class DropIndex {
	constructor(selector, axis = "y") {
		this.selector = selector;
		this.axis = axis;
	}
	resolve(context) {
		const items = [...(context.domElement?.querySelectorAll(this.selector) ?? [])];
		const at = this.axis === "x" ? context.domEvent?.clientX : context.domEvent?.clientY;
		if (typeof at !== "number") return items.length;
		return items.filter((item) => middleOf(item.getBoundingClientRect(), this.axis) < at).length;
	}
}

const svgOf = (domNode) =>
	domNode?.tagName?.toLowerCase() === "svg"
		? domNode
		: (domNode?.ownerSVGElement ?? domNode?.closest?.("svg") ?? null);

const toTenths = (n) => Math.round(n * 10) / 10;

// The pointer in the coordinates of the svg the event happened in (its viewBox's), to tenths:
// `{ x, y }`, or null for an event with no pointer or outside an svg.
export class SvgPoint {
	resolve(context) {
		const { domEvent } = context;
		if (typeof domEvent?.clientX !== "number") return null;
		const svgElement = svgOf(domEvent.target);
		if (svgElement === null) return null;
		// The matrix takes the svg's coordinates to the screen's: the point is taken back through it.
		const matrix = svgElement.getScreenCTM?.() ?? null;
		if (matrix === null) {
			const box = svgElement.getBoundingClientRect();
			return { x: toTenths(domEvent.clientX - box.left), y: toTenths(domEvent.clientY - box.top) };
		}
		const { a, b, c, d, e, f } = matrix;
		const [left, top] = [domEvent.clientX - e, domEvent.clientY - f];
		const scale = a * d - b * c;
		return {
			x: toTenths((d * left - c * top) / scale),
			y: toTenths((a * top - b * left) / scale),
		};
	}
}

// A send whose event also has its svg capture the pointer, so the moves and the release of a
// drag begun there reach that svg's reactions wherever the pointer goes.
export class Capture extends ViewExpression {
	constructor(send) {
		super();
		this.send = send;
	}
	parts() {
		return [this.send];
	}
	eval(context) {
		return new CapturingMessage(evalPart(this.send, context));
	}
}

export class CapturingMessage extends AbstractMessage {
	constructor(message) {
		super(message.name, message.args);
		this.message = message;
	}
	takes(event) {
		return this.message.takes(event);
	}
	// Done now, while the event is happening, as a reaction's `prevent` is.
	resolve(context) {
		const { domEvent } = context;
		if (domEvent?.pointerId !== undefined)
			svgOf(domEvent.target)?.setPointerCapture?.(domEvent.pointerId);
		return this.message.resolve(context);
	}
}
