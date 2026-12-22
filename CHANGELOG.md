# Changelog

## Unreleased

### Added

- `app` passes an ask's time limit by itself: `wait` is the page's timers unless another is given
  (`waitWithTimeout`). `pageTarget` is the target it makes, for whoever joins one another way.
- `stageElementIn(window)` (`bench/element`) is what the bench's elements and the playground are
  made from. `elementsIn` and `disabledAt` are `util/find`'s.

### Changed

- `extra/story` is three modules: `extra/story-acts` (`Names`, starts, actions and claims),
  `extra/story-rules` (the rules) and `extra/story` (stories, books and runs). `extra/lint` reads
  the views, and stands on `extra/lint-spec`, `extra/lint-types` and `extra/lint-source`. The bundles
  export what they did, but for the type `Led`: what changes is an import of a module of `src/`
  by its path. Where a path leads is `lint.types.leadsTo`, in place of `lint.leadsTo`.
- **What an instance is made with is frozen**: a list or a map given to `make` can't be changed
  afterwards by whoever gave it, as what an `update` leaves can't. Before, only the instance was.

### Fixed

- **An answer, a reply and what a watcher is told follow a component that moved.** Whom each is
  for is found by its id where it is now (`Address.find`). Before, one whose place in a list
  changed while it waited, as when an item before it was removed, was never told, and stayed
  waiting. For one that was removed they are dropped, as before.
- **A bench leaves an example's controls to its class names.** What a bench gives every
  control (`placeStyles`) is in a layer, after Tailwind's base and before its components and
  utilities: a `btn` of an example is drawn as margaui draws one. Before, the bench's own
  padding, border and background were over it. An example with no class names looks as it did.
- **A task that throws no longer holds up the others.** What ran before it in the same turn is
  shown, and what waits after it gets a turn: before, both waited for the next message.
- **Sync loses no change.**
  - A `RemoteEngine` attached again goes on: it sends what changed meanwhile, or gives it to
    `on.rejected` when somebody else came first. Before, one detached with a batch not
    confirmed never pushed again, and what changed while detached was never sent.
  - `engine.reconnected()` is for a transport that lost messages: a lost confirmation no longer
    stops the client.
  - A resync, or a peer's change, that takes an item out of a list leaves the fields that aren't
    shared with the items they are of.
  - Two people typing at once in an empty text both land (`extra/sync-automerge`).
  - A change made while engines are told of another is told after it, once, to every engine.
  - A `HistoryEngine` attached again has an entry for the root there is.
- **Who `app` was given to answer its asks is taken out of the scope when it stops**
  (`scope.unregister`): an app can be started again in the same scope, an Effect app isn't
  answered by the services of the run before, and an example with `asks` shows on a bench.
- **Targets.**
  - In a terminal, what has the focus, is scrolled or is dragged is known by the components it is
    in and not by where they are: the focus stays with its item when others leave the list, and
    a `dragend` is told by what was dragged. A disabled button takes no click, Ctrl+C quits with
    whatever it comes, and a sideways wheel or a fourth button is no event.
  - `itemsOf` gives an id each to a component shown twice side by side and to items that are no
    component; its `TreeItem`s say `within`, the ids of the components alone.
  - On a page, a drag whose drop took what was dragged out of the page is over, so the next
    drop, of a file say, isn't of it. An input's value is written after its type and range.
  - Markdown escapes `---`, `===` and `## ` at the start of a line, `&copy;`, and a `!` before a
    link; where a link leads may have spaces and parentheses; a cell or a heading is one line; a
    literal's value may be a number; an item's `spread: false` holds its list tight.
- **Tests say what is wrong.**
  - `leadsTo` with `{ ms }` is broken when the second thing comes after its time, however far
    time is let pass at once; what it lets pass at the end no longer changes what other rules say.
  - A trial (`mustHold`, an exploration at random) whose every run was given up throws, as it
    tried nothing; and numbers between two that have no whole one between them are made.
  - A disabled control takes no event: `driver.fire` throws, and exploring doesn't choose it.
  - `answers(ask, "ok", null)` answers null, a pattern with `g` finds all there is, an event
    fired has the defaults a target gives, and two states that differ only in the ids given are
    one when ids are a map's keys too.
  - A stopped driver's target is let go of.
