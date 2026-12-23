import { Link } from "@tanstack/react-router";
import { ExternalLinkIcon, LockIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { GradeBar } from "@/components/grade";
import { Button } from "@/components/ui/button";
import type { CatalogCourse } from "@/domain/catalog";
import type { Part } from "@/domain/course-stats";
import { gradesOfPaper, hostsOf, linkOf, type ExamPaper } from "@/domain/exam-papers";
import { passRateOf } from "@/domain/grades";
import { useMessages } from "@/hooks/use-messages";
import { SectionTitle } from "./course-sections";

const MAX_COLLAPSED = 8;

const PAPER_GRID =
  "grid grid-cols-[minmax(0,1fr)_3rem_4rem_5rem] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_3rem_4rem_4.5rem_5rem] sm:gap-x-4";

interface ExamPapersProps {
  /** Newest first. */
  papers: readonly ExamPaper[];
  parts: readonly Part[];
  /** The same course under other codes. A course that changed code has its older exams there. */
  otherInstances: readonly CatalogCourse[];
}

/** Old exams of the course, and links to the other codes of the course that have some. */
export function ExamPapers({ papers, parts, otherInstances }: ExamPapersProps) {
  const t = useMessages();
  const withPapers = otherInstances.filter((course) => course.paperCount > 0);
  if (!papers.length && !withPapers.length) return null;
  return (
    <section>
      <SectionTitle>{t.papers.title}</SectionTitle>
      {papers.length > 0 && <PaperList papers={papers} parts={parts} />}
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
              {t.papers.countOf(course.code, course.paperCount)}
            </Link>
          ))}
        </p>
      )}
    </section>
  );
}

/** Links to papers and their solutions on other sites, with how each exam went. */
function PaperList({ papers, parts }: Pick<ExamPapersProps, "papers" | "parts">) {
  const t = useMessages();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? papers : papers.slice(0, MAX_COLLAPSED);
  return (
    <div className="max-w-2xl">
      <div className={cn(PAPER_GRID, "border-b pb-2 text-xs text-muted-foreground")}>
        <span>{t.papers.date}</span>
        <span className="col-span-2">{t.course.passRate}</span>
      </div>
      <ul className="flex flex-col text-sm tabular-nums">
        {shown.map((paper) => (
          <PaperRow key={`${paper.date} ${paper.kind} ${paper.variant} ${linkOf(paper)}`} paper={paper} parts={parts} />
        ))}
      </ul>
      {papers.length > shown.length && (
        <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => setExpanded(true)}>
          {t.papers.showAll(papers.length)}
        </Button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{t.papers.source(hostsOf(papers))}</p>
      {papers.some((paper) => paper.needsLogin) && (
        <p className="mt-1 text-xs text-muted-foreground">
          <LockIcon className="mr-1 inline size-3 align-[-0.125em]" aria-hidden />
          {t.papers.loginNote}
        </p>
      )}
    </div>
  );
}

function PaperRow({ paper, parts }: { paper: ExamPaper; parts: readonly Part[] }) {
  const t = useMessages();
  const date = paper.date ? t.format.partialDate(paper.date) : t.papers.unknownDate;
  const day = paper.variant ? `${date}, ${paper.variant}` : date;
  const isQuiz = paper.kind === "quiz";
  const grades = gradesOfPaper(paper, parts);
  return (
    <li className={cn(PAPER_GRID, "border-b py-2")}>
      <span>{day}</span>
      <span>{grades && t.format.percent(passRateOf(grades))}</span>
      <span className="hidden sm:block">{grades && <GradeBar grades={grades} label={day} />}</span>
      {paper.paper && paper.paper === paper.solution ? (
        <PaperLink
          href={paper.paper}
          label={isQuiz ? t.papers.quizWithSolution : t.papers.examWithSolution}
          day={day}
          locked={paper.needsLogin?.includes("paper")}
          className="col-span-2"
        />
      ) : (
        <>
          <span>
            {paper.paper && (
              <PaperLink
                href={paper.paper}
                label={isQuiz ? t.papers.quiz : t.papers.exam}
                day={day}
                locked={paper.needsLogin?.includes("paper")}
              />
            )}
          </span>
          {paper.solution && (
            <PaperLink href={paper.solution} label={t.papers.solution} day={day} locked={paper.needsLogin?.includes("solution")} />
          )}
        </>
      )}
    </li>
  );
}

interface PaperLinkProps {
  href: string;
  label: string;
  day: string;
  /** Whether the file opens only for those who sign in. */
  locked?: boolean;
  className?: string;
}

function PaperLink({ href, label, day, locked = false, className }: PaperLinkProps) {
  const t = useMessages();
  const Icon = locked ? LockIcon : ExternalLinkIcon;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={[label, day, ...(locked ? [t.papers.needsLogin] : [])].join(", ")}
      title={locked ? t.papers.needsLogin : undefined}
      className={cn("inline-flex items-center gap-1 underline-offset-4 hover:underline", className)}
    >
      {label}
      <Icon className="size-3 text-muted-foreground" aria-hidden />
    </a>
  );
}
