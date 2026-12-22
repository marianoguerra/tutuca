import { current, isDraft } from "../../deps/immer.js";
import {
	ComponentSpec as CoreComponentSpec,
	query as coreQuery,
	isComponent,
} from "../component.js";
import { MessageHandler } from "../handler.js";
import { infoOf, isRecord, update } from "../record.js";
import {
	AskTask,
	HostNotifyTask,
	HostReplyTask,
	NotifyTask,
	ReplyTask,
	SendAtTask,
} from "../tasks.js";
import { NoDefaultError, signatureOf, Type } from "./schema.js";
import { AskUse, Use } from "./uses.js";

// Who watches a host, by host: whoever checks it (`extra/checks`). A watcher is told what it
// has a function for:
// - `handled(path, before, after, applied)`: what a handler did, by where the component was,
//   the root before and after, and the ids of the components a pure message was applied to
//   (`apply`) while it ran. It is how it is known whose change a change was.
// - `applied(specName, messageName)`: a pure message a handler applied to a component of
//   that spec while it ran, whether or not it changed anything.
// - `broken(error, path)`: a delivered message that broke its contract. With no one to tell,
//   it is thrown.
// - `mismatch(path, messageName, expected, taken)`: a delivered message that was made
//   expecting another shape than the one its receiver says it takes; the args were valid for
//   both, and the two sides don't agree.
// It gives back what stops the watching.
const watchers = new WeakMap();
export const watch = (host, watcher) => {
	watchers.set(host, [...(watchers.get(host) ?? []), watcher]);
	return () => {
		watchers.set(
			host,
			(watchers.get(host) ?? []).filter((other) => other !== watcher),
		);
	};
};
// What the watchers of a host have for something they may be told of.
const toldOf = (host, what) =>
	(watchers.get(host ?? null) ?? []).flatMap((watcher) =>
		typeof watcher[what] === "function" ? [watcher[what]] : [],
	);

// The ids of the components an `apply` was applied to while the handler running now ran:
// none outside a handler. Each handler has its own, said with what it did, so what one that
// changed nothing applied is never taken for another's.
let appliedNow = null;
// Which message each of them was, by the list of ids it is told with: `[specName, messageName]`.
const messagesApplied = new WeakMap();
// What `run` gives, and the ids of the components it applied a pure message to.
const handling = (run) => {
	const outer = appliedNow;
	const applied = [];
	messagesApplied.set(applied, []);
	appliedNow = applied;
	try {
		return [run(), applied];
	} finally {
		appliedNow = outer;
	}
};

// Says what a handler did: what a kind of handler does once it ran. It gives the root after,
// to return.
export const tellHandled = (host, path, before, after, applied = []) => {
	for (const told of toldOf(host, "applied"))
		for (const [specName, messageName] of messagesApplied.get(applied) ?? [])
			told(specName, messageName);
	if (after !== before)
		for (const told of toldOf(host, "handled")) told(path, before, after, applied);
	return after;
};

// A component put where a path leads, in a root: the root after, said as `tellHandled` says
// it. At the root it is the component itself.
const putAt = (host, root, path, component, applied) => {
	if (path.isRoot) return tellHandled(host, path, root, component, applied);
	const next = update(root, (draftRoot) => {
		path.setIn(draftRoot, component);
	});
	return tellHandled(host, path, root, next, applied);
};

// The kinds of handler: each is `component`'s `MessageHandler` with what it may do said. A function
// that keeps to a kind's rule does the same under it as under a `MessageHandler`.

// It changes a draft of the component: what its function returns is nothing to it.
export class Change extends MessageHandler {
	handle(root, path, args, context) {
		const [next, applied] = handling(() =>
			update(root, (draftRoot) => {
				this.run(path.getIn(draftRoot), args, context);
			}),
		);
		return tellHandled(context?.host, path, root, next, applied);
	}
}

