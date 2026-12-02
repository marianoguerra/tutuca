export type Subscriber<T> = (newValue: T, oldValue: T) => void;
export declare class State<T> {
	value: T;
	subscribers: Set<Subscriber<T>>;
	befores: Set<Subscriber<T>>;
	constructor(value: T);
	get(): T;
	set(newValue: T): void;
	update(change: (value: T) => T): void;
	before(callback: Subscriber<T>): () => void;
	subscribe(callback: Subscriber<T>): () => void;
}
