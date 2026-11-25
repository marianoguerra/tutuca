// tutuca/data's members held to their definitions (src/pure/data.js's header): the dates to
// JavaScript's Date, the text helpers to the regular expressions they're defined by.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { validate } from "../../components/llm/validate.js";
import { dataDeclaration, dataImpls } from "../../src/pure/data.js";

const D = Object.fromEntries(
	Object.entries(dataImpls).map(([name, f]) => [name.slice("Data.".length), f]),
);

// A seeded generator, so a failure repeats.
const random = (seed) => () => {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
};

describe("tutuca/data", () => {
	test("every member declared has an implementation, and only those", () => {
		assert.deepEqual(Object.keys(D).sort(), Object.keys(dataDeclaration.members).sort());
		for (const name of [...dataDeclaration.fresh, ...dataDeclaration.engineDependent])
			assert.ok(Object.hasOwn(dataImpls, name), name);
	});
	test("dateParts reads ms as new Date(ms).getUTC... do, null when it isn't finite", () => {
		const r = random(7);
		for (let i = 0; i < 20000; i++) {
			const ms = Math.trunc((r() - 0.5) * 2 * 8.64e15) + (i % 3 === 0 ? 0.5 : 0);
			const d = new Date(ms);
			assert.deepEqual(D.dateParts(ms), {
				year: d.getUTCFullYear(),
				month: d.getUTCMonth() + 1,
				day: d.getUTCDate(),
				hours: d.getUTCHours(),
				minutes: d.getUTCMinutes(),
				seconds: d.getUTCSeconds(),
				milliseconds: d.getUTCMilliseconds(),
				weekday: d.getUTCDay(),
			});
		}
		assert.equal(D.dateParts(Number.NaN), null);
		assert.equal(D.dateParts(Number.POSITIVE_INFINITY), null);
		assert.equal(D.dateParts(null), null);
	});
	test("daysFromCivil carries as Date.UTC does, but a year is that year; civilFromDays undoes it", () => {
		const r = random(11);
		for (let i = 0; i < 20000; i++) {
			const y = Math.floor(r() * 6000) - 2000;
			const m = Math.floor(r() * 30) - 8;
			const d = Math.floor(r() * 70) - 10;
			const date = new Date(0);
			date.setUTCFullYear(y, m - 1, d);
			const days = D.daysFromCivil(y, m, d);
			assert.equal(days, Math.floor(date.getTime() / 86400000), `${y}-${m}-${d}`);
			const back = D.civilFromDays(days);
			assert.deepEqual(back, {
				year: date.getUTCFullYear(),
				month: date.getUTCMonth() + 1,
				day: date.getUTCDate(),
				weekday: date.getUTCDay(),
			});
		}
		assert.equal(D.daysFromCivil(50, 1, 1), D.daysFromCivil(2050, 1, 1) - 730485);
		assert.ok(Number.isNaN(D.daysFromCivil(Number.NaN, 1, 1)));
		assert.ok(Object.is(D.daysFromCivil(1970, 1, 1), 0));
	});
	test("foldText, words, matches and decodeUriComponent are what they're defined by", () => {
		assert.equal(D.foldText("  Crème Brûlée\t"), "creme brulee");
		assert.equal(D.foldText("ÅNGSTRÖM ő"), "angstrom o");
		assert.deepEqual(D.words(" a b c\n\nd "), ["a", "b", "c", "d"]);
		assert.deepEqual(D.words("   "), []);
		assert.equal(D.matches("Ab", "^\\p{Lu}"), true);
		assert.equal(D.matches("ab", "("), false);
		assert.equal(D.decodeUriComponent("a%20b"), "a b");
		assert.equal(D.decodeUriComponent("%E0%A4%A"), null);
	});
	test("compareText is a total order: by the folded text, then lowercased, then lowercase first", () => {
		const names = ["b", "B", "a", "A", "é", "e", "E", " z", "ab", "Ab", "", "ő", "o", "Zoë", "zoe"];
		assert.deepEqual(names.slice().sort(D.compareText), [
			"",
			"a",
			"A",
			"ab",
			"Ab",
			"b",
			"B",
			"e",
			"E",
			"é",
			"o",
			"ő",
			" z",
			"zoe",
			"Zoë",
		]);
		for (const a of names)
			for (const b of names) {
				assert.equal(D.compareText(a, b), -D.compareText(b, a) || 0);
				assert.equal(D.compareText(a, b) === 0, a === b);
			}
	});
	test("parseJsonResult says why, parseUrl gives WHATWG's fields or null", () => {
		assert.deepEqual(D.parseJsonResult("[1]"), { ok: [1] });
		assert.equal(typeof D.parseJsonResult("{").err, "string");
		const u = D.parseUrl("https://h.example:81/p?q=%C3%A9#x");
		assert.equal(u.origin, "https://h.example:81");
		assert.deepEqual(u.query, [["q", "é"]]);
		assert.equal(D.parseUrl("/relative"), null);
	});
	test("validateJsonSchema is components/llm's validate", () => {
		assert.equal(D.validateJsonSchema, validate);
	});
});
