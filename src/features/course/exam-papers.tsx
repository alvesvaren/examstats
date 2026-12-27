import { LockIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { GradeBar } from "@/components/grade";
import { ToggleDetail, ToggleItem } from "@/components/toggle-item";
import { Button } from "@/components/ui/button";
import { ToggleGroup } from "@/components/ui/toggle-group";
import type { Part } from "@/domain/course-stats";
import type { ExaminersByDay } from "@/domain/examiners";
import { gradesOfPaper, isMock, linkOf, listOf, PAPER_LISTS, type ExamPaper, type MockKind, type PaperList } from "@/domain/exam-papers";
import { attemptsOf, passRateOf, type GradeCounts } from "@/domain/grades";
import { useMessages } from "@/hooks/use-messages";
import type { Messages } from "@/lib/i18n/en";
import { SectionTitle } from "./course-sections";
import { ExaminerNames } from "./examiner-names";
import { PaperLinks } from "./paper-links";

const MAX_COLLAPSED = 8;

/** Mocks have no results, so their links stand where those of the exams do, without the columns between. */
const MOCK_GRID = "grid grid-cols-[minmax(0,1fr)_4rem_5rem] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_5rem] sm:gap-x-4";
const PAPER_GRID =
  "grid grid-cols-[minmax(0,1fr)_4rem_5rem] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_3rem_4rem_3.5rem_4.5rem_5rem] sm:gap-x-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_3rem_4rem_3.5rem_4.5rem_5rem]";

interface PaperTableProps {
  /** Newest first. */
  papers: readonly ExamPaper[];
  parts: readonly Part[];
  examiners: ExaminersByDay;
  /** The day of the exam picked in the timeline. */
  selected: string | undefined;
}

interface ExamPapersProps extends PaperTableProps {
  /** The list picked in the URL. A course without it shows its first one. */
  list: PaperList | undefined;
  onList: (list: PaperList) => void;
}

/**
 * Links to the course's papers and their solutions on other sites, one list at a time: its exams with how each went, its
 * quizzes, or the mocks that teachers wrote for practice.
 */
export function ExamPapers({ papers, parts, examiners, selected, list: picked, onList }: ExamPapersProps) {
  const t = useMessages();
  const byList = Map.groupBy(papers, listOf);
  const lists = PAPER_LISTS.filter((list) => byList.has(list));
  const [first] = lists;
  if (!first) return null;
  const list = lists.find((one) => one === picked) ?? first;
  const hasMocks = byList.has("mock");
  const title = first === "mock" ? t.papers.mockTitle : hasMocks ? t.papers.titleWithMocks : t.papers.title;
  return (
    <section>
      <SectionTitle>
        {title}
        {/* Mocks are no old exams, so with both only the switch counts them. */}
        {(!hasMocks || lists.length === 1) && (
          <span className="font-normal text-muted-foreground tabular-nums"> ({t.papers.countShort(papers.length)})</span>
        )}
      </SectionTitle>
      {lists.length > 1 && (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={list}
          onValueChange={(value) => onList(lists.find((one) => one === value) ?? list)}
          className="mb-3 flex-wrap"
        >
          {lists.map((one) => (
            <ToggleItem key={one} value={one}>
              {t.papers.kinds[one]}
              <ToggleDetail>{t.format.count(byList.get(one)?.length ?? 0)}</ToggleDetail>
            </ToggleItem>
          ))}
        </ToggleGroup>
      )}
      <PaperTable key={list} papers={byList.get(list) ?? []} parts={parts} examiners={examiners} selected={selected} />
      {papers.some((paper) => paper.needsLogin) && (
        <p className="mt-2 text-xs text-muted-foreground">
          <LockIcon className="mr-1 inline size-3 align-[-0.125em]" aria-hidden />
          {t.papers.loginNote}
        </p>
      )}
    </section>
  );
}

function PaperTable({ papers, parts, examiners, selected }: PaperTableProps) {
  const t = useMessages();
  const [expanded, setExpanded] = useState(false);
  const isSelected = (paper: ExamPaper) => paper.kind === "exam" && paper.date !== null && paper.date === selected;
  const examinersOf = ({ kind, date }: ExamPaper) => (kind === "exam" && date && examiners[date]) || [];
  // An older exam picked in the timeline shows too, after the newest ones.
  const shown = papers.filter((paper, index) => expanded || index < MAX_COLLAPSED || isSelected(paper));
  const mockNames = mockNamesOf(papers.filter(isMock), t);
  const examinerTitle = shown.some((paper) => examinersOf(paper).length > 0) && t.course.examiner(1);
  return (
    <>
      {papers.some(isMock) ? (
        <p className="border-b pb-2 text-xs text-muted-foreground">{t.papers.mockNote}</p>
      ) : (
        <div className={cn(PAPER_GRID, "border-b pb-2 text-xs text-muted-foreground")}>
          <span>
            {t.papers.date}
            {examinerTitle && <span className="md:hidden"> · {examinerTitle}</span>}
          </span>
          <span className="hidden md:block">{examinerTitle}</span>
          <span className="col-span-2 hidden sm:block">{t.course.passRate}</span>
          <span className="hidden text-right sm:block">{t.papers.attempts}</span>
        </div>
      )}
      <ul className="flex flex-col text-sm tabular-nums">
        {shown.map((paper) => {
          const key = `${paper.date} ${paper.variant} ${linkOf(paper)}`;
          if (isMock(paper)) return <MockRow key={key} mock={paper} name={mockNames.get(paper) ?? ""} />;
          return (
            <PaperRow
              key={key}
              paper={paper}
              grades={gradesOfPaper(paper, parts)}
              examiners={examinersOf(paper)}
              selected={isSelected(paper)}
            />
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

type Mock = ExamPaper & { kind: MockKind };

/** "Mock exam 1, 2024", but "Mock exam 2024" without a number. */
function mockNameOf({ kind, variant, date }: Mock, t: Messages): string {
  const numbered = [t.papers.mocks[kind], variant].filter(Boolean).join(" ");
  return [numbered, date && t.format.partialDate(date)].filter(Boolean).join(variant ? ", " : " ");
}

/** The name of each mock. When a site says nothing that tells some apart, they count up, as in "Mock exam 1 (2)". */
function mockNamesOf(mocks: readonly Mock[], t: Messages): ReadonlyMap<ExamPaper, string> {
  const byName = Map.groupBy(mocks, (mock) => mockNameOf(mock, t));
  return new Map(
    [...byName].flatMap(([name, same]) => same.map((mock, i): [Mock, string] => [mock, same.length > 1 ? `${name} (${i + 1})` : name])),
  );
}

function MockRow({ mock, name }: { mock: Mock; name: string }) {
  return (
    <li className={cn(MOCK_GRID, "border-b py-2")}>
      <span>{name}</span>
      <PaperLinks paper={mock} day={name} className="py-1 sm:py-0" />
    </li>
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
