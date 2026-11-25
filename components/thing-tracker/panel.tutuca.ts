// The chrome of a full screen panel (components/thing-tracker/panel.js), for the panels' ports
// to import for its value. Each panel writes the messages of panel.js's closing() itself
// (requestClose, key, keepEditing, discard): a component's messages are its own data.
import { button, div, eventKey, field, footer, h2, header, p, send, when } from "tutuca/view";

// common.js's MUTED, written out: an import of ./common.tutuca here would be resolved against the
// importing panel's folder, not this one's (a loader bug, see the porting report), so it can't
// load from panels/.
const MUTED_TEXT = "text-base-content/60";

/** The chrome of a full screen panel; progress "" for none, foot its footer's children. */
export function panel(
	title: unknown,
	description: unknown,
	extra: unknown,
	progress: unknown,
	body: unknown,
	foot: unknown[],
): unknown {
	return div(
		{
			class: "absolute inset-0 z-40 flex flex-col bg-base-100",
			role: "dialog",
			"aria-modal": "true",
			"on:keydown": send("key", eventKey()),
		},
		header(
			{ class: "shrink-0 border-b border-base-300 pt-2 pb-2" },
			div(
				{ class: "mx-auto flex max-w-2xl items-center gap-2 px-3" },
				button(
					{
						class: "btn btn-ghost btn-square",
						"aria-label": "Close",
						"on:click": send("requestClose"),
					},
					"✕",
				),
				div(
					{ class: "min-w-0 flex-1" },
					div({ class: "truncate text-sm font-medium" }, title),
					when(description, div({ class: `truncate text-xs ${MUTED_TEXT}` }, description), ""),
				),
				extra,
			),
		),
		progress === ""
			? ""
			: div(
					{ class: "h-0.5 bg-base-200" },
					div({ class: "h-full bg-primary transition-all", style: progress }),
				),
		div(
			{ class: "min-h-0 flex-1 overflow-y-auto overscroll-contain" },
			div({ class: "mx-auto max-w-2xl px-4 py-4" }, body),
		),
		footer(
			{ class: "shrink-0 border-t border-base-300 pt-3 pb-3" },
			div({ class: "mx-auto flex max-w-2xl gap-2 px-4" }, ...foot),
		),
		when(
			field("confirming"),
			div(
				{ class: "absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4" },
				div(
					{
						class:
							"grid w-full max-w-xs gap-4 rounded-lg border border-base-300 bg-base-100 p-6 shadow-lg",
						role: "alertdialog",
					},
					div(
						{ class: "flex flex-col gap-2" },
						h2({ class: "text-lg leading-none font-semibold" }, field("confirmTitle")),
						p({ class: `text-sm ${MUTED_TEXT}` }, field("confirmText")),
					),
					div(
						{ class: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" },
						button(
							{ class: "btn btn-outline btn-sm", "on:click": send("keepEditing") },
							field("keepLabel"),
						),
						button({ class: "btn btn-error btn-sm", "on:click": send("discard") }, "Discard"),
					),
				),
			),
			"",
		),
	);
}
