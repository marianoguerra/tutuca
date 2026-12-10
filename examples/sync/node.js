// Sync for an example run by Node (in a terminal, ./terminal.js, or a GTK window,
// examples/*/gtk.js), picked by its arguments, as ./sync.js does for a page:
//
//   (none)                       nothing is kept
//   --sync local                 the root is kept in a file (keptIn says which)
//   --sync relay [--doc <url>]   the same as the page with ?sync=relay&doc=<url>: through the
//                                Automerge community's relay, the terminal and every page on
//                                that document are the same. With no --doc a new document is
//                                made, and the address to open it in a page is said first
//
// "tabs" and "automerge" are a browser's (a SharedWorker, a BroadcastChannel, IndexedDB), and
// so aren't here. What is "local" stays in the file here as in the page's storage there: this
// and a page share what is "shared" and nothing else. Nothing else keeps the
// document here: with --doc it is found on the relay.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { openDoc, RELAY_URL, startSync } from "./sync.js";

export const NODE_MODES = {
	local: "kept in a file",
	relay: "the same as every page on its document, through a public relay",
};

// A localStorage kept in a JSON file, read once and written whole on each change.
export class FileStorage {
	constructor(path) {
		this.path = path;
		try {
			this.items = JSON.parse(readFileSync(path, "utf8"));
		} catch {
			this.items = {};
		}
	}
	getItem(key) {
		return Object.hasOwn(this.items, key) ? this.items[key] : null;
	}
	setItem(key, value) {
		this.items[key] = value;
		mkdirSync(dirname(this.path), { recursive: true });
		writeFileSync(this.path, JSON.stringify(this.items));
	}
}

// Where the terminal's examples keep what they keep.
export const keptIn = (env = process.env) =>
	join(env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "tutuca", "sync.json");

export class SyncArgsError extends Error {
	constructor(why) {
		super(why);
		this.name = "SyncArgsError";
	}
}

// The mode and the document the arguments say: --sync <mode> and --doc <url>, or with "=".
export const syncArgsOf = (argv) => {
	const said = { sync: null, doc: null };
	for (let i = 0; i < argv.length; i++) {
		const [, name, value] = /^--(sync|doc)(?:=(.*))?$/.exec(argv[i]) ?? [];
		if (name === undefined) continue;
		const next = value ?? argv[i + 1];
		if (next === undefined || (value === undefined && next.startsWith("--")))
			throw new SyncArgsError(
				`A --${name} says what it is: --${name} <${name === "sync" ? "mode" : "url"}>`,
			);
		if (value === undefined) i += 1;
		said[name] = next;
	}
	if (said.sync !== null && !Object.hasOwn(NODE_MODES, said.sync))
		throw new SyncArgsError(
			`There is no --sync ${said.sync} outside a page: it is ${Object.keys(NODE_MODES).join(" or ")}`,
		);
	if (said.doc !== null && said.sync !== "relay")
		throw new SyncArgsError("A --doc is of --sync relay");
	return { mode: said.sync, doc: said.doc };
};

// The page that opens the document, as its query.
export const pageQueryOf = (doc) => `?sync=relay&doc=${doc}`;

// startSync in Node: the mode from argv, what it needs made, and what the terminal can't
// show while it is taken: what is told (failed, rejected, migrated) waits in told, and the
// address of a new document is said and waited on before.
//   automerge: the module, the examples' copy unless given
//   network: (automerge) => the repo's network adapters, the relay's unless given
//   input, output: where the address is said and Enter waited for; null not to wait
export const nodeSync = async ({
	argv,
	key,
	storage = new FileStorage(keptIn()),
	automerge = null,
	network = (am) => [new am.BrowserWebSocketClientAdapter(RELAY_URL)],
	input = process.stdin,
	output = process.stdout,
	...options
}) => {
	const { mode, doc } = syncArgsOf(argv);
	const told = [];
	const tell =
		(what) =>
		({ engine, ...report }) =>
			told.push({ what, engine: engine?.name ?? "load", report });
	const on = { failed: tell("failed"), rejected: tell("rejected"), migrated: tell("migrated") };
	const given = { key, storage };
	let repo = null;
	if (mode === "relay") {
		given.automerge = automerge ?? (await import("../../dist/automerge.js"));
		const opened = await openDoc(given.automerge, { network: network(given.automerge), doc });
		if (doc !== null && !opened.found)
			throw new SyncArgsError(`${doc} isn't to be found on the relay`);
		repo = opened.repo;
		given.handle = opened.handle;
		if (doc === null && output !== null) {
			output.write(
				`A new document: ${opened.handle.url}\n` +
					`Open the example's page with ${pageQueryOf(opened.handle.url)} to join it.\n`,
			);
			if (input !== null) {
				const line = createInterface({ input, output });
				await line.question("Enter to start. ");
				line.close();
			}
		}
	}
	const synced = await startSync({ mode, ...given, ...options, on });
	const docUrl = given.handle?.url ?? null;
	// What to do when the terminal is given back: say what was told and how to come back, and
	// give the relay a moment for what was just done.
	const leave = async (out = process.stderr) => {
		for (const { what, engine, report } of told)
			out.write(`sync: ${what} (${engine}): ${report.error?.message ?? JSON.stringify(report)}\n`);
		if (docUrl !== null) {
			out.write(`To come back: --sync relay --doc ${docUrl}\n`);
			await new Promise((resolve) => setTimeout(resolve, 300));
			repo?.shutdown?.();
		}
	};
	return { ...synced, doc: docUrl, repo, told, leave };
};
