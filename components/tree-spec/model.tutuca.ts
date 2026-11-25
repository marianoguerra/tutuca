// model.js as pure-tutuca helpers: from the tree spec's exported JSON (spec/tree/export.rkt) to
// what the components are made of. A state is a snapshot, so everything a view shows about it
// is worked out here, once: where each instance is drawn, where each message's address leads
// under the scenario's policy, and the arrows. index.tutuca.ts's load messages make the
// components from it (model.js's worldOf and explorerOf, which make them with a scope's C).
//
// What differs from model.js, by what pure-tutuca says:
// - The JSON is read once into typed records (stateOf), each walk then structural recursion
//   over them; model.js reads the JSON as it goes.
// - Ghost places (cleared items) are found by their parent's id and their slot and item
//   indexes, where model.js keys a Map by the item object.
// - Math.hypot is written out as V8 computes it (the largest magnitude scaled out, a
//   compensated sum, one sqrt), which pure-js has, so the curves are V8's to the bit.
import { get, itemsOf, kindOf, toJson } from "tutuca/data";

// Geometry, in SVG units: a node's box, the room each leaf takes, and the rows.
export const NODE_W = 128;
export const NODE_H = 54;
export const COL = 148;
export const ROW = 104;
export const MARGIN = 24;

// ---- the exported JSON, typed --------------------------------------------------------
export type Step = { slot: string; key: string; text: string };
export type Anchor = { sender: number; rel: Step[] };
export type Address = { host: boolean; id: number; path: Step[]; anchor: Anchor | null };
export type MessageResult = { kind: string; value: string };
export type StateMessage = {
	mode: string;
	name: string;
	args: string[];
	request: number | null;
	urgent: boolean;
	result: MessageResult | null;
	from: Address;
	to: Address;
	hop: boolean;
	/** Whether it has an expected route (model.js: m.expected !== null). */
	expected: boolean;
};
export type StateLocal = { name: string; value: string };
export type StateItem = { key: string; cleared: boolean; node: StateNode | null };
export type StateSlot = { name: string; type: string; items: StateItem[] };
export type StateNode = {
	kind: string;
	id: number;
	control: string;
	locals: StateLocal[];
	slots: StateSlot[];
};
export type StateObservation = { kind: string; text: string; bad: boolean };
export type State = {
	tree: StateNode;
	queue: StateMessage[];
	inflight: StateMessage[];
	script: string[];
	obs: StateObservation[];
	quiescent: boolean;
};

