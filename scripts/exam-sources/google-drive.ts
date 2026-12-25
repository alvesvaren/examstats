/** Reads student-division exam archives in public Google Drive folders via the Drive API. */
import { z } from "zod";
import { fetchJson } from "../http.ts";
import { examFilesIn, pairFiles, type LinkedFile } from "./file-name.ts";
import type { ExamSource } from "./source.ts";

const FOLDER = "application/vnd.google-apps.folder";
const DOCUMENTS = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.google-apps.document",
];
const pageSchema = z.object({
  nextPageToken: z.string().optional(),
  files: z.array(z.object({ id: z.string(), name: z.string(), mimeType: z.string() })),
});

interface DriveItem {
  id: string;
  name: string;
  type: string;
}

export const examFilesOf = (items: readonly DriveItem[], path: readonly string[]): LinkedFile[] =>
  examFilesIn(
    items
      .filter(({ type }) => DOCUMENTS.includes(type))
      .map(({ id, name }) => ({ name, url: `https://drive.google.com/file/d/${id}/view` })),
    path,
  );

async function readFolder(id: string, path: readonly string[]): Promise<LinkedFile[]> {
  const items: DriveItem[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `'${id}' in parents and trashed = false`,
      fields: "nextPageToken,files(id,name,mimeType)",
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      ...(pageToken && { pageToken }),
    });
    const page = await fetchJson(`https://www.googleapis.com/drive/v3/files?${query.toString()}`, pageSchema, {
      headers: { "x-goog-api-key": process.env.GOOGLE_API_KEY ?? "" },
    });
    items.push(...page.files.map(({ mimeType, ...file }) => ({ ...file, type: mimeType })));
    pageToken = page.nextPageToken;
  } while (pageToken);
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

export const kSection = driveSource("k-section", { K: "1tsJjzEy86Hg-p2KY_1JtbTg7rvw-yc87" });
export const kfkbSection = driveSource("kfkb-section", { KfKb: "1Gkkqj6twZajSIn2Kbc1DF8_pXuw4wZNx" });
export const gsSection = driveSource("gs-section", { GS: "1DIeVYLAtmF524MlpbZRZceFtBxlcCKj6", MPTSE: "1rRrhgCYu9MkGjD6sIZnPkm0iJrbY1plL" });
export const vSection = driveSource("v-section", {
  "V, year 1": "1Tlr5W6SXZjq1cc7zRo8gCPnGANpKwtrW",
  "V, year 2": "1YLvSFFV2dKTsHABZ4mJEW4tQp64rzX4h",
  "V, year 3": "1dLhhd3U7Y3tTjRYbZmehj6xbgDtxPrr8",
  "V, master's": "1K_nCn7385wJ9lkf6W9PhCwKiIH3w35vw",
  "V, before 2018": "1gdPh_4fK4LacI0YFx7p3Pa0JQkWC5Kqt",
});
