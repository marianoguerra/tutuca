import { Ask } from "../ask.js";
import { StructType } from "../extra/schema.js";
import { messageMaker } from "../extra/uses.js";
import { Message } from "../message.js";
import { Type } from "../schema.js";

// The type a shape says: a type is itself, fields written out are a struct of them (`{}` is
// one that takes no args), and null is a shape that isn't said.
export const shapeOf = (shape) => {
	if (shape === null) return null;
	return shape instanceof Type ? shape : new StructType(shape);
};

// A message is a name and a shape: the name is what its handler is found by, and the shape
// what its args must look like, each said apart from the other.
// - `message("removed", { id })`: of no shape.
// - `message("Took", Count, { many: 1 })`: of a shape, which the args are checked against as
//   it is made, and which it remembers (`expects`) for whoever delivers it.
export const message = (name, ...rest) => {
	if (rest.length < 2 && !(rest[0] instanceof Type)) return new Message(name, rest[0] ?? {});
	const [shape, args = {}] = rest;
	return messageMaker(name, shapeOf(shape))(args);
};

// The messages of one side, by name, each with its shape: `messages({ Took: Count, Baked:
// Count, Typed: { text: Schema.String }, Reset: {} })`. It gives a function for each, which
// makes the message: `Msg.Took({ many: 1 })`. For a view, where some args are read as the event
// happens, `Msg.Took.with({ many: eventValue() })` gives the send. Each says its `shape`.
export const messages = (shapes) => {
	const made = {};
	for (const [name, shape] of Object.entries(shapes))
		made[name] = messageMaker(name, shapeOf(shape));
	return Object.freeze(made);
};

// The shapes, by name, of what `messages` gave, or of shapes written as it takes them.
export const shapesOf = (said) =>
	Object.fromEntries(
		Object.entries(said).map(([name, shape]) => [
			name,
			typeof shape === "function" && "shape" in shape ? shape.shape : shapeOf(shape),
		]),
	);

// An ask of the same name is the same ask: `context.ask(ask("now"))`. It may say the shape of
// what it is asked with and the types of what comes of it:
// `ask("jar/Save", { args: { cookies: Schema.Int }, success: Saved, error: SaveError })`.
export const ask = (name, { args = null, success = null, error = null } = {}) =>
	new Ask(name, { args: args === null ? null : shapeOf(args), success, error });
