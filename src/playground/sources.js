// The files a module is made of, as text, and the same files as modules that can be imported
// after an edit. A page imports a module by its address, and what is at an address can't be
// changed from the page: so an edited file is given an address of its own (`makeUrl`, a page's
// `URL.createObjectURL` of a `Blob`), and what imports it is made to name that one.
//
// What is fetched and how an address is made are given: nothing here reaches for a page.

// What a module names to import: `from "x"`, `import "x"` and `import("x")`, each with its
// quote, so the text between is what is replaced.
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"'\n]+)\2/g;

const isRelative = (specifier) => specifier.startsWith("./") || specifier.startsWith("../");
const folderOf = (url) => new URL(".", url).href;

// The addresses a text imports that are files of its own: the relative ones, from where it
// is, that stay in `folder`.
const ownImports = (text, url, folder) =>
	[...text.matchAll(SPECIFIER)]
		.filter((match) => isRelative(match[3]))
		.map((match) => new URL(match[3], url).href)
		.filter((imported) => imported.startsWith(folder));

// The files of a module: the text at each address, the entry's first, then what it imports
// in the order they are named. What is outside the entry's folder is not a file of it: the
// library it is written with, a module of another example.
export class Sources {
	constructor(entry, files) {
		this.entry = entry;
		this.files = files; // Map: address → text.
	}
	get folder() {
		return folderOf(this.entry);
	}
	// A file, as whoever reads the folder would name it: "counter.js", "parts/row.js".
	nameOf(url) {
		return url.slice(this.folder.length);
	}
	get names() {
		return [...this.files.keys()].map((url) => this.nameOf(url));
	}
	textOf(name) {
		return this.files.get(this.folder + name);
	}
	// The same files, with one of another text.
	withText(name, text) {
		return new Sources(this.entry, new Map(this.files).set(this.folder + name, text));
	}
}

// Fetches the module at an address and every file of its folder it imports, and what those do.
export const loadSources = async (entry, { fetch }) => {
	const files = new Map();
	const folder = folderOf(entry);
	const load = async (url) => {
		if (files.has(url)) return;
		files.set(url, ""); // Its place among the files, and that it is being fetched.
		const response = await fetch(url);
		if (!response.ok) throw new Error(`${url} can't be fetched: ${response.status}`);
		const text = await response.text();
		files.set(url, text);
		for (const imported of ownImports(text, url, folder)) await load(imported);
	};
	await load(new URL(entry).href);
	return new Sources(new URL(entry).href, files);
};

// What `linkSources` gives: the address to import, and those made to get it.
export class Linked {
	constructor(entry, urls, dropUrl) {
		this.entry = entry;
		this.urls = urls;
		this.dropUrl = dropUrl;
	}
	// Gives the addresses back: what was imported from them stays as it is.
	drop() {
		for (const url of this.urls) this.dropUrl(url);
		this.urls = [];
	}
}

// The files as modules to import: each given an address of its own, a file after what it
// imports, with what it names changed to where that is now. A relative import that is not one
// of the files is named in full, as a made address has no folder to be relative to. Anything
// else (a bare name, a full address) stays: the page resolves it as it does for any module.
// Two files that import each other can't be made this way, and throw.
export const linkSources = (sources, { makeUrl, dropUrl = () => {} }) => {
	const made = new Map();
	const making = [];
	const link = (url) => {
		if (made.has(url)) return made.get(url);
		if (making.includes(url)) {
			const round = [...making.slice(making.indexOf(url)), url].map((u) => sources.nameOf(u));
			throw new Error(`These import each other: ${round.join(" → ")}`);
		}
		making.push(url);
		const text = sources.files.get(url).replace(SPECIFIER, (all, before, quote, specifier) => {
			if (!isRelative(specifier)) return all;
			const imported = new URL(specifier, url).href;
			const now = sources.files.has(imported) ? link(imported) : imported;
			return `${before}${quote}${now}${quote}`;
		});
		making.pop();
		made.set(url, makeUrl(text));
		return made.get(url);
	};
	try {
		return new Linked(link(sources.entry), [...made.values()], dropUrl);
	} catch (error) {
		for (const url of made.values()) dropUrl(url);
		throw error;
	}
};
