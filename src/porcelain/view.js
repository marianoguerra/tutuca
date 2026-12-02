import { Capture, DropHalf, DropIndex, EventProperty, SvgPoint } from "../extra/event-args.js";
import { DroppedFiles, TargetFiles } from "../extra/files.js";
import { MessageUse, ProvidedUse } from "../extra/uses.js";
import { EventArg } from "../message.js";
import { AbstractPath, FieldStep } from "../path.js";
import { Provided } from "../provide.js";
import { PushView, Render, RenderEach, RenderItem } from "../target.js";
import { Among } from "../util/walk.js";
import { Call, Each, Field, If, Local, LoopOf, On, Property, Send, WithLocals } from "../view.js";
import { html, mathml, md, svg, tui } from "./tags.js";

// What a view reads.
export const field = (name) => new Field(name);
export const local = (name) => new Local(name);
export const property = (source, name) => new Property(source, name);
export const call = (name, ...args) => new Call(name, ...args);
// From the nearest component above that provides it; `fallback`, when given, where none does.
export const provided = (...nameAndFallback) => new Provided(...nameAndFallback);

// What an expression may give, said beside it: `among(field("itemClass"), ["", "done"])`.
export const among = (source, values) => new Among(source, values);

// What a view is made of.
export const $if = (test, whenTrue, otherwise = null) => new If(test, whenTrue, otherwise);
export const each = (source, body) => new Each(source, body);
export const loopOf = (loopName) => new LoopOf(loopName);
export const withLocals = (name, child) => new WithLocals(name, child);

// What a component is shown with.
export const render = (source, viewName = null) => new Render(source, viewName);
export const renderEach = (source, viewName = null) => new RenderEach(source, viewName);
export const renderItem = (viewName = null) => new RenderItem(viewName);
export const pushView = (viewName, child) => new PushView(viewName, child);

// What an element reacts with.
export const send = (name, args = {}) => new Send(name, args);
export const on = (sent, options = {}) => new On(sent, options);
export const capture = (sent) => new Capture(sent);

// What a message's arguments read of the event.
export const eventArg = (name) => new EventArg(name);
export const eventValue = () => new EventArg("value");
export const eventChecked = () => new EventArg("checked");
export const eventKey = () => new EventArg("key");
export const eventDrag = () => new EventArg("drag");
export const eventProperty = (name) => new EventProperty(name);
export const dropHalf = (axis = "y") => new DropHalf(axis);
export const dropIndex = (selector, axis = "y") => new DropIndex(selector, axis);
export const svgPoint = () => new SvgPoint();
export const targetFiles = () => new TargetFiles();
export const droppedFiles = () => new DroppedFiles();

// A view written as a function of what it reads: `(h, m) => h.p(m.count)`.
//
// The function is called once, as the component is made, and what it gives is the view: the
// same tree of elements and expressions as one written out. `m` stands for the component, and
// reading it gives the expression that reads it: `m.count` is `new Field("count")`. `h` has
// the tags of the target's dialect and what else a view is made of. So a name the component
// doesn't have is found as the view is made, and by the types as it is written.

// The type of what an expression gives, for those `m` and `h` gave: null for any other.
const typeBy = new WeakMap();
export const typeOfExpression = (expression) => typeBy.get(expression) ?? null;
const typed = (expression, type) => {
	if (type !== null && type !== undefined) typeBy.set(expression, type);
	return expression;
};
const withMethods = (expression, methods) => {
	for (const [name, value] of Object.entries(methods))
		Object.defineProperty(expression, name, { value });
	return expression;
};
// An object whose keys are all there is: reading another says so, where it is written.
const closed = (what, known) =>
	new Proxy(known, {
		get(target, key) {
			if (typeof key === "symbol" || key === "then" || key === "toJSON") return target[key];
			if (!Object.hasOwn(target, key))
				throw new Error(
					`${what} has no ${key} (it has ${Object.keys(target).join(", ") || "nothing"})`,
				);
			return target[key];
		},
	});

// What a loop's body gets for an item of a type: its fields when it is a struct, itself when
// it is a component (to render) or a plain value.
const itemOf = (type) => reading(new Local("value"), type);

// A type that may be absent (`NullOr`) is read as what it holds.
const heldBy = (type) => (type?.kind === "NullOr" ? type.of : type);

// What reads a value of a type, given the expression that reads it:
// - a struct: an object with what reads each of its fields, and the whole under `$`;
// - any other: the expression. (A field of the component that holds a component is read with
//   `render(viewName)` too: `readingField`.)
const reading = (expression, type) => {
	typed(expression, type);
	const held = heldBy(type);
	if (held?.kind !== "Struct") return expression;
	const fields = { $: expression };
	for (const [name, fieldType] of Object.entries(held.fields))
		Object.defineProperty(fields, name, {
			enumerable: true,
			get: () => reading(new Property(expression, name), fieldType),
		});
	return closed("the struct", fields);
};

// What reads a field of the component: as `reading` says, and besides
// - a collection (an array, a record): `each((item, key) => body)`, and `renderEach(viewName)`
//   for one of components;
// - a component: `render(viewName)`.
const readingField = (name, type) => {
	const held = heldBy(type);
	const expression = new Field(name);
	if (held?.kind === "Array" || held?.kind === "Record") {
		typed(expression, type);
		return withMethods(expression, {
			each: (body) => new Each(name, body(itemOf(held.of), typed(new Local("key"), null))),
			renderEach: (viewName = null) => new RenderEach(name, viewName),
		});
	}
	if (["Component", "NamedComponent", "AnyComponent", "Implements"].includes(held?.kind)) {
		typed(expression, type);
		return withMethods(expression, {
			render: (viewName = null) => new Render(new AbstractPath([new FieldStep(name)]), viewName),
		});
	}
	return reading(expression, type);
};

