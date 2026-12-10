import { PathNode } from "./node.js";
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
}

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
}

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
