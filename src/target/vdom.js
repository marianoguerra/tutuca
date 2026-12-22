class VCharacters {
	constructor(text) {
		this.text = String(text);
	}
	get domCount() {
		return 1;
	}
	create(_document) {
		throw new Error(`${this.constructor.name} doesn't say how its DOM is built`);
	}
	patch(_document, domNodes, old) {
		if (this.text !== old.text) domNodes[0].data = this.text;
		return domNodes;
	}
}

export class VText extends VCharacters {
	get kind() {
		return "#text";
	}
	create(document) {
		return [document.createTextNode(this.text)];
	}
}

export class VComment extends VCharacters {
	get kind() {
		return "#comment";
	}
	create(document) {
		return [document.createComment(this.text)];
	}
}

const createAll = (document, children) => children.flatMap((child) => child.create(document));

export class VElement {
	constructor(tag, ns, attrs, children, key = null) {
		this.tag = tag;
		this.ns = ns;
		this.attrs = attrs;
		this.children = children;
		this.key = key;
		// What it has to share with a vnode to take its DOM: the tag, in the namespace.
		this.kind = `${ns ?? ""} ${tag}`;
	}
	get domCount() {
		return 1;
	}
	create(document) {
		const dom =
			this.ns === null
				? document.createElement(this.tag)
				: document.createElementNS(this.ns, this.tag);
		dom.append(...createAll(document, this.children));
		// After the children, as an element's value may depend on them.
		for (const [name, value] of inOrder(dom, this.attrs)) setAttr(dom, name, value);
		return [dom];
	}
	patch(document, domNodes, old) {
		const [dom] = domNodes;
		morph(document, dom, old.children, this.children);
		patchAttrs(dom, old.attrs, this.attrs);
		return domNodes;
	}
}

export class VFragment {
	constructor(children, key = null) {
		this.children = children;
		this.key = key;
	}
	get kind() {
		return "#fragment";
	}
	get domCount() {
		return this.children.reduce((count, child) => count + child.domCount, 0);
	}
	create(document) {
		return createAll(document, this.children);
	}
	patch(document, domNodes, old) {
		return reconcile(document, domNodes, old.children, this.children);
	}
}

// Attrs

const HTML_NS = "http://www.w3.org/1999/xhtml";
// Names that are properties but must be set as attributes: the property is read-only, takes
// something other than what is written (form, list), or says the same thing in other units.
const ATTRIBUTE_ONLY = new Set(
	"width height href list form tabIndex download rowSpan colSpan role popover".split(" "),
);
// The attribute behind a property that isn't named as it is.
const ATTRIBUTE_NAME = { __proto__: null, className: "class", htmlFor: "for" };
// Properties the user changes by typing or clicking, on the elements where they can: what the
// element has now is what counts, not what the vnode before said. A progress, meter, li or
// option has a value too, but nobody types into it.
const LIVE = {
	__proto__: null,
	value: new Set(["input", "textarea", "select"]),
	checked: new Set(["input"]),
};
// The attrs, the live ones last: what an input holds depends on its others (its type, its max).
const inOrder = (dom, attrs) => {
	const entries = Object.entries(attrs);
	return [
		...entries.filter(([name]) => !isLive(dom, name)),
		...entries.filter(([name]) => isLive(dom, name)),
	];
};
const isLive = (dom, name) => LIVE[name]?.has(dom.localName) === true;
const isOff = (value) => value === false || value === null || value === undefined;
const isProperty = (dom, name) =>
	dom.namespaceURI === HTML_NS && !ATTRIBUTE_ONLY.has(name) && name in dom;

const setAttr = (dom, name, value) => {
	const attribute = ATTRIBUTE_NAME[name] ?? name;
	if (isProperty(dom, name)) {
		const has = dom[name];
		// A property has no "absent": off, it goes back to nothing, and its attribute goes.
		const off = typeof has === "boolean" ? false : "";
		// A property that is text takes text: 5 is "5".
		const wanted = isOff(value) ? off : typeof has === "string" ? String(value) : value;
		// Reading the same is not having it: a progress without a value reads 0 and is
		// indeterminate, an img without alt reads "" and is not decorative. Writing it sets the
		// attribute. Only a live one is written only when it differs: setting an input's value
		// moves its caret to the end; and nothing off is written when already so: an iframe's
		// src set to "" loads.
		if (has !== wanted || (!isOff(value) && !isLive(dom, name))) dom[name] = wanted;
		if (isOff(value)) dom.removeAttribute(attribute);
	} else if (typeof value === "boolean" && name.includes("-")) {
		// aria-pressed, data-open: there true and false are values to write, "true" and "false".
		dom.setAttribute(attribute, String(value));
	} else if (isOff(value)) dom.removeAttribute(attribute);
	else dom.setAttribute(attribute, value === true ? "" : String(value));
};

