import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";

/**
 * JSON with one list item per line, so a committed data file diffs line by line.
 * `fields` come first on one line, then the items of `list` under `key`.
 */
export function toJsonLines(fields: Record<string, unknown>, key: string, list: readonly unknown[]): string {
  const head = Object.entries(fields).map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)},`);
  return `{${head.join("")}${JSON.stringify(key)}:[\n${list.map((item) => JSON.stringify(item)).join(",\n")}\n]}\n`;
}

/** Creates parent directories and writes `list` under `key` with one item per line. */
export async function writeJsonLines(file: string, fields: Record<string, unknown>, key: string, list: readonly unknown[]): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, toJsonLines(fields, key, list));
}

/** Reads `file` as UTF-8 JSON and validates it against `schema`. */
export async function readJson<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** Like `readJson`, but a file that does not exist gives null. Any other error still throws. */
export async function readOptionalJson<T>(file: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    return await readJson(file, schema);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}
