// An example in a terminal: its root kept as its arguments say (./node.js), and shown on a
// terminal's target.
import { attachTerminal, Host, TuiTarget } from "../../dist/tutuca.tui.js";
import { nodeSync } from "./node.js";

// An example in a terminal, whole: its root kept as its arguments say (nodeSync), a host,
// a terminal's target with the views `views(target)` gives it, and the lines that join them.
// What is left is the host's to be given (`on`). Ctrl+C gives the terminal back, says what
// sync told meanwhile, and leaves. Arguments that say no sync there is are said, and it leaves.
export const runTerminal = async ({
	key,
	scope,
	make,
	views,
	argv = process.argv.slice(2),
	input = process.stdin,
	output = process.stdout,
	...hostOptions
}) => {
	const synced = await nodeSync({ argv, key, scope, make }).catch((error) => {
		console.error(error.message);
		process.exit(2);
	});
	const host = new Host(synced.root, {
		// How "later" happens here, and for how long a turn may run before the terminal is written.
		requestTurn: (run) => setTimeout(run, 0),
		budget: 16,
		// How an ask's time limit passes.
		wait: (milliseconds, callback) => {
			const timer = setTimeout(callback, milliseconds);
			return () => clearTimeout(timer);
		},
		...hostOptions,
	});
	synced.attach(host);
	const target = new TuiTarget();
	views(target);
	const detach = attachTerminal(target, input, output, async () => {
		detach();
		await synced.leave();
		process.exit(0);
	});
	target.render(host.root);
	host.afterTurn((root) => target.render(root));
	target.onMessage = (path, message) => host.arrive(path, message);
	return { host, target, synced };
};
