// What a send arg reads of where an event happened (view.js's EVENT_ARGS: dropHalf, dropIndex,
// svgPoint) and the +capture modifier: the page's geometry, read as the event arrives, so a
// handler gets plain values and never the DOM. tutuca-wasm's page glue uses these same
// functions, so both runtimes read the same.

// The half of the element with the binding the pointer is in, along axis ("y": top and
// bottom, "x": left and right): "before" or "after". "before" without a pointer position.
export const dropHalf = (event, node, axis = "y") => {
	const at = axis === "x" ? event?.clientX : event?.clientY;
	if (node === null || node === undefined || typeof at !== "number") return "before";
	const rect = node.getBoundingClientRect();
	const middle = axis === "x" ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
	return at > middle ? "after" : "before";
};

// Where among the elements selector matches inside the element with the binding the pointer
// is: how many of them have their middle above it. All of them without a pointer position.
export const dropIndex = (event, node, selector) => {
	const items = node === null || node === undefined ? [] : [...node.querySelectorAll(selector)];
	if (typeof event?.clientY !== "number") return items.length;
	return items.filter((el) => {
		const rect = el.getBoundingClientRect();
		return rect.top + rect.height / 2 < event.clientY;
	}).length;
};

const round = (v) => Math.round(v * 10) / 10;
const svgOf = (target) =>
	target?.tagName?.toLowerCase() === "svg"
		? target
		: (target?.ownerSVGElement ?? target?.closest?.("svg") ?? null);

// The point of a pointer event in its svg's viewBox coordinates, rounded to tenths: [x, y],
// or null when the event has no position or happened outside an svg.
export const svgPoint = (event) => {
	if (typeof event?.clientX !== "number") return null;
	const canvas = svgOf(event.target);
	if (canvas === null) return null;
	const ctm = canvas.getScreenCTM?.();
	if (ctm && typeof DOMPoint === "function") {
		const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
		return [round(p.x), round(p.y)];
	}
	const box = canvas.getBoundingClientRect();
	return [round(event.clientX - box.left), round(event.clientY - box.top)];
};

// +capture: the pointer is captured by the svg the event happened in, so a drag's moves and
// its release reach that svg's bindings even when the pointer leaves what was pressed. A
// synthetic event, with no pointer, captures nothing.
export const capturePointer = (event) => {
	try {
		svgOf(event?.target)?.setPointerCapture?.(event.pointerId);
	} catch {}
};
