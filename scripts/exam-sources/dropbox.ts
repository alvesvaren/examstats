/** Reads E-sektionen's Dropbox exam archive ("Pluggpärmen") via the Dropbox app API. */
import { z } from "zod";
import { fetchJson } from "../http.ts";
import { readMost } from "../map-concurrent.ts";
import { examFilesIn, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource, OnLeftOut } from "./source.ts";

const FOLDER_URL = "https://www.dropbox.com/scl/fo/8lx3m2r67zkr62q3ciea8/AKZONL4PGGqOAmr5AFyFRYU?rlkey=zakkncxn2qdznun8fvuvjieu0&dl=0";
const listingSchema = z.object({
  entries: z.array(z.object({ ".tag": z.string(), name: z.string() })),
  cursor: z.string(),
  has_more: z.boolean(),
});
const linkSchema = z.object({ url: z.string() });

function ask<T>(route: string, body: object, schema: z.ZodType<T>) {
  const credentials = Buffer.from(`${process.env.DROPBOX_APP_KEY}:${process.env.DROPBOX_APP_SECRET}`).toString("base64");
  return fetchJson(`https://api.dropboxapi.com/2/${route}`, schema, {
    method: "POST",
    headers: { authorization: `Basic ${credentials}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function readFolder(path: readonly string[], onLeftOut: OnLeftOut): Promise<LinkedFile[]> {
  const pathTo = (...names: string[]) => [...path, ...names].map((n) => `/${n}`).join("");
  const entries: z.infer<typeof listingSchema>["entries"] = [];
  let cursor: string | undefined;
  do {
    const page = cursor
      ? await ask("files/list_folder/continue", { cursor }, listingSchema)
      : await ask("files/list_folder", { path: pathTo(), shared_link: { url: FOLDER_URL } }, listingSchema);
    entries.push(...page.entries);
    cursor = page.has_more ? page.cursor : undefined;
  } while (cursor);
  const exams = entries.filter((e) => e[".tag"] === "file" && readFileName([e.name]));
  const files = await readMost(exams, 4, onLeftOut, async ({ name }) => ({
    name,
    ...(await ask("sharing/get_shared_link_metadata", { url: FOLDER_URL, path: pathTo(name) }, linkSchema)),
  }));
  const papers = examFilesIn(files, path);
  for (const { name } of entries.filter((e) => e[".tag"] === "folder")) papers.push(...(await readFolder([...path, name], onLeftOut)));
  return papers;
}

export const eSection: ExamSource = {
  name: "e-section",
  needs: ["DROPBOX_APP_KEY", "DROPBOX_APP_SECRET"],
  fetchPapers: async (onLeftOut) => pairFiles(await readFolder([], onLeftOut)),
};
