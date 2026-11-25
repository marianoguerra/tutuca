// @expect method-on-union
export interface Num {
	kind: "num";
	evaluate(scale: number): number;
}
export type Leaf = { kind: "leaf" };
export type Expr = Num | Leaf;

function show(e: Readonly<Expr>): number {
	return e.evaluate(1);
}
export const N = { start: 1 };
