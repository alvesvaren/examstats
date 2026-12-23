/**
 * Reads the exam archives that student divisions keep in public Google Drive folders, with a folder per course. A
 * folder's page has the list of its files in a script, so this needs no API key. The list stops at 50 files.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { fetchText } from "./fetch-text.ts";
import { courseCodesIn, pairFiles, readFileName, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

/** What robots.txt on drive.google.com asks for between requests. */
const PAUSE_MS = 1000;
const MAX_LISTED = 50;
const FOLDER = "application/vnd.google-apps.folder";
const DOCUMENTS = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.google-apps.document",
];

const LISTING = /window\['_DRIVE_ivd'\] = '(.*?)'/s;
/** Each item starts with its id, the ids of its parents, its name and its type. */
const listingSchema = z
  .tuple([z.array(z.tuple([z.string(), z.unknown(), z.string(), z.string()]).rest(z.unknown())).nullable()])
  .rest(z.unknown());

export interface DriveItem {
  id: string;
  name: string;
  type: string;
}

/** The items on the page of a Drive folder. */
export function itemsOfPage(html: string): DriveItem[] {
  const listing = LISTING.exec(html)?.[1];
  if (!listing) throw new Error("no list of files on the page of a Drive folder");
  // The list is JSON in a JavaScript string, which escapes some characters by their code.
  const json = listing
    .replaceAll(/\\x([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replaceAll("\\/", "/")
    .replaceAll("\\\\", "\\");
  const [items] = listingSchema.parse(JSON.parse(json));
  return (items ?? []).map(([id, , name, type]) => ({ id, name, type }));
}

/** The exam files among `items` in the folder at `path`. A file counts for the courses in its own name and its folder's. */
export function examFilesOf(items: readonly DriveItem[], path: readonly string[]): LinkedFile[] {
  const folderCodes = path.map(courseCodesIn).findLast((codes) => codes.length > 0) ?? [];
  return items.flatMap(({ id, name, type }) => {
    const file = DOCUMENTS.includes(type) ? readFileName(name) : null;
    if (!file) return [];
    const codes = new Set([...folderCodes, ...courseCodesIn(name)]);
    return [...codes].map((code) => ({ ...file, code, url: `https://drive.google.com/file/d/${id}/view` }));
  });
}

let lastFetch: Promise<unknown> = Promise.resolve();

/** The text at `url`, after every fetch before it, since all the sources here read the same site. */
function fetchInTurn(url: string): Promise<string> {
  const text = lastFetch.then(() => fetchText(url));
  lastFetch = text.catch(() => null).then(() => sleep(PAUSE_MS));
  return text;
}

async function readFolder(id: string, path: readonly string[]): Promise<LinkedFile[]> {
  const items = itemsOfPage(await fetchInTurn(`https://drive.google.com/drive/folders/${id}`));
  if (items.length >= MAX_LISTED) console.warn(`Drive lists only the first ${MAX_LISTED} files of ${path.join("/")}`);
  const files = examFilesOf(items, path);
  for (const folder of items.filter((item) => item.type === FOLDER)) files.push(...(await readFolder(folder.id, [...path, folder.name])));
  return files;
}

const driveSource = (name: string, folders: Readonly<Record<string, string>>): ExamSource => ({
  name,
  async fetchPapers() {
    const files: LinkedFile[] = [];
    for (const [folder, id] of Object.entries(folders)) files.push(...(await readFolder(id, [folder])));
    return pairFiles(files);
  },
});

/** "Gamla tentor för K-teknologer", linked from ktek.se. */
export const kSection = driveSource("k-section", { K: "1tsJjzEy86Hg-p2KY_1JtbTg7rvw-yc87" });

/** "The Jedi Archives", linked from kfkb.se/snkfkb, for chemical engineering and biotechnology. */
export const kfkbSection = driveSource("kfkb-section", { KfKb: "1Gkkqj6twZajSIn2Kbc1DF8_pXuw4wZNx" });

/** The folders linked from globalasystem.se/kurser, for global systems engineering and its master's in physics-based production. */
export const gsSection = driveSource("gs-section", {
  GS: "1DIeVYLAtmF524MlpbZRZceFtBxlcCKj6",
  MPTSE: "1rRrhgCYu9MkGjD6sIZnPkm0iJrbY1plL",
});

/** The folders of V-sektionen, for civil engineering. */
export const vSection = driveSource("v-section", {
  "V, year 1": "1Tlr5W6SXZjq1cc7zRo8gCPnGANpKwtrW",
  "V, year 2": "1YLvSFFV2dKTsHABZ4mJEW4tQp64rzX4h",
  "V, year 3": "1dLhhd3U7Y3tTjRYbZmehj6xbgDtxPrr8",
  "V, master's": "1K_nCn7385wJ9lkf6W9PhCwKiIH3w35vw",
  "V, before 2018": "1gdPh_4fK4LacI0YFx7p3Pa0JQkWC5Kqt",
});
