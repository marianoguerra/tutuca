import type { Host } from "../host.js";
import type { AnyInstance } from "../record.js";
import type { DomTarget } from "../target/dom.js";
// The event a place asks with. It goes up through the page, and out of a shadow root it is in.
export declare const APP_WANTED: "tutuca-app-wanted";
// What is shown in a place: what `app()` gives, `porcelain/app`'s or `effect/app`'s.
export interface ShownApp {
	host: Host<AnyInstance>;
	target: DomTarget;
	stop(): void | Promise<void>;
}
// What whoever answers is given: the name asked for, and where the app is shown.
export declare class AppPlace {
	constructor(name: string | null, container: globalThis.Element);
	name: string | null;
	container: globalThis.Element;
	document: Document;
	// What is shown here: null until `show`.
	app: ShownApp | null;
	// A stylesheet of the place's own, before what it shows.
	addStyles(text: string): HTMLStyleElement;
	// The answer: what `app()` gives of this container.
	show<A extends ShownApp>(app: A): A;
}
// An element that shows an app in a shadow root of its own.
export interface PlaceElement extends HTMLElement {
	// What it does when it is taken out of the page: its own to say.
	leave(): void;
	// A new container, alone in its shadow root but for what is given to go before it.
	contain(...before: Node[]): HTMLDivElement;
}
// What such an element is made from, in a window.
export declare const placeElementIn: (window: Window & typeof globalThis) => {
	new (): PlaceElement;
};
// `<tutuca-app>`, as a window has it defined.
export interface AppElement extends PlaceElement {
	place: AppPlace | null;
	ask(): void;
}
// Defines `<tutuca-app>` in a window, once, and gives its class.
export declare const defineAppElement: (window: Window & typeof globalThis) => {
	new (): AppElement;
};
