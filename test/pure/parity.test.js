// Parity of every pure-tutuca port with the JavaScript module it ports, both run in tutuca JS:
// the same state, problems and HTML from each common component's defaults, from every story of
// the unit's books (their sequences replayed step by step) and from extra cases, then under
// seeded events (and drags, on stubbed element boxes). Drift between a port and its original
// fails here. The units and their documented differences are in parity-units.js, the machinery
// in parity-helpers.js.
import { registerHooks } from "node:module";
import { test } from "node:test";
import { docxTarget } from "../../src/docx/target.js";
import { jsTarget } from "../../src/jsast/target.js";
import { llmContextTarget, llmToolsTarget } from "../../src/llm/target.js";
import { mdTarget } from "../../src/mdast/target.js";
import { psTarget } from "../../src/ps/target.js";
import { tuiTarget } from "../../src/tui/target.js";
import { enableTargets } from "../../src/tutuca.js";

// site/examples/web-component.js imports emoji-picker-element from a CDN for its side effect
// (the page's job): an empty module here. Imported now, with the hook on just for it (a module
// hook slows every later import down), and cached for the unit.
const cdn = registerHooks({
	resolve: (specifier, context, next) =>
		specifier.startsWith("https:")
			? { url: "data:text/javascript,", shortCircuit: true }
			: next(specifier, context),
});
await import("../../site/examples/web-component.js");
cdn.deregister();
// Modules with renders for other targets load only when tutuca knows the targets.
enableTargets(
	tuiTarget,
	jsTarget,
	mdTarget,
	psTarget,
	docxTarget,
	llmContextTarget,
	llmToolsTarget,
);

const { UNITS, NOT_COMPARED } = await import("./parity-units.js");
const { runUnit } = await import("./parity-helpers.js");

// Handlers a notify bubbles to and the root doesn't have are logged by the host, in both; the
// noise says nothing a comparison doesn't.
const quietly = async (fn) => {
	const { log, warn } = console;
	console.log = console.warn = () => {};
	try {
		return await fn();
	} finally {
		Object.assign(console, { log, warn });
	}
};

for (const unit of UNITS) {
	test(`parity: ${unit.name}`, () => quietly(() => runUnit(unit)));
}

for (const [unit, why] of Object.entries(NOT_COMPARED)) {
	test(`parity: ${unit}`, { todo: why }, () => {});
}
