// Parity of pure-tutuca ports with their JavaScript originals, both run in tutuca JS: the JS
// module's components in one scope, the port's in another, then the same roots, events, sends
// and answers on both, comparing state, problems and the rendered HTML after each.
//
// A unit is a table entry (see parity-units.js): which JS modules and which port files, the
// states to start from (each common component's defaults, the stories of the unit's books,
// extra cases), the driven ops and the seeded fuzzing. Known differences are named
// normalisations or skips in the entry, each with the reason it exists.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderDocxTree } from "../../src/docx/index.js";
import { renderJs } from "../../src/jsast/index.js";
import { callLlmTool, renderLlmContext, renderLlmTools } from "../../src/llm/index.js";
import { renderMd } from "../../src/mdast/index.js";
import { printPs, renderPsTree } from "../../src/ps/index.js";
import { componentModule } from "../../src/pure/module.js";
import { runStep } from "../../src/stories/stories.js";
import { Driver, snapshot } from "../../src/testing/driver.js";
import { startTui } from "../../src/tui/terminal.js";
import { ComponentSpec, isComponent, Scope, scopeOf, specOf } from "../../src/tutuca.js";
import { dom } from "../helpers.js";

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const inRepo = (path) => resolve(REPO, path);
const read = (file) => readFileSync(file, "utf8");

// --- loading ------------------------------------------------------------------------------

// The ComponentSpecs a module exports, directly or one or two levels inside objects (the
// `fooComponents` records).
const specsIn = (value, found = new Map(), depth = 0) => {
	if (value instanceof ComponentSpec) {
		if (!found.has(value.name)) found.set(value.name, value);
	} else if (depth < 2 && value !== null && typeof value === "object") {
		for (const v of Object.values(value)) specsIn(v, found, depth + 1);
	}
	return found;
};

export const importRepo = (path) => import(pathToFileURL(inRepo(path)).href);

// A scope with every component the JS modules export (the first of a name wins).
export const jsScopeOf = async (modules) => {
	const found = new Map();
	for (const path of modules) specsIn(await importRepo(path), found);
	const scope = new Scope();
	scope.register(Object.fromEntries(found));
	return scope;
};

const resolverOf = (file) => (spec) => {
	try {
		return read(resolve(dirname(file), spec.endsWith(".ts") ? spec : `${spec}.ts`));
	} catch {
		return null;
	}
};
// A scope with the port files' components, each file's .tutuca imports loaded first, as a
// page would. Diagnostics fail the load. scope.own: the names the first file defines.
export const portScopeOf = (files) => {
	const scope = new Scope();
	let own = null;
	const loaded = new Set();
	const load = (file) => {
		if (loaded.has(file)) return;
		loaded.add(file);
		for (const m of read(file).matchAll(/from "(\.[^"]*\.tutuca)(?:\.ts)?"/g)) {
			load(resolve(dirname(file), `${m[1]}.ts`));
		}
		const d = componentModule(read(file), { resolve: resolverOf(file) });
		assert.deepEqual(
			d.diagnostics.map((x) => `${x.code} ${x.message}`),
			[],
			`${file} loads with no diagnostics`,
		);
		scope.registerInterfaces(d.interfaces);
		scope.registerAskHandlers(d.askHandlers);
		scope.registerMetaSchemas(d.metaSchemas);
		scope.register(d.components);
		if (file === inRepo(files[0])) own = Object.keys(d.components);
	};
	for (const f of files) load(inRepo(f));
	scope.own = own;
	return scope;
};
// A value made in JS (a fixture's piece, say), made again in scope: each component by its name
// from its fields, the same all the way down.
export const remake = (scope, v) => {
	if (v === null || typeof v !== "object") return v;
	if (Array.isArray(v)) return v.map((x) => remake(scope, x));
	if (isComponent(v)) {
		const fields = {};
		for (const name of Object.keys(specOf(v).fields)) fields[name] = remake(scope, v[name]);
		return scope.make(specOf(v).name, fields);
	}
	return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remake(scope, x)]));
};

// --- what is compared ---------------------------------------------------------------------

