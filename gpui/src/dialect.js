// The tags of GPUI views: a tag is the name the shell gives what makes the element (`div`,
// `h_flex`, `v_flex`, `Button`, `Checkbox`, `Input`), an attr is a method of its builder,
// snake_case as the shell has them, called with the attr's value (`px: 12`), `class` names the
// methods that take nothing (`class: "size_full items_center"`), and `on` holds its events
// (`click`, `change`, `mouse_move`). `const { v_flex, Button } = gpui.tags`.
import { Dialect } from "tutuca";

export const GPUI_NS = "gpui";
export const gpui = new Dialect("gpui", GPUI_NS);

// The elements that show state the shell keeps from one render to the next (the text of an
// input, its cursor): the name of what makes that state, by tag. Both are of one module.
export const STATES = {
	Input: "InputState",
	NumberInput: "InputState",
	Textarea: "TextareaState",
};
// What such a state says happened, itself: these are no `on_` method of the element.
export const STATE_EVENTS = ["change", "submit", "focus", "blur"];
