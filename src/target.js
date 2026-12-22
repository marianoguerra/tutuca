import { Element, PathNode, Text } from "./node.js";
import { Path } from "./path.js";
import { providedAlong } from "./provide.js";
import { infoOf } from "./record.js";
import {
	evalNodes,
	evalPart,
	evalView,
	sourceEntries,
	ViewContext,
	ViewExpression,
} from "./view.js";

export class Inherited {
	constructor(viewStack = [], provided = {}) {
		this.viewStack = viewStack;
		this.provided = provided;
	}
	pushView(viewName) {
		return new Inherited([viewName, ...this.viewStack], this.provided);
	}
	below(it, steps) {
		const provided = providedAlong(this.provided, it, steps);
		return provided === this.provided ? this : new Inherited(this.viewStack, provided);
	}
	lookupProvided(name) {
		return Object.hasOwn(this.provided, name) ? { value: this.provided[name] } : null;
	}
}

export class TargetViewContext extends ViewContext {
	constructor(it, locals, target, inherited = new Inherited()) {
		super(it, locals);
		this.target = target;
		this.inherited = inherited;
	}
	copy({ locals = this.locals, inherited = this.inherited }) {
		return new TargetViewContext(this.it, locals, this.target, inherited);
	}
	withLocals(locals) {
		return this.copy({ locals: { ...this.locals, ...locals } });
	}
	pushView(viewName) {
		return this.copy({ inherited: this.inherited.pushView(viewName) });
	}
	loopFor(loopName) {
		return infoOf(this.it).spec.loopFor(loopName);
	}
	localsFor(localsName) {
		return infoOf(this.it).spec.localsFor(localsName)(this.it);
	}
	lookupProvided(name) {
		return this.inherited.lookupProvided(name);
	}
}

// What a target asks for a component's tree. This one keeps nothing: it has it made each time.
export class TreeCache {
	treeOf(_instance, _view, inherited, evaluate) {
		return evaluate(inherited);
	}
	// Forgets the trees it keeps: a view was defined, and they may be made by the one before.
	clear() {}
}

// What is being dragged: the component at a path, as it was shown, and as what (its dragtype,
// null when it says none). Every target that drags makes one: `target.dragOf`.
export class Drag {
	constructor(path, type, value) {
		this.path = path;
		this.type = type;
		this.value = value;
		Object.freeze(this);
	}
}

// The attrs a target reads itself, and shows as no property of what it makes: which element it
// is among those beside it (`key`), whether it takes the focus (`focused`), and whether it can be
// dragged, and as what (`draggable`, `dragtype`). A target that shows some of them as they are
// (a page's `draggable`) leaves those out.
export const TARGET_ATTRS = new Set(["key", "focused", "draggable", "dragtype"]);

export class Target {
	constructor(name) {
		this.name = name;
		// The namespace of the elements its views are made of: null for HTML's. Whoever writes
		// views short (porcelain) writes them in the tags of it.
		this.ns = null;
		this.views = new Map();
		this.cache = new TreeCache(); // Set by whoever wants trees kept (extra/tree-cache).
		this.tree = null;
		this.renderedRoot = undefined;
		// Called with (path, message) when something that happened on the target became a
		// message. Whoever joins the target to a host sets it.
		this.onMessage = null;
		this.defineCallbacks = new Set();
	}
	define(spec, views) {
		this.views.set(spec, views);
		this.cache.clear();
		for (const callback of [...this.defineCallbacks]) callback(spec, views);
	}
	// Called with (spec, views) after each define, the first ones and those defined later alike.
	onDefine(callback) {
		this.defineCallbacks.add(callback);
		return () => {
			this.defineCallbacks.delete(callback);
		};
	}
	viewOf(instance, viewName = null, viewStack = []) {
		const info = infoOf(instance);
		const views = this.views.get(info.spec) ?? {};
		const candidates = viewName === null ? [...viewStack, "main"] : [viewName];
		for (const name of candidates) if (Object.hasOwn(views, name)) return views[name];
		throw new Error(`${info.specName} has no view named ${candidates.at(-1)} for ${this.name}`);
	}
	treeOf(instance, viewName = null, inherited = new Inherited()) {
		const view = this.viewOf(instance, viewName, inherited.viewStack);
		return this.cache.treeOf(instance, view, inherited, (inherited) =>
			evalView(view, new TargetViewContext(instance, {}, this, inherited)),
		);
	}
	render(root) {
		if (root === this.renderedRoot) return;
		// Said rendered only once it is shown: a render that throws is tried again.
		const tree = this.treeOf(root);
		this.display(tree);
		this.tree = tree;
		this.renderedRoot = root;
	}
	emit(path, message) {
		if (this.onMessage !== null) this.onMessage(path, message);
	}
	display(_tree) {
		throw new Error(`${this.constructor.name} doesn't say how it displays a tree`);
	}
	// What is dragged when an element of the component at a path is: that component, as it is
	// shown, and the dragtype the element says (null when it says none).
	dragOf(path, dragtype = null) {
		return new Drag(path, dragtype ?? null, path.getIn(this.renderedRoot));
	}
	// Stops listening to what it shows: nothing that happens there is a message any more. This
	// one listens to nothing; a target that does says how it stops.
	detach() {}
}

