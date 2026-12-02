export class State {
	constructor(value) {
		this.value = value;
		this.subscribers = new Set();
		this.befores = new Set();
	}
	get() {
		return this.value;
	}
	set(newValue) {
		const oldValue = this.value;
		if (Object.is(newValue, oldValue)) return;
		for (const callback of [...this.befores]) callback(newValue, oldValue);
		this.value = newValue;
		for (const callback of [...this.subscribers]) callback(newValue, oldValue);
	}
	update(change) {
		this.set(change(this.value));
	}
	before(callback) {
		this.befores.add(callback);
		return () => {
			this.befores.delete(callback);
		};
	}
	subscribe(callback) {
		this.subscribers.add(callback);
		return () => {
			this.subscribers.delete(callback);
		};
	}
}
