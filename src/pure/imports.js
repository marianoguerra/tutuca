// Value imports between component modules: `import { panel, CARD } from "./chrome.tutuca"`
// gives a module another's exported helpers and constants (data, view constants), as if it
// had written them. Both runtimes read a module as one text (tutuca-wasm compiles the text the
// loader gives it), so the loader writes what an import needs into the importer's text before
// either reads it: each named helper or constant, the module-level helpers, constants and types
// they use in turn, and the imports of the other module they use (its host modules' names, the
// types it imports from others). The importer's import is blanked, so positions in what it
// wrote move by the length of what comes first (what comes from elsewhere, after a line saying
// where from: constants are made in the order they're written), and unshift puts them back.
//
// A component, or a namespace (an object literal with methods: entries are called by the
// runtime, not by code), isn't imported for its value: import its type instead (import type).
// An imported name, or one of the names it brings along, that the importer declares too is a
// clash. Imports are read in order and an imported module is flattened first, so value imports
// chain; a cycle is reported.
import { isNamespaceLiteral, parseModule } from "../../pure-js/lib/index.js";

const isComponentSpecifier = (spec) => /\.tutuca(\.ts)?$/.test(spec);
const pathOf = (spec) => (spec.endsWith(".ts") ? spec : `${spec}.ts`);
const isRelative = (spec) => spec.startsWith("./") || spec.startsWith("../");
// A specifier written in the module at base (a specifier relative to the top importer, or null
// for the top importer itself) as the top importer would write it: what resolve is given, so a
// module's imports are read from its own folder. An absolute or bare one is the same anywhere.
export const specifierFrom = (base, spec) => {
	if (base === null || base === undefined || !isRelative(spec)) return spec;
	const absolute = base.startsWith("/");
	const parts = base
		.split("/")
		.slice(0, -1)
		.filter((p) => p !== "." && p !== "");
	for (const part of spec.split("/")) {
		if (part === "." || part === "") continue;
		if (part !== "..") parts.push(part);
		else if (parts.length > 0 && parts.at(-1) !== "..") parts.pop();
		else if (!absolute) parts.push("..");
	}
	if (absolute) return `/${parts.join("/")}`;
	return parts[0] === ".." ? parts.join("/") : `./${parts.join("/")}`;
};
// The same module, however its specifier is written: with .ts, without ./ segments.
export const sameModule = (a, b) =>
	pathOf(specifierFrom("./", a)) === pathOf(specifierFrom("./", b));

// What an item of a module declares: [kind, name, the item's declaration node] for types,
// helpers and constants (one per declarator), and its imports.
const declaredBy = (item) => {
	const d = item.type === "ExportNamedDeclaration" ? item.declaration : item;
	if (d === null || d === undefined) return [];
	switch (d.type) {
		case "TypeAlias":
		case "InterfaceDeclaration":
			return [["type", d.id.name, d]];
		case "FunctionDeclaration":
			return [["function", d.id.name, d]];
		case "VariableDeclaration":
			return d.declarations
				.filter((x) => x.id.type === "Identifier")
				.map((x) => ["const", x.id.name, x]);
		default:
			return [];
	}
};
// The value names and type names a tree uses (more than it needs: a local that shadows a
// module name counts, which at most brings along what isn't used).
const namesUsed = (node, values = new Set(), types = new Set()) => {
	// The declaration's own name isn't a use (a type C doesn't name its component C), what it's
	// annotated with is (const METHODS: { [m: string]: Promise }).
	const top = node?.id === undefined ? node : { ...node, id: node.id?.typeAnnotation ?? null };
	const walk = (n, key) => {
		if (n === null || typeof n !== "object") return;
		if (Array.isArray(n)) {
			for (const x of n) walk(x, key);
			return;
		}
		if (n.type === "Identifier" && key !== "property" && key !== "key") values.add(n.name);
		if (n.type === "TypeRef") types.add(String(n.name).split(".")[0]);
		for (const [k, v] of Object.entries(n)) {
			if (k === "start" || k === "end") continue;
			// A non-computed member's property and a property's key are names, not references.
			if (
				(k === "property" && n.type === "MemberExpression" && !n.computed) ||
				(k === "key" && n.type === "Property" && !n.computed)
			)
				continue;
			if (k === "property" || k === "key") walk(v, "");
			else walk(v, k);
		}
	};
	walk(top, "");
	return { values, types };
};
const isComponentLiteral = (init) =>
	init?.type === "ObjectExpression" &&
	init.properties.some((p) => p.type === "Property" && !p.computed && p.key?.name === "view");