export function stringOf(v: unknown): string {
	return typeof v === "string" ? v : "";
}
export function numberOf(v: unknown): number {
	return typeof v === "number" ? v : 0;
}
function booleanOf(v: unknown): boolean {
	return v === true;
}
export function stringsOf(v: unknown): string[] {
	return itemsOf(v).map((x) => String(x));
}
function stepOf(v: unknown): Step {
	return {
		slot: stringOf(get(v, "slot")),
		key: stringOf(get(v, "key")),
		text: stringOf(get(v, "text")),
	};
}
function addressOf(v: unknown): Address {
	const anchor = get(v, "anchor");
	return {
		host: booleanOf(get(v, "host")),
		id: numberOf(get(v, "id")),
		path: itemsOf(get(v, "path")).map((s) => stepOf(s)),
		anchor:
			kindOf(anchor) === "object"
				? {
						sender: numberOf(get(anchor, "sender")),
						rel: itemsOf(get(anchor, "rel")).map((s) => stepOf(s)),
					}
				: null,
	};
}
function stateMessageOf(v: unknown): StateMessage {
	const request = get(v, "request");
	const result = get(v, "result");
	const expected = get(v, "expected");
	return {
		mode: stringOf(get(v, "mode")),
		name: stringOf(get(v, "name")),
		args: stringsOf(get(v, "args")),
		request: typeof request === "number" ? request : null,
		urgent: booleanOf(get(v, "urgent")),
		result:
			kindOf(result) === "object"
				? { kind: String(get(result, "kind")), value: String(get(result, "value")) }
				: null,
		from: addressOf(get(v, "from")),
		to: addressOf(get(v, "to")),
		hop: booleanOf(get(v, "hop")),
		expected: expected !== null && expected !== undefined,
	};
}
function nodeOf(v: unknown): StateNode {
	const slots: StateSlot[] = [];
	for (const slot of itemsOf(get(v, "slots"))) {
		const items: StateItem[] = [];
		for (const item of itemsOf(get(slot, "items"))) {
			const node = get(item, "node");
			items.push({
				key: stringOf(get(item, "key")),
				cleared: booleanOf(get(item, "cleared")),
				node: kindOf(node) === "object" ? nodeOf(node) : null,
			});
		}
		slots.push({ name: stringOf(get(slot, "name")), type: stringOf(get(slot, "type")), items });
	}
	return {
		kind: stringOf(get(v, "kind")),
		id: numberOf(get(v, "id")),
		control: stringOf(get(v, "control")),
		locals: itemsOf(get(v, "locals")).map((l) => ({
			name: stringOf(get(l, "name")),
			value: stringOf(get(l, "value")),
		})),
		slots,
	};
}
/** One exported state, read. */
export function stateOf(v: unknown): State {
	return {
		tree: nodeOf(get(v, "tree")),
		queue: itemsOf(get(v, "queue")).map((m) => stateMessageOf(m)),
		inflight: itemsOf(get(v, "inflight")).map((m) => stateMessageOf(m)),
		script: stringsOf(get(v, "script")),
		obs: itemsOf(get(v, "obs")).map((o) => ({
			kind: stringOf(get(o, "kind")),
			text: stringOf(get(o, "text")),
			bad: booleanOf(get(o, "bad")),
		})),
		quiescent: booleanOf(get(v, "quiescent")),
	};
}

// ---- the tree -----------------------------------------------------------------
export function stepText(slot: Readonly<StateSlot>, item: Readonly<StateItem>): string {
	if (slot.type === "field") return slot.name;
	return `${slot.name}[${slot.type === "map" ? toJson(item.key, 0) : item.key}]`;
}
function pathKey(steps: Readonly<Step[]>): string {
	return steps.map((s) => `${s.slot}:${s.key}`).join("/");
}
/** Where a ghost (a cleared place) is: its parent, its slot's index and its own. */
export function ghostKey(parent: number, slot: number, item: number): string {
	return `${parent}/${slot}/${item}`;
}

export type Point = { x: number; y: number };
export type Placed = { x: number; y: number; id: number; path: Step[] };
export type Layout = {
	nodes: { [id: string]: Placed };
	byPath: { [path: string]: number };
	ghosts: { [place: string]: Point };
	column: number;
	host: Point;
	width: number;
	height: number;
};

// Tidy layout: leaves (and cleared places) take the next column, a parent sits above the middle
// of its children. Rows start at 1: row 0 is the host's. Columns and rows, until layout turns
// them into SVG units.
function place(
	node: Readonly<StateNode>,
	depth: number,
	steps: Readonly<Step[]>,
	lay: Layout,
): number {
	const xs: number[] = [];
	let si = 0;
	for (const slot of node.slots) {
		let ii = 0;
		for (const item of slot.items) {
			const step = { slot: slot.name, key: item.key, text: "" };
			const child = item.node;
			if (child !== null) xs.push(place(child, depth + 1, [...steps, step], lay));
			else {
				const x = lay.column;
				lay.column = lay.column + 1;
				lay.ghosts[ghostKey(node.id, si, ii)] = { x, y: depth + 1 };
				xs.push(x);
			}
			ii = ii + 1;
		}
		si = si + 1;
	}
	const first = xs[0];
	const last = xs[xs.length - 1];
	let x = 0;
	if (first === undefined || last === undefined) {
		x = lay.column;
		lay.column = lay.column + 1;
	} else x = (first + last) / 2;
	lay.nodes[String(node.id)] = { x, y: depth, id: node.id, path: [...steps] };
	lay.byPath[pathKey(steps)] = node.id;
	return x;
}
function px(x: number): number {
	return MARGIN + x * COL + NODE_W / 2;
}
function py(y: number): number {
	return MARGIN + y * ROW + NODE_H / 2;
}
export function layout(root: Readonly<StateNode>): Layout {
	const lay: Layout = {
		nodes: {},
		byPath: {},
		ghosts: {},
		column: 0,
		host: { x: 0, y: 0 },
		width: 0,
		height: 0,
	};
	place(root, 1, [], lay);
	const nodes: { [id: string]: Placed } = {};
	for (const [id, pl] of Object.entries(lay.nodes))
		nodes[id] = { x: px(pl.x), y: py(pl.y), id: pl.id, path: [...pl.path] };
	const ghosts: { [place: string]: Point } = {};
	for (const [k, pl] of Object.entries(lay.ghosts)) ghosts[k] = { x: px(pl.x), y: py(pl.y) };
	const depth = Math.max(...Object.entries(nodes).map(([, pl]) => pl.y), py(1));
	const top = nodes[String(root.id)];
	return {
		nodes,
		byPath: lay.byPath,
		ghosts,
		column: lay.column,
		host: { x: top === undefined ? 0 : top.x, y: py(0) },
		width: MARGIN * 2 + Math.max(lay.column, 1) * COL,
		height: depth + NODE_H / 2 + MARGIN,
	};
}