const patchAttrs = (dom, oldAttrs, newAttrs) => {
	for (const name of Object.keys(oldAttrs))
		if (!Object.hasOwn(newAttrs, name)) setAttr(dom, name, undefined);
	for (const [name, value] of inOrder(dom, newAttrs))
		if (isLive(dom, name) || oldAttrs[name] !== value) setAttr(dom, name, value);
};

export const mount = (document, container, children) => {
	container.replaceChildren(...createAll(document, children));
};

// Morphing

const keyOf = (vnode) => vnode.key ?? null;

// Places in a list, in order, taken one at a time from the first.
class Places {
	constructor() {
		this.all = [];
		this.next = 0;
	}
	add(at) {
		this.all.push(at);
	}
	// The first not taken yet, which is then taken; -1 when none is left. `taken` has the
	// places taken through other Places: the same place may be in two.
	take(taken) {
		while (this.next < this.all.length) {
			const at = this.all[this.next];
			this.next += 1;
			if (!taken.has(at)) {
				taken.add(at);
				return at;
			}
		}
		return -1;
	}
}

const placesIn = (map, key) => {
	if (!map.has(key)) map.set(key, new Places());
	return map.get(key);
};

// The children of a list, to be taken by whoever reuses them, one at a time. Looking through
// the list for each of its children would take the square of its length: it notes first where
// each is, by the very vnode it is and by its kind and key, and then finds each without looking.
class Reusable {
	constructor(children) {
		this.taken = new Set();
		this.same = new Map(); // vnode -> where it is
		this.alike = new Map(); // kind -> key -> where those are
		children.forEach((child, at) => {
			placesIn(this.same, child).add(at);
			if (!this.alike.has(child.kind)) this.alike.set(child.kind, new Map());
			placesIn(this.alike.get(child.kind), keyOf(child)).add(at);
		});
	}
	// Where the very vnode is; -1 when it isn't there, or is taken.
	takeSame(vnode) {
		return this.same.get(vnode)?.take(this.taken) ?? -1;
	}
	// Where the first of its kind and key is; -1 when none is left.
	takeAlike(vnode) {
		return this.alike.get(vnode.kind)?.get(keyOf(vnode))?.take(this.taken) ?? -1;
	}
}

// For each new vnode, where in oldChildren the one it reuses is; -1 when it reuses none. An
// old vnode that is the very vnode asked for is taken first, by whoever asks for it.
const pair = (oldChildren, newChildren) => {
	const reusable = new Reusable(oldChildren);
	const same = newChildren.map((newChild) => reusable.takeSame(newChild));
	return newChildren.map((newChild, i) =>
		same[i] !== -1 ? same[i] : reusable.takeAlike(newChild),
	);
};

// The DOM nodes of each of the children, given those of all of them, in order.
const split = (domNodes, children) => {
	let at = 0;
	return children.map((child) => {
		const own = domNodes.slice(at, at + child.domCount);
		at += child.domCount;
		return own;
	});
};

// domNodes are the DOM nodes of oldChildren. Returns those of newChildren, in order.
const reconcile = (document, domNodes, oldChildren, newChildren) => {
	const oldNodes = split(domNodes, oldChildren);
	const reused = pair(oldChildren, newChildren);
	const isReused = new Set(reused);
	oldNodes.forEach((nodes, at) => {
		if (!isReused.has(at)) for (const dom of nodes) dom.remove();
	});
	return newChildren.flatMap((newChild, i) => {
		const at = reused[i];
		if (at === -1) return newChild.create(document);
		// The very vnode: what it describes is there.
		if (oldChildren[at] === newChild) return oldNodes[at];
		return newChild.patch(document, oldNodes[at], oldChildren[at]);
	});
};

const putBefore = (parent, dom, ref) => {
	if (typeof parent.moveBefore === "function" && dom.isConnected && parent.isConnected)
		parent.moveBefore(dom, ref);
	else parent.insertBefore(dom, ref);
};

const place = (parent, domNodes) => {
	let cursor = parent.firstChild;
	for (const dom of domNodes) {
		if (dom === cursor) cursor = cursor.nextSibling;
		else putBefore(parent, dom, cursor);
	}
};

export const morph = (document, container, oldChildren, newChildren) => {
	place(container, reconcile(document, [...container.childNodes], oldChildren, newChildren));
};
