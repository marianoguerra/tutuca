// The skateboard configurator: Lume's elements defined, the bridge's two elements, a dev Host
// with the Skateboard's asks, and the window's and the panel's sizes sent to it as they change
// (a view has no way to read them).
import { skateboardComponents } from "../../components/skateboard/index.js";
import {
	defineLumeBridge,
	skateboardAskHandlers,
} from "../../components/skateboard/lume-bridge.js";
import { DevChecks } from "../../src/tutuca.dev.js";
import { Host, isProblem } from "../../src/tutuca.js";
// biome-ignore lint/correctness/noUndeclaredDependencies: lume comes from the page's import map.
// biome-ignore lint/correctness/noUnresolvedImports: as above.
import "lume/dist/examples/LoadingIcon.js";

export const start = (window = globalThis.window) => {
	const { document } = window;
	// Lume's elements are defined (lume-bridge.js imports lume) before the first render, so the
	// view sets their properties, not only attributes.
	defineLumeBridge(window);

	const host = new Host({ document, rootNode: document.getElementById("app"), checks: DevChecks });
	host.scope.register(skateboardComponents);
	host.scope.registerAskHandlers(skateboardAskHandlers(window));
	host.listen((record) => {
		if (isProblem(record)) console.error(record.outcome ?? record.type, record);
	});
	host.start(
		host.scope.components.Skateboard({
			viewportWidth: window.innerWidth,
			viewportHeight: window.innerHeight,
		}),
	);

	window.addEventListener("resize", () =>
		host.send("resized", [window.innerWidth, window.innerHeight]),
	);
	const observer = new window.ResizeObserver(([entry]) => {
		const [box] = entry.contentBoxSize;
		host.send("panelResized", [box.inlineSize, box.blockSize]);
	});
	observer.observe(document.getElementById("ui"));
	return host;
};

if (globalThis.document?.getElementById("app")) start();
