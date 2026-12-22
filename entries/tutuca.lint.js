// What dist/tutuca.lint.js exports: what finds what is wrong in a component and its views
// without running them. scripts/dist.js bundles it; it is loaded beside ./tutuca.full.js or
// ./tutuca.tui.js, with which it shares chunks.
export * from "../src/extra/lint.js";
export * from "../src/extra/lint-spec.js";
