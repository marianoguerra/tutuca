// What is wrong in what a component says of itself: its fields, handlers, queries and uses.
import { Loop } from "../loop.js";
import { AbstractPath } from "../path.js";
import { Contract, PureChange } from "./component.js";
import { assignsToThis, contextUsedBy, worldReadsIn } from "./lint-source.js";
import { hasOwn, isKind, READ, typesIn } from "./lint-types.js";
import { signatureOf } from "./schema.js";
import { unmetUses } from "./uses.js";

// Tells of each thing wrong in a component, whatever views it has, by `report(level, code,
// message)`. `types` is a `SpecTypes`, `metas` what the components say of themselves is checked
// against.
export class SpecLint {
	constructor({ types, metas = [], report }) {
		this.types = types;
		this.scope = types.scope;
		this.metas = metas;
		this.report = report;
		this.spec = null;
	}
	lint(spec) {
		this.spec = spec;
		for (const schema of this.metas)
			for (const problem of schema.problems(spec)) this.report("error", "meta", problem);
		for (const [name, abstractPath] of Object.entries(spec.provides ?? {})) {
			const { problem } = this.types.leadsTo(spec, abstractPath);
			if (abstractPath instanceof AbstractPath && abstractPath.steps.length === 0)
				this.report("error", "bad-provide", `provides.${name} is the component itself`);
			else if (problem !== null)
				this.report("error", "bad-provide", `provides.${name}: ${problem}`);
		}
		for (const [name, type] of Object.entries(spec.fields)) {
			this.lintFieldType(name, type);
			this.lintOpaque(name, type);
			this.lintNotified(spec, name, type);
		}
		this.lintUses(spec);
		if (hasOwn(spec.fields, "$"))
			this.report("error", "reserved-field", "fields.$: $ says a component's ref where it is kept");
		for (const [name, loop] of Object.entries(spec.loops ?? {}))
			if (!(loop instanceof Loop)) this.report("error", "section-shape", `loops.${name} is a Loop`);
		for (const [name, locals] of Object.entries(spec.locals ?? {}))
			if (typeof locals !== "function")
				this.report("error", "section-shape", `locals.${name} is a function of the component`);
		if (spec.init !== null && spec.init !== undefined && typeof spec.init !== "function")
			this.report("error", "section-shape", "init is a function: init(draft, scope)");
		for (const [name, handler] of Object.entries(spec.on)) this.lintHandler(`on.${name}`, handler);
		for (const [askName, byOutcome] of Object.entries(spec.answers ?? {}))
			for (const [outcome, handler] of Object.entries(byOutcome))
				this.lintHandler(`answers.${askName}.${outcome}`, handler);
		for (const [name, read] of Object.entries(spec.queries ?? {})) {
			this.lintWorldReads(`queries.${name}`, read);
			if (assignsToThis(read))
				this.report(
					"error",
					"query-changes-this",
					`queries.${name} assigns to this: a query reads, a message changes`,
				);
		}
	}
	// What a component it holds says it notifies with is what this takes under that name: a
	// notification goes to whoever holds its sender, and the two say the args apart. Checked
	// where both say them.
	lintNotified(spec, name, type) {
		const held = this.types.specOfType(this.types.itemTypeOf(type) ?? type);
		if (held === null || held === undefined) return;
		for (const [notified, sent] of Object.entries(held.notifies ?? {})) {
			const taken = spec.messages?.[notified] ?? null;
			if (sent === null || taken === null) continue;
			const [sends, takes] = [signatureOf(sent), signatureOf(taken)];
			if (sends !== takes)
				this.report(
					"error",
					"notify-args",
					`on.${notified}: ${held.name}, in fields.${name}, notifies ${notified} with ${sends}, and it takes ${takes}`,
				);
		}
	}
	// A type lint can't read into: of a kind it doesn't know, at any depth. It is valid for
	// what it says, and what it holds (fields, items, a component) is nothing lint can check.
	lintOpaque(name, type) {
		const found = typesIn(type).find((inner) => !READ.includes(inner.kind));
		if (found !== undefined)
			this.report(
				"warning",
				"opaque-type",
				`fields.${name}: nothing is read of a ${signatureOf(found)}: its kind, ${found.kind}, isn't one of schema's`,
			);
	}
	// What it uses is met in the scope: someone answers the asks, and the components it names
	// are there and are what it expects. Without a scope nothing says, and nothing is reported.
	lintUses(spec) {
		if (this.scope === null) return;
		for (const { key, problem } of unmetUses(spec, this.scope))
			this.report("warning", "unmet-use", `uses.${key}: ${problem} in ${this.scope}`);
	}
	// A component of a name is made and checked through the scope: the name is one it has.
	lintFieldType(name, type) {
		if (this.scope === null) return;
		for (const inner of typesIn(type))
			if (isKind(inner, "NamedComponent") && this.scope.find("components", inner.name) === null)
				this.report(
					"warning",
					"unknown-component",
					`fields.${name}: no component named ${inner.name} in ${this.scope}`,
				);
	}
	lintHandler(label, handler) {
		const contract = handler instanceof Contract ? handler : null;
		const inner = contract === null ? handler : contract.handler;
		const isPure = inner instanceof PureChange;
		if (typeof inner.run === "function") {
			this.lintWorldReads(label, inner.run);
			if (isPure) this.lintPure(label, inner.run);
		}
		for (const askName of contract?.mayEmit("ask") ?? [])
			if (!hasOwn(this.spec.answers, askName))
				this.report(
					"warning",
					"unanswered-ask",
					`${label} asks ${askName}, and answers has no ${askName}: its answer is dropped`,
				);
	}
	// A pure handler's context only makes components: what else it needs comes as args.
	lintPure(label, run) {
		const context = contextUsedBy(run);
		if (context !== null)
			this.report(
				"error",
				"pure-uses-context",
				`${label} is pure: its ${context} only makes components, what else it needs comes as args`,
			);
	}
	// A handler that reads the clock or chance itself runs differently each time.
	lintWorldReads(label, run) {
		for (const { call, instead } of worldReadsIn(run))
			this.report(
				"warning",
				"nondeterministic-call",
				`${label}: ${call} changes between runs, ${instead} gives what the host was given`,
			);
	}
}
