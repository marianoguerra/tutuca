# target

Where a component tree is shown. Imports `view`, `node`, `path`, `record` and `provide`.

A target is two things: **the views of each component for it**, and **how a static tree is
displayed**. A component has no views of its own. The same component is shown on another target
by defining its views there, and with no target at all it still runs.

## Target

- **`target.define(spec, { main: view, ... })`**: the named views of a component.
- **`target.onDefine((spec, views) => ...)`**: called after each `define`, those before the
  first render and those after alike. It returns what stops it. `util/margaui` compiles the css
  of new views this way.
- **`target.viewOf(instance, viewName = null, viewStack = [])`**: the view of that name. With no
  name, the first of the stack the component has, or else its `main`.
- **`target.treeOf(instance, viewName = null, inherited = new Inherited())`**: that view (the
  stack is `inherited.viewStack`), evaluated against the instance.
- **`target.render(root)`**: `display(treeOf(root))`, and the tree is kept in `target.tree`
  once it has been shown. Call it once for a still picture, or after each of the host's turns.
  Rendering the root that is showing does nothing; one whose `display` threw isn't showing, so
  rendering it again tries again.
- **`target.display(tree)`**: how this kind of target shows a tree. Each subclass writes it.
- **`target.ns`**: the namespace of the elements its trees are made of: null (HTML's) unless a
  subclass says another (`"tui"`, `"md"`). Nothing here reads it: it is for whoever writes views
  short (`porcelain/component`'s `defineViews` writes them in the tags of it).
- **`target.onMessage`**: a callback, `(path, message)`, the target calls when something that
  happened on it became a message. Whoever joins the target to a host sets it. A target calls
  it through `target.emit(path, message)`, which does nothing while nobody listens.
- **`target.dragOf(path, dragtype = null)`**: the `Drag` of the component at a path, as it is
  shown: what a target that drags makes as a drag starts.
- **`target.detach()`**: stops listening to what it shows. This one listens to nothing; the
  DOM's says how it stops.

## What every target shares

- **`join(host, target)`**: the target shows the host's root now and after each turn, and what
  happens on it arrives at the host (`onMessage`). Gives `stop()`: the host stops, and the
  target is detached and tells it nothing. Every app joins them so: `porcelain/app`, a
  terminal, a GTK or a GPUI window.
- **`Drag(path, type, value)`**: something being dragged: the component at `path`, as what
  (`type`, its element's dragtype, or null), and what was there as the drag started.
- **`itemsOf(nodes, path = new Path(), id = "t")`**: the elements and texts of a tree's nodes,
  in order, with the components among them unwrapped, as **`TreeItem`s**: `{ node, path,
  identity, id, within }`. `path` is the path of the component it is in, `identity` the id of the
  component it is the top of (null inside an element of one), and `id` where it is, the same
  from one display to the next: its key (`k<key>`), or its place, after the ids of what holds it
  and of the components it is in. A component shown twice side by side is told apart (`~2`), and
  an item that is no component is known by its steps. `within` is the ids of the components
  alone, for a target that knows its elements another way (`target/tui`). What is in an element is the target's to walk:
  `itemsOf(element.children, item.path, item.id)`.
- **`focusedIn(nodes)`**: the element that takes the focus, the first whose `focused` attr is
  true, or null.
- **`TARGET_ATTRS`**: the attrs a target reads itself and shows as nothing: `key`, `focused`,
  `draggable`, `dragtype`. A target extends it with its own (GTK's `slot`).

**`TextTarget`**, in [`extra/to-html`](extra-to-html.md), is the plainest target: it
keeps the tree as HTML text in `target.text`, and the examples below use it.

## Expressions that need a target

A view reaches the views of other components through the target, which the context carries
(`TargetViewContext`).

**`TargetViewContext(it, locals, target, inherited)`** is the context of a view evaluated for a
target: it also knows the target, so an expression can find the views of the components it
comes across, what the view inherits, and the loops of `it`'s spec. `context.copy({ locals,
inherited })` is the same context, but for what is given: other locals, or something else
inherited. `context.pushView(viewName)` is the same context, with `viewName` on top of the
stack.

- **`Render(source, viewName = null)`**: the view of a component found from `it`. The source is
  an `AbstractPath`, resolved against `it`, or another source that gives the value and the steps to
  it (`placeIn(context)`; `new Provided(name)`). The result is wrapped in a `PathNode` with the steps.
- **`RenderEach(source, viewName = null)`**: the view of every component in a
  collection, each in the `PathNode` of its step. The source is a field's name, or a source (a
  provided collection, a loop). Over a loop (`new LoopOf("visible")`), the loop of that name in
  `it`'s spec says which are shown and in which order; the ones shown keep the step of where they really are, so a click on
  the second item on the page reaches the fourth of the list if that is what it is. A component
  is known by its id, whatever the loop's `identity` says.
- **`RenderItem(viewName = null)`**: the view of the item of the `Each` it is in, a component,
  with whatever the body puts around it (a comma, buttons). The `Each`'s `PathNode` has the step to
  the item, so this one has none: it only says which component it is. The item is the only local that can be rendered: it is the
  only one a step leads to, so a component in any other local is nowhere the tree could say,
  and its events would reach whatever the steps around it do lead to. Outside an `Each` it is
  an error.
- **`PushView(viewName, child)`**: `child`, with `viewName` on the view stack. `viewName` may be
  an expression (`new Field("mode")`). Every component rendered inside, at any depth, is shown
  with that view if it has it.

The three that render give the `PathNode` the component's id as its identity (`componentPathNode`): a component's tree
is a `PathNode` with the steps from `it` that lead to it and its id, so the tree says where it came
from and which one it is.

## What a view inherits

What a component's view gets from where it is rendered is one value, an **`Inherited`**: the view
stack and the values provided to it (`{ name: value }`). `target.treeOf(instance, viewName,
inherited)` takes it, and the context carries it.

- `inherited.pushView(name)`: the same, with a view name on top.
- `inherited.below(it, steps)`: what a component rendered from `it` by those steps inherits:
  the same stack, and what `it` and every component the steps pass provide besides.
- `inherited.lookupProvided(name)`: `{ value }`, or null. Every read of a provided value goes
  through it.

A component's tree depends on the component, the view, and its `Inherited`, and on nothing
else: no path, no place. Its `PathNode`s hold steps relative to it, and a provided value is in
them as a name. So the same component renders the same tree wherever it is shown with the same
values inherited, and whatever keeps trees to reuse them can key them on those three.

## The cache

Every component's tree is asked of the target's `cache`:

- **`TreeCache`**: `treeOf(instance, view, inherited, evaluate)` gives the tree of `view` for
  `instance`, where `evaluate(inherited)` makes it. This one calls it every time: it keeps
  nothing. `clear()` forgets what it keeps: `define` calls it, as a tree may hold a view that is
  defined again.
- **`target.cache`** is a `TreeCache` unless whoever has the target sets another.
  `target.treeOf` finds the view and asks it, for the root and, through `Render`, `RenderEach`
  and `RenderItem`, for every component in it.

A cache that keeps trees is a subclass: it gives one it has when the three hold, and may hand
`evaluate` an `Inherited` of its own, one that notes what is read
([`extra/tree-cache`](extra-tree-cache.md)). Trees are made inside one another, so a cache
knows where it is without being told: nothing about it is in the context.

## The view stack

Which view a component is shown with is said by what is around it, not only by what renders it.
The context carries a stack of view names, newest first; `PushView` adds one for everything
below it, at any depth.

- A view asked for by name (`Render(abstractPath, "short")`) is that view, and a component without
  it is an error.
- Without a name, it is the first of the stack the component has, or else its `main`: a stack
  says what to show where there is a choice, and a component without that view has none.

So `PushView("edit", ...)` above a tree switches every component in it that has an edit view,
and leaves the others on `main`, while what those hold still gets `"edit"`. A push inside it,
`PushView("main", ...)`, is newer and wins below it. `target.viewOf(instance, viewName,
viewStack)` takes the stack, and `target.treeOf(instance, viewName, inherited)` the `Inherited`
that has it.

```js
target.define(noteSpec, { main: span({}, new Field("text")), edit: input({ value: new Field("text") }) });
target.define(folderSpec, {
	main: div({}, new PushView(new Field("mode"), new RenderEach("notes"))),
});
// mode "edit": every note is an input; mode "view": no note has a "view" view, so main.
```

The JSON editor (`examples/app/json.js`) is this, over a tree of values of seven specs.

Those `PathNode`s are what lets a path be rebuilt, through any depth of components, from a place in
the tree.

```js
import { pathAt } from "./node.js";
import { html } from "./porcelain/tags.js";
import { Field, Send } from "./view.js";
import { RenderEach } from "./target.js";
import { TextTarget } from "./extra/to-html.js";

const { ul, li, span, button } = html.tags;

// counterListSpec and counterSpec as in component.md
const target = new TextTarget();
target.define(counterSpec, {
	main: li({}, span({}, new Field("count")), button({ on: { click: new Send("inc") } }, "+")),
});
target.define(counterListSpec, { main: ul({}, new RenderEach("counters")) });

target.render(counterListSpec.make({ counters: [counterSpec.make(), counterSpec.make()] }));
target.text;
// <ul><li><span>0</span><button>+</button></li><li><span>0</span><button>+</button></li></ul>

// The second counter's button: ul > PathNode > li > button.
String(pathAt(target.tree, [1, 0, 1])); // ".counters[1]"
```

Joining a target to a host is three lines, written where the two meet. One display per turn,
and none when a turn changed nothing:

```js
target.render(host.root);
host.afterTurn((root) => target.render(root));
target.onMessage = (path, message) => host.arrive(path, message);
```

## Its types

- **`Views`**: the views of a component for a target, by name: `{ main: view, ... }`.
- `target.define(spec, views)`: a view is checked against the component: the fields it reads
  are the component's, each what the view takes it for, and the messages it sends are ones the
  component handles (`ViewProblem` says what is wrong, where something is).
- What is rendered is taken for a component: nothing in a view says what its source leads to.
- **`PlaceSource`**: what a `Render` can be of besides an `AbstractPath`: something that says the
  value and the steps to it (`placeIn`; a provided value). **`RenderSource`** is either.
- **`Placed`**: what `placeIn` gives: the value, and the steps to it from `it`.
- **`RenderNeeds<Src>`**: what rendering from a source needs of `it`: for an abstract path, what its
  steps need.
