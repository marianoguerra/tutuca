// What the tracker's ports share of components/thing-tracker/common.js: its look, after
// shadcn's zinc theme in daisyUI terms. A module of helpers and constants, imported for their
// values. Not here: common.js's field types (measureRef, eventRecord) and the app's panels,
// intervals and tabs, which only the app (index.js, not ported) uses.

export const MUTED = "text-base-content/60";
export const STICKY =
	"sticky top-0 z-20 border-b border-base-300 bg-base-100/85 px-4 py-2.5 backdrop-blur-lg";
const PILL = "rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0";
const PILL_ON = `${PILL} border-transparent bg-primary text-primary-content`;
const PILL_OFF = `${PILL} border-base-300 ${MUTED}`;
export const SEG = "flex rounded-lg bg-base-200 p-0.5 text-sm font-medium";
const SEG_ON = "flex-1 rounded-md px-1.5 py-1.5 text-xs sm:text-sm bg-base-100 shadow-sm";
const SEG_OFF = `flex-1 rounded-md px-1.5 py-1.5 text-xs sm:text-sm ${MUTED}`;
export const ICON_TOGGLE = "flex size-9 shrink-0 items-center justify-center rounded-md border";
export const BANNER = "mx-4 mt-3 rounded-lg border border-base-300 bg-base-200/40 p-3 text-xs";
export const LINK = "underline underline-offset-2 cursor-pointer";
export function pick(on: boolean): string {
	return on ? PILL_ON : PILL_OFF;
}
export function seg(on: boolean): string {
	return on ? SEG_ON : SEG_OFF;
}
