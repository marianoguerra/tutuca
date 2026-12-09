// A picker: it offers every other example of the app, and becomes the one that is picked. What
// it offers is data, a name and what it is called; nothing is made until it is picked. Making
// one is not the picker's to know: it asks, and whoever answers in its scope makes it (app.js).
import {
	$if,
	component,
	each,
	field,
	html,
	local,
	property,
	Schema,
	send,
} from "../../dist/tutuca.full.js";
import { makeExample } from "./asks.js";

export const pickerSpec = component({
	name: "Picker",
	model: Schema.Struct({
		options: Schema.Array(Schema.Struct({ label: Schema.String, example: Schema.String })),
		// The label of the one being made, while it is; and why the last one wasn't.
		making: Schema.String.annotate({ "tutuca/sync": "none" }),
		error: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: { pick: { index: Schema.Int } },
	// The ask it uses: what it is answered with is held to what the ask says comes of it.
	uses: { makeExample },
	queries: { isMaking: Schema.Boolean },
}).make({
	queries: {
		get isMaking() {
			return this.making !== "";
		},
	},
	on: {
		pick: {
			run: (draft, { index }, context) => {
				const option = draft.options[index];
				if (option === undefined || draft.making !== "") return;
				draft.making = option.label;
				draft.error = "";
				context.ask(makeExample, { example: option.example });
			},
			emits: { ask: [makeExample] },
		},
	},
	answers: {
		makeExample: {
			// What was made takes the picker's place, wherever the picker is.
			ok: { replace: true, run: (_picker, made) => made },
			error: (draft, error) => {
				draft.making = "";
				draft.error = String(error?.message ?? error);
			},
			unhandled: (draft) => {
				draft.making = "";
				draft.error = "Nobody here makes examples.";
			},
		},
	},
});

const { div, p, button } = html.tags;

export const definePickerViews = (target) => {
	target.define(pickerSpec, {
		main: div(
			{ class: "picker flex flex-col gap-3" },
			p({}, "Pick what this tab becomes:"),
			div(
				{ class: "grid gap-2 sm:grid-cols-2" },
				each(
					"options",
					button(
						{
							class: "option btn btn-outline justify-start",
							disabled: field("isMaking"),
							on: { click: send("pick", { index: local("key") }) },
						},
						property(local("value"), "label"),
					),
				),
			),
			$if(field("making"), p({ class: "text-sm opacity-60" }, "Making ", field("making"), "…")),
			$if(field("error"), p({ class: "text-sm text-error" }, field("error"))),
		),
	});
};
