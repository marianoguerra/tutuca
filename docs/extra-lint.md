# extra/lint

What is wrong in components and their views, found without running them. Imports `component`,
`loop`, `message`, `node`, `path`, `provide`, `target`, `view`, `util/walk`, `util/margaui`,
`extra/event-args`, `extra/files`, `extra/schema`, `extra/component` and
`extra/uses`.

A view names things as text: a field, a message, a loop, a view. A misspelled one is found
when the view is evaluated, or when the button is pressed. `lint` reads every view of a target
(`util/walk`) against the component it is of, and each component against what it says.

- **`lint(target, { scope, metas })`**: the issues of every component the target has views
  for, and of those views; `[]` when it is clean.
  - Views belong to a target, so a target is what is linted: the same component is linted
    again with its views for another.
  - `scope`, when given, is where the name of a `NamedComponentType` is looked up.
  - `metas` are `MetaSchema`s (`extra/meta`): what each component says under their keys is
    checked against them.
- **`LintIssue`**: `level`, `code`, `component` (the spec's name), `view` (null for what is
  wrong in the spec), `where` (the way down the view, as labels), `message` and `node`.
  `issue.place` is the first three as a line, and `String(issue)` all of it:
  `error unknown-handler Counter.main > li > button > [on:click] > Send(inx): Counter doesn't handle inx`.
- **`level`**: an `"error"` is what evaluating the view or running the component throws on.
  A `"warning"` is what gives nothing, or what only the tree at run time decides (who is
  above, which component a field of any holds).
- **`Lint`**: the `Walker` that does it. `new Lint(target, options).run()` gives the issues;
  a subclass adds a rule by overriding a visit and calling `report(level, code, message, node)`.

```js
import { lint } from "./extra/lint.js";

const issues = lint(target, { scope });
for (const issue of issues) console.warn(String(issue));
assert.deepEqual(issues.filter((issue) => issue.level === "error"), []);
```

Components written with their views beside them (`porcelain/component`) need no target that
shows anything:

```js
lint(defineViews(new Target("dom"), specs));
```

## Who an event belongs to

A `Send` is checked against the handlers of the component the event will be delivered to.
In a view that is the component, and so it is inside an `Each` over plain data. Inside an
`Each` over a list or a map of components it is the item: the field's type says which spec.
Where the type doesn't say (any component, an interface, what is provided), the send isn't
checked.

## The rules

In the views:

| Code | Level | What |
|---|---|---|
| `unknown-handler` | error | a `Send` names a message whoever the event belongs to doesn't handle |
| `send-args` | error | args that aren't the type the receiver says the message takes (`messages`): all of them when they are written out, their names and those written out when an event or the component gives the rest |
| `send-not-event` | error | a `Send`, `On` or `Capture` that isn't under an event |
| `event-needs-send` | error | an event with something that is no `Send`, `On` or message |
| `unknown-event` | warning | an event type that isn't in lower case |
| `event-arg-outside-send` | error | an `EventArg`, `EventProperty`, `DropIndex`, `DropAmong`, `SvgPoint`, `DropHalf`, `TargetFiles` or `DroppedFiles` that isn't an arg of a `Send` |
| `event-arg-in-wrong-event` | error | the key outside key events; what is dragged outside drag events; what reads the pointer outside mouse, pointer and drag events; files outside the events that have them; a `DropIndex` selector, or a `DropAmong` dragtype, that isn't text |
| `unknown-field` | warning | a `Field` that is no field, getter or query |
| `field-reads-function` | error | a `Field` naming a method or a query that takes args: it is a `Call` |
| `not-callable` | error | a `Call` of what is no method and no query that takes args |
| `call-args` | error | more args than a `Query` says, or one written out that its type refuses |
| `unknown-loop` | error | a `LoopOf` the component has no loop for, or a loop that doesn't say what it is `of` |
| `not-a-collection` | error | an `Each` or `RenderEach` over a field that isn't there or is no list or map; a `RenderEach`, or a `RenderItem` in an `Each`, over what holds no components |
| `unknown-locals` | error | a `WithLocals` the component has no locals for |
| `local-outside-loop` | error | `Local("value")` or `Local("key")` outside an `Each` |
| `unknown-local` | error | another `Local` with no `WithLocals` and no loop of the component above it |
| `render-item-outside-loop` | error | a `RenderItem` outside an `Each` |
| `bad-abstract-path` | error | a `Render` whose abstract path leads nowhere through the types of the fields, or to what is no component |
| `unknown-view` | error, warning | a view asked for by name: an error when the component shown is known and has none of that name for this target (or no views at all), a warning when no component has |
| `unknown-provided` | warning | a `Provided` with no fallback that no component in the target provides |
| `undeclared-dynamic-class` | warning | a `class` attr an expression works out: `Among` says what it may give (`util/walk`) |

In the spec:

| Code | Level | What |
|---|---|---|
| `bad-provide` | error | a `provides` abstract path that leads nowhere, or is the component itself |
| `unknown-component` | warning | a `NamedComponentType` of a name the scope given doesn't have |
| `notify-args` | error | a component held in a field says it notifies with a message whose args aren't the type this says it takes under that name. Checked where both say them (`notifies`, `messages`) |
| `opaque-type` | warning | a field whose type, at any depth, is of a kind that isn't one of `schema`'s (a type of one's own, `effect/schema`'s `SchemaType`): it is valid for what it says, and lint reads nothing of what it holds |
| `unmet-use` | warning | something a spec `uses` that the scope given doesn't meet: an ask nobody answers, a component that isn't there or isn't what is expected. Components arrive over time, so it is a warning |
| `reserved-field` | error | a field named `$`, which says a component's ref where it is kept (`extra/sync-plain`) |
| `section-shape` | error | what a spec's constructor doesn't check: a loop that is no `Loop`, locals or an `init` that is no function |
| `meta` | error | each sentence of `schema.problems(spec)`, for the `metas` given |
| `pure-uses-context` | error | a `PureChange` whose function uses its context for more than `make` |
| `unanswered-ask` | warning | a `Contract` that says it asks what the component has no answers for |
| `nondeterministic-call` | warning | a handler or a query with `Date.now()`, `new Date()`, `performance.now()`, `Math.random()` or `crypto.randomUUID()`: `context.now()`, `context.random()` and `context.uuid()` give what the host was given |
| `query-changes-this` | error | a query that assigns to `this` |

`pure-uses-context`, `nondeterministic-call` and `query-changes-this` are read from the
function's text: a function that hides what it does isn't found.

What TypeScript already says of a view given to `target.define` ([types.md](types.md)) is
said here again, for a view written in JavaScript or given to `porcelain/component`.

## Its types

- `LintLevel` is `"error"` or `"warning"`.
- `LintOptions`: the second argument of `lint` and of `Lint`. `Problematic` is what `metas`
  holds: anything with `problems(spec)`.
- `Led`: what `lint.leadsTo(spec, abstractPath)` gives, the type an abstract path leads to and what is
  wrong with it.
