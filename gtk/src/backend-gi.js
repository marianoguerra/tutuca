// The backend that makes real widgets, on gtkx's generated bindings (@gtkx/gi, made by
// `gtkx codegen` in the app). A tag names a class (`GtkBox` is Gtk.Box, `AdwHeaderBar` is
// Adw.HeaderBar); a property is checked against the class's GParamSpec, and an enum or flags
// value may be written as its nick (`orientation: "vertical"`, `halign: "center"`).
//
// Where a child goes depends on what holds it, by the kind of container (PLACEMENTS): in
// order (a box, a list box), in a slot (a header bar's start and end, a toolbar view's top
// and bottom), or as the one child (a window's content, a button's child).
import * as Adw from "@gtkx/gi/adw";
import * as Gdk from "@gtkx/gi/gdk";
import * as GObject from "@gtkx/gi/gobject";
import * as Gtk from "@gtkx/gi/gtk";
import {
	getClassType,
	TYPE_ENUM,
	TYPE_FLAGS,
	TYPE_INVALID,
	typeIsA,
	typeName,
	typeParent,
} from "@gtkx/runtime";
import { placementFor, TEXT_PROPERTIES } from "./placements.js";

const NAMESPACES = { Gtk, Adw };
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const upperSnake = (nick) => nick.replace(/-/g, "_").toUpperCase();

const sameValue = (a, b) =>
	a === b ||
	(Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]));

// The class of a tag, and the one closest in name when there is none.
const classes = new Map();
export const classOf = (tag) => {
	if (classes.has(tag)) return classes.get(tag);
	const match = /^(Gtk|Adw)([A-Z]\w*)$/.exec(tag);
	const cls = match === null ? undefined : NAMESPACES[match[1]][match[2]];
	if (typeof cls !== "function") {
		const near = Object.entries(NAMESPACES).flatMap(([prefix, ns]) =>
			Object.keys(ns)
				.filter((name) => /^[A-Z]/.test(name) && typeof ns[name] === "function")
				.map((name) => prefix + name),
		);
		const lower = tag.toLowerCase();
		const guess = near.find((name) => name.toLowerCase() === lower) ?? null;
		throw new Error(
			`${tag} is no widget of Gtk or Adw${guess === null ? "" : `: did you mean ${guess}?`}`,
		);
	}
	classes.set(tag, cls);
	return cls;
};

// A property's GParamSpec, by the class and the name as a view writes it (camelCase).
const specs = new Map();
const specOf = (cls, name) => {
	const key = `${cls.name} ${name}`;
	if (!specs.has(key)) specs.set(key, GObject.ObjectClass.peek(cls).findProperty(kebab(name)));
	return specs.get(key);
};

// What a value written in a view is, for the property: a nick of an enum is its value, nicks
// of flags (a string with spaces, or a list) their union.
const enumOf = (gtype) => {
	const name = typeName(gtype);
	const match = /^(Gtk|Adw)(\w+)$/.exec(name ?? "");
	const values = match === null ? undefined : NAMESPACES[match[1]][match[2]];
	if (values === undefined) throw new Error(`No enum ${name} in Gtk or Adw`);
	return values;
};
const nickValue = (values, nick, what) => {
	const value = values[upperSnake(nick)];
	if (typeof value !== "number") {
		const nicks = Object.keys(values)
			.filter((key) => Number.isNaN(Number(key)))
			.map((key) => key.toLowerCase().replace(/_/g, "-"));
		throw new Error(`${what}: "${nick}" isn't one of ${nicks.join(", ")}`);
	}
	return value;
};
const toPropertyValue = (cls, tag, name, value) => {
	const spec = specOf(cls, name);
	if (spec === null) throw new Error(`${tag} has no property ${name}`);
	const what = `${tag}'s ${name}`;
	if (typeIsA(spec.valueType, TYPE_ENUM) && typeof value === "string")
		return nickValue(enumOf(spec.valueType), value, what);
	if (typeIsA(spec.valueType, TYPE_FLAGS) && (typeof value === "string" || Array.isArray(value))) {
		const nicks = Array.isArray(value) ? value : value.split(/\s+/).filter((nick) => nick !== "");
		const values = enumOf(spec.valueType);
		return nicks.reduce((all, nick) => all | nickValue(values, nick, what), 0);
	}
	return value;
};

// Kinds of container: whether one holds a widget, and how a child is put in, moved, taken out.

