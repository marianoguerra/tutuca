# Types

Every module has its types beside it: `src/<module>.d.ts` for `src/<module>.js`. The `.js` is
what runs, and stays plain JavaScript; the `.d.ts` is what TypeScript reads where the module is
imported, with nothing to configure.

```
npm run check:ts    # builds dist/, then tsc: every .d.ts and tests/usage*.test.ts
npm test            # includes tests/declarations.test.js and the usage tests
```

`just ts` does the first.

## How they are kept true

TypeScript never reads a `.js` that has a `.d.ts` beside it, so the declarations are a claim
about the module, held to it by two tests:

- `tests/declarations.test.js` checks names. Every module has a `.d.ts` and every `.d.ts` a
  module; a module exports exactly the values its `.d.ts` declares; a class has the methods and
  statics its declaration has, and the fields it sets are declared. It doesn't check what a
  function takes or gives.
- `tests/usage.test.ts` is the counters example written with types: what a user gets inferred,
  and what the types refuse (`@ts-expect-error`). tsc checks it against the declarations, and
  node runs it against the modules. `tests/usage-effect.test.ts` is the same for a component
  written with Effect's schemas (`src/effect/`), and for an app that doesn't compile until its
  layer provides what its components ask for.

## The bundles

A bundle has its types beside it too: `dist/tutuca.<name>.d.ts` for `dist/tutuca.<name>.js`
(and a `.min.d.ts` for the `.min.js`), so `import { component } from "tutuca"` is typed with
nothing to configure. `scripts/dist.js` writes them, from the bundle's entry (`entries/`) and
the `.d.ts` of each module it names: they declare nothing, and export each name from the module
of `src/` the bundle has it of. The types of a bundle are the modules', then, and the package
has both.

Each name is said, as `export *` can't be here: a `.d.ts` has types its `.js` has not, and two
modules may each have a type of one name. Whose a name is:

- the module's the entry says it by name of: in the full and tui bundles `Host`, `StringType`
  and the like are the extras';
- or the only module's that has it;
- or, of several, the only one's whose it is a value, which is the one the bundle exports.

A type several modules of a bundle have, and none as a value, is nobody's, and is left out, as
a name two `export *` have is. The top of each `.d.ts` lists the ones it leaves out: today
`Defining`, `Reads`, `Viewed` and `Views` in the full and tui bundles, and `Asked` in the test
one. Import such a type from the module meant:

```ts
import type { Viewed } from "tutuca/src/porcelain/view.js";
```

Two tests hold them: `tests/entries.test.js` that every name a bundle's entry exports is in its
types, from the module the entry has it of; and `tests/usage-bundles.test.ts`, which imports
the bundles by the paths the package exports, that tsc resolves them and that a name's type is
its module's.

So a change to what a module exports, or to a class's members, fails a test until its `.d.ts`
says the same; a change to a signature is the `.d.ts`'s to follow by hand.

A `.d.ts` may import a type from any module (`import type`): the table of what a module may
import is about what runs. Each module's doc says its own types, under "Its types".

## What the types say

**Data**

- A spec's fields and methods are its instances' types: `InstanceOf<typeof counterSpec>` has
  `count: number` and `isNegative: boolean`, read-only. `this` in a method, the `draft` of a
  handler, of `init` and of `update`, and the component a loop or a `locals` function gets, are
  all the instance.
- `ArrayType<T>`, `RecordType<T>`, `ComponentType<S>` carry what they hold, as does
  `extra/schema`'s `StructType<F>`.
- `make` takes values of the fields' types. (At run time it still takes anything and replaces
  what is invalid by the default: data that isn't trusted has to be cast to be given.)
  `scope.make(spec, values)` gives an instance of that spec; by name, any component.

**Messages and asks**

- A spec keeps the type of its `on`: `MessageOf<typeof counterSpec>` is the messages it handles,
  each with the args its handler takes.
- **The messages a declaration says type its handlers** (`porcelain/component`): each handler's
  `args` is what its shape says, every message said is handled and no other is, and a message
  made by `messages` takes the args of its shape. With no `messages` said, a handler's second
  parameter is where its args are said.
- A handler's `context` is the `HandlerContext` of its component, with nothing to annotate.
- `new Ask<Args, Answer>(name)`: `context.ask` takes those args, `registerAskHandler` a handler that
  gives that answer, and an `AnswerHandler`'s `ok` gets it.