// It returns the component that takes this one's place, or nothing: it gets the instance, to
// read, not a draft to change.
export class Replace extends MessageHandler {
	get isReplace() {
		return true;
	}
	handle(root, path, args, context) {
		const instance = path.getIn(root);
		const [replacement, applied] = handling(() => this.run(instance, args, context));
		if (replacement === undefined || replacement === instance) return root;
		if (!isRecord(replacement))
			throw new TypeError(
				"A Replace returns the component that takes this one's place, or nothing",
			);
		return putAt(context?.host, root, path, replacement, applied);
	}
}

// What a pure handler gets where another gets its context: all it can do is make components,
// in the scope its own was made in.
export class MakeContext {
	constructor(scope) {
		this.scope = scope;
	}
	make(name, values = {}) {
		if (this.scope === null)
			throw new Error(`make(${name?.name ?? name}): the component was made in no scope`);
		return this.scope.make(name, values);
	}
}

// A change that needs nothing but the component and the args: it can be applied with no host.
export class PureChange extends MessageHandler {
	applyTo(component, args) {
		return update(component, (draft) => {
			this.run(draft, args, new MakeContext(infoOf(draft)?.scope ?? null));
		});
	}
	handle(root, path, args, context) {
		const [next, applied] = handling(() =>
			update(root, (draftRoot) => {
				this.applyTo(path.getIn(draftRoot), args);
			}),
		);
		return tellHandled(context?.host, path, root, next, applied);
	}
}

// The type of a field holding a component of a spec: the core's, with checks and annotations.
export class ComponentType extends Type {
	constructor(spec, options = {}) {
		super(options);
		this.spec = spec;
	}
	get kind() {
		return "Component";
	}
	kindSaid() {
		return `Component(${this.spec.name})`;
	}
	accepts(value) {
		return isRecord(value) && infoOf(value).isOf(this.spec);
	}
	ownDefault(scope = null) {
		return this.spec.make({}, scope);
	}
}

// The type of a field holding any component: the core's, with checks and annotations. It
// has no default of its own.
export class AnyComponentType extends Type {
	get kind() {
		return "AnyComponent";
	}
	accepts(value) {
		return isComponent(value);
	}
	ownDefault() {
		throw new NoDefaultError("A field that holds any component has no default: give it one");
	}
}

// The type of a field holding a component of whatever spec its scope has under a name: a
// scope further in may have another under it. Made in no scope, a component is of the name
// its spec has.
export class NamedComponentType extends Type {
	constructor(name, options = {}) {
		super(options);
		this.name = name;
	}
	get kind() {
		return "NamedComponent";
	}
	kindSaid() {
		return `NamedComponent(${this.name})`;
	}
	accepts(value) {
		if (!isComponent(value)) return false;
		const info = infoOf(value);
		const named = info.lookup("components", this.name);
		return named === null ? info.specName === this.name : named === info.spec;
	}
	ownDefault(scope = null) {
		if (scope === null)
			throw new NoDefaultError(`No scope to make a ${this.name} in: give the field its component`);
		return scope.make(this.name);
	}
}

// An operation a component doesn't offer, or one whose contract was broken. `code` is the
// first of `issues`: "not-component", "unknown", "not-pure", "args", "arg:<i>", "pre", "post",
// "returns", "invariant:<name>", or what it sent that it may not: "emits:<way>:<name>", and
// "emits:notify:<name>:args" and "emits:ask:<name>:args" for one sent with other args.
export class ContractError extends Error {
	constructor(component, operation, issues, detail = "") {
		const said = detail === "" ? "" : ` (${detail})`;
		super(`${component ?? "not a component"}.${operation ?? "?"}: ${issues.join(", ")}${said}`);
		this.name = "ContractError";
		this.component = component;
		this.operation = operation;
		this.issues = issues;
		this.code = issues[0];
		this.detail = detail;
	}
}

// Whether a condition holds: one that throws doesn't.
const holds = (condition) => {
	try {
		return condition() === true;
	} catch {
		return false;
	}
};

// What a component holds now: a draft's own values so far, an instance itself.
const now = (component) => (isDraft(component) ? current(component) : component);

