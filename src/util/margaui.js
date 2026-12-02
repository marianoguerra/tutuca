import { If } from "../view.js";
import { Among, Walker, walkViews } from "./walk.js";

// Whether an attr holds class names, under the name the page or the DOM has for it.
export const isClassAttr = (name) => name === "class" || name === "className";

export class ClassNames extends Walker {
	constructor(classNames = new Set()) {
		super();
		this.classNames = classNames;
		this.dynamic = [];
		this.inClass = false;
	}
	within(inClass, part) {
		const outer = this.inClass;
		this.inClass = inClass;
		this.visit(part);
		this.inClass = outer;
	}
	attr(_element, name, value) {
		this.within(isClassAttr(name), value);
	}
	event(_element, _type, value) {
		this.within(false, value);
	}
	child(_element, child) {
		this.within(false, child);
	}
	constant(value) {
		if (!this.inClass || typeof value !== "string") return;
		for (const className of value.split(/\s+/))
			if (className !== "") this.classNames.add(className);
	}
	viewExpression(viewExpression) {
		if (!this.inClass) super.viewExpression(viewExpression);
		else if (viewExpression instanceof If) {
			// The test picks a class, it isn't one.
			this.within(false, viewExpression.test);
			this.visit(viewExpression.whenTrue);
			this.visit(viewExpression.otherwise);
		} else if (viewExpression instanceof Among) {
			// What it reads isn't a class; what it says it may give are.
			this.within(false, viewExpression.source);
			for (const value of viewExpression.values) this.visit(value);
		} else this.dynamic.push(viewExpression);
	}
}

// A walker that starts with the names said apart from any view.
const walkerWith = (extra) => {
	const walker = new ClassNames();
	for (const names of extra) walker.within(true, names);
	return walker;
};

export const classNamesOf = (target, extra = []) => {
	const walker = walkerWith(extra);
	walkViews(target, walker);
	return [...walker.classNames];
};

export class MargauiStyles {
	constructor(compile, style, { extra = [], later = (run) => queueMicrotask(run) } = {}) {
		this.compile = compile;
		this.style = style;
		// Called with run each time there are names the style hasn't the css for. run may be
		// called once for many of those (a debounce), or more than once: it compiles only once.
		this.later = later;
		// The names it has: extra's to start with, then those of each view defined.
		this.classNames = walkerWith(extra).classNames;
		this.css = "";
		this.isCompiled = false;
		this.waiting = null; // What ready resolves and rejects, while there are names to compile.
		this.compiled = Promise.resolve(); // The last compile: one is written after the other.
		// Resolves once the style has the css for every name there is now.
		this.ready = Promise.resolve();
	}
	// Adds the names of views; whether there were new ones.
	take(views) {
		const before = this.classNames.size;
		const walker = new ClassNames(this.classNames);
		for (const view of Object.values(views)) walker.visit(view);
		return this.classNames.size !== before;
	}
	// The views the target has, and each it is given later. Stops when what it returns is called.
	watch(target) {
		let isNew = !this.isCompiled;
		for (const views of target.views.values()) isNew = this.take(views) || isNew;
		if (isNew) this.request();
		return target.onDefine((_spec, views) => {
			if (this.take(views)) this.request();
		});
	}
	request() {
		if (this.waiting === null)
			this.ready = new Promise((resolve, reject) => {
				this.waiting = { resolve, reject };
			});
		this.later(() => this.run());
	}
	run() {
		if (this.waiting === null) return;
		const { resolve, reject } = this.waiting;
		this.waiting = null;
		const classNames = [...this.classNames];
		const written = this.compiled.then(async () => {
			const css = await this.compile(classNames);
			this.css = css;
			this.style.textContent = css;
			this.isCompiled = true;
		});
		written.then(resolve, reject);
		this.compiled = written.catch(() => {});
	}
}
