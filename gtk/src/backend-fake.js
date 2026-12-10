// A backend with no GTK: a widget is a plain object (its tag, its properties, its text, the
// widgets it holds and in which slot), and each thing done to one is written in `log`. For
// testing GtkTarget anywhere. `emit(widget, signal, ...args)` is the user doing something.
export class FakeWidget {
	constructor(id, tag, props) {
		this.id = id;
		this.tag = tag;
		this.props = { ...props };
		this.text = null;
		this.children = []; // [{ widget, slot }]
		this.handlers = new Map(); // id → { signal, handler }
		this.discarded = false;
		this.focused = false;
	}
	get childWidgets() {
		return this.children.map((entry) => entry.widget);
	}
	toString() {
		return `${this.tag}#${this.id}`;
	}
}

export class FakeBackend {
	constructor() {
		this.log = [];
		this.nextId = 1;
		this.nextHandler = 1;
	}
	window(tag = "AdwApplicationWindow") {
		return new FakeWidget(0, tag, {});
	}
	create(tag, props) {
		const widget = new FakeWidget(this.nextId++, tag, props);
		this.log.push(["create", String(widget), props]);
		return widget;
	}
	holds(widget, name, value) {
		const now = widget.props[name];
		return (
			now === value ||
			(Array.isArray(now) &&
				Array.isArray(value) &&
				now.length === value.length &&
				now.every((x, i) => x === value[i]))
		);
	}
	set(widget, name, value) {
		this.log.push(["set", String(widget), name, value]);
		widget.props[name] = value;
	}
	reset(widget, name) {
		this.log.push(["reset", String(widget), name]);
		delete widget.props[name];
	}
	setText(widget, text) {
		this.log.push(["text", String(widget), text]);
		widget.text = text;
	}
	connect(widget, signal, handler) {
		const id = this.nextHandler++;
		widget.handlers.set(id, { signal, handler });
		this.log.push(["connect", String(widget), signal]);
		return id;
	}
	disconnect(widget, id) {
		const { signal } = widget.handlers.get(id);
		widget.handlers.delete(id);
		this.log.push(["disconnect", String(widget), signal]);
	}
	place(parent, entries) {
		const before = parent.childWidgets;
		const after = entries.map((entry) => entry.widget);
		const same = before.length === after.length && before.every((widget, i) => widget === after[i]);
		if (!same) this.log.push(["place", String(parent), after.map(String)]);
		parent.children = entries;
	}
	discard(widget) {
		widget.discarded = true;
		this.log.push(["discard", String(widget)]);
	}
	focus(widget) {
		widget.focused = true;
	}
	// A widget's drag source and drop target: what is called as a drag of it begins and ends,
	// and as something is dropped on it. `bounds` and `size` are what a test says of its layout.
	dragSource(widget, { begin, end }) {
		widget.dragSource = { begin, end };
		this.log.push(["drag source", String(widget)]);
		return widget.dragSource;
	}
	dropTarget(widget, drop) {
		widget.dropTarget = { drop };
		this.log.push(["drop target", String(widget)]);
		return widget.dropTarget;
	}
	removeController(widget, controller) {
		if (widget.dragSource === controller) widget.dragSource = null;
		if (widget.dropTarget === controller) widget.dropTarget = null;
		this.log.push(["remove controller", String(widget)]);
	}
	boundsIn(widget, _ancestor) {
		return widget.bounds ?? null;
	}
	sizeOf(widget) {
		return widget.size ?? { width: 0, height: 0 };
	}
	// The user dragging one widget onto another, and dropping it at a point of it.
	dragOnto(dragged, target, x, y) {
		dragged.dragSource.begin();
		const taken = target.dropTarget?.drop(x, y) ?? false;
		dragged.dragSource?.end();
		return taken;
	}
	// What the widget holds as an event happens: what an event's `value` and `checked` read.
	read(widget) {
		const { text, value, active } = widget.props;
		return { value: text ?? value ?? null, checked: active ?? null };
	}

	// The user doing something.
	emit(widget, signal, ...args) {
		let result;
		for (const entry of widget.handlers.values())
			if (entry.signal === signal) result = entry.handler(...args, widget) ?? result;
		return result;
	}
	type(widget, text) {
		widget.props.text = text;
		return this.emit(widget, "changed");
	}
	toggle(widget, active) {
		widget.props.active = active;
		return this.emit(widget, "toggled");
	}
	// The widgets under one, as text: `GtkBox(GtkLabel "2", GtkButton "+")`.
	describe(widget) {
		const text = widget.text === null ? "" : ` ${JSON.stringify(widget.text)}`;
		const inside = widget.children.map(({ widget: child, slot }) =>
			slot === null ? this.describe(child) : `${slot}:${this.describe(child)}`,
		);
		return `${widget.tag}${text}${inside.length > 0 ? `(${inside.join(", ")})` : ""}`;
	}
}
