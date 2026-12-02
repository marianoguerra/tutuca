export declare const graphemesOf: (text: unknown) => string[];
export declare const widthOfGrapheme: (grapheme: string) => 0 | 1 | 2;
export declare const widthOf: (text: unknown) => number;
export declare const fit: (graphemes: readonly string[], width: number) => string[];
export declare const cut: (text: string, width: number) => string;
// A line broken into lines no wider than `width`.
export declare const wrap: (line: string, width: number) => string[];
