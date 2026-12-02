import { type Op, type OpPath, type PlainData } from "./sync-ops.js";
import type { Plain } from "./sync-plain.js";
export type ToPlain = (value: unknown, path: OpPath) => PlainData;
export declare const diff: (prev: unknown, next: unknown, plain: Plain, toPlain?: ToPlain) => Op[];
