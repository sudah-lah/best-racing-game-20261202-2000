import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

// Where the finished entry goes: the platform's output dir, or /output.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The repository root is the folder holding this file, so the program
// works no matter which directory it is started from.
const repoRoot = join(fileURLToPath(import.meta.url), "..");

// Make sure the output folder exists before anything is copied into it.
mkdirSync(outDir, { recursive: true });

// Hand the game in: copy the whole game folder and the screenshots
// folder from the repository into the output folder, exactly as they are.
for (const folder of ["game", "screenshots"]) {
  const source = join(repoRoot, folder);
  if (existsSync(source)) {
    cpSync(source, join(outDir, folder), { recursive: true });
  }
}

// Write the dossier from what is now in the output folder, using the
// kit's own library, so the dossier matches the handed-in files exactly.
const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
writeFileSync(join(outDir, "dossier.json"), dossier);
