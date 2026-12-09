import assert from "node:assert/strict";
import { test } from "node:test";
// biome-ignore lint/correctness/noUnresolvedImports: jsdom uses conditional exports that Node resolves.
import { JSDOM } from "jsdom";
import { morph, mount, VComment, VElement, VFragment, VText } from "../src/target/vdom.js";

const SVG = "http://www.w3.org/2000/svg";
const makeDocument = () => new JSDOM("<body></body>").window.document;
const makeContainer = (document = makeDocument()) =>
	document.body.appendChild(document.createElement("div"));

const el = (tag, attrs = {}, children = [], key = null) =>
	new VElement(tag, null, attrs, children, key);
const text = (value) => new VText(value);

// What a container holds, node by node: innerHTML alone would not tell two text nodes from one.
const describe = (dom) => {
	if (dom.nodeType === 3) return `"${dom.data}"`;
	if (dom.nodeType === 8) return `<!--${dom.data}-->`;
	const attrs = [...dom.attributes].map((attr) => `${attr.name}=${attr.value}`).sort();
	const props = "value" in dom ? [`value:${dom.value}`, `checked:${dom.checked}`] : [];
	return `<${dom.namespaceURI === SVG ? "svg:" : ""}${dom.localName} ${[...attrs, ...props].join(" ")}>[${[...dom.childNodes].map(describe).join(",")}]`;
};
const describeAll = (container) => [...container.childNodes].map(describe).join(",");

// The one thing a virtual DOM must guarantee: after morph(old, new), the DOM is what mount(new)
// gives. make() returns a new tree of vnodes each time it is called.
const assertMorphs = (makeOld, makeNew) => {
	const document = makeDocument();
	const morphed = makeContainer(document);
	const oldChildren = makeOld();
	mount(document, morphed, oldChildren);
	morph(document, morphed, oldChildren, makeNew());
	const mounted = makeContainer(document);
	mount(document, mounted, makeNew());
	assert.equal(describeAll(morphed), describeAll(mounted));
};

test("mount builds elements, text, comments, attrs and namespaces", () => {
	const container = makeContainer();
	mount(container.ownerDocument, container, [
		el("p", { class: "a", hidden: true, title: null, open: false }, [
			text("hi"),
			new VComment("note"),
		]),
		new VElement("svg", SVG, { viewBox: "0 0 1 1" }, [new VElement("circle", SVG, { r: 1 }, [])]),
	]);
	assert.equal(
		container.innerHTML,
		'<p class="a" hidden="">hi<!--note--></p><svg viewBox="0 0 1 1"><circle r="1"></circle></svg>',
	);
	assert.equal(container.querySelector("circle").namespaceURI, SVG);
});

test("mount replaces what the container held", () => {
	const container = makeContainer();
	container.innerHTML = "<b>old</b>";
	mount(container.ownerDocument, container, [text("new")]);
	assert.equal(container.innerHTML, "new");
});

test("value and checked are properties", () => {
	const container = makeContainer();
	const document = container.ownerDocument;
	const first = [el("input", { value: "a" }), el("input", { type: "checkbox", checked: true })];
	mount(document, container, first);
	const [input, box] = container.children;
	assert.equal(input.value, "a");
	assert.equal(input.hasAttribute("value"), false);
	assert.equal(box.checked, true);
	// The user types and clicks; the next vnodes say what the state says.
	input.value = "typed";
	box.checked = false;
	morph(document, container, first, [
		el("input", { value: "a" }),
		el("input", { type: "checkbox", checked: true }),
	]);
	assert.equal(input.value, "a");
	assert.equal(box.checked, true);
});

test("a fragment's children sit among its siblings", () => {
	const container = makeContainer();
	const fragment = new VFragment([new VComment("open"), el("li"), new VComment("close")]);
	mount(container.ownerDocument, container, [el("b"), fragment, el("i")]);
	assert.equal(container.innerHTML, "<b></b><!--open--><li></li><!--close--><i></i>");
	assert.equal(fragment.domCount, 3);
	assert.equal(new VFragment([fragment, el("b"), new VFragment([])]).domCount, 4);
});

