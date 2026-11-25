// The canvas demo, with a bundle of components picked by ?bundle= (bundles.js): its components
// are registered with the canvas's, its kinds answer what the holes can become, and its make
// is the canvas the page starts with. Without one, or with one that isn't known, it's the
// notebook's.
import { SCRATCH, withDefinedKinds } from "../../components/canvas/editor.js";
import { checkAsks, checkingTrailComponents } from "../../components/trail/check.js";
import { AGENT_META, agentMetaOption } from "../../src/meta/index.js";
import { componentAsks } from "../../src/pure/define.js";
import { definitionsRegistry } from "../../src/pure/definitions.js";
import { addNav, pageUrl } from "../shell/bar.js";
import { demo } from "../shell/index.js";
import { BUNDLES, bundleFrom, bundleOf } from "./bundles.js";

// id, the bundle as ?bundle= names it (or a bundle, with the id of the one it stands for),
// handlers, ask handlers over the page's, and agent, as ?agent is, are for tests: a model or
// none, without a server.
export const start = (
	document = globalThis.document,
	id = undefined,
	handlers = {},
	agent = false,
) => {
	const bundle =
		typeof id === "object"
			? id
			: id === undefined
				? bundleOf(document.defaultView)
				: bundleFrom(id, agent);
	// What component editors register: checked and registered where they are, their classes
	// compiled, and listed in the holes beside the bundle's kinds.
	const defined = new Set();
	// Every component an editor writes can be wrapped in an agent: its agent meta is what it
	// says over what its definition derives, checked as it's written.
	const options = { meta: { [AGENT_META]: agentMetaOption("derive") } };
	// Only what's registered in the canvas's own scope is a kind; a preview's classes too.
	const onDefine = (specs, scope) => {
		if (scope === host.scope) for (const spec of specs) defined.add(spec.name);
		host.classes?.add(specs);
	};
	const definitions = sharesDefinitions(document)
		? definitionsRegistry({
				host: () => host,
				dangerouslyRegisterExternalComponents: true,
				options,
				onDefine,
				// A preview is the editor's own: scratch isn't shared.
				shares: (path) => path !== SCRATCH && !path.startsWith(`${SCRATCH}/`),
				onReport: (event) =>
					(event.type === "rejected" || event.type === "failed" ? console.warn : console.info)(
						`external component ${event.ref}: ${event.type}`,
						event.diagnostics ?? event.error ?? "",
					),
			})
		: null;
	const editorHandlers = componentAsks({ host: () => host, options, onDefine, definitions });
	const host = demo("canvas", {
		document,
		components: bundle.components,
		// Agents ask the studio server (tutuca-wasm/scripts/server.mjs) at ?api=.
		askHandlers: {
			...withDefinedKinds(bundle.askHandlers, defined),
			...editorHandlers,
			...handlers,
		},
		metaSchemas: bundle.metaSchemas,
		make: bundle.make,
		definitions,
		agent: bundle.agent,
		// The tree's agents check the components they write (pure-tutuca) where they'd go.
		tree: { components: checkingTrailComponents, extraAsks: checkAsks },
		// Once the canvas has started (synced, it starts later), it asks whether there's a
		// model: only then can its components be wrapped in agents. In an agent, the canvas is
		// its target, and the agent asks which models there are.
		ready: (host) => {
			if (host.shell.wrapped) host.send("loadModels", [], { now: true });
			host.shell.sendApp("checkInference", [], { now: true });
		},
	});
	addBundleSwitcher(document, bundle);
	return host;
};

// Whether the page shares the components its editors define with the peers it syncs with, and
// registers theirs: ?dangerouslyRegisterExternalComponents, with an Automerge ?sync=. Their
// code runs here, checked as pure-tutuca first.
const sharesDefinitions = (document) =>
	new URLSearchParams(document.defaultView?.location.search ?? "").has(
		"dangerouslyRegisterExternalComponents",
	);

// The demo bar's title says the bundle, with links to the others (which keep the rest of the
// query, ?agent too); the shell's 🤖 Agent link puts the canvas in an agent, or takes it out.
const addBundleSwitcher = (document, bundle) => {
	const title = document.querySelector(".demo-bar h1");
	const added = bundle.agent && !BUNDLES[bundle.id].agent;
	if (title !== null) title.textContent = `Canvas · ${bundle.title}${added ? " + agent" : ""}`;
	const links = Object.entries(BUNDLES).map(([id, { title }]) => {
		const url = pageUrl(document);
		if (id === "default") url.searchParams.delete("bundle");
		else url.searchParams.set("bundle", id);
		return { url, text: title, current: id === bundle.id };
	});
	addNav(document, "Bundle", links, "canvas-bundles");
};

if (globalThis.document?.getElementById("app")) start();
