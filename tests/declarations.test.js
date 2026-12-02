// Keeps the types true to what they are the types of.
//
// A module's types are src/<module>.d.ts, beside its .js: where the module is imported from
// TypeScript, the .d.ts is all that is read, so nothing checks one against the other but this.
// What it checks is names: that a module exports what its .d.ts declares, and that a class has
// the methods its declaration has. What a name takes and gives is said by tests/usage.test.ts,
// which tsc checks (npm run check:ts) and node runs.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const modules = readdirSync(src, { recursive: true })
	.filter((name) => name.endsWith(".js"))
	.map((name) => name.slice(0, -".js".length).replaceAll("\\", "/"))
	.sort();

const MODIFIER = /^(?:static|readonly|abstract|private|protected|override|get|set)\s+/;

// What a .d.ts declares: the values it exports, by name, and its classes, each with the names
// of its members: methods (accessors with them), statics and fields.
const declared = (text) => {
	const values = new Set();
	const classes = new Map();
	let members = null;
	// A class's declaration may take lines before its members start: what it extends.
	let inHeader = false;
	for (const line of text.split("\n")) {
		const value = /^export declare (?:const|let|function|(?:abstract )?class) ([\w$]+)/.exec(line);
		if (value !== null) values.add(value[1]);
		const cls = /^(?:export )?declare (?:abstract )?class ([\w$]+)/.exec(line);
		if (cls !== null) {
			members = {
				methods: new Set(),
				abstract: new Set(),
				statics: new Set(),
				fields: new Set(),
				optional: new Set(),
			};
			classes.set(cls[1], members);
			if (/\{\s*\}\s*$/.test(line)) members = null;
			else inHeader = !line.endsWith("{");
			continue;
		}
		if (members === null) continue;
		if (inHeader) {
			inHeader = !line.endsWith("{");
			continue;
		}
		if (line.startsWith("}")) {
			members = null;
			continue;
		}
		if (!/^\t[A-Za-z_$]/.test(line)) continue;
		let rest = line.slice(1);
		const modifiers = [];
		for (let found = MODIFIER.exec(rest); found !== null; found = MODIFIER.exec(rest)) {
			modifiers.push(found[0].trim());
			rest = rest.slice(found[0].length);
		}
		const [, name, optional, after] = /^([\w$]+)(\??)(.?)/.exec(rest);
		if (name === "constructor") continue;
		const isAccessor = modifiers.some((m) => m === "get" || m === "set");
		// An optional member (`name?`) may not be there: it is taken for a field.
		const isMethod = optional === "" && (after === "(" || after === "<" || isAccessor);
		if (modifiers.includes("static")) members.statics.add(name);
		else if (modifiers.includes("abstract")) members.abstract.add(name);
		else if (isMethod) members.methods.add(name);
		else if (optional === "") members.fields.add(name);
		else members.optional.add(name);
	}
	return { values, classes };
};

// The classes of a .js, each with the fields it sets (every `this.<name> =`) and its text, from
// its `class` line to the `}` that ends it.
const assigned = (text) => {
	const classes = new Map();
	let cls = null;
	for (const line of text.split("\n")) {
		const started = /^(?:export )?class ([\w$]+)/.exec(line);
		if (started !== null) {
			cls = { sets: new Set(), lines: [] };
			classes.set(started[1], cls);
		}
		if (cls === null) continue;
		cls.lines.push(line);
		for (const [, name] of line.matchAll(/\bthis\.([\w$]+)\s*(?:\?\?|\|\||&&)?=(?!=)/g))
			cls.sets.add(name);
		if (line.startsWith("}")) cls = null;
	}
	return classes;
};
// A field may be set by other means than `this.<name> =` (extra/host's hide(this, { name })):
// it is in the class when the class says it of itself, as `this.<name>` or in what a call is
// given along with `this`. Its name alone isn't enough: a parameter may have it.
const names = (cls, field) =>
	cls.lines.some((line) => new RegExp(`\\bthis\\.${field}\\b|\\(this,.*\\b${field}\\b`).test(line));

