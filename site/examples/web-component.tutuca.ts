// The web-component example as a pure-tutuca module: an emoji picker custom element, its
// emoji-click event's detail sent to the component.
//
// The JS imports emoji-picker-element (from a CDN) for its side effect, defining
// <emoji-picker>. A component module imports only tutuca's host modules and other modules'
// types, so the page that mounts this one loads that script.
import { get } from "tutuca/data";
import { button, div, eventProperty, field, h, p, send, span, when } from "tutuca/view";

export type EmojiPicker = { current: string; isPickerVisible: boolean; readonly hasEmoji: boolean };

export const EmojiPicker = {
	defaults: { current: "", isPickerVisible: false },
	queries: {
		get hasEmoji(): boolean {
			return this.current !== "";
		},
	},
	view: div(
		// The picker's CustomEvent carries the chosen emoji in detail.
		{
			class: "flex flex-col items-center gap-3",
			"on:emoji-click": send("pick", eventProperty("detail")),
		},
		when(
			field("hasEmoji"),
			span({ class: "text-8xl" }, field("current")),
			p({}, "Press Toggle picker and choose an emoji, it will show up here."),
		),
		button({ class: "btn btn-sm", "on:click": send("togglePicker") }, "Toggle picker"),
		// h makes any tag, custom elements included.
		when(field("isPickerVisible"), h("emoji-picker", {}), ""),
	),
	on: {
		togglePicker: {
			run(next, []: []) {
				next.isPickerVisible = !next.isPickerVisible;
			},
		},
		pick: {
			run(next, [detail]: [unknown]) {
				const unicode = get(detail, "unicode");
				if (typeof unicode === "string") next.current = unicode;
			},
		},
	},
};
