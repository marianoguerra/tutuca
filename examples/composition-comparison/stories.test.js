// The examples of the composition comparison: lint finds nothing wrong in each, and its
// stories pass.
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { testExample } from "../run-stories.js";

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter(
	(name) => name.endsWith(".js") && !name.endsWith(".test.js") && name !== "main.js",
);

for (const file of files) testExample(test, file, await import(join(here, file)));
