// The counters as a GTK app: the components of ./counters.js, with views for a GTK target
// (gtk/). A tag is a widget's GType name, attrs its properties, `on` its signals. Nothing in
// the components changed, and nothing is styled by hand: Adwaita's widgets and style classes
// (a boxed list of rows, flat icon buttons, `numeric`, `error`) are the look.
import { $if, field, renderEach, send } from "../../dist/tutuca.full.js";
import { gtk } from "../../gtk/src/dialect.js";
import { counterListSpec, counterSpec } from "./counters.js";

const {
	AdwActionRow,
	AdwClamp,
	AdwHeaderBar,
	AdwToolbarView,
	GtkBox,
	GtkButton,
	GtkLabel,
	GtkListBox,
} = gtk.tags;

// A button of a row: an icon, flat, centered as the HIG has a row's buttons.
const rowButton = (iconName, tooltipText, message, extra = "") =>
	GtkButton({
		slot: "suffix",
		iconName,
		tooltipText,
		valign: "center",
		class: `flat ${extra}`.trim(),
		on: { clicked: send(message) },
	});

export const defineGtkViews = (target) => {
	target.define(counterSpec, {
		main: AdwActionRow(
			{ title: "Count" },
			GtkLabel(
				{ slot: "suffix", class: $if(field("isNegative"), "numeric error", "numeric") },
				field("count"),
			),
			rowButton("list-remove-symbolic", "Decrease", "dec"),
			rowButton("list-add-symbolic", "Increase", "inc"),
			rowButton("user-trash-symbolic", "Remove", "remove", "error"),
		),
	});
	target.define(counterListSpec, {
		main: AdwToolbarView(
			{},
			AdwHeaderBar(
				{ slot: "top" },
				GtkButton({
					slot: "start",
					iconName: "list-add-symbolic",
					tooltipText: "Add a counter",
					on: { clicked: send("add") },
				}),
			),
			AdwClamp(
				{ maximumSize: 600, marginTop: 24, marginBottom: 24, marginStart: 12, marginEnd: 12 },
				GtkBox(
					{ orientation: "vertical", spacing: 24 },
					GtkListBox({ class: "boxed-list", selectionMode: "none" }, renderEach("counters")),
					GtkListBox(
						{ class: "boxed-list", selectionMode: "none" },
						AdwActionRow(
							{ title: "Total" },
							GtkLabel({ slot: "suffix", class: "numeric" }, field("total")),
						),
					),
				),
			),
		),
	});
};
