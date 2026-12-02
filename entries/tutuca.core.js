// What dist/tutuca.core.js exports: every module of src/ (./modules.js), and of src/target/ the
// DOM's. scripts/dist.js bundles it, with whatever these import and nothing else: what the DOM
// target stands on (target/vdom, target/drag) is in it and isn't exported, and no other target,
// nor what only another needs, nor src/util/, is in it at all.
export * from "../src/target/dom.js";
export * from "./modules.js";
