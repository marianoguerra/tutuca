// What is wrong in GTK views, found without GTK: each element's tag, attrs, signals, children
// and slots, checked against a manifest of the GTK they are for (manifest.js makes it, where
// GTK is). The views are read as they were defined, never shown or evaluated.
//   const issues = lintGtk(target, JSON.parse(readFileSync("gtk-manifest.json", "utf8")));
// Issues are tutuca's LintIssue, so they go with those of tutuca's lint(target).
import {
	Call,
	Each,
	Element,
	Field,
	If,
	Local,
	Property,
	Provided,
	Text,
	ViewExpression,
	Walker,
	WithLocals,
	walkViews,
} from "tutuca";
import { LintIssue } from "tutuca/lint";
import { GTK_NS } from "./dialect.js";
import { placementFor, TEXT_PROPERTIES } from "./placements.js";
import { TARGET_ATTRS, TARGET_EVENTS } from "./target.js";

// What, as a child, is text: the widget it is in says it.
const TEXT_EXPRESSIONS = [Field, Call, Property, Local, Provided];
const camel = (name) => name.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase());

// How far two names are: the edits from one to the other.
const distance = (a, b) => {
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const current = [i];
		for (let j = 1; j <= b.length; j++)
			current[j] = Math.min(
				previous[j] + 1,
				current[j - 1] + 1,
				previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
			);
		previous = current;
	}
	return previous[b.length];
};
// ": did you mean x?" when a name is near enough to one of those there are; "" otherwise.
const didYouMean = (name, names) => {
	let best = null;
	let bestDistance = Infinity;
	for (const candidate of names) {
		const d = distance(name.toLowerCase(), candidate.toLowerCase());
		if (d < bestDistance) [best, bestDistance] = [candidate, d];
	}
	return best !== null && bestDistance <= Math.max(2, Math.floor(name.length / 3))
		? `: did you mean ${best}?`
		: "";
};

// A manifest, read: for a tag, its types (its own first, then its parents', then each one's
// interfaces), and what they have.
export class GtkManifest {
	constructor(manifest) {
		this.manifest = manifest;
		this.widgets = new Set(manifest.widgets);
		this.chains = new Map();
	}
	hasTag(tag) {
		return this.widgets.has(tag);
	}
	typesOf(tag) {
		if (!this.chains.has(tag)) {
			const { types } = this.manifest;
			const names = [];
			for (let name = tag; name !== null && Object.hasOwn(types, name); name = types[name].parent)
				names.push(name);
			const interfaces = names.flatMap((name) => types[name].interfaces);
			this.chains.set(tag, [...names, ...new Set(interfaces)]);
		}
		return this.chains.get(tag);
	}
	property(tag, name) {
		for (const type of this.typesOf(tag)) {
			const found = this.manifest.types[type]?.properties[name];
			if (found !== undefined) return found;
		}
		return null;
	}
	propertyNames(tag) {
		return this.typesOf(tag).flatMap((type) =>
			Object.keys(this.manifest.types[type]?.properties ?? {}),
		);
	}
	signals(tag) {
		return this.typesOf(tag).flatMap((type) => this.manifest.types[type]?.signals ?? []);
	}
	placement(tag) {
		return placementFor(this.typesOf(tag), (name) => this.property(tag, name)?.kind === "widget");
	}
	textProperty(tag) {
		return TEXT_PROPERTIES.find((name) => this.property(tag, name)?.kind === "string") ?? null;
	}
}

// Whether a literal fits a property, and why not when it doesn't (null when it does).
const misfit = (property, value) => {
	const { kind, nicks } = property;
	if (kind === "boolean" && typeof value !== "boolean") return "is true or false";
	if (kind === "number" && typeof value !== "number") return "is a number";
	if (kind === "string" && typeof value !== "string") return "is a string";
	if ((kind === "enum" || kind === "flags") && nicks !== null && typeof value !== "number") {
		const given =
			kind === "flags" && typeof value === "string"
				? value.split(/\s+/).filter((nick) => nick !== "")
				: Array.isArray(value) && kind === "flags"
					? value
					: [value];
		const wrong = given.find((nick) => typeof nick !== "string" || !nicks.includes(nick));
		if (wrong !== undefined)
			return `is one of ${nicks.join(", ")}${typeof wrong === "string" ? didYouMean(wrong, nicks).replace(":", ",") : ""}`;
	}
	return null;
};

export class GtkLint extends Walker {
	constructor(target, manifest) {
		super();
		this.target = target;
		this.manifest = manifest instanceof GtkManifest ? manifest : new GtkManifest(manifest);
		this.issues = [];
		this.spec = null;
		this.viewName = null;
		// The GTK elements around what is walked, the nearest last; and whether it is walked as
		// a child of the nearest (where text is the widget's), rather than in an attr.
		this.parents = [];
		this.asChild = false;
	}
	run() {
		walkViews(this.target, this);
		return this.issues;
	}
	view(spec, viewName, view) {
		this.spec = spec;
		this.viewName = viewName;
		this.parents = [];
		this.asChild = false;
		this.visit(view);
	}
	report(code, message, node) {
		const where = this.parents.map((element) => element.tag);
		this.issues.push(
			new LintIssue("error", code, this.spec.name, this.viewName, where, message, node),
		);
	}