test("morph gives what mount would, case by case", () => {
	const cases = [
		[() => [text("a")], () => [text("b")]],
		[() => [el("p", { a: 1, b: 2 })], () => [el("p", { b: 3, c: 4 })]],
		[() => [el("p", { hidden: true })], () => [el("p", { hidden: false })]],
		[() => [el("p")], () => [el("div")]],
		[() => [el("p"), el("p")], () => []],
		[() => [], () => [el("p"), text("x")]],
		[
			() => [el("ul", {}, [el("li", {}, [text("1")]), el("li", {}, [text("2")])])],
			() => [el("ul", {}, [el("li", {}, [text("2")])])],
		],
		[
			() => [el("a", {}, [], "x"), el("a", {}, [], "y")],
			() => [el("a", {}, [], "y"), el("a", {}, [], "x")],
		],
		[() => [text("a"), el("p"), new VComment("c")], () => [new VComment("c"), text("a"), el("p")]],
		[
			() => [
				new VFragment([el("li", {}, [text("a")])], 1),
				new VFragment([el("li", {}, [text("b")])], 2),
			],
			() => [
				new VFragment([el("li", {}, [text("b")])], 2),
				new VFragment([el("li", {}, [text("c")])], 3),
			],
		],
		[
			() => [el("div", {}, [new VFragment([text("a"), new VFragment([el("b")])]), el("i")])],
			() => [
				el("div", {}, [el("i"), new VFragment([new VFragment([el("b"), el("b")]), text("z")])]),
			],
		],
		[() => [new VElement("g", SVG, {}, [])], () => [el("g")]],
	];
	for (const [makeOld, makeNew] of cases) {
		assertMorphs(makeOld, makeNew);
		assertMorphs(makeNew, makeOld);
		assertMorphs(makeOld, makeOld);
	}
});

// A small seeded generator of trees: the same seed gives the same tree, built anew.
const randomChildren = (seed) => {
	let state = seed;
	const next = (n) => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state % n;
	};
	const children = (depth) => {
		const list = [];
		const count = next(4);
		for (let i = 0; i < count; i++) list.push(vnode(depth));
		return list;
	};
	const key = () => (next(3) === 0 ? next(4) : null);
	const vnode = (depth) => {
		const kind = next(depth > 2 ? 2 : 6);
		if (kind === 0) return text(["a", "b", ""][next(3)]);
		if (kind === 1) return new VComment(["x", "y"][next(2)]);
		if (kind === 2) return new VFragment(children(depth + 1), key());
		const attrs = {};
		if (next(2) === 0) attrs.class = ["p", "q"][next(2)];
		if (next(3) === 0) attrs.hidden = next(2) === 0;
		return el(["div", "span", "p"][next(3)], attrs, children(depth + 1), key());
	};
	return children(0);
};

test("morph gives what mount would, for random pairs of trees", () => {
	for (let seed = 1; seed <= 300; seed++)
		assertMorphs(
			() => randomChildren(seed),
			() => randomChildren(seed + 1000),
		);
});

test("morphing several times in a row keeps working", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	let current = randomChildren(1);
	mount(document, container, current);
	for (let seed = 2; seed <= 60; seed++) {
		const next = randomChildren(seed);
		morph(document, container, current, next);
		current = next;
		const mounted = makeContainer(document);
		mount(document, mounted, randomChildren(seed));
		assert.equal(describeAll(container), describeAll(mounted), `seed ${seed}`);
	}
});

test("what didn't change is the same node after", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const make = (count) => [
		el("section", {}, [el("h1", {}, [text("Title")]), el("p", {}, [text(count)])]),
	];
	const first = make(1);
	mount(document, container, first);
	const section = container.firstChild;
	const [h1, p] = section.children;
	const countText = p.firstChild;
	morph(document, container, first, make(2));
	assert.equal(container.firstChild, section);
	assert.equal(section.children[0], h1);
	assert.equal(section.children[1], p);
	assert.equal(p.firstChild, countText);
	assert.equal(countText.data, "2");
});

test("a keyed item keeps its node when siblings before it come and go", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const item = (key) => new VFragment([el("li", {}, [text(key)])], key);
	const first = [item("a"), item("b"), item("c")];
	mount(document, container, first);
	const [, b, c] = container.children;
	const second = [item("b"), item("c")];
	morph(document, container, first, second);
	assert.deepEqual([...container.children], [b, c]);
	const third = [item("z"), item("c"), item("b")];
	morph(document, container, second, third);
	assert.equal(container.children[1], c);
	assert.equal(container.children[2], b);
	assert.equal(container.textContent, "zcb");
});

test("without keys, items pair in order", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const first = [el("li", {}, [text("a")]), el("li", {}, [text("b")])];
	mount(document, container, first);
	const [liA] = container.children;
	morph(document, container, first, [el("li", {}, [text("b")])]);
	// The first li was reused for what is now first: its text changed, the node didn't.
	assert.equal(container.children[0], liA);
	assert.equal(container.textContent, "b");
});