// In order, among its children: a box.
const boxPlacement = {
	add(parent, child, before) {
		parent.insertChildAfter(child, before);
	},
	isAfter(parent, child, before) {
		return (before === null ? parent.getFirstChild() : before.getNextSibling()) === child;
	},
	move(parent, child, before) {
		parent.reorderChildAfter(child, before);
	},
	remove(parent, child) {
		parent.remove(child);
	},
	ordered: true,
};
// In order, each in a row the list makes (a GtkListBoxRow, a GtkFlowBoxChild): the row is what
// is moved and taken out.
const rowOf = (parent, child) => {
	const holder = child.getParent();
	return holder !== null && holder !== parent && holder.getParent() === parent ? holder : child;
};
const listPlacement = {
	add(parent, child, _before, index) {
		parent.insert(child, index);
	},
	isAfter(parent, child, before) {
		const row = rowOf(parent, child);
		const previous = before === null ? null : rowOf(parent, before);
		return (previous === null ? parent.getFirstChild() : previous.getNextSibling()) === row;
	},
	move(parent, child, _before, index) {
		const row = rowOf(parent, child);
		parent.remove(row);
		parent.insert(row, index);
	},
	remove(parent, child) {
		parent.remove(rowOf(parent, child));
	},
	ordered: true,
};
// In slots, said by each child's `slot` attr.
const slotPlacement = (slots) => ({
	add(parent, child, _before, _index, slot) {
		const put = slots[slot ?? "default"];
		if (put === undefined)
			throw new Error(
				`A ${parent.constructor.name} has no slot ${slot}: its slots are ${Object.keys(slots).join(", ")}`,
			);
		put(parent, child);
	},
	remove(parent, child) {
		if (slots.remove === undefined) parent.remove(child);
		else slots.remove(parent, child);
	},
	ordered: false,
});
// The one child, as a property.
const singlePlacement = (property) => ({
	add(parent, child, _before, index) {
		if (index > 0)
			throw new Error(`A ${parent.constructor.name} holds one widget: it was given more`);
		GObject.setProperty(parent, property, child);
	},
	remove(parent, child) {
		if (GObject.getProperty(parent, property) === child)
			GObject.setProperty(parent, property, null);
	},
	ordered: false,
});

const toolbarSlots = slotPlacement({
	top: (parent, child) => parent.addTopBar(child),
	bottom: (parent, child) => parent.addBottomBar(child),
	default: (parent, child) => parent.setContent(child),
	remove: (parent, child) => {
		if (parent.getContent() === child) parent.setContent(null);
		else parent.remove(child);
	},
});
const headerSlots = slotPlacement({
	start: (parent, child) => parent.packStart(child),
	end: (parent, child) => parent.packEnd(child),
	title: (parent, child) => parent.setTitleWidget(child),
	default: (parent, child) => parent.packStart(child),
	remove: (parent, child) => {
		if (parent.getTitleWidget() === child) parent.setTitleWidget(null);
		else parent.remove(child);
	},
});

const rowSlots = slotPlacement({
	prefix: (parent, child) => parent.addPrefix(child),
	suffix: (parent, child) => parent.addSuffix(child),
	default: (parent, child) => parent.addSuffix(child),
});

// What each kind of placements.js does, for its type: by type name.
const BEHAVIOR = {
	AdwToolbarView: toolbarSlots,
	AdwHeaderBar: headerSlots,
	GtkHeaderBar: headerSlots,
	AdwActionRow: rowSlots,
	AdwEntryRow: rowSlots,
	GtkListBox: listPlacement,
	GtkFlowBox: listPlacement,
	GtkBox: boxPlacement,
};
// The names of a widget's types, its own first: GtkListBox, GtkWidget, GInitiallyUnowned, …
const typeNamesOf = (cls) => {
	const names = [];
	for (let type = getClassType(cls); type !== 0n && type !== TYPE_INVALID; type = typeParent(type))
		names.push(typeName(type));
	return names;
};
const placementOf = (parent) => {
	const cls = parent.constructor;
	const names = typeNamesOf(cls);
	const placement = placementFor(names, (property) => {
		const spec = specOf(cls, property);
		return spec !== null && typeIsA(spec.valueType, getClassType(Gtk.Widget));
	});
	if (placement === null)
		throw new Error(`A ${names[0]} holds no widgets that this target knows how to put in it`);
	if (placement.kind === "single") return singlePlacement(placement.property);
	return BEHAVIOR[names.find((name) => Object.hasOwn(BEHAVIOR, name))];
};

