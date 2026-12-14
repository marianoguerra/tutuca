// The window's side of ./gpui.js, as gpui-shell loads it: an app whose root is the one the
// process that started the shell keeps, when it keeps one, over a socket of this machine
// (./pipe.js). With nothing kept, it is the root make() gives.
// biome-ignore lint/style/useNodejsImportProtocol: the shell's module of that name, not Node's
import net from "net";
import { fittingPlain, loadFitted, Sync } from "../../dist/tutuca.full.js";
import { guarded } from "../../gpui/src/backend-shell.js";
import { gpuiApp } from "../../gpui/src/shell.js";
import { decoder, encode, PipeEngine } from "./pipe.js";

// Sync copies plain data with it, and the shell has none: plain data is what JSON holds.
globalThis.structuredClone ??= (value) =>
	value === undefined ? value : JSON.parse(JSON.stringify(value));

// An engine on a socket to the port, and what reads the socket for it until it closes, in a
// task of the shell's (cx is one's context).
const connect = async (port, cx) => {
	const socket = await net.connect("127.0.0.1", port);
	// One write after another: each is whole before the next starts.
	let written = Promise.resolve();
	const engine = new PipeEngine({
		send: (message) => {
			written = written.then(() => socket.write(encode(message))).catch(() => {});
		},
	});
	// A ping is the keeper saying it is there, for the socket: no message of the engine's.
	const take = decoder((message) => {
		if (message.type !== "ping") engine.receive(message);
	});
	const text = new TextDecoder();
	// The shell gives up a read that got nothing in 30 seconds, with the socket still open:
	// that one is read again. The keeper's pings keep it from happening; this is for when one
	// is late. A socket that closed reads as null.
	const readSome = async () => {
		for (;;) {
			try {
				return await socket.read();
			} catch (error) {
				if (!/temporarily unavailable|timed out|os error (11|35)\b/i.test(String(error)))
					throw error;
			}
		}
	};
	const read = async () => {
		for (let bytes = await readSome(); bytes !== null; bytes = await readSome()) {
			const piece = text.decode(bytes, { stream: true });
			// What the engine failed of what came is lost: the keeper is asked for its root, which
			// has it.
			guarded(
				() => take(piece),
				() => engine.send({ type: "load" }),
			);
		}
	};
	// Read in a task of the shell's: what comes is shown only when it is taken in one.
	cx.spawn(() => read().catch((error) => console.error(`sync: the socket closed (${error})`)));
	return engine;
};

// The port is what ./gpui.js built this with (it is no global as it runs: the bundle has its
// value in its place): null when nothing is kept, or when something else built it.
export const gpuiSyncedApp = ({
	scope,
	make,
	views,
	onStart = null,
	port = globalThis.TUTUCA_SYNC_PORT ?? null,
}) => {
	if (port === null) return gpuiApp({ root: make(), views, onStart });
	const tell =
		(what) =>
		({ engine, ...report }) =>
			console.warn(`sync: ${what} (${engine?.name ?? "load"})`, report.error ?? "");
	const on = { failed: tell("failed"), rejected: tell("rejected"), migrated: tell("migrated") };
	let engine = null;
	const root = async (cx) => {
		engine = await connect(port, cx);
		return loadFitted([engine], { scope, make });
	};
	return gpuiApp({
		root,
		views,
		onStart: (started) => {
			new Sync(started.host, { scope, plain: fittingPlain, on }).attach(engine);
			onStart?.(started);
		},
	});
};
