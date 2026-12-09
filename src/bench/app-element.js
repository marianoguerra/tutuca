// A place in a page that asks for an app: `<tutuca-app name="counter">`. The element makes
// nothing and evaluates nothing. When it joins a page it asks what is around it for the app of
// its name, with an event, and whoever hears it shows one there: as a component's ask is
// answered by the scope it was made in, a place's is answered by the page it is in.

// The event a place asks with. It goes up through the page, and out of a shadow root it is in.
export const APP_WANTED = "tutuca-app-wanted";

// What whoever answers is given: the name asked for, and where the app is shown. The container
// is in the element's shadow root, so the page's styles don't reach the app; `addStyles` gives
// it its own.
export class AppPlace {
	constructor(name, container) {
		this.name = name;
		this.container = container;
		this.document = container.ownerDocument;
		this.app = null; // What is shown here: null until `show`.
	}
	// A stylesheet of the place's own, before what it shows. Gives the `<style>`, whose text may
	// be changed later.
	addStyles(text) {
		const style = this.document.createElement("style");
		style.textContent = text;
		this.container.before(style);
		return style;
	}
	// The answer: what `app()` gives of this container. The element stops it when it leaves.
	show(app) {
		this.app = app;
		return app;
	}
}

// What an element that shows an app in a shadow root of its own is made from, in a window: it
// leaves (`leave()`, its own to say) when it is taken out of the page, and has a container
// there for the app.
export const placeElementIn = (window) =>
	class PlaceElement extends window.HTMLElement {
		// A move is a leave and a join in the same task: only what is still out after it has left.
		disconnectedCallback() {
			window.queueMicrotask(() => {
				if (!this.isConnected) this.leave();
			});
		}
		// A new container, alone in its shadow root but for what is given to go before it.
		contain(...before) {
			const shadow = this.shadowRoot ?? this.attachShadow({ mode: "open" });
			const container = this.ownerDocument.createElement("div");
			shadow.replaceChildren(...before, container);
			return container;
		}
	};

// Defines `<tutuca-app>` in a window, once, and gives its class. The window is given: nothing
// here reaches for one.
export const defineAppElement = (window) => {
	const defined = window.customElements.get("tutuca-app");
	if (defined !== undefined) return defined;
	class AppElement extends placeElementIn(window) {
		static observedAttributes = ["name"];
		place = null; // What it asked with last: null when it shows nothing.
		// Joining a page asks. Being moved in it doesn't: the place it has is of the same name.
		connectedCallback() {
			if (this.place?.name !== this.getAttribute("name")) this.ask();
		}
		attributeChangedCallback() {
			if (this.isConnected) this.ask();
		}
		ask() {
			this.leave();
			const container = this.contain();
			const place = new AppPlace(this.getAttribute("name"), container);
			this.place = place;
			const asked = { bubbles: true, composed: true, detail: place };
			this.dispatchEvent(new window.CustomEvent(APP_WANTED, asked));
			if (place.app === null) container.textContent = `No app for "${place.name}"`;
		}
		// The app it shows is stopped, as whoever made it says (`app.stop()`).
		leave() {
			const app = this.place?.app ?? null;
			this.place = null;
			// A stop that takes its time is nothing to wait for here.
			void app?.stop();
		}
	}
	window.customElements.define("tutuca-app", AppElement);
	return AppElement;
};
