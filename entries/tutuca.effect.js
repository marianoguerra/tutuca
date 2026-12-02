// What dist/tutuca.effect.js exports: a component, its messages and what it uses written with
// Effect's schemas, and an app whose asks are answered by Effect services. scripts/dist.js
// bundles it; it is loaded beside ./tutuca.full.js, with which it shares chunks. Effect itself
// isn't in it: it imports "effect", the one the page's own schemas and layers are made with.
export * from "../src/effect/app.js";
export * from "../src/effect/component.js";
export * from "../src/effect/schema.js";