// `m`: what stands for a component in a view. It has a key for each field of the model and
// for each query the declaration says: a query that takes nothing is read as a field is, and
// one that takes something is a function of its args.
export const modelOf = (declaration) => {
	const known = {};
	for (const [name, type] of Object.entries(declaration.model.fields))
		Object.defineProperty(known, name, { enumerable: true, get: () => readingField(name, type) });
	for (const [name, { args, returns }] of Object.entries(declaration.queryTypes ?? {}))
		Object.defineProperty(known, name, {
			enumerable: true,
			get: () =>
				args.length === 0
					? reading(new Field(name), returns)
					: (...given) => typed(new Call(name, ...given), returns),
		});
	return closed(`${declaration.name}'s model`, known);
};

const DIALECTS = { dom: html, tui, md };

// `h`: what a view is made with, for a target of a name. The tags of its dialect
// (`h.div(...)`: HTML's for "dom" and for a name with no dialect of its own), and:
// - `h.if(test, whenTrue, otherwise)`;
// - `h.event`: what a message's args read of the event: `h.event.value`, `checked`, `key`,
//   `drag`, and `h.event.property(name)`;
// - `h.loop.<name>.each((item, key, locals) => body)`: over a loop the component has. `item`
//   reads an item of what the loop is of, and `locals` what its `enrich` gives;
// - `h.locals.<name>((locals) => child)`: the child with the locals the component has under a
//   name, which `locals` reads; or `h.locals.<name>(child)`, with `h.local(name)` for one;
// - `h.uses.<key>`: a message the declaration uses, to make or send (`h.uses.log.with(...)`),
//   and a value it is provided, to read;
// - `h.svg`, `h.mathml`: the tags of those;
// - `h.render`, `h.pushView`, `h.renderItem`, `h.among`: as they are here.
export const makerOf = (declaration, targetName = "dom", loops = {}) => {
	const dialect = DIALECTS[targetName] ?? html;
	const said = declaration.loops ?? null;
	// What reads the locals of a name: each of the type the declaration says, and no other when
	// it says them; any, of one it doesn't say.
	const localsOf = (what, types) =>
		types === null || types === undefined
			? new Proxy(
					{},
					{ get: (_target, name) => (typeof name === "string" ? new Local(name) : undefined) },
				)
			: closed(
					what,
					Object.defineProperties(
						{},
						Object.fromEntries(
							Object.entries(types).map(([name, type]) => [
								name,
								{ enumerable: true, get: () => typed(new Local(name), type) },
							]),
						),
					),
				);
	// A loop, by name: its body gets what reads an item (of the type of what the loop is of),
	// its key, and the locals its `enrich` gives.
	const loopNamed = (loopName) => {
		if (said !== null && !Object.hasOwn(said, loopName))
			throw new Error(
				`${declaration.name} has no loop ${loopName} (it has ${Object.keys(said).join(", ") || "none"})`,
			);
		const known = loops[loopName] ?? null;
		const held = heldBy(known?.of ? declaration.model.fields[known.of] : null);
		const item = itemOf(held?.kind === "Array" || held?.kind === "Record" ? held.of : null);
		const given = localsOf(`the loop ${loopName}'s locals`, known?.locals);
		return { each: (body) => new Each(new LoopOf(loopName), body(item, new Local("key"), given)) };
	};
	const used = {};
	for (const [key, use] of Object.entries(declaration.uses ?? {})) {
		if (use instanceof MessageUse) used[key] = use.bind();
		if (use instanceof ProvidedUse)
			Object.defineProperty(used, key, {
				enumerable: true,
				get: () =>
					typed(use.optional ? new Provided(use.name, null) : new Provided(use.name), use.type),
			});
	}
	const helpers = {
		if: $if,
		event: {
			get value() {
				return eventValue();
			},
			get checked() {
				return eventChecked();
			},
			get key() {
				return eventKey();
			},
			get drag() {
				return eventDrag();
			},
			property: eventProperty,
		},
		loop: new Proxy(
			{},
			{
				get: (_target, name) =>
					typeof name === "string" && name !== "then" ? loopNamed(name) : undefined,
			},
		),
		// The child with the locals of a name: the child itself, or a function of what reads them.
		locals: new Proxy(
			{},
			{
				get: (_target, name) =>
					typeof name !== "string" || name === "then"
						? undefined
						: (child) => {
								const types =
									declaration.locals && Object.hasOwn(declaration.locals, name)
										? declaration.locals[name]
										: null;
								if (declaration.locals && types === null)
									throw new Error(
										`${declaration.name} has no locals ${name} (it has ${Object.keys(declaration.locals).join(", ") || "none"})`,
									);
								const given = localsOf(`the locals ${name}`, types);
								return new WithLocals(name, typeof child === "function" ? child(given) : child);
							},
			},
		),
		local,
		uses: closed(`${declaration.name}'s uses in a view`, used),
		svg: svg.tags,
		mathml: mathml.tags,
		render,
		pushView,
		renderItem,
		among,
	};
	// Any other name is a tag's, but what something else asks every object for: `h` is no
	// promise (`then`) and nothing to write down (`toJSON`).
	return new Proxy(helpers, {
		get: (target, key) => {
			if (Object.hasOwn(target, key)) return target[key];
			return key === "then" || key === "toJSON" ? undefined : dialect.tags[key];
		},
	});
};

// A view, from how it was written: a function is called with `h` and `m`, and what it gives
// is the view; anything else is the view itself.
export const viewOf = (said, declaration, targetName = "dom", loops = {}) =>
	typeof said === "function"
		? said(makerOf(declaration, targetName, loops), modelOf(declaration))
		: said;