test("an input keeps focus and what was typed, as things change around it", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const make = (value, extra) => [
		el("div", {}, [
			...(extra ? [el("p", {}, [text("new above")])] : []),
			el("input", { value }, [], "field"),
			el("span", {}, [text(value)]),
		]),
	];
	const first = make("", false);
	mount(document, container, first);
	const input = container.querySelector("input");
	input.focus();
	input.value = "typed";
	const second = make("typed", true);
	morph(document, container, first, second);
	assert.equal(container.querySelector("input"), input);
	assert.equal(document.activeElement, input);
	assert.equal(input.value, "typed");
	assert.equal(container.querySelector("span").textContent, "typed");
	assert.equal(container.firstChild.firstChild.localName, "p");
});

// moveBefore, as a browser that has it would: a move. jsdom has none, so this one records the
// nodes it was asked to move and inserts them.
const withMoveBefore = (document) => {
	const moved = [];
	document.defaultView.Element.prototype.moveBefore = function (node, ref) {
		if (!node.isConnected || !this.isConnected) throw new Error("moveBefore moves within the page");
		moved.push(node);
		this.insertBefore(node, ref);
	};
	return moved;
};

test("a node already on the page is moved with moveBefore, where there is one", () => {
	const document = makeDocument();
	const moved = withMoveBefore(document);
	const container = makeContainer(document);
	const row = (key) => new VFragment([el("li", {}, [text(key)])], key);
	const old = [row("a"), row("b"), row("c")];
	mount(document, container, old);
	const b = container.childNodes[1];
	// b swapped with a, and a new d: b is moved, d is inserted.
	const next = [row("b"), row("a"), row("c"), row("d")];
	morph(document, container, old, next);
	assert.deepEqual(moved, [b]);
	assert.equal(container.childNodes[0], b);
	assert.equal(container.textContent, "bacd");
});

test("in a container not on the page, moveBefore isn't used", () => {
	const document = makeDocument();
	const moved = withMoveBefore(document);
	const container = document.createElement("div");
	const old = [el("i", {}, [], "x"), el("b", {}, [], "y")];
	mount(document, container, old);
	morph(document, container, old, [el("b", {}, [], "y"), el("i", {}, [], "x")]);
	assert.deepEqual(moved, []);
	assert.equal(container.innerHTML, "<b></b><i></i>");
});

test("an attr is set as a property where the element has one of its name", () => {
	const container = makeContainer();
	const document = container.ownerDocument;
	const make = (on) => [
		el("input", { type: "checkbox", indeterminate: on, disabled: on, maxLength: 5 }),
		el("label", { className: on ? "big" : null, htmlFor: on ? "name" : null }),
	];
	const first = make(true);
	mount(document, container, first);
	const [input, label] = container.children;
	assert.equal(input.indeterminate, true);
	assert.equal(input.disabled, true);
	assert.equal(input.maxLength, 5);
	assert.equal(label.getAttribute("class"), "big");
	assert.equal(label.getAttribute("for"), "name");
	// Off, the property goes back to nothing and its attribute goes, by the attribute's name.
	morph(document, container, first, make(false));
	assert.equal(input.indeterminate, false);
	assert.equal(input.disabled, false);
	assert.equal(input.hasAttribute("disabled"), false);
	assert.equal(label.hasAttribute("class"), false);
	assert.equal(label.hasAttribute("for"), false);
});

// A property may read what was never set: a default when its attribute is missing, the text of
// an option, a clamped number. Reading the same is not having it.
test("a property that already reads what is wanted is still written", () => {
	const container = makeContainer();
	const document = container.ownerDocument;
	const make = (value, alt, max) => [
		el("progress", { value, max }),
		el("meter", { value }),
		el("li", { value }),
		el("img", { alt }),
		el("select", {}, [el("option", { value: "Plain" }, [text("Plain")])]),
	];
	const first = make(0, "", 1);
	mount(document, container, first);
	const [progress, meter, li, img, select] = container.children;
	const option = select.firstChild;
	// Without its value a progress is indeterminate; without alt an img is not decorative.
	assert.equal(progress.getAttribute("value"), "0");
	assert.equal(progress.position, 0);
	assert.equal(meter.getAttribute("value"), "0");
	assert.equal(li.getAttribute("value"), "0");
	assert.equal(img.getAttribute("alt"), "");
	assert.equal(option.getAttribute("value"), "Plain");
	// Its value stays when its text changes: it was set, not read from the text.
	option.firstChild.data = "Other";
	assert.equal(option.value, "Plain");
	// 5 clamped to max reads 1; then 1 is wanted, and when max lets 5 be, it is still 1.
	const steps = [first, make(5, "", 1), make(1, "", 1), make(1, "", 10)];
	for (let i = 1; i < steps.length; i++) morph(document, container, steps[i - 1], steps[i]);
	assert.equal(progress.value, 1);
	// Off, the attribute goes: indeterminate again.
	morph(document, container, steps.at(-1), make(null, null, 10));
	assert.equal(progress.hasAttribute("value"), false);
	assert.equal(progress.position, -1);
	assert.equal(img.hasAttribute("alt"), false);
});

