import assert from "node:assert/strict";
import { test } from "node:test";
import { DroppedFiles, FileRef, fileOf, TargetFiles } from "../src/extra/files.js";

const notes = { name: "notes.txt", size: 12, type: "text/plain", text: async () => "hello" };
const photo = { name: "photo.png", size: 2048, type: "image/png" };

test("a FileRef says a file's name, size and type, and fileOf gives the file back", () => {
	const fileRef = new FileRef(notes);
	assert.deepEqual({ ...fileRef }, { name: "notes.txt", size: 12, type: "text/plain" });
	assert.equal(Object.isFrozen(fileRef), true);
	assert.equal(fileOf(fileRef), notes);
	// What only looks like one stands for no file.
	assert.equal(fileOf({ name: "notes.txt", size: 12, type: "text/plain" }), undefined);
});

test("TargetFiles: the files of the reacting element", () => {
	const fileRefs = new TargetFiles().resolve({ domElement: { files: [notes, photo] } });
	assert.deepEqual(
		fileRefs.map((fileRef) => fileRef.name),
		["notes.txt", "photo.png"],
	);
	assert.equal(fileOf(fileRefs[1]), photo);
	assert.deepEqual(new TargetFiles().resolve({ domElement: {} }), []);
	assert.deepEqual(new TargetFiles().resolve({}), []);
});

test("DroppedFiles: what was dropped, or pasted, with the event", () => {
	const dropped = new DroppedFiles().resolve({ domEvent: { dataTransfer: { files: [photo] } } });
	assert.equal(fileOf(dropped[0]), photo);
	const pasted = new DroppedFiles().resolve({ domEvent: { clipboardData: { files: [notes] } } });
	assert.equal(fileOf(pasted[0]), notes);
	assert.deepEqual(new DroppedFiles().resolve({ domEvent: {} }), []);
	assert.deepEqual(new DroppedFiles().resolve({}), []);
});
