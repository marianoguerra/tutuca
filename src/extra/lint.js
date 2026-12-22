import { AbstractMessage, EventArg, Reaction } from "../message.js";
import { Element } from "../node.js";
import { Provided } from "../provide.js";
import { PushView, Render, RenderEach, RenderItem } from "../target.js";
import { ClassNames, isClassAttr } from "../util/margaui.js";
import { Walker, walkViews } from "../util/walk.js";
import { Call, Each, Field, Local, LoopOf, On, Send, ViewExpression, WithLocals } from "../view.js";
import { Capture, DropAmong, DropHalf, DropIndex, EventProperty, SvgPoint } from "./event-args.js";
import { DroppedFiles, TargetFiles } from "./files.js";
import { SpecLint } from "./lint-spec.js";
import { hasOwn, isKind, isOneOf, isPlain, SpecTypes } from "./lint-types.js";
import { signatureOf } from "./schema.js";

// Something wrong in a component or in one of its views, found without running it. `level` is
// "error" for what evaluating the view or running the component throws on, and "warning" for
// what gives nothing, or what only the tree at run time decides. `where` is the way down the
// view to `node`, as labels; for what is wrong in the spec, `view` and `node` are null.
export class LintIssue {
	constructor(level, code, component, view, where, message, node = null) {
		this.level = level;
		this.code = code;
		this.component = component;
		this.view = view;
		this.where = where;
		this.message = message;
		this.node = node;
	}
	get place() {
		const head = this.view === null ? this.component : `${this.component}.${this.view}`;
		return [head, ...this.where].join(" > ");
	}
	toString() {
		return `${this.level} ${this.code} ${this.place}: ${this.message}`;
	}
}

// A message argument that reads the event: it is something only where a send is resolved for
// an event.
const EVENT_ARGS = [
	EventArg,
	EventProperty,
	DropIndex,
	DropAmong,
	SvgPoint,
	DropHalf,
	TargetFiles,
	DroppedFiles,
];
const KEY_EVENTS = ["keydown", "keyup", "keypress"];
// The events that say where the pointer is.
const POINTER_EVENT = /^(click|dblclick|auxclick|contextmenu|mouse|pointer|drag|drop|wheel)/;
const DRAG_EVENT = /^(drag|drop)/;

// Why an event arg gives nothing in a type of event: null when it may give something.
const wrongEventFor = (arg, eventType) => {
	if (arg instanceof EventArg && arg.name === "key" && !KEY_EVENTS.includes(eventType))
		return "the key is only in key events (keydown, keyup)";
	if (arg instanceof EventArg && arg.name === "drag" && !DRAG_EVENT.test(eventType))
		return "what is dragged is only in drag events";
	if (isOneOf(arg, [DropHalf, DropIndex, DropAmong, SvgPoint]) && !POINTER_EVENT.test(eventType))
		return `${arg.constructor.name} reads where the pointer is: only mouse, pointer and drag events say`;
	if (arg instanceof DropIndex && typeof arg.selector !== "string")
		return "DropIndex takes the selector of the elements it counts, as text";
	if (arg instanceof DropAmong && typeof arg.dragtype !== "string")
		return "DropAmong takes the dragtype of the elements it counts, as text";
	if (arg instanceof TargetFiles && !["change", "input"].includes(eventType))
		return "TargetFiles is only in an input's change and input events";
	if (arg instanceof DroppedFiles && !["drop", "paste"].includes(eventType))
		return "DroppedFiles is only in drop and paste events";
	return null;
};

// What a part of a view is called on the way down to it: an element's tag, an expression's
// class and the name it has, or that of what it goes over.
const labelOf = (part) => {
	if (part instanceof Element) return part.tag;
	const { name, viewName, source } = part;
	const said = [name, viewName, source, source?.loopName, source?.name];
	return `${part.constructor.name}(${said.find((one) => typeof one === "string") ?? ""})`;
};

const labelOfConstant = (value) =>
	value !== null && typeof value === "object"
		? `a ${value.constructor.name}`
		: JSON.stringify(value);

