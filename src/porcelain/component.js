import { AnswerHandler, Ask } from "../ask.js";
import { Change, ComponentSpec, Contract, PureChange, Query, Replace } from "../extra/component.js";
import { Interface } from "../extra/interface.js";
import { StructType } from "../extra/schema.js";
import { AskUse } from "../extra/uses.js";
import { Loop } from "../loop.js";
import { AbstractPath } from "../path.js";
import { isPlainObject, Type } from "../schema.js";
import { shapesOf } from "./message.js";
import { abstractPath } from "./path.js";
import { dialectOf, html } from "./tags.js";
import { toUse } from "./uses.js";
import { viewOf } from "./view.js";

const mapValues = (object, map) =>
	Object.fromEntries(Object.entries(object).map(([name, value]) => [name, map(value, name)]));

// What handles a message, from how it was written:
// - a function is a `Change`;
// - `{ run, pure, replace, pre, post, why, emits }` is the kind `pure` or `replace` says (a
//   `Change` when neither does), in a `Contract` when it says anything of one;
// - a handler is itself.
// The type of the message's args isn't said here: the declaration says it (`messages`).
const toHandler = (entry, name) => {
	if (typeof entry === "function") return new Change(entry);
	if (typeof entry?.handle === "function") return entry;
	if (typeof entry?.run !== "function")
		throw new TypeError("A handler is a function, { run, ... } or a handler of its own");
	const { run, pure = false, replace = false, ...contract } = entry;
	if (Object.hasOwn(contract, "args"))
		throw new TypeError(`${name}: the type of its args is said in the declaration's messages`);
	if (pure && replace) throw new TypeError("A handler is pure or replaces, not both");
	const handler = pure ? new PureChange(run) : replace ? new Replace(run) : new Change(run);
	return Object.keys(contract).length === 0 ? handler : new Contract(handler, contract);
};

// The answers, as a list of `AnswerHandler`s or by the ask's name: `{ now: { ok, error } }`.
// An ask of the same name is the same ask.
// By name, the name is the key of an ask the declaration uses, or else an ask's own.
const toAnswers = (answers, used) => {
	const askOf = (name) => (used[name] instanceof AskUse ? used[name].ask : new Ask(name));
	const list = Array.isArray(answers)
		? answers
		: Object.entries(answers).map(
				([askName, handlers]) => new AnswerHandler(askOf(askName), handlers),
			);
	return list.map(({ ask, handlers }) => new AnswerHandler(ask, mapValues(handlers, toHandler)));
};

// Where what is provided is: an `AbstractPath`, a field's name, or a list of steps and names.
const toAbstractPath = (said) =>
	said instanceof AbstractPath ? said : abstractPath(...[said].flat());

// The types of a query, from how they were written: a type is what it gives, and
// `{ args, returns }` the types of its args, in order, and of what it gives.
const toQueryTypes = (said) =>
	said instanceof Type ? { args: [], returns: said } : { args: [], returns: null, ...said };

// The queries as a spec takes them: each the declaration says is a `Query`, with its types.
// When the declaration says its queries, they are exactly those written.
const toQueries = (name, types, queries) => {
	if (types === null) return queries;
	const written = Object.getOwnPropertyDescriptors(queries);
	for (const queryName of Object.keys(types))
		if (!Object.hasOwn(written, queryName))
			throw new Error(`${name}: it says it has the query ${queryName} and doesn't`);
	const typed = {};
	for (const [queryName, property] of Object.entries(written)) {
		if (!Object.hasOwn(types, queryName))
			throw new Error(
				`${name}: it has the query ${queryName}, which isn't among those it says it has`,
			);
		const read =
			property.value instanceof Query ? property.value.read : (property.get ?? property.value);
		typed[queryName] = new Query(read, types[queryName]);
	}
	return typed;
};

// What a declaration says of a loop: the field it goes over, and the types of what its
// `enrich` gives a body besides the item. Written as the field's name alone, or `{ of, locals }`.
const toLoopSaid = (name, model) => (said, loopName) => {
	const { of, locals = {} } = typeof said === "string" ? { of: said } : said;
	const field = model.fields[of];
	const held = field?.kind === "NullOr" ? field.of : field;
	if (held?.kind !== "Array" && held?.kind !== "Record")
		throw new TypeError(
			`${name}: the loop ${loopName} is of ${of}, which is no array and no record of its model`,
		);
	return { of, locals };
};

