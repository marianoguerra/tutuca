// Every demo's component tree and the agents on it, in the drawer the 🌳 button in the corner
// opens (components/trail): the tree is read again whenever the app renders while it's open, an
// agent drives the live app, and the model picked in one is kept in ?model=.
import { mountDrawer } from "../../components/trail/drawer.js";
import { attachTrail } from "../../components/trail/live.js";
import { agentHandlersOf, rememberModel } from "./agents.js";

const TRAIL_CSS = new URL("../../components/trail/trail.css", import.meta.url).href;
// The trail's styles, once per page (the canvas and the workshop link them already).
const linkTrailCss = (document) => {
	const linked = [...document.querySelectorAll('link[rel="stylesheet"]')].some(
		(link) => link.href === TRAIL_CSS || link.getAttribute("href")?.endsWith("trail/trail.css"),
	);
	if (linked || document.head === null) return;
	const link = document.createElement("link");
	link.rel = "stylesheet";
	link.href = TRAIL_CSS;
	document.head.append(link);
};

// The drawer, with the trail of host in it. options are attachTrail's (components, askHandlers,
// extraAsks, delay), askHandlers the agents' against the page's API unless given; key is where
// the page remembers whether the drawer was open. Returns
// { drawer, trail, specs, attach(host) }: trail is attachTrail's for the host it's on now (null
// before the first), specs what the page compiles the classes of, and attach moves the trail to
// another host (a page that makes a new one for each thing it shows).
export const mountTree = (
	document,
	host,
	{ key = null, askHandlers = agentHandlersOf(document), ...options } = {},
) => {
	linkTrailCss(document);
	const drawer = mountDrawer(document, { title: "Component tree", key });
	const tree = { drawer, trail: null, specs: [], attach: null };
	tree.attach = (next) => {
		if (tree.trail !== null) {
			tree.trail.stop();
			drawer.treeNode.replaceChildren();
			drawer.tracesNode.replaceChildren();
		}
		const trail = attachTrail({
			document,
			host: next,
			treeNode: drawer.treeNode,
			tracesNode: drawer.tracesNode,
			onTraces: drawer.setTraces,
			// A drag renders on every move: the tree is read once it stops for a moment.
			delay: 150,
			askHandlers,
			...options,
			active: drawer.isOpen,
		});
		rememberModel(document, trail.tree, (model) => trail.tree.send("useModel", [model]));
		tree.trail = trail;
		tree.specs = trail.specs;
		return trail;
	};
	drawer.onOpen(() => tree.trail?.refresh({ stale: true }));
	if (host !== null) tree.attach(host);
	return tree;
};
