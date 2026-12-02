// What a terminal shows a character as: a grapheme (what a person calls one character, which may
// be several code points) and the cells it takes, none, one or two.

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export const graphemesOf = (text) =>
	Array.from(segmenter.segment(String(text)), (segment) => segment.segment);

// The East Asian wide and fullwidth ranges: Hangul Jamo, CJK, kana, Hangul, fullwidth forms.
const WIDE = [
	[0x1100, 0x115f],
	[0x2e80, 0x303e],
	[0x3041, 0x33ff],
	[0x3400, 0x4dbf],
	[0x4e00, 0x9fff],
	[0xa000, 0xa4cf],
	[0xa960, 0xa97f],
	[0xac00, 0xd7a3],
	[0xf900, 0xfaff],
	[0xfe30, 0xfe4f],
	[0xff00, 0xff60],
	[0xffe0, 0xffe6],
	[0x20000, 0x3fffd],
];
const isWide = (code) => WIDE.some(([from, to]) => code >= from && code <= to);
// An emoji: one drawn as a picture by itself, or one asked to be (U+FE0F), or a flag.
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\u{FE0F}|\p{Regional_Indicator}{2}/u;
// What takes no cell: controls, and what only changes the character before it.
const NOTHING = /^[\p{Cc}\p{Cf}\p{M}]*$/u;

export const widthOfGrapheme = (grapheme) => {
	if (NOTHING.test(grapheme)) return 0;
	return EMOJI.test(grapheme) || isWide(grapheme.codePointAt(0)) ? 2 : 1;
};

export const widthOf = (text) =>
	graphemesOf(text).reduce((width, grapheme) => width + widthOfGrapheme(grapheme), 0);

// The graphemes from the start of a text that fit in so many cells.
export const fit = (graphemes, width) => {
	const fitting = [];
	let used = 0;
	for (const grapheme of graphemes) {
		used += widthOfGrapheme(grapheme);
		if (used > width) break;
		fitting.push(grapheme);
	}
	return fitting;
};

export const cut = (text, width) => fit(graphemesOf(text), width).join("");

// A line broken into lines no wider than `width`: after a space where it can, inside a word
// where the word is wider than a line. The spaces it breaks at are left out.
export const wrap = (line, width) => {
	if (width <= 0) return [""];
	const lines = [];
	let current = [];
	let used = 0;
	for (const word of line.split(/(?<= )/)) {
		const graphemes = graphemesOf(word);
		const wordWidth = widthOf(word.trimEnd());
		if (used > 0 && used + wordWidth > width) {
			lines.push(current.join("").trimEnd());
			current = [];
			used = 0;
		}
		for (const grapheme of graphemes) {
			const cells = widthOfGrapheme(grapheme);
			if (used + cells > width && grapheme !== " ") {
				lines.push(current.join("").trimEnd());
				current = [];
				used = 0;
			}
			current.push(grapheme);
			used += cells;
		}
	}
	lines.push(current.join("").trimEnd());
	return lines;
};
