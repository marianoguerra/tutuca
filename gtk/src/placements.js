// Where a container's children go, as data: the backend puts them there (backend-gi.js) and the
// lint rule checks views against it (lint.js) without GTK. By type name, from the most
// particular to the least: a container is of the first kind one of its types has.
//   ordered: children in order (a box; a list box, which puts each in a row it makes)
//   slots:   each child in the slot its `slot` attr names, `default` when it names none
//   single:  the one child, as the property named (`content` for an Adwaita window, `child`)
export const PLACEMENTS = [
	["AdwToolbarView", { kind: "slots", slots: ["top", "bottom", "default"] }],
	["AdwHeaderBar", { kind: "slots", slots: ["start", "end", "title", "default"] }],
	// A row's widgets: before its title, or after it (`default`, as a row has them most).
	["AdwActionRow", { kind: "slots", slots: ["prefix", "suffix", "default"] }],
	["AdwEntryRow", { kind: "slots", slots: ["prefix", "suffix", "default"] }],
	["GtkHeaderBar", { kind: "slots", slots: ["start", "end", "title", "default"] }],
	["GtkListBox", { kind: "ordered", rows: true }],
	["GtkFlowBox", { kind: "ordered", rows: true }],
	["GtkBox", { kind: "ordered", rows: false }],
];

// The properties that hold a container's one child, tried in turn.
export const SINGLE_CHILD_PROPERTIES = ["content", "child"];

// The property a widget's text children are written to: the first of these it has.
export const TEXT_PROPERTIES = ["label", "title", "text"];

// How a widget holds children, from the names of its types (its own first) and a test of
// whether it has a widget-valued property of a name. Null when it holds none.
export const placementFor = (typeNames, hasWidgetProperty) => {
	for (const [name, placement] of PLACEMENTS) if (typeNames.includes(name)) return placement;
	for (const property of SINGLE_CHILD_PROPERTIES)
		if (hasWidgetProperty(property)) return { kind: "single", property };
	return null;
};
