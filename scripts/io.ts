import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";

/** JSON with one list item per line so committed data files diff line by line. */
const toJsonLines = (fields: Record<string, unknown>, key: string, list: readonly unknown[]): string =>
  `{${Object.entries(fields)
    .map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)},`)
    .join("")}${JSON.stringify(key)}:[\n${list.map((item) => JSON.stringify(item)).join(",\n")}\n]}\n`;

export async function writeJsonLines(file: string, fields: Record<string, unknown>, key: string, list: readonly unknown[]) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, toJsonLines(fields, key, list));
}

export const readJson = async <T>(file: string, schema: z.ZodType<T>): Promise<T> => schema.parse(JSON.parse(await readFile(file, "utf8")));

/** Like `readJson`, returning null on ENOENT and rethrowing any other error. */
export async function readOptionalJson<T>(file: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    return await readJson(file, schema);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}
