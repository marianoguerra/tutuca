// What the counters don't have, in the shell: an input's state made, written and released by
// the target, a checkbox, and a drop of something dragged. Run by bin/native.js.
import { ComponentScope, message, Path } from "tutuca";
import { gpuiApp } from "../src/shell.js";
import { drive } from "./check.js";
import { defineFormViews, formSpec, makeForm } from "./form.js";

const scope = new ComponentScope("form");
scope.registerComponent(formSpec);

const steps = async ({ target, host, check, turn, byKey }) => {
	const state = () => target.states.get(byKey("name").id)?.state;
	const send = async (name, args) => {
		host.arrive(new Path(), message(name, args));
		await turn();
	};
	check("the input has a state", typeof state()?.value, "function");
	check("it starts empty", state().value(), "");
	const first = state();
	await send("type", { text: "Ada" });
	check("a value the view changes is written to the state", state().value(), "Ada");
	check("the state is the same one", state() === first, true);
	check("writing it sent no message back", host.root.name, "Ada");
	check("what the view says of it is shown", byKey("said").text, "Name: Ada");
	target.fire(byKey("clear").id, "click", {});
	await turn();
	check("cleared", state().value(), "");
	target.fire(byKey("done").id, "change", true);
	await turn();
	check("a checkbox's change is its new value", host.root.isDone, true);
	target.fire(byKey("place").id, "drop", { paths: [`tutuca-drag:${byKey("card").id}`] });
	await turn();
	check("a drop of a dragged element is its drag", host.root.dropped, "card");
	check("and is shown", byKey("place").text, "Dropped: card");
};

export default gpuiApp({ root: makeForm(scope), views: defineFormViews, onStart: drive(steps) });
