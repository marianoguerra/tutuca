// A skateboard configurator, after Lume's (https://docs.lume.io/examples/skateboard-configurator/):
// a 3D board in a WebGL scene, a deck picture projected on the deck and trucks in a color you
// pick. The scene is Lume's custom elements, rendered by this view like any other tag; what the
// view can't say (turning the loaded glTF into elements, styling meshes the model made) is done
// by two small elements in lume-bridge.js that take attributes, so the view still drives them.
// Shift + pointer move slides the deck picture; dragging rotates the camera (Lume's rig).

import { AGENT_META, agentTool, CLASSES_META, DATA_META } from "../../src/meta/index.js";
import {
	$if,
	component,
	each,
	eventProperty,
	field,
	h,
	send,
	t,
	tag,
	targetValue,
} from "../../src/tutuca.js";
import { metaFor } from "../common/meta.js";

const { button, div, img } = tag;

// Where the original's pictures and model are: docs.lume.io serves them with CORS open.
export const ASSETS = "https://docs.lume.io/examples";
const DECK_ART = (id) =>
	`${ASSETS}/skateboard-configurator/lava-lamp-${id}-boards-maxallure-small.jpg`;
export const MODEL = `${ASSETS}/skateboard-configurator/skateboard/scene.gltf`;
export const ENVIRONMENT = `${ASSETS}/nasa-astrobee-robot/luna-station-small.jpg`;

export const DECKS = ["campanello", "montoya", "thebpanya", "perez"];
// [id, CSS color, metallic]: the buttons' colors are the trucks' paint.
export const TRUCKS = [
	["gray", "#aaaaaa", true],
	["black", "#000000", false],
	["lightpurple", "rgb(168, 100, 192)", false],
	["turquoise", "turquoise", true],
	["royalblue", "#374786", true],
	["rebeccapurple", "rgb(123, 142, 156)", true],
	["white", "#ffffff", false],
	["orange", "tomato", true],
];
const truckOf = (id) => TRUCKS.find(([t]) => t === id);

// The meshes of the model, by the names its glTF gives them.
export const DECK_MESH = "deck_basic002_0";
export const WHEELS_MESH = "wheels_basic_0";
export const TRUCKS_MESH = "trucks_basic_0";

// Narrower than this, the panel goes under the board and the camera steps back.
const BREAKPOINT = 720;

// The board as data: what's picked, without the scene's sizes and loading.
const configType = t.record({
	deck: t.enum(DECKS),
	truck: t.enum(TRUCKS.map(([id]) => id)),
	artX: t.number({ min: -1, max: 1 }),
	artY: t.number({ min: -1, max: 1 }),
});
const AGENT = {
	prompt:
		"A skateboard configurator: a 3D board whose deck shows one of four pictures and whose trucks are painted one of eight colors. The picture can be slid along the deck, as fractions of the deck's width from its center (-1 to 1).",
	tools: [
		agentTool("pick_deck", "message", ["deck"], "Show a deck picture by its id.", {
			target: "pickDeck",
		}),
		agentTool("pick_trucks", "message", ["color"], "Paint the trucks a color by its id.", {
			target: "pickTruck",
		}),
		agentTool(
			"place_art",
			"message",
			["x", "y"],
			"Slide the deck picture to x, y: fractions of the deck's width from its center, -1 to 1.",
			{ target: "placeArt" },
		),
	],
};
const DATA = {
	load: "load",
	data: "config",
	samples: {
		sunset: { deck: "perez", truck: "orange", artX: 0, artY: 0 },
		night: { deck: "thebpanya", truck: "black", artX: 0, artY: 0.1 },
	},
};

