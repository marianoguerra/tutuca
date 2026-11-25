# Tutuca semantics

A PLT Redex model of tutuca. It has two sides, joined by a binding layer:

- **Tutuca**, which is declarative. It covers:
  - components: classes with typed fields, invariants and a protocol of messages, each handled by a TLA+-style action
  - views, which evaluate to a semantic tree
  - routing on that tree
  - the host's task queue
- **The virtual DOM** (`src/vdom/index.js`). It covers normalized vnodes, the DOM they render to, and reconciliation with node identity. It knows nothing about tutuca.
- **The binding** lowers the semantic tree to vnodes, writing metadata comments and `data-eid` attributes. It also decodes events back from the DOM. The comments are an implementation detail of this layer.

The optimizations in `src/core/view/element-plan.js` and the fast paths in `src/vdom/index.js` are not part of the
model. The model defines the meaning those optimizations must preserve.

```sh
raco test spec/            # unit tests, properties, and scenarios ported from test/
raco test spec/vdom/       # any layer on its own, with the layers below it
racket spec/render.rkt     # typesets the rules into spec/semantics.pdf
```

In `semantics.pdf`, the tutuca side and the binding are the main chapters, and the virtual
DOM is Appendix A.

`tree/` is a separate model that requires none of the layers below. It is a tower of tiers
on a tree of components and asynchronous messages, and it shows how each routing policy
holds up as the tree changes between a message and its response. `racket
spec/tree/render.rkt` typesets it into `spec/tree/tree.pdf`. See
[`tree/README.md`](tree/README.md). Both PDFs share their page layout, `layout.rkt`.

## Layers

Each directory requires only the ones above it in this table, plus `data.rkt`.

| Directory | File | Models | Runtime |
|---|---|---|---|
| | `data.rkt` | values (atoms, null, arrays, records, components), `String()`, truthiness, property get/set, `entries` | plain JS values, immer drafts |
| `vdom/` (Appendix A) | `vnode.rkt` | normalized vnodes; comments are plain text | `VText`, `VComment`, `VNode`, `VFragment`, `Shape` |
| | `dom.rkt` | `toDom`, namespaces | `src/vdom/index.js` |
| | `keys.rkt` | sibling matching | `morphChildren`, first half |
| | `morph.rkt` | reconciliation over labeled DOM nodes, among the ones render made | `morphNode`, `morphChildren`, `mountBefore`, `owned` |
| `component/` | `paths.rkt` | update paths, dispatch frames, selectors, routes: `getIn`/`setIn`, `resolve`, `toNodePath`, `sourceKeyIn`, freezing | `KeyPath`, `Frame`, `DispatchPath`, `Selector`, `Target` |
| | `expr.rkt` | the expression language user functions are written in | the functions passed to `component()` |
| | `types.rkt` | field types, `valid`, defaults, `make` | `t.*`, `Type` and its subclasses in `types.js` |
| | `class.rkt` | classes: fields, invariants, handlers with contracts and actions | `fields`, `invariants`, `on`, `HandlerSpec` |
| | `action.rkt` | `act` (one message on one instance), `message-issues`, `invalid-in` | `call`/`run` in `tree/messages.js`, `messageIssues`, `findInvalid` |
| `view/` | `sem.rkt` | the semantic tree | (what `renderView` means) |
| | `normalize.rkt` | `addChild`/`toVChildren`, keys | `view.js` |
| | `view.rkt` | view definitions, expressions, registration, `RenderContext`, `eval`, `renderView` | the `ViewNode` subclasses, `ComponentSpec`, `RenderContext` |
| | `route.rkt` | routing on the semantic tree | (what `bindingFor` means) |
| | `wf.rkt` | well-formed views | lint's `unknown-handler`, `send-arity`, `send-arg-type` |
| `bind/` | `meta.rkt` | metadata comment text | `wrapComponent`'s and `wrapOpen`'s markers, `parseMarker` |
| | `lower.rkt` | semantic tree → vnodes | `wrapComponent`, `wrapOpen`, `planElement`'s `data-eid`, loop fragments |
| | `decode.rkt` | `enclosingMarkers`, `bindingFor` | `events.js` |
| `system/` | `host.rkt` | `Scheduler.step` (one task), the task kinds, `MessageContext`, `Host` scheduling, dev checks | `Task`, `NotifyTask`, `AskTask`, `HostTask`, `Host` |
| | `tutuca.rkt` | end-to-end scenarios, routing soundness, the binding theorem | |
| | `render.rkt` | `semantics.pdf` | |

## Two theorems join the parts

