// The board's stories, each a test: run with the page's views and no page.
import { test } from "node:test";
import { testExample } from "../run-stories.js";

testExample(test, "kanban", await import("./stories.js"));