test("some names stay attributes, as do all of an element outside HTML", () => {
	const container = makeContainer();
	mount(container.ownerDocument, container, [
		el("a", {
			href: "#/x",
			role: "button",
			"data-open": false,
			"aria-pressed": false,
			"aria-expanded": true,
			hidden: false,
		}),
		el("img", { width: 10 }),
		new VElement("svg", SVG, { class: "icon", id: "s" }, []),
	]);
	assert.equal(
		container.innerHTML,
		'<a href="#/x" role="button" data-open="false" aria-pressed="false" aria-expanded="true"></a><img width="10"><svg class="icon" id="s"></svg>',
	);
});

// A vnode holds no DOM: the very same one may be in the old list and in the new, and in two
// places of one list.

// Every vnode in a list and inside it, to pick some to use again.
const allVnodes = (children) =>
	children.flatMap((child) => [child, ...allVnodes(child.children ?? [])]);

// The tree of a seed, with some of its vnodes replaced by vnodes taken from another tree.
const withSome = (seed, taken) => {
	let state = seed;
	const next = (n) => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state % n;
	};
	const mix = (children) =>
		children.flatMap((child) => {
			if (taken.length > 0 && next(3) === 0) return [taken[next(taken.length)]];
			if (child instanceof VElement)
				return [new VElement(child.tag, child.ns, child.attrs, mix(child.children), child.key)];
			if (child instanceof VFragment) return [new VFragment(mix(child.children), child.key)];
			return [child];
		});
	return mix(randomChildren(seed));
};

test("morph gives what mount would, when the new trees hold vnodes of the old ones", () => {
	const document = makeDocument();
	for (let seed = 1; seed <= 300; seed++) {
		const container = makeContainer(document);
		const oldChildren = randomChildren(seed);
		mount(document, container, oldChildren);
		const newChildren = withSome(seed + 1000, allVnodes(oldChildren));
		morph(document, container, oldChildren, newChildren);
		const mounted = makeContainer(document);
		mount(document, mounted, newChildren);
		assert.equal(describeAll(container), describeAll(mounted), `seed ${seed}`);
		// And once more, onto vnodes that are partly its own.
		const third = withSome(seed + 2000, allVnodes(newChildren));
		morph(document, container, newChildren, third);
		mount(document, mounted, third);
		assert.equal(describeAll(container), describeAll(mounted), `seed ${seed}, again`);
	}
});

test("the very same vnode in the new list keeps its DOM, untouched", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const kept = el("section", {}, [el("input", { value: "a" }), text("kept")]);
	const first = [el("p", {}, [text("1")]), kept];
	mount(document, container, first);
	const section = container.children[1];
	const input = section.firstChild;
	input.focus();
	input.value = "typed";
	// What was before it is gone, and something new comes after: it is not moved.
	const second = [kept, el("div", {}, [text("2")])];
	morph(document, container, first, second);
	assert.equal(container.children[0], section);
	assert.equal(section.firstChild, input);
	// Not patched: what the user typed is still there, where a new vnode would say "a" again.
	assert.equal(input.value, "typed");
	assert.equal(document.activeElement, input);
	assert.equal(container.children[1].textContent, "2");
});

test("the same vnode moves among keyed siblings with its nodes", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const row = (key) => new VFragment([new VComment(key), el("li", {}, [text(key)])], key);
	const [a, b, c] = [row("a"), row("b"), row("c")];
	const first = [a, b, c];
	mount(document, container, first);
	const [liA, liB, liC] = container.children;
	morph(document, container, first, [c, a, row("d"), b]);
	assert.deepEqual([...container.children].slice(0, 2), [liC, liA]);
	assert.equal(container.children[3], liB);
	assert.equal(container.textContent, "cadb");
});

