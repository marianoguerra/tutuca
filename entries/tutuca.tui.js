// What dist/tutuca.tui.js exports: what an app runs with on any target (./app.js) and the
// terminal's target (target/tui). scripts/dist.js bundles it. What that target stands on,
// target/cells, isn't exported; the DOM's target isn't in it, nor what is only of use with it.
export * from "../src/target/tui.js";
export * from "./app.js";
