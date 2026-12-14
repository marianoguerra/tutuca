// The counters as a GPUI app: the components of ./counters.js, with views for a GPUI target
// (gpui/). A tag is the name the shell gives an element, an attr a method of its builder
// called with its value, `class` the methods that take nothing, `on` its events. Nothing in the components changed. The shell's base controls draw nothing
// of their own, so the look is all said here.
import { $if, field, renderEach, send } from "../../dist/tutuca.full.js";
import { gpui } from "../../gpui/src/dialect.js";
import { counterListSpec, counterSpec } from "./counters.js";

const { div, h_flex, v_flex, Button } = gpui.tags;

// Colors are the theme's, so the counters are light or dark as the system is.
const color = (name) => `theme.colors.${name}`;

// A button: its label, the message a click sends, and the colors of its background and text.
const button = (label, message, bg = color("secondary"), text = color("secondary_foreground")) =>
	Button(
		{
			class: "cursor_pointer",
			px: 12,
			py: 6,
			rounded: 6,
			bg,
			text_color: text,
			accessibility_label: label,
			on: { click: send(message) },
		},
		label,
	);

export const defineGpuiViews = (target) => {
	target.define(counterSpec, {
		main: h_flex(
			{ class: "items_center", gap: 8 },
			button("-", "dec"),
			div(
				{ w: 48, text_color: $if(field("isNegative"), color("destructive"), color("foreground")) },
				field("count"),
			),
			button("+", "inc"),
			button("remove", "remove", color("destructive"), "#FFFFFF"),
		),
	});
	target.define(counterListSpec, {
		main: v_flex(
			{
				class: "size_full",
				p: 24,
				gap: 12,
				bg: color("background"),
				text_color: color("foreground"),
			},
			div({ class: "text_xl font_bold" }, "Counters"),
			div({ text_color: color("muted_foreground") }, "Total: ", field("total")),
			h_flex({}, button("Add a counter", "add", color("primary"), color("primary_foreground"))),
			v_flex({ gap: 8 }, renderEach("counters")),
		),
	});
};