// ---- addresses ----------------------------------------------------------------
export function addressText(a: Readonly<Address>): string {
	if (a.host) return "host";
	const at = a.path.length === 0 ? "root" : a.path.map((s) => s.text).join(".");
	return `${at} #${a.id}`;
}

function nodeAt(lay: Readonly<Layout>, id: number): Placed | null {
	const pl = lay.nodes[String(id)];
	return pl === undefined ? null : { x: pl.x, y: pl.y, id: pl.id, path: [...pl.path] };
}
function nodeAtPath(lay: Readonly<Layout>, steps: Readonly<Step[]>): Placed | null {
	const id = lay.byPath[pathKey(steps)];
	return id === undefined ? null : nodeAt(lay, id);
}

// Where an address leads under a policy: status ok, misroute (another instance than the one
// recorded), stale (refused for that), orphaned (nothing) or host; id -1 for none.
export type Resolved = { pos: Point | null; id: number; status: string };
function foundAt(pl: Readonly<Placed> | null, a: Readonly<Address>): Resolved {
	if (pl === null) return { pos: null, id: -1, status: "orphaned" };
	return { pos: { x: pl.x, y: pl.y }, id: pl.id, status: pl.id === a.id ? "ok" : "misroute" };
}
function resolve(lay: Readonly<Layout>, a: Readonly<Address>, policy: string): Resolved {
	if (a.host) return { pos: { x: lay.host.x, y: lay.host.y }, id: -1, status: "host" };
	const atPath = nodeAtPath(lay, a.path);
	if (policy === "by-path") return foundAt(atPath, a);
	if (policy === "by-path-checked") {
		if (atPath !== null && atPath.id !== a.id) return { pos: null, id: atPath.id, status: "stale" };
		return foundAt(atPath, a);
	}
	if (policy === "anchored") {
		const anchor = a.anchor;
		if (anchor === null) return foundAt(nodeAt(lay, a.id), a);
		const sender = nodeAt(lay, anchor.sender);
		if (sender === null) return foundAt(null, a);
		return foundAt(nodeAtPath(lay, [...sender.path, ...anchor.rel]), a);
	}
	return foundAt(nodeAt(lay, a.id), a);
}

function posOf(lay: Readonly<Layout>, a: Readonly<Address>): Point | null {
	if (a.host) return { x: lay.host.x, y: lay.host.y };
	const pl = nodeAt(lay, a.id) ?? nodeAtPath(lay, a.path);
	return pl === null ? null : { x: pl.x, y: pl.y };
}

function statusNote(r: Readonly<Resolved>, a: Readonly<Address>): string {
	if (r.status === "ok") return `reaches #${r.id}`;
	if (r.status === "host") return "reaches the host";
	if (r.status === "misroute") return `reaches #${r.id}, not #${a.id}`;
	if (r.status === "stale") return `stale: #${r.id} is where #${a.id} was`;
	return "orphaned: reaches nothing";
}

