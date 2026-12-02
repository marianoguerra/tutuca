import assert from "node:assert/strict";
import { test } from "node:test";
import { cut, fit, graphemesOf, widthOf, widthOfGrapheme, wrap } from "../src/target/cells.js";

test("a grapheme is what a person calls one character, of however many code points", () => {
	assert.deepEqual(graphemesOf("ab"), ["a", "b"]);
	// e and a combining acute; a family of three joined; a flag.
	assert.deepEqual(graphemesOf("éx"), ["é", "x"]);
	assert.equal(graphemesOf("👨‍👩‍👧").length, 1);
	assert.equal(graphemesOf("🇦🇷").length, 1);
	assert.deepEqual(graphemesOf(42), ["4", "2"]);
});

test("a grapheme takes none, one or two cells", () => {
	assert.equal(widthOfGrapheme("a"), 1);
	assert.equal(widthOfGrapheme("é"), 1);
	assert.equal(widthOfGrapheme("é"), 1);
	assert.equal(widthOfGrapheme("中"), 2);
	assert.equal(widthOfGrapheme("カ"), 2);
	assert.equal(widthOfGrapheme("한"), 2);
	assert.equal(widthOfGrapheme("Ａ"), 2);
	assert.equal(widthOfGrapheme("🎉"), 2);
	assert.equal(widthOfGrapheme("👨‍👩‍👧"), 2);
	assert.equal(widthOfGrapheme("🇦🇷"), 2);
	// A symbol drawn as text by itself, and the same asked to be a picture.
	assert.equal(widthOfGrapheme("❤"), 1);
	assert.equal(widthOfGrapheme("❤\u{FE0F}"), 2);
	assert.equal(widthOfGrapheme("\t"), 0);
	assert.equal(widthOfGrapheme("​"), 0);
	assert.equal(widthOf("a中🎉"), 5);
});

test("fit and cut keep what fits from the start, and no half of a wide one", () => {
	assert.deepEqual(fit(graphemesOf("ab中c"), 3), ["a", "b"]);
	assert.deepEqual(fit(graphemesOf("ab中c"), 4), ["a", "b", "中"]);
	assert.equal(cut("hello", 3), "hel");
	assert.equal(cut("hi", 5), "hi");
	assert.equal(cut("中文", 3), "中");
});

test("wrap breaks a line after a space, and a word too long inside it", () => {
	assert.deepEqual(wrap("the quick brown fox", 10), ["the quick", "brown fox"]);
	assert.deepEqual(wrap("hello world", 5), ["hello", "world"]);
	assert.deepEqual(wrap("abcdefgh", 3), ["abc", "def", "gh"]);
	assert.deepEqual(wrap("a 中文字", 4), ["a", "中文", "字"]);
	assert.deepEqual(wrap("short", 20), ["short"]);
	assert.deepEqual(wrap("", 4), [""]);
	assert.deepEqual(wrap("anything", 0), [""]);
});