**Paths**

- Steps keep their names (`FieldStep<"cart">`), and a `Path` or `AbstractPath` its steps one by one.
  So `path.getIn(root)` has the type of what it leads to, `{ noSuchField: "…" }` when it leads
  nowhere, and `unknown` when its steps aren't written out.
- An abstract path is checked against the component it is written for: in a spec's `provides`, and in
  `context.sendAt` and `forwardAt`, where the message must also be one that the component the
  abstract path leads to handles. `host.send(path, message)` checks the same against the root.

**Views**

- `Element<C, E, A>` and `PathNode<C>` are generic in what they hold, since the same classes are a
  static tree's nodes and what a view is written with. A tag function gives an element of what
  it was given: its children, its events and its attrs, each of its own type.
- An expression says what it needs of `it` (`new Field("count")` needs a `count`) and what it
  sends, and those of its parts. `target.define(spec, views)` checks each view against the
  component: a field it reads that isn't there, a field that isn't the collection an `Each`
  takes it for, an abstract path that leads nowhere, a message the component doesn't handle.
  `ViewProblem<View, Instance, Names>` is what is wrong, as a type.
- `Dialect<Tags>`: `html`, `svg` and `mathml` know the DOM's tag names and take any attr; `tui`
  knows its five tags and the attrs of each, and `md` mdast's, for `target/md`.

**The rest**: `Scope<S>` is generic in its sections, `Host<R>` in its root, and `State<T>`,
`Drag<P>`, `Loop<C, T, K, S>`, `Message<N, A>` in what they hold.

`tests/usage.test.ts` has each of these, with what the types refuse beside what they take.

## Still wide

- **A loop's items aren't inferred from `of`, written out.** `new Loop({ of: "todos", filter:
  (list, todo) => … })` types `list` and not `todo`. The component is read from where the loop
  is written (a loop's `of` doesn't say it), and the item is said on the hook:
  `(list, todo: Todo) => …`. A declaration that says its loops (`porcelain/component`:
  `loops: { visible: "todos" }`) types both: `make` is given the hooks, and each gets the item
  of what the loop is of.
- **Names a view gives as text**, in a view written out. `new LoopOf("visibel")`, `new WithLocals("shwon", …)`, a view
  name: checked when the view is evaluated, not by `define`. The spec would have to keep the
  types of `loops` and `locals`, as it does of `on`. `extra/lint` reads them without
  evaluating: `unknown-loop`, `unknown-locals`, `unknown-view`.
- **What a body of an `Each` sends** isn't checked: over a collection of components, an event on
  an item's piece of the tree is that item's, not `it`'s. `extra/lint` checks it against the
  item's spec, when the field's type says it (`unknown-handler`).
- **`Local` and `Provided`, written out,** read what the types can't follow: a loop's `enrich`, a `locals`
  function, the nearest provider above at run time. They need nothing, and give `unknown`.
- **A handler's `args` it doesn't annotate** is `any`, and its message then takes any args,
  when its declaration says no `messages`.
- **Where a path is read back** (the DOM's comments, a drag's path) or built from a list of
  steps, it leads to `unknown`, and takes any message.
- **`error` in an `AnswerHandler`** is `unknown`, as what is thrown is.
- **Null until something ran**: `TuiTarget.root`, `SendAtTask.path`. And a root replaced by a
  `Replace` is still typed as the root it was.
- **A custom element** isn't one of `html.tags`: `html.tagFunction("my-element")`.
- **Written out, a handler's draft isn't inferred.** A spec takes handlers, not functions, and
  `new MessageHandler((draft) => …)` in `on` doesn't read its `draft` from the spec's fields: say it
  (`new MessageHandler<Counter>(…)`), or write the component with `porcelain/component`, where a
  function's is.
- **A view written out and given to `make`** (`view`, `views`, `renders`) isn't checked against
  the component, as one given to `target.define` is. `extra/lint` checks it:
  `lint(defineViews(new Target("dom"), specs))`. One written as a function of `h` and `m`
  (`porcelain/view`) reads only what the declaration says: a field the model doesn't have, a
  query it doesn't say or a use it doesn't name doesn't compile.
