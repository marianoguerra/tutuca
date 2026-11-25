// components/common/card.js as a pure-tutuca module of helpers, for the ports that build cards
// (music, http, llm): an explainer card's classes, a header with a badge, labeled inputs,
// number inputs, removable list items and the titles of sections that collapse.
//
// Not here: what card.js builds for a component's spec rather than its view (setField,
// setNumber, sectionFields, sectionQueries, sectionMessages). A port writes those handlers and
// queries itself: a spec is data, not a helper's result.
import {
	button,
	div,
	eventProperty,
	field,
	h3,
	header,
	input,
	label,
	renderIt,
	section,
	send,
	sourceKey,
	span,
	targetValue,
	when,
} from "tutuca/view";

export const BADGE = "badge badge-sm badge-soft font-semibold";
export const MONO = "font-mono text-sm";
export const TEXTAREA = "textarea textarea-bordered textarea-sm min-h-24 w-full text-sm";
export const INPUT = "input input-bordered input-sm w-full";
export const FIELD_LABEL = "flex flex-col gap-1 text-xs opacity-80";
export const PART = "text-xs font-semibold opacity-60";
export const SMALL_BUTTON = "btn btn-xs btn-ghost";

/** A card's classes, with kind (llm-request, http-response, ...) to find it by. */
export function cardClass(kind: string): string {
	return `${kind} flex flex-col gap-2 rounded-md border border-base-300 bg-base-100 p-3 text-sm`;
}
/** A card's header: its badge and what's beside it (JS: cardHeader(badge, badgeClass, ...rest)). */
export function cardHeader(badge: string, badgeClass: string, rest: unknown[]): unknown {
	return header(
		{ class: "flex flex-wrap items-center gap-2" },
		span({ class: `${BADGE} ${badgeClass}` }, badge),
		...rest,
	);
}
export function labeled(caption: string, control: unknown): unknown {
	return label({ class: FIELD_LABEL }, caption, control);
}
/** An input for the string field name, sending handler with what's typed (JS's cls is extra). */
export function textInput(
	ariaLabel: string,
	name: string,
	handler: string,
	extra: string,
): unknown {
	return input({
		class: `${INPUT} ${extra}`,
		"aria-label": ariaLabel,
		value: field(name),
		"on:input": send(handler, targetValue()),
	});
}
/** A number typed in an input, or null when it isn't one (the field then keeps what it had). */
export function typedNumber(typed: string): number | null {
	const n = Number(typed);
	return typed.trim() === "" || !Number.isFinite(n) ? null : n;
}
export function numberInput(
	ariaLabel: string,
	name: string,
	handler: string,
	extra: string,
): unknown {
	return input({
		type: "number",
		min: "0",
		step: "any",
		class: `${INPUT} tabular-nums ${extra}`,
		"aria-label": ariaLabel,
		value: field(name),
		"on:input": send(handler, targetValue()),
	});
}
export function isCount(n: number): boolean {
	return Number.isInteger(n) && n >= 0;
}

const REMOVE =
	"btn btn-xs btn-circle btn-ghost absolute -right-2 -top-2 z-10 text-error opacity-60 hover:opacity-100";
/** A part in a list, edited: the part and a × that sends remove with its index. */
export function removable(title: string, remove: string): unknown {
	return div(
		{ class: "relative" },
		renderIt(),
		button({ class: REMOVE, title, "on:click": send(remove, sourceKey()) }, "×"),
	);
}
/** A row in a list, edited: the row and, centered beside it, a × that sends remove with its index. */
export function removableRow(title: string, remove: string): unknown {
	return div(
		{ class: "removable-row flex items-center gap-1" },
		div({ class: "min-w-0 flex-1" }, renderIt()),
		button(
			{
				class: "btn btn-xs btn-square btn-ghost shrink-0 text-error opacity-60 hover:opacity-100",
				title,
				"on:click": send(remove, sourceKey()),
			},
			"×",
		),
	);
}

/** The query a section's title reads: whether section name is open. */
export function openQuery(name: string): string {
	return `${name}Open`;
}
const SECTION_TITLE = `${PART} flex cursor-pointer items-center gap-1 self-start hover:opacity-100`;
/** A titled section that collapses: clicking its title sends toggleSection with its name and
 * the click's ctrlKey, metaKey and altKey (JS reads them from ctx.event). */
export function titled(name: string, title: string, children: unknown[]): unknown {
	return section(
		{ class: "card-section flex flex-col gap-2" },
		h3(
			{ class: "contents" },
			button(
				{
					class: SECTION_TITLE,
					value: name,
					title:
						"Collapse or expand (Ctrl+click: every section; Ctrl+Alt+click: everything inside too)",
					"aria-expanded": when(field(openQuery(name)), "true", "false"),
					"on:click": send(
						"toggleSection",
						name,
						eventProperty("ctrlKey"),
						eventProperty("metaKey"),
						eventProperty("altKey"),
					),
				},
				span({ class: "w-3", "aria-hidden": "true" }, when(field(openQuery(name)), "▾", "▸")),
				title,
			),
		),
		when(field(openQuery(name)), div({ class: "flex flex-col gap-2" }, ...children), ""),
	);
}
