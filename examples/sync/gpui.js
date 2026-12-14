// An example in a GPUI window, as ./gtk.js runs one in a GTK window: its root kept as its
// arguments say (./node.js: --sync relay --doc automerge:… joins a page, a terminal or a GTK
// window on that document). Run from Node, once gpui/ has its dependencies.
//
// The window's shell can't hold the document (it runs no WebAssembly, so no Automerge). So
// this process holds it, in a host with no target, and the window's host is kept the same as
// that one over a socket of this machine (./pipe.js). `entry` is the module the shell loads
// (./gpui-app.js is what it is made with): it is built knowing the socket's port.
import { createServer } from "node:net";
import process from "node:process";
import { Host } from "../../dist/tutuca.full.js";
import { runGpui } from "../../gpui/bin/app.js";
import { nodeSync } from "./node.js";
import { decoder, encode, PipeEngine } from "./pipe.js";

// How often a window is told this side is there, in milliseconds.
const PING_EVERY = 10_000;

// The arguments without what is sync's: the rest are the shell's.
const withoutSyncArgs = (argv) => {
	const rest = [];
	for (let i = 0; i < argv.length; i++) {
		if (/^--(sync|doc)=/.test(argv[i])) continue;
		if (/^--(sync|doc)$/.test(argv[i])) i += 1;
		else rest.push(argv[i]);
	}
	return rest;
};

// A server on this machine that keeps each window that connects the same as the host: its
// port, and what closes it.
const serveHost = (sync) =>
	new Promise((resolve) => {
		const server = createServer((socket) => {
			const engine = new PipeEngine({
				isKeeper: true,
				send: (message) => {
					if (!socket.destroyed) socket.write(encode(message));
				},
			});
			sync.attach(engine);
			// The shell gives up a read that got nothing in 30 seconds: it is told this side is
			// there more often than that.
			const pings = setInterval(() => {
				if (!socket.destroyed) socket.write(encode({ type: "ping" }));
			}, PING_EVERY);
			socket.setEncoding("utf8");
			socket.on(
				"data",
				decoder((message) => engine.receive(message)),
			);
			socket.on("error", () => {});
			socket.on("close", () => {
				clearInterval(pings);
				engine.detach();
				sync.engines.splice(sync.engines.indexOf(engine), 1);
			});
		});
		server.listen(0, "127.0.0.1", () =>
			resolve({ port: server.address().port, close: () => server.close() }),
		);
	});

export const runGpuiSynced = async ({
	key,
	scope,
	make,
	entry,
	argv = process.argv.slice(2),
	// Called with { host, synced } once this process keeps the root, when it keeps one.
	onKept = null,
	...gpuiOptions
}) => {
	const synced = await nodeSync({ argv, key, scope, make }).catch((error) => {
		console.error(error.message);
		process.exit(2);
	});
	let served = null;
	if (synced.mode !== null) {
		const host = new Host(synced.root, { requestTurn: (run) => setTimeout(run, 0) });
		served = await serveHost(synced.attach(host));
		onKept?.({ host, synced });
	}
	const status = await runGpui({
		...gpuiOptions,
		entry,
		argv: withoutSyncArgs(argv),
		// What the window is built knowing: where its root is kept, or that it is nowhere.
		define: { "globalThis.TUTUCA_SYNC_PORT": String(served?.port ?? null) },
		capabilities: served === null ? null : { network: { hosts: ["127.0.0.1"] } },
	});
	served?.close();
	await synced.leave();
	process.exit(status);
};