- **Virtual DOM:** `erase(morph(mount(old), old, new)) = render(new)`, and morphing a tree into
  itself keeps every node. This is all the binding relies on.
- **Binding:** for every element of a semantic tree, `event-info` on `render(lower(s))` gives
  the same handler and route as `site-info` on `s`. Combined with the vdom theorem, routing on
  the live DOM means what `route.rkt` says.

## Components

`component()` is split the way `ComponentSpec` keeps its options apart:
- `(class C (fields …) (invariants …) (on …))` is the model half.
- `(view-of C (views …) (loops …) (scopes …) (provides …))` is the view half.

The combined form `(component C section …)` is what scenarios write, and `split-component`
divides it.

Instances are values: there is no identity and no inheritance. The route is the only identity
an instance has.

**Types** mirror tutuca's type data (what `t.*` writes):

| Model | Runtime |
|---|---|
| `Any`, `String`, `Number`, `Boolean` | `t.any()`, `t.string()`, `t.number()`, `t.boolean()` |
| `(Enum v …)`, `(Option τ)`, `(Array τ)`, `(Map τ)` | `t.enum`, `t.option`, `t.array`, `t.map` |
| `(Record (f τ) …)`, `(OneOf τ …)`, `(Index f)`, `(Component C …)` | `t.record`, `t.oneOf`, `t.index`, `t.component` |
| `(Refine τ check …)` | `int`, `min`, `max`, `minLength`, `maxLength`, `pattern`, `check` |
| `(Default τ v)` | `default: v` |

An owner is the component holding the field. Inside arrays, maps and records there is none,
as in the runtime. A class without a `fields` section has no schema: its fields are not
checked. That lets scenarios leave out schemas, where the runtime would report every field as
undeclared.

**Handlers** are actions in the style of TLA+:

```racket
(inc (by)
     (args (Refine Number (min 0)))               ; HandlerSpec.args
     (pre (< by 5))                               ; pre(prev, args)
     (post (= (get next n) (+ (get self n) by)))  ; post(prev, next, args)
     (emits (notify changed))                     ; emits
     (step (next (n) (+ (get self n) by))         ; next.n = self.n + by
           (notify changed)))                     ; ctx.notify("changed")
```

- A body is one `(step part …)`, or `(cases (guard body) …)`, where the first truthy guard's
  body runs. With no enabled case, the handler throws.
- `(next (lv …) e)` assigns into `next`. Every update reads `self`, never `next`, so updates
  are simultaneous. A field no update names keeps its value (UNCHANGED).
- `(become e)` replaces the instance, as a `swap: true` handler returning a component does.
- Effects run in order and may read `next`: `notify`, `ask`, `send-at`, `forward-at`, `stop`
  (`stopNext`), `log` and `fail` (throw).
- Handlers are deterministic. All nondeterminism is in the host: when events arrive, the order
  replies settle in, and when renders happen.

**Contracts and checks** are dev mode, which the model always runs:
- After each committed task, the fields of what changed are checked against their types
  (`state-invalid`).
- A message whose args don't fit their types, that arrives from a key its `sourceKey` doesn't
  admit, or whose `pre` doesn't hold isn't run, in dev mode or not: its task fails with a
  `ContractError` naming those issues, which are its record's, and nothing changes.
- The handler that ran is checked against the rest of its contract (`post`, `emits`:
  `message-invalid`). These checks report violations and do not abort.
- Invariants are checked at start and when the queue is empty (`settle`): a task may break
  them for a task it queued to repair, so they are invariants of quiescent states.
- `pre` is the enabling condition, as in `pbt.js`.
- Property tests check that handlers refine their contracts from valid states that meet `pre`.

## Views

A context is `(rctx it binds dynBinds viewStack depth component)`:
- `enter-frame` increments the depth and captures the providers of a component.
- `for-item-view` keeps the depth and clears the binds.
- `best-view` tries the explicit name, then the view stack, then `"main"`.

Evaluation builds the semantic tree:

| Node | Meaning |
|---|---|
| `(el tid tag ns? key? (prop …) (on-attr …) (snode …))` | an element, with its handlers |
| `(component C (snode …))` | the render of an instance of `C` |
| `(enter dframe (snode …))` | rendered at a frame: a field, `seqItem` or `provided` |
| `(items (item key? dframe (snode …)) …)` | a loop: each item's key, frame and body |
| `(group key? (snode …))`, `(text s)`, `(comment s)` | as in the vdom |

These expressions map directly to the runtime:

