// An engine that keeps two hosts the same over a pipe between them: each change's ops go to
// the other side as they are made. For a host that can't hold the document itself (a GPUI
// window: its shell runs no WebAssembly, so no Automerge) and one beside it that can
// (./gpui.js, in Node): that one is the keeper, and what it has is what holds when the two
// part ways.
//
// Messages, as plain data: { type: "load" } asks the keeper for its root, { type: "root",
// plain } is it, { type: "ops", ops } a change. What carries them may say more of its own
// (./gpui.js pings), which the engine isn't given.
import { Engine, opFromData } from "../../dist/tutuca.full.js";

export class PipeEngine extends Engine {
	// send(message): gives the other side a message. isKeeper: this side has the document.
	constructor({ send, isKeeper = false }) {
		super("pipe", "shared");
		this.send = send;
		this.isKeeper = isKeeper;
		this.link = null;
		this.loading = null; // What load waits for: called with the keeper's root.
		this.held = []; // What came before attach.
	}
	// The keeper's root, asked of it. The keeper asks no one.
	load() {
		if (this.isKeeper) return null;
		return new Promise((resolve) => {
			this.loading = resolve;
			this.send({ type: "load" });
		});
	}
	attach(link) {
		this.link = link;
		for (const message of this.held.splice(0)) this.receive(message);
	}
	prepare(change) {
		return change.opsAt(this.link.plain);
	}
	commit(_change, ops) {
		if (ops.length > 0) this.send({ type: "ops", ops: ops.map((op) => op.toData()) });
	}
	detach() {
		this.link = null;
		this.held = [];
	}
	// What the other side said.
	receive(message) {
		if (message.type === "root" && this.loading !== null) {
			const loaded = this.loading;
			this.loading = null;
			loaded(message.plain);
			return;
		}
		if (this.link === null) {
			this.held.push(message);
			return;
		}
		const { link } = this;
		if (message.type === "load") this.send({ type: "root", plain: link.project() });
		else if (message.type === "root") {
			try {
				link.applyPlain(message.plain);
			} catch (error) {
				link.failed(error);
			}
		} else if (message.type === "ops") {
			try {
				link.applyOps(message.ops.map(opFromData));
			} catch (error) {
				// The two parted ways (each changed the same thing at once): the keeper's root holds.
				link.failed(error);
				this.send(this.isKeeper ? { type: "root", plain: link.project() } : { type: "load" });
			}
		}
	}
}

// Messages as lines of JSON. encode(message) is the line; decoder(receive) gives what takes
// the text as it comes, in pieces, and calls receive with each message whole.
export const encode = (message) => `${JSON.stringify(message)}\n`;
export const decoder = (receive) => {
	let text = "";
	return (piece) => {
		text += piece;
		const lines = text.split("\n");
		text = lines.pop();
		for (const line of lines) if (line !== "") receive(JSON.parse(line));
	};
};
