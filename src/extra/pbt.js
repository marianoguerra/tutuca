// Properties of components, tried on many values: the values, the instances and the messages
// are made from what the components say they take, with fast-check given, and run on a Driver.
import { Message } from "../message.js";
import { EntryStep, FieldStep, IndexStep, KeyStep, Path } from "../path.js";
import { infoOf, isRecord } from "../record.js";
import { ContractError } from "./component.js";
import { describe } from "./describe.js";
import { Driver } from "./driver.js";
import { Plain } from "./sync-plain.js";

// An object that is no list: a map, or a component.
const isKeyed = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const mapValues = (object, make) =>
	Object.fromEntries(Object.entries(object).map(([key, value]) => [key, make(value, key)]));

// An instance of spec with the values, or null when they are what its invariants refuse: a
// complete spec makes none then.
const madeOrNull = (spec, values, scope) => {
	try {
		return spec.make(values, scope);
	} catch (error) {
		if (error instanceof ContractError) return null;
		throw error;
	}
};

// What a type's checks say, read by their ids: schema's own types have none.
const checksOf = (type) => type.checks ?? [];
const hasCheck = (type, id) => checksOf(type).some((check) => check.id === id);
// The first arg of the first check of one of the ids; null when the type has none.
const argOf = (type, ids) =>
	checksOf(type).find((check) => ids.includes(check.id))?.args[0] ?? null;
// The bounds a number's checks say, both included: a strict one is left to be filtered.
const boundsOf = (type) => {
	let low = null;
	let high = null;
	const raise = (n) => {
		low = low === null ? n : Math.max(low, n);
	};
	const lower = (n) => {
		high = high === null ? n : Math.min(high, n);
	};
	for (const check of checksOf(type)) {
		const [arg] = check.args;
		if (check.id === "greaterThan" || check.id === "greaterThanOrEqualTo") raise(arg);
		if (check.id === "lessThan" || check.id === "lessThanOrEqualTo") lower(arg);
		if (check.id === "between") {
			raise(arg.minimum);
			lower(arg.maximum);
		}
	}
	return { low, high };
};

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

// A message to the nth component of a spec in the root as it is then: which one is there
// once the commands before it ran.
export class MessageCommand {
	constructor(spec, name, n, args) {
		this.spec = spec;
		this.name = name;
		this.n = n;
		this.args = args;
	}
	// Where it goes in root, and what: null when root has no component of its spec.
	sendIn(root) {
		const paths = componentPaths(root).filter(([, value]) => infoOf(value).isOf(this.spec));
		if (paths.length === 0) return null;
		const [path] = paths[this.n % paths.length];
		return { path, message: new Message(this.name, structuredClone(this.args)) };
	}
	// Sends it through the driver; false when there was nobody to send it to.
	run(driver) {
		const sent = this.sendIn(driver.root);
		if (sent === null) return false;
		driver.send(sent.message, sent.path);
		return true;
	}
	toString() {
		return `${this.spec.name}#${this.n}.${this.name}(${JSON.stringify(this.args)})`;
	}
}

export class PropertyBroken extends Error {
	constructor(command, problems) {
		super(`${command ?? "The root"} broke:\n  ${problems.map(String).join("\n  ")}`);
		this.name = "PropertyBroken";
		this.command = command;
		this.problems = problems;
	}
}