// What is wrong in the components a target has views for, and in those views: a `Walker` that
// keeps where it is (the component an event there belongs to, the loop, the locals in reach,
// the event) and collects `LintIssue`s. It evaluates nothing and changes nothing.
export class Lint extends Walker {
	constructor(target, { scope = null, metas = [] } = {}) {
		super();
		this.target = target;
		this.scope = scope;
		this.types = new SpecTypes(scope);
		this.specLint = new SpecLint({
			types: this.types,
			metas,
			report: (level, code, message) => this.report(level, code, message),
		});
		this.issues = [];
		this.specs = [...target.views.keys()];
		this.viewNames = this.specs.flatMap((spec) => Object.keys(target.views.get(spec)));
		this.providedNames = this.specs.flatMap((spec) => Object.keys(spec.provides ?? {}));
		this.spec = null;
		this.viewName = null;
		this.labels = [];
		// Who an event here belongs to: the component, an item of a loop over components, or
		// undefined where the views don't say.
		this.receiver = null;
		// The spec of the item of the loop it is in: undefined where the views don't say, null
		// where its items aren't components.
		this.itemSpec = undefined;
		this.inLoop = false;
		// Whether locals reach here whose names only running says: a loop's, a `WithLocals`'.
		this.hasOpenLocals = false;
		this.eventType = null;
		this.inSend = false;
	}
	run() {
		for (const spec of this.specs) {
			this.spec = spec;
			this.viewName = null;
			this.labels = [];
			this.specLint.lint(spec);
		}
		walkViews(this.target, this);
		return this.issues;
	}
	report(level, code, message, node = null) {
		const { name } = this.spec;
		this.issues.push(
			new LintIssue(level, code, name, this.viewName, [...this.labels], message, node),
		);
	}

	// The type of the items a view goes over, by what it says it goes over: a field's name, a
	// `LoopOf`, what is provided. Undefined when the views don't say; reported when it is wrong.
	itemTypeOfSource(source, node) {
		const { spec } = this;
		if (source instanceof LoopOf) {
			if (!hasOwn(spec.loops, source.loopName)) {
				const message = `${spec.name} has no loop named ${source.loopName}`;
				this.report("error", "unknown-loop", message, node);
				return undefined;
			}
			const { of } = spec.loops[source.loopName];
			if (of === null || of === undefined) {
				const message = `The loop ${source.loopName} doesn't say what it is of`;
				this.report("error", "unknown-loop", message, node);
				return undefined;
			}
			return this.itemTypeOfSource(of, node);
		}
		if (source instanceof Provided) {
			this.lintProvided(source);
			return undefined;
		}
		if (typeof source !== "string") return undefined;
		if (!hasOwn(spec.fields, source)) {
			// What a method or a query gives may be a collection: only running says.
			if (hasOwn(spec.proto, source)) return undefined;
			const message = `${spec.name} has no field ${source} to go over`;
			this.report("error", "not-a-collection", message, node);
			return undefined;
		}
		const type = spec.fields[source];
		const itemType = this.types.itemTypeOf(type);
		if (itemType !== null) return itemType;
		if (isPlain(type)) {
			const message = `${spec.name}'s ${source} is a ${signatureOf(type)}, not an array or a record to go over`;
			this.report("error", "not-a-collection", message, node);
		}
		return undefined;
	}
	// Who an event on an item of a type belongs to: the item when it is a component, whoever
	// holds it when it holds none.
	receiverOfItems(itemType) {
		if (itemType === undefined) return undefined;
		const spec = this.types.specOfType(itemType);
		return spec === null ? this.receiver : spec;
	}

	// The views.

