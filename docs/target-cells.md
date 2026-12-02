# target/cells

What a terminal shows text as: graphemes, and the cells each takes. Imports nothing; the
terminal target (`target/tui`) lays out and writes with it.

A terminal is a grid of cells, and a character is not always one cell: `"é"` may be two code
points and is one cell, `"中"` and `"🎉"` are one code point and take two, a joiner or a
combining accent takes none. Counting what a string's length says puts everything after such a
character in the wrong place.

```js
import { cut, graphemesOf, widthOf, wrap } from "./target/cells.js";

graphemesOf("é🇦🇷x"); // ["é", "🇦🇷", "x"]
widthOf("a中🎉"); // 5
cut("中文", 3); // "中": half of "文" isn't shown
wrap("the quick brown fox", 10); // ["the quick", "brown fox"]
```

- **`graphemesOf(text)`**: the text as what a person calls its characters (`Intl.Segmenter`'s
  graphemes). Anything is read as its string.
- **`widthOfGrapheme(grapheme)`**: the cells a grapheme takes.
  - 0: a control, or what only changes the character before it (a mark, a joiner).
  - 2: an emoji (one drawn as a picture by itself, one asked to be with U+FE0F, a flag), and
    the East Asian wide and fullwidth characters (CJK, kana, Hangul, fullwidth forms).
  - 1: anything else. A symbol whose width terminals disagree on (`❤` without U+FE0F) is one,
    as most draw it.
- **`widthOf(text)`**: the cells of a whole text.
- **`fit(graphemes, width)`**: the graphemes from the start that fit in `width` cells. A wide
  one that would take the last cell and one more is left out, not halved.
- **`cut(text, width)`**: the same, as text.
- **`wrap(line, width)`**: a line broken into lines no wider than `width`: after a space where
  it can be, and inside a word that is wider than a line by itself. The spaces it breaks at
  aren't in the lines. A width of 0 or less gives one empty line.

What isn't here: widths a terminal is told to change (some can be told to draw ambiguous ones
as two), and wrapping by the Unicode line breaking rules, which break after a hyphen and between
CJK characters too.

## Its types

Each function takes and gives strings and numbers. `widthOfGrapheme` gives `0 | 1 | 2`.