export class Arbitraries {
	// fc: fast-check. scope: where the components are, and what they're made in. messageArgs:
	// { Spec: { message: arbitrary } }, the args of a message whose spec doesn't say their type.
	constructor({
		fc,
		scope,
		maxDepth = 2,
		maxLength = 3,
		textLength = 8,
		numberRange = 1000,
		messageArgs = {},
	}) {
		this.fc = fc;
		this.scope = scope;
		this.maxDepth = maxDepth;
		this.maxLength = maxLength;
		this.textLength = textLength;
		this.numberRange = numberRange;
		this.messageArgs = messageArgs;
		this.instances = new Map(); // spec → depth → arbitrary
	}
	// The components its scope has.
	get specs() {
		return [...(this.scope.sections.get("components")?.values() ?? [])];
	}
	specNamed(name) {
		const spec = this.scope.find("components", name);
		if (spec === null) throw new Error(`No component named ${name} in ${this.scope}`);
		return spec;
	}
	// How long an array, a record or a text may be: as its checks say, and no longer than most
	// (empty past maxDepth, so that what holds itself ends).
	lengths(type, most, depth) {
		const min = argOf(type, ["minLength", "minProperties"]) ?? 0;
		const said = argOf(type, ["maxLength", "maxProperties"]) ?? most;
		const max = depth >= this.maxDepth ? min : Math.max(min, Math.min(said, most));
		return { min, max };
	}
	// The values type is valid for.
	value(type, depth = 0) {
		return this.unfiltered(type, depth).filter((value) => type.is(value));
	}
	// A type is told by its kind, so schema's and extra/schema's of a kind are made alike:
	// what narrows one is read from its checks, and `value` filters by the rest.
	unfiltered(type, depth) {
		const { fc } = this;
		const range = this.numberRange;
		switch (type.kind) {
			case "NullOr":
				return fc.option(this.value(type.of, depth), { nil: null });
			case "Literals":
				return fc.constantFrom(...type.literals);
			case "Union":
				return fc.oneof(...type.members.map((one) => this.value(one, depth)));
			case "Struct":
				return fc.record(mapValues(type.fields, (field) => this.value(field, depth)));
			case "Any":
				return fc.jsonValue({ maxDepth: 2 });
			case "String": {
				const pattern = argOf(type, ["pattern"]);
				if (pattern !== null) return fc.stringMatching(pattern);
				const { min, max } = this.lengths(type, this.textLength, 0);
				return fc.string({ minLength: min, maxLength: max });
			}
			case "Number": {
				const { low, high } = boundsOf(type);
				const min = low ?? Math.min(-range, (high ?? 0) - range);
				const max = high ?? Math.max(range, min + range);
				// schema's own number has no checks to say it is whole: whole ones are made for it.
				if (hasCheck(type, "int") || type.checks === undefined)
					return fc.integer({ min: Math.ceil(min), max: Math.floor(max) });
				return fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
			}
			case "Boolean":
				return fc.boolean();
			case "Array": {
				const { min, max } = this.lengths(type, this.maxLength, depth);
				return fc.array(this.value(type.of, depth + 1), { minLength: min, maxLength: max });
			}
			case "Record": {
				const { min, max } = this.lengths(type, this.maxLength, depth);
				const key = fc.string({ maxLength: 4 }).filter((k) => k !== "__proto__");
				const of = this.value(type.of, depth + 1);
				return fc.dictionary(key, of, { minKeys: min, maxKeys: max });
			}
			case "Component":
				return this.instance(type.spec, depth + 1);
			case "NamedComponent":
				return this.instance(this.specNamed(type.name), depth + 1);
			case "AnyComponent":
				return fc.oneof(...this.specs.map((spec) => this.instance(spec, depth + 1)));
			case "Implements": {
				const specs = this.specs.filter((spec) => (spec.implements ?? []).includes(type.face));
				if (specs.length === 0)
					throw new Error(`No component of the scope implements ${type.face.name}`);
				return fc.oneof(...specs.map((spec) => this.instance(spec, depth + 1)));
			}
			default:
				throw new Error(`No values are made for a ${type.kind}`);
		}
	}
	// Instances of spec made in the scope, each field valid, whose invariants hold.
	instance(spec, depth = 0) {
		if (!this.instances.has(spec)) this.instances.set(spec, new Map());
		const byDepth = this.instances.get(spec);
		if (!byDepth.has(depth)) {
			const { fc } = this;
			// Made lazily: a spec that holds itself is asked for while its own is being made.
			const made = fc
				.constant(null)
				.chain(() => fc.record(mapValues(spec.fields, (type) => this.value(type, depth))))
				.map((values) => madeOrNull(spec, values, this.scope))
				.filter((instance) => instance !== null);
			byDepth.set(
				depth,
				depth > this.maxDepth ? fc.constant(null).map(() => spec.make({}, this.scope)) : made,
			);
		}
		return byDepth.get(depth);
	}
	// The messages of spec that can be made: those whose args are said, by the spec's messages
	// or by messageArgs, as [name, arbitrary of args].
	messages(spec) {
		const given = this.messageArgs[spec.name] ?? {};
		return describe(spec)
			.messages.map(({ name, args }) => [
				name,
				Object.hasOwn(given, name) ? given[name] : args === null ? null : this.value(args),
			])
			.filter(([, args]) => args !== null);
	}
	// One message to one component of a spec of the scope (of specs, when given).
	command(specs = this.specs) {
		const { fc } = this;
		const each = specs.flatMap((spec) =>
			this.messages(spec).map(([name, args]) =>
				fc
					.record({ n: fc.nat({ max: 99 }), args })
					.map(({ n, args: made }) => new MessageCommand(spec, name, n, made)),
			),
		);
		if (each.length === 0) throw new Error("No message of these components says its args");
		return fc.oneof(...each);
	}
	commands({ specs = this.specs, maxCommands = 20 } = {}) {
		return this.fc.array(this.command(specs), { maxLength: maxCommands });
	}
	// Runs the commands on a Driver of root, and gives it back. A command after which something
	// went wrong (a task failed, a state is invalid) throws a PropertyBroken.
	run(root, commands, driverOptions = {}) {
		const driver = new Driver(root, driverOptions);
		// What is wrong before any command (lint's errors, a root that isn't valid) is too.
		if (driver.problems.length > 0) {
			driver.stop();
			throw new PropertyBroken(null, driver.problems);
		}
		for (const command of commands) {
			const before = driver.problems.length;
			command.run(driver);
			const problems = driver.problems.slice(before);
			if (problems.length > 0) {
				driver.stop();
				throw new PropertyBroken(command, problems);
			}
		}
		return driver;
	}
	// The property that whatever messages a root of roots is sent, nothing goes wrong.
	neverBreaks(roots, options = {}) {
		return this.fc.property(roots, this.commands(options), (root, commands) => {
			this.run(root, commands).stop();
		});
	}
	// The property that the same messages to the same root make the same root, every time: its
	// handlers read the world only through their context.
	isDeterministic(roots, options = {}) {
		const plain = new Plain("none");
		return this.fc.property(roots, this.commands(options), (root, commands) => {
			const [first, second] = [0, 1].map(() => {
				const driver = this.run(root, commands);
				driver.stop();
				return JSON.stringify(plain.project(driver.root));
			});
			if (first !== second) throw new Error(`Two runs made two roots:\n${first}\n${second}`);
		});
	}
}
