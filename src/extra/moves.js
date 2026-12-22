// Moves: what can be done next from where a driver is, each chosen with choices
// (`extra/choice`), so that trying at random, trying every way and running again are the same
// thing. A move looks and chooses, and changes nothing: what it gives is an Action, as a story
// has them.
import { Message } from "../message.js";
import { Element, textOf } from "../node.js";
import { EntryStep, FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { infoOf, isRecord } from "../record.js";
import {
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByTag,
	ByText,
	disabledAt,
	Nth,
	shown,
} from "../util/find.js";
import { describe } from "./describe.js";
import { NumberType, StringType } from "./schema.js";
import { Answers, Claim, Elapses, Fires, Move, Sends } from "./story.js";
import { DATA, isA, Kind, listOf } from "./vocabulary.js";

// An object that is no list: a map, or a component.
const isKeyed = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// Every component in root, with the path to it: through fields, lists and maps of them, and
// the plain data they hold.
export const componentPaths = (root) => {
	const found = [];
	// A component, or plain data with components further in.
	const visit = (value, path) => {
		if (isRecord(value)) walk(value, path);
		else if (Array.isArray(value) || isKeyed(value))
			for (const [key, item] of Array.isArray(value) ? value.entries() : Object.entries(value))
				visit(item, path.append(new EntryStep(key)));
	};
	const walk = (value, path) => {
		found.push([path, value]);
		for (const field of Object.keys(infoOf(value).spec.fields)) {
			const held = value[field];
			if (isRecord(held)) walk(held, path.append(new FieldStep(field)));
			else if (Array.isArray(held))
				for (const [index, item] of held.entries())
					visit(item, path.append(new IndexStep(field, index)));
			else if (isKeyed(held))
				for (const [key, item] of Object.entries(held))
					visit(item, path.append(new KeyStep(field, key)));
		}
	};
	if (isRecord(root)) walk(root, new Path());
	return found;
};

// A message to a component of the root: one whose spec says the type of its args, with args
// of that type. `specs` are the names of the specs it sends to: every one, when null.
export class Messages extends Move {
	constructor(specs = null) {
		super();
		this.specs = specs;
	}
	next(driver, choices, values) {
		const sendable = componentPaths(driver.root).flatMap(([path, component]) => {
			const { spec } = infoOf(component);
			if (this.specs !== null && !this.specs.includes(spec.name)) return [];
			return describe(spec)
				.messages.filter(({ args }) => args !== null)
				.map(({ name, args }) => ({ path, name, args }));
		});
		if (sendable.length === 0) return null;
		const { path, name, args } = choices.of(sendable);
		return new Sends(new Message(name, values.value(args, choices)), path);
	}
	toString() {
		return this.specs === null ? "any message" : `any message to ${this.specs.join(", ")}`;
	}
}

const elementsIn = (node, location = []) => {
	const below = (node?.children ?? []).flatMap((child, i) => elementsIn(child, [...location, i]));
	return node instanceof Element ? [{ node, location }, ...below] : below;
};
const sameLocation = (a, b) => a.length === b.length && a.every((index, i) => index === b[i]);

// What finds an element again in its tree, as whoever uses it would name it when they can:
// by its label, its placeholder or its text, and by its place among those of its tag when not.
const locatorOf = (tree, { node, location }) => {
	const candidates = [];
	if (typeof node.attrs["aria-label"] === "string")
		candidates.push(new ByLabel(node.attrs["aria-label"]));
	if (typeof node.attrs.placeholder === "string")
		candidates.push(new ByPlaceholder(node.attrs.placeholder));
	const text = shown(textOf(node));
	if (text !== "" && text.length <= 40) candidates.push(new ByText(text));
	if (typeof node.attrs.id === "string") candidates.push(new ByAttr("id", node.attrs.id));
	candidates.push(new ByTag(node.tag));
	for (const candidate of candidates) {
		const found = candidate.all(tree);
		const at = found.findIndex((one) => sameLocation(one.location, location));
		if (at !== -1) return found.length === 1 ? candidate : new Nth(candidate, at);
	}
	throw new Error(`Nothing finds the <${node.tag}> again`);
};

const DRAG = /^drag|^drop$/;
const TEXT = new StringType();
const TEXTUAL = ["input", "textarea", "select"];
// What an event on an element carries, besides what its reaction asks for: the value a
// control would have, as what it is says it may be.
const carriedBy = (node, choices, values) => {
	const { type, min, max, maxlength } = node.attrs;
	if (node.tag === "input" && (type === "checkbox" || type === "radio"))
		return { checked: choices.bool() };
	if (node.tag === "select") {
		const options = elementsIn(node)
			.filter((found) => found.node.tag === "option" && !found.node.attrs.disabled)
			.map((found) => String(found.node.attrs.value ?? textOf(found.node)));
		return options.length === 0 ? {} : { value: choices.of(options) };
	}
	if (!TEXTUAL.includes(node.tag)) return {};
	if (type === "number" || type === "range") {
		const [low, high] = [Number(min ?? 0), Number(max ?? 10)];
		return {
			value: String(choices.int(Math.ceil(low), Math.max(Math.ceil(low), Math.floor(high)))),
		};
	}
	const text = values.value(TEXT, choices);
	return { value: maxlength === undefined ? text : text.slice(0, Number(maxlength)) };
};

// An event on something shown that reacts to it: each element, each type of event it reacts
// to and each reaction is one that may be chosen, with what the reaction asks of the event (a
// key, what is held) and what the element would carry. What is disabled takes none. A drag isn't made: where it lands is
// read from a page. `types` are the types of event it fires: every one, when null.
export class Events extends Move {
	constructor(types = null) {
		super();
		this.types = types;
	}
	next(driver, choices, values) {
		if (driver.target === null) return null;
		const tree = driver.tree;
		const enabled = elementsIn(tree).filter(({ location }) => disabledAt(tree, location) === null);
		const reacting = enabled.flatMap((found) =>
			Object.entries(found.node.events ?? {})
				.filter(([type]) => !DRAG.test(type) && (this.types === null || this.types.includes(type)))
				.flatMap(([type, reactions]) =>
					[reactions].flat().map((reaction) => ({ found, type, reaction })),
				),
		);
		if (reacting.length === 0) return null;
		const { found, type, reaction } = choices.of(reacting);
		const event = carriedBy(found.node, choices, values);
		if (typeof reaction.key === "string") event.key = reaction.key;
		for (const held of reaction.held ?? []) event[held] = true;
		return new Fires(locatorOf(tree, found), type, event);
	}
	toString() {
		return this.types === null ? "any event" : `any ${this.types.join(", ")}`;
	}
}

// The answer to an ask that waits: ok, with a value of the type its ask says when it says
// one, an error, or nobody answering.
export class Answering extends Move {
	next(driver, choices, values) {
		const { asked } = driver;
		if (asked.length === 0) return null;
		const { ask, path } = choices.of(asked);
		const outcome = choices.of(["ok", "error", "unhandled"]);
		if (outcome === "unhandled") return new Answers(ask, "unhandled");
		if (outcome === "error") return new Answers(ask, "error", new Error("refused"));
		const asker = path.getIn(driver.root);
		const gives = infoOf(asker)?.spec.asks?.[ask]?.success ?? null;
		return new Answers(ask, "ok", gives === null ? null : values.value(gives, choices));
	}
	toString() {
		return "any answer";
	}
}

// Time passes, until the first thing that waits for it is due.
export class Time extends Move {
	next(driver) {
		if (driver.timers.length === 0) return null;
		const due = Math.min(...driver.timers.map((timer) => timer.due));
		return new Elapses(Math.max(0, due - driver.seeded.now()));
	}
	toString() {
		return "time passes";
	}
}

// One of several moves, each as likely as its weight says: `weights[i]` is that of
// `moves[i]`, and 1 when it isn't said. One with nothing to do there leaves it to the next.
export class Weighted extends Move {
	constructor(moves, weights = []) {
		super();
		this.moves = moves;
		this.weights = weights;
	}
	next(driver, choices, values, names) {
		if (this.moves.length === 0) return null;
		const weights = this.moves.map((_, i) => this.weights[i] ?? 1);
		let chosen = choices.pick(weights.reduce((sum, weight) => sum + weight, 0));
		let first = 0;
		while (chosen >= weights[first]) {
			chosen -= weights[first];
			first += 1;
		}
		for (let i = 0; i < this.moves.length; i += 1) {
			const move = this.moves[(first + i) % this.moves.length];
			const action = move.next(driver, choices, values, names);
			if (action !== null) return action;
		}
		return null;
	}
	uses() {
		return this.moves.flatMap((move) => move.uses());
	}
	toString() {
		return `one of: ${this.moves.join("; ")}`;
	}
}

// A move, only where a claim holds.
export class When extends Move {
	constructor(claim, move) {
		super();
		this.claim = claim;
		this.move = move;
	}
	next(driver, choices, values, names) {
		return this.claim.holds(driver, names) ? this.move.next(driver, choices, values, names) : null;
	}
	uses() {
		return [...this.claim.uses(), ...this.move.uses()];
	}
	toString() {
		return `${this.move}, when ${this.claim}`;
	}
}

// A move the names have, under `moves`: a function of the driver, the choices and the
// values, which gives an Action or null. For what the others don't make.
export class NamedMove extends Move {
	constructor(name) {
		super();
		this.name = name;
	}
	next(driver, choices, values, names) {
		return names.named("moves", this.name)(driver, choices, values);
	}
	uses() {
		return [["moves", this.name]];
	}
	toString() {
		return this.name;
	}
}

// What can be done to something nobody said the moves of: events when it is shown, messages
// when it isn't, with the answers to what it asks and the time it waits for.
export const movesAt = (level) =>
	new Weighted(
		[level === "memory" ? new Messages() : new Events(), new Answering(), new Time()],
		[6, 2, 1],
	);

// The kinds of the moves (`extra/vocabulary`).
const MOVE = isA(Move);
export const MOVE_KINDS = [
	new Kind("Messages", Messages, { specs: DATA }),
	new Kind("Events", Events, { types: DATA }),
	new Kind("Answering", Answering, {}),
	new Kind("Time", Time, {}),
	new Kind("Weighted", Weighted, { moves: listOf(MOVE), weights: listOf(new NumberType()) }),
	new Kind("When", When, { claim: isA(Claim), move: MOVE }),
	new Kind("NamedMove", NamedMove, { name: TEXT }),
];
