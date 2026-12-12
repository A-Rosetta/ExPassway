import { randomUUID } from "node:crypto";
import { realpath, rename, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  normalizeOriginalPracticeBank,
  originalPracticeBankMaxBytes,
  originalPracticeSubjects,
} from "../shared/original-practice-content.js";

const checkout = await realpath(fileURLToPath(new URL("..", import.meta.url)));
const args = process.argv.slice(2);
const dryRun = args[0] === "--dry-run";
const [sourcePath, outputDirectory, ...extra] = dryRun ? args.slice(1) : args;

async function outsideCheckout(path) {
  const absolute = await realpath(path);
  const local = relative(checkout, absolute);
  if (!isAbsolute(local) && local !== ".." && !local.startsWith(`..${sep}`)) {
    throw new Error("Editorial files must be outside the public Git checkout.");
  }
  return absolute;
}

try {
  if (!sourcePath || (dryRun ? outputDirectory : !outputDirectory) || extra.length) {
    throw new Error("Usage: node tools/export-original-practice.mjs [--dry-run] <private-input.mjs> [private-output-directory]");
  }
  const input = await import(pathToFileURL(await outsideCheckout(sourcePath)).href);
  const sources = Object.values(input).filter((value) =>
    value && typeof value === "object" && Object.hasOwn(originalPracticeSubjects, value.code));
  if (sources.length !== 1) throw new Error("The input must export one supported subject bank.");
  const [source] = sources;
  const bank = normalizeOriginalPracticeBank({ schemaVersion: 1, ...source }, source.code);
  const json = `${JSON.stringify(bank, null, 2)}\n`;
  if (Buffer.byteLength(json) > originalPracticeBankMaxBytes(bank.code)) throw new Error("Export exceeds the editorial bank size limit.");
  if (!dryRun) {
    const output = await outsideCheckout(outputDirectory);
    const temporary = join(output, `.${bank.code}-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, json, { flag: "wx", mode: 0o600 });
      await rename(temporary, join(output, `${bank.code}.json`));
    } finally {
      await unlink(temporary).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
  process.stdout.write(`${dryRun ? "Validated" : "Exported locally"} ${bank.code} for editorial/original-practice/${bank.code}.json\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