// The loops as a spec takes them: `Loop`s, each of what the declaration says it is of. A loop
// the declaration says needs no hooks written; one written must be one it says, when it says
// any, and can't say it is of something else.
const HOOKS = ["prepare", "iter", "filter", "identity", "enrich"];
const toLoops = (name, said, written) => {
	if (said === null)
		return mapValues(written, (loop) => (loop instanceof Loop ? loop : new Loop(loop)));
	for (const loopName of Object.keys(written))
		if (!Object.hasOwn(said, loopName))
			throw new Error(
				`${name}: it has the loop ${loopName}, which isn't among those it says it has`,
			);
	return mapValues(said, ({ of }, loopName) => {
		const hooks = written[loopName] ?? {};
		if (hooks.of !== null && hooks.of !== undefined && hooks.of !== of)
			throw new Error(`${name}: the loop ${loopName} is of ${of}, as its declaration says`);
		const kept = Object.fromEntries(
			HOOKS.filter((hook) => typeof hooks[hook] === "function").map((hook) => [hook, hooks[hook]]),
		);
		return new Loop({ ...kept, of });
	});
};

// The locals the declaration says are exactly those written, when it says any.
const checkLocals = (name, said, written) => {
	if (said === null) return;
	const [says, has] = [Object.keys(said), Object.keys(written)];
	const missing = says.filter((localsName) => !has.includes(localsName));
	if (missing.length > 0)
		throw new Error(`${name}: it says it has the locals ${missing.join(", ")} and doesn't`);
	const unsaid = has.filter((localsName) => !says.includes(localsName));
	if (unsaid.length > 0)
		throw new Error(
			`${name}: it has the locals ${unsaid.join(", ")}, which aren't among those it says it has`,
		);
};

// One view is the main one; several are by name. Each is as `viewOf` takes it: a function of
// `h` and `m`, or the view itself.
const toViews = (said, declaration, dialect, loops) =>
	mapValues(isPlainObject(said) ? said : { main: said }, (view) =>
		viewOf(view, declaration, dialect, loops),
	);

// The views each spec was written with, by the name of the target they are for, as written;
// what was made of them, by target name and dialect (a view written as a function is made in
// each dialect it is asked for in, once); and the declaration each was made from.
const writtenBySpec = new WeakMap();
const madeBySpec = new WeakMap();
const declarationBySpec = new WeakMap();

const DECLARED = [
	"name",
	"model",
	"messages",
	"notifies",
	"queries",
	"implements",
	"provides",
	"uses",
	"loops",
	"locals",
	"meta",
	"annotations",
];
const WRITTEN = [
	"init",
	"methods",
	"queries",
	"invariants",
	"on",
	"answers",
	"loops",
	"locals",
	"view",
	"views",
	"renders",
];
const refuseUnknown = (name, what, said, known) => {
	const unknown = Object.keys(said).filter((key) => !known.includes(key));
	if (unknown.length > 0)
		throw new TypeError(
			`${name}: ${what} takes no ${unknown.join(", ")} (it takes ${known.join(", ")})`,
		);
};