| Model | Runtime |
|---|---|
| `(field f)` | `field` |
| `(seq-item s k)` | `seqItem` |
| `(provided n)` | `provided` |
| `(lookup-bind n)` | `lookupBind` |
| `(if c t e)` | `$if` |
| `(h tid tag (attr ...) child ...)` | `h` |
| `(x-render src view)` | `render` |
| `(each src body loop)` | `each` |
| `(render-each src loop)` | `renderEach` |
| `(render-it view)` | `renderIt` |
| `(scope name body)` | `scope` |
| `(push-view e body)` | `pushView` |
| `(send name arg ...)` | `send` |
| `(target-value)` | `targetValue` |
| `(source-key)` | `sourceKey` |
| `(drag-key)` | `dragKey` |

Three forms differ from the runtime:
- A plain value is a `Constant`.
- `(frag e ...)` stands for a custom node that returns several roots, like the `Roots` node
  in the tests.
- An attribute is one of `(name e)`, `(key e)`, `(namespace uri)` or `(on event (send name arg ...))`.

Other points:
- **Element identity:** every `h` node carries a template id `tid`. It is the element's
  `Shape`, which `isSameKind` compares, and lowering uses it as the `data-eid` of an element
  with handlers. Ids are opaque, so only uniqueness per template matters.
- **Registration:** `register` follows `component()`. A class needs `"main"`, and `collect` is
  `eventHandlersOf`'s walker: an element's entry, then its attribute expressions, then its children.
- **Wrappers:** a wrapper holds its children normalized. The runtime keeps `wrapComponent`'s triple
  unnormalized until `addChild`. The two differ only for a render used as a prop value whose
  view evaluates to a component instance, which would throw in text position.
- **Routing on the tree:** an element's dispatch path is the frames of the wrappers above it,
  and a component wrapper makes the frame before it a component frame. Its candidate handlers
  are its own, then those of the elements above it up to the nearest component wrapper.
- **Drop events bubble:** `dragenter`, `dragover`, `dragleave` and `drop` reach the nearest
  enclosing component that handles them. When the nearest one doesn't, the elements of the next
  one above it are tried, routed at the frame of the child the event came through (not a
  component frame), so the route is that component's and the source key the child's.

## Paths

There are four kinds, one per job, as in `docs/paths.md`:

| Kind | Model | Runtime | Used for |
|---|---|---|---|
| update path | `upath`: property keys | `KeyPath` | `getIn`/`setIn`, nothing else |
| dispatch path | `dpath`: frames | `DispatchPath` of `Frame`s | rendered ancestry: metadata, event routing, notify bubbling, `sourceKey` |
| selector | `sel`: builder calls | `Selector` (compiled from a path by `selectorOfPath`) | `sendAt` targets, frozen at commit; `provides`, frozen at render |
| target | `(at dpath sel)` | `Target` | where a task goes, before its route is fixed |

A route pairs a dispatch path with its update path, `(dpath upath)` here and
`{ path, keyPath }` in the runtime: where a task runs.

Paths sit in `component/` because a route is where a message is delivered, and selectors
freeze into frames.