	view(spec, viewName, view) {
		this.spec = spec;
		this.viewName = viewName;
		this.labels = [];
		this.receiver = spec;
		this.itemSpec = undefined;
		this.inLoop = false;
		this.hasOpenLocals = false;
		this.eventType = null;
		this.inSend = false;
		this.visit(view);
	}
	// Visits a part with some of where the walker is changed, and puts it back.
	within(changes, part) {
		const outer = {};
		for (const name of Object.keys(changes)) outer[name] = this[name];
		Object.assign(this, changes);
		this.visit(part);
		Object.assign(this, outer);
	}
	visit(part) {
		const isLabelled = part instanceof Element || part instanceof ViewExpression;
		if (isLabelled) this.labels.push(labelOf(part));
		super.visit(part);
		if (isLabelled) this.labels.pop();
	}
	attr(element, name, value) {
		this.labels.push(`[${name}]`);
		if (isClassAttr(name)) this.lintClass(value);
		super.attr(element, name, value);
		this.labels.pop();
	}
	// A class an expression works out is only known once it is evaluated: whoever makes a
	// stylesheet from the class names of the views misses it, unless it says what it may give.
	lintClass(value) {
		const classNames = new ClassNames();
		classNames.within(true, value);
		for (const node of classNames.dynamic)
			this.report(
				"warning",
				"undeclared-dynamic-class",
				`class reads ${labelOf(node)}, whose classes can't be read here: say what it may give with Among`,
				node,
			);
	}
	event(_element, type, value) {
		this.labels.push(`[on:${type}]`);
		// A custom element's events are often written with dashes, like emoji-click.
		if (!/^[a-z]+(-[a-z0-9]+)*$/.test(type))
			this.report("warning", "unknown-event", `${type} isn't a type of event in lower case`);
		for (const reaction of [value].flat()) {
			if (reaction === null || reaction === undefined) continue;
			const isMessage = isOneOf(reaction, [ViewExpression, AbstractMessage, Reaction]);
			if (isMessage) this.within({ eventType: type }, reaction);
			else {
				const message = `on:${type} takes a Send, an On or a message, not ${labelOfConstant(reaction)}`;
				this.report("error", "event-needs-send", message, reaction);
			}
		}
		this.labels.pop();
	}
	constant(value) {
		if (!isOneOf(value, EVENT_ARGS)) return;
		const name = value.constructor.name;
		if (!this.inSend) {
			const message = `${name} reads an event: it is an arg of a Send`;
			this.report("error", "event-arg-outside-send", message, value);
			return;
		}
		const wrong = this.eventType === null ? null : wrongEventFor(value, this.eventType);
		if (wrong !== null)
			this.report("error", "event-arg-in-wrong-event", `${wrong}, not on:${this.eventType}`, value);
	}
	viewExpression(node) {
		if (node instanceof Send) return this.lintSend(node);
		if (node instanceof On || node instanceof Capture) {
			if (this.eventType === null) this.lintOutsideEvent(node);
			return super.viewExpression(node);
		}
		if (node instanceof Field) return this.lintField(node);
		if (node instanceof Call) this.lintCall(node);
		if (node instanceof Local) return this.lintLocal(node);
		if (node instanceof Provided) return this.lintProvided(node);
		if (node instanceof Each) return this.lintEach(node);
		if (node instanceof RenderEach) return this.lintRenderEach(node);
		if (node instanceof WithLocals) return this.lintWithLocals(node);
		if (node instanceof Render) return this.lintRender(node);
		if (node instanceof RenderItem) return this.lintRenderItem(node);
		if (node instanceof PushView) this.lintPushView(node);
		super.viewExpression(node);
	}
	lintOutsideEvent(node) {
		const message = `${node.constructor.name} is what an element reacts with: it goes under an event`;
		this.report("error", "send-not-event", message, node);
	}
	lintSend(send) {
		if (this.eventType === null) this.lintOutsideEvent(send);
		else this.lintSent(send);
		for (const arg of Object.values(send.args)) this.within({ inSend: true }, arg);
	}
	// A send against the handler of whoever the event belongs to.
	lintSent(send) {
		const { receiver } = this;
		if (receiver === undefined) return;
		const handler = hasOwn(receiver.on, send.name) ? receiver.on[send.name] : null;
		if (handler === null) {
			const message = `${receiver.name} doesn't handle ${send.name}`;
			this.report("error", "unknown-handler", message, send);
			return;
		}
		const type = receiver.messages?.[send.name] ?? null;
		if (type === null) return;
		const isRead = (arg) =>
			arg !== null &&
			typeof arg === "object" &&
			(typeof arg.eval === "function" || typeof arg.resolve === "function");
		const wrong = (message) => this.report("error", "send-args", message, send);
		if (!Object.values(send.args).some(isRead)) {
			if (!type.is(send.args))
				wrong(`${send.name} takes ${signatureOf(type)}, not ${JSON.stringify(send.args)}`);
			return;
		}
		// With args only an event or the component says, what can be checked is their names
		// and those that are written out.
		if (!isKind(type, "Struct")) return;
		const [sent, taken] = [Object.keys(send.args).sort(), Object.keys(type.fields).sort()];
		if (sent.join() !== taken.join())
			return wrong(`${send.name} takes ${taken.join(", ") || "no args"}, not ${sent.join(", ")}`);
		for (const [name, arg] of Object.entries(send.args))
			if (!isRead(arg) && !type.fields[name].is(arg))
				wrong(`${send.name}'s ${name} is a ${signatureOf(type.fields[name])}`);
	}
	// How a name is on a component: "field", "getter", "function", or null when it isn't.
	kindOf(name) {
		const { fields, proto } = this.spec;
		if (hasOwn(fields, name)) return "field";
		const property = Object.getOwnPropertyDescriptor(proto, name);
		if (property === undefined) return null;
		return typeof property.value === "function" ? "function" : "getter";
	}
	lintField(field) {
		const { name } = this.spec;
		const kind = this.kindOf(field.name);
		if (kind === "function") {
			const message = `Field reads ${field.name} itself, not what it gives: it is a function, and a Call calls it`;
			this.report("error", "field-reads-function", message, field);
		} else if (kind === null)
			this.report("warning", "unknown-field", `${name} has no field ${field.name}`, field);
	}
	lintCall(call) {
		if (this.kindOf(call.name) !== "function") {
			this.report("error", "not-callable", `${call.name} isn't something to call`, call);
			return;
		}
		const types = this.spec.queryTypes?.[call.name]?.args ?? null;
		if (types === null) return;
		if (call.args.length > types.length) {
			const message = `${call.name} takes ${types.length} args, not ${call.args.length}`;
			this.report("error", "call-args", message, call);
		}
		for (const [i, arg] of call.args.entries()) {
			const isWritten = !(arg instanceof ViewExpression) && i < types.length;
			if (isWritten && !types[i].is(arg)) {
				const message = `${call.name}'s arg ${i} is a ${signatureOf(types[i])}`;
				this.report("error", "call-args", message, call);
			}
		}
	}
	lintLocal(local) {
		const isItems = local.name === "value" || local.name === "key";
		if (isItems && !this.inLoop) {
			const message = `No local named ${local.name} here: it is an Each's`;
			this.report("error", "local-outside-loop", message, local);
		} else if (!isItems && !this.hasOpenLocals) {
			const message = `No local named ${local.name} here: no WithLocals or loop above gives it`;
			this.report("error", "unknown-local", message, local);
		}
	}
	// What is given where nothing is provided is a Symbol of `provide`'s own when none was.
	lintProvided(provided) {
		const hasFallback = typeof provided.fallback !== "symbol";
		if (hasFallback || this.providedNames.includes(provided.name)) return;
		const message = `No component with views for ${this.target.name} provides ${provided.name}`;
		this.report("warning", "unknown-provided", message, provided);
	}
	lintEach(each) {
		const itemType = this.itemTypeOfSource(each.source, each);
		const body = {
			inLoop: true,
			receiver: this.receiverOfItems(itemType),
			itemSpec: itemType === undefined ? undefined : this.types.specOfType(itemType),
			// A loop's `enrich` gives locals of any name.
			hasOpenLocals: this.hasOpenLocals || each.source instanceof LoopOf,
		};
		this.within(body, each.body);
	}
	lintRenderEach(renderEach) {
		const itemType = this.itemTypeOfSource(renderEach.source, renderEach);
		const spec = itemType === undefined ? undefined : this.types.specOfType(itemType);
		if (spec === null) {
			const message = `${this.spec.name}'s items there are a ${signatureOf(itemType)}: RenderEach shows components`;
			this.report("error", "not-a-collection", message, renderEach);
		} else this.lintViewName(renderEach, renderEach.viewName, spec);
	}
	lintWithLocals(withLocals) {
		if (!hasOwn(this.spec.locals, withLocals.name)) {
			const message = `${this.spec.name} has no locals named ${withLocals.name}`;
			this.report("error", "unknown-locals", message, withLocals);
		}
		this.within({ hasOpenLocals: true }, withLocals.child);
	}
	lintRender(render) {
		const { source } = render;
		if (source instanceof Provided) this.lintProvided(source);
		// What says its own place (what is provided) is known only when it is evaluated.
		if (typeof source?.placeIn === "function")
			return this.lintViewName(render, render.viewName, undefined);
		const { type, problem } = this.types.leadsTo(this.spec, source);
		if (problem !== null) {
			this.report("error", "bad-abstract-path", `Render: ${problem}`, render);
			return;
		}
		const spec = type === undefined ? undefined : this.types.specOfType(type);
		if (spec === null) {
			const message = `Render shows a component, and ${source} leads to a ${signatureOf(type)}`;
			this.report("error", "bad-abstract-path", message, render);
		} else this.lintViewName(render, render.viewName, spec);
	}
	lintRenderItem(renderItem) {
		if (!this.inLoop) {
			const message = "No loop item here: RenderItem is for an Each";
			this.report("error", "render-item-outside-loop", message, renderItem);
		} else if (this.itemSpec === null) {
			const message = "The loop's items aren't components: RenderItem shows a component";
			this.report("error", "not-a-collection", message, renderItem);
			return;
		}
		this.lintViewName(renderItem, renderItem.viewName, this.inLoop ? this.itemSpec : undefined);
	}
	lintPushView(pushView) {
		if (typeof pushView.viewName === "string")
			this.lintViewName(pushView, pushView.viewName, undefined);
	}
	// A view asked for by name is exact: the component shown has it, when the views say which
	// component that is; when they don't, some component does.
	lintViewName(node, viewName, spec) {
		const { name } = this.target;
		if (spec !== undefined) {
			const views = this.target.views.get(spec) ?? null;
			if (views === null)
				this.report("error", "unknown-view", `${spec.name} has no views for ${name}`, node);
			else if (viewName !== null && !hasOwn(views, viewName)) {
				const message = `${spec.name} has no view named ${viewName} for ${name}`;
				this.report("error", "unknown-view", message, node);
			}
		} else if (viewName !== null && !this.viewNames.includes(viewName))
			this.report(
				"warning",
				"unknown-view",
				`No component has a view named ${viewName} for ${name}`,
				node,
			);
	}
}

// What is wrong in the components a target has views for, and in those views: none when it is
// clean. `scope` is where the names of components are looked up, and `metas` the `MetaSchema`s
// what the components say of themselves is checked against.
export const lint = (target, options = {}) => new Lint(target, options).run();