// The HTML, data-eid numbered in order of appearance (the ids are per page). Always
// normalised: tutuca/view's button() says type="button", which tag.button doesn't.
export const shown = (node) => {
	const seen = new Map();
	return node.innerHTML
		.replaceAll('<button type="button"', "<button")
		.replace(/data-eid="(\d+)"/g, (_, id) => {
			if (!seen.has(id)) seen.set(id, seen.size);
			return `data-eid="${seen.get(id)}"`;
		});
};
// What went wrong in a run of problem reports, in words both runtimes say, sorted.
export const issuesOf = (reports) =>
	reports
		.flatMap((r) => [
			...(r.outcome === "failed" || (r.error !== undefined && r.error !== null) ? ["failed"] : []),
			...(r.issues ?? []).map((i) =>
				i.check === "state" ? `${i.field ?? i.component}: ${i.reason}` : i.reason,
			),
		])
		.sort();
export const stateOf = (driver) => JSON.parse(JSON.stringify(snapshot(driver.state)) ?? "null");

// What a root renders to every other target (the targets must be enabled): a 60x14 terminal
// screen, JS, Markdown, PostScript, a docx tree, the LLM context and tools. A target that
// throws gives its message.
const plain = (v) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "function" ? "fn" : x)));
const tuiScreen = (root) => {
	const components = scopeOf(root).specs;
	const { screen, host } = startTui({ components, root, width: 60, height: 14 });
	const text = screen.toString();
	host.stop?.();
	return text;
};
export const rendersOf = (root) => {
	const safe = (f) => {
		try {
			return f();
		} catch (error) {
			return `throws: ${(error.issues ?? [error.message]).join("; ")}`;
		}
	};
	return {
		tui: safe(() => tuiScreen(root)),
		js: safe(() => renderJs(root)),
		md: safe(() => renderMd(root)),
		ps: safe(() => printPs(renderPsTree(root))),
		docx: safe(() => plain(renderDocxTree(root))),
		llmContext: safe(() => renderLlmContext(root)),
		llmTools: safe(() => plain(renderLlmTools(root))),
	};
};

// --- geometry -----------------------------------------------------------------------------

// Every element's box, the same in both pages: 20 high, 100 wide, below its earlier siblings
// and inside its parent's (tops add up), so dropHalf/dropIndex/svgPoint read real numbers.
const stubGeometry = (window) => {
	window.Element.prototype.getBoundingClientRect = function () {
		let top = 0;
		for (let n = this; n?.parentNode; n = n.parentNode) {
			const siblings = n.parentNode.children ? [...n.parentNode.children] : [];
			top += 20 * Math.max(0, siblings.indexOf(n));
		}
		return { top, left: 0, width: 100, height: 20, bottom: top + 20, right: 100, x: 0, y: top };
	};
};

// One page for each side, shared by every pair (each Driver renders into its own detached
// <main>, where its host listens): a jsdom window is slow to make.
const pages = {};
const page = (side) => {
	if (pages[side] === undefined) {
		const window = dom();
		stubGeometry(window);
		pages[side] = window.document;
	}
	return pages[side];
};

const KINDS = { mouse: "MouseEvent", key: "KeyboardEvent", custom: "CustomEvent", plain: "Event" };
const kindOf = (type, init) =>
	"detail" in init
		? "custom"
		: type.startsWith("key")
			? "key"
			: /^(click|dblclick|mouse|pointer|drag|drop|contextmenu)/.test(type)
				? "mouse"
				: "plain";
// Dispatches type on el as a browser would: bubbling, cancelable, the init's members.
export const dispatch = (el, type, { value, checked, ...init } = {}) => {
	if (value !== undefined && "value" in el) el.value = value;
	if (checked !== undefined && "checked" in el) el.checked = checked;
	const view = el.ownerDocument.defaultView;
	const Kind = view[KINDS[kindOf(type, init)]];
	el.dispatchEvent(new Kind(type, { bubbles: true, cancelable: true, ...init }));
};

// --- a pair of drivers ----------------------------------------------------------------------

// The seeded generator the fuzzing picks with (the same LCG the sweep uses).
const lcg = (seed) => {
	let s = seed;
	return (n) => {
		s = (s * 1103515245 + 12345) % 2147483648;
		return s % n;
	};
};
export const EVENTS = [
	["click", {}],
	["input", { value: "abc" }],
	["input", { value: "12" }],
	["change", { checked: true }],
	["keydown", { key: "Enter" }],
	["click", {}],
];

