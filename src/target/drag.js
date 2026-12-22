// The events over where something may be dropped.
export const DROP_EVENTS = ["dragenter", "dragover", "dragleave", "drop"];
// Every event a drag makes: what to listen to once something reacts to `drop`.
export const DRAG_EVENTS = ["dragstart", "dragend", ...DROP_EVENTS];

export class DragTracker {
	// pathOf(element): the path of the component an element is in; dragOf(path, dragtype): the
	// Drag of it (the target's); dropElementOf(node): the element around a node that takes a drop.
	constructor(container, { pathOf, dragOf, dropElementOf }) {
		this.container = container;
		this.pathOf = pathOf;
		this.dragOf = dragOf;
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
		// What was dragged is gone from the page, taken out by what the drop did: its dragend
		// is heard by nobody.
		else if (domEvent.type === "drop" && this.dragged?.isConnected === false) this.end();
	}
	start(domEvent) {
		const dragged = domEvent.target.closest?.('[draggable="true"]') ?? null;
		if (dragged === null || !this.container.contains(dragged)) return;
		this.end();
		this.drag = this.dragOf(this.pathOf(dragged), dragged.getAttribute("data-dragtype"));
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
