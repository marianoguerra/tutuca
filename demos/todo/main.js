import { weekOfPlans } from "../../components/todo/fixtures.js";
import { todoComponents } from "../../components/todo/index.js";
import { browserHandlers, demo } from "../shell/index.js";

export const start = (document = globalThis.document, today = browserHandlers.today()) =>
	demo("todo", { document, components: todoComponents, make: (C) => weekOfPlans(C, today) });

if (globalThis.document?.getElementById("app")) start();
