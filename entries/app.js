// What dist/tutuca.full.js and dist/tutuca.tui.js both export: every module of src/
// (./modules.js), what both targets stand on (target/drag, which a story of a drag names), the
// markdown target (target/md, which takes no input and needs neither a page nor a terminal),
// and the modules of src/util/, src/extra/ and src/porcelain/ an app runs with on any target.
// It is no bundle itself: each of the two is this and its target.
//
// `export *` of two modules leaves out a name both have, and an export said by name wins over
// every `export *`: so a name an extra has that a module has too is said here, as the extra's.
// A module added to one of the folders gets a line here, in one of the two when it is of use
// with one target only, or in ./tutuca.dev.js, ./tutuca.lint.js or ./tutuca.test.js, and a new
// shared name is said below (tests/entries.test.js says so).

export * from "../src/extra/component.js";
export {
	AnyComponentType,
	ComponentSpec,
	ComponentType,
	query,
} from "../src/extra/component.js";
export * from "../src/extra/describe.js";
export * from "../src/extra/event-args.js";
export * from "../src/extra/files.js";
export * from "../src/extra/history.js";
export * from "../src/extra/host.js";
export { Host } from "../src/extra/host.js";
export * from "../src/extra/interface.js";
export * from "../src/extra/meta.js";
export * from "../src/extra/schema.js";
export {
	ArrayType,
	BooleanType,
	NumberType,
	RecordType,
	StringType,
	Type,
} from "../src/extra/schema.js";
export * from "../src/extra/sync.js";
export * from "../src/extra/sync-automerge.js";
export * from "../src/extra/sync-diff.js";
export * from "../src/extra/sync-ops.js";
export * from "../src/extra/sync-plain.js";
export * from "../src/extra/sync-remote.js";
export * from "../src/extra/sync-versions.js";
export * from "../src/extra/to-html.js";
export * from "../src/extra/tree-cache.js";
export * from "../src/extra/uses.js";
export * from "../src/porcelain/component.js";
export * from "../src/porcelain/message.js";
export * from "../src/porcelain/path.js";
export * from "../src/porcelain/schema.js";
export * from "../src/porcelain/tags.js";
export * from "../src/porcelain/uses.js";
export * from "../src/porcelain/view.js";
export * from "../src/target/drag.js";
export * from "../src/target/md.js";
export * from "../src/util/margaui.js";
export * from "../src/util/walk.js";
export * from "./modules.js";
