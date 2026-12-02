// Defines <tutuca-playground> and <tutuca-app> in the page, with CodeMirror as the editor.
// A page that wants them loads this file and writes the tags.
import { definePlaygroundElement } from "../../dist/tutuca.playground.js";
import { CodeMirrorEditor } from "./codemirror-editor.js";

definePlaygroundElement(window, { editor: (document) => new CodeMirrorEditor(document) });