	element(element) {
		if (element.ns !== GTK_NS) {
			this.report(
				"gtk-dialect",
				`${element.tag} isn't of the gtk dialect: write GTK views with gtk.tags`,
				element,
			);
			return;
		}
		const { tag } = element;
		const parent = this.parents.at(-1) ?? null;
		if (!this.manifest.hasTag(tag)) {
			this.report(
				"gtk-unknown-tag",
				`${tag} is no widget of Gtk or Adw${didYouMean(tag, this.manifest.widgets)}`,
				element,
			);
			return;
		}
		if (parent !== null && this.asChild) this.lintPlace(parent, element);
		for (const [name, value] of Object.entries(element.attrs)) this.lintAttr(element, name, value);
		for (const type of Object.keys(element.events)) this.lintSignal(element, type);
		this.parents.push(element);
		const wasChild = this.asChild;
		this.asChild = true;
		for (const child of element.children) this.visit(child);
		this.asChild = wasChild;
		this.parents.pop();
		this.lintChildCount(element);
	}
	lintAttr(element, name, value) {
		if (TARGET_ATTRS.has(name)) return;
		const { tag } = element;
		const property = this.manifest.property(tag, name);
		if (property === null) {
			this.report(
				"gtk-unknown-property",
				`${tag} has no property ${name}${didYouMean(name, this.manifest.propertyNames(tag))}`,
				element,
			);
			return;
		}
		if (!property.writable) {
			this.report("gtk-read-only", `${tag}'s ${name} can't be written: it is only read`, element);
			return;
		}
		const isExpression = value instanceof ViewExpression;
		if (property.constructOnly && isExpression)
			this.report(
				"gtk-construct-only",
				`${tag}'s ${name} is set only as the widget is made: give it a value that doesn't change, or a key that changes with it`,
				element,
			);
		if (!isExpression && value !== null && value !== undefined) {
			const why = misfit(property, value);
			if (why !== null)
				this.report(
					"gtk-value",
					`${tag}'s ${name} ${why}, and it is given ${JSON.stringify(value)}`,
					element,
				);
		}
	}
	lintSignal(element, type) {
		const { tag } = element;
		if (TARGET_EVENTS.has(type)) return;
		if (type.startsWith("notify::")) {
			const name = camel(type.slice("notify::".length));
			if (this.manifest.property(tag, name) === null)
				this.report(
					"gtk-unknown-signal",
					`${tag} has no property ${type.slice("notify::".length)} to say the changes of`,
					element,
				);
			return;
		}
		const signals = this.manifest.signals(tag);
		if (!signals.includes(type))
			this.report(
				"gtk-unknown-signal",
				`${tag} has no signal ${type}${didYouMean(type, signals)}`,
				element,
			);
	}
	// A widget in its parent: the parent holds widgets, and in the slot it names.
	lintPlace(parent, element) {
		const placement = this.manifest.placement(parent.tag);
		const slot = element.attrs.slot;
		if (placement === null) {
			this.report(
				"gtk-children",
				`${parent.tag} holds no widgets, and it is given a ${element.tag}`,
				element,
			);
			return;
		}
		if (slot === undefined || slot === null) return;
		if (placement.kind !== "slots")
			this.report(
				"gtk-slot",
				`${parent.tag} has no slots: the slot "${slot}" of ${element.tag} says nothing there`,
				element,
			);
		else if (typeof slot === "string" && !placement.slots.includes(slot))
			this.report(
				"gtk-slot",
				`${parent.tag} has no slot "${slot}"${didYouMean(slot, placement.slots).replace(":", ",")}: its slots are ${placement.slots.join(", ")}`,
				element,
			);
	}
	// A widget that holds one is given one: counted where the view says them (an $if or a loop
	// says at run time).
	lintChildCount(element) {
		const placement = this.manifest.placement(element.tag);
		if (placement?.kind !== "single") return;
		const widgets = element.children.filter((child) => child instanceof Element);
		if (widgets.length > 1)
			this.report(
				"gtk-children",
				`${element.tag} holds one widget, as its ${placement.property}, and it is given ${widgets.length}`,
				element,
			);
	}
	// Text in a widget: the widget says it, as its label, title or text.
	lintText(node) {
		const parent = this.parents.at(-1) ?? null;
		if (parent === null) {
			this.report("gtk-text", "Text outside of a widget: put it in a GtkLabel", node);
			return;
		}
		if (this.manifest.hasTag(parent.tag) && this.manifest.textProperty(parent.tag) === null)
			this.report(
				"gtk-text",
				`${parent.tag} says no text (it has no label, title or text): put a GtkLabel in it`,
				node,
			);
	}

	text(text) {
		if (this.asChild || this.parents.length === 0) this.lintText(text);
	}
	constant(value) {
		if ((typeof value === "string" || typeof value === "number") && this.asChild)
			this.lintText(new Text(String(value)));
	}
	viewExpression(expression) {
		if (!this.asChild) return;
		if (TEXT_EXPRESSIONS.some((cls) => expression instanceof cls)) {
			this.lintText(expression);
			return;
		}
		// Of a choice or a loop, what it gives is a child; what it tests or goes over isn't.
		if (expression instanceof If) {
			this.visit(expression.whenTrue);
			this.visit(expression.otherwise);
		} else if (expression instanceof Each) this.visit(expression.body);
		else if (expression instanceof WithLocals) this.visit(expression.child);
		// A component rendered here, a pushed view: their widgets are their views', linted there.
	}
}

export const lintGtk = (target, manifest) => new GtkLint(target, manifest).run();