test("the same vnode twice in one list is two sets of nodes", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const item = el("li", {}, [text("x")]);
	const first = [item];
	mount(document, container, first);
	const li = container.firstChild;
	const second = [item, el("hr"), item];
	morph(document, container, first, second);
	assert.equal(container.innerHTML, "<li>x</li><hr><li>x</li>");
	assert.equal(container.firstChild, li);
	assert.notEqual(container.lastChild, li);
	const [, , last] = container.children;
	// Both are taken by the very vnode they were made from; the one between goes.
	morph(document, container, second, [item, item]);
	assert.deepEqual([...container.children], [li, last]);
	morph(document, container, [item, item], [item]);
	assert.deepEqual([...container.children], [li]);
});

test("a fragment's nodes are found by counting those of what is before it", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const group = (key, ...texts) =>
		new VFragment(
			texts.map((value) => el("b", {}, [text(value)])),
			key,
		);
	const kept = group("kept", "k1", "k2");
	const first = [new VFragment([group("a", "a1"), kept, group("z", "z1")])];
	mount(document, container, first);
	const [, k1, k2, z1] = container.children;
	// What is before it grows, then goes: its own nodes are still the ones it had.
	const second = [new VFragment([group("a", "a1", "a2", "a3"), kept, group("z", "z1")])];
	morph(document, container, first, second);
	assert.equal(container.textContent, "a1a2a3k1k2z1");
	assert.deepEqual([...container.children].slice(3), [k1, k2, z1]);
	morph(document, container, second, [new VFragment([kept, group("z", "z2")])]);
	assert.equal(container.textContent, "k1k2z2");
	assert.deepEqual([...container.children], [k1, k2, z1]);
});

test("a vnode that is the very one asked for is taken before one that is only alike", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const kept = el("p", {}, [text("kept")]);
	const first = [el("p", {}, [text("other")]), kept];
	mount(document, container, first);
	const [other, own] = container.children;
	// A new p comes first: it takes the other p, not the one that is asked for after it.
	morph(document, container, first, [el("p", {}, [text("new")]), kept]);
	assert.deepEqual([...container.children], [other, own]);
	assert.equal(container.textContent, "newkept");
});

// Which old vnode each new one reuses, said the plain way: looking through the list. The
// very vnode first, then the first of its kind and key that nobody took.
const pairedByLooking = (oldChildren, newChildren) => {
	const taken = new Set();
	const take = (matches) => (newChild) => {
		const at = oldChildren.findIndex((old, i) => !taken.has(i) && matches(old, newChild));
		if (at !== -1) taken.add(at);
		return at;
	};
	const same = newChildren.map(take((old, child) => old === child));
	const takeAlike = take(
		(old, child) => old.tag === child.tag && (old.key ?? null) === (child.key ?? null),
	);
	return newChildren.map((child, i) => (same[i] !== -1 ? same[i] : takeAlike(child)));
};

test("each new vnode reuses the node that looking through the old list would give it", () => {
	const document = makeDocument();
	let state = 11;
	const next = (n) => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state % n;
	};
	const element = () =>
		el(["li", "p"][next(2)], {}, [], next(2) === 0 ? null : ["a", "b", "c", 1][next(4)]);
	const list = (old) =>
		Array.from({ length: next(40) }, () =>
			old.length > 0 && next(3) === 0 ? old[next(old.length)] : element(),
		);
	for (let round = 0; round < 400; round++) {
		const container = makeContainer(document);
		const oldChildren = list([]);
		mount(document, container, oldChildren);
		const oldNodes = [...container.children];
		const newChildren = list(oldChildren);
		morph(document, container, oldChildren, newChildren);
		const expected = pairedByLooking(oldChildren, newChildren);
		const got = [...container.children].map((node) => oldNodes.indexOf(node));
		assert.deepEqual(got, expected, `round ${round}`);
	}
});

test("a long list is paired without looking through it for each of its items", () => {
	const document = makeDocument();
	const container = makeContainer(document);
	const row = (key) => new VFragment([el("li", {}, [text(key)])], key);
	const rows = (count) => Array.from({ length: count }, (_, key) => row(key));
	const first = rows(20000);
	mount(document, container, first);
	const second = rows(20000).reverse();
	const start = performance.now();
	morph(document, container, first, second);
	// Looking through 20000 for each of 20000 is 400 million looks: tens of seconds.
	assert.ok(performance.now() - start < 5000);
	assert.equal(container.firstChild.textContent, "19999");
});
