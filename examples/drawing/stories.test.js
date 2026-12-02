// The drawing's stories, each a test: run with the page's views and no page.
import { test } from "node:test";
import { testExample } from "../run-stories.js";

testExample(test, "drawing", await import("./stories.js"));
