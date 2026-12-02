// The counters' stories, run with each of their views: the page's, with no page, the
// terminal's, and margaui's.
import { test } from "node:test";
import { TextTarget } from "../../dist/tutuca.full.js";
import { TuiTarget } from "../../dist/tutuca.tui.js";
import { defineViews as defineMargauiViews } from "../margaui/views.js";
import { testExample } from "../run-stories.js";
import { defineTuiViews } from "./tui-views.js";

testExample(test, "counters", await import("./stories.js"), {
	targets: {
		"the terminal's views": () => {
			const target = new TuiTarget();
			defineTuiViews(target);
			return target;
		},
		"margaui's views": () => {
			const target = new TextTarget("dom");
			defineMargauiViews(target);
			return target;
		},
	},
});
