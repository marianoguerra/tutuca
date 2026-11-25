import { kanbanComponents } from "../../components/kanban/index.js";
import { sampleBoard } from "../../components/kanban/stories.js";
import { demo } from "../shell/index.js";

export const start = (document = globalThis.document) =>
	demo("kanban", { document, components: kanbanComponents, make: sampleBoard });

if (globalThis.document?.getElementById("app")) start();
