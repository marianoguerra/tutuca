// A storybook as a page: the books of the examples, each on a bench when it is opened. The
// page says which with the links inside <tutuca-storybook>; this defines the element. The
// class names the views of all of them use are one project's: margaui compiles the css of
// all of them once, one stylesheet every example is shown with.
import { compile } from "margaui";
import { defineBenchElements } from "../../dist/tutuca.playground.js";

defineBenchElements(window, { compileClasses: compile });
