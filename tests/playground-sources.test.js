import assert from "node:assert/strict";
import { test } from "node:test";
import { Linked, linkSources, loadSources, Sources } from "../src/playground/sources.js";

const SITE = "https://example.test/examples/tour/";
const LIBRARY = 'import { component } from "../../dist/tutuca.full.js";\n';
const FILES = {
	"counter.js": `${LIBRARY}import { row } from "./parts/row.js";\nimport "./styles.js";\nexport default row;\n`,
	"parts/row.js": `import { component } from "../../../dist/tutuca.full.js";\nimport { label } from '../label.js';\nexport const row = label;\n`,
	"label.js": 'export const label = "a label";\n',
	"styles.js": "export {};\n",
};

// A site that has the files, and what was fetched from it.
const siteOf = (files) => {
	const fetched = [];
	const fetch = (url) => {
		fetched.push(url);
		const text = files[url.slice(SITE.length)];
		const status = text === undefined ? 404 : 200;
		return Promise.resolve({ ok: status === 200, status, text: () => Promise.resolve(text) });
	};
	return { fetch, fetched };
};
// Addresses made one after another, with the text each was made of.
const urlsMade = () => {
	const texts = new Map();
	const dropped = [];
	const makeUrl = (text) => {
		const url = `made:${texts.size + 1}`;
		texts.set(url, text);
		return url;
	};
	return { texts, dropped, makeUrl, dropUrl: (url) => dropped.push(url) };
};

test("the files of a module are it and what it imports of its folder, the entry first", async () => {
	const { fetch, fetched } = siteOf(FILES);
	const sources = await loadSources(`${SITE}counter.js`, { fetch });
	assert.ok(sources instanceof Sources);
	assert.equal(sources.entry, `${SITE}counter.js`);
	assert.equal(sources.folder, SITE);
	assert.deepEqual(sources.names, ["counter.js", "parts/row.js", "label.js", "styles.js"]);
	assert.equal(sources.textOf("label.js"), FILES["label.js"]);
	// What is outside the folder is not fetched: the library is the page's.
	assert.deepEqual(
		fetched,
		sources.names.map((name) => SITE + name),
	);
});

test("a file that can't be fetched says which", async () => {
	const { fetch } = siteOf({ "counter.js": 'import "./missing.js";' });
	await assert.rejects(
		loadSources(`${SITE}counter.js`, { fetch }),
		new Error(`${SITE}missing.js can't be fetched: 404`),
	);
});

test("a file with another text is another Sources", async () => {
	const sources = await loadSources(`${SITE}counter.js`, siteOf(FILES));
	const edited = sources.withText("label.js", "export const label = 1;");
	assert.equal(edited.textOf("label.js"), "export const label = 1;");
	assert.equal(sources.textOf("label.js"), FILES["label.js"]);
	assert.deepEqual(edited.names, sources.names);
});

test("linked, each file names where what it imports is now, and the rest in full", async () => {
	const sources = await loadSources(`${SITE}counter.js`, siteOf(FILES));
	const { texts, makeUrl } = urlsMade();
	const linked = linkSources(sources, { makeUrl });
	assert.ok(linked instanceof Linked);
	// A file is made after what it imports: the entry last.
	assert.equal(linked.entry, "made:4");
	assert.deepEqual(linked.urls, ["made:1", "made:2", "made:3", "made:4"]);
	const library = 'import { component } from "https://example.test/dist/tutuca.full.js";\n';
	assert.equal(texts.get("made:1"), FILES["label.js"]);
	assert.equal(
		texts.get("made:2"),
		`${library}import { label } from 'made:1';\nexport const row = label;\n`,
	);
	assert.equal(texts.get("made:3"), FILES["styles.js"]);
	assert.equal(
		texts.get("made:4"),
		`${library}import { row } from "made:2";\nimport "made:3";\nexport default row;\n`,
	);
});

test("a bare name, a full address and a dynamic import", () => {
	const text = [
		'import fc from "fast-check";',
		'import x from "https://cdn.test/x.js";',
		'const later = () => import("./later.js");',
		'export * from "./gone.js";',
	].join("\n");
	const files = new Map([
		[`${SITE}a.js`, text],
		[`${SITE}later.js`, "export {};"],
	]);
	const { texts, makeUrl } = urlsMade();
	const linked = linkSources(new Sources(`${SITE}a.js`, files), { makeUrl });
	assert.equal(
		texts.get(linked.entry),
		[
			'import fc from "fast-check";',
			'import x from "https://cdn.test/x.js";',
			'const later = () => import("made:1");',
			`export * from "${SITE}gone.js";`,
		].join("\n"),
	);
});

test("dropping gives every address back, once", async () => {
	const sources = await loadSources(`${SITE}counter.js`, siteOf(FILES));
	const { dropped, makeUrl, dropUrl } = urlsMade();
	const linked = linkSources(sources, { makeUrl, dropUrl });
	linked.drop();
	linked.drop();
	assert.deepEqual(dropped, ["made:1", "made:2", "made:3", "made:4"]);
});

test("files that import each other throw, and what was made is given back", () => {
	const files = new Map([
		[`${SITE}a.js`, 'import "./leaf.js";\nimport "./b.js";'],
		[`${SITE}leaf.js`, "export {};"],
		[`${SITE}b.js`, 'import "./a.js";'],
	]);
	const { dropped, makeUrl, dropUrl } = urlsMade();
	assert.throws(
		() => linkSources(new Sources(`${SITE}a.js`, files), { makeUrl, dropUrl }),
		new Error("These import each other: a.js → b.js → a.js"),
	);
	assert.deepEqual(dropped, ["made:1"]);
});
