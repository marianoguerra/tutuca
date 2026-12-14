// What the checks in the shell share: a check runs as the app starts, does what a user would
// (the events the shell would say, given to what the last render described), and says each
// thing it finds on the console, where bin/native.js reads it.
export const checker = () => {
	let failed = 0;
	const check = (name, actual, expected) => {
		const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
		if (a === e) console.log(`CHECK ok ${name}`);
		else {
			failed++;
			console.log(`CHECK FAILED ${name}: ${a}, expected ${e}`);
		}
	};
	return { check, done: () => console.log(`CHECK DONE ${failed}`) };
};

// Runs steps once the shell has rendered, and says it is done whatever happens. `turn` waits
// for what was done to be shown; `renders` is how many times the shell asked for a description.
export const drive =
	(steps) =>
	({ target, host, cx }) => {
		const { check, done } = checker();
		const counts = { renders: 0 };
		const describe = target.describe.bind(target);
		target.describe = () => {
			counts.renders++;
			return describe();
		};
		const turn = (ms = 80) => new Promise((resolve) => cx.timer.after(ms, resolve));
		const byText = (text) => target.find((node) => node.text === text);
		const byKey = (key) => target.find((node) => node.element.attrs.key === key)[0];
		void turn(300)
			.then(() => steps({ target, host, cx, check, turn, counts, byText, byKey }))
			.catch((error) => check(`no error (${error?.stack ?? error})`, false, true))
			.then(done);
	};