// What a task a handler pushed is to whoever reads its contract: the way it was sent, and the
// name of the message or of the ask. Null for what is no sending (giving an ask up).
const emittedBy = (task) => {
	if (task instanceof AskTask) return ["ask", task.name];
	if (task instanceof NotifyTask || task instanceof HostNotifyTask)
		return ["notify", task.message.name];
	if (task instanceof ReplyTask || task instanceof HostReplyTask)
		return ["reply", task.message.name];
	if (task instanceof SendAtTask) return ["sendAt", task.message.name];
	return null;
};

// The ways a handler sends, as its `emits` names them.
const EMIT_WAYS = ["notify", "ask", "sendAt", "reply"];

// A handler with its contract: what holds of the component and the args before it runs
// (`pre`, and `why` in words when it doesn't) and of the component before and after (`post`),
// and what it may send (`emits`: the names it may `notify`, `ask`, `sendAt` and `reply` with; a
// way left out is one it may not send by). It is what it is around: pure around a `PureChange`.
// The type of the args it takes and of what it may notify with aren't its own to say: the spec
// it is in says them (`messages`, `notifies`), and has a contract of its own that checks them
// (`saidBy`): the one it was given is left as it was, for another spec to be given.
export class Contract {
	constructor(handler, { pre = null, post = null, why = null, emits = null, ...unknown } = {}) {
		if (typeof handler?.handle !== "function")
			throw new TypeError("A Contract is around a handler: a Change, a Replace, a PureChange");
		const names = Object.keys(unknown);
		if (names.length > 0) throw new TypeError(`A Contract takes no ${names.join(", ")}`);
		if (emits !== null) {
			if (typeof handler.applyTo === "function")
				throw new TypeError("A Contract around a pure handler takes no emits: it sends nothing");
			const isShaped =
				typeof emits === "object" &&
				Object.entries(emits).every(
					([way, sent]) => EMIT_WAYS.includes(way) && Array.isArray(sent),
				);
			if (!isShaped)
				throw new TypeError(
					`A Contract's emits says, by ${EMIT_WAYS.join(", ")}, the names it may send`,
				);
		}
		this.handler = handler;
		this.args = null; // Said by the spec it is in, as the three below.
		this.notifies = null;
		this.asks = {}; // The asks its spec knows, by name: what it is asked with is checked.
		this.pre = pre;
		this.post = post;
		this.why = typeof why === "string" ? () => why : why;
		this.emits = emits;
		this.messageName = null; // Said by the spec it is in.
		// Only what is around something that can be applied can be.
		if (typeof this.handler.applyTo === "function")
			this.applyTo = (component, args) => this.applyChecked(component, args);
	}
	get isReplace() {
		return this.handler.isReplace === true;
	}
	// The same contract as a spec has it: under the name it goes by there, and with what the
	// spec says of the args it takes, of what it notifies with and of the asks it knows.
	saidBy({ messageName, args, notifies, asks }) {
		const { pre, post, why, emits } = this;
		const said = new Contract(this.handler, { pre, post, why, emits });
		return Object.assign(said, { messageName, args, notifies, asks });
	}
	// Why a message can't be run, before it is: none when it can.
	brokenBefore(instance, args) {
		if (this.args !== null && !this.args.is(args)) return ["args"];
		if (this.pre !== null && !holds(() => this.pre(instance, args))) return ["pre"];
		return [];
	}
	brokenAfter(before, after, args) {
		return this.post === null || holds(() => this.post(before, after, args)) ? [] : ["post"];
	}
	// The names it may send by a way: an ask is said by itself or by its name.
	mayEmit(way) {
		return (this.emits?.[way] ?? []).map((said) => said?.name ?? said);
	}
	// What it sent that it may not, among the tasks pushed since there were `from`: by a way or
	// with a name its `emits` doesn't say, and a notification its spec doesn't say it notifies
	// with (`emits:notify:<name>`), or says with other args (`emits:notify:<name>:args`).
	brokenEmits(context, from) {
		if (!Array.isArray(context?.tasks)) return [];
		const issues = new Set();
		for (const task of context.tasks.slice(from)) {
			const emitted = emittedBy(task);
			if (emitted === null) continue;
			const [way, name] = emitted;
			if (this.emits !== null && !this.mayEmit(way).includes(name))
				issues.add(`emits:${way}:${name}`);
			// An ask its spec knows says the type of what it is asked with.
			const asked = way === "ask" ? (this.asks[name]?.args ?? null) : null;
			if (asked !== null && !asked.is(task.args)) issues.add(`emits:ask:${name}:args`);
			if (way !== "notify" || this.notifies === null) continue;
			if (!Object.hasOwn(this.notifies, name)) issues.add(`emits:notify:${name}`);
			else if (this.notifies[name] !== null && !this.notifies[name].is(task.message.args))
				issues.add(`emits:notify:${name}:args`);
		}
		return [...issues];
	}
	errorFor(instance, issues, args) {
		// Why `pre` doesn't hold, as it says; and what was thrown, when what came isn't the args
		// it takes because it is an error: an ask that failed with something its `error` isn't.
		const thrown =
			issues[0] === "args" && args instanceof Error ? `${args.name}: ${args.message}` : "";
		const detail = issues[0] === "pre" && this.why !== null ? this.why(instance, args) : thrown;
		return new ContractError(infoOf(instance)?.specName ?? null, this.messageName, issues, detail);
	}
	// Applied, a broken contract is thrown: whoever applied it is there to catch it.
	applyChecked(component, args) {
		const before = now(component);
		const issues = this.brokenBefore(before, args);
		if (issues.length > 0) throw this.errorFor(before, issues, args);
		const after = this.handler.applyTo(component, args);
		const afterIssues = this.brokenAfter(before, now(after), args);
		if (afterIssues.length > 0) throw this.errorFor(before, afterIssues, args);
		return after;
	}
	// A message made expecting a shape other than the one this takes: its args were valid for
	// both, so it runs, and whoever checks the host is told that the two sides don't agree.
	tellMismatch(path, context) {
		const expects = context?.message?.expects ?? null;
		const told = toldOf(context?.host, "mismatch");
		if (expects === null || this.args === null || told.length === 0) return;
		const [expected, taken] = [signatureOf(expects), signatureOf(this.args)];
		if (expected !== taken) for (const tell of told) tell(path, this.messageName, expected, taken);
	}
	// Delivered, a message that can't be run isn't, and one that broke its `post` or sent what
	// it may not changes nothing and sends nothing: whoever watches the host is told (`watch`'s
	// `broken`), and with no one it is thrown.
	handle(root, path, args, context) {
		const before = path.getIn(root);
		const refuse = (issues) => {
			const error = this.errorFor(before, issues, args);
			const told = toldOf(context?.host, "broken");
			if (told.length === 0) throw error;
			for (const tell of told) tell(error, path);
			return root;
		};
		const issues = this.brokenBefore(before, args);
		if (issues.length > 0) return refuse(issues);
		this.tellMismatch(path, context);
		const pushed = context?.tasks?.length ?? 0;
		const cancelled = context?.cancels?.length ?? 0;
		const next = this.handler.handle(root, path, args, context);
		const afterIssues = [
			...this.brokenAfter(before, path.getIn(next), args),
			...this.brokenEmits(context, pushed),
		];
		if (afterIssues.length === 0) return next;
		if (Array.isArray(context?.tasks)) context.tasks.length = pushed;
		if (Array.isArray(context?.cancels)) context.cancels.length = cancelled;
		return refuse(afterIssues);
	}
}

