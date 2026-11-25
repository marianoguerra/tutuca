// @expect pure-tutuca::file-in-state
// A file (targetFiles(), droppedFiles()) is only passed on to an ask: no field holds one.
import { div, send, targetFiles } from "tutuca/view";

export type Keeper = { files: FileRef[] };
export const Keeper = {
	defaults: { files: [] },
	on: {
		keep: {
			run(next, [files]: [FileRef[]]) {
				next.files = files;
			},
		},
	},
	view: div({ "on:change": send("keep", targetFiles()) }),
};
