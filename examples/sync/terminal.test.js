// An example in a terminal and in a page on one document: what one does, the other sees. The
// relay stands in as a BroadcastChannel (in one process, as the relay is between two); the rest
// is what the terminal and the page run.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { after, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import * as am from "../../dist/automerge.js";
import { Host, Plain } from "../../dist/tutuca.full.js";
import { EXAMPLES } from "./examples.js";
import { openDoc, startSync } from "./sync.js";
import {
	FileStorage,
	keptIn,
	pageQueryOf,
	SyncArgsError,
	syncArgsOf,
	terminalSync,
} from "./terminal.js";

const until = async (holds, what) => {
	for (let i = 0; i < 200 && !holds(); i++) await new Promise((r) => setTimeout(r, 10));
	assert.ok(holds(), `${what} didn't happen`);
};
const made = []; // The folders the files are in: gone once the tests are.
after(() => {
	for (const folder of made) rmSync(folder, { recursive: true, force: true });
});
const temporary = () => {
	const folder = mkdtempSync(join(tmpdir(), "tutuca-sync-"));
	made.push(folder);
	return join(folder, "sync.json");
};
let channels = 0;

// A page and a terminal of an example on one document, the page first, as when the terminal is
// given the page's --doc.
const pageAndTerminal = async (name) => {
	const channelName = `tutuca-terminal-test-${++channels}`;
	const network = () => [new am.BroadcastChannelNetworkAdapter({ channelName })];
	const repos = [];
	const failed = [];
	const on = { failed: ({ error }) => failed.push(error), migrated: () => {} };

	const pageExample = EXAMPLES[name]();
	const opened = await openDoc(am, { network: network() });
	repos.push(opened.repo);
	const pageSynced = await startSync({
		mode: "relay",
		key: name,
		storage: new FileStorage(temporary()),
		handle: opened.handle,
		automerge: am,
		on,
		...pageExample,
	});
	const page = new Host(pageSynced.root);
	pageSynced.attach(page);

	const terminalExample = EXAMPLES[name]();
	const synced = await terminalSync({
		argv: ["--sync", "relay", "--doc", opened.handle.url],
		key: name,
		storage: new FileStorage(temporary()),
		automerge: am,
		network,
		output: null,
		...terminalExample,
	});
	repos.push(synced.repo);
	const terminal = new Host(synced.root);
	synced.attach(terminal);
	const shared = (host) => new Plain("shared").project(host.root);
	const close = () => {
		for (const repo of repos) repo.shutdown();
	};
	return { page, pageExample, terminal, terminalExample, synced, shared, failed, close };
};

for (const name of Object.keys(EXAMPLES))
	test(`${name}: the terminal on the page's document starts from it, and each sees what the other does`, async () => {
		const run = await pageAndTerminal(name);
		const { page, terminal, shared } = run;
		try {
			assert.equal(run.synced.mode, "relay");
			assert.deepEqual(shared(terminal), shared(page));
			run.terminalExample.act(terminal);
			terminal.turn();
			await until(
				() => isDeepStrictEqual(shared(page), shared(terminal)),
				"the page taking the terminal's change",
			);
			run.pageExample.act(page);
			page.turn();
			await until(
				() => isDeepStrictEqual(shared(terminal), shared(page)),
				"the terminal taking the page's change",
			);
			assert.notDeepEqual(shared(page), new Plain("shared").project(run.pageExample.make()));
			assert.deepEqual(run.failed, []);
			assert.deepEqual(run.synced.told, []);
		} finally {
			run.close();
		}
	});

test("with no --doc, a new document is made, its page said, and Enter waited for", async () => {
	const input = new PassThrough();
	const output = new PassThrough();
	let said = "";
	output.on("data", (chunk) => {
		said += chunk;
		if (said.includes("Enter to start")) input.write("\n");
	});
	const example = EXAMPLES.counters();
	const synced = await terminalSync({
		argv: ["--sync=relay"],
		key: "counters",
		storage: new FileStorage(temporary()),
		automerge: am,
		network: () => [],
		input,
		output,
		...example,
	});
	try {
		assert.ok(am.isValidAutomergeUrl(synced.doc));
		assert.match(said, new RegExp(`Open the example's page with \\${pageQueryOf(synced.doc)}`));
		assert.equal(synced.root.counters.length, 2);
		let left = "";
		await synced.leave({ write: (text) => (left += text) });
		assert.equal(left, `To come back: --sync relay --doc ${synced.doc}\n`);
	} finally {
		synced.repo.shutdown();
	}
});

test("--sync local keeps the root in a file, and the terminal made again starts from it", async () => {
	const file = temporary();
	const example = EXAMPLES.counters();
	const synced = await terminalSync({
		argv: ["--sync", "local"],
		key: "counters",
		storage: new FileStorage(file),
		...example,
	});
	const host = new Host(synced.root);
	synced.attach(host);
	example.act(host);
	host.turn();
	assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, "utf8"))), ["counters:local"]);
	const again = await terminalSync({
		argv: ["--sync", "local"],
		key: "counters",
		storage: new FileStorage(file),
		...EXAMPLES.counters(),
	});
	assert.equal(again.root.counters.length, 3);
	assert.equal(again.doc, null);
});

test("the arguments: a mode a terminal has, and a document only with the relay", async () => {
	assert.deepEqual(syncArgsOf([]), { mode: null, doc: null });
	assert.deepEqual(syncArgsOf(["x", "--sync", "relay", "--doc=automerge:a"]), {
		mode: "relay",
		doc: "automerge:a",
	});
	assert.throws(() => syncArgsOf(["--sync", "tabs"]), /no --sync tabs in a terminal/);
	assert.throws(() => syncArgsOf(["--doc", "automerge:a"]), SyncArgsError);
	// One that says nothing is said, not taken for none or for the next argument.
	assert.throws(() => syncArgsOf(["--sync"]), /A --sync says what it is: --sync <mode>/);
	assert.throws(() => syncArgsOf(["--sync", "--doc", "automerge:a"]), SyncArgsError);
	assert.deepEqual(syncArgsOf(["--sync=relay"]), { mode: "relay", doc: null });
	assert.equal(keptIn({ XDG_STATE_HOME: "/s" }), "/s/tutuca/sync.json");
	const none = await terminalSync({ argv: [], key: "counters", ...EXAMPLES.counters() });
	assert.deepEqual(none.engines, []);
	assert.equal(none.attach(new Host(none.root)), null);
});
