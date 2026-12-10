import { Capture } from "../extra/event-args.js";
import { Message } from "../message.js";
import { Element, Text } from "../node.js";
import { On, Send } from "../view.js";

// The key an event is for, by the word a reaction is written with: "on:keydown+enter".
const KEYS = {
	enter: "Enter",
	escape: "Escape",
	esc: "Escape",
	tab: "Tab",
	space: " ",
	up: "ArrowUp",
	down: "ArrowDown",
	left: "ArrowLeft",
	right: "ArrowRight",
	delete: "Delete",
	backspace: "Backspace",
};
const HELD = ["ctrl", "alt", "shift", "meta"];

// What an element reacts with: a send, or a message, which is a send of what it holds.
const toSend = (sent) =>
	sent instanceof Message ? new Send(sent.name, sent.args, sent.expects) : sent;

// What "type+word+word" says: the type of event, and the send as the reaction the words make
// of it. With no words it is the send itself.
const reactionOf = (spec, send) => {
	const [type, ...words] = spec.split("+");
	if (words.length === 0) return [type, send];
	const options = { held: [] };
	let captures = false;
	for (const word of words) {
		if (Object.hasOwn(KEYS, word)) options.key = KEYS[word];
		else if (HELD.includes(word)) options.held.push(word);
		else if (word === "prevent" || word === "stop") options[word] = true;
		else if (word === "capture") captures = true;
		else {
			const known = [...Object.keys(KEYS), ...HELD, "prevent", "stop", "capture"];
			throw new Error(`on:${spec}: ${word} isn't one of ${known.join(", ")}`);
		}
	}
	return [type, new On(captures ? new Capture(send) : send, options)];
};

const isAttrs = (value) =>
	value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

const toChild = (child) =>
	typeof child === "string" || typeof child === "number" ? new Text(String(child)) : child;

// A kind of tree, by the namespace of its elements, and a function for each of its tags:
// `const { ul, li } = html.tags`. A tag function takes the attrs, which may be left out, and
// the children, lists of them too. Under the attrs, `on` holds what the element reacts to by
// type of event, and so does each `"on:type"`: `"on:keydown+enter+prevent": send`.
export class Dialect {
	constructor(name, ns) {
		this.name = name;
		this.ns = ns;
		const get = (_target, tag) => (typeof tag === "string" ? this.tagFunction(tag) : undefined);
		this.tags = new Proxy({}, { get });
	}
	tagFunction(tag) {
		return (...args) => {
			const [given, children] = isAttrs(args[0]) ? [args[0], args.slice(1)] : [{}, args];
			const attrs = {};
			const events = {};
			for (const [type, value] of Object.entries(given.on ?? {}))
				events[type] = Array.isArray(value) ? value.map(toSend) : toSend(value);
			for (const [name, value] of Object.entries(given)) {
				if (name === "on") continue;
				if (!name.startsWith("on:")) {
					attrs[name] = value;
					continue;
				}
				const [type, reaction] = reactionOf(name.slice("on:".length), toSend(value));
				// Several of one type: each is tried in turn.
				events[type] = Object.hasOwn(events, type) ? [events[type], reaction].flat() : reaction;
			}
			return new Element(tag, attrs, events, children.flat(Infinity).map(toChild), this.ns);
		};
	}
}

export const html = new Dialect("html", null);
export const svg = new Dialect("svg", "http://www.w3.org/2000/svg");
export const mathml = new Dialect("mathml", "http://www.w3.org/1998/Math/MathML");
export const tui = new Dialect("tui", "tui");
// mdast's, for target/md: `const { heading, paragraph, list, listItem } = md.tags`.
export const md = new Dialect("md", "md");

// The dialect of a namespace: what views for a target whose elements are of it are written in.
// HTML's for null; one of those here for its namespace; a dialect made for any other, kept.
const KNOWN = new Map([html, svg, mathml, tui, md].map((dialect) => [dialect.ns, dialect]));
export const dialectOf = (ns) => {
	if (!KNOWN.has(ns)) KNOWN.set(ns, new Dialect(ns, ns));
	return KNOWN.get(ns);
};
