// Sync for any example, picked by the page's query, without the example knowing: its main
// makes the root with startSync (pageSync in a page) and attaches its host to it.
//
//   (none)           nothing is kept: the example starts as it always does
//   ?sync=local      the root is kept in this browser's storage
//   ?sync=tabs       every tab of the example is the same, through a relay in a SharedWorker;
//                    of two changes made at once the first wins, and the other tab takes it
//   ?sync=automerge  every tab is the same through an Automerge document kept in IndexedDB;
//                    what tabs do at once merges. The document's URL goes in &doc=
//   ?sync=relay      that, and through the Automerge community's relay: another browser that
//                    opens the same address joins in. The relay promises nothing, and anyone
//                    with the address can read and change the document. The example in a
//                    terminal joins it too: node examples/counters/tui.js --sync relay --doc …,
//                    and the kanban's GTK window: node examples/kanban/gtk.js --sync relay --doc …
//                    (examples/sync/node.js)
//
// In every mode what is "local" (each field's type says it: `"tutuca/sync"`) stays in this
// browser's storage, and what is "none" isn't kept. What another version of the example kept
// is made to fit (extra/sync-versions).
import {
	AutomergeEngine,
	fittingPlain,
	loadFitted,
	RemoteEngine,
	StorageEngine,
	Sync,
} from "../../dist/tutuca.full.js";

export const SYNC_MODES = {
	local: "kept in this browser",
	tabs: "the same in every tab, the first change winning",
	automerge: "the same in every tab, through Automerge",
	relay: "the same in every browser on this address, through a public relay",
};
// The Automerge community's relay: for trying things, with no promise of being up or private.
export const RELAY_URL = "wss://sync.automerge.org";

// The mode a query says, or null.
export const syncModeOf = (search) => {
	const mode = new URLSearchParams(search).get("sync");
	return Object.hasOwn(SYNC_MODES, mode) ? mode : null;
};

// The engines of a mode. key: what the example's root is kept under. storage: a
// localStorage. transport: the remote's, for "tabs". handle and automerge: the document's and
// the module, for "automerge" and "relay".
export const enginesFor = (
	mode,
	{ key, storage, transport = null, handle = null, automerge = null },
) => {
	if (mode === null) return [];
	const kept = new StorageEngine(storage, `${key}:${mode}`, "local");
	if (mode === "local") return [kept];
	if (mode === "tabs") return [new RemoteEngine({ transport }), kept];
	return [new AutomergeEngine({ handle, automerge }), kept];
};

// The root to start with, what the engines keep made to fit, or make() when they keep nothing;
// and attach(host), which keeps the host's root the same as what they keep from then on.
// on: the Sync's { failed, rejected, migrated }, told to the console unless given.
export const startSync = async ({ mode, scope, make, on = {}, ...given }) => {
	const engines = enginesFor(mode, given);
	const tell =
		(what) =>
		({ engine, ...report }) =>
			console.warn(`sync: ${what} (${engine?.name ?? "load"})`, report);
	const handlers = {
		failed: on.failed ?? tell("failed"),
		rejected: on.rejected ?? tell("rejected"),
		migrated: on.migrated ?? tell("migrated"),
	};
	const onMigrated = (migration) => handlers.migrated({ engine: null, migration });
	const root = await loadFitted(engines, { scope, make, onMigrated });
	const attach = (host) => {
		if (engines.length === 0) return null;
		const sync = new Sync(host, { scope, plain: fittingPlain, on: handlers });
		sync.attach(...engines);
		return sync;
	};
	return { mode, engines, root, attach };
};

// A RemoteEngine's transport over a port of the relay worker.
export class PortTransport {
	constructor(port) {
		this.port = port;
		this.subscribers = new Set();
		this.waiting = new Map(); // What each load waits for, by its id.
		this.ids = 0;
		port.onmessage = ({ data }) => {
			if (data.type === "loaded") {
				this.waiting.get(data.id)?.(data.stored);
				this.waiting.delete(data.id);
			} else if (data.type === "message")
				for (const callback of [...this.subscribers]) callback(data.message);
		};
		port.start?.();
	}
	push(batch) {
		this.port.postMessage({ type: "push", batch });
	}
	subscribe(callback) {
		this.subscribers.add(callback);
		return () => {
			this.subscribers.delete(callback);
		};
	}
	load() {
		const id = ++this.ids;
		return new Promise((resolve) => {
			this.waiting.set(id, resolve);
			this.port.postMessage({ type: "load", id });
		});
	}
}

