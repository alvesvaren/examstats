/**
 * Reads the exam archives that student divisions keep in public Google Drive folders, with a folder per course,
 * through the Drive API. The page of a folder lists only its first 50 files.
 */
import { z } from "zod";
import { fetchText } from "./fetch-text.ts";
import { examFilesIn, pairFiles, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const FOLDER = "application/vnd.google-apps.folder";
const DOCUMENTS = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.google-apps.document",
];

export interface DriveItem {
  id: string;
  name: string;
  type: string;
}

/** The exam files among `items` in the folder at `path`. */
export const examFilesOf = (items: readonly DriveItem[], path: readonly string[]): LinkedFile[] =>
  examFilesIn(
    items
      .filter(({ type }) => DOCUMENTS.includes(type))
      .map(({ id, name }) => ({ name, url: `https://drive.google.com/file/d/${id}/view` })),
    path,
  );

const pageSchema = z.object({
  nextPageToken: z.string().optional(),
  files: z.array(z.object({ id: z.string(), name: z.string(), mimeType: z.string() })),
});

/** Everything in the folder `id`. */
async function itemsOf(id: string): Promise<DriveItem[]> {
  const items: DriveItem[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `'${id}' in parents and trashed = false`,
      fields: "nextPageToken,files(id,name,mimeType)",
      pageSize: "1000",
      // KfKb-sektionen keeps its archive in a shared drive.
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      ...(pageToken && { pageToken }),
    });
    const text = await fetchText(`https://www.googleapis.com/drive/v3/files?${query.toString()}`, {
      headers: { "x-goog-api-key": process.env.GOOGLE_API_KEY ?? "" },
    });
    const page = pageSchema.parse(JSON.parse(text));
    items.push(...page.files.map(({ mimeType, ...file }) => ({ ...file, type: mimeType })));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return items;
}

async function readFolder(id: string, path: readonly string[]): Promise<LinkedFile[]> {
  const items = await itemsOf(id);
  const files = examFilesOf(items, path);
  for (const folder of items.filter((item) => item.type === FOLDER)) files.push(...(await readFolder(folder.id, [...path, folder.name])));
  return files;
}

const driveSource = (name: string, folders: Readonly<Record<string, string>>): ExamSource => ({
  name,
  needs: ["GOOGLE_API_KEY"],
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

/** The folders linked from globalasystem.se/kurser, for global systems engineering and the master's programme Industrial Ecology (MPTSE). */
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
