import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { eSection } from "./dropbox.ts";

const COURSE = "Elektromagentiska fält EEM015";
/** What the Dropbox API lists in each folder, one page at a time. */
const FOLDERS: Record<string, { tag: string; name: string }[][]> = {
  "": [[{ tag: "folder", name: COURSE }]],
  [`/${COURSE}`]: [
    [{ tag: "file", name: "eem015_tenta_20200819.pdf" }],
    [
      { tag: "file", name: "Formelsamling 2020.pdf" },
      { tag: "file", name: "Övningstenta 1.pdf" },
    ],
  ],
};

const questionSchema = z.object({ path: z.string().optional(), cursor: z.string().optional() });

function answer(url: string, body: string) {
  const { path, cursor } = questionSchema.parse(JSON.parse(body));
  if (url.endsWith("/get_shared_link_metadata")) return { url: `https://www.dropbox.com/file${encodeURI(path ?? "")}` };
  const pages = FOLDERS[path ?? cursor ?? ""] ?? [];
  const page = pages[cursor === undefined ? 0 : 1] ?? [];
  return {
    entries: page.map(({ tag, name }) => ({ ".tag": tag, name })),
    cursor: path ?? "",
    has_more: cursor === undefined && pages.length > 1,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("eSection", () => {
  it("reads every page of every folder, and asks for the address of the exams only", async () => {
    const fetched = vi.fn<(url: string, init: { body: string }) => Promise<Response>>((url, { body }) =>
      Promise.resolve(Response.json(answer(url, body))),
    );
    vi.stubGlobal("fetch", fetched);
    expect(await eSection.fetchPapers(() => {})).toEqual([
      {
        code: "EEM015",
        date: "2020-08-19",
        kind: "exam",
        paper: `https://www.dropbox.com/file${encodeURI(`/${COURSE}/eem015_tenta_20200819.pdf`)}`,
        solution: null,
      },
      {
        code: "EEM015",
        date: null,
        kind: "mock-exam",
        variant: "1",
        paper: `https://www.dropbox.com/file${encodeURI(`/${COURSE}/Övningstenta 1.pdf`)}`,
        solution: null,
      },
    ]);
    expect(fetched.mock.calls.filter(([url]) => url.endsWith("metadata"))).toHaveLength(2);
  });
});
