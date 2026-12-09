// What an example says, and what a page that shows it does with it. An example is a module
// whose default export is what `app()` takes, except where:
//
//   export default { root: counterSpec.make(), specs: [counterSpec], book: counterBook };
//
// The place is the page's to give. `book` is the stories about it, when it has any, and
// `styles` the text of a stylesheet for where it is shown. What a page shows of it is one of
// its stories, as its acts leave it, and the `root` when it has none: a `root` is what `app()`
// starts with, and what an example with stories may leave out.
import { ComponentScope } from "../component.js";
import { Tree } from "../extra/environment.js";
import { lint } from "../extra/lint.js";
import { carry, Fitting, FittingPlain, isUnknown, specOfRef } from "../extra/sync-versions.js";
import { TextTarget } from "../extra/to-html.js";
import { app } from "../porcelain/app.js";
import { defineViews } from "../porcelain/component.js";
import { infoOf, isRecord } from "../record.js";

// What is shown of an example that has no stories is called this.
export const APP_TITLE = "App";

// A scope with each spec by its name: where a component made in no scope is found, so that it
// can be written down and made again. Of two of the same name the first is the one found.
const scopeOf = (specs) => {
	const scope = new ComponentScope("example");
	for (const spec of specs)
		if (scope.find("components", spec.name) === null) scope.registerComponent(spec);
	return scope;
};

// A component made in no scope that finds it is written down by its name among the example's
// specs (`loose`), which an example's are made as: `counterSpec.make()`.
class CarryPlain extends FittingPlain {
	constructor(loose) {
		super("none");
		this.loose = loose;
	}
	project(value, path = []) {
		if (!isRecord(value) || isUnknown(value)) return super.project(value, path);
		const { spec, scope } = infoOf(value);
		const ref = (scope?.refFor?.(spec) ?? null) === null ? this.loose.refFor(spec) : null;
		// One with a ref of its own, and one with none anywhere, which throws saying so.
		if (ref === null) return super.project(value, path);
		const plain = { $: ref };
		for (const field of this.fieldsOf(spec))
			plain[field] = this.project(value[field], [...path, field]);
		return plain;
	}
}
// And is found by that name where the scope it is made again in has none of it.
class CarryFitting extends Fitting {
	constructor(scope, plain, loose) {
		super(scope, plain);
		this.loose = loose;
	}
	find(ref) {
		return super.find(ref) ?? specOfRef(this.loose, ref);
	}
}

const pathSaid = (path) => (path.length === 0 ? "The root" : path.join("."));
// What carrying did to what didn't fit, a line each.
const changesSaid = ({ added, reset, dropped, unknown }) => [
	...added.map((path) => `${pathSaid(path)} is new: it starts at its default`),
	...dropped.map((path) => `${pathSaid(path)} is gone`),
	...reset.map(
		({ path, before, after }) =>
			`${pathSaid(path)} was ${JSON.stringify(before)}, which it can't be now: it is ${JSON.stringify(after)}`,
	),
	...unknown.map(({ path, ref }) => `${pathSaid(path)} was a ${ref}, which is no component now`),
];

export class Example {
	constructor({ root = null, specs = [], views = null, book = null, styles = "", ...hostOptions }) {
		this.root = root;
		this.specs = specs;
		this.views = views; // What gives a target the views of specs written without them.
		this.book = book;
		this.styles = styles;
		this.hostOptions = hostOptions; // What is left is the host's: `on`, `wait`, `budget`.
		this.scope = scopeOf(specs);
		this.runs = new Map(); // Each story that was run, to its run.
	}
	get stories() {
		return this.book?.stories ?? [];
	}
	// What can be shown of it, by name: each story, or the root alone when it has none.
	get titles() {
		return this.stories.length > 0 ? this.stories.map((story) => story.title) : [APP_TITLE];
	}
	storyOf(title) {
		return this.stories.find((story) => story.title === title) ?? null;
	}
	// What a title starts with: where its story's acts leave what it makes, or the root. A story
	// that fails is left where it failed.
	make(title = this.titles[0]) {
		const story = this.storyOf(title);
		if (story !== null) return this.runOf(story).driver.host.root;
		if (this.root === null || title !== APP_TITLE) throw new Error(`No story named ${title}`);
		return this.root;
	}
	// What a title is shown from: { root, changes }. `from` is where it was left, `{ root,
	// example }`, by this example or by the one the source said before an edit. This one's is
	// taken as it is. Another's is carried to these components (extra/sync-versions' carry), and
	// `changes` says what didn't fit, a line each. What can't be made again is started again,
	// and why is the one line.
	start(title = this.titles[0], from = null) {
		if (from === null) return { root: this.make(title), changes: [] };
		if (from.example === this) return { root: from.root, changes: [] };
		const made = this.make(title);
		try {
			const [was, is] = [infoOf(from.root).specName, infoOf(made).specName];
			if (was !== is) throw new Error(`it was a ${was}, and starts as a ${is} now`);
			const plain = new CarryPlain(from.example.scope);
			const scope = infoOf(made).scope?.root ?? this.scope;
			const { root, migration } = carry(
				from.root,
				scope,
				new CarryFitting(scope, plain, this.scope),
			);
			return { root, changes: changesSaid(migration) };
		} catch (error) {
			return {
				root: made,
				changes: [`Started again, as it couldn't be carried: ${error.message}`],
			};
		}
	}
	// A title's app, shown in a place (bench/app-element): from `root` when one is given,
	// and from what the title makes when not. Its book's `on` is the host's too.
	show(place, { title = this.titles[0], root = this.make(title) } = {}) {
		const { specs, views, hostOptions } = this;
		const story = this.storyOf(title);
		const on = { ...hostOptions.on, ...story?.book?.names?.on };
		if (this.styles !== "") place.addStyles(this.styles);
		return place.show(app({ ...hostOptions, on, root, specs, views, container: place.container }));
	}
	// A target with the views the specs were written with for a page, which shows nothing a
	// page does: what the views are read from, and what a story is run on.
	target() {
		const target = defineViews(new TextTarget("dom"), this.specs);
		this.views?.(target);
		return target;
	}
	// What is wrong in its components and views, found without running them.
	lint() {
		return lint(this.target());
	}
	// A story of its book, run once: with the example's views, unless the book says what
	// shows it. What the run left waiting is given up.
	runOf(story) {
		if (!this.runs.has(story)) {
			const staged = this.book.names?.target ?? null;
			const run = story.run(staged === null ? { environment: new Tree(() => this.target()) } : {});
			run.driver.stop();
			this.runs.set(story, run);
		}
		return this.runs.get(story);
	}
	// Each story of its book, run.
	runStories() {
		return this.stories.map((story) => this.runOf(story));
	}
}

// The example a module says. One that says none throws, and says how one is said.
export const exampleOf = (module) => {
	const said = module?.default;
	const isSaid = said !== null && typeof said === "object";
	if (!isSaid || (said.root === undefined && !(said.book?.stories?.length > 0)))
		throw new Error("The module says no example: export default { root, specs }");
	return new Example(said);
};
