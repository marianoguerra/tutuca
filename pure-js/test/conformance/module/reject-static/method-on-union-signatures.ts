// @expect method-on-union
export interface Num {
	kind: "num";
	evaluate(scale: number): number;
}
export interface Text {
	kind: "text";
	evaluate(scale: number): string;
}
export type Expr = Num | Text;

function show(e: Readonly<Expr>): string {
	return String(e.evaluate(1));
}
export const N = { start: 1 };