// Joins a host and a target, as every app does: the target shows the host's root now and after
// each turn, and what happens on it arrives at the host. Gives `stop()`: the host stops, and the
// target shows nothing more of it and tells it nothing.
export const join = (host, target) => {
	target.onMessage = (path, message) => host.arrive(path, message);
	const forget = host.afterTurn((shown) => target.render(shown));
	target.render(host.root);
	return () => {
		forget();
		host.stop();
		target.onMessage = null;
		target.detach();
	};
};

// One element or text of a tree, as a target shows it: the component paths around it are
// gone, and it says what they said. `path` is the path of the component it is in; `identity` the
// id of the component it is the top of, null when it is inside an element of one; `id` where it
// is, the same from one display to the next while it is there: its key, or its place, in what
// holds it, after the ids of what holds it and of the components it is in. `within` is the ids of
// the components alone, whatever elements they are in: a target that knows its elements another
// way starts from it.
export class TreeItem {
	constructor(node, path, identity, id, within) {
		this.node = node;
		this.path = path;
		this.identity = identity;
		this.id = id;
		this.within = within;
	}
}

// The elements and texts of a tree's nodes, in order, as TreeItems: those of the components
// among them in their place. What is in an element is the target's to walk, with its item's
// path and id: `itemsOf(element.children, item.path, item.id)`.
export const itemsOf = (nodes, path = new Path(), id = "t", identity = null) => {
	// A component is known by its id, and what is none by where it was found. One shown twice
	// side by side is told apart by which of them it is.
	const seen = new Map();
	const nameOf = (pathNode) => {
		const name = String(pathNode.identity ?? new Path(pathNode.steps));
		const count = (seen.get(name) ?? 0) + 1;
		seen.set(name, count);
		return count === 1 ? name : `${name}~${count}`;
	};
	return nodes.flatMap((node, index) => {
		if (node instanceof PathNode)
			return itemsOf(
				node.children,
				path.concat(new Path(node.steps)),
				`${id}/${nameOf(node)}`,
				node.identity,
			);
		if (node instanceof Element) {
			const { key } = node.attrs;
			const place = key === undefined || key === null ? index : `k${key}`;
			return [new TreeItem(node, path, identity, `${id}.${place}`, id)];
		}
		if (node instanceof Text) return [new TreeItem(node, path, identity, `${id}.${index}`, id)];
		throw new TypeError(`Not a node of a static tree: ${node}`);
	});
};

// The element of a tree that takes the focus: the first whose `focused` attr is true, or null.
export const focusedIn = (nodes) => {
	for (const node of nodes) {
		if (node instanceof Element && node.attrs.focused === true) return node;
		const children = node instanceof PathNode || node instanceof Element ? node.children : [];
		const inside = focusedIn(children);
		if (inside !== null) return inside;
	}
	return null;
};

const componentPathNode = (context, instance, steps, viewName) =>
	new PathNode(
		steps,
		[context.target.treeOf(instance, viewName, context.inherited.below(context.it, steps))],
		infoOf(instance).id,
	);

const placeOf = (context, source) => {
	if (typeof source.placeIn === "function") return source.placeIn(context);
	const path = source.resolve(context.it);
	return { value: path.getIn(context.it), steps: path.steps };
};

export class Render extends ViewExpression {
	constructor(source, viewName = null) {
		super();
		this.source = source;
		this.viewName = viewName;
	}
	parts() {
		return this.source instanceof ViewExpression ? [this.source] : [];
	}
	eval(context) {
		const { value, steps } = placeOf(context, this.source);
		return componentPathNode(context, value, steps, this.viewName);
	}
}

export class RenderEach extends ViewExpression {
	constructor(source, viewName = null) {
		super();
		this.source = source;
		this.viewName = viewName;
	}
	parts() {
		return this.source instanceof ViewExpression ? [this.source] : [];
	}
	eval(context) {
		return sourceEntries(context, this.source).map(({ value, step }) =>
			componentPathNode(context, value, [step], this.viewName),
		);
	}
}

export class RenderItem extends ViewExpression {
	constructor(viewName = null) {
		super();
		this.viewName = viewName;
	}
	eval(context) {
		if (!("value" in context.locals))
			throw new Error("No loop item here: RenderItem is for an Each");
		return componentPathNode(context, context.locals.value, [], this.viewName);
	}
}

export class PushView extends ViewExpression {
	constructor(viewName, child) {
		super();
		this.viewName = viewName;
		this.child = child;
	}
	parts() {
		return [this.viewName, this.child];
	}
	eval(context) {
		return evalNodes(this.child, context.pushView(evalPart(this.viewName, context)));
	}
}
