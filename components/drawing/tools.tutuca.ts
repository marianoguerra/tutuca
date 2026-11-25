// components/drawing/tools.js as a pure-tutuca module of helpers: what the drawing and the canvas
// share of their toolbars, the tool buttons and how a paint's swatch looks.
//
// A tool here is a record, { id, icon, label, shape } (JS: an array [id, icon, label, shape]).
// toolButtons is a function, so each toolbar that calls it gets its own nodes.
import { button, each, field, send, targetValue } from "tutuca/view";

export const TOOL_ON = "btn btn-sm btn-square btn-primary join-item";
export const TOOL_OFF = "btn btn-sm btn-square join-item";

/** A toolbar's tool: its id, icon, label and the shape it draws ("" for none). */
export type Tool = { id: string; icon: string; label: string; shape: string };
/** A tool's button, for the toolButtons query: pressed when it's current. */
export type ToolButton = { id: string; icon: string; label: string; cls: string };

/** A tool as its toolbar button: pressed when it's current. */
export function toolButton(tool: Readonly<Tool>, current: string): ToolButton {
	return {
		id: tool.id,
		icon: tool.icon,
		label: tool.label,
		cls: tool.id === current ? TOOL_ON : TOOL_OFF,
	};
}
/** The buttons of the toolButtons query, each sending setTool with its id. */
export function toolButtons(): unknown {
	return each(
		field("toolButtons"),
		button(
			{
				class: field("cls"),
				title: field("label"),
				"aria-label": field("label"),
				value: field("id"),
				"on:click": send("setTool", targetValue()),
			},
			field("icon"),
		),
	);
}
// A paint's swatch: its color, or white struck through in red for none.
const NONE_STYLE = "background:repeating-linear-gradient(45deg,#fff 0 3px,#ef4444 3px 5px)";
export function swatchStyle(paint: string): string {
	return paint === "none" ? NONE_STYLE : `background:${paint}`;
}