// What a component is, said apart from how it does it: its name, what it holds (`model`, a
// struct), the messages it takes and those it notifies its ancestors with, each with the shape
// of its args (as `messages` takes them), the types of its queries, what it implements, what
// it provides, and what it says about itself (`meta`, `annotations`).
//
// It is an `Interface`: what it says of messages, queries and notifications is what another
// component may say it implements (`implements: [Jar]`), and is checked the same way.
//
// - `messages` and `queries`, when given, are exactly what `make` is given handlers and
//   functions for. Left out, nothing is said of them.
// - A query's type is the type of what it gives, or `{ args, returns }`.
// - `loops` says what each loop goes over: the name of an array or a record of the model, or
//   `{ of, locals }` with the types of what its `enrich` gives a body besides. `make` is then
//   given only its hooks. `locals` says the types of the locals it has under each name. Given,
//   each is exactly what is written; left out, nothing is said.
// - `uses` is what it needs from others, by a key: a use (`porcelain/uses`), an `Ask`, or a
//   message `messages` gave. A handler reads each as `context.uses.<key>`, and `make`'s
//   `answers` may name an ask by its key.
export class Declaration extends Interface {
	constructor(said) {
		const { name, model = new StructType({}), messages = null, notifies = null } = said;
		const { queries = null, implements: implemented = [], provides = {} } = said;
		const { meta = {}, annotations = {}, uses = {}, loops = null, locals = null } = said;
		if (typeof name !== "string") throw new TypeError("A component has a name");
		refuseUnknown(name, "a declaration", said, DECLARED);
		if (model?.kind !== "Struct")
			throw new TypeError(`${name}: its model is a struct, with a field for each thing it holds`);
		// What it says of each, as a spec takes it: null for what it doesn't say.
		const says = {
			messages: messages === null ? null : shapesOf(messages),
			notifies: notifies === null ? null : shapesOf(notifies),
		};
		const queryTypes = queries === null ? null : mapValues(queries, toQueryTypes);
		super(name, {
			messages: says.messages ?? {},
			notifies: says.notifies ?? {},
			queries: queryTypes ?? {},
		});
		this.model = model;
		this.says = says;
		this.queryTypes = queryTypes;
		this.implements = implemented;
		this.provides = provides;
		this.meta = meta;
		this.annotations = annotations;
		this.uses = mapValues(uses, toUse);
		// The loops it has, each `{ of, locals }`, and the types of the locals it has under each
		// name: null for what it doesn't say.
		this.loops = loops === null ? null : mapValues(loops, toLoopSaid(name, model));
		this.locals = locals;
	}
	// The component: `extra/component`'s complete `ComponentSpec`, of what this says and of how
	// it is written. `on` and `answers` are as `toHandler` and `toAnswers` take them, `loops` are
	// `Loop`s or what one is made from, and its views are beside it: `view` (the main one) and
	// `views` (by name) are for a target named "dom", and `renders` holds those for other
	// targets, by the target's name. `defineViews` gives them to a target. A view may be a
	// function of `h` and `m` (`porcelain/view`), called now: what it gives is the view.
	make(written = {}) {
		refuseUnknown(this.name, "make", written, WRITTEN);
		const { on = {}, answers = [], loops = {}, queries = {}, ...rest } = written;
		const { view, views = {}, renders = {}, ...sections } = rest;
		const made = toLoops(this.name, this.loops, loops);
		checkLocals(this.name, this.locals, sections.locals ?? {});
		// What a view knows of each loop: what it is of, and the types of what it gives besides.
		const known = mapValues(made, (loop, loopName) => ({
			of: typeof loop.of === "string" ? loop.of : null,
			locals: this.loops?.[loopName]?.locals ?? null,
		}));
		const spec = new ComponentSpec(this.name, {
			...sections,
			fields: this.model.fields,
			meta: this.meta,
			annotations: this.annotations,
			implements: this.implements,
			messages: this.says.messages,
			notifies: this.says.notifies,
			queries: toQueries(this.name, this.queryTypes, queries),
			on: mapValues(on, toHandler),
			answers: toAnswers(answers, this.uses),
			uses: this.uses,
			loops: made,
			provides: mapValues(this.provides, toAbstractPath),
		});
		const forDom = view === undefined ? views : { ...views, main: view };
		writtenBySpec.set(spec, { renders, forDom, known });
		declarationBySpec.set(spec, this);
		// Made now, in HTML's tags, so that what is wrong in a view is said as it is made. A
		// target whose views are in another dialect has them made again, in it.
		for (const targetName of new Set(["dom", ...Object.keys(renders)])) viewsOf(spec, targetName);
		return spec;
	}
}

// A component, written short, in two steps: what it is, then how it does it.
// `component({ name, model, messages, ... }).make({ on, view, ... })`.
export const component = (said) => new Declaration(said);

// The declaration a spec was made from; null for one that wasn't made from one.
export const declarationOf = (spec) => declarationBySpec.get(spec) ?? null;

// The views a spec was written with for targets of a name, made in a dialect (HTML's when it
// says none); null when it has none.
export const viewsOf = (spec, targetName, dialect = html) => {
	const written = writtenBySpec.get(spec);
	if (written === undefined) return null;
	const { renders, forDom, known } = written;
	const hasOwn = Object.hasOwn(renders, targetName);
	const hasDom = targetName === "dom" && Object.keys(forDom).length > 0;
	if (!hasOwn && !hasDom) return null;
	if (!madeBySpec.has(spec)) madeBySpec.set(spec, new Map());
	const byName = madeBySpec.get(spec);
	if (!byName.has(targetName)) byName.set(targetName, new Map());
	const byDialect = byName.get(targetName);
	if (!byDialect.has(dialect)) {
		const declaration = declarationBySpec.get(spec);
		const own = hasOwn ? toViews(renders[targetName], declaration, dialect, known) : {};
		byDialect.set(
			dialect,
			hasDom ? { ...own, ...toViews(forDom, declaration, dialect, known) } : own,
		);
	}
	return byDialect.get(dialect);
};

// Gives a target the views each spec was written with for targets of its name. A spec with
// none for it is left out: the target says so if it is asked to show one.
export const defineViews = (target, ...specs) => {
	for (const spec of specs.flat()) {
		const views = viewsOf(spec, target.name, dialectOf(target.ns ?? null));
		if (views !== null) target.define(spec, views);
	}
	return target;
};