// The port of the relay for key, shared by the tabs of the origin where SharedWorker exists.
export const relayPort = (window, key) => {
	const url = new URL("./relay-worker.js", import.meta.url);
	if (typeof window.SharedWorker !== "function") return new window.Worker(url, { type: "module" });
	const worker = new window.SharedWorker(url, { type: "module", name: `tutuca-sync:${key}` });
	window.addEventListener("pagehide", () => worker.port.postMessage({ type: "close" }));
	return worker.port;
};

// A repo with network and storage, and its document at doc when that is found; else a new one.
// found says which: a page makes a new one in its place, a terminal says it isn't there.
export const openDoc = async (automerge, { network, storage, doc = null }) => {
	const repo = new automerge.Repo({ network, storage });
	if (doc !== null && automerge.isValidAutomergeUrl(doc)) {
		try {
			return { repo, handle: await repo.find(doc), found: true, error: null };
		} catch (error) {
			return { repo, handle: repo.create(), found: false, error };
		}
	}
	return { repo, handle: repo.create(), found: false, error: null };
};

// The document in the address's doc parameter, or a new one put there. Tabs on the same
// address sync over a BroadcastChannel and keep it in IndexedDB; with the relay, other
// browsers on that address, and a terminal given it (examples/sync/terminal.js), sync through
// it too.
export const repoHandle = async (window, { relay = false } = {}) => {
	const automerge = await import("../../dist/automerge.js");
	const network = [new automerge.BroadcastChannelNetworkAdapter()];
	if (relay) network.push(new automerge.BrowserWebSocketClientAdapter(RELAY_URL));
	const storage = new automerge.IndexedDBStorageAdapter(
		relay ? "tutuca-sync-relay" : "tutuca-sync-automerge",
	);
	const url = new URL(window.location.href);
	const doc = url.searchParams.get("doc");
	const { handle, found, error } = await openDoc(automerge, { network, storage, doc });
	if (error !== null) console.warn(`sync: ${doc} isn't to be found, a new document is made`, error);
	if (!found) {
		url.searchParams.set("doc", handle.url);
		window.history.replaceState(null, "", url);
	}
	return { handle, automerge };
};

// A small bar in a corner of the page: the modes, the one in use marked, each a link.
export const showSyncBar = (window, mode) => {
	const { document } = window;
	const bar = document.createElement("nav");
	bar.setAttribute("aria-label", "Sync");
	bar.style.cssText =
		"position:fixed;right:12px;bottom:12px;z-index:9999;display:flex;gap:10px;align-items:center;" +
		"padding:6px 12px;border-radius:8px;border:1px solid #333;" +
		"font:12px/1.4 var(--font-mono,ui-monospace,Menlo,Consolas,monospace);" +
		"background:#0a0a0a;color:#ededed;box-shadow:0 4px 12px rgba(0,0,0,.15)";
	const label = document.createElement("span");
	label.textContent = "sync:";
	bar.append(label);
	for (const each of [null, ...Object.keys(SYNC_MODES)]) {
		const link = document.createElement("a");
		const url = new URL(window.location.href);
		url.searchParams.delete("doc");
		if (each === null) url.searchParams.delete("sync");
		else url.searchParams.set("sync", each);
		link.href = url.href;
		link.textContent = each ?? "none";
		link.title = each === null ? "nothing is kept" : SYNC_MODES[each];
		link.style.cssText = `color:#fff;text-decoration:none;${each === mode ? "font-weight:600" : "opacity:.55"}`;
		if (each === mode) link.setAttribute("aria-current", "true");
		bar.append(link);
	}
	document.body.append(bar);
	return bar;
};

// startSync in a page: the mode from its query, what that mode needs made, and the bar.
export const pageSync = async (window, { key, ...options }) => {
	const mode = syncModeOf(window.location.search);
	const given = { key, storage: window.localStorage };
	if (mode === "tabs") given.transport = new PortTransport(relayPort(window, key));
	if (mode === "automerge" || mode === "relay")
		Object.assign(given, await repoHandle(window, { relay: mode === "relay" }));
	showSyncBar(window, mode);
	return startSync({ mode, ...given, ...options });
};
