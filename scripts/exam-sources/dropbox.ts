/**
 * Reads "Pluggpärmen", the exam archive that E-sektionen shares on Dropbox and links from etek.chalmers.se. Dropbox's
 * robots.txt keeps scripts off the page of a shared folder, so this asks the Dropbox API, as an app and not as a user.
 */
import { z } from "zod";
import { fetchText } from "./fetch-text.ts";
import { examFilesIn, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import { readMost } from "./read-most.ts";
import type { ExamSource, OnLeftOut } from "./source.ts";

const API_URL = "https://api.dropboxapi.com/2";
const CONCURRENCY = 4;
const FOLDER_URL = "https://www.dropbox.com/scl/fo/8lx3m2r67zkr62q3ciea8/AKZONL4PGGqOAmr5AFyFRYU?rlkey=zakkncxn2qdznun8fvuvjieu0&dl=0";

const listingSchema = z.object({
  entries: z.array(z.object({ ".tag": z.string(), name: z.string() })),
  cursor: z.string(),
  has_more: z.boolean(),
});
type Entry = z.infer<typeof listingSchema>["entries"][number];
const linkSchema = z.object({ url: z.string() });

async function ask(route: string, body: object): Promise<unknown> {
  const credentials = Buffer.from(`${process.env.DROPBOX_APP_KEY}:${process.env.DROPBOX_APP_SECRET}`).toString("base64");
  const headers = { authorization: `Basic ${credentials}`, "content-type": "application/json" };
  return JSON.parse(await fetchText(`${API_URL}/${route}`, { method: "POST", headers, body: JSON.stringify(body) }));
}

async function entriesOf(path: string): Promise<Entry[]> {
  let page = listingSchema.parse(await ask("files/list_folder", { path, shared_link: { url: FOLDER_URL } }));
  const entries = page.entries;
  while (page.has_more) {
    page = listingSchema.parse(await ask("files/list_folder/continue", { cursor: page.cursor }));
    entries.push(...page.entries);
  }
  return entries;
}

async function readFolder(path: readonly string[], onLeftOut: OnLeftOut): Promise<LinkedFile[]> {
  const pathTo = (...names: string[]) => [...path, ...names].map((name) => `/${name}`).join("");
  const entries = await entriesOf(pathTo());
  const exams = entries.filter((entry) => entry[".tag"] === "file" && readFileName([entry.name]));
  // A listing has no addresses, so each exam takes a request of its own.
  const files = await readMost(exams, CONCURRENCY, onLeftOut, async ({ name }) => ({
    name,
    ...linkSchema.parse(await ask("sharing/get_shared_link_metadata", { url: FOLDER_URL, path: pathTo(name) })),
  }));
  const papers = examFilesIn(files, path);
  for (const { name } of entries.filter((entry) => entry[".tag"] === "folder"))
    papers.push(...(await readFolder([...path, name], onLeftOut)));
  return papers;
}

export const eSection: ExamSource = {
  name: "e-section",
  needs: ["DROPBOX_APP_KEY", "DROPBOX_APP_SECRET"],
  fetchPapers: async (onLeftOut) => pairFiles(await readFolder([], onLeftOut)),
};