const isClass = (value) =>
	typeof value === "function" && /^class\b/.test(Function.prototype.toString.call(value));
const ownNames = (object, except) =>
	Object.getOwnPropertyNames(object).filter((name) => !except.includes(name));

// The classes a class extends, itself first.
const lineage = (cls) => {
	const classes = [];
	for (
		let at = cls;
		typeof at === "function" && at !== Function.prototype;
		at = Object.getPrototypeOf(at)
	)
		classes.push(at);
	return classes;
};

const declarations = new Map();
const assignments = new Map();
for (const module of modules) {
	const file = join(src, `${module}.d.ts`);
	if (existsSync(file)) declarations.set(module, declared(readFileSync(file, "utf8")));
	assignments.set(module, assigned(readFileSync(join(src, `${module}.js`), "utf8")));
}
// A class a module extends may be another module's, and of the same name (extra/host's Host
// is a Host): by name, wherever one is declared.
const classesNamed = (name) =>
	[...declarations.values()].map((d) => d.classes.get(name)).filter((c) => c !== undefined);
const assignedNamed = (name) =>
	[...assignments.values()].map((a) => a.get(name)).filter((c) => c !== undefined);

test("every module has its types beside it, and every .d.ts a module", () => {
	const types = readdirSync(src, { recursive: true })
		.filter((name) => name.endsWith(".d.ts"))
		.map((name) => name.slice(0, -".d.ts".length).replaceAll("\\", "/"))
		.sort();
	assert.deepEqual(types, modules);
});

for (const module of modules) {
	const types = declarations.get(module);
	if (types === undefined) continue;

	test(`${module} exports what its .d.ts declares`, async () => {
		const exported = Object.keys(await import(join(src, `${module}.js`))).sort();
		assert.deepEqual(exported, [...types.values].sort());
	});

	test(`${module}'s classes have the methods their declarations have`, async () => {
		const exports = await import(join(src, `${module}.js`));
		for (const [name, cls] of Object.entries(exports)) {
			if (!isClass(cls)) continue;
			const own = types.classes.get(name);
			assert.ok(own !== undefined, `${module}.d.ts declares ${name}, but not as a class`);
			const all = lineage(cls).flatMap((c) => classesNamed(c.name));
			const has = (kind, member) => all.some((c) => c[kind].has(member));
			for (const member of ownNames(cls.prototype, ["constructor"]))
				assert.ok(
					has("methods", member) || has("abstract", member) || has("fields", member),
					`${module}.js: ${name}.${member} is not in ${module}.d.ts`,
				);
			for (const member of ownNames(cls, ["length", "name", "prototype"]))
				assert.ok(
					has("statics", member),
					`${module}.js: static ${name}.${member} is not in ${module}.d.ts`,
				);
			const sets = lineage(cls).flatMap((c) => assignedNamed(c.name));
			for (const member of assignments.get(module).get(name)?.sets ?? [])
				assert.ok(
					has("fields", member) ||
						has("optional", member) ||
						has("methods", member) ||
						// What it has of a class that isn't the library's: an Error's name.
						member in cls.prototype,
					`${module}.js: ${name} sets ${member}, which is not in ${module}.d.ts`,
				);
			for (const member of own.fields)
				assert.ok(
					sets.some((c) => names(c, member)) || member in cls.prototype,
					`${module}.d.ts: ${name}.${member} is not in ${module}.js`,
				);
			for (const member of own.methods)
				assert.ok(
					member in cls.prototype,
					`${module}.d.ts: ${name}.${member} is not in ${module}.js`,
				);
			for (const member of own.statics)
				assert.ok(member in cls, `${module}.d.ts: static ${name}.${member} is not in ${module}.js`);
		}
	});
}
