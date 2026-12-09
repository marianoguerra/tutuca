# playground/element

An editor beside a bench with what its source says on it: `<tutuca-playground>`. Imports
`porcelain/app`, `porcelain/message`, `porcelain/path`, `bench/app-element`, `bench/example`,
`bench/ui`, `bench/element`, `playground/sources` and `playground/ui`.

It joins what the modules before it are. The files of an example
([`sources`](playground-sources.md)) are put in an editor. Imported, they say an example
([`example`](bench-example.md)), which is put on a bench
([`bench/element`](bench-element.md)'s `Stage`). Around both is the playground's own app
([`ui`](playground-ui.md)). It has no logic of its own for the app, its stories or lint: a
playground is a bench and a source editor.

- **`definePlaygroundElement(window, given)`** defines `<tutuca-playground>` in that window,
  once, and `<tutuca-app>` with it, and gives its class. What a page has is given, and each has
  what the window gives unless said:
  - `editor(document)` gives what the files are edited with: a `TextareaEditor` unless given.
  - `fetch(url)` gets a file.
  - `importModule(url)`, `makeUrl(text)` and `dropUrl(url)`: how what was linked is imported,
    and how a text is given an address and it is taken back.
- **`TextareaEditor(document)`**: an editor that is a `<textarea>`. Ctrl+Enter asks for a run,
  and Tab writes a tab.

```html
<tutuca-playground src="examples/tour/counter.js"></tutuca-playground>
<script type="module">
	import { definePlaygroundElement } from "./dist/tutuca.playground.js";
	definePlaygroundElement(window);
</script>
```

| Attribute | Says |
|---|---|
| `src` | the example to fetch, relative to the page |
| `tab` | the bench's panel it starts on: `stage`, `stories`, `state`, `records`, `explore` or `lint` |
| `collapsed` | that the code starts hidden |
| `paused` | that time doesn't pass by itself in what is shown |

## A run

Run, Ctrl+Enter in the editor, and loading an example all do the same:

1. The files as the editor has them are linked, each given an address of its own.
2. The entry is imported, and what it says is its example.
3. It is put on the bench in place of the one before: the story shown stays when the new
   source still has it. The bench asks for a place, and the run is shown in it.
4. The playground's app is told `ran`.
5. The addresses of the run before are given back.

What throws on the way (a file that doesn't parse, a module that says no example, a story that
can't start) is told as `failed` instead, with why. What was shown stays, so a slip while
typing doesn't take the app away. A run that another overtook is left out.

**Reset** puts the files back as they were fetched, and runs.

## What was done by hand goes on from where it was left

A run doesn't start the app again when something was done to it by hand. It goes on from the
state it had, made again with the components the source says now
([`example.start`](bench-example.md#carrying)): edit a view or a handler, run, and the counter
is still at 7. What didn't fit is said above the app, a line each, and so is why when it had
to start again. A story nobody touched starts as the new source says, its acts taken.

Reset, loading an example and picking another story start from the story's own start.

`element.load(src)`, `element.run()` and `element.reset()` do these from outside, and each
gives a promise of when it is done. `element.ui` is the playground's own app,
`element.stage` what has the example on it, and `element.example` the example.

## The editor is given

A playground has no editor of its own beyond a textarea: what edits is large, and a page may
have one already. An editor is anything with:

- `element`: what is put in the page. It goes in the playground's own children, in the slot
  the playground's view leaves for it, so it is styled as the page styles it.
- `setText(name, text)` and `textOf(name)`: the text of a file, as it was fetched and as it is
  now.
- `show(name)`: which file is being edited.
- `clear()`: drops every file, before another example's are set.
- `destroy()`: takes it out of the page and lets go of what it holds, when the playground
  leaves the page.
- `onRun`: set by the playground, and called when whoever edits asks for a run from the
  keyboard.

`examples/playground/codemirror-editor.js` is one of CodeMirror, which `scripts/dist.js`
bundles for the examples into `dist/codemirror.js`. No bundle of Tutuca has it.

```js
import { definePlaygroundElement } from "./dist/tutuca.playground.js";
import { CodeMirrorEditor } from "./examples/playground/codemirror-editor.js";

definePlaygroundElement(window, { editor: (document) => new CodeMirrorEditor(document) });
```

## What it doesn't do

- **Only the state is carried from one run to the next.** What was waiting is given up, the
  acts done by hand before are not kept, and the page is shown anew: what is typed in a box
  and not yet in the state is lost, and so is the focus.
- **A story isn't kept where it was left when another is picked.** It starts again.
- **One example.** A page that offers several has its own list and calls `load`
  (`examples/playground/main.js`).
- **What an example imports is trusted.** The source runs in the page, as the page's own
  modules do.

## Its types

- `Editor`: what an editor is. `PlaygroundGiven`: what `definePlaygroundElement` is given.
- `PlaygroundElement`: the element, with `ui`, `editor`, `sources`, `linked`, `stage`,
  `example`, `carries`, `ready`, `start`, `load`, `reset` and `run`.
