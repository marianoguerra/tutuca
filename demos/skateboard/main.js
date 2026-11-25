// The skateboard configurator in the demo shell. lume-bridge.js imports lume, so Lume's elements
// are defined before the first render and the view sets their properties, not only attributes.
// The app's and the panel's sizes are sent to it as they change: a view can't read them.
import { skateboardComponents } from "../../components/skateboard/index.js";
import {
	defineLumeBridge,
	skateboardAskHandlers,
} from "../../components/skateboard/lume-bridge.js";
import { demo } from "../shell/index.js";
// biome-ignore lint/correctness/noUndeclaredDependencies: lume comes from the page's import map.
// biome-ignore lint/correctness/noUnresolvedImports: as above.
import "lume/dist/examples/LoadingIcon.js";

export const start = (document = globalThis.document) => {
	const window = document.defaultView;
	defineLumeBridge(window);
	const app = document.getElementById("app");
	const host = demo("skateboard", {
		document,
		components: skateboardComponents,
		askHandlers: skateboardAskHandlers(window),
		make: (C) => C.Skateboard({ viewportWidth: app.clientWidth, viewportHeight: app.clientHeight }),
	});
	// Each size, as message, whenever it changes.
	const watchSize = (node, message) =>
		new window.ResizeObserver(([entry]) => {
			const [box] = entry.contentBoxSize;
			host.shell.sendApp(message, [box.inlineSize, box.blockSize]);
		}).observe(node);
	watchSize(app, "resized");
	const panel = document.getElementById("ui");
	if (panel !== null) watchSize(panel, "panelResized");
	return host;
};

if (globalThis.document?.getElementById("app")) start();
