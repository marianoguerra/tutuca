# playground/sources

The files a module is made of, as text, and the same files as modules that can be imported
after an edit. Imports nothing.

A page imports a module by its address, and what is at an address can't be changed from the
page. So an edited file is given an address of its own, and what imports it is made to name
that one. What fetches a file and what makes an address are given: a page gives `fetch` and
`URL.createObjectURL`, a test gives its own.

- **`loadSources(entry, { fetch })`** fetches the module at an address and every file of its
  folder it imports, and what those import. It gives a `Sources`. A file that can't be fetched
  throws, and says which.
- **`Sources(entry, files)`**: `files` is the text at each address, the entry's first.
  - `folder`, and `nameOf(url)`: a file as whoever reads the folder would name it
    (`"counter.js"`, `"parts/row.js"`). `names` is every file's.
  - `textOf(name)`, and `withText(name, text)`: the same files, with one of another text.
- **`linkSources(sources, { makeUrl, dropUrl })`** gives each file an address of its own
  (`makeUrl(text)`), a file after what it imports, and gives a `Linked`.
- **`Linked`**: `entry` is the address to import, and `urls` those that were made. `drop()`
  gives them back (`dropUrl(url)`); what was imported from them stays as it is.

```js
import { linkSources, loadSources } from "./playground/sources.js";

const sources = await loadSources(new URL("examples/tour/counter.js", location).href, { fetch });
const edited = sources.withText("counter.js", editor.value);
const linked = linkSources(edited, {
	makeUrl: (text) => URL.createObjectURL(new Blob([text], { type: "text/javascript" })),
	dropUrl: (url) => URL.revokeObjectURL(url),
});
const module = await import(linked.entry);
```

## What is a file of it, and what isn't

A file of a module is one it imports by a relative name that stays in the entry's folder.
What is outside the folder isn't: the library the example is written with
(`"../../dist/tutuca.full.js"`), a module of another example. Those are not fetched, shown or
edited.

Linked, each import is one of three things:

| It names | It becomes |
|---|---|
| a file of the module | the address made for that file |
| something else by a relative name | its address in full: a made address has no folder to be relative to |
| a bare name, or an address in full | itself: the page resolves it as it does for any module |

So an example is an ordinary file. It imports the bundles the way every other example does,
runs unedited as a plain module, and needs no import map. Edited and linked, it imports the
same bundles from the same addresses, so the page has one copy of them and the example's
classes are the playground's.

## What it doesn't do

- **It reads imports with a pattern**, not a parser: `from "x"`, `import "x"` and
  `import("x")`. A string that looks like one in a comment is taken for one.
- **Files that import each other** can't be given addresses this way, as each would need the
  other's first. Linking them throws, says the round (`a.js → b.js → a.js`), and gives back
  what it had made.

## Its types

`FetchText`: what fetches a text, a page's `fetch` or what stands for it.
