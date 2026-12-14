// A target whose trees are GPUI elements, in gpui-shell. Its views are written in the `gpui`
// dialect: a tag is a shell builder's name, an attr a method of it called with the attr's value
// (`px: 12`, `checked: field("isDone")`), `class` the methods that take nothing
// (`class: "size_full items_center"`), and `on` holds its events.
//
// The shell keeps no element: a view describes all of them again each time it renders, with
// fresh builders. So a display only keeps what to show (`shown`) and asks for a render, and
// `describe` makes the builders when the shell asks. What must last between renders is what
// the shell names by `id` (each element has one, the same while it is where it was) and the
// state of inputs, which this target makes, keeps by id and releases.
//
// What touches the shell is a backend (backend-shell.js in it; backend-fake.js to test
// without it): this module never calls the shell itself.
import { Drag, Element, EventContext, Path, PathNode, reactionTo, Target, Text } from "tutuca";
import { GPUI_NS, STATE_EVENTS } from "./dialect.js";

// Attrs the target reads and doesn't call as methods.
export const TARGET_ATTRS = new Set(["key", "draggable", "dragtype"]);
// Attrs of an element with state that are written to its state: no methods of the element.
export const STATE_ATTRS = new Set(["value", "placeholder"]);
// Events the target makes itself, that are no `on_<type>` of a builder.
export const TARGET_EVENTS = new Set(["drop"]);
// Events that are of one mouse button: the shell is told which, and it is the left one.
const BUTTON_EVENTS = new Set(["mouse_down", "mouse_up"]);
// What a dragged element carries, as the shell drags strings: its id after this.
const DRAG_PREFIX = "tutuca-drag:";

// One element of a display: what it shows, the path of the component it is in, its id, and
// what it holds (elements, and the texts between them, in order).
export class Shown {
	constructor(element, path, id) {
		this.element = element;
		this.path = path;
		this.id = id;
		this.children = [];
	}
	get tag() {
		return this.element.tag;
	}
	// What it says: its text children, joined.
	get text() {
		return this.children.filter((child) => typeof child === "string").join("");
	}
}

// The state of an element kept between renders: what the backend made, and the value the view
// last said, so it is written again only when the view changes it.
class Kept {
	constructor(state, value) {
		this.state = state;
		this.value = value;
	}
}

const saidValue = (element) => {
	const { value } = element.attrs;
	return value === undefined || value === null ? null : String(value);
};

export class GpuiTarget extends Target {
	// backend: what makes builders and states; notify: called when there is something new to
	// describe (the shell's `cx.notify`).
	constructor(backend, notify = () => {}, name = "gpui") {
		super(name);
		this.ns = GPUI_NS;
		this.backend = backend;
		this.notify = notify;
		// What is showing, from the top, and each of them by id.
		this.shown = [];
		this.byId = new Map();
		// The states kept, by the id of the element that shows each: Kept.
		this.states = new Map();
		// What the last description reacts to, by id and event type: what a builder was given.
		this.handlers = new Map();
		// While a display writes to a state: what it says of it is the target's doing.
		this.isDisplaying = false;
	}
	display(tree) {
		const shown = this.build([tree], new Path(), "t").filter((node) => node instanceof Shown);
		const byId = new Map();
		const index = (nodes) => {
			for (const node of nodes) {
				if (!(node instanceof Shown)) continue;
				if (byId.has(node.id))
					throw new Error(`Two ${node.tag} have the key ${node.element.attrs.key}: ${node.id}`);
				byId.set(node.id, node);
				index(node.children);
			}
		};
		index(shown);
		this.isDisplaying = true;
		try {
			this.keepStates(byId);
		} finally {
			this.isDisplaying = false;
		}
		this.shown = shown;
		this.byId = byId;
		this.notify();
	}

	// Build: the tree as what to show, each element with its path and its id.

	build(nodes, path, id) {
		return nodes.flatMap((node, index) => {
			if (node instanceof PathNode)
				return this.build(
					node.children,
					path.concat(new Path(node.steps)),
					`${id}/${node.identity}`,
				);
			if (node instanceof Element) return [this.buildElement(node, path, id, index)];
			if (node instanceof Text) return [String(node.value)];
			throw new TypeError(`Not a node of a static tree: ${node}`);
		});
	}
	buildElement(element, path, parentId, index) {
		if (element.ns !== GPUI_NS)
			throw new Error(
				`${element.tag} is not a GPUI element: write GPUI views with the gpui dialect's tags`,
			);
		const { key } = element.attrs;
		// An id is where the element is: its key, or its place, in what holds it.
		const id = `${parentId}.${key === undefined || key === null ? index : `k${key}`}`;
		const shown = new Shown(element, path, id);
		shown.children = this.build(element.children, path, id);
		return shown;
	}

	// States: made for the elements that show one, written when the view changes what it says,
	// and released with the element. Made here and never in `describe`: the shell makes none
	// while it renders.

	keepStates(byId) {
		for (const [id, kept] of this.states) {
			const node = byId.get(id);
			if (node !== undefined && this.backend.stateOf(node.tag) !== null) continue;
			this.backend.releaseState(kept.state);
			this.states.delete(id);
		}
		for (const [id, node] of byId) {
			if (this.backend.stateOf(node.tag) === null) continue;
			const value = saidValue(node.element);
			const kept = this.states.get(id);
			if (kept === undefined) {
				const { placeholder } = node.element.attrs;
				const state = this.backend.makeState(node.tag, { value, placeholder });
				for (const type of STATE_EVENTS)
					this.backend.onState(state, type, (payload) => this.stateEvent(id, type, payload));
				this.states.set(id, new Kept(state, value));
				continue;
			}
			// Written only when the view changed it, and the state doesn't hold it already: so
			// what the user typed, and where the cursor is, stay when the view says what they did.
			if (value !== null && value !== kept.value && this.backend.valueOf(kept.state) !== value)
				this.backend.setValue(kept.state, value);
			kept.value = value;
		}
	}
	stateEvent(id, type, payload) {
		this.backend.entered();
		if (this.isDisplaying) return;
		const node = this.byId.get(id);
		const kept = this.states.get(id);
		if (node === undefined || kept === undefined) return;
		this.react(node, type, { value: this.backend.valueOf(kept.state) }, payload, null);
	}

