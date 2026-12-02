// Assembles the static site in _site/ (gitignored), which .github/workflows/pages.yml deploys:
// the landing page (index.html), the examples it links to, the bundles they all load (dist/,
// built here first) and the README and docs/ the pages point at. The pages load nothing else:
// no node_modules, no src/.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Builds dist/, from the repository's root, which it makes the working directory.
await import("./dist.js");
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const out = "_site";
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
// The examples' tests are run here, not served (dist/tutuca.test.js is a bundle, and is).
const served = (path) => !/^examples\/.*\.test\.[jt]s$/.test(path);
for (const path of ["index.html", "examples", "dist", "docs", "README.md", "LICENSE"]) {
	cpSync(path, `${out}/${path}`, { recursive: true, filter: served });
}
console.log(`site written to ${out}/`);
