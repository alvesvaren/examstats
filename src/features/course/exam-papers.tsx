import { Link } from "@tanstack/react-router";
import { ExternalLinkIcon, LockIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { GradeBar } from "@/components/grade";
import { Button } from "@/components/ui/primitives";
import { ToggleDetail, ToggleGroup, ToggleItem } from "@/components/ui/toggle";
import type { CatalogCourse } from "@/domain/catalog";
import type { Part } from "@/domain/course-stats";
import { gradesOfPaper, hostsOf, linkOf, PAPER_KINDS, type ExamPaper, type PaperKind } from "@/domain/exam-papers";
import { attemptsOf, passRateOf } from "@/domain/grades";
import { useMessages } from "@/hooks/use-preferences";
import { SectionTitle } from "./course-sections";

const MAX_COLLAPSED = 8;
const PAPER_GRID =
  "grid grid-cols-[minmax(0,1fr)_4rem_5rem] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_3rem_4rem_3.5rem_4.5rem_5rem] sm:gap-x-4";

export const PAPERS_ID = "papers";

/** Links to a paper and its solutions on another site, or one link when both are in the same file. */
export function PaperLinks({
  paper: { paper, solution, kind, needsLogin = [] },
  day,
  className,
}: {
  paper: ExamPaper;
  day: string;
  className?: string;
}) {
  const t = useMessages();
  const isQuiz = kind === "quiz";
  const items =
    paper && paper === solution
      ? [
          {
            href: paper,
            label: isQuiz ? t.papers.quizWithSolution : t.papers.examWithSolution,
            locked: needsLogin.includes("paper"),
            extra: "col-span-2",
          },
        ]
      : [
          ...(paper
            ? [{ href: paper, label: isQuiz ? t.papers.quiz : t.papers.exam, locked: needsLogin.includes("paper"), extra: "" }]
            : []),
          ...(solution ? [{ href: solution, label: t.papers.solution, locked: needsLogin.includes("solution"), extra: "-col-end-1" }] : []),
        ];
  return (
    <>
      {items.map(({ href, label, locked, extra }) => {
        const Icon = locked ? LockIcon : ExternalLinkIcon;
        return (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={[label, day, ...(locked ? [t.papers.needsLogin] : [])].join(", ")}
            title={locked ? t.papers.needsLogin : undefined}
            className={cn("inline-flex items-center gap-1 underline-offset-4 hover:underline", extra, className)}
          >
            {label}
            <Icon className="size-3 text-muted-foreground" aria-hidden />
          </a>
        );
      })}
    </>
  );
}

/** Old exams of the course, and links to the other codes of the course that have some. */
export function ExamPapers({
  papers,
  parts,
  otherInstances,
  selected,
}: {
  papers: readonly ExamPaper[];
  parts: readonly Part[];
  otherInstances: readonly CatalogCourse[];
  selected: string | undefined;
}) {
  const t = useMessages();
  const withPapers = otherInstances.filter((course) => course.paperCount > 0);
  if (!papers.length && !withPapers.length) return null;
  return (
    <section id={PAPERS_ID} className="scroll-mt-6">
      <SectionTitle>{t.papers.title}</SectionTitle>
      {papers.length > 0 && <PaperList papers={papers} parts={parts} selected={selected} />}
      {withPapers.length > 0 && (
        <p className={cn("flex flex-wrap gap-x-3 gap-y-1 text-sm", papers.length > 0 && "mt-3")}>
          <span className="text-muted-foreground">{t.papers.otherCodes}</span>
          {withPapers.map((course) => (
            <Link
              key={course.code}
              to="/course/$code"
              params={{ code: course.code }}
              className="tabular-nums underline underline-offset-4 hover:text-muted-foreground"
            >
              {course.code} ({t.format.count(course.paperCount)})
            </Link>
          ))}
        </p>
      )}
    </section>
  );
}

function PaperList({ papers, parts, selected }: { papers: readonly ExamPaper[]; parts: readonly Part[]; selected: string | undefined }) {
  const t = useMessages();
  const [pickedKind, setPickedKind] = useState<PaperKind>("exam");
  const byKind = Map.groupBy(papers, (paper) => paper.kind);
  const kinds = PAPER_KINDS.filter((kind) => byKind.has(kind));
  const kind = kinds.includes(pickedKind) ? pickedKind : kinds[0]!;
  return (
    <>
      {kinds.length > 1 && (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={kind}
          onValueChange={(value) => setPickedKind(kinds.find((k) => k === value) ?? kind)}
          className="mb-3"
        >
          {kinds.map((k) => (
            <ToggleItem key={k} value={k}>
              {t.papers.kinds[k]}
              <ToggleDetail>{t.format.count(byKind.get(k)?.length ?? 0)}</ToggleDetail>
            </ToggleItem>
          ))}
        </ToggleGroup>
      )}
      <PaperTable key={kind} papers={byKind.get(kind) ?? []} parts={parts} selected={selected} />
      <p className="mt-3 text-xs text-muted-foreground">{t.papers.source(hostsOf(papers))}</p>
      {papers.some((paper) => paper.needsLogin) && (
        <p className="mt-1 text-xs text-muted-foreground">
          <LockIcon className="mr-1 inline size-3 align-[-0.125em]" aria-hidden />
          {t.papers.loginNote}
        </p>
      )}
    </>
  );
}

function PaperTable({ papers, parts, selected }: { papers: readonly ExamPaper[]; parts: readonly Part[]; selected: string | undefined }) {
  const t = useMessages();
  const [expanded, setExpanded] = useState(false);
  const isSelected = (paper: ExamPaper) => paper.kind === "exam" && paper.date !== null && paper.date === selected;
  // An older exam picked in the timeline shows too, after the newest ones.
  const shown = papers.filter((paper, index) => expanded || index < MAX_COLLAPSED || isSelected(paper));
  return (
    <>
      <div className={cn(PAPER_GRID, "border-b pb-2 text-xs text-muted-foreground")}>
        <span>{t.papers.date}</span>
        <span className="col-span-2 hidden sm:block">{t.course.passRate}</span>
        <span className="hidden text-right sm:block">{t.papers.attempts}</span>
      </div>
      <ul className="flex flex-col text-sm tabular-nums">
        {shown.map((paper) => {
          const grades = gradesOfPaper(paper, parts);
          const date = paper.date ? t.format.partialDate(paper.date) : t.papers.unknownDate;
          const day = paper.variant ? `${date}, ${paper.variant}` : date;
          return (
            <li
              key={`${paper.date} ${paper.variant} ${linkOf(paper)}`}
              className={cn(PAPER_GRID, "border-b py-2", isSelected(paper) && "-mx-2 bg-muted px-2")}
            >
              <span>
                {day}
                {/* A phone has no room for the columns. */}
                {grades && (
                  <span className="block text-xs text-muted-foreground sm:hidden">
                    {t.course.passed(passRateOf(grades))} · {t.attempts(attemptsOf(grades))}
                  </span>
                )}
              </span>
              <span className="hidden sm:block">{grades && t.format.percent(passRateOf(grades))}</span>
              <span className="hidden sm:block">{grades && <GradeBar grades={grades} label={day} />}</span>
              <span className="hidden text-right text-muted-foreground sm:block">{grades && t.format.count(attemptsOf(grades))}</span>
              <PaperLinks paper={paper} day={day} className="py-1 sm:py-0" />
            </li>
          );
        })}
      </ul>
      {papers.length > shown.length && (
        <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => setExpanded(true)}>
          {t.papers.showAll(papers.length)}
        </Button>
      )}
    </>
  );
}
