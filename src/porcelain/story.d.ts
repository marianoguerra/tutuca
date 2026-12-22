import type { ComponentScope, ComponentSpec } from "../component.js";
import type { Choices } from "../extra/choice.js";
import type { Asked, Driver, Fired } from "../extra/driver.js";
import type {
	Answering,
	Events,
	Messages,
	NamedMove,
	Time,
	Weighted,
	When,
} from "../extra/moves.js";
import type { Move } from "../extra/story.js";
import { Book, type BookSaid, Story } from "../extra/story.js";
import type { Action } from "../extra/story-acts.js";
import {
	type Act,
	Answers,
	Applies,
	Arrives,
	Asks,
	Changes,
	type Claim,
	Elapses,
	Fires,
	Has,
	Holds,
	Inside,
	Makes,
	type NamesSaid,
	Queries,
	Receives,
	Sends,
	type Shown,
	Shows,
	ShowsNo,
	type Start,
} from "../extra/story-acts.js";
import {
	Agrees,
	Always,
	CanAlways,
	type Within as Deadline,
	EndsClean,
	Handled,
	LeadsTo,
	Never,
	OnlyAfter,
	type Rule,
} from "../extra/story-rules.js";
import type { Values } from "../extra/values.js";
import type { HostHandlers } from "../host.js";
import type { Message } from "../message.js";
import { Path } from "../path.js";
import type { Target } from "../target.js";
import {
	type Asked as AskedText,
	ByAttr,
	ByLabel,
	ByPlaceholder,
	ByRole,
	ByTag,
	ByText,
	type Locator,
	Nth,
	Within,
} from "../util/find.js";

// biome-ignore lint/suspicious/noExplicitAny: said by whoever writes the story, not here
type Given = any;
// A component of a spec of the book's scope, by its name or given, made with values.
export declare const start: (
	spec: string | ComponentSpec,
	values?: Record<string, unknown>,
) => Makes;
export interface StoryWritten<V = Record<string, unknown>> {
	// A function that gives the root: named as the story is.
	make?: ((values: V) => unknown) | null;
	values?: V;
	// Where it starts, when the root is a component of the book's scope.
	start?: Start;
	acts?: readonly (Act | readonly Act[])[];
	rules?: readonly Rule[];
	expect?: Rule | null;
}
export declare const story: <V = Record<string, unknown>>(
	title: string,
	said?: StoryWritten<V>,
) => Story;
export interface BookWritten extends BookSaid {
	// What makes the target a tree is shown on.
	target?: (() => Target) | null;
	// The host's handlers.
	on?: HostHandlers;
	// Where what a `start` names is made.
	scope?: ComponentScope | null;
	// What is named and wasn't written with its function.
	names?: Pick<NamesSaid, "starts" | "checks" | "views" | "moves">;
}
export declare const book: (title: string, said?: BookWritten) => Book;
export declare const byRole: (role: string, name?: AskedText | null) => ByRole;
export declare const byLabel: (text: AskedText) => ByLabel;
export declare const byText: (text: AskedText) => ByText;
export declare const byPlaceholder: (text: AskedText) => ByPlaceholder;
export declare const byAttr: (name: string, value?: AskedText | null) => ByAttr;
export declare const byTag: (tag: string) => ByTag;
export declare const within: (outer: Locator, inner: Locator) => Within;
export declare const nth: (locator: Locator, index: number) => Nth;
// A message said by its name and args, or given, and the path of the component it is sent to.
export declare const sends: {
	(name: string, args?: Record<string, unknown>, path?: Path): Sends;
	(message: Message, path?: Path): Sends;
};
export declare const applies: (
	path: Path,
	messageName: string,
	args?: Record<string, unknown>,
) => Applies;
export declare const fires: (locator: Locator, type: string, event?: Fired) => Fires;
export declare const clicks: (locator: Locator) => Fires;
export declare const types: (locator: Locator, text: string) => Fires;
// A key, with what the element holds when the reaction reads it.
export declare const presses: (locator: Locator, key: string, event?: Fired) => Fires;
export declare const checks: (locator: Locator, checked?: boolean) => Fires;
export declare const elapses: (milliseconds: number) => Elapses;
// The answer to an ask: `answers(now).ok("12:00")`.
export declare const answers: (ask: Asked) => {
	ok: (value?: unknown) => Answers;
	error: (error: unknown) => Answers;
	unhandled: () => Answers;
};
export declare const inside: (locator: Locator, ...acts: (Act | readonly Act[])[]) => Inside;
export declare const shows: (locator: Locator, expected?: Shown) => Shows;
export declare const showsNo: (locator: Locator) => ShowsNo;
export declare const has: (expected: unknown, path?: Path) => Has;
export declare const queries: (
	queryName: string,
	expected: unknown,
	said?: { path?: Path; args?: readonly unknown[] },
) => Queries;
// Something holds of the root: with no function, it is one the book names.
export declare const holds: <R = Given>(
	label: string,
	check?: ((root: R, driver: Driver<R>) => boolean) | null,
) => Holds;
// Something holds of each step: only in a rule.
export declare const changes: <R = Given>(
	label: string,
	check?: ((before: R, after: R, act: Act, driver: Driver<R>) => boolean) | null,
) => Changes;
export declare const receives: (
	named: string | Message,
	args?: Record<string, unknown>,
) => Receives;
export declare const asks: (ask: Asked, args?: unknown) => Asks;
export declare const arrives: (messageName: string, path?: Path | null) => Arrives;
export declare const always: (claim: Claim) => Always;
export declare const never: (claim: Claim) => Never;
export declare const leadsTo: (from: Claim, to: Claim, within?: Deadline) => LeadsTo;
export declare const onlyAfter: (claim: Claim, earlier: Claim) => OnlyAfter;
export declare const canAlways: (claim: Claim) => CanAlways;
export declare const agrees: <R = Given>(
	other?: Start | null,
	label?: string | null,
	view?: ((root: R, driver: Driver<R>) => unknown) | null,
) => Agrees;
export declare const handled: () => Handled;
export declare const endsClean: () => EndsClean;
// Something a story is made of, as it is written short.
export declare const sourceOf: (thing: unknown, indent?: string) => string;

// What can be done next, for a book's `moves`.
export declare const anyMessage: (...specs: (string | readonly string[])[]) => Messages;
export declare const anyEvent: (...types: (string | readonly string[])[]) => Events;
export declare const anyAnswer: () => Answering;
export declare const anyTimer: () => Time;
export declare const weighted: (...pairs: [number, Move][]) => Weighted;
export declare const when: (claim: Claim, move: Move) => When;
// A move of one's own, named in the book: with no function, one the book names.
export declare const move: (
	name: string,
	next?: ((driver: Driver, choices: Choices, values: Values) => Action | null) | null,
) => NamedMove;
