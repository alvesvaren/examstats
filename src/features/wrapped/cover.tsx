import { cn } from "cn";
import type { ReactNode } from "react";
import { examGrade, QUESTION_COUNT, totalOf, type PaperKind } from "@/domain/wrapped-exam";
import { WRAPPED_YEAR } from "@/domain/wrapped";
import { useMessages } from "@/hooks/use-messages";
import { focusHeading } from "./focus-heading";
import { PenLoop, PenText } from "./pen";
import { Sheet } from "./question-sheet";

/** The exam is this site's own, so it goes by the site's name, which looks like a course code. */
const EXAM_CODE = "U345";
const SECONDS_PER_CELL = 0.25;

interface CoverProps {
  paper: PaperKind;
  /** Points on each question, or null before the exam. */
  points: readonly number[] | null;
  children: ReactNode;
}

/** The cover sheet of a Chalmers exam, whose table of points is empty before the exam and filled in by red pen after it. */
export function Cover({ paper, points, children }: CoverProps) {
  const t = useMessages();
  const cells = Array.from({ length: QUESTION_COUNT }, (_, i) => ({ label: String(i + 1), value: points?.[i] }));
  const total = points && totalOf(points);
  const grade = total === null ? undefined : examGrade(total);
  return (
    <Sheet below={points ? 0 : QUESTION_COUNT}>
      <p className="text-sm text-muted-foreground">{t.wrapped.tagline}</p>
      <div className="wrapped-print flex items-center justify-between gap-2">
        <div>
          <p className="text-lg">{EXAM_CODE}</p>
          {/* Narrow phones get a smaller title, so the longest one, "Omtentamen", has room beside the grade. */}
          <h1
            ref={points && focusHeading}
            tabIndex={-1}
            className="text-[clamp(1.5rem,15vw-1.5rem,2.25rem)] leading-tight font-bold outline-none sm:text-5xl"
          >
            {t.wrapped.papers[paper]}
          </h1>
          <p className="text-xl min-[360px]:text-2xl sm:text-3xl">{t.wrapped.subject(WRAPPED_YEAR)}</p>
        </div>
        {grade && (
          <span className="relative grid size-20 shrink-0 place-items-center sm:mr-2 sm:size-24">
            <PenText text={grade} after={2.2} className="h-12 sm:h-14" />
            <PenLoop after={2.6} />
          </span>
        )}
      </div>
      <table className="w-full border-collapse text-center text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="border px-1 py-1 font-normal sm:px-1.5">
              {t.wrapped.questionLabel}
            </th>
            {cells.map(({ label }) => (
              <th key={label} scope="col" className="w-[10%] border py-1 font-normal">
                {label}
              </th>
            ))}
            <th scope="col" className="border px-1 py-1 font-normal sm:px-1.5">
              {t.wrapped.total}
            </th>
            <th scope="col" className="border px-1 py-1 font-normal sm:px-1.5">
              {t.wrapped.grade}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="h-11">
            <th scope="row" className="border text-xs font-normal text-muted-foreground">
              {t.wrapped.pointsLabel}
            </th>
            {cells.map(({ label, value }, i) => (
              <td key={label} className="border">
                {value !== undefined && <Written value={String(value)} position={i} />}
              </td>
            ))}
            <td className="border">{total !== null && <Written value={String(total)} position={QUESTION_COUNT} />}</td>
            <td className="border">{grade && <Written value={grade} position={QUESTION_COUNT + 1} />}</td>
          </tr>
        </tbody>
      </table>
      {children}
    </Sheet>
  );
}

/** A cell the marker fills in, after the `position` cells before it. */
function Written({ value, position }: { value: string; position: number }) {
  return (
    <>
      <PenText text={value} after={position * SECONDS_PER_CELL} className="mx-auto h-7" />
      <span className="sr-only">{value}</span>
    </>
  );
}

/** One line of the cover's details. */
export function CoverRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-[6.5rem_1fr] gap-2 sm:grid-cols-[7.5rem_1fr]", className)}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
