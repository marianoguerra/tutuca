// What a spec says, with no state: everything it says of itself, read in one place.
import type { AnyComponentSpec } from "../component.js";
import type { Type as CoreType } from "../schema.js";
import type { Emits, Implementable, Query, Types } from "./component.js";
import type { Use, UseSaid } from "./uses.js";

// A message a spec takes: which can be applied, which put another component in its place, the
// type of its args and what it may send.
export interface MessageSaid {
	name: string;
	pure: boolean;
	replace: boolean;
	args: CoreType | null;
	emits: Emits | null;
}
export interface QuerySaid {
	name: string;
	args: readonly CoreType[] | null;
	returns: CoreType | null;
}
// What `describe` gives. What nobody said is null.
export interface Described {
	name: string;
	// What is said about it for whoever shows it.
	annotations: Readonly<Record<string, unknown>>;
	implements: readonly Implementable[];
	// The type of each field.
	model: Record<string, CoreType>;
	messages: MessageSaid[];
	// Every name it says it notifies with and every one its handlers say they may.
	notifies: string[];
	// The type of the args of each it says.
	notifyTypes: Types;
	queries: QuerySaid[];
	uses: UseSaid[];
	invariants: string[];
	fingerprint: string;
}
// What `describe` reads of a spec that may be the complete one or `component`'s.
export type Describable = AnyComponentSpec & {
	annotations?: Readonly<Record<string, unknown>>;
	invariants?: Record<string, unknown>;
	queryTypes?: Record<string, Query>;
	implements?: readonly Implementable[];
	messages?: Types;
	notifies?: Types | null;
	uses?: Readonly<Record<string, Use>>;
};
// What says whether two versions of a component hold and take the same: the same for two
// specs of the same name, fields and messages, whatever else differs.
export declare const fingerprintOf: (spec: Describable) => string;
// What a spec says, with no state. It takes `component`'s spec too, which says less.
export declare const describe: (spec: Describable) => Described;