export class GiBackend {
	constructor() {
		// What each parent holds, as last placed: [{ widget, slot }].
		this.placed = new WeakMap();
	}
	create(tag, props) {
		const cls = classOf(tag);
		const given = {};
		for (const [name, value] of Object.entries(props))
			given[name] = toPropertyValue(cls, tag, name, value);
		return new cls(given);
	}
	holds(widget, name, value) {
		const cls = widget.constructor;
		const now = GObject.getProperty(widget, kebab(name));
		// GTK keeps a widget's classes in an order of its own: the same ones are held.
		if (name === "cssClasses") return sameValue([...(now ?? [])].sort(), [...(value ?? [])].sort());
		return sameValue(now, toPropertyValue(cls, cls.name, name, value));
	}
	set(widget, name, value) {
		const cls = widget.constructor;
		GObject.setProperty(widget, kebab(name), toPropertyValue(cls, cls.name, name, value));
	}
	reset(widget, name) {
		const spec = specOf(widget.constructor, name);
		if (spec !== null) GObject.setProperty(widget, kebab(name), spec.getDefaultValue());
	}
	setText(widget, text) {
		const cls = widget.constructor;
		const property = TEXT_PROPERTIES.find((name) => specOf(cls, name) !== null);
		if (property === undefined)
			throw new Error(`A ${cls.name} says no text: put a GtkLabel in it for "${text}"`);
		GObject.setProperty(widget, property, text);
	}
	connect(widget, signal, handler) {
		widget.on(signal, handler);
		return { signal, handler };
	}
	disconnect(widget, { signal, handler }) {
		widget.off(signal, handler);
	}
	place(parent, entries) {
		const before = this.placed.get(parent) ?? [];
		const same =
			before.length === entries.length &&
			before.every(
				(entry, i) => entry.widget === entries[i].widget && entry.slot === entries[i].slot,
			);
		if (same) return;
		const placement = placementOf(parent);
		const staying = new Set(entries.map((entry) => entry.widget));
		for (const { widget } of before) if (!staying.has(widget)) placement.remove(parent, widget);
		if (placement.ordered) {
			let previous = null;
			entries.forEach(({ widget }, index) => {
				if (widget.getParent() === null) placement.add(parent, widget, previous, index);
				else if (!placement.isAfter(parent, widget, previous))
					placement.move(parent, widget, previous, index);
				previous = widget;
			});
		} else {
			// Slots and single children: those that stay are taken out and put back, in order.
			for (const { widget } of before) if (staying.has(widget)) placement.remove(parent, widget);
			for (const [index, { widget, slot }] of entries.entries())
				placement.add(parent, widget, null, index, slot);
		}
		this.placed.set(parent, entries);
	}
	discard(widget) {
		if (widget instanceof Gtk.Window) widget.destroy();
	}
	// Only when the focus isn't in it already (an entry's is in its text): grabbing it again
	// would select what it holds, and what is typed next would take its place.
	// A drag of the widget, as a move, showing the widget as it is while it is dragged. What it
	// carries is nothing: the target knows what is dragged (a widget of its own).
	dragSource(widget, { begin, end }) {
		const source = new Gtk.DragSource({ actions: Gdk.DragAction.MOVE });
		source.on("prepare", () => Gdk.ContentProvider.newForValue("tutuca"));
		source.on("drag-begin", () => {
			source.setIcon(new Gtk.WidgetPaintable({ widget }), 0, 0);
			begin();
		});
		source.on("drag-end", () => end());
		widget.addController(source);
		return source;
	}
	dropTarget(widget, drop) {
		const target = new Gtk.DropTarget({ actions: Gdk.DragAction.MOVE });
		target.setGtypes([GObject.TYPE_STRING]);
		target.on("drop", (_value, x, y) => drop(x, y));
		widget.addController(target);
		return target;
	}
	removeController(widget, controller) {
		widget.removeController(controller);
	}
	boundsIn(widget, ancestor) {
		const [ok, rect] = widget.computeBounds(ancestor);
		if (!ok) return null;
		return {
			left: rect.getX(),
			top: rect.getY(),
			width: rect.getWidth(),
			height: rect.getHeight(),
		};
	}
	sizeOf(widget) {
		return { width: widget.getWidth(), height: widget.getHeight() };
	}
	focus(widget) {
		if (!widget.hasFocus() && widget.getFocusChild() === null) widget.grabFocus();
	}
	read(widget) {
		const cls = widget.constructor;
		const has = (name) => specOf(cls, name) !== null;
		return {
			value: has("text") ? widget.text : has("value") ? GObject.getProperty(widget, "value") : null,
			checked: has("active") ? widget.active : null,
		};
	}
}
