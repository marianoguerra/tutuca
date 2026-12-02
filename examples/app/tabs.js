// Tabs: one of several components shown at a time, whatever they are.
import {
	$if,
	abstractPath,
	component,
	each,
	field,
	html,
	local,
	render,
	Schema,
	selectedItem,
	send,
	ViewExpression,
} from "../../dist/tutuca.full.js";

export const tabsSpec = component({
	name: "Tabs",
	model: Schema.Struct({
		titles: Schema.Array(Schema.String),
		panels: Schema.Array(Schema.Component()),
		current: Schema.Number.annotate({ "tutuca/sync": "local" }),
	}),
	messages: { select: { index: Schema.Int } },
}).make({
	on: {
		select: (draft, args) => {
			draft.current = args.index;
		},
	},
});

// A view expression of this example's own: whether two parts give the same value. A new kind
// of expression is a subclass of ViewExpression.
export class Equals extends ViewExpression {
	constructor(left, right) {
		super();
		this.left = left;
		this.right = right;
	}
	// What it is made of, for whoever goes over a view (lint, walk).
	parts() {
		return [this.left, this.right];
	}
	eval(context) {
		return this.left.eval(context) === this.right.eval(context);
	}
}

const { div, nav, button } = html.tags;

export const defineTabsViews = (target) => {
	target.define(tabsSpec, {
		main: div(
			{ class: "tabs-holder flex flex-col gap-4" },
			nav(
				{ class: "tabs tabs-border", role: "tablist" },
				each(
					"titles",
					button(
						{
							class: $if(
								new Equals(local("key"), field("current")),
								"tab selected tab-active",
								"tab",
							),
							on: { click: send("select", { index: local("key") }) },
						},
						local("value"),
					),
				),
			),
			// The panel that `current` names now: an abstract path, resolved on each render.
			div({ class: "panel" }, render(abstractPath(selectedItem("panels", "current")))),
		),
	});
};
