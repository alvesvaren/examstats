import { LockIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { GradeBar } from "@/components/grade";
import { ToggleDetail, ToggleItem } from "@/components/toggle-item";
import { Button } from "@/components/ui/button";
import { ToggleGroup } from "@/components/ui/toggle-group";
import type { Part } from "@/domain/course-stats";
import type { ExaminersByDay } from "@/domain/examiners";
import { gradesOfPaper, linkOf, PAPER_KINDS, type ExamPaper, type PaperKind } from "@/domain/exam-papers";
import { attemptsOf, passRateOf, type GradeCounts } from "@/domain/grades";
import { useMessages } from "@/hooks/use-messages";
import { SectionTitle } from "./course-sections";
import { ExaminerNames } from "./examiner-names";
import { PaperLinks } from "./paper-links";

const MAX_COLLAPSED = 8;

const PAPER_GRID =
  "grid grid-cols-[minmax(0,1fr)_4rem_5rem] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_3rem_4rem_3.5rem_4.5rem_5rem] sm:gap-x-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_3rem_4rem_3.5rem_4.5rem_5rem]";

interface ExamPapersProps {
  /** Newest first. */
  papers: readonly ExamPaper[];
  parts: readonly Part[];
  examiners: ExaminersByDay;
  /** The day of the exam picked in the timeline. */
  selected: string | undefined;
}

/** Old exams of the course, newest first, with how each exam went. */
export function ExamPapers({ papers, parts, examiners, selected }: ExamPapersProps) {
  const t = useMessages();
  if (!papers.length) return null;
  return (
    <section>
      <SectionTitle>
        {t.papers.title} <span className="font-normal text-muted-foreground tabular-nums">({t.papers.countShort(papers.length)})</span>
      </SectionTitle>
      <PaperList papers={papers} parts={parts} examiners={examiners} selected={selected} />
    </section>
  );
}

type PaperListProps = ExamPapersProps;

/** Links to papers and their solutions on other sites, with how each exam went. Quizzes have a list of their own. */
function PaperList({ papers, parts, examiners, selected }: PaperListProps) {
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
      <PaperTable key={kind} papers={byKind.get(kind) ?? []} parts={parts} examiners={examiners} selected={selected} />
      {papers.some((paper) => paper.needsLogin) && (
        <p className="mt-2 text-xs text-muted-foreground">
          <LockIcon className="mr-1 inline size-3 align-[-0.125em]" aria-hidden />
          {t.papers.loginNote}
        </p>
      )}
    </>
  );
}

function PaperTable({ papers, parts, examiners, selected }: PaperListProps) {
  const t = useMessages();
  const [expanded, setExpanded] = useState(false);
  const isSelected = (paper: ExamPaper) => paper.kind === "exam" && paper.date !== null && paper.date === selected;
  const examinersOf = ({ kind, date }: ExamPaper) => (kind === "exam" && date && examiners[date]) || [];
  // An older exam picked in the timeline shows too, after the newest ones.
  const shown = papers.filter((paper, index) => expanded || index < MAX_COLLAPSED || isSelected(paper));
  const examinerTitle = shown.some((paper) => examinersOf(paper).length > 0) && t.course.examiner(1);
  return (
    <>
      <div className={cn(PAPER_GRID, "border-b pb-2 text-xs text-muted-foreground")}>
        <span>
          {t.papers.date}
          {examinerTitle && <span className="md:hidden"> · {examinerTitle}</span>}
        </span>
        <span className="hidden md:block">{examinerTitle}</span>
        <span className="col-span-2 hidden sm:block">{t.course.passRate}</span>
        <span className="hidden text-right sm:block">{t.papers.attempts}</span>
      </div>
      <ul className="flex flex-col text-sm tabular-nums">
        {shown.map((paper) => (
          <PaperRow
            key={`${paper.date} ${paper.variant} ${linkOf(paper)}`}
            paper={paper}
            grades={gradesOfPaper(paper, parts)}
            examiners={examinersOf(paper)}
            selected={isSelected(paper)}
          />
        ))}
      </ul>
      {papers.length > shown.length && (
        <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => setExpanded(true)}>
          {t.papers.showAll(papers.length)}
        </Button>
      )}
    </>
  );
}

interface PaperRowProps {
  paper: ExamPaper;
  /** Null when the results do not have the exam. */
  grades: GradeCounts | null;
  /** Empty when chalmers.se does not list the exam. */
  examiners: readonly string[];
  /** Whether the timeline has this exam picked. */
  selected: boolean;
}

function PaperRow({ paper, grades, examiners, selected }: PaperRowProps) {
  const t = useMessages();
  const date = paper.date ? t.format.partialDate(paper.date) : t.papers.unknownDate;
  // Its own column on a wide screen, and a line under the date on a narrower one.
  const names = <ExaminerNames names={examiners} linkClassName="hover:text-foreground" />;
  const day = paper.variant ? `${date}, ${paper.variant}` : date;
  return (
    <li className={cn(PAPER_GRID, "border-b py-2", selected && "-mx-2 bg-muted px-2")}>
      <span>
        {day}
        {/* A phone has no room for the columns. */}
        {grades && (
          <span className="block text-xs text-muted-foreground sm:hidden">
            {t.course.passed(passRateOf(grades))} · {t.attempts(attemptsOf(grades))}
          </span>
        )}
        {examiners.length > 0 && <span className="block text-xs text-muted-foreground md:hidden">{names}</span>}
      </span>
      <span className="hidden text-muted-foreground md:block">{names}</span>
      <span className="hidden sm:block">{grades && t.format.percent(passRateOf(grades))}</span>
      <span className="hidden sm:block">{grades && <GradeBar grades={grades} label={day} />}</span>
      <span className="hidden text-right text-muted-foreground sm:block">{grades && t.format.count(attemptsOf(grades))}</span>
      <PaperLinks paper={paper} day={day} className="py-1 sm:py-0" />
    </li>
  );
}
