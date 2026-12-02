// What dist/tutuca.tui.js exports: what an app runs with on any target (./app.js) and the
// terminal's target (target/tui). scripts/dist.js bundles it. Of what that target stands on,
// target/drag is exported and target/cells isn't; the DOM's target isn't in it, nor what is
// only of use with it.
export * from "../src/target/tui.js";
export * from "./app.js";