// A query with its types: those of its args, in order, and of what it gives.
export class Query {
	constructor(read, { args = [], returns = null } = {}) {
		if (typeof read !== "function") throw new TypeError("A Query is a function with its types");
		this.read = read;
		this.args = args;
		this.returns = returns;
	}
}

// A record of names to types, where a type left null isn't said: what `messages` and
// `notifies` are.
const typesByName = (specName, section, said) => {
	for (const [messageName, type] of Object.entries(said))
		if (type !== null && typeof type?.is !== "function")
			throw new TypeError(`${specName}: ${section}.${messageName} is a type, or null`);
	return Object.freeze({ ...said });
};

// The complete component: `component`'s, which also says what always holds of it
// (`invariants`), what it implements, the types of its queries, and the messages it takes and
// those it notifies with, each with the type of its args.
// - `messages` maps a message's name to the type of its args (null: not said). When it is
//   given, it is exactly what `on` handles: a message said and not handled, or handled and not
//   said, is refused. Left out, every handled message is one whose args aren't said.
// - `notifies` maps the name of a message it may notify its ancestors with to the type of its
//   args. Left out, nothing is said and nothing checked; given, a handler that notifies with
//   another name, or with other args, broke its contract.
// - `annotations` is what is said about it for whoever shows it: `title`, `description`,
//   `examples`, as a type's.
// - `uses` maps a key to what it needs from others (`extra/uses`): a handler reads each as
//   `context.uses.<key>`. An ask it uses, or says what to do with the answers of, is one it
//   knows (`asks`): what it is asked with, and what comes of it, is checked against its types.
export class ComponentSpec extends CoreComponentSpec {
	constructor(name, sections = {}) {
		const { queries = {}, invariants = {}, implements: implemented = [] } = sections;
		const { messages = null, notifies = null, annotations = {}, uses = {} } = sections;
		const { answers = [] } = sections;
		const reads = {};
		const queryTypes = {};
		for (const [queryName, property] of Object.entries(Object.getOwnPropertyDescriptors(queries))) {
			const isTyped = property.value instanceof Query;
			if (isTyped) queryTypes[queryName] = property.value;
			Object.defineProperty(
				reads,
				queryName,
				isTyped ? { value: property.value.read, enumerable: true } : property,
			);
		}
		super(name, { ...sections, queries: reads });
		this.queryTypes = queryTypes;
		this.invariants = invariants;
		this.annotations = Object.freeze({ ...annotations });
		const handled = Object.keys(this.on);
		if (messages !== null) {
			const said = Object.keys(messages);
			const unhandled = said.filter((messageName) => !handled.includes(messageName));
			if (unhandled.length > 0)
				throw new Error(`${name}: it says it takes ${unhandled.join(", ")} and doesn't handle it`);
			const unsaid = handled.filter((messageName) => !said.includes(messageName));
			if (unsaid.length > 0)
				throw new Error(
					`${name}: it handles ${unsaid.join(", ")}, which isn't among the messages it says it takes`,
				);
		}
		this.messages = typesByName(
			name,
			"messages",
			Object.fromEntries(
				handled.map((messageName) => [messageName, messages?.[messageName] ?? null]),
			),
		);
		this.notifies = notifies === null ? null : typesByName(name, "notifies", notifies);
		for (const [key, use] of Object.entries(uses))
			if (!(use instanceof Use)) throw new TypeError(`${name}: uses.${key} is a Use`);
		this.uses = Object.freeze({ ...uses });
		// The asks it knows, by name: those it uses, and those it says what to do with the answers of.
		this.asks = {};
		for (const { ask } of answers) this.asks[ask.name] = ask;
		for (const use of Object.values(uses))
			if (use instanceof AskUse) this.asks[use.ask.name] = use.ask;
		const asksSayArgs = Object.values(this.asks).some((ask) => ask.args !== null);
		// A handler the spec says something checkable of is in a `Contract`, which checks it: the
		// args it takes, what it notifies with, what it asks with.
		const checked = (handler, said, args) => {
			const isSaid = args !== null || this.notifies !== null || asksSayArgs;
			if (!(handler instanceof Contract) && !isSaid) return handler;
			const contract = handler instanceof Contract ? handler : new Contract(handler);
			return contract.saidBy({
				messageName: said,
				args,
				notifies: this.notifies,
				asks: this.asks,
			});
		};
		for (const [messageName, handler] of Object.entries(this.on))
			this.on[messageName] = checked(handler, messageName, this.messages[messageName]);
		// What an answer gives is checked against what its ask says of that outcome.
		const answered = { ok: "success", error: "error" };
		for (const [askName, byOutcome] of Object.entries(this.answers))
			for (const [outcome, handler] of Object.entries(byOutcome)) {
				const gives = this.asks[askName]?.[answered[outcome]] ?? null;
				byOutcome[outcome] = checked(handler, `${askName}.${outcome}`, gives);
			}
		this.implements = implemented;
		const problems = implemented.flatMap((face) => face.problems(this));
		if (problems.length > 0) throw new Error(`${name}: ${problems.join("; ")}`);
	}
	// What a handler gets as `context.uses`: each use by its key, bound as it is read.
	usesIn(context) {
		const bound = {};
		for (const [key, use] of Object.entries(this.uses))
			Object.defineProperty(bound, key, { enumerable: true, get: () => use.bind(context) });
		return bound;
	}
	// A new instance holds what always holds of it: a value its type refused took the default,
	// and the defaults together, or what `init` left, may be what an invariant refuses. Then
	// nothing is made, and it is said which ones (`invariant:<name>`).
	make(values = {}, scope = null) {
		const instance = super.make(values, scope);
		const broken = brokenInvariants(instance).map((invariantName) => `invariant:${invariantName}`);
		if (broken.length > 0) throw new ContractError(this.name, "make", broken);
		return instance;
	}
}