- A frame `(frame base keys item cf)` reads its keys, then its item key if it has one. It
  reads them from the previous frame's value or, with a provider base `(prov name depth
  suffix)`, from the value captured at that depth followed by the suffix.
- A `seqItem` whose key field is null makes a frame with no item, which points at the whole
  sequence (`item ?? null`).
- `cf` means a component boundary follows the frame.
- `resolve` maps frames to keys left to right.
- A task's target is `(at base sel)`. At commit, the selector freezes against
  `get-in(resolve(base), root)` and its frames extend the base.

## Binding

Metadata comments are `{"t":"component"}` or one frame:
`{"t":"frame","p":null|{"v":name,"d":depth,"k":[…]},"k":[…],"i":item|null}`, closed by `§/§`.
`cf` is not written: decoding restores it from the component boundary that follows.

`lower` turns each wrapper into its metadata comment, its children and the closing comment. A
loop becomes an unkeyed group of keyed item groups, and an element with handlers gets
`data-eid`.

`event-info` decodes the way `bindingFor` does:
- It collects eids from the target up to the first component boundary, or for a drop event,
  the eids of each enclosing component in turn, nearest first.
- It reads enclosing metadata by scanning previous siblings. Each closing comment hides one
  opening comment, and look-alike comments are skipped.
- The handler is the first one matching the event type (the runtime's modifiers, as in
  `on:keydown+enter`, are not modelled), trying the eids innermost first, in the table of the
  class the update path reaches.

## The host

As TLA+: a configuration is the state, and `host->` is `Next`, with six actions:
- `event` decodes against the current DOM and root, and fixes the route. A `dragstart`
  first starts a drag: the closest `draggable="true"` element (the target or an ancestor)
  rendered in a component, remembered by its dispatch path. A `dragend` ends it after it's
  handled. An event task keeps the drag as of its event, and `(drag-key)` reads the key of the
  handling component's child the drag started in (`Drag.sourceKeyIn`), or null.
- `run` commits one transaction.
- `fail` aborts one transaction.
- `resolve` settles a pending async ask, in any order.
- `render` morphs the DOM when the root changed.
- `settle` checks invariants when the queue is empty and the root changed.

Every component value has an identity, its reserved field `@`: a component without one gets a
fresh one when it enters the state (at start, and at each commit, which covers what a handler
made or returned), and an update keeps it. A route records the identity of the component it
reached when it was fixed (an event's at event time, an async reply's its asker's, the rest at
the producer's commit).

One transaction (`handle-task`) does the following:
1. Resolve the update path. If the component there isn't the one the route recorded, the task
   is dropped and observed `(stale name)`.
2. Run the task by kind, stepping the handler with `act`:
   - plain: a missing handler keeps the instance and is observed, `(unhandled name)`.
   - notify: bubbles to the parent unless at the root or after `stop`. The next hop goes to the
     front of the queue, so a bubble's hops run back to back, and what each hop sends waits
     until the bubble ends. An ancestor without a
     handler passes it on silently; one that reaches the root with no hop having handled it is
     observed once, `(unhandled name)`, and so is a notify sent by the root itself.
   - ask: runs no handler on the asker. It starts the scope's ask handler (the asker's
     transaction has committed, so nothing undoes what it starts), and the answer comes back
     as an answer task routed to the asker's path and identity, of kind `(answer n ok)`,
     `(answer n error)` or, for a missing handler, `(answer n unhandled)`. One answered now
     runs next, ahead of the queue; `async` adds it to the pending replies.
   - answer: runs the asker's handler in its class's `answers` section, `(answers (n (ok (v)
     …) (error (e) …) (unhandled () …)))`, never one in `on`, so a send can't forge an answer.
     Observations name it `n.ok`, `n.error` or `n.unhandled`.
   - event: evaluates the action arguments in the message context and makes them the task's
     arguments, so `forward-at` forwards them. A missing handler is a no-op that's observed, as
     for a plain task; for well-formed views it never happens.
3. Set the new leaf.
4. Freeze each child task's selector against the new root.
5. Report invalid fields and contract issues.

Any exception aborts the whole transaction: the root and the queue stay as they were. A
`ok` answer that throws fails its own answer task, whether the answer came now or later; it
does not run the `error` one.
Effects evaluated before the throw survive, so their logs are observed.

## Exceptions

A metafunction undefined on its input stands for a thrown JS exception. Examples:
- `null[k]`
- rendering a non-component
- a `provided` render source with no provider
- duplicate sibling keys while morphing
- a selector that cannot freeze
- a field with no default (`NoDefaultError`)

## Optimizations erased

These do not change the meaning, so the model does not include them:
- `planElement`'s split of attributes into static and dynamic. All attributes are evaluated
  on every render. Props are kept sorted by name, because attribute order is not observable.
- `reuseConstant`'s shared vnodes, the prebuilt literal `texts`, and the shared `MARKER_END`
  comment.
- The `source === target` and `isEqualTo` skips in `morphNode`, writing only the props that
  changed, the `innerHTML` re-parse skip, the `childNodes` snapshot taken before editing, the
  `nextSibling` check before `insertBefore`, the `used` bitmap and the `-1` marker in
  `oldKeyMap`. `morph-node` patches every prop.
- The 16 ms time slice and the `setTimeout` ticks. The rules are enabled
  nondeterministically.
- `_handlingTasks` and the staging of children until commit. Transactions are atomic, so
  reentrant draining cannot be observed.

Other code may add nodes to a rendered element (an extension, a third-party widget): render
didn't make them, so they're foreign (`(foreign lbl dom)` in `morph.rkt`). Morphing matches
vnodes to the nodes render made only, as the runtime's `owned` WeakSet does, and leaves the
foreign ones in place. The vdom theorem is about the nodes render made:
`erase-owned(morph(…)) = render(new)`, and the foreign nodes of the container are all still
there. Where one lands among the rendered nodes is not part of the meaning; the model keeps it
after the rendered node it followed.

Two of these are equivalent only when other code doesn't edit or remove the nodes render made:
- The identity skip leaves externally edited nodes alone. The model would overwrite them.
- Comparing the root by reference (`oldRoot !== this.root`) is modeled as
  structural inequality. The same holds for `findInvalid`'s `value === prev` skip.

## Out of scope

- `setProp` coercion: removing `null`/`false` attributes, property vs attribute writes,
  function-valued props, `dangerouslySetInnerHTML`, `is`, and applying `value`/`checked`
  after the children. The model also leaves out input state edited by the user.
- Loop `prepare`/`iter` (arbitrary iteration protocols).
- `methods` and `queries` (getters, computed properties): `field` reads only own fields. In the
  TLA+ reading they would be operator definitions.
- Sync levels and pbt generators on types.
- Scope chains, aliases and lifetimes. A `Component` type checks class names, not scope
  lookups, and has no default (the runtime makes one through the scope). Ask handlers live
  in one table and are pure. Class names are unique.
- `null` and `undefined` are one value; an absent field is undefined.
- JS coercions of property keys and values.
- Malformed frame comments: the model skips any comment that is not a well-formed frame.
- `Host.notify` (reports are observations instead. In JS they are records: `(failed name)` is
  a `Transition` with outcome `failed`, `(unhandled name)` a name in a transition's
  `unhandled`, `rendered` the `rendered` lifecycle, and `(state-invalid …)` and
  `(message-invalid …)` the `issues` of the report of what caused them; `(log v)` is `log`.
  `renderFailed` and `eventFailed` have none, since the model's renders don't throw and its DOM
  is always the render of the root it routes against),
  `Host.stop`, `clearTasks`, listener registration.
- The host env: `ctx.now()`, `ctx.random()`, `ctx.uuid()`. Also `ctx.event`, `ctx.node` and
  `task.parent`.
- Of a drag, everything but where it started and `dragKey`: its `data-dragtype` and the value
  it had (`ctx.drag`), the `data-dragging` and `data-draggingover` marks, and
  `preventDefault`/`dropEffect` over a drop target.
- Sync engines (`src/sync/`).
- `src/core/view/tag.js`, `src/dev/`, `src/css/`, `src/embed/`, `src/playground/`, the storybook, the
  test driver and pbt, and the lint modules (beyond `wf.rkt`).

## What the tests check

- **Virtual DOM:** `erase(morph(mount(old), old, new)) = render(new)` on random tree pairs.
  Morphing a tree into itself keeps every label. Labels are unique and either kept or fresh.
  With foreign nodes put in anywhere, the nodes render made are `render(new)`, the container's
  foreign nodes stay, and morphing into itself keeps every node in place.
- **Normalize:** idempotent (`redex-check`).
- **Types:** `make` keeps valid arguments, otherwise yields the default, and always yields a
  valid value when every `default: v` has its type (`redex-check`). A record's default makes
  each key, and a union's its first alternative, as a field with no argument.
- **Actions:** handlers refine their contracts from valid states that meet `pre`, and a
  handler that breaks its contract is caught (`redex-check`).
- **Paths:** frame metadata round trips through JSON; provider jumps resolve from their
  capture depth; freezing a selector below a base equals resolving the base with the frozen
  keys appended.
- **Routing soundness:** on random component trees, every element with handlers routes to
  the instance that rendered it.
- **Binding theorem:** on the same trees, decoding agrees with routing on the semantic tree,
  for every element and event type, drop events included.
- **Well-formedness:** on random trees of well-formed components, every click runs without
  a missing-handler failure.
- **Render invariant:** after every simulated click and drain, the DOM is the render of the
  root.
- **Dev checks:** undeclared fields and broken invariants at start; invalid fields and
  contract issues after a task; invariants deferred until the queue is empty.
- **Interleavings:** every order in which what's left of a scenario can happen is explored
  (`explore.rkt`, shared with `tree/`). Two scenarios change the tree while a message waits:
  a pending reply whose asker is dropped from its list, and a notification whose next hop's
  group is dropped. By path alone, as the tree spec predicts, each reached the instance that
  moved into the index; with identities, in every interleaving each reaches the instance it was
  for or is observed `(stale name)`.
- **Ported scenarios:**
  - `test/core/view-semantics.test.js`: literals, truthiness, attributes, patching, meta
    comments, the main view
  - `test/paths/event-metadata.test.js`: field/seqItem/provided chains, keyed reorder with node
    identity, nested multi-root loops with unmanaged DOM, renderIt boundaries
  - `test/paths/source-key.test.js`: the exact sequence
  - `test/paths/task-paths.test.js`: commit-time freezing, event-time selection, producer failure,
    child preparation failure, async replies (ok and error), a throwing sync reply, selectors
    below provided frames
  - `test/paths/message-context.test.js`: `forwardAt` from an event handler
  - `test/vdom/vdom.test.js`: patching, shapes, namespaces, keyed groups
