import { copyFile, cp, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = dirname(fileURLToPath(import.meta.resolve("pdfjs-dist/package.json")));

export async function buildByodAssets(outputDirectory) {
  const { version } = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8"));
  const destination = join(outputDirectory, "assets/vendor/byod-pdfjs", version);
  await mkdir(destination, { recursive: true });
  await Promise.all([
    ...["cmaps", "iccs", "standard_fonts", "wasm"].map((folder) =>
      cp(join(packageRoot, folder), join(destination, folder), { recursive: true })),
    ...["pdf.min.mjs", "pdf.worker.min.mjs"].map((file) =>
      copyFile(join(packageRoot, "legacy/build", file), join(destination, file))),
    copyFile(join(packageRoot, "LICENSE"), join(destination, "LICENSE")),
  ]);
  const script = join(outputDirectory, "scripts/byod.js");
  if (!(await readFile(script, "utf8")).includes(`/assets/vendor/byod-pdfjs/${version}/`)) {
    throw new Error("Update the BYOD PDF.js asset URL to match the installed version.");
  }
}