const specOf = (component, operation) => {
	if (!isComponent(component)) throw new ContractError(null, operation, ["not-component"]);
	return infoOf(component).spec;
};

// The names of the invariants that don't hold of a component: one that throws doesn't.
export const brokenInvariants = (instance) => {
	const invariants = infoOf(instance)?.spec.invariants ?? {};
	return Object.keys(invariants).filter(
		(invariantName) => !holds(() => invariants[invariantName].call(instance, instance)),
	);
};

// Whether a component takes a message: it handles its name, and its args are what it says it
// takes. Asked ahead of sending, by whoever holds the component: sending asks nothing.
export const canSend = (component, message) => {
	if (!isComponent(component)) return false;
	const { spec } = infoOf(component);
	if (spec.handlerFor(message.name) === null) return false;
	const args = spec.messages?.[message.name] ?? null;
	return args === null || args.is(message.args);
};

export const canApply = (component, messageName) =>
	isComponent(component) &&
	typeof infoOf(component).spec.handlerFor(messageName)?.applyTo === "function";

// A pure message, with no host: it gives the component after it. It is checked: a `Contract`'s
// args, `pre` and `post`, and the invariants of the component it gives. On a draft those wait:
// the change it is part of isn't over.
export const apply = (component, messageName, args = {}) => {
	const spec = specOf(component, messageName);
	const handler = spec.handlerFor(messageName);
	if (handler === null) throw new ContractError(spec.name, messageName, ["unknown"]);
	if (typeof handler.applyTo !== "function")
		throw new ContractError(spec.name, messageName, ["not-pure"]);
	const after = handler.applyTo(component, args);
	if (appliedNow !== null) {
		appliedNow.push(infoOf(component).id);
		messagesApplied.get(appliedNow).push([spec.name, messageName]);
	}
	if (isDraft(after) || after === component) return after;
	const broken = brokenInvariants(after).map((invariantName) => `invariant:${invariantName}`);
	if (broken.length > 0) throw new ContractError(spec.name, messageName, broken);
	return after;
};

// `component`'s query, checked against the types a `Query` says.
export const query = (component, queryName, ...args) => {
	const spec = specOf(component, queryName);
	if (spec.queryFor(queryName) === null) throw new ContractError(spec.name, queryName, ["unknown"]);
	const types = spec.queryTypes?.[queryName] ?? null;
	if (types === null) return coreQuery(component, queryName, ...args);
	if (args.length > types.args.length) throw new ContractError(spec.name, queryName, ["args"]);
	const issues = types.args.flatMap((type, i) => (type.is(args[i]) ? [] : [`arg:${i}`]));
	if (issues.length > 0) throw new ContractError(spec.name, queryName, issues);
	const result = coreQuery(component, queryName, ...args);
	if (types.returns !== null && !types.returns.is(result))
		throw new ContractError(spec.name, queryName, ["returns"]);
	return result;
};

// A pure message applied to the component at a path of a host's root, from outside its tasks
// (`extra/host`): the root after, checked as `apply` checks it and said as a handler's is.
export const applyAt = (host, root, path, messageName, args = {}) =>
	putAt(host, root, path, ...handling(() => apply(path.getIn(root), messageName, args)));