- A handler that broke its contract cancels nothing, as it sends nothing. An `IdentityCache` shows
  a view defined again wherever it is. A loop over a field that is null goes over nothing.
- An app shown on a bench has its `target`, as any app in a place. A `tab` that names no panel
  starts a bench on its stage, as it does a playground.
- A bench that is live lets pass only the time that is left until the first thing that waits.

## 2.0.0-beta.5

### Changed

- **Stories, properties and exploration are one design**, and everything in it is data. A
  run is acts taken on a driver; an act is an action or a claim; a rule is said of a whole run;
  a book holds stories, rules and what could be done next. A run somebody wrote, one made at
  random, one of every run there is and one made again differ only in who chose its actions.
  - `extra/story` is rewritten. A story says where it starts (`start`: a `NamedStart` or a
    `Makes`) in place of `make`, and holds no function: what has to be one is a name in its
    book's `Names` (`starts`, `checks`, `views`, `moves`, `on`, `target`, `scope`). `StoryRun`
    is `Run`. A result is `"ok"`, `"failed"`, `"error"` (it couldn't be told) or `"skipped"`.
  - `porcelain/story` reads as before: `story(title, { make, acts })` and `holds(label, fn)`
    put their functions in the book's names. A book's `target` and `on` are in its names
    (`book.names.target`).
  - A `Driver` takes an `environment` in place of a `target` (`new Tree(makeTarget)`,
    `new Dom(window, makeTarget)`), and so does a run: `story.run({ environment })`.
  - `sends`, `applies` and `answers` say their args in a run's lines.
- **The playground is a bench and a source editor.** `playgroundSpec` holds the files, why the
  source failed and a `bench`; its tabs, `titles`, `shown`, `stories`, `issues` and the
  messages `showTab`, `showStory` and `carried` are the bench's (`ran` takes nothing).
  `storyRunSpec` and `placeStyles` are `bench/ui`'s, `storySaid` is `bench/subject`'s
  `runSaid`, and `issueSaid` is there too. `<tutuca-playground tab>` names a panel of the bench
  (`stage` in place of `app`), and the place is named `stage N`. `element.live` and
  `element.left` are gone: `element.stage` has the subject. A story is no longer kept where it
  was left when another is picked; what was done by hand is still carried across a run.
- **`playground/example` and `playground/app-element` are `bench/example` and
  `bench/app-element`.** The bundle exports the same names.
- **`extra/pbt` is gone, and fast-check with it.** `Arbitraries` is `Values` (`extra/values`),
  `MessageCommand` is the `Messages` move (`extra/moves`), `neverBreaks` is
  `explorer.anywhere(spec)` and `isDeterministic` the `agrees()` rule.

- **The site, the playground and the examples have one look**: black on white (white on black
  in dark mode), set in Geist and Geist Mono (`dist/fonts/`, from `@fontsource-variable`), with
  thin rules and small radii. The pages share `examples/site.css`; the margaui examples share
  `examples/margaui-theme.css`, a black and white theme over margaui's light one. The
  playground's editor highlights in shades of grey and follows the page's scheme by itself
  (`@codemirror/theme-one-dark` is no longer a dev dependency).
- **A playground reads the page's custom properties** (`--fg`, `--bg`, `--muted`, `--line`,
  `--line-strong`, `--subtle`, `--hover`, `--bad`, `--good`, `--font-sans`, `--font-mono`),
  falling back to the page's text colour and scheme when it sets none.

### Added

