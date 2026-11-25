// The linter: what's wrong in a component's views, handlers, fields and meta, found without
// running it. A Lint is a Walker over a view's nodes that keeps where it is (the loop, the
// event, the binds in reach) and collects issues ({ level, code, message, at }); lint checks
// components, lintScope everything registered in a scope. It never compiles or changes them.
import { classValueUsesOf } from "../css/classes.js";
import { agentProblems, classesProblems, dataProblems, hasClassesMeta } from "../meta/index.js";
import {
	ANSWER_OUTCOMES,
	AnyType,
	ArrayType,
	ComponentType,
	DRAG_EVENTS,
	HandlerSpec,
	handlerSourcesEnabled,
	IndexType,
	isRecord,
	MapType,
	NumberType,
	OneOfType,
	pathProblems,
	pathSteps,
	QuerySpec,
	RecordType,
	StringType,
	unwrapOption,
	ViewNode,
	Walker,
} from "../tutuca.js";

// The kind of a node: the name of the Walker callback it dispatches to.
const nodeKindOf = (node) => (node instanceof ViewNode ? node.constructor.kind : null);
const SOURCE_KINDS = new Set(["field", "seqItem", "provided"]);
// Nodes that read the component state or render, so they need a RenderContext.
const RENDER_KINDS = new Set([
	...SOURCE_KINDS,
	"render",
	"renderIt",
	"each",
	"renderEach",
	"withBinds",
	"element",
	"query",
]);
const LOOP_HOOKS = ["prepare", "filter", "iter", "key", "enrich"];
const EMIT_KINDS = new Set(["notify", "ask", "sendAt"]);
const KEY_EVENTS = new Set(["keydown", "keyup", "keypress"]);
// The events that say where the pointer is (clientX, clientY).
const POSITION_EVENT = /^(click|dblclick|auxclick|contextmenu|mouse|pointer|drag|drop|wheel)/;
const positionless = (lint, name) =>
	!POSITION_EVENT.test(lint.eventType ?? "") && [
		"position-outside-pointer-event",
		`${name} reads where the pointer is: only mouse, pointer and drag events say, not on:${lint.eventType}`,
	];