// Whether a type of a module is a component's (its state type: a component or namespace of its
// name) or a component interface: what code brought elsewhere names by import type, as the
// importer would, not a copy (a copied state type would be data there, an interface its own).
const isComponentType = (name, d, decls) => {
	const init = decls.get(`value:${name}`)?.node.init;
	if (isComponentLiteral(init) || isNamespaceLiteral(init)) return true;
	return (
		d.node.type === "InterfaceDeclaration" && !name.endsWith("Notifies") && !name.endsWith("Asks")
	);
};

// The importer's text with its value imports of component modules resolved: { source,
// diagnostics }. resolve(specifier) gives a module's text, as componentModule's does: a
// specifier as the importer would write it (an imported module's own relative ones are joined to
// where it is, specifierFrom), so the text brought in names other modules that way too.
// base: where the module is, as the top importer's specifier of it (null for the top importer).
export const flattenValueImports = (source, resolve, base = null) =>
	flatten(source, resolve, new Set(), base);
const flatten = (source, resolve, visiting, base) => {
	const parsed = parseModule(source);
	if (parsed.module === null) return same(source);
	const items = parsed.module.items;
	const valueImports = items.filter(
		(item) =>
			item.type === "ImportDeclaration" &&
			item.importKind !== "type" &&
			isComponentSpecifier(item.source.value),
	);
	if (valueImports.length === 0) return same(source);
	const diagnostics = [];
	const problem = (node, message) =>
		diagnostics.push({ code: "pure-tutuca::import", message, start: node.start, end: node.end });
	// What the importer declares and imports, by name: a clash is one of these brought again.
	const own = new Set();
	const hostImported = new Map(); // local name -> "specifier#imported"
	const typeImported = new Map(); // local name -> [specifier, name]: its import type of a module
	for (const item of items) {
		for (const [kind, name] of declaredBy(item))
			own.add(`${kind === "type" ? "type" : "value"}:${name}`);
		if (item.type === "ImportDeclaration" && !valueImports.includes(item)) {
			for (const sp of item.specifiers) {
				own.add(`${item.importKind === "type" ? "type" : "value"}:${sp.local.name}`);
				if (item.importKind === "type" && isComponentSpecifier(item.source.value))
					typeImported.set(sp.local.name, [item.source.value, sp.imported?.name]);
				if (!isComponentSpecifier(item.source.value))
					hostImported.set(sp.local.name, `${item.source.value}#${sp.imported?.name}`);
			}
		}
	}
	// Every import moves first (the compiled module binds a host module's names where its import
	// is), the value imports to be replaced by what they bring.
	const ownImports = items.filter(
		(i) => i.type === "ImportDeclaration" && !valueImports.includes(i),
	);
	let text = source;
	for (const item of items.filter((i) => i.type === "ImportDeclaration"))
		text = text.slice(0, item.start) + " ".repeat(item.end - item.start) + text.slice(item.end);
	const added = new Set(); // names written in already, from any import
	const extraHost = new Map(); // specifier -> Set of names to import from it
	const extraTypes = []; // [specifier, name]: types the brought code imports
	const chunks = [];
	for (const imp of valueImports) {
		const spec = imp.source.value;
		const path = pathOf(spec);
		const at = specifierFrom(base, spec);
		const key = pathOf(specifierFrom("./", at));
		if (visiting.has(key)) {
			problem(imp.source, `${path} imports this module back`);
			continue;
		}
		const raw = typeof resolve === "function" ? resolve(at) : null;
		if (typeof raw !== "string") {
			problem(imp.source, `can't read ${path}`);
			continue;
		}
		const inner = flatten(raw, resolve, new Set([...visiting, key]), at);
		if (inner.diagnostics.length > 0) {
			problem(imp.source, `${path} doesn't load: ${inner.diagnostics[0].message}`);
			continue;
		}
		const theirs = parseModule(inner.source).module;
		if (theirs === null) {
			problem(imp.source, `can't read ${path}`);
			continue;
		}
		// Types live apart from values, as in TypeScript: "type:Name" and "value:Name".
		const decls = new Map(); // key -> { kind, node, item, exported }
		const keyOf = (name, isType) => `${isType ? "type" : "value"}:${name}`;
		const imported = new Map(); // local -> { spec, name, kind }
		for (const item of theirs.items) {
			for (const [kind, name, node] of declaredBy(item))
				decls.set(keyOf(name, kind === "type"), {
					kind,
					node,
					item,
					exported: item.type === "ExportNamedDeclaration",
				});
			if (item.type === "ImportDeclaration") {
				for (const sp of item.specifiers)
					imported.set(sp.local.name, {
						spec: item.source.value,
						name: sp.imported?.name ?? sp.local.name,
						kind: item.importKind,
					});
			}
		}
		const take = new Map(); // key -> decl, in the order found
		const visit = (name, isType) => {
			if (take.has(keyOf(name, isType))) return;
			const d = decls.get(keyOf(name, isType));
			if (d !== undefined && isType && isComponentType(name, d, decls)) {
				extraTypes.push([spec, name, name]);
				return;
			}
			if (d !== undefined) {
				take.set(keyOf(name, isType), d);
				const used = namesUsed(d.node);
				for (const v of used.values) visit(v, false);
				for (const t of used.types) visit(t, true);
				return;
			}
			const i = imported.get(name);
			if (i === undefined) return;
			if (isComponentSpecifier(i.spec)) {
				if (i.kind === "type" || isType)
					extraTypes.push([specifierFrom(spec, i.spec), i.name, name]);
				return;
			}
			if (!extraHost.has(i.spec)) extraHost.set(i.spec, new Map());
			extraHost.get(i.spec).set(name, i.name);
		};
		for (const sp of imp.specifiers) {
			const name = sp.imported?.name;
			if (sp.type !== "ImportSpecifier" || name === undefined) {
				problem(sp, `import the names ${path} exports: import { ... } from "${path}"`);
				continue;
			}
			const d = decls.get(keyOf(name, false));
			if (d === undefined && decls.get(keyOf(name, true))?.exported) {
				problem(sp.imported, `${name} is a type of ${path}: import type { ... } from "${path}"`);
				continue;
			}
			if (sp.local.name !== name) {
				problem(sp, `a helper or constant keeps its name when imported: import { ${name} }`);
				continue;
			}
			if (d === undefined || !d.exported) {
				problem(sp.imported, `${path} exports no helper or constant ${name}`);
				continue;
			}
			if (
				d.kind === "const" &&
				(isComponentLiteral(d.node.init) || isNamespaceLiteral(d.node.init))
			) {
				problem(
					sp.imported,
					isComponentLiteral(d.node.init)
						? `${name} is a component of ${path}: import its type (import type { ${name} })`
						: `${name} is a namespace of ${path}, whose entries the runtime calls: import its helpers and constants`,
				);
				continue;
			}
			visit(name, false);
		}
		const lines = [];
		// In the order the other module writes them, which it checks in: a constant before what
		// needs it.
		const ordered = [...take].sort(([, a], [, b]) => a.node.start - b.node.start);
		for (const [key, d] of ordered) {
			const name = key.slice(key.indexOf(":") + 1);
			if (added.has(key)) continue;
			// A type the importer imports from the same module is the one brought: it's there.
			const had = key.startsWith("type:") ? typeImported.get(name) : undefined;
			if (had !== undefined && had[1] === name && sameModule(had[0], spec)) continue;
			if (own.has(key)) {
				problem(imp.source, `${path} brings ${name}, which this module declares too`);
				continue;
			}
			added.add(key);
			if (d.kind === "const") {
				const decl = d.item.type === "ExportNamedDeclaration" ? d.item.declaration : d.item;
				lines.push(`${decl.kind} ${inner.source.slice(d.node.start, d.node.end)};`);
			} else lines.push(inner.source.slice(d.node.start, d.node.end));
		}
		if (lines.length > 0) chunks.push({ path, imp, text: `// From ${path}:\n${lines.join("\n")}` });
	}
	const heads = [];
	for (const [spec, names] of extraHost) {
		const missing = [];
		for (const [local, name] of names) {
			const had = hostImported.get(local);
			if (had === `${spec}#${name}`) continue;
			if (had !== undefined || own.has(`value:${local}`) || added.has(`value:${local}`)) {
				problem(
					valueImports[0].source,
					`what's imported brings ${local} from ${spec}, which this module names otherwise`,
				);
				continue;
			}
			hostImported.set(local, `${spec}#${name}`);
			missing.push(local === name ? name : `${name} as ${local}`);
		}
		if (missing.length > 0) heads.push(`import { ${missing.join(", ")} } from "${spec}";`);
	}
	const typesBySpec = new Map();
	for (const [spec, name, local] of extraTypes) {
		if (own.has(`type:${local}`) || added.has(`type:${local}`)) continue;
		added.add(`type:${local}`);
		if (!typesBySpec.has(spec)) typesBySpec.set(spec, []);
		typesBySpec.get(spec).push(local === name ? name : `${name} as ${local}`);
	}
	for (const [spec, names] of typesBySpec)
		heads.push(`import type { ${names.join(", ")} } from "${spec}";`);
	if (diagnostics.length > 0) return { ...same(source), diagnostics };
	// Where each chunk is in what comes first, to say where a problem in it comes from.
	let head = "";
	const moved = []; // { from, to, start }: an import of the importer's, moved first
	for (const item of ownImports) {
		if (head !== "") head += "\n";
		moved.push({ from: head.length, to: head.length + item.end - item.start, start: item.start });
		head += source.slice(item.start, item.end);
	}
	for (const line of heads) head += (head === "" ? "" : "\n") + line;
	const spans = [];
	for (const c of chunks) {
		if (head !== "") head += "\n";
		spans.push({ from: head.length, to: head.length + c.text.length, ...c });
		head += c.text;
	}
	if (head === "") return same(text);
	const offset = head.length + 1;
	// A position in the importer's text where its author wrote it; one in what was brought in is
	// the import's that brought it, its message saying which module's code it is in.
	const back = (p) => {
		if (typeof p?.start !== "number") return p;
		if (p.start >= offset) return { ...p, start: p.start - offset, end: p.end - offset };
		const own = moved.find((x) => p.start >= x.from && p.start < x.to);
		if (own !== undefined) {
			const by = own.start - own.from;
			return { ...p, start: p.start + by, end: p.end + by };
		}
		const span = spans.find((x) => p.start >= x.from && p.start < x.to);
		const imp = span?.imp ?? valueImports[0];
		const message =
			typeof p.message === "string" && span !== undefined
				? `in what ${span.path} brings: ${p.message}`
				: p.message;
		return { ...p, start: imp.start, end: imp.end, ...(message === undefined ? {} : { message }) };
	};
	return {
		source: `${head}\n${text}`,
		diagnostics: [],
		unshift(result) {
			const out = { ...result };
			if (Array.isArray(result.diagnostics)) out.diagnostics = result.diagnostics.map(back);
			if (Array.isArray(result.warnings)) out.warnings = result.warnings.map(back);
			if (result.examples !== undefined && result.examples !== null) {
				out.examples = Object.fromEntries(
					Object.entries(result.examples).map(([name, list]) => [
						name,
						list.map((e) => (e.at === undefined ? e : { ...e, at: back(e.at) })),
					]),
				);
			}
			return out;
		},
	};
};
// A text with nothing to bring in: what the loader says needs nothing put back.
const same = (source) => ({ source, diagnostics: [], unshift: (result) => result });
