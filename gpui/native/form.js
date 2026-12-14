// A component for the checks, with what the counters don't have: a text input the view
// writes to, a checkbox, and things dragged onto another. Its GPUI views are beside it.
import { component, eventChecked, eventDrag, eventValue, field, Schema, send } from "tutuca";
import { gpui } from "../src/dialect.js";

export const formSpec = component({
	name: "Form",
	model: Schema.Struct({
		name: Schema.String,
		isDone: Schema.Boolean,
		submitted: Schema.Array(Schema.String),
		dropped: Schema.String,
	}),
	messages: {
		type: { text: Schema.String },
		submit: { text: Schema.String },
		check: { isDone: Schema.Boolean },
		clear: {},
		drop: { drag: Schema.Any },
	},
}).make({
	on: {
		type: (draft, { text }) => {
			draft.name = text;
		},
		submit: (draft, { text }) => {
			draft.submitted.push(text);
			draft.name = "";
		},
		check: (draft, { isDone }) => {
			draft.isDone = isDone;
		},
		clear: (draft) => {
			draft.name = "";
		},
		drop: (draft, { drag }) => {
			draft.dropped = drag === null ? "not ours" : drag.type;
		},
	},
});

export const makeForm = (scope) =>
	scope.make(formSpec, { name: "", isDone: false, submitted: [], dropped: "" });

const { v_flex, div, Button, Checkbox, Input } = gpui.tags;

export const defineFormViews = (target) => {
	target.define(formSpec, {
		main: v_flex(
			{ class: "size_full", p: 16, gap: 8 },
			Input({
				key: "name",
				h: 28,
				border: 1,
				placeholder: "A name",
				value: field("name"),
				on: {
					change: send("type", { text: eventValue() }),
					submit: send("submit", { text: eventValue() }),
				},
			}),
			div({ key: "said" }, "Name: ", field("name")),
			Checkbox({
				key: "done",
				size: 16,
				border: 1,
				checked: field("isDone"),
				on: { change: send("check", { isDone: eventChecked() }) },
			}),
			Button({ key: "clear", on: { click: send("clear") } }, "Clear"),
			div({ key: "card", p: 8, draggable: true, dragtype: "card" }, "Drag me"),
			div(
				{ key: "place", h: 40, on: { drop: send("drop", { drag: eventDrag() }) } },
				"Dropped: ",
				field("dropped"),
			),
		),
	});
};
