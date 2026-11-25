import { threeWeeks } from "../../components/thing-tracker/fixtures.js";
import { trackerApp, trackerComponents } from "../../components/thing-tracker/index.js";
import { demo } from "../shell/index.js";

export const start = (document = globalThis.document, now = Date.now()) =>
	demo("thing-tracker", {
		document,
		components: trackerComponents,
		make: (C) =>
			trackerApp(C, {
				now,
				tz: -new Date(now).getTimezoneOffset(),
				bundles: ["habits", "hydration", "mood"],
				events: threeWeeks(),
			}),
	});

if (globalThis.document?.getElementById("app")) start();
