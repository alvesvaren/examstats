/** Writes page titles and Open Graph tags into `dist/index.html` and one `dist/course/<code>.html` per course at build time. */
import path from "node:path";
import type { Plugin } from "vite";
import { z } from "zod";
import { snapshotSchema } from "../src/domain/snapshot.ts";
import {
  COURSE_IMAGE_SIZE,
  courseDescription,
  courseHeading,
  HOME_DESCRIPTION,
  HOME_HEADING,
  pageTitle,
  SITE_NAME,
} from "../src/lib/page-meta.ts";
import { readJson } from "./io.ts";

const env = z
  .object({
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
    VERCEL_BRANCH_URL: z.string().optional(),
  })
  .parse(process.env);

const host = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_BRANCH_URL;
const ORIGIN = host ? `https://${host}` : "http://localhost:4173";
const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function pageMeta(): Plugin {
  let base = "/";
  let publicDir = "public";
  const url = (pagePath: string) => new URL(base + pagePath, ORIGIN).href;
  const headTags = (meta: {
    heading: string;
    description: string;
    path: string;
    image: { path: string; width: number; height: number; card: "summary" | "summary_large_image" };
  }) =>
    [
      `<title>${escapeHtml(pageTitle(meta.heading))}</title>`,
      `<meta name="description" content="${escapeHtml(meta.description)}" />`,
      ...Object.entries({
        "og:type": "website",
        "og:site_name": SITE_NAME,
        "og:title": meta.heading,
        "og:description": meta.description,
        "og:url": url(meta.path),
        "og:image": url(meta.image.path),
        "og:image:width": String(meta.image.width),
        "og:image:height": String(meta.image.height),
      }).map(([property, content]) => `<meta property="${property}" content="${escapeHtml(content)}" />`),
      `<meta name="twitter:card" content="${meta.image.card}" />`,
    ].join("\n    ");

  const homeTags = headTags({
    heading: HOME_HEADING,
    description: HOME_DESCRIPTION,
    path: "",
    image: { path: "icon-512.png", width: 512, height: 512, card: "summary" },
  });

  return {
    name: "page-meta",
    configResolved(config) {
      ({ base, publicDir } = config);
    },
    transformIndexHtml: (html) => html.replace("</head>", `  ${homeTags}\n  </head>`),
    generateBundle: {
      order: "post",
      async handler(_options, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset" || typeof index.source !== "string" || !index.source.includes(homeTags)) {
          throw new Error("page-meta: index.html is missing the home page tags");
        }
        const snapshotFile = path.join(publicDir, "data", "index.json");
        const snapshot = await readJson(snapshotFile, snapshotSchema).catch(() => {
          throw new Error(`page-meta: ${snapshotFile} is missing. Run pnpm snapshot before building.`);
        });
        const version = Date.parse(snapshot.generatedAt).toString(36);
        for (const course of snapshot.courses) {
          const tags = headTags({
            heading: courseHeading(course),
            description: courseDescription(course),
            path: `course/${encodeURIComponent(course.code)}`,
            image: {
              path: `api/og?${new URLSearchParams({ code: course.code, v: version }).toString()}`,
              ...COURSE_IMAGE_SIZE,
              card: "summary_large_image",
            },
          });
          this.emitFile({ type: "asset", fileName: `course/${course.code}.html`, source: index.source.replace(homeTags, () => tags) });
        }
      },
    },
  };
}