/** Math.hypot(a, b) as V8 computes it: exact operations only, so the same everywhere. */
function hypot(a: number, b: number): number {
	const x = Math.abs(a);
	const y = Math.abs(b);
	const max = Math.max(x, y);
	if (max === 0) return 0;
	const n = x / max;
	const m = y / max;
	const s1 = n * n;
	const sum1 = s1;
	const c1 = sum1 - s1;
	const s2 = m * m - c1;
	const sum2 = sum1 + s2;
	return Math.sqrt(sum2) * max;
}
function edgePoint(center: Readonly<Point>, toward: Readonly<Point>): Point {
	const dx = toward.x - center.x;
	const dy = toward.y - center.y;
	const sx = dx === 0 ? 1 / 0 : NODE_W / 2 / Math.abs(dx);
	const sy = dy === 0 ? 1 / 0 : NODE_H / 2 / Math.abs(dy);
	const s = Math.min(sx, sy, 1);
	return { x: Math.round(center.x + dx * s), y: Math.round(center.y + dy * s) };
}
// A curve from a to b, bent by bend; a loop when they're the same point.
function curve(a: Readonly<Point>, b: Readonly<Point>, bend: number): string {
	if (a.x === b.x && a.y === b.y) {
		const x = a.x + NODE_W / 2;
		return `M ${x} ${a.y - 10} C ${x + 50} ${a.y - 40}, ${x + 50} ${a.y + 40}, ${x} ${a.y + 10}`;
	}
	const mx = (a.x + b.x) / 2;
	const my = (a.y + b.y) / 2;
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len = hypot(dx, dy);
	const cx = mx - (dy / len) * bend;
	const cy = my + (dx / len) * bend;
	// End at the box's edge, not its middle.
	const end = edgePoint(b, { x: cx, y: cy });
	const start = edgePoint(a, { x: cx, y: cy });
	return `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`;
}

export type RouteArrow = { d: string; status: string; msg: number };
export type Route = { note: string; status: string; arrows: RouteArrow[] };

// What a message shows and the arrows it draws.
export function routeOf(
	lay: Readonly<Layout>,
	m: Readonly<StateMessage>,
	policy: string,
	index: number,
): Route {
	const from = posOf(lay, m.from);
	if (m.hop) {
		const last = resolve(lay, m.to, policy);
		const lastPos = last.pos === null ? null : nodeAt(lay, last.id);
		if (lastPos === null) {
			const lost = m.expected;
			return {
				note: lost ? "lost: its last hop is gone" : "orphaned: its sender is gone",
				status: lost ? "misroute" : "orphaned",
				arrows: [],
			};
		}
		// Its parent's place, or the host's at the root.
		const up = lastPos.path.length === 0 ? null : nodeAtPath(lay, lastPos.path.slice(0, -1));
		const next: Point = up === null ? { x: lay.host.x, y: lay.host.y } : { x: up.x, y: up.y };
		const to = up === null ? "the host" : `#${up.id}`;
		return {
			note: `bubbles up to ${to}`,
			status: "ok",
			arrows: [{ d: curve(lastPos, next, 30 + index * 6), status: m.mode, msg: index }],
		};
	}
	const r = resolve(lay, m.to, policy);
	const arrows: RouteArrow[] = [];
	const bend = 30 + index * 8;
	const pos = r.pos;
	if (from !== null && pos !== null)
		arrows.push({
			d: curve(from, pos, bend),
			status: r.status === "misroute" ? "misroute" : m.mode,
			msg: index,
		});
	// Where the address was meant to go, when that's somewhere else.
	const meant = m.to.host ? null : nodeAt(lay, m.to.id);
	if (from !== null && meant !== null && (pos === null || r.id !== meant.id))
		arrows.push({ d: curve(from, meant, -bend), status: "meant", msg: index });
	return { note: statusNote(r, m.to), status: r.status, arrows };
}
