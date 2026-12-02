# provide

What a component makes available, by name, to everything below it, and how a view or a handler
below reads it. Imports `component`, `path`, `record` and `view`.

A component provides by its spec's `provides`: `{ name: AbstractPath }`, where each value is in it.
Below it, a view reads one with `new Provided(name)`, and a handler with
`context.provided(name)`.

- **Below means along the path, the reader excluded.** A component's provides reach what is
  rendered from it, at any depth, and not its own views. The nearest provider above hides any
  further up, as a child scope hides its parent's names.
- **A provided value is a place, not only a value.** As the source of a `Render`, `RenderEach`
  or `Each`, what is rendered from it is still where it really is: in the provider. A click on
  it is delivered there.
- **A path through a provided value says how it was reached.** The `PathNode` of something
  rendered from a provided value holds a `ProvidedStep(name, key)`: a name, not where the
  provider is. Followed, the step looks back along the walk for the nearest component that
  provides the name, then goes where that component says the value is. Nothing rendered says
  where the provider is, so a component's tree is the same wherever it is shown, given the same
  values provided.

## The three ways of finding

| | Goes | Found by |
|---|---|---|
| `notify` | up | the ancestors of the path the message came by |
| `ask` | up | the scopes the component was made in |
| `Provided`, `context.provided` | down | the nearest component above, along the path |

## The path of something provided

A section shows things that the tracker above it holds:

```
how it was reached    .sections[1]⟨things⟩[0]
where it really is    .things[0]                    path.locate(root)
```

- **A message is delivered where it really is.** `getIn` follows the `ProvidedStep` to the
  tracker's thing, and a change or a replacement is made there.
- **A notification goes up the way it was reached.** Its ancestors are the prefixes of the path:
  the section, then the tracker, then the host. The section it was shown in hears it; another
  section showing the same thing doesn't. Its `sourceStep` is the `ProvidedStep`.
- **A reply or an answer goes back the same way.** An `Address` keeps the path as it was reached,
  with the id, and the id is checked where the path leads now.
- **The id check catches a moved item.** `⟨things⟩[0]` is a position: if the provider reorders
  its things, what is at 0 may be another one, and an answer for the one that was there is
  dropped.

## In a view

**`Provided(name, fallback)`**, a `ViewExpression`:

- as a value, `eval(context)`: what is provided as name, the fallback if nothing is, and an
  error if there is no fallback. As a value it is read-only data;
- as the source of an `Each` or a `RenderEach` (`collectionIn(context)`, `stepFor(collection,
  key)`): the collection, each item's step `ProvidedStep(name, key)`;
- as the source of a `Render` (`placeIn(context)`, which gives `{ value, steps }`): the
  component, its step `ProvidedStep(name)`.

As a place it must be provided: a fallback is not a place to deliver a message to.

The values come from what the view inherits (`target`'s `Inherited`): when a component is
rendered, what it and the components on the way provide is added for what is below.
**`providedAlong(provided, value, steps)`** is that addition: the values provided to what is
below `value` once the steps from it are taken. They are what was provided to `value`
(`provided`, `{ name: value }`), and what `value` and every component the steps pass on the way
provide, the nearer winning. What the steps pass is `value` and what each step but the last
leads to.

## In a handler

**`providedAt(root, path, name)`**, which `context.provided(name)` is: the path, with a
`ProvidedStep(name)` after it, followed in the root. It walks the same components a view at that
path was rendered in, so it reads the same value.

## Steps

**`ProvidedStep(name, key = null)`**: the value the nearest component above provides as name, or
its item at key. Its place, after the walk, is the provider's place, the provider's abstract path
resolved, and an `EntryStep(key)`. It is a step of a path, never of an abstract path (it has no
`resolve`): where it leads depends on what is above.

Looking back is `providerIndex(values, name)`: where in the walk's values, the root first, the
component is that provides the name to the reader, the last component of them; -1 when none
does. It asks each value with `providesFor(value, name)`: the abstract path of what the value
provides as name, or null when it provides no such thing or isn't a component.

## Example

```js
const sectionSpec = component({
	name: "Section",
	model: Schema.Struct({ ids: new ArrayType(new StringType()) }),
}).make({
	loops: {
		mine: new Loop({
			of: new Provided("things"),
			filter: (section, thing) => section.ids.includes(thing.id),
		}),
	},
});
const trackerSpec = component({
	name: "Tracker",
	model: Schema.Struct({
		things: new ArrayType(new ComponentType(thingSpec)),
		sections: new ArrayType(new ComponentType(sectionSpec)),
	}),
	provides: { things: new AbstractPath([new FieldStep("things")]) },
}).make();

target.define(trackerSpec, { main: div({}, new RenderEach("sections")) });
target.define(sectionSpec, {
	main: ul({}, new RenderEach(new LoopOf("mine"))),
});
// A click on a thing in the second section arrives at .sections[1]⟨things⟩[0], changes
// .things[0], and notifies the second section, then the tracker.
```

The whole of it is `examples/app/tracker.js`.

## Its types

`ProvidedValues` is the values provided, by name: a read-only `{ name: value }`. It is what
`providedAlong` takes and gives.
