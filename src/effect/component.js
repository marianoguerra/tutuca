// A component, its messages and what it uses, written with Effect's schemas: each is
// `porcelain`'s of the same name, given the Tutuca types the schemas are of. What comes of
// them is what `porcelain`'s give, so a component written here is one like any other.
import { Context, Schema } from "effect";
import { StructType } from "../extra/schema.js";
import { AskUse } from "../extra/uses.js";
import { component as writtenComponent } from "../porcelain/component.js";
import {
	ask as writtenAsk,
	message as writtenMessage,
	messages as writtenMessages,
} from "../porcelain/message.js";
import { uses as writtenUses } from "../porcelain/uses.js";
import { Type } from "../schema.js";
import { asType, toType } from "./schema.js";

const mapValues = (object, map) =>
	Object.fromEntries(Object.entries(object).map(([name, value]) => [name, map(value, name)]));

// The Tutuca type of a shape: of a schema, the type it is of; of fields written out, each a
// schema, a struct of them (`{}` is one that takes no args); null isn't said. A Tutuca type,
// and what `messages` gave, are left as they are.
export const typeOfShape = (shape) => {
	if (shape === null || shape === undefined) return null;
	if (Schema.isSchema(shape)) return toType(shape);
	if (shape instanceof Type || typeof shape === "function") return shape;
	return new StructType(mapValues(shape, typeOfShape));
};

// `porcelain/message`'s, of shapes that are schemas.
export const messages = (shapes) => writtenMessages(mapValues(shapes, typeOfShape));
export const message = (name, ...rest) =>
	rest.length < 2 && !Schema.isSchema(rest[0]) && !(rest[0] instanceof Type)
		? writtenMessage(name, ...rest)
		: writtenMessage(name, typeOfShape(rest[0]), rest[1] ?? {});

// An ask, of schemas: `porcelain/message`'s, which is also something an Effect `Layer`
// provides. `ask.service` is the key of who answers it: a function of its args that gives an
// `Effect` of what comes of it.
export const ask = (name, { args = null, success = null, error = null } = {}) => {
	const made = writtenAsk(name, {
		args: typeOfShape(args),
		success: success === null ? null : asType(success),
		error: error === null ? null : asType(error),
	});
	made.service = Context.Service()(`tutuca/ask/${name}`);
	return made;
};

// `porcelain/uses`'s, of shapes and types that are schemas.
export const uses = {
	message: (name, shape = null, options = {}) =>
		writtenUses.message(name, typeOfShape(shape), options),
	ask: (name, types = {}, options = {}) => new AskUse(ask(name, types), options),
	component: writtenUses.component,
	provided: (name, type = null, options = {}) =>
		writtenUses.provided(name, type === null ? null : asType(type), options),
};

const typesOfQuery = (said) =>
	Schema.isSchema(said) || said instanceof Type
		? asType(said)
		: {
				...said,
				args: (said.args ?? []).map(asType),
				returns: said.returns === null || said.returns === undefined ? null : asType(said.returns),
			};

// A component, written with Effect's schemas: `porcelain/component`'s declaration, of the
// types its `model`, `messages`, `notifies`, `queries`, and its loops' and locals' are of. Its
// `make` is the same.
export const component = (said) => {
	const lowered = { ...said };
	if (said.model !== undefined) {
		lowered.model = asType(said.model);
		if (lowered.model?.kind !== "Struct")
			throw new TypeError(
				`${said.name}: its model is a Schema.Struct whose fields are all there (no optional key), each of plain data or a component`,
			);
	}
	for (const section of ["messages", "notifies"])
		if (said[section] !== undefined && said[section] !== null)
			lowered[section] = mapValues(said[section], typeOfShape);
	if (said.queries !== undefined && said.queries !== null)
		lowered.queries = mapValues(said.queries, typesOfQuery);
	// The types of what a loop gives a body besides its item, and of the locals of a name.
	if (said.loops !== undefined && said.loops !== null)
		lowered.loops = mapValues(said.loops, (loop) =>
			typeof loop === "string" ? loop : { ...loop, locals: mapValues(loop.locals ?? {}, asType) },
		);
	if (said.locals !== undefined && said.locals !== null)
		lowered.locals = mapValues(said.locals, (types) => mapValues(types, asType));
	return writtenComponent(lowered);
};
