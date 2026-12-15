// What dist/tutuca.full.js exports: what an app runs with on any target (./app.js), the DOM's
// target, and what is of use only with it: extra/lowering, porcelain/app and target/drag. scripts/dist.js
// bundles it. The terminal's is dist/tutuca.tui.js (./tutuca.tui.js). What an app is looked at,
// linted and tested with is in three more: ./tutuca.dev.js, ./tutuca.lint.js and
// ./tutuca.test.js.
export * from "../src/extra/lowering.js";
export * from "../src/porcelain/app.js";
export * from "../src/target/dom.js";
export * from "../src/target/drag.js";
export * from "./app.js";
