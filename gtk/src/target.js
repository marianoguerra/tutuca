// A target whose trees are GTK widgets. Its views are written in the `gtk` dialect: a tag is a
// GType's name, attrs are properties, `on` holds signals. A display keeps the widgets it can:
// a widget is the same from one display to the next when it is where it was (by `key`, or by
// the component it shows, or by tag among those beside it), and only what changed is written.
//
// What touches GTK is a backend (backend-gi.js on gtkx; backend-fake.js to test without it):
// this module says what to make, write, connect and place, and never calls GTK itself.
import {
	TARGET_ATTRS as CORE_TARGET_ATTRS,
	EventContext,
	eventData,
	focusedIn,
	itemsOf,
	Path,
	reactionTo,
	Target,
	Text,
} from "tutuca";
import { GTK_NS } from "./dialect.js";

// Attrs the target reads and doesn't write as properties: those every target reads, where a
// widget goes in what holds it (`slot`), and its CSS classes (`class`, written as cssClasses).
export const TARGET_ATTRS = new Set([...CORE_TARGET_ATTRS, "slot", "class"]);
// Events the target makes, that are no signal: `drop`, of what was dragged onto the widget.
export const TARGET_EVENTS = new Set(["drop"]);

// What an event's args are resolved in: the event as data (`event`: its type, and the value
// the widget holds as it happens), and the signal's own args and the widget, for an arg that
// reads what the data leaves out.
export class GtkEventContext extends EventContext {
	constructor(event, args, widget, node = null, backend = null) {
		super(event);
		this.args = args;
		this.widget = widget;
		this.node = node;
		this.backend = backend;
	}
	// Where the widgets in the reacting one that can be dragged as a dragtype are, in it, in
	// order: { left, top, width, height }. What `DropAmong` counts.
	boundsOf(dragtype) {
		if (this.node === null) return [];
		const found = [];
		const walk = (nodes) => {
			for (const node of nodes) {
				if (node.element.attrs.dragtype === dragtype) {
					const bounds = this.backend.boundsIn(node.widget, this.widget);
					if (bounds !== null) found.push(bounds);
				} else walk(node.children);
			}
		};
		walk(this.node.children);
		return found;
	}
}

// One widget of a display: the element it shows, the path of the component it is in, the text
// it says (its text children), and the widgets it holds.
export class Shown {
	constructor(element, path, identity) {
		this.element = element;
		this.path = path;
		// The component this widget is the top of, when it is one's: it is matched by it.
		this.identity = identity;
		this.text = null;
		this.children = [];
		this.widget = null;
		// The signals it is connected to, by name: the id the backend gave each.
		this.connected = new Map();
		// What makes it draggable, and a place to drop on, when it is: what the backend gave.
		this.dragSource = null;
		this.dropTarget = null;
	}
	get tag() {
		return this.element.tag;
	}
	// What it is matched by, among those beside it: its key, the component it shows, or its tag.
	get matchKey() {
		const { key } = this.element.attrs;
		if (key !== undefined && key !== null) return `key ${key}`;
		if (this.identity !== null) return `component ${this.identity} ${this.tag}`;
		return `tag ${this.tag}`;
	}
}

const propsOf = (element) => {
	const props = {};
	for (const [name, value] of Object.entries(element.attrs)) {
		if (TARGET_ATTRS.has(name) || value === undefined || value === null) continue;
		props[name] = value;
	}
	const classes = element.attrs.class;
	if (typeof classes === "string" && classes.trim() !== "")
		props.cssClasses = classes.trim().split(/\s+/);
	return props;
};

const sameValue = (a, b) =>
	a === b ||
	(Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]));