export const Skateboard = component({
	name: "Skateboard",
	meta: metaFor(
		"Skateboard",
		"🛹",
		"Pick a deck and the trucks' color for a 3D skateboard.",
		null,
		{
			// What coverClass, sceneClass and hiddenClass can be.
			[CLASSES_META]: { classes: "cover gone grabbing hidden" },
			[AGENT_META]: AGENT,
			[DATA_META]: DATA,
		},
	),
	fields: {
		deck: t.enum(DECKS),
		truck: t.enum(TRUCKS.map(([id]) => id)),
		// Where the deck picture is, as fractions of the deck's width.
		artX: t.number({ min: -1, max: 1 }),
		artY: t.number({ min: -1, max: 1 }),
		// The deck mesh's size in model units, once the model has loaded (0 before).
		deckWidth: t.number({ min: 0, sync: "none" }),
		deckHeight: t.number({ min: 0, sync: "none" }),
		// What has to load before the scene shows: the model, the deck picture on it, and the
		// environment and thumbnails.
		modelLoaded: t.boolean({ sync: "none" }),
		artLoaded: t.boolean({ sync: "none" }),
		assetsLoaded: t.boolean({ sync: "none" }),
		// loading → revealing (the cover fades) → shown; failed when something didn't load.
		phase: t.enum(["loading", "revealing", "shown", "failed"], { sync: "none" }),
		problem: t.string({ sync: "none" }),
		// The window's size and the panel's, which the page reports (main.js).
		viewportWidth: t.number({ min: 0, default: 1280, sync: "none" }),
		viewportHeight: t.number({ min: 0, default: 800, sync: "none" }),
		panelWidth: t.number({ min: 0, sync: "none" }),
		panelHeight: t.number({ min: 0, sync: "none" }),
		grabbing: t.boolean({ sync: "none" }),
	},
	invariants: {
		shownOnlyLoaded() {
			return this.phase === "loading" || this.phase === "failed" || this.ready;
		},
	},
	queries: {
		// What's picked and what can be, for an agent.
		get summary() {
			const [, color, metal] = truckOf(this.truck);
			return [
				`Deck: ${this.deck} (decks: ${DECKS.join(", ")}).`,
				`Trucks: ${this.truck}, ${color}${metal ? ", metallic" : ""} (colors: ${TRUCKS.map(([id]) => id).join(", ")}).`,
				`Picture at ${this.artX.toFixed(2)}, ${this.artY.toFixed(2)} deck widths from the center.`,
				this.phase === "shown" ? "The scene is showing." : `The scene is ${this.phase}.`,
			].join("\n");
		},
		get config() {
			return { deck: this.deck, truck: this.truck, artX: this.artX, artY: this.artY };
		},
		get ready() {
			return this.modelLoaded && this.artLoaded && this.assetsLoaded;
		},
		get narrow() {
			return this.viewportWidth <= BREAKPOINT;
		},
		get covered() {
			return this.phase !== "shown";
		},
		get spinning() {
			return this.phase === "loading";
		},
		get failed() {
			return this.phase === "failed";
		},
		get coverClass() {
			return this.phase === "revealing" ? "cover gone" : "cover";
		},
		get hiddenClass() {
			return this.phase === "revealing" || this.phase === "shown" ? "" : "hidden";
		},
		get sceneClass() {
			return this.grabbing ? "grabbing" : "";
		},
		// The scene is wider (taller on narrow screens) than the window by the panel, so its
		// center, where the board is, is the middle of what the panel leaves.
		get sceneStyle() {
			return `--ui-width:${this.panelWidth}px;--ui-height:${this.panelHeight}px`;
		},
		get sceneHeight() {
			return this.viewportHeight + (this.narrow ? this.panelHeight : 0);
		},
		get rigDistance() {
			return this.narrow ? 1200 : 800;
		},
		// The model is less than a unit long: scaled by the scene's height it about fits.
		get boardScale() {
			const s = this.sceneHeight * 1.3;
			return `${s} ${s} ${s}`;
		},
		get artSrc() {
			return DECK_ART(this.deck);
		},
		get artPosition() {
			return `${this.artX * this.deckWidth} ${this.artY * this.deckWidth} 0.3`;
		},
		// The projector looks along the deck, which lies rotated in the model.
		get artSize() {
			return `${this.deckHeight} ${this.deckWidth}`;
		},
		get truckColor() {
			return truckOf(this.truck)[1];
		},
		get truckMetalness() {
			return truckOf(this.truck)[2] ? 1 : 0;
		},
		get deckButtons() {
			return DECKS.map((id) => ({
				id,
				src: DECK_ART(id),
				pressed: String(id === this.deck),
				label: `Deck ${id}`,
			}));
		},
		get truckRows() {
			const buttons = TRUCKS.map(([id, color]) => ({
				id,
				style: `background:${color}`,
				pressed: String(id === this.truck),
				label: `Trucks ${id}`,
			}));
			return [{ buttons: buttons.slice(0, 4) }, { buttons: buttons.slice(4) }];
		},
		// What the page fetches before it shows: the environment and the thumbnails.
		get preloads() {
			return [ENVIRONMENT, ...DECKS.map(DECK_ART)];
		},
	},
	view: div(
		{
			class: "configurator",
			"on:pointermove+shift": send(
				"slideArt",
				eventProperty("movementX"),
				eventProperty("movementY"),
			),
			"on:lumetree": send("modelLoaded", eventProperty("detail")),
		},
		$if(
			field("covered"),
			div(
				{ class: field("coverClass") },
				$if(field("spinning"), h("loading-icon", {}), ""),
				$if(field("failed"), div({ class: "problem" }, field("problem")), ""),
			),
			"",
		),
		div(
			{
				id: "sceneContainer",
				class: field("sceneClass"),
				style: field("sceneStyle"),
				"on:pointerdown": send("grab", eventProperty("isPrimary")),
				"on:pointerup": send("release", eventProperty("isPrimary")),
			},
			h(
				"lume-scene",
				{
					class: field("hiddenClass"),
					webgl: true,
					"enable-css": "true",
					perspective: 800,
					"shadowmap-type": "pcfsoft",
					"physically-correct-lights": "true",
					environment: ENVIRONMENT,
					background: ENVIRONMENT,
					"background-blur": "0.035",
					"equirectangular-background": "true",
				},
				h("lume-ambient-light", { color: "#ffffff", intensity: 0.5 }),
				h(
					"lume-camera-rig",
					{
						"align-point": "0.5 0.5",
						"dolly-speed": "0",
						distance: field("rigDistance"),
						"max-distance": "5000",
						"min-distance": "0.2",
						"max-vertical-angle": "30",
						"min-vertical-angle": "-30",
						"max-horizontal-angle": "40",
						"min-horizontal-angle": "-40",
					},
					h(
						"lume-point-light",
						{
							color: "white",
							size: "0 0 0",
							position: "800 0 800",
							intensity: 2000,
							"shadow-map-width": "2048",
							"shadow-map-height": "2048",
							"shadow-radius": "10",
							"shadow-bias": "-0.001",
							"shadow-camera-far": "3000",
							slot: "camera-child",
						},
						h("lume-mesh", {
							has: "sphere-geometry basic-material",
							size: "10 10 10",
							"mount-point": "0.5 0.5 0.5",
							color: "white",
							"receive-shadow": "false",
							"cast-shadow": "false",
							style: "pointer-events: none",
						}),
					),
				),
				h(
					"lume-element3d",
					{ "align-point": "0.5 0.5" },
					h("lume-gltf-model", { id: "skateboardModel", src: MODEL, visible: false }),
					// gltf-to-lume puts the model's meshes in here, as elements.
					h("lume-element3d", {
						id: "skateboard",
						scale: field("boardScale"),
						rotation: "90 90 0",
					}),
					h(
						"lume-element3d",
						{ id: "projectorContainer", scale: field("boardScale") },
						h("lume-texture-projector", {
							id: "deck-projector",
							src: field("artSrc"),
							position: field("artPosition"),
							size: field("artSize"),
							"mount-point": "0.5 0.5",
							scale: "0.88 1.015 1",
						}),
					),
				),
			),
			// What the view can't say with Lume's elements: the model's meshes as elements, and
			// what they look like (lume-bridge.js).
			h("gltf-to-lume", { model: "skateboardModel", into: "skateboard" }),
			h("lume-mesh-props", {
				select: `#${DECK_MESH}`,
				"texture-projectors": "#deck-projector",
				roughness: "0.3",
			}),
			h("lume-mesh-props", { select: `#${WHEELS_MESH}`, roughness: "0.4", color: "#cccccc" }),
			h("lume-mesh-props", {
				select: `#skateboard lume-mesh:not(#${DECK_MESH}, #${WHEELS_MESH}, #${TRUCKS_MESH})`,
				roughness: "0.15",
				metalness: "1",
				color: "#aaaaaa",
			}),
			h("lume-mesh-props", {
				select: `#${TRUCKS_MESH}`,
				roughness: "0.15",
				color: field("truckColor"),
				metalness: field("truckMetalness"),
			}),
		),
		div(
			{ id: "ui", class: field("hiddenClass") },
			div(
				{ id: "uiInner" },
				tag.h1({}, "Deck"),
				div(
					{ id: "deckImgs" },
					div(
						{ class: "row" },
						each(
							field("deckButtons"),
							button(
								{
									class: "thumb",
									value: field("id"),
									title: field("label"),
									"aria-label": field("label"),
									"aria-pressed": field("pressed"),
									"on:click": send("pickDeck", targetValue()),
								},
								img({ draggable: "false", id: field("id"), src: field("src"), alt: "" }),
							),
						),
					),
				),
				tag.h1({}, "Trucks"),
				div(
					{ id: "truckBtns" },
					each(
						field("truckRows"),
						div(
							{ class: "row" },
							each(
								field("buttons"),
								button({
									class: "thumb",
									value: field("id"),
									style: field("style"),
									title: field("label"),
									"aria-label": field("label"),
									"aria-pressed": field("pressed"),
									"on:click": send("pickTruck", targetValue()),
								}),
							),
						),
					),
				),
			),
		),
	),
	on: {
		pickDeck: {
			pure: true,
			args: [t.string()],
			run(next, [id]) {
				if (DECKS.includes(id)) next.deck = id;
			},
		},
		pickTruck: {
			pure: true,
			args: [t.string()],
			run(next, [id]) {
				if (truckOf(id) !== undefined) next.truck = id;
			},
		},
		placeArt: {
			pure: true,
			args: [t.number({ min: -1, max: 1 }), t.number({ min: -1, max: 1 })],
			run(next, [x, y]) {
				next.artX = clamp(x);
				next.artY = clamp(y);
			},
		},
		// A config, as config gives it.
		load: {
			pure: true,
			args: [configType],
			run(next, [config]) {
				Object.assign(next, config);
			},
		},
		// Shift + pointer move: the picture follows the pointer, a window's width a deck's width.
		slideArt: {
			args: [t.number(), t.number()],
			run(next, [dx, dy]) {
				if (this.viewportWidth === 0) return;
				next.artX = clamp(this.artX + dx / this.viewportWidth);
				next.artY = clamp(this.artY + dy / this.viewportWidth);
			},
		},
		grab: {
			args: [t.boolean()],
			run(next, [primary]) {
				if (primary) next.grabbing = true;
			},
		},
		release: {
			args: [t.boolean()],
			run(next, [primary]) {
				if (primary) next.grabbing = false;
			},
		},
		resized: {
			args: [t.number({ min: 0 }), t.number({ min: 0 })],
			run(next, [width, height]) {
				next.viewportWidth = width;
				next.viewportHeight = height;
			},
		},
		panelResized: {
			args: [t.number({ min: 0 }), t.number({ min: 0 })],
			run(next, [width, height]) {
				next.panelWidth = width;
				next.panelHeight = height;
			},
		},
		// gltf-to-lume made the model's elements: { meshes: { name: [x, y, z] } }, their sizes.
		modelLoaded: {
			args: [t.any()],
			emits: { ask: ["artLoaded", "preload"] },
			run(next, [detail], ctx) {
				const size = detail?.meshes?.[DECK_MESH];
				if (!Array.isArray(size)) {
					fail(next, "The model has no deck.");
					return;
				}
				next.deckWidth = size[0];
				next.deckHeight = size[1];
				next.modelLoaded = true;
				ctx.ask("artLoaded", [`#${DECK_MESH}`]);
				ctx.ask("preload", this.preloads);
			},
		},
	},
	answers: {
		artLoaded: {
			ok(next, _args, ctx) {
				next.artLoaded = true;
				reveal(next, ctx);
			},
			error(next, [error]) {
				fail(next, `The deck picture didn't load: ${error?.message ?? error}`);
			},
		},
		preload: {
			ok(next, _args, ctx) {
				next.assetsLoaded = true;
				reveal(next, ctx);
			},
			error(next, [error]) {
				fail(next, `Something didn't load: ${error?.message ?? error}`);
			},
		},
		// The cover has faded out.
		wait: {
			ok(next) {
				if (next.phase === "revealing") next.phase = "shown";
			},
		},
	},
});

const clamp = (v) => Math.max(-1, Math.min(1, v));
const fail = (next, problem) => {
	next.phase = "failed";
	next.problem = problem;
};
// Once everything has loaded, the cover fades for a second, then goes.
const reveal = (next, ctx) => {
	if (next.phase !== "loading" || !(next.modelLoaded && next.artLoaded && next.assetsLoaded))
		return;
	next.phase = "revealing";
	ctx.ask("wait", [1000]);
};

export const skateboardComponents = { Skateboard };
