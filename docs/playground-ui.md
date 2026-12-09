# playground/ui

What a playground is around its editor, as components. Imports `porcelain/component`,
`porcelain/message`, `porcelain/schema` and `bench/ui`.

A playground is the files of an example beside a bench ([`bench/ui`](bench-ui.md)) that has
what they say on it. Its own components say only the files, which is open, and why the source
failed when it did: the app, its stories, exploring and what lint found are the bench's. No
DOM is touched here, so it is tested as an example is, with stories on a target that shows no
page.

- **`playgroundSpec`**: the root. It holds the names of the files and which is in the editor,
  whether the code is hidden, how many times the source ran, why it failed when it did, and
  `bench`, a `Bench`.
- **`playgroundSpecs`**: it and the bench's, to give an app the views of.
- **`playgroundStyles`**: how it looks, as the text of a stylesheet. The bench's
  (`benchStyles`) goes beside it.

## What it is told, and what it tells

What it can't do itself is the page's to do: fetch, edit, import. Whoever has the page sends
it what happened, and hears what is wanted as notifications that reach the host.

| It takes | Then |
|---|---|
| `sourced { files }` | the files are its tabs, the first open |
| `ran {}` | one more run: what failed before is cleared |
| `failed { why }` | why is shown; what is on the bench stays |

| It notifies | When |
|---|---|
| `runWanted` | Run is pressed |
| `resetWanted` | Reset is pressed |
| `fileOpened { name }` | a file's tab is pressed |

```js
import { benchScope } from "./bench/ui.js";
import { app } from "./porcelain/app.js";
import { playgroundSpecs } from "./playground/ui.js";

const scope = benchScope(playgroundSpecs);
const { host } = app({
	root: scope.make("Playground", { bench: scope.make("Bench") }),
	container,
	specs: playgroundSpecs,
	asks: stage.asks,
	on: { runWanted: () => run(), fileOpened: ({ name }) => editor.show(name) },
});
host.send(path(), message("sourced", { files: ["counter.js"] }));
```

## The editor isn't its own

Its view has a `<slot name="editor">`. What edits is not a component and not Tutuca's: the
page puts it there.

## How it looks

`playgroundStyles` takes the colours of the page it is in, the text's and the page's own
scheme, light or dark. `--playground-height` on the element is how tall it is, `24rem` unless
said. In a narrow place the code is above what is shown, not beside it.