export class GtkTarget extends Target {
	// container: the widget the tree is shown in (a window); backend: what makes widgets.
	constructor(container, backend, name = "gtk") {
		super(name);
		this.ns = GTK_NS;
		this.container = container;
		this.backend = backend;
		// The widgets showing, from the top: what the next display is matched against.
		this.shown = [];
		// The shown node of each widget, for its signals: the element it shows now, and where.
		this.shownOf = new WeakMap();
		// While a display writes: what it changes is the target's doing, and no message.
		this.isDisplaying = false;
		// The drag under way, of a widget of this target's: null when there is none.
		this.drag = null;
	}
	display(tree) {
		const shown = this.build([tree], new Path());
		this.isDisplaying = true;
		try {
			this.reconcile(this.container, this.shown, shown);
		} finally {
			this.isDisplaying = false;
		}
		this.shown = shown;
		const focused = focusedIn([tree]);
		const node = focused === null ? undefined : this.find((shown) => shown.element === focused)[0];
		if (node !== undefined) this.backend.focus(node.widget);
	}

	// Build: the tree as widgets to show, each with its path.

	build(treeNodes, path) {
		return itemsOf(treeNodes, path).map(({ node, path, identity }) => {
			if (node instanceof Text)
				throw new Error(
					`Text "${node.value}" is outside of a widget: only a widget that says text (a label, a button) holds it`,
				);
			return this.buildElement(node, path, identity);
		});
	}
	buildElement(element, path, identity) {
		if (element.ns !== GTK_NS)
			throw new Error(
				`${element.tag} is not a GTK widget: write GTK views with the gtk dialect's tags`,
			);
		const shown = new Shown(element, path, identity);
		const texts = element.children.filter((child) => child instanceof Text);
		if (texts.length > 0) shown.text = texts.map((child) => child.value).join("");
		shown.children = this.build(
			element.children.filter((child) => !(child instanceof Text)),
			path,
		);
		return shown;
	}

	// Reconcile: the widgets that were, made into those to show.

