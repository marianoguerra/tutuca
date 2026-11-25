// Files as opaque handles: targetFiles() and droppedFiles() give FileRefs, whose name, size
// and type a handler reads, and which it can only pass on to an ask; the ask's handler, the
// page's, gets the files themselves.
import { div, droppedFiles, input, send, targetFiles } from "tutuca/view";

export interface ReaderAsks {
	readText(): string;
}

export type Reader = { names: string[]; texts: string[]; asked: number; kept: unknown };

export const Reader = {
	defaults: { names: [], texts: [], asked: 0, kept: null },
	on: {
		// What no component should do: the state checks report a field that holds a file.
		keep: {
			run(next, [files]: [FileRef[]]) {
				next.kept = files;
			},
		},
		picked: {
			run(next, [files]: [FileRef[]], ctx) {
				for (const file of files) {
					next.names.push(`${file.name} (${file.size} bytes, ${file.type})`);
					ctx.ask("readText", [file]);
				}
				next.asked = this.asked + files.length;
			},
		},
		dropped: {
			run(next, [files]: [FileRef[]], ctx) {
				next.names.push(`dropped ${files.length}`);
				if (files.length > 0) ctx.ask("readText", files);
			},
		},
	},
	answers: {
		readText: {
			ok(next, [text]: [string]) {
				next.texts.push(text);
			},
		},
	},
	view: div(
		{ "on:drop": send("dropped", droppedFiles()) },
		input({ type: "file", "on:change": send("picked", targetFiles()) }),
		input({ type: "file", "on:input": send("keep", targetFiles()) }),
	),
};