- **A bench: an example hosted live, in a page or in memory** (`src/bench/`, in
  `tutuca.playground.js`).
  - `bench/subject`: a `Subject` is an example on one driver. A story's acts are taken one at
    a time, forwards and back; what is done by hand (an event on what is shown, a message, an
    answer, time let through) is an act too, so a session reads and is kept as a story. Its
    book is checked and explored beside it. `perform(op, args)` does any of it by name and
    answers with `said()`, all of it as plain data: an agent drives it with no browser.
  - `bench/ui`: `benchSpec`, a component whose state is what the subject says, and which asks
    (`BenchAsk`) for what is done. Panels: Stage, Stories, State, Records, Explore, Lint, each
    there when what it shows is. `storybookSpec` is a bench over many books.
  - `bench/element`: `<tutuca-bench src>` and `<tutuca-storybook>` (a link per book), and
    `Stage`, which joins a subject to a bench in a window. On a page the run is shown by a
    `DomTarget`, events on it are recorded as acts, and time passes with the world's.
  - **One stylesheet of the views' class names**: `defineBenchElements(window,
    { compileClasses })`, given margaui's `compile`, reads the class names of the views of
    every book a page shows and compiles them once, into one sheet every place adopts
    (`ClassSheet`). An example is shown once its css is made. The page's theme is the places'
    (`pageTheme`): margaui's css gives each shadow root its light default, which hid a dark
    page's theme, so an example showed light on a dark page, its text unreadable.
  - On the stage, a story's acts scroll by themselves under what is shown, which stays where it
    is: a long story made the whole panel scroll, the example with it.
  - `examples/storybook/`: the books of every example.
  - [`bench/element`](docs/bench-element.md#in-a-project-of-your-own) says how a project
    that installs tutuca has a storybook: with an import map, or with a bundler
    (`importModule` and Vite's `import.meta.glob`).
- **Every example's book says rules, and what it covers.** The tour (in its three ways), the
  composition comparison, the todos, the kanban and the drawing each have rules that hold of
  any run, `cover: "messages"`, and bounds or moves where exploring needs them. The app's
  by-hand test is a book (`appBook` in `examples/app/stories.js`), run in a tree and on a
  page; what a story can't say stays by hand. The app's asks say what they take and give, and
  its components say them in `uses`, so its book is explored too: four rules, moves that
  search for a drink and answer as a server would, bounds, and every message covered.
- A watcher of a host is told `applied(specName, messageName)` for each pure message a
  handler applies, and a `Driver` keeps them (`driver.applied`).

- **`check(book, { explore })`** (`extra/explore`): a book's stories run, and its rules tried
  on runs nobody wrote: at random (the first failure made as simple as can be), every way (the
  nearest failure first, each state reached once) and from anywhere a component may be (with
  whether a story leads to where it failed). What is found is a run that reads as a story:
  `sourceOf(run.asStory(title))` is its text. It needs no page, no browser and no test runner.
- **Rules over a run** (`extra/story`): `always`, `never`, `leadsTo(from, to, { steps } or
  { ms })`, `onlyAfter`, `canAlways`, `agrees(other, view)`, `handled`, `endsClean`. A story's
  `expect` is a rule it is to break.
- **Claims of state**: `has(expected, path)`, `queries(name, expected)`, `arrives(name, path)`,
  `changes(label, check)`.
- **Moves** (`extra/moves`): what can be done next, from what is shown (`anyEvent`), from what
  the components say they take (`anyMessage`), `anyAnswer`, `anyTimer`, `weighted`, `when`.
- **Coverage**: which messages were handled and which fields changed over a check; a book that
  says `cover: "messages"` or `"fields"` is broken while something is missing.
- **Environments** (`extra/environment`): `Memory`, `Tree`, `Dom`, `Browser`, one level. An act
  says the least it needs; what needs more is left out, saying so, and nothing fails for want
  of one.
- **`extra/vocabulary`**: classes said once go to plain data and back, and to components that
  show and edit them and back. `VOCABULARY` (`extra/explore`) is that of stories, books, moves,
  runs and reports. A kind says its name, `new Kind(name, cls, fields)`: it is what is written
  under `$`, and a bundler that minifies renames classes, so a storybook built by one failed to
  start (`The kind e is already said`) and wrote other names than a build that doesn't.
- **`extra/choice`** and **`extra/values`**: a run as a list of numbers (`Choices`, `trial`,
  `shrink`, `every`), and values of the components' types made from them.
- **`placeStyles`** (`tutuca/playground`): what every app a playground shows starts from, before
  its example's own styles: buttons, inputs and selects as the page has them. The tour's
  examples' styles now say only how each is laid out.

### Fixed

- Coverage counts a pure message a handler applies to what it holds (`apply(draft.part,
  "bump")`): it was said never handled.
- `vocabulary.toComponent` and `fromComponent` take `{ scope }`: something that holds a
  component that isn't of the vocabulary (a message that carries a card) is shown and read
  back, where it was refused.
- A run found at random is made simpler a step at a time (`choices.mark()`, `shrink`'s
  `marks`): taking numbers out of the middle of a step left the steps after it to mean
  something else, so long runs stayed long. An exploration's `runs` no longer counts the runs
  that made it simpler.
- The tour's task group: a job whose work failed, or that nobody answered, stayed working for
  ever while its group settled. It is `failed` now. Exploring found it.

- **A playground given `--playground-height: 100%` fills its element.** The container between
  the element and the playground had no height, so it grew with the editor's text instead, and
  the playground page's Run bar was below the window.

## 2.0.0-beta.4

### Fixed

- **A property that already reads what is wanted is still written.** The vdom skipped writing a
  property the element already read as equal, but a read is not always what was set:
  `<progress value={0}>` stayed indeterminate (it reads 0 without its attribute), `<meter>` and
  `<li>` lost a 0, `<img alt="">` lost its alt (decorative, not missing), an `<option>`'s value
  followed its text, and a progress or meter value clamped to `max` kept the old one when `max`
  grew. Only `value` on `input`, `textarea` and `select` and `checked` on `input` are still
  compared with what the element has; any other property is written whenever its vnode changes.

## 2.0.0-beta.3

### Changed

- **A message runs with all it caused before the next one.** What a handler asks for
  (`notify`'s hops, `sendAt`, `reply`, an answer given at once) runs before anything that was
  waiting when its message came; it used to wait behind it. `host.arrive` runs an event and
  all it caused before it returns and shows the page, and a turn's `budget` never ends it
  halfway through what a task caused. A component that keeps another in step by notifying it
  is never seen out of step: not shown, not by the next event, not by an invariant. Code that
  counted on a message running between another and what it caused sees them in the new
  order. `TaskQueue` has `caused`, `hasCaused` and `runCaused()` (`docs/queue.md`).

### Added

- **`examples/composition-comparison/`**: Ty Overby's composition challenges
  (https://tyoverby.com/composition-comparison/) solved in tutuca, one file each.

## 2.0.0-beta.2

### Added

- **Types for the bundles.** Each bundle has its types beside it (`dist/tutuca.<name>.d.ts`,
  and a `.min.d.ts`), so `tutuca`, `tutuca/core`, `tutuca/effect` and the others are typed from
  TypeScript with nothing to configure. They are the types of the modules the bundle exports. A
  type several of its modules have under one name is left out, and imported from its module
  (`docs/types.md` says which).

## 2.0.0-beta.1

A full rewrite, and a breaking release: nothing of 1.0.0-beta.6 is kept, and nothing stands in
for what is gone. There are no aliases, no deprecated names and no migration layer: an app
written for 1.0.0-beta.6 is written again, from the README.

### Breaking

- **The API.** The modules of `src/` are new, with new names and new shapes: no export of
  1.0.0-beta.6 is promised to be here, or to mean what it meant. The README's Concepts and
  Module reference say what there is, and `docs/` has a worked example of each module.
- **The import paths.** `tutuca` is now the full bundle (`dist/tutuca.full.js`), not
  `src/tutuca.js`, and the paths beside it are the other bundles: `tutuca/core`, `tutuca/tui`,
  `tutuca/dev`, `tutuca/lint`, `tutuca/test`, `tutuca/playground` and `tutuca/effect`. Every
  other path of 1.0.0-beta.6 is gone, with nothing in its place: `tutuca/vdom`,
  `tutuca/tui/target`, `tutuca/tui/element`, `tutuca/jsast`, `tutuca/llm`, `tutuca/mdast`,
  `tutuca/ps`, `tutuca/pdf`, `tutuca/docx` (and their `/target`), `tutuca/tree`, `tutuca/meta`,
  `tutuca/classes`, `tutuca/testing`, `tutuca/pbt`, `tutuca/storybook`, `tutuca/element`,
  `tutuca/history`, `tutuca/history/bar`, `tutuca/sync`, `tutuca/sync/remote` and
  `tutuca/sync/automerge`.
- **The bundles.** `dist/` is `tutuca.<bundle>.js`, each with a `.min.js`, and the chunks they
  share in `dist/chunks/`: a bundle is its file plus the chunks beside it. The README's Bundles
  table says what each is for.
- **Modules as they are written.** `tutuca/src/<module>.js` is a module with its types beside
  it. The bundles have no types of their own yet. Import from the bundles or from `src/`, not
  from both: each has its own copy of every class.
- **Effect.** `tutuca/effect` is new, and imports `effect` (^4.0.0), an optional peer
  dependency that the app provides.
