// Component modules importing each other (src/pure/imports.js, componentImports in module.js):
// imported modules' own imports, value and type, and what they bring along.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { specifierFrom } from "../../src/pure/imports.js";
import { componentModule } from "../../src/pure/module.js";
import { Driver } from "../../src/testing/driver.js";
import { Scope } from "../../src/tutuca.js";

// Modules by path relative to the top module, as resolve is given them.
const resolverOf = (files) => (spec) => files[spec.endsWith(".ts") ? spec : `${spec}.ts`] ?? null;
const load = (files, path = "./main.tutuca.ts") =>
	componentModule(files[path], { resolve: resolverOf(files) });
const codesOf = (r) => r.diagnostics.map((d) => `${d.code} ${d.message}`);

describe("specifierFrom", () => {
	test("joins a module's relative specifier to where the module is", () => {
		assert.equal(specifierFrom(null, "./a.tutuca"), "./a.tutuca");
		assert.equal(specifierFrom("./lib/a.tutuca", "./b.tutuca"), "./lib/b.tutuca");
		assert.equal(specifierFrom("./lib/a.tutuca", "../b.tutuca"), "./b.tutuca");
		assert.equal(specifierFrom("./a.tutuca", "../b.tutuca"), "../b.tutuca");
		assert.equal(specifierFrom("../x/a.tutuca", "../y/b.tutuca"), "../y/b.tutuca");
		assert.equal(specifierFrom("/r/x/a.tutuca", "../y/b.tutuca"), "/r/y/b.tutuca");
		assert.equal(specifierFrom("./lib/a.tutuca", "tutuca/view"), "tutuca/view");
	});
});

describe("componentModule, an imported module's own imports", () => {
	const files = {
		"./main.tutuca.ts": `import { div } from "tutuca/view";
import { label } from "./lib/a.tutuca";
import type { Box } from "./lib/box.tutuca";
export type Main = { n: number; box: Box | null };
export const Main = {
	defaults: { n: 2, box: null },
	on: { go: { run(next) { next.n = label(this.n); } } },
	view: div({}, "m"),
};`,
		// a's value import of b is b beside it, in lib/.
		"./lib/a.tutuca.ts": `import { base } from "./b.tutuca";
export function label(n: number): number { return base(n) + 1; }`,
		"./lib/b.tutuca.ts": "export function base(n: number): number { return n * 10; }",
		// box's type import of Paint is paint beside it, in lib/.
		"./lib/box.tutuca.ts": `import { span } from "tutuca/view";
import type { Paint } from "./paint.tutuca";
export type Box = { paint: Paint };
export const Box = { defaults: { paint: "sky" }, view: span({}, "b") };`,
		"./lib/paint.tutuca.ts": `export type Paint = "amber" | "sky";`,
	};
	test("are read from the imported module's folder", () => {
		const r = load(files);
		assert.deepEqual(codesOf(r), []);
		const scope = new Scope();
		scope.register(r.components);
		const d = new Driver({ root: scope.make("Main", {}) });
		d.send("go");
		d.drain();
		assert.equal(d.state.n, 21);
	});
});

describe("componentModule, a type import of a component whose type names an import of its module", () => {
	const files = {
		"./main.tutuca.ts": `import { div } from "tutuca/view";
import type { Holder } from "./holder.tutuca";
export type User = { h: Holder | null };
export const User = {
	defaults: { h: null },
	on: { mk: { run(next) { next.h = next.h === null ? null : next.h; } } },
	view: div({}),
};`,
		"./holder.tutuca.ts": `import { div } from "tutuca/view";
import type { Leaf } from "./leaf.tutuca";
export type Holder = { leaves: Leaf[] };
export const Holder = { defaults: { leaves: [] }, view: div({}) };`,
		"./leaf.tutuca.ts": `import { div } from "tutuca/view";
export type Leaf = { n: number };
export const Leaf = { defaults: { n: 0 }, view: div({}) };`,
	};
	test("brings the third module's type along", () => {
		assert.deepEqual(codesOf(load(files)), []);
	});
	test("brings the types its pure messages take along, which tutuca.apply names", () => {
		const r = load({
			"./main.tutuca.ts": `import { div } from "tutuca/view";
import type { Piano } from "./piano.tutuca";
export type Card = { piano: Piano };
export const Card = {
	on: { warm: { run(next) { next.piano = tutuca.apply(this.piano, "setPaint", "amber"); } } },
	view: div({}),
};`,
			"./piano.tutuca.ts": `import { span } from "tutuca/view";
import type { Paint } from "./paint.tutuca";
export type Piano = { paint: string };
export const Piano = {
	defaults: { paint: "sky" },
	on: { setPaint: { pure: true, run(next, [paint]: [Paint]) { next.paint = paint; } } },
	view: span({}, "p"),
};`,
			"./paint.tutuca.ts": `export type Paint = "amber" | "sky";`,
		});
		assert.deepEqual(codesOf(r), []);
	});
});

describe("componentModule, a value import of a helper whose signature names a component", () => {
	const lib = `import { span } from "tutuca/view";
export interface Shape { area(): number }
export type Leaf = { n: number };
export const Leaf = { defaults: { n: 0 }, view: span({}, "leaf") };
export function mk(ctx: Readonly<MakeCtx>, n: number): Leaf | Shape { return ctx.make("Leaf", { n }); }`;
	const main = (imports) => `import { div } from "tutuca/view";
import { mk } from "./lib.tutuca";
${imports}
export type Main = { leaf: Leaf | Shape | null };
export const Main = {
	defaults: { leaf: null },
	on: { go: { run(next, [n]: [number], ctx) { next.leaf = mk(ctx, n); } } },
	view: div({}, "m"),
};`;
	test("names the component by type: it isn't copied into the importer", () => {
		const r = load({ "./main.tutuca.ts": main(""), "./lib.tutuca.ts": lib });
		assert.deepEqual(codesOf(r), []);
		assert.deepEqual(Object.keys(r.components), ["Main"]);
	});
	test("an import type of it beside the value import is the same type", () => {
		const r = load({
			"./main.tutuca.ts": main('import type { Leaf, Shape } from "./lib.tutuca";'),
			"./lib.tutuca.ts": lib,
		});
		assert.deepEqual(codesOf(r), []);
		assert.deepEqual(Object.keys(r.components), ["Main"]);
	});
});

describe("componentModule, an import type of a type a value import brings", () => {
	test("is one type, not one declared twice", () => {
		const r = load({
			"./main.tutuca.ts": `import { span } from "tutuca/view";
import type { Paint } from "./paint.tutuca";
import { paintOf } from "./paint.tutuca";
export type X = { p: Paint; readonly s: string };
export const X = { defaults: { p: "sky" }, queries: { get s(): string { return paintOf(this.p); } }, view: span({}, "x") };`,
			"./paint.tutuca.ts": `export type Paint = "amber" | "sky";
export function paintOf(p: Paint): string { return p; }`,
		});
		assert.deepEqual(codesOf(r), []);
	});
});
