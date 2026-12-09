// What the app's components ask for: the things they can't know or do by themselves. An ask
// says what it is asked with and what comes of it. A component says the asks it uses, asks
// where it asks and handles the answer; the scopes say who answers (app.js). No DOM is
// touched here.
import { ask, Schema } from "../../dist/tutuca.full.js";

// What time it is, as text.
export const now = ask("now", { success: Schema.String });
// An order to place: the answer is its number.
export const placeOrder = ask("placeOrder", {
	args: {
		total: Schema.Number,
		lines: Schema.Array(Schema.Struct({ id: Schema.String, quantity: Schema.Number })),
	},
	success: Schema.Struct({ number: Schema.String }),
});
// What matches a query: the answer says the query it answers as well as what matched.
export const search = ask("search", {
	args: { query: Schema.String },
	success: Schema.Struct({ query: Schema.String, matches: Schema.Array(Schema.String) }),
});
// A new example of the app, by its name: the answer is the component.
export const makeExample = ask("makeExample", {
	args: { example: Schema.String },
	success: Schema.Component(),
});
