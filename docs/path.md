# path

Where something is inside a value. Imports nothing; works on plain objects and arrays.

## Steps

A step goes from a value (a component, usually) to something it holds.

| Step | Leads to | Prints as |
|---|---|---|
| `FieldStep(name)` | the value in a field | `.name` |
| `IndexStep(field, index)` | the item at a position of the list in a field | `.field[2]` |
| `KeyStep(field, key)` | the item at a key of the map (a plain object) in a field | `.field{"key"}` |
| `EntryStep(key)` | the entry at a position or key of the value itself | `[2]` |
| `SelectedItemStep(field, keyField)` | the item of `field` that the value's `keyField` names now | `.field[.keyField]` |

The first four say **where**: each is a `PlaceStep`, which is what it resolves to and moves a
walk by one value. A subclass of `PlaceStep` says how it reads there (`get`) and writes there
(`set`). An `EntryStep` is where a path says it when what holds the item is reached some other way
than a field (a provided value's item). The last says **how to find it**, and the answer changes as the value does:
it resolves to the `IndexStep` or `KeyStep` that `stepOf(collection, field, key)` gives, by
whether the collection is a list or a map: the item's index or its key. Which item that is
depends on the value, so this step can only be resolved, not followed. A later module adds a step that goes elsewhere than below: `provide`'s
`ProvidedStep`, to what a component above provides.

## Walks

A path is followed by a **`Walk`**, from the root: `walk.values`, every value it passed, the root
first, and `walk.places`, where each of them really is, as a `Path` of only the steps that say
where (null where a step found no place). A step says how it moves a walk: `step.follow(walk)`.
One that says where moves it to the value it leads to, one place further. A `ProvidedStep` looks
back along the values for its provider, and moves the walk there.

`path.walk(root)` is the whole walk. `getIn` is its last value, undefined when a step finds
nothing; `locate(root)` its last place,
where the path really leads (the same path, for one of only the steps that say where); `setIn`
sets at that place.

## Concrete and abstract

What is *abstract* has something left to fill in; `resolve` fills it from what it is given and
gives the *concrete* one of the same kind. An `AbstractPath` resolved against a value is a
`Path`, as an `AbstractMessage` resolved against an event is a `Message` (`message`).

- A **`Path`** is concrete: no `SelectedItemStep`. It is what reads and writes: `walk(root)`,
  `getIn(root)`, `locate(root)`, `setIn(draft, value)`, `parent()`, `ancestors()`,
  `concat(path)`, `append(step)`, `equals(path)`. `parent()` is the path one step shorter, null
  for the root's, which has none; `ancestors()` is every shorter path, nearest first, ending
  with the root's. Its ancestors are its prefixes: the way it
  went, which, through a provided value, isn't where the value is.
  Concrete as it is, a path may hold a `ProvidedStep`, which says how to look and not where:
  where the value really is is the place `locate(root)` gives, a path of only steps that say
  where.
- An **`AbstractPath`** is abstract: written by a person, relative to a value, and may hold a
  `SelectedItemStep`. `abstractPath.resolve(value)` reads the value as it is now and returns a `Path`.

`setIn` changes its first argument in place and returns the root (which is the new value itself
when the path is the root's). It is meant for an immer draft; here a plain object does.

## Example

```js
import { IndexStep, Path, SelectedItemStep, AbstractPath } from "./path.js";

const app = {
	current: 1,
	trips: [{ city: "Lima" }, { city: "Oslo", stops: [{ name: "Fjord" }] }],
};

const stop = new Path([new IndexStep("trips", 1), new IndexStep("stops", 0)]);
String(stop); // ".trips[1].stops[0]"
stop.getIn(app); // { name: "Fjord" }
stop.ancestors().map(String); // [".trips[1]", "·"]
stop.setIn(app, { name: "Pier" }); // app, with the stop replaced

const currentTrip = new AbstractPath([new SelectedItemStep("trips", "current")]);
String(currentTrip.resolve(app)); // ".trips[1]"
app.current = 0;
String(currentTrip.resolve(app)); // ".trips[0]": same abstract path, another path
```

## Where each is used later

- A message is delivered at a `Path`.
- `notify` walks `path.ancestors()`.
- A view writes the steps it went through into the tree, and a `Path` is rebuilt from them when an
  event happens.
- `sendAt` and a view's `Render` take an `AbstractPath`, resolved against the component at hand.

## Its types

What a step is, by what it can do. The values a step reads and writes are whatever the root holds
there: nothing in a step says of what type.

- `PathStep`: a step of a `Path`: it says how it moves a walk.
- `AbstractStep`: a step of an `AbstractPath`: resolved against a value, it is a step that says where.
- `Place`: a path of only steps that say where: what a walk's places are.

The rest is what the types say of a path, when its steps were written with their names
(`FieldStep<N>`, `IndexStep<F>`, `KeyStep<F>`, `SelectedItemStep<F, K>`).

- `Path<Ss>`: `Ss` is its steps. Written out one by one (`new Path([new FieldStep("cart")])`)
  they say what the path leads to; a `Path` of any steps says nothing of it.
- `StepInto<V, S>`: what a step leads to from a value of type `V`: the field's type, an item's
  (or undefined, as there may be none at that position or key), `{ noSuchField }` for a name `V`
  doesn't have, and unknown for a step that doesn't say (a name that isn't written out, a
  provided value).
- `Follow<V, Ss>`: what steps lead to from a value of type `V`, one after the other: what
  `getIn` gives. Nothing is said of steps that aren't written out one by one (a list of steps of
  any length).
- `StepNeeds<S, Inner>` and `Needs<Ss>`: what steps need of the value they start from, to lead
  somewhere: the fields they name, each holding what the rest needs. Nothing, for steps that
  don't say.
- `AbstractPath<Ss>`: `Ss` is its steps. Written out one by one, they say what the abstract path needs of
  the value it is resolved against, which is how an abstract path written for a component is checked
  against it (`AbstractPathFor`).
- `AbstractPathFor<I, Ss>`: an abstract path that leads somewhere in a value of type `I`: its steps name
  fields `I` has, each holding what the next step needs. `Ss` is its steps, when whoever takes
  it wants to know them.
