#!/usr/bin/env node
// Writes what the GTK installed here says of its widgets, for the lint rule:
//   node gtk/bin/manifest.js [file]   (gtk-manifest.json when no file is given)
import { writeFileSync } from "node:fs";
import process from "node:process";
import { buildManifest } from "../src/manifest.js";

const file = process.argv[2] ?? "gtk-manifest.json";
const manifest = buildManifest();
writeFileSync(file, `${JSON.stringify(manifest, null, "\t")}\n`);
console.log(
	`${file}: ${manifest.widgets.length} widgets, ${Object.keys(manifest.types).length} types (GTK ${manifest.gtk}, libadwaita ${manifest.adw})`,
);
