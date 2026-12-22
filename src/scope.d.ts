export declare class Scope<S extends Record<string, unknown> = Record<string, unknown>> {
	name: string;
	// A scope's parent and children are of its own class: child makes them so.
	parent: this | null;
	sections: Map<string, Map<string, unknown>>;
	children: Map<string, this>;
	constructor(name: string, parent?: Scope<S> | null);
	child(name: string): this;
	descend(names: readonly string[]): this;
	chain(): this[];
	get root(): this;
	get names(): string[];
	toString(): string;
	register<K extends keyof S & string, V extends S[K]>(section: K, name: string, value: V): V;
	// Takes out of this scope that very value; whether it was there.
	unregister<K extends keyof S & string>(section: K, name: string, value: S[K]): boolean;
	find<K extends keyof S & string>(section: K, name: string): S[K] | null;
}