// The JS original and the port, driven together. known: the unit's named normalisations
// ({ html: [{ why, fix(html) }], issues: [{ why, fix(jsIssues, portIssues) => [js, port] }],
// portArgs: { message: { why, map(args) } }, the args the port's message takes for the JS's),
// and renders: true to compare every other target's render too (not while fuzzing).
export class Pair {
	constructor(label, jsRoot, portRoot, known = {}) {
		this.label = label;
		this.known = known;
		this.portArgs = known.portArgs ?? {};
		this.js = new Driver({ root: jsRoot, document: page("js") });
		this.port = new Driver({ root: portRoot, document: page("port") });
		this.check("made", [0, 0]);
	}
	html(driver) {
		let html = shown(driver.rootNode);
		for (const { fix } of this.known.html ?? []) html = fix(html);
		return html;
	}
	// Compares what both did since before ([js, port] report counts) and what they show now.
	check(where, before) {
		const at = `${this.label}: ${where}`;
		let jsIssues = issuesOf(this.js.problemsSince(before[0]));
		let portIssues = issuesOf(this.port.problemsSince(before[1]));
		for (const { fix } of this.known.issues ?? [])
			[jsIssues, portIssues] = fix(jsIssues, portIssues);
		assert.deepEqual(portIssues, jsIssues, `${at}: problems`);
		assert.deepEqual(stateOf(this.port), stateOf(this.js), `${at}: state`);
		assert.equal(this.html(this.port), this.html(this.js), `${at}: html`);
		if (this.known.renders && !this.fuzzing) {
			assert.deepEqual(rendersOf(this.port.state), rendersOf(this.js.state), `${at}: renders`);
		}
	}
	marks() {
		return [this.js.reports.length, this.port.reports.length];
	}
	// Runs fn(driver) on both (errors are compared, not thrown) and checks.
	both(where, fn) {
		const before = this.marks();
		const errors = [this.js, this.port].map((d) => {
			try {
				fn(d);
				d.drain();
				return null;
			} catch (error) {
				return String(error?.message ?? error);
			}
		});
		assert.deepEqual(errors[1] === null, errors[0] === null, `${this.label}: ${where}: throws`);
		this.check(where, before);
	}
	// A story step (src/stories' runStep) on both: the same status, then the same everything.
	// A check step's predicate runs on the JS state only: it may call the original's methods
	// (toJson(), ...), which ports spell as queries, and the states are compared anyway.
	step(where, s) {
		if (s.kind === "check") {
			assert.equal(runStep(this.js, s).status, "ok", `${this.label}: ${where}: JS check`);
			return;
		}
		const before = this.marks();
		const portStep =
			s.kind === "send" && s.name in this.portArgs
				? { ...s, args: this.portArgs[s.name].map(s.args) }
				: s;
		const [a, b] = [runStep(this.js, s).status, runStep(this.port, portStep).status];
		assert.equal(b, a, `${this.label}: ${where}: step status`);
		this.check(where, before);
	}
	// A driven op: ["send", name, args, opts] | ["answer", ask, outcome, args, opts] |
	// ["fire", type, selector, init] | ["drag", fromSel, toSel] |
	// ["pfire", type, selector, n, init] (the n-th match) |
	// ["pdrag", fromSel, n, toSel, m, init] (drop events at init's position) |
	// ["tool", name, input] (an LLM tool call, as callLlmTool makes it) |
	// ["dropFiles", selector, [{ name, type, text }]] (a drop from outside the page, those files
	// in its dataTransfer).
	op(o) {
		const [kind, ...xs] = o;
		const nth = (d, sel, n) => d.rootNode.querySelectorAll(sel)[n];
		this.both(`op ${JSON.stringify(o)}`, (d) => {
			if (kind === "send") {
				const args = xs[1] ?? [];
				const mapped = d === this.port && xs[0] in this.portArgs;
				d.send(xs[0], mapped ? this.portArgs[xs[0]].map(args) : args, xs[2]);
			} else if (kind === "answer") d.answer(xs[0], xs[1], xs[2] ?? [], xs[3]);
			else if (kind === "tool") callLlmTool(d.host, { name: xs[0], input: xs[1] ?? {} });
			else if (kind === "fire") dispatch(d.elementOf(xs[1]), xs[0], xs[2]);
			else if (kind === "drag") d.drag(xs[0], xs[1]);
			else if (kind === "pfire") dispatch(nth(d, xs[1], xs[2]), xs[0], xs[3]);
			else if (kind === "pdrag") {
				const [from, to] = [nth(d, xs[0], xs[1]), nth(d, xs[2], xs[3])];
				dispatch(from, "dragstart");
				for (const type of ["dragenter", "dragover", "drop"]) dispatch(to, type, xs[4]);
				dispatch(from, "dragend");
			} else if (kind === "dropFiles") {
				const el = d.elementOf(xs[0]);
				const view = el.ownerDocument.defaultView;
				const files = xs[1].map(
					({ name, type, text = "" }) => new view.File([text], name, { type }),
				);
				const drop = new view.Event("drop", { bubbles: true, cancelable: true });
				Object.defineProperty(drop, "dataTransfer", { value: { files, types: ["Files"] } });
				el.dispatchEvent(drop);
			} else throw new Error(`unknown op ${kind}`);
		});
	}
	// steps seeded events on elements with bindings, picked by index (the same in both pages);
	// extra events join EVENTS; drags (when on) drag a [draggable] onto any bound element at a
	// picked height. skip: [{ why, selector }] elements not fired at.
	fuzz({ seed = 7, steps = 40, events = [], drags = false, skip = [] } = {}) {
		const next = lcg(seed);
		this.fuzzing = true;
		const all = [...EVENTS, ...events];
		const targets = (d) =>
			[...d.rootNode.querySelectorAll("[data-eid]")].filter(
				(el) => !skip.some(({ selector }) => el.matches(selector)),
			);
		for (let i = 0; i < steps; i++) {
			const count = targets(this.js).length;
			if (count === 0) break;
			const at = next(count);
			const dragging = drags && next(4) === 0;
			if (dragging) {
				const sources = this.js.rootNode.querySelectorAll("[draggable]").length;
				if (sources === 0) continue;
				const from = next(sources);
				const clientY = next(200);
				this.both(`fuzz ${i}: drag ${from} onto ${at} at y ${clientY}`, (d) => {
					const source = d.rootNode.querySelectorAll("[draggable]")[from];
					const target = targets(d)[at];
					dispatch(source, "dragstart");
					for (const type of ["dragenter", "dragover", "drop"])
						dispatch(target, type, { clientY, clientX: 50 });
					dispatch(source, "dragend");
				});
				continue;
			}
			const [type, init] = all[next(all.length)];
			this.both(`fuzz ${i}: ${type} on element ${at}`, (d) => {
				const el = targets(d)[at];
				if (el) dispatch(el, type, init);
			});
		}
		this.fuzzing = false;
	}
}

