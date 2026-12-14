// The window's side of ./gpui.js, as gpui-shell loads it: an app whose root is the one the
// process that started the shell keeps, when it keeps one, over a socket of this machine
// (./pipe.js). With nothing kept, it is the root make() gives.
// biome-ignore lint/style/useNodejsImportProtocol: the shell's module of that name, not Node's
import net from "net";
import { fittingPlain, loadFitted, Sync } from "../../dist/tutuca.full.js";
import { entered } from "../../gpui/src/backend-shell.js";
import { gpuiApp } from "../../gpui/src/shell.js";
import { decoder, encode, PipeEngine } from "./pipe.js";

// Sync copies plain data with it, and the shell has none: plain data is what JSON holds.
globalThis.structuredClone ??= (value) =>
	value === undefined ? value : JSON.parse(JSON.stringify(value));

// An engine on a socket to the port, and what reads the socket for it until it closes.
const connect = async (port) => {
	const socket = await net.connect("127.0.0.1", port);
	// One write after another: each is whole before the next starts.
	let written = Promise.resolve();
	const engine = new PipeEngine({
		send: (message) => {
			written = written.then(() => socket.write(encode(message))).catch(() => {});
		},
	});
	const take = decoder((message) => engine.receive(message));
	const text = new TextDecoder();
	const read = async () => {
		for (let bytes = await socket.read(); bytes !== null; bytes = await socket.read()) {
			entered();
			take(text.decode(bytes, { stream: true }));
		}
	};
	read().catch((error) => console.error(`sync: the socket closed (${error})`));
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
	const root = connect(port).then((connected) => {
		engine = connected;
		return loadFitted([engine], { scope, make });
	});
	return gpuiApp({
		root,
		views,
		onStart: (started) => {
			new Sync(started.host, { scope, plain: fittingPlain, on }).attach(engine);
			onStart?.(started);
		},
	});
};