	// Describe: what is showing as builders, made new. What the shell's render returns.

	describe() {
		this.handlers = new Map();
		const tops = this.shown.map((node) => this.describeNode(node));
		if (tops.length === 1) return tops[0];
		const group = this.backend.element("div", "t", null);
		for (const top of tops) group.child(top);
		return group;
	}
	describeNode(node) {
		if (typeof node === "string") return node;
		const { element, id } = node;
		const state = this.states.get(id)?.state ?? null;
		const builder = this.backend.element(node.tag, id, state);
		for (const [name, value] of Object.entries(element.attrs)) {
			if (TARGET_ATTRS.has(name) || (state !== null && STATE_ATTRS.has(name))) continue;
			if (value === null || value === undefined) continue;
			if (name === "class") {
				// The methods that take nothing, by name: `class: "size_full items_center"`.
				for (const flag of String(value)
					.split(/\s+/)
					.filter((flag) => flag !== ""))
					this.call(node, builder, flag, []);
			} else this.call(node, builder, name, [this.backend.resolve(value)]);
		}
		for (const type of Object.keys(element.events)) {
			if (TARGET_EVENTS.has(type) || (state !== null && STATE_EVENTS.includes(type))) continue;
			const method = `on_${type}`;
			if (typeof builder[method] !== "function")
				throw new Error(`${node.tag} has no ${method}: it can't react to ${type}`);
			const handler = (payload, cx) => this.event(id, type, payload, cx);
			this.handlers.set(`${id} ${type}`, handler);
			if (BUTTON_EVENTS.has(type)) builder[method]("left", handler);
			else builder[method](handler);
		}
		if (element.attrs.draggable === true) builder.drag_paths([DRAG_PREFIX + id]);
		if (Object.hasOwn(element.events, "drop")) {
			const handler = (payload, cx) => this.dropOn(id, payload, cx);
			this.handlers.set(`${id} drop`, handler);
			builder.on_drop(handler);
		}
		for (const child of node.children) builder.child(this.describeNode(child));
		return builder;
	}

	call(node, builder, name, args) {
		if (typeof builder[name] !== "function")
			throw new Error(`${node.tag} has no ${name}: an attr is a method of its builder`);
		builder[name](...args);
	}

	// Events: what happened on an element, as a message at the path of its component.

	// What the shell says of an event, as the data a message reads: a control's new value is
	// `checked`, a pointer's place in the element is `pointer`, in the element's `rect`.
	event(id, type, payload, cx) {
		this.backend.entered();
		const node = this.byId.get(id);
		if (node === undefined) return;
		const data = {};
		if (typeof payload === "boolean") data.checked = payload;
		else if (typeof payload === "string") data.value = payload;
		else if (payload !== null && typeof payload === "object") {
			Object.assign(data, payload);
			const { local_position: at, bounds } = payload;
			if (at) data.pointer = { x: at.x, y: at.y };
			if (bounds) data.rect = { left: 0, top: 0, width: bounds.width, height: bounds.height };
		}
		this.react(node, type, data, payload, cx);
	}
	// A drop on an element: a `drop` event with the drag, when what was dropped is of this
	// target's; null for what isn't (files of the desktop: their `paths` are in the event).
	dropOn(id, payload, cx) {
		this.backend.entered();
		const node = this.byId.get(id);
		if (node === undefined) return;
		const paths = payload?.paths ?? [];
		const draggedId = paths.find((path) => path.startsWith(DRAG_PREFIX))?.slice(DRAG_PREFIX.length);
		const dragged = draggedId === undefined ? undefined : this.byId.get(draggedId);
		const drag =
			dragged === undefined
				? null
				: new Drag(
						dragged.path,
						dragged.element.attrs.dragtype ?? null,
						dragged.path.getIn(this.renderedRoot),
					);
		this.react(node, "drop", { drag, paths }, payload, cx);
	}
	react(node, type, data, payload, cx) {
		const event = { type, value: null, checked: null, pointer: null, rect: null, ...data };
		const reaction = reactionTo(node.element.events[type], event);
		if (reaction === null) return;
		// The shell tells every element around the one it happened on: the innermost that
		// reacts is the only one that does.
		cx?.stop_propagation?.();
		this.emit(node.path, reaction.resolve(new GpuiEventContext(event, payload, node)));
	}
	// What a test does as the user: the event of a type on the element of an id, as the shell
	// would say it to what the last description gave it. Whether something reacts to it.
	fire(id, type, payload = {}) {
		const handler = this.handlers.get(`${id} ${type}`);
		if (handler === undefined) return false;
		handler(payload, { stop_propagation() {} });
		return true;
	}
	// The elements showing that a predicate holds for, in order.
	find(predicate, nodes = this.shown) {
		return nodes.flatMap((node) =>
			node instanceof Shown
				? [...(predicate(node) ? [node] : []), ...this.find(predicate, node.children)]
				: [],
		);
	}
}

// What an event's args are resolved in: the event as data, and what the shell said of it
// (`payload`) and the element reacting (`node`), for an arg that reads what the data leaves out.
export class GpuiEventContext extends EventContext {
	constructor(event, payload, node) {
		super(event);
		this.payload = payload;
		this.node = node;
	}
}
