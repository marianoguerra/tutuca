// What the app's components ask for: the things they can't know or do by themselves. A
// component says the ask where it asks and where it handles the answer; the scopes say who
// answers (app.js). No DOM is touched here.
import { ask } from "../../dist/tutuca.full.js";

// What time it is, as text.
export const now = ask("now");
// An order to place, { total, lines }: the answer is { number }.
export const placeOrder = ask("placeOrder");
// What matches { query }: the answer is { query, matches }.
export const search = ask("search");
// A new example of the app, { example }, by its name: the answer is the component.
export const makeExample = ask("makeExample");
