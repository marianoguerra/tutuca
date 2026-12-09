# Changelog

## Unreleased

### Changed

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

- **`placeStyles`** (`tutuca/playground`): what every app a playground shows starts from, before
  its example's own styles: buttons, inputs and selects as the page has them. The tour's
  examples' styles now say only how each is laid out.

### Fixed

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