	reconcile(parent, before, after) {
		const left = new Map();
		for (const old of before) {
			if (!left.has(old.matchKey)) left.set(old.matchKey, []);
			left.get(old.matchKey).push(old);
		}
		for (const node of after) {
			const match = left.get(node.matchKey)?.shift() ?? null;
			if (match !== null && match.tag === node.tag) this.update(match, node);
			else {
				if (match !== null) this.release(match);
				this.create(node);
			}
		}
		for (const olds of left.values()) for (const old of olds) this.release(old);
		this.backend.place(
			parent,
			after.map((node) => ({ widget: node.widget, slot: node.element.attrs.slot ?? null })),
		);
	}
	create(node) {
		node.widget = this.backend.create(node.tag, propsOf(node.element));
		if (node.text !== null) this.backend.setText(node.widget, node.text);
		this.shownOf.set(node.widget, node);
		this.connectAll(node, new Map());
		this.controlAll(node, null);
		this.reconcile(node.widget, [], node.children);
	}
	update(old, node) {
		node.widget = old.widget;
		this.shownOf.set(node.widget, node);
		const [was, is] = [propsOf(old.element), propsOf(node.element)];
		// Before its properties: one of them may be what says its text now.
		if (old.text !== null && node.text === null) this.backend.setText(node.widget, "");
		for (const [name, value] of Object.entries(is)) {
			// Written only when it changed, and the widget doesn't hold it already: so what the
			// user typed, and where the cursor is, stay when the view says what they did.
			if (sameValue(was[name], value)) continue;
			if (this.backend.holds(node.widget, name, value)) continue;
			this.backend.set(node.widget, name, value);
		}
		for (const name of Object.keys(was)) if (!(name in is)) this.backend.reset(node.widget, name);
		if (node.text !== old.text && node.text !== null) this.backend.setText(node.widget, node.text);
		this.connectAll(node, old.connected);
		this.controlAll(node, old);
		this.reconcile(node.widget, old.children, node.children);
	}
	// Connects the signals the element reacts to, keeping the connections it had: a handler
	// finds the element showing when the signal comes (shownOf), so it is connected once.
	connectAll(node, connected) {
		const wanted = new Set(
			Object.keys(node.element.events).filter((type) => !TARGET_EVENTS.has(type)),
		);
		for (const [signal, id] of connected) {
			if (wanted.has(signal)) node.connected.set(signal, id);
			else this.backend.disconnect(node.widget, id);
		}
		for (const signal of wanted) {
			if (node.connected.has(signal)) continue;
			const widget = node.widget;
			const id = this.backend.connect(widget, signal, (...args) =>
				this.signal(widget, signal, args),
			);
			node.connected.set(signal, id);
		}
	}
	// A widget no longer shown: its connections go, and those of what it held.
	// Makes the widget draggable, and a place to drop on, as its element says; keeps what it
	// had of these when it still says so.
	controlAll(node, old) {
		const { widget, element } = node;
		const draggable = element.attrs.draggable === true;
		node.dragSource = old?.dragSource ?? null;
		if (draggable && node.dragSource === null)
			node.dragSource = this.backend.dragSource(widget, {
				begin: () => this.dragBegin(widget),
				end: () => {
					this.drag = null;
				},
			});
		else if (!draggable && node.dragSource !== null) {
			this.backend.removeController(widget, node.dragSource);
			node.dragSource = null;
		}
		const droppable = Object.hasOwn(element.events, "drop");
		node.dropTarget = old?.dropTarget ?? null;
		if (droppable && node.dropTarget === null)
			node.dropTarget = this.backend.dropTarget(widget, (x, y) => this.dropOn(widget, x, y));
		else if (!droppable && node.dropTarget !== null) {
			this.backend.removeController(widget, node.dropTarget);
			node.dropTarget = null;
		}
	}
	release(node) {
		for (const id of node.connected.values()) this.backend.disconnect(node.widget, id);
		node.connected.clear();
		for (const controller of [node.dragSource, node.dropTarget])
			if (controller !== null) this.backend.removeController(node.widget, controller);
		for (const child of node.children) this.release(child);
		this.backend.discard(node.widget);
	}
	// The widgets showing that a predicate holds for, in order.
	find(predicate, nodes = this.shown) {
		return nodes.flatMap((node) => [
			...(predicate(node) ? [node] : []),
			...this.find(predicate, node.children),
		]);
	}

	// Dragging: what is dragged is the component of the widget, at its path, as on a page.
	dragBegin(widget) {
		const node = this.shownOf.get(widget);
		if (node === undefined) return;
		this.drag = this.dragOf(node.path, node.element.attrs.dragtype);
	}
	// A drop on a widget: a `drop` event, with the drag (null for what isn't this target's) and
	// where it was dropped, in the widget. Whether it was taken.
	dropOn(widget, x, y) {
		const node = this.shownOf.get(widget);
		if (node === undefined || this.isDisplaying) return false;
		const { width, height } = this.backend.sizeOf(widget);
		const event = eventData({
			type: "drop",
			drag: this.drag,
			pointer: { x, y },
			rect: { left: 0, top: 0, width, height },
		});
		const reaction = reactionTo(node.element.events.drop, event);
		if (reaction === null) return false;
		const message = reaction.resolve(new GtkEventContext(event, [], widget, node, this.backend));
		this.drag = null;
		this.emit(node.path, message);
		return true;
	}

	// Signals: what happened on a widget, as a message at the path of its component.

	signal(widget, signal, args) {
		if (this.isDisplaying) return undefined;
		const node = this.shownOf.get(widget);
		if (node === undefined) return undefined;
		const event = eventData({ type: signal, ...this.backend.read(widget) });
		const reaction = reactionTo(node.element.events[signal], event);
		if (reaction === null) return undefined;
		const message = reaction.resolve(new GtkEventContext(event, args, widget, node, this.backend));
		this.emit(node.path, message);
		// A signal that asks whether it was handled (close-request) is told it was by `prevent`.
		return reaction.prevent === true ? true : undefined;
	}
}
