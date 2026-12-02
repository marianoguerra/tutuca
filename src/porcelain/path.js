import { AbstractPath, FieldStep, IndexStep, KeyStep, Path, SelectedItemStep } from "../path.js";

// A step written short: a field's name is the step to that field.
const toStep = (step) => (typeof step === "string" ? new FieldStep(step) : step);

// Where something is: `path("cart", index("lines", 2))`.
export const path = (...steps) => new Path(steps.map(toStep));

// How to find something from a component: `abstractPath("tabs", selectedItem("tabs", "current"))`.
export const abstractPath = (...steps) => new AbstractPath(steps.map(toStep));

export const index = (field, at) => new IndexStep(field, at);
export const key = (field, at) => new KeyStep(field, at);
// The item of a collection that another field names now.
export const selectedItem = (field, keyField) => new SelectedItemStep(field, keyField);
