// What a GTK view's messages may read of a drop, beside tutuca's eventDrag() and dropHalf().
// dropAmong(dragtype): where among the widgets that can be dragged as dragtype in the reacting
// widget the drop is: how many of them have their middle before the pointer, along an axis.
// All of them when there is no pointer. What dropIndex is on a page.
export class DropAmong {
	constructor(dragtype, axis = "y") {
		this.dragtype = dragtype;
		this.axis = axis;
	}
	resolve(context) {
		const bounds = context.boundsOf?.(this.dragtype) ?? [];
		const { pointer } = context.event;
		if (pointer === null || pointer === undefined) return bounds.length;
		const [start, size] = this.axis === "y" ? ["top", "height"] : ["left", "width"];
		return bounds.filter((rect) => rect[start] + rect[size] / 2 < pointer[this.axis]).length;
	}
}
export const dropAmong = (dragtype, axis = "y") => new DropAmong(dragtype, axis);
