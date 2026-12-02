// The events over where something may be dropped.
export const DROP_EVENTS = ["dragenter", "dragover", "dragleave", "drop"];
// Every event a drag makes: what to listen to once something reacts to `drop`.
export const DRAG_EVENTS = ["dragstart", "dragend", ...DROP_EVENTS];

export class Drag {
	constructor(path, type, value) {
		this.path = path;
		this.type = type;
		this.value = value;
		Object.freeze(this);
	}
}

export class DragTracker {
	constructor(container, { pathOf, valueAt, dropElementOf }) {
		this.container = container;
		this.pathOf = pathOf;
		this.valueAt = valueAt;
		this.dropElementOf = dropElementOf;
		this.drag = null; // The Drag under way; null when nothing of the container's is being dragged.
		this.dragged = null;
		this.over = null;
	}
	before(domEvent) {
		if (domEvent.type === "dragstart") this.start(domEvent);
		else if (domEvent.type === "drop") {
			domEvent.preventDefault(); // Without this the browser does what it does with a drop: it opens a dropped file.
			this.mark(null);
		} else if (domEvent.type === "dragleave") {
			if (!this.container.contains(domEvent.relatedTarget ?? null)) this.mark(null);
		} else if (domEvent.type === "dragenter" || domEvent.type === "dragover")
			this.moveOver(domEvent);
	}
	after(domEvent) {
		if (domEvent.type === "dragend") this.end();
	}
	start(domEvent) {
		const dragged = domEvent.target.closest?.('[draggable="true"]') ?? null;
		if (dragged === null || !this.container.contains(dragged)) return;
		this.end();
		const path = this.pathOf(dragged);
		this.drag = new Drag(path, dragged.getAttribute("data-dragtype"), this.valueAt(path));
		this.dragged = dragged;
		dragged.setAttribute("data-dragging", "");
		if (domEvent.dataTransfer) {
			domEvent.dataTransfer.setData("text/plain", ""); // Firefox starts no drag that carries no data.
			domEvent.dataTransfer.effectAllowed = "move";
		}
	}
	moveOver(domEvent) {
		const dropElement = this.dropElementOf(domEvent.target);
		if (dropElement !== null) {
			domEvent.preventDefault();
			if (domEvent.dataTransfer)
				domEvent.dataTransfer.dropEffect = this.drag === null ? "copy" : "move";
		}
		this.mark(dropElement);
	}
	mark(dropElement) {
		if (dropElement === this.over) return;
		this.over?.removeAttribute("data-draggingover");
		this.over = dropElement;
		dropElement?.setAttribute("data-draggingover", this.drag?.type ?? "external");
	}
	end() {
		this.mark(null);
		this.dragged?.removeAttribute("data-dragging");
		this.dragged = null;
		this.drag = null;
	}
}
