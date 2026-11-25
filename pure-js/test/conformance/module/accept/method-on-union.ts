// A method called on a union: every member has it, with the same signature.
export type Env = { [name: string]: number };
export interface Num {
	kind: "num";
	value: number;
	evaluate(env: Env): number;
}
export interface Ref {
	kind: "ref";
	name: string;
	evaluate(env: Env): number;
}
export type Expr = Num | Ref;

function twice(e: Readonly<Expr>, env: Readonly<Env>): number {
	return e.evaluate(env) * 2;
}
export const Calc = {
	total(es: Readonly<Expr[]>, env: Readonly<Env>): number {
		return es.reduce((n, e) => n + twice(e, env), 0);
	},
};
