// The examples of the tour, as a playground reads them: each says an example, lint finds
// nothing wrong in it, and its stories pass. What the landing page shows is what is tested.
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { testExample } from "../run-stories.js";

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter(
	(name) => name.endsWith(".js") && !name.endsWith(".test.js"),
);

for (const file of files) testExample(test, file, await import(join(here, file)));
