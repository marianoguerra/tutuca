// The bundles, used from TypeScript by the paths the package exports: each has its types
// beside it (dist/tutuca.<name>.d.ts, which scripts/dist.js writes), and a name is the type of
// the module the bundle has it of. tsc checks this file (npm run check:ts, which builds dist/
// first), and node runs it against the bundles themselves.
import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: the package, by its own name: Node and tsc resolve it by its exports.
import { component, Host, type InstanceOf, NumberType, Schema, type StringType } from "tutuca";
import { Host as CoreHost, type StringType as CoreStringType } from "tutuca/core";
import { Checks } from "tutuca/dev";
import { Host as MinHost } from "tutuca/dist/tutuca.full.min.js";
import { component as effectComponent } from "tutuca/effect";
import { lint } from "tutuca/lint";
import { Driver, story } from "tutuca/test";
import { TuiTarget } from "tutuca/tui";
import type { Host as ExtraHost } from "../src/extra/host.js";
import type { StringType as ExtraStringType } from "../src/extra/schema.js";
import type { Host as ModuleHost } from "../src/host.js";
import type { StringType as ModuleStringType } from "../src/schema.js";

// Whether two types are the same one: same<A, B>(true) compiles only when they are.
type Equal<A, B> =
	(<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(_proof: Equal<A, B>): void => {};

test("a bundle's name has the type of the module the bundle has it of", () => {
	// The full bundle's are the extras', the core's the modules' own.
	same<Host, ExtraHost>(true);
	same<StringType, ExtraStringType>(true);
	same<CoreHost, ModuleHost>(true);
	same<CoreStringType, ModuleStringType>(true);
	// @ts-expect-error the full bundle's Host isn't the core's.
	same<Host, ModuleHost>(true);
	// The minified one is the same bundle.
	same<MinHost, Host>(true);
	assert.notEqual(Host, CoreHost);
	assert.equal(MinHost.name.length > 0, true);
});

test("what a component written with a bundle is, is inferred as with the modules", () => {
	const Counter = component({
		name: "Counter",
		model: Schema.Struct({ count: new NumberType() }),
	}).make({
		on: {
			inc: (draft) => {
				draft.count += 1;
			},
		},
	});
	const counter = Counter.make({ count: 2 });
	same<InstanceOf<typeof Counter>["count"], number>(true);
	assert.equal(counter.count, 2);
});

test("the bundles beside the full one have their types too", () => {
	for (const value of [lint, Checks, effectComponent, TuiTarget, Driver, story])
		assert.equal(typeof value, "function");
});
