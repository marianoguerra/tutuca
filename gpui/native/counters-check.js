// The counters in the shell: clicks as the shell would say them, and what is shown read back.
// Run by bin/native.js.
import { makeRoot } from "../../examples/counters/counters.js";
import { defineGpuiViews } from "../../examples/counters/gpui-views.js";
import { gpuiApp } from "../src/shell.js";
import { drive } from "./check.js";

const steps = async ({ target, check, turn, counts, byText }) => {
	const shownCounts = () =>
		target.find((node) => node.tag === "div" && node.element.attrs.w === 48).map((n) => n.text);
	const click = async (text, index = 0) => {
		const fired = target.fire(byText(text)[index].id, "click", { click_count: 1 });
		await turn();
		return fired;
	};
	check("the shell rendered", counts.renders > 0, true);
	check("counts at start", shownCounts(), ["0", "5"]);
	const before = counts.renders;
	check("a click reaches what the render described", await click("+"), true);
	check("after +", shownCounts(), ["1", "5"]);
	check("a turn is rendered", counts.renders > before, true);
	check("total", byText("Total: 6").length, 1);
	await click("-", 1);
	check("after - on the second", shownCounts(), ["1", "4"]);
	const second = byText("+")[1].id;
	await click("remove");
	check("after remove", shownCounts(), ["4"]);
	check("the kept counter's id is the same", byText("+")[0].id, second);
	await click("Add a counter");
	check("after add", shownCounts(), ["4", "0"]);
	// Many events, one after another: the shell's script engine takes them all.
	for (let i = 0; i < 300; i++) target.fire(byText("+")[0].id, "click", {});
	await turn(300);
	check("after 300 clicks", shownCounts(), ["304", "0"]);
};

export default gpuiApp({ root: makeRoot(), views: defineGpuiViews, onStart: drive(steps) });
