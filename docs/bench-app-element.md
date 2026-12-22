# bench/app-element

A place in a page that asks for an app: `<tutuca-app>`. Imports nothing.

A page that shows several apps, or that shows one it doesn't know yet, needs somewhere to put
each. The element is that place and nothing more. It makes no host, defines no views and
evaluates no source. When it joins a page it asks what is around it for the app of its name,
and whoever hears the ask shows one there. A component's ask is answered by the scope it was
made in; a place's is answered by the page it is in.

- **`defineAppElement(window)`** defines `<tutuca-app>` in that window, once, and gives its
  class. The window is given: nothing here reaches for one, so a test gives jsdom's.
- **`APP_WANTED`** is the event it asks with, `"tutuca-app-wanted"`. It goes up through the
  page, and out of a shadow root the element is in. Its `detail` is an `AppPlace`.
- **`AppPlace`**: what whoever answers is given.
  - `name`: what the element's `name` says, or null.
  - `container`: where the app is shown, in the element's shadow root, so the page's styles
    don't reach the app. `document` is the container's.
  - `addStyles(text)`: a stylesheet of the place's own, before what it shows. Gives the
    `<style>`, whose text may be changed later.
  - `show(app)`: the answer, what [`app()`](porcelain-app.md) gives of the container. Gives it
    back.

```html
<tutuca-app name="counter"></tutuca-app>
```

```js
import { APP_WANTED, defineAppElement } from "./bench/app-element.js";
import { app } from "./porcelain/app.js";

defineAppElement(window);
document.addEventListener(APP_WANTED, ({ detail: place }) => {
	if (place.name !== "counter") return;
	place.show(app({ root: counterSpec.make(), container: place.container, specs: [counterSpec] }));
});
```

The listener is there before the element joins the page: the ask is an event, heard when it is
fired and not after.

## When it asks, and when it stops

- **Joining a page** asks. With no answer the place says so: `No app for "counter"`.
- **A new `name`** asks again. The app of the old name is stopped first.
- **Leaving the page** stops the app: `app.stop()`, as whoever made it says. That is
  `host.stop()`, then `target.detach()`, which is what [`host`](host.md) says a page does with
  an app it no longer shows; an app made with [`effect/app`](effect-app.md) disposes its
  runtime too.
- **Being moved** within the page keeps it. A move is a leave and a join in the same task, so
  the element looks once the task is over, and stops only what is still out.

`element.place` is the `AppPlace` it asked with last, and `element.place.app` what was shown
there: the way from the page to the host, for whoever wants to listen to it or send it
something.

## In a shadow root

An app in a place is in a shadow root, and [`target/dom`](target-dom.md) works there as it does
anywhere: it listens on its container, and what has the focus is asked of the container's root.
A place inside another shadow root asks through it, as the event is composed.

It is in the bench and not a target: it shows nothing itself. It is where one is put.

## Its types

- `ShownApp`: what is shown in a place: a `host`, its `target` and `stop()`.
- `AppElement`: the element, with `place`, `ask()` and `leave()`.
- **`placeElementIn(window)`** gives the class `<tutuca-app>` is made from, and what
  `bench/element`'s `stageElementIn` starts from, a `PlaceElement`: it calls its `leave()` when it is taken out of the page and not
  put back in the same task, and `contain(...before)` gives a new container, alone in its
  shadow root but for what goes before it.
