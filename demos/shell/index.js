// The demo shell: what every demo gets around its app, so a demo's main.js is its components
// and its root. demo(dir, ...) makes a dev Host on #app with the components and the browser's ask
// handlers and agents', and puts around it:
//
// - the demo bar, from the demo's entry in demos.js (dir is its folder), with the sync modes
//   (unless it says sync: false) and a time travel bar under it (?history=, 1000 states unless
//   given; 0 for none);
// - the component tree and agents on it, in the 🌳 drawer (tree.js);
// - once it starts, whether there's an inference server: then, when the app says agent meta, a
//   🤖 Agent link in the bar puts it in an agent of its own beside it (?agent), as a canvas's
//   items are.
//
// The page's ?sync= picks engines that keep or sync the state (see sync/engines.js); then the
// root is what they stored, or make's when they have nothing, and the host starts once they've
// loaded. A bare page (data-chrome="none": scripts/app.js serves a demo as an app) gets the tree
// and the agents but no bar, time travel or sync log.
import { agent } from "../../components/agent/index.js";
import { isoDay } from "../../components/common/calendar.js";
import { readText, saveFile } from "../../components/common/files.js";
import { TimeTravel } from "../../src/history/bar.js";
import { agentMetaSchemas, hasAgentMeta } from "../../src/meta/index.js";
import { startSynced } from "../../src/sync/index.js";
import { specOf } from "../../src/tutuca.js";
import { syncFromQuery, syncModeOf } from "../sync/engines.js";
import { agentHandlersOf, agentKitComponents, rememberModel } from "./agents.js";
import {
	addAgentLink,
	addSyncLog,
	addSyncSwitcher,
	addTimeTravel,
	entryOf,
	historyOf,
	isBare,
	mountBar,
} from "./bar.js";
import { compileClasses, devHost } from "./host.js";
import { mountTree } from "./tree.js";

// Ask handlers backed by the browser.
export const browserHandlers = {
	saveFile,
	readText,
	today: () => isoDay(new Date()),
	now: () => Date.now(),
	wait: ([ms, id]) => new Promise((resolve) => setTimeout(resolve, ms, id)),
};

// Whether the page asks for the app in an agent of its own: ?agent.
export const wantsAgent = (document) =>
	new URLSearchParams(document.defaultView?.location.search ?? "").has("agent");

// Starts the demo in folder dir on document's #app: components registered, askHandlers over the
// browser's and the agents', metaSchemas registered, make(C) its root. styled are components
// the page shows beside the app's (in hosts of their own), whose classes it compiles with the
// app's; definitions a definitionsRegistry, for the Automerge sync modes to share
// runtime-defined components. tree is the drawer's attachTrail options (false for no drawer),
// agent whether the app starts in an agent of its own (?agent when left out), and ready(host)
// runs once the app has started (after its sync engines loaded it). Returns the host, its shell
// in host.shell: { entry, tree, trail, wrapped, appTo, sendApp(name, args), inference }.
export const demo = (
	dir,
	{
		document = globalThis.document,
		components,
		make,
		askHandlers = {},
		metaSchemas = {},
		styled = [],
		definitions = null,
		tree = {},
		agent: wrapped = wantsAgent(document),
		ready = null,
	},
) => {
	const window = document.defaultView;
	const entry = entryOf(dir);
	const bare = isBare(document);
	mountBar(document, dir);
	const handlers = { ...browserHandlers, ...agentHandlersOf(document), ...askHandlers };

	const host = devHost(document, document.getElementById("app"));
	host.scope.registerMetaSchemas(wrapped ? { ...metaSchemas, ...agentMetaSchemas } : metaSchemas);
	// The app's own names win: the agent's hole is only what it holds when given nothing.
	host.scope.register(wrapped ? { ...agentKitComponents, ...components } : components);
	host.scope.registerAskHandlers(handlers);
	const makeRoot = wrapped
		? (C) => agent(C, { target: make(C), canChange: false, layout: "side" })
		: make;
	const appTo = wrapped ? "target" : undefined;
	const shell = {
		entry,
		tree: null,
		trail: null,
		wrapped,
		appTo,
		// Sends name(args) to the app, in its agent or not.
		sendApp: (name, args = [], options = {}) =>
			host.send(name, args, appTo === undefined ? options : { ...options, to: appTo }),
		// Whether the inference server offers models: null until it's asked, once started.
		inference: null,
	};
	host.shell = shell;
	// The model picked in an agent of the app's goes in ?model=, for the next ones.
	rememberModel(document, host);
	if (tree !== false) {
		shell.tree = mountTree(document, host, {
			key: `tutuca-demos:${dir}-tree`,
			askHandlers: { ...agentHandlersOf(document), ...askHandlers },
			...tree,
		});
		shell.trail = shell.tree.trail;
	}

	// Once the app has started: the demo's own start, then the agent it can be put in.
	const started = () => {
		ready?.(host);
		offerAgent(document, host, handlers, entry);
	};
	const watchClasses = () => {
		const specs = [
			...Object.values(host.scope.specs),
			TimeTravel,
			...(shell.tree?.specs ?? []),
			...styled,
		];
		host.classes = compileClasses(document, specs);
	};
	const mode = window === null ? null : syncModeOf(window);
	if (entry?.sync !== false) addSyncSwitcher(document, mode);
	if (window !== null && !bare) addTimeTravel(document, host, historyOf(window));
	if (mode === null) {
		host.start(makeRoot(host.scope.components));
		watchClasses();
		started();
		return host;
	}
	syncFromQuery(window, { log: bare ? null : addSyncLog(document), definitions })
		.then((engines) => startSynced(host, { engines, make: makeRoot }))
		.then(() => {
			watchClasses();
			if (host.root !== null) started();
		})
		.catch((error) => console.error("sync failed to start", error));
	return host;
};

// Asks whether there's an inference server; when there is and the app says agent meta, the bar
// gets the link that puts it in an agent of its own. In one ?agent asked for, the link takes it
// out, server or not (one the demo always puts in an agent has none).
const offerAgent = (document, host, handlers, entry) => {
	const { shell } = host;
	const what = entry === undefined ? "the app" : `the ${entry.title.toLowerCase()}`;
	if (shell.wrapped) {
		if (wantsAgent(document)) addAgentLink(document, { wrapped: true, what });
		return;
	}
	if (!hasAgentMeta(specOf(host.root))) return;
	void Promise.resolve()
		.then(() => handlers.inferenceAvailable?.() ?? false)
		.catch(() => false)
		.then((available) => {
			shell.inference = available === true;
			if (shell.inference) addAgentLink(document, { wrapped: false, what });
		});
};
