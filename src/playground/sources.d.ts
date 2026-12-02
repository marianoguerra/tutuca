// The files of a module: the text at each address, the entry's first. What is outside the
// entry's folder is not a file of it.
export declare class Sources {
	constructor(entry: string, files: Map<string, string>);
	entry: string;
	// Address → text.
	files: Map<string, string>;
	get folder(): string;
	// A file, as whoever reads the folder would name it: "counter.js", "parts/row.js".
	nameOf(url: string): string;
	get names(): string[];
	textOf(name: string): string | undefined;
	// The same files, with one of another text.
	withText(name: string, text: string): Sources;
}
// What fetches a text: a page's `fetch`, or what stands for it.
export type FetchText = (url: string) => Promise<{
	ok: boolean;
	status: number;
	text(): Promise<string>;
}>;
// Fetches the module at an address and every file of its folder it imports, and what those do.
export declare const loadSources: (entry: string, given: { fetch: FetchText }) => Promise<Sources>;
// What `linkSources` gives: the address to import, and those made to get it.
export declare class Linked {
	constructor(entry: string, urls: string[], dropUrl: (url: string) => void);
	entry: string;
	urls: string[];
	dropUrl: (url: string) => void;
	// Gives the addresses back: what was imported from them stays as it is.
	drop(): void;
}
// The files as modules to import: each given an address of its own, a file after what it
// imports, with what it names changed to where that is now.
export declare const linkSources: (
	sources: Sources,
	given: { makeUrl: (text: string) => string; dropUrl?: (url: string) => void },
) => Linked;
