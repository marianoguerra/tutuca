import { notesComponents } from "../../components/notes/index.js";
import { demo } from "../shell/index.js";

export const start = (document = globalThis.document) =>
	demo("notes", { document, components: notesComponents, make: (C) => C.Notes() });

if (globalThis.document?.getElementById("app")) start();
