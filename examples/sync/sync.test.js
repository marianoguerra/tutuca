// Every example syncs in every mode: what one page does, another sees. What the page needs
// (a storage, the relay worker, the repo) is given here as what stands in for it.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as A from "@automerge/automerge";
import { DocHandle, Host, MemoryRemote, message, Plain, path } from "../../dist/tutuca.full.js";
import { EXAMPLES } from "./examples.js";
import { enginesFor, SYNC_MODES, startSync, syncModeOf } from "./sync.js";

class MemoryStorage {
	constructor() {
		this.items = {};
	}
	getItem(key) {
		return Object.hasOwn(this.items, key) ? this.items[key] : null;
	}
	setItem(key, value) {
		this.items[key] = value;
	}
}
const settle = async () => {
	for (let i = 0; i < 30; i++) await Promise.resolve();
};
// Two pages of an example in a mode, each with its own scope (as two pages have) and storage.
const twoPages = async (name, mode) => {
	const remote = new MemoryRemote();
	let doc;
	const page = async () => {
		const example = EXAMPLES[name]();
		const given = { key: name, storage: new MemoryStorage() };
		if (mode === "tabs") given.transport = remote.connect();
		if (mode === "automerge") {
			given.handle = new DocHandle(A, doc === undefined ? undefined : A.clone(doc));
			given.automerge = A;
		}
		const failed = [];
		const on = { failed: ({ error }) => failed.push(error), migrated: () => {} };
		const synced = await startSync({ mode, ...example, ...given, on });
		const host = new Host(synced.root);
		synced.attach(host);
		await settle();
		if (mode === "automerge") doc = given.handle.doc();
		return { example, host, failed, handle: given.handle, synced };
	};
	const first = await page();
	const second = await page();
	return { first, second };
};
const shared = (page) => new Plain("shared").project(page.host.root);

for (const name of Object.keys(EXAMPLES)) {
	test(`${name}: with no mode, nothing is kept and the root is made`, async () => {
		const example = EXAMPLES[name]();
		const synced = await startSync({ mode: null, ...example, key: name });
		assert.deepEqual(synced.engines, []);
		assert.equal(synced.attach(new Host(synced.root)), null);
	});

	test(`${name}: "local" keeps the root, and a page made again starts from it`, async () => {
		const example = EXAMPLES[name]();
		const storage = new MemoryStorage();
		const on = { failed: (report) => assert.fail(String(report.error)) };
		const synced = await startSync({ mode: "local", ...example, key: name, storage, on });
		const host = new Host(synced.root);
		synced.attach(host);
		host.change((root) => root); // Nothing changed: nothing is written.
		assert.deepEqual(storage.items, {});
		example.act?.(host);
		host.turn();
		const again = await startSync({ mode: "local", ...EXAMPLES[name](), key: name, storage });
		assert.deepEqual(new Plain("local").project(again.root), new Plain("local").project(host.root));
	});

	for (const mode of ["tabs", "automerge"])
		test(`${name}: in "${mode}", the second page starts from the first, and both stay the same`, async () => {
			const { first, second } = await twoPages(name, mode);
			assert.deepEqual(shared(second), shared(first));
			if (first.example.act !== undefined) {
				first.example.act(first.host);
				first.host.turn();
				await settle();
				if (mode === "automerge") second.handle.merge(first.handle.doc());
				assert.deepEqual(shared(second), shared(first));
			}
			assert.deepEqual(first.failed, []);
			assert.deepEqual(second.failed, []);
		});
}

test("the counters: a counter added on one page is on the other", async () => {
	const { first, second } = await twoPages("counters", "automerge");
	first.host.send(path(), message("add"));
	first.host.turn();
	second.handle.merge(first.handle.doc());
	assert.equal(second.host.root.counters.length, 3);
});

test("the mode is the query's, or none", () => {
	assert.equal(syncModeOf("?sync=automerge&doc=x"), "automerge");
	assert.equal(syncModeOf("?sync=nope"), null);
	assert.equal(syncModeOf(""), null);
	assert.deepEqual(Object.keys(SYNC_MODES), ["local", "tabs", "automerge", "relay"]);
	const engines = enginesFor("relay", {
		key: "k",
		storage: new MemoryStorage(),
		handle: new DocHandle(A),
		automerge: A,
	});
	assert.deepEqual(
		engines.map((engine) => [engine.name, engine.level]),
		[
			["automerge", "shared"],
			["storage", "local"],
		],
	);
});
