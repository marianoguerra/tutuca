import { studio, studioComponents } from "../../components/json-schema/studio.js";
import { demo } from "../shell/index.js";

export const start = (document = globalThis.document) => {
	const host = demo("json-schema", { document, components: studioComponents, make: studio });
	// Edits happen inside the editor, which doesn't tell the studio: infer after each one. Making
	// the editor notify would take a handler on every json component a notify bubbles through.
	host.listen((record) => {
		const studio = host.shell.wrapped ? host.root?.target : host.root;
		if (record.kind === "transition" && record.committed && studio?.isStale) {
			host.shell.sendApp("regenerate");
		}
	});
	return host;
};

if (globalThis.document?.getElementById("app")) start();
