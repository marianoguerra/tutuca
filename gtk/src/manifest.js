// What the GTK installed here says of its widgets, as data: each type's own properties (the
// value each holds, whether a view can write it), its own signals, its parent and interfaces.
// The lint rule (lint.js) reads it, so views are checked where GTK isn't. Made with GTK:
//   node gtk/bin/manifest.js gtk-manifest.json
import * as Adw from "@gtkx/gi/adw";
import * as GObject from "@gtkx/gi/gobject";
import * as Gtk from "@gtkx/gi/gtk";
import {
	getClassType,
	TYPE_BOOLEAN,
	TYPE_DOUBLE,
	TYPE_ENUM,
	TYPE_FLAGS,
	TYPE_FLOAT,
	TYPE_INT,
	TYPE_INT64,
	TYPE_INTERFACE,
	TYPE_INVALID,
	TYPE_LONG,
	TYPE_OBJECT,
	TYPE_STRING,
	TYPE_UINT,
	TYPE_UINT64,
	TYPE_ULONG,
	typeInterfaces,
	typeIsA,
	typeName,
	typeParent,
} from "@gtkx/runtime";

const NAMESPACES = { Gtk, Adw };
const NUMBERS = [
	TYPE_INT,
	TYPE_UINT,
	TYPE_LONG,
	TYPE_ULONG,
	TYPE_INT64,
	TYPE_UINT64,
	TYPE_FLOAT,
	TYPE_DOUBLE,
];
const WRITABLE = 2;
const CONSTRUCT_ONLY = 8;
const camel = (name) => name.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase());

// The nicks of an enum or flags type, from its values in Gtk or Adw (GtkOrientation: horizontal,
// vertical); null for one of another library.
const nicksOf = (gtype) => {
	const match = /^(Gtk|Adw)(\w+)$/.exec(typeName(gtype) ?? "");
	const values = match === null ? undefined : NAMESPACES[match[1]][match[2]];
	if (values === undefined) return null;
	return Object.keys(values)
		.filter((key) => Number.isNaN(Number(key)))
		.map((key) => key.toLowerCase().replace(/_/g, "-"));
};

const describeProperty = (spec, widgetType) => {
	const type = spec.valueType;
	const kind = typeIsA(type, TYPE_BOOLEAN)
		? "boolean"
		: typeIsA(type, TYPE_STRING)
			? "string"
			: NUMBERS.some((number) => typeIsA(type, number))
				? "number"
				: typeIsA(type, TYPE_ENUM)
					? "enum"
					: typeIsA(type, TYPE_FLAGS)
						? "flags"
						: typeIsA(type, widgetType)
							? "widget"
							: typeIsA(type, TYPE_OBJECT)
								? "object"
								: "other";
	const flags = Number(spec.flags);
	const described = {
		type: typeName(type),
		kind,
		writable: (flags & WRITABLE) !== 0,
		constructOnly: (flags & CONSTRUCT_ONLY) !== 0,
	};
	if (kind === "enum" || kind === "flags") described.nicks = nicksOf(type);
	return described;
};

export const buildManifest = () => {
	const widgetType = getClassType(Gtk.Widget);
	const types = {};
	const entry = (name) => {
		types[name] ??= { parent: null, interfaces: [], properties: {}, signals: [] };
		return types[name];
	};
	const widgets = [];
	for (const [prefix, ns] of Object.entries(NAMESPACES))
		for (const [exportName, cls] of Object.entries(ns)) {
			if (typeof cls !== "function") continue;
			let gtype;
			try {
				gtype = getClassType(cls);
			} catch {
				continue;
			}
			// Widgets only, and not the interfaces a widget may have (GtkActionable): those
			// are no tag, and what they say is in the classes that have them.
			if (typeof gtype !== "bigint" || !typeIsA(gtype, widgetType)) continue;
			if (GObject.typeFundamental(gtype) === TYPE_INTERFACE) continue;
			widgets.push(prefix + exportName);
			// Every property the class has, each under the type that owns it.
			for (const spec of GObject.ObjectClass.peek(cls).listProperties())
				entry(typeName(spec.ownerType)).properties[camel(spec.name)] = describeProperty(
					spec,
					widgetType,
				);
			for (let type = gtype; type !== 0n && type !== TYPE_INVALID; type = typeParent(type)) {
				entry(typeName(type));
				for (const iface of typeInterfaces(type)) entry(typeName(iface));
			}
		}
	// Each type's own signals, and its links.
	for (const [name, described] of Object.entries(types)) {
		const gtype = GObject.typeFromName(name);
		described.signals = GObject.signalListIds(gtype)
			.map((id) => GObject.signalName(id))
			.sort();
		const parent = typeParent(gtype);
		described.parent = parent === 0n || parent === TYPE_INVALID ? null : typeName(parent);
		described.interfaces = typeInterfaces(gtype).map(typeName);
	}
	return {
		gtk: `${Gtk.getMajorVersion()}.${Gtk.getMinorVersion()}.${Gtk.getMicroVersion()}`,
		adw: `${Adw.getMajorVersion()}.${Adw.getMinorVersion()}.${Adw.getMicroVersion()}`,
		widgets: widgets.sort(),
		types: Object.fromEntries(Object.entries(types).sort(([a], [b]) => a.localeCompare(b))),
	};
};
