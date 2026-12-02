# util/margaui

A stylesheet from the class names a page's views use. Imports `util/walk` and `view`.

[margaui](https://github.com/marianoguerra/margaui) compiles css in the browser for the class
names it is given. Its compiler needs them listed, and the names are in the views, so they can
be read before anything is shown.

- **`ClassNames`**, a `Walker`: after `walker.visit(view)`, `walker.classNames` is the `Set` of
  names written in the view's `class` (or `className`) attrs.
  - An `If` there gives every branch, and not its test: either may be shown.
  - Anything else there (a `Field`, a `Local`) works a name out when the view is evaluated,
    which a walk can't know. Those expressions are in `walker.dynamic`.
- **`isClassAttr(name)`**: whether an attr holds class names: `class`, or `className`.
- **`classNamesOf(target, extra = [])`**: the names of every view of a target, and those in
  `extra`, each a string of names: the ones the views work out, or the page's own.
- **`MargauiStyles(compile, style, { extra = [], later })`**: `styles.watch(target)` compiles
  the names of the views the target has, and of each it is given later (`target.onDefine`), into
  `style.textContent`. It returns what stops it. `style` is a `<style>`, or anything with a
  `textContent` to write the css to.
  - **`styles.ready`**: resolves once the style has the css for every name there is now. Await
    it before the first render, and the page is never shown without its css.
  - A view with no name the style hasn't seen compiles nothing.
  - **`later(run)`** says when to compile: it is called each time there are new names, and
    `run` compiles all there are by then. `run` may be called once for many (a debounce), or
    more than once: it compiles once. By default `queueMicrotask`: views defined one after the
    other, as at a page's start or as a module loaded later defines its own, compile once.
  - Compiles are written one after the other, so what an earlier one gives never replaces a
    later one's.
  - Views defined again (the same spec) keep the names their old views had: css for a name
    nothing uses is harmless.

`compile(classNames)` gives the css, or a promise of it. It is given: margaui's own `compile`
in a page, a function of your own in a test. So nothing here knows the package.

```js
import { compile } from "margaui";
import { MargauiStyles } from "./util/margaui.js";

const styles = new MargauiStyles(compile, document.getElementById("margaui"));
styles.watch(target); // what is defined, and what will be
defineViews(target);
await styles.ready; // the css of exactly what the target's views use
target.render(root);
```

Views that come in over a while, as modules load one by one, compile once they stop coming:

```js
const debounce = (ms) => {
	let timer;
	return (run) => {
		clearTimeout(timer);
		timer = setTimeout(run, ms);
	};
};
new MargauiStyles(compile, style, { later: debounce(500) });
```

[`../examples/margaui/`](../examples/margaui/) is the counters shown this way.

## Names a view works out

```js
li({ class: new Field("itemClass") }, ...); // "completed", "editing": not in the view
```

Three ways to have them known, the first where it can be:

- Say what the expression may give, where it is: `new Among(new Field("itemClass"), ["",
  "completed", "editing"])` (`util/walk`). The walk reads the values, and the view refuses one
  that isn't among them.
- Write the choice in the view: `new If(new Field("completed"), "completed", "")`.
- Say them as `extra`, for names that are no view's: `new MargauiStyles(compile, style,
  { extra: ["completed editing"] })`.

What still says nothing of what it may give is in `walker.dynamic`.
