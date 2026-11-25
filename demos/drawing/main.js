import { drawingComponents } from "../../components/drawing/index.js";
import { houseDrawing } from "../../components/drawing/stories.js";
import { demo } from "../shell/index.js";

export const start = (document = globalThis.document) =>
	demo("drawing", { document, components: drawingComponents, make: houseDrawing });

if (globalThis.document?.getElementById("app")) start();
