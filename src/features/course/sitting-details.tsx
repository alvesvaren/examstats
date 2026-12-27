import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import type { Ref } from "react";
import { GradeTally } from "@/components/grade";
import { Button } from "@/components/ui/button";
import type { Sitting } from "@/domain/course-stats";
import type { ExamPaper } from "@/domain/exam-papers";
import { attemptsOf, passRateOf } from "@/domain/grades";
import { useMessages } from "@/hooks/use-messages";
import { ExaminerNames } from "./examiner-names";
import { PaperLinks } from "./paper-links";

interface SittingDetailsProps {
  ref?: Ref<HTMLDivElement>;
  sitting: Sitting;
  /** The papers of this sitting. An exam with a morning and an afternoon has one for each. */
  papers: readonly ExamPaper[];
  examiners: readonly string[];
  /** Whether to say so when the sitting has no paper. Labs never have one, and neither does a course without old exams. */
  expectsPaper: boolean;
  /** Go to the sitting before or after. Missing at the first and the last one. */
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
}

/** How the sitting picked in the timeline went, with links to its paper. */
export function SittingDetails({
  ref,
  sitting: { date, grades },
  papers,
  examiners,
  expectsPaper,
  onPrevious,
  onNext,
  onClose,
}: SittingDetailsProps) {
  const t = useMessages();
  const day = t.format.day(date);
  return (
    // The margin keeps it clear of the button back to the top when it scrolls into view.
    <div ref={ref} className="flex scroll-mb-16 flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border p-2 text-sm tabular-nums">
      {/* The basis lets long names wrap before they push the close button to a line of its own. */}
      <div className="flex grow basis-48 items-center gap-2">
        <div className="flex">
          <Button variant="ghost" size="icon-lg" aria-label={t.course.previousSitting} disabled={!onPrevious} onClick={onPrevious}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="ghost" size="icon-lg" aria-label={t.course.nextSitting} disabled={!onNext} onClick={onNext}>
            <ChevronRightIcon />
          </Button>
        </div>
        <div className="whitespace-nowrap">
          <div className="font-medium">{day}</div>
          <div className="text-muted-foreground">
            {t.course.passed(passRateOf(grades))} · {t.attempts(attemptsOf(grades))}
          </div>
          {examiners.length > 0 && (
            <div className="whitespace-normal text-muted-foreground">
              {t.course.examiner(examiners.length)}: <ExaminerNames names={examiners} linkClassName="hover:text-foreground" />
            </div>
          )}
        </div>
      </div>
      {/* On a phone this is a second line, below the close button. */}
      <div className="order-1 flex w-full flex-wrap items-center gap-x-5 gap-y-1 px-2 sm:order-none sm:w-auto sm:px-0">
        <GradeTally grades={grades} className="w-full sm:w-auto" />
        {papers.map((paper) => (
          <span key={paper.variant ?? ""} className="flex items-center gap-3">
            {paper.variant && <span className="text-muted-foreground">{paper.variant}</span>}
            <PaperLinks paper={paper} day={[day, paper.variant].filter(Boolean).join(", ")} className="py-1.5 font-medium" />
          </span>
        ))}
        {expectsPaper && !papers.length && <span className="py-1.5 text-muted-foreground">{t.papers.none}</span>}
      </div>
      <Button variant="ghost" size="icon-lg" aria-label={t.course.closeSitting} onClick={onClose}>
        <XIcon />
      </Button>
    </div>
  );
}