const FILE_INPUT_EVENTS = new Set(["change", "input"]);
const FILE_DROP_EVENTS = new Set(["drop", "paste"]);
// Per event arg: the prefix of its lint codes and where it can be used beyond send args.
const EVENT_ARG_RULES = {
	targetValue: { code: "target" },
	// Only key events have a key.
	eventKey: {
		code: "event-key",
		check: (lint) =>
			!KEY_EVENTS.has(lint.eventType) && [
				"event-key-outside-key-event",
				`eventKey is only set in key events (keydown, keyup), not in on:${lint.eventType}`,
			],
	},
	// Events from outside any each body, in this view, always have a null source key.
	sourceKey: {
		code: "source-key",
		check: (lint) =>
			!lint.env.loop && ["source-key-outside-loop", "sourceKey is only set inside an each body"],
	},
	// The pointer's position: mouse, pointer and drag events have one.
	dropHalf: { code: "drop-half", check: (lint) => positionless(lint, "dropHalf") },
	dropIndex: {
		code: "drop-index",
		check: (lint, node) =>
			positionless(lint, "dropIndex") ||
			(typeof node.arg !== "string" && [
				"drop-index-selector",
				"dropIndex takes the selector of the elements it counts, a string",
			]),
	},
	svgPoint: { code: "svg-point", check: (lint) => positionless(lint, "svgPoint") },
	// Files: an <input type="file">'s change (or input) says them, a drop or a paste its own.
	targetFiles: {
		code: "target-files",
		check: (lint) =>
			!FILE_INPUT_EVENTS.has(lint.eventType) && [
				"target-files-outside-change-event",
				`targetFiles is only set in an input's change and input events, not in on:${lint.eventType}`,
			],
	},
	droppedFiles: {
		code: "dropped-files",
		check: (lint) =>
			!FILE_DROP_EVENTS.has(lint.eventType) && [
				"dropped-files-outside-drop-event",
				`droppedFiles is only set in drop and paste events, not in on:${lint.eventType}`,
			],
	},
	// Only drag events happen with something dragged.
	dragKey: {
		code: "drag-key",
		check: (lint) =>
			!DRAG_EVENTS.includes(lint.eventType) && [
				"drag-key-outside-drag-event",
				`dragKey is only set in drag events, not in on:${lint.eventType}`,
			],
	},
};
const labelOf = (node, kind) => {
	switch (kind) {
		case "element":
			return node.tagName;
		case "field":
		case "provided":
		case "send":
		case "query":
			return `${kind}(${node.name})`;
		case "seqItem":
			return `seqItem(${node.seqName}, ${node.keyName})`;
		case "each":
		case "renderEach":
			return `${kind}(${node.loopName ?? ""})`;
		case "withBinds":
			return `withBinds(${node.bindsName})`;
		case "eventArg":
			return node.name;
		default:
			return kind;
	}
};
// What each meta convention says a spec declares that it can't do, by the code lint reports it
// with: tools naming no message or query, a load that isn't a pure one-arg message, classes
// that aren't a string of class names.
const META_PROBLEMS = [
	["agent-meta", agentProblems],
	["data-meta", dataProblems],
	["classes-meta", classesProblems],
];
// What a node a class attribute computes its class from reads, as a view writes it: a path
// labels a bind lookup by its kind alone.
const sourceText = (node) => {
	const kind = nodeKindOf(node);
	return kind === "lookupBind" ? `lookupBind(${node.name})` : labelOf(node, kind);
};
// Bindings visible where an expression evaluates: inside a loop body (value and
// key), and whether a withBinds or an enriching loop adds names only known at runtime.
const viewEnv = Object.freeze({ loop: false, open: false });
// Calls whose results differ between runs, and the ctx method to use instead.
const WORLD_READS = [
	[/\bDate\.now\s*\(/, "Date.now()", "ctx.now()"],
	[/\bnew Date\s*\(\s*\)/, "new Date()", "new Date(ctx.now())"],
	[/\bperformance\.now\s*\(/, "performance.now()", "ctx.now()"],
	[/\bMath\.random\s*\(/, "Math.random()", "ctx.random()"],
	[/\bcrypto\.randomUUID\s*\(/, "crypto.randomUUID()", "ctx.uuid()"],
];

// Checks statically everything the runtime assumes about registrations and their
// views. The runtime does not repeat these checks: run lint and fix every issue
// before release, since an unlinted app can fail with any error. Errors are what the
// runtime fails on; warnings are what it has a fallback for, or what only the scopes
// at runtime decide (a provider among the ancestors, a name registered in the scope).
export class Lint extends Walker {
	issues = [];
	constructor(registrations, componentNames = null) {
		super();
		this.registrations = [...registrations];
		this.componentNames = componentNames === null ? null : new Set(componentNames);
		this.viewNames = new Set(
			this.registrations.flatMap((spec) => [
				...Object.keys(spec.views),
				...Object.values(spec.renders).flatMap((views) => Object.keys(views)),
			]),
		);
		this.providedNames = new Set(this.registrations.flatMap((spec) => Object.keys(spec.provides)));
		// The interface names registrations say they implement, which fields can hold.
		this.implementedNames = new Set(this.registrations.flatMap((spec) => spec.implements));
		this.spec = null;
		this.viewName = null;
		this.labels = [];
		this.env = viewEnv;
		this.inAction = false;
	}
	run() {
		for (const spec of this.registrations) {
			this.spec = spec;
			this.viewName = null;
			this.labels = [];
			this.lintSpec(spec);
			// A target's views are reported as tui main, js compact, ... next to the page's views.
			const views = [
				...Object.entries(spec.views),
				...Object.entries(spec.renders).flatMap(([target, byName]) =>
					Object.entries(byName).map(([name, view]) => [`${target} ${name}`, view]),
				),
			];
			for (const [viewName, view] of views) {
				this.viewName = viewName;
				this.env = viewEnv;
				this.inAction = false;

				this.visit(view);
			}
		}
		return this.issues;
	}
	report(level, code, node, message) {
		const { name } = this.spec;
		const head = this.viewName === null ? name : `${name}.${this.viewName}`;
		const path = [head, ...this.labels].join(" > ");
		this.issues.push({ level, code, component: name, view: this.viewName, path, message, node });
	}
	// component() already rejects a missing main view and copies each section into an
	// object, so only the entries are left to check.
	lintSpec(spec) {
		for (const [code, problemsOf] of META_PROBLEMS) {
			for (const problem of problemsOf(spec)) this.report("error", code, null, problem);
		}
		for (const [name, path] of Object.entries(spec.provides)) this.lintProvide(name, path);
		for (const [name, message] of Object.entries(spec.on)) {
			this.lintMessage(`on.${name}`, message);
		}
		this.lintAnswers(spec);
		this.lintQueries(spec);
		// A computed property is a query: methods are the component's own helpers.
		for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(spec.methods))) {
			if (d.get === undefined) continue;
			const text = `methods.${name} is a getter: move it to queries, where computed properties go`;
			this.report("warning", "getter-in-methods", null, text);
		}
		this.functionsIn("binds", spec.binds);
		if (spec.init !== undefined && typeof spec.init !== "function") {
			this.report("error", "section-shape", null, "init must be a function: init(next, ctx)");
		}
		for (const [name, loop] of Object.entries(spec.loops)) {
			this.lintLoop(name, loop);
		}
		for (const [name, type] of Object.entries(spec.fields)) {
			this.lintFieldType(name, type, spec.fields);
		}
		if (Object.hasOwn(spec.fields, "$")) {
			const message = "fields.$: $ marks a component in synced state, name the field otherwise";
			this.report("error", "reserved-field", null, message);
		}
	}
	// provides.name is a static path (tree/path.js) into the component's state: each step's
	// fields are fields of the value the step starts from, item and seqItem ones of an array or
	// a map, an item's key the kind of key it has, a seqItem's keyField a field holding a key.
	// Past a value lint can't see the fields of (any, an interface, a choice of components),
	// the rest goes unchecked.
	lintProvide(name, path) {
		const bad = (text) => this.report("error", "bad-provide", null, `provides.${name}: ${text}`);
		const problems = pathProblems(path);
		if (problems.length > 0) return bad(problems.join("; "));
		if (Array.isArray(path) && path.length === 0)
			return bad("an empty path provides the component itself");
		let fields = this.spec.fields;
		let current = null; // The type of the value the step starts from, the component's null.
		let where = "the component";
		for (const step of pathSteps(path)) {
			if (fields === null) return;
			// An integer is an index into the value, which must be an array.
			if (typeof step === "number") {
				if (!(current instanceof ArrayType))
					return bad(`${where} isn't an array to index with ${step}`);
				current = unwrapOption(current.valueType);
				fields = this.fieldsOfType(current);
				where = `an item of ${where}`;
				continue;
			}
			const fieldName = typeof step === "string" ? step : (step.item ?? step.seqItem);
			if (!Object.hasOwn(fields, fieldName)) {
				const known = Object.keys(fields);
				const has = known.length === 0 ? "it has none" : `its fields are ${known.join(", ")}`;
				return bad(`${where} has no field ${fieldName} (${has})`);
			}
			let type = unwrapOption(fields[fieldName]);
			if (typeof step !== "string") {
				const isArray = type instanceof ArrayType;
				if (!isArray && !(type instanceof MapType)) {
					return bad(`${fieldName} has no items: an item step needs an array or a map field`);
				}
				if (step.item !== undefined && isArray !== Number.isInteger(step.key)) {
					const kind = isArray ? "an array, its keys are integers" : "a map, its keys are strings";
					return bad(`${fieldName} is ${kind}, not ${JSON.stringify(step.key)}`);
				}
				if (step.seqItem !== undefined) {
					const keyType = fields[step.keyField];
					if (keyType === undefined)
						return bad(`${where} has no field ${step.keyField} to hold the key`);
					const key = unwrapOption(keyType);
					const holdsKey =
						key instanceof IndexType ||
						(isArray ? key instanceof NumberType : key instanceof StringType);
					if (!holdsKey) {
						const kind = isArray ? "a number" : "a string";
						return bad(
							`keyField ${step.keyField} holds a key of ${fieldName}, so it is t.index("${fieldName}") or ${kind}`,
						);
					}
				}
				type = unwrapOption(type.valueType);
			}
			current = type;
			fields = this.fieldsOfType(type);
			where = typeof step === "string" ? fieldName : `an item of ${fieldName}`;
		}
	}
	// The fields a value of type has, as a path's next step reads them: a record's keys, a
	// registered component's fields; null when lint can't know them.
	fieldsOfType(type) {
		if (type instanceof RecordType) return type.shape;
		if (type instanceof ComponentType && type.names.length === 1) {
			const spec = this.registrations.find((s) => s.name === type.name);
			return spec === undefined ? null : spec.fields;
		}
		if (type instanceof ComponentType || type instanceof AnyType || type instanceof OneOfType)
			return null;
		return {};
	}
	// A named t.component() makes and checks its value through the scope.
	lintFieldType(name, type, fields) {
		if (type instanceof ComponentType) {
			for (const componentName of type.names) {
				if (this.componentNames === null || this.componentNames.has(componentName)) continue;
				if (this.implementedNames.has(componentName)) continue; // an interface's name
				this.report(
					"warning",
					"unknown-component",
					null,
					`fields.${name}: no component is registered as "${componentName}"`,
				);
			}
		} else if (type instanceof IndexType) {
			const target = fields[type.fieldName];
			const unwrapped = unwrapOption(target);
			if (!(unwrapped instanceof ArrayType || unwrapped instanceof MapType)) {
				this.report(
					"error",
					"bad-index",
					null,
					`fields.${name}: t.index("${type.fieldName}") needs an array or map field`,
				);
			}
		}
		// Defaults only need the right kind: one that breaks the constraints makes the field required.
		const { defaultValue } = type;
		const hasStaticDefault = defaultValue !== undefined && typeof defaultValue !== "function";
		if (hasStaticDefault && !type.isValidValue(defaultValue, null)) {
			this.report("error", "bad-default", null, `fields.${name}: default doesn't match its type`);
		}
		for (const child of type.children()) this.lintFieldType(name, child, fields);
	}
	// answers: ask name -> { ok, error, unhandled }, each like an on entry. An ask a message
	// says it emits with no answers here can't be answered.
	lintAnswers(spec) {
		for (const [ask, outcomes] of Object.entries(spec.answers)) {
			if (!isRecord(outcomes)) {
				const message = `answers.${ask} must map ok, error or unhandled to handlers`;
				this.report("error", "section-shape", null, message);
				continue;
			}
			for (const [outcome, message] of Object.entries(outcomes)) {
				if (!ANSWER_OUTCOMES.includes(outcome)) {
					const text = `answers.${ask}.${outcome}: an answer is ok, error or unhandled`;
					this.report("error", "section-shape", null, text);
				} else this.lintMessage(`answers.${ask}.${outcome}`, message);
			}
		}
		for (const [name, message] of Object.entries(spec.on)) {
			const asks = message instanceof HandlerSpec ? message.emits?.ask : undefined;
			for (const ask of Array.isArray(asks) ? asks : []) {
				if (spec.answers[ask] !== undefined) continue;
				const text = `on.${name} asks ${ask}, but answers has no ${ask}: its answer goes unhandled`;
				this.report("warning", "unanswered-ask", null, text);
			}
		}
	}
	// Reports the entries of record that aren't functions: every one, or those of names that
	// are there.
	functionsIn(label, record, names = null) {
		for (const name of names ?? Object.keys(record)) {
			if (typeof record[name] === "function") continue;
			if (names !== null && record[name] === undefined) continue;
			this.report("error", "section-shape", null, `${label}.${name} must be a function`);
		}
	}
	lintMessage(label, message) {
		const bad = (what) => this.report("error", "section-shape", null, `${label}${what}`);
		if (!(message instanceof HandlerSpec)) return bad(" must be a function or a handler spec");
		// Its args and sourceKey are compiled types: component() rejects what isn't one.
		const { run, emits } = message;
		if (typeof run !== "function") bad(".run must be a function");
		this.functionsIn(label, message, ["pre", "why", "post"]);
		if (emits !== undefined) {
			const kinds = Object.entries(isRecord(emits) ? emits : { "": null });
			if (kinds.some(([kind, names]) => !EMIT_KINDS.has(kind) || !Array.isArray(names))) {
				bad(".emits must map notify, ask or sendAt to name arrays");
			}
		}
		// A handler given as source is checked by what compiles it (tutuca/pure): its names,
		// types, what it changes and whether a pure one uses ctx.
		if (message.source !== null) {
			this.lintSource(label, message);
			if (message.pure && emits !== undefined) {
				this.report("error", "pure-emits", null, `${label} is pure: it can't emit`);
			}
			return;
		}
		if (typeof run === "function") this.lintWorldReads(label, run);
		if (message.pure) {
			// Its ctx only makes components (MakeContext): anything else it needs comes as args.
			const other = /\bctx\b(?!\s*\.\s*make\s*\()/;
			if (
				typeof run === "function" &&
				(run.length > 3 || other.test(String(run).replace(/^[^)]*\)/, "")))
			) {
				const text = `${label} is pure: its ctx only makes components, pass what else it needs as args`;
				this.report("error", "pure-uses-ctx", null, text);
			}
			if (emits !== undefined) {
				this.report("error", "pure-emits", null, `${label} is pure: it can't emit`);
			}
		}
	}
	lintSource(label, message) {
		const sources = handlerSourcesEnabled();
		if (sources === null) {
			this.report(
				"error",
				"handler-source",
				null,
				`${label} is source text, and nothing compiles it: enableHandlerSources(pureHandlers()) from tutuca/pure`,
			);
			return;
		}
		for (const d of sources.check(message, { spec: this.spec, specs: this.registrations })) {
			this.report(
				"error",
				"handler-source",
				null,
				`${label}, ${d.where}: ${d.message} (purejs::${d.code})`,
			);
		}
	}
	// queries: getters, functions, { get, returns } or { run, args, returns }. They read: one
	// that assigns to this changes what it was asked about.
	lintQueries(spec) {
		for (const [name, q] of Object.entries(spec.queries)) {
			const bad = (what) => this.report("error", "section-shape", null, `queries.${name}${what}`);
			if (!(q instanceof QuerySpec)) {
				bad(" must be a getter, a function, { get, returns } or { run, args, returns }");
				continue;
			}
			if (q.fn === null) continue;
			this.lintWorldReads(`queries.${name}`, q.fn);
			if (/\bthis\.[\w$]+(\[[^\]]*\])*\s*([-+*/%]|\?\?|\|\||&&)?=(?!=)/.test(String(q.fn))) {
				const text = `queries.${name} assigns to this: a query reads, a pure message changes`;
				this.report("error", "query-mutates-this", null, text);
			}
		}
	}
	// A handler that reads the clock or randomness itself gives a Driver different runs.
	lintWorldReads(label, run) {
		const source = String(run);
		for (const [pattern, call, instead] of WORLD_READS) {
			if (!pattern.test(source)) continue;
			const message = `${label}: ${call} changes between runs, use ${instead} so they repeat`;
			this.report("warning", "nondeterministic-call", null, message);
		}
	}
	lintLoop(name, loop) {
		if (!isRecord(loop)) {
			this.report("error", "section-shape", null, `loops.${name} must be an object`);
			return;
		}
		this.functionsIn(`loops.${name}`, loop, LOOP_HOOKS);
		if (loop.view !== undefined) {
			if (typeof loop.view !== "string") {
				this.report("error", "loop-view-type", null, `loops.${name}.view must be a string`);
			} else this.checkViewName(null, loop.view);
		}
		if (loop.iter !== undefined && loop.filter !== undefined) {
			this.report("warning", "filter-ignored", null, `loops.${name}.iter replaces its filter`);
		}
	}
	// The own loop or binds the view names; inherited names like "toString" are not.
	lookupSection(section, name) {
		const record = this.spec[section];
		return Object.hasOwn(record, name) ? record[name] : undefined;
	}
	checkViewName(node, viewName) {
		if (viewName !== undefined && !this.viewNames.has(viewName)) {
			this.report(
				"warning",
				"unknown-view",
				node,
				`no registered component declares view "${viewName}"`,
			);
		}
	}
	checkSource(node) {
		if (!SOURCE_KINDS.has(nodeKindOf(node.source))) {
			this.report("error", "not-a-source", node, "the source must be field, seqItem or provided");
		}
	}
	// The component state is ctx.it only outside loop bodies; items have unknown shapes.
	// A name that's a function on the prototype (a query that takes args, a method) reads as the
	// function itself, which renders as its source.
	checkField(node, name) {
		const { fields, proto, queries } = this.spec;
		if (this.env.loop || Object.hasOwn(fields, name)) return;
		const q = queries[name];
		if (q instanceof QuerySpec && q.kind === "call") {
			const text = `field("${name}") reads the query ${name} itself, not its result: it takes args, call it with $query("${name}", ...)`;
			this.report("error", "field-reads-function", node, text);
			return;
		}
		if (typeof Object.getOwnPropertyDescriptor(proto, name)?.value === "function") {
			const text = `field("${name}") reads the method ${name} itself, not its result: make it a query, get ${name}() { ... }`;
			this.report("error", "field-reads-function", node, text);
			return;
		}
		if (name in proto) return;
		this.report("warning", "unknown-field", node, `${this.spec.name} has no field "${name}"`);
	}
	withEnv(env, fn) {
		const outer = this.env;
		this.env = env;
		fn();
		this.env = outer;
	}
	visit(node) {
		const kind = nodeKindOf(node);
		this.labels.push(labelOf(node, kind));
		if (this.inAction && RENDER_KINDS.has(kind)) {
			this.report("error", "state-in-action", node, `${kind} cannot be a send argument`);
		} else super.visit(node);
		this.labels.pop();
	}
	element(node) {
		for (const { type } of node.bindings) {
			// Custom elements' events are often kebab-case, like emoji-click.
			if (!/^[a-z]+(-[a-z0-9]+)*$/.test(type)) {
				this.report("warning", "unknown-event", node, `"${type}" is not a lower-case event type`);
			}
		}
		super.element(node);
	}
	attr(node, name, value) {
		this.labels.push(`[${name}]`);
		if (name === "class") this.checkClass(value);
		super.attr(node, name, value);
		this.labels.pop();
	}
	// A class computed from a field, a query or a bind is only known as it renders: unless the
	// component lists the classes it can be, a CSS compiler that needs them listed misses them.
	checkClass(value) {
		if (hasClassesMeta(this.spec)) return;
		for (const node of classValueUsesOf(value).dynamic) {
			const message = `class reads ${sourceText(node)}, whose classes lint can't see: list every class it can be in meta[CLASSES_META].classes`;
			this.report("warning", "undeclared-dynamic-class", node, message);
		}
	}
	binding(_node, { type, action }) {
		this.labels.push(`[on:${type}]`);
		if (nodeKindOf(action) !== "send") {
			this.report("error", "event-needs-send", action, `on:${type} needs a send action`);
		} else {
			const message = this.spec.on[action.name];
			if (typeof message?.run !== "function") {
				this.report("error", "unknown-handler", action, `no own handler on.${action.name}`);
			} else if (message.args !== undefined) {
				this.checkArgs(action, message.args, "send", `send(${action.name})`, `on.${action.name}`);
			}
			this.labels.push(labelOf(action, "send"));
			this.inAction = true;
			this.eventType = type;
			for (const arg of action.args) this.visit(arg);
			this.inAction = false;
			this.labels.pop();
		}
		this.labels.pop();
	}
	// node's args (a send's or a $query's, as code prefixes them, written as call, to target):
	// arity always, and constant ones against their declared type.
	checkArgs(node, types, code, call, target) {
		if (node.args.length !== types.length) {
			const message = `${call} passes ${node.args.length} args, ${target} takes ${types.length}`;
			this.report("error", `${code}-arity`, node, message);
			return;
		}
		node.args.forEach((arg, i) => {
			if (nodeKindOf(arg) === "constant" && !types[i].isValid(arg.value, null)) {
				this.report("error", `${code}-arg-type`, node, `${call} arg ${i} doesn't match its type`);
			}
		});
	}
	send(node) {
		this.report("error", "send-not-event", node, "send is only valid as an on:* value");
	}
	field(node) {
		this.checkField(node, node.name);
		super.node(node);
	}
	// $query(name, ...args): one of the component's queries that takes args.
	query(node) {
		const q = this.spec.queries[node.name];
		if (!(q instanceof QuerySpec)) {
			this.report("error", "unknown-query", node, `${this.spec.name} has no query "${node.name}"`);
		} else if (q.kind !== "call") {
			const text = `query "${node.name}" takes no args, read it with field("${node.name}")`;
			this.report("error", "query-arity", node, text);
		} else if (q.args !== undefined) {
			this.checkArgs(node, q.args, "query", `$query(${node.name})`, `queries.${node.name}`);
		}
		super.node(node);
	}
	seqItem(node) {
		this.checkField(node, node.seqName);
		this.checkField(node, node.keyName);
		super.node(node);
	}
	provided(node) {
		if (!this.providedNames.has(node.name)) {
			this.report(
				"warning",
				"unknown-provided",
				node,
				`no registered component provides "${node.name}"`,
			);
		}
		super.node(node);
	}
	// Event args read the event, so they only make sense as send args; some only in some events.
	eventArg(node) {
		const { name } = node;
		const { code, check } = EVENT_ARG_RULES[name] ?? {};
		if (!this.inAction) {
			const text = `${name} is only valid in send arguments`;
			this.report("error", `${code ?? name}-outside-action`, node, text);
		} else {
			const issue = check?.(this, node);
			if (issue) this.report("error", issue[0], node, issue[1]);
		}
		super.node(node);
	}
	lookupBind(node) {
		const { name } = node;
		const isItemBind = name === "value" || name === "key";
		if (this.inAction) {
			const hint = name === "key" ? ", use sourceKey()" : "";
			this.report("error", "bind-in-action", node, `binds are not available on dispatch${hint}`);
		} else if (isItemBind && !this.env.loop) {
			this.report(
				"error",
				"bind-outside-loop",
				node,
				`"${name}" is only bound inside an each body`,
			);
		} else if (!isItemBind && !this.env.open) {
			this.report(
				"warning",
				"unknown-bind",
				node,
				`no enclosing withBinds or enriching loop binds "${name}"`,
			);
		}
		super.node(node);
	}
	render(node) {
		this.checkSource(node);
		this.checkViewName(node, node.viewName);
		super.node(node);
	}
	renderIt(node) {
		if (!this.env.loop) {
			this.report(
				"error",
				"render-it-outside-loop",
				node,
				"renderIt is only valid inside an each body",
			);
		}
		this.checkViewName(node, node.viewName);
	}
	pushView(node) {
		if (nodeKindOf(node.source) === "constant") this.checkViewName(node, node.source.value);
		super.node(node);
	}
	each(node) {
		let loop;
		if (node.loopName !== undefined) {
			loop = this.lookupSection("loops", node.loopName);
			if (loop === undefined) {
				this.report("error", "unknown-loop", node, `no own loops.${node.loopName}`);
			}
		}
		this.checkSource(node);
		this.visit(node.source);
		const body = { loop: true, open: loop?.enrich !== undefined };
		if (nodeKindOf(node) === "each") this.withEnv(body, () => this.visit(node.child));
	}
	withBinds(node) {
		if (this.lookupSection("binds", node.bindsName) === undefined) {
			this.report("error", "unknown-binds", node, `no own binds.${node.bindsName}`);
		}
		this.withEnv({ ...this.env, open: true }, () => this.visit(node.child));
	}
}

// The issues of a set of registrations; [] when clean. Pass the registered names to check
// t.component() names.
export const lint = (registrations, componentNames = null) =>
	new Lint(registrations, componentNames).run();
// The specs registered in scope and the scopes below it, and the names they're registered
// under, aliases included: { specs, names }.
export const registeredIn = (scope) => {
	const entries = [...scope.descendants()].flatMap((s) => Object.entries(s.specs));
	return {
		specs: new Set(entries.map(([, spec]) => spec)),
		names: new Set(entries.map(([name]) => name)),
	};
};
// The issues of everything registered in scope and below (a host's: host.scope); [] when clean.
export const lintScope = (scope) => {
	const { specs, names } = registeredIn(scope);
	return lint(specs, names);
};
