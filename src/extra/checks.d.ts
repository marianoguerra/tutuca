import type { Host } from "../host.js";
import { Path } from "../path.js";
import { type ContractError } from "./component.js";
// Something that doesn't hold: where the component is, its spec's name, and what is wrong.
// `reason` is "invalid" or "undeclared" for a field, "foreign-write" for a field a handler of
// another component changed, "invariant:<name>" for the component (`field` is null), a
// `ContractError`'s code for a message that broke its contract (`error` is that error), and
// "expects" for a message made expecting another shape than its receiver takes.
export declare class Issue {
	path: Path;
	component: string | null;
	field: string | null;
	reason: string;
	error: ContractError | Error | null;
	constructor(
		path: Path,
		component: string | null,
		field: string | null,
		reason: string,
		error?: ContractError | Error | null,
	);
	toString(): string;
}
export interface Checking {
	fields?: boolean;
	invariants?: boolean;
}
export declare const findInvalid: (
	root: unknown,
	prev?: unknown,
	{ fields, invariants }?: Checking,
) => Issue[];
// The fields of other components a handler changed: `path` is where the component it handled
// for is, and `applied` the ids of the components a pure message was applied to meanwhile.
export declare const findForeignWrites: (
	prev: unknown,
	next: unknown,
	path: Path,
	applied?: readonly number[],
) => Issue[];
export interface ChecksOptions {
	on?: {
		issue?: (issue: Issue) => void;
	};
}
// A host's root and its messages, checked as it runs: every `Issue` is given to `on.issue`.
// Fields are checked at each change. Invariants wait for the end of the turn: a message may
// leave one broken for the messages it caused to mend. And a delivered message that broke its
// `Contract` isn't thrown, as it is with no one checking: it is an issue. And what a handler of
// one of `extra/component`'s kinds changed in a component that isn't its own is one too.
export declare class Checks {
	host: Host;
	issue: (issue: Issue) => void;
	settled: unknown;
	handled: { path: Path; after: unknown; applied: readonly number[] } | null;
	detachers: (() => void)[];
	constructor(host: Host, { on }?: ChecksOptions);
	settle(root: unknown): void;
	foreignWrites(next: unknown, prev: unknown): Issue[];
	report(issues: readonly Issue[]): void;
	detach(): void;
}