// --- a unit -------------------------------------------------------------------------------

// Runs every start of a unit (see parity-units.js), each with its own Pair:
// - each component the first port file defines, from its defaults, when JS has it too
//   (unless unit.noDefaults names it); if one can't be made, neither can the other;
// - each story with a make of the unit's books, fuzzed, and each of its sequences replayed
//   step by step (unless skipStories / skipSequences name it; with onlyStories, just those);
// - unit.cases, with their ops driven first, then fuzzed;
// - unit.divergences: each an expected difference, asserted as such by its own check.
// Gives back what it covered.
export const runUnit = async (unit) => {
	const js = await jsScopeOf(unit.js);
	if (unit.jsSpecs) js.register(await unit.jsSpecs());
	const books = [];
	// "path" is the module's default export, "path#name" its export name.
	for (const ref of unit.books ?? []) {
		const [path, name = "default"] = ref.split("#");
		const book = (await importRepo(path))[name];
		assert.ok(book?.stories, `${ref} is a book`);
		books.push(book);
	}
	// The book's own components (wrappers its stories make) are JS's too.
	for (const book of books) {
		const own = Object.entries(book.components).filter(([name]) => !(name in js.specs));
		js.register(Object.fromEntries(own));
	}
	const port = portScopeOf(unit.port);
	// Components a book defines for its stories alone (wrappers, editable frames), not part of
	// the unit: registered in the port's scope too, so those stories run on the port's parts.
	for (const name of Object.keys(unit.bookOnly ?? {})) {
		const spec = books.map((b) => b.components[name]).find(Boolean);
		assert.ok(spec, `${unit.name}: bookOnly ${name} is in a book`);
		port.register({ [name]: spec });
	}
	// Test-only holders (parity-fixtures.js), the same JS component in both scopes.
	for (const scope of [js, port]) {
		if (unit.wrappers) scope.register(unit.wrappers);
		for (const book of books) scope.registerAskHandlers(book.askHandlers);
		if (unit.asks) scope.registerAskHandlers(unit.asks());
	}
	const fuzzOf = (...extra) => Object.assign({ steps: 30 }, unit.fuzz, ...extra);
	const known = { ...unit.known, renders: unit.renders ?? false };
	const covered = { defaults: [], stories: [], sequences: 0, cases: [], divergences: [] };
	// fromJs: the start is made in JS and remade, field by field, in the port's scope (for
	// fixtures whose pieces only a JS holder makes).
	const pairOf = (label, make, fromJs = false) => {
		const jsRoot = make(js);
		let portRoot;
		try {
			portRoot = fromJs ? remake(port, make(js)) : make(port);
		} catch (error) {
			assert.fail(`${unit.name}: ${label}: made in JS, not from the port: ${error.message}`);
		}
		return new Pair(`${unit.name}: ${label}`, jsRoot, portRoot, known);
	};

	// Each component the unit's own port file defines (not the parts it imports or holds).
	const common = port.own.filter((n) => n in js.specs);
	for (const name of common) {
		if (name in (unit.noDefaults ?? {})) continue;
		const made = [js, port].map((scope) => {
			try {
				return { ok: scope.make(name, {}) };
			} catch (error) {
				return { err: error.message };
			}
		});
		assert.equal("ok" in made[1], "ok" in made[0], `${unit.name}: ${name} from defaults: made`);
		if ("err" in made[0]) continue;
		new Pair(`${unit.name}: ${name} from defaults`, made[0].ok, made[1].ok, known).fuzz(fuzzOf());
		covered.defaults.push(name);
	}

	for (const book of books) {
		for (const story of book.stories) {
			if (story.make === undefined || story.id in (unit.skipStories ?? {})) continue;
			if (unit.onlyStories && !unit.onlyStories.includes(story.id)) continue;
			const make = (scope) => story.make(scope.components);
			const fromJs = unit.storiesFromJs ?? false;
			pairOf(`story ${story.id}`, make, fromJs).fuzz(fuzzOf(unit.storyFuzz));
			for (const [seq, steps] of Object.entries(story.sequences ?? {})) {
				// A skipped sequence is a why, or { why, from }: compared up to step from (1-based).
				const skip = unit.skipSequences?.[`${story.id} › ${seq}`];
				if (typeof skip === "string") continue;
				const pair = pairOf(`story ${story.id} › ${seq}`, make, fromJs);
				for (const [i, s] of steps.entries()) {
					if (skip !== undefined && i + 1 >= skip.from) break;
					pair.step(`${i + 1}. ${s.label ?? s.kind}`, s);
				}
				covered.sequences++;
			}
			covered.stories.push(story.id);
		}
	}

	for (const c of unit.cases ?? []) {
		const make = c.make
			? (scope) => c.make(scope.components, scope)
			: (scope) => scope.make(c.component, c.fields ?? {});
		const pair = pairOf(`case ${c.name}`, make, c.fromJs ?? false);
		for (const o of c.ops ?? []) pair.op(o);
		if (c.fuzz !== false) pair.fuzz(fuzzOf(unit.caseFuzz, c.fuzz));
		covered.cases.push(c.name);
	}

	for (const d of unit.divergences ?? []) {
		const pair = (label, make) => pairOf(`${d.name}: ${label}`, make);
		await d.check({ js, port, pair, books });
		covered.divergences.push(d.name);
	}

	// What the entry names to leave out or keep must still be there, or it's gone stale.
	const ids = books.flatMap((b) => b.stories.map((st) => st.id));
	const seqs = books.flatMap((b) =>
		b.stories.flatMap((st) => Object.keys(st.sequences ?? {}).map((q) => `${st.id} › ${q}`)),
	);
	const stale = [
		...Object.keys(unit.noDefaults ?? {}).filter((n) => !common.includes(n)),
		...Object.keys(unit.skipStories ?? {}).filter((id) => !ids.includes(id)),
		...(unit.onlyStories ?? []).filter((id) => !covered.stories.includes(id)),
		...Object.keys(unit.skipSequences ?? {}).filter((q) => !seqs.includes(q)),
	];
	assert.deepEqual(stale, [], `${unit.name}: entries that name nothing`);
	return covered;
};
