// The relay of ?sync=tabs (examples/sync/sync.js): one for each example, by the worker's name,
// shared by the tabs that have it open. It keeps the root while a tab is open; each tab keeps
// its own in its storage too, and the first to come back gives it the root again.
import { Relay } from "../../dist/tutuca.full.js";

const relay = new Relay();
const ports = new Set();

const connect = (port) => {
	ports.add(port);
	port.onmessage = ({ data }) => {
		if (data.type === "load")
			port.postMessage({ type: "loaded", id: data.id, stored: relay.load() });
		else if (data.type === "push") {
			const message = relay.receive(data.batch);
			for (const each of ports) each.postMessage({ type: "message", message });
		} else if (data.type === "close") ports.delete(port);
	};
	port.start?.();
};

// A SharedWorker is told of each tab that connects; a Worker (where there is none) is one tab's.
if ("onconnect" in globalThis) globalThis.onconnect = (event) => connect(event.ports[0]);
else connect(globalThis);
