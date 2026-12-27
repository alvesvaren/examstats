import { CheckIcon, Share2Icon } from "lucide-react";
import { cn } from "cn";
import { GRADE_STYLE } from "@/components/grade-style";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { attemptsOf, GRADES } from "@/domain/grades";
import type { Wrapped } from "@/domain/wrapped";
import { bestResult, examGrade, pointsToNextGrade, totalOf, type ExamGrade, type ExamResult } from "@/domain/wrapped-exam";
import { useMessages } from "@/hooks/use-messages";
import { Cover } from "./cover";
import { Comment } from "./question-sheet";
import { useShare } from "./use-share";

/** Smaller parts of the year's bar have no room for their grade. */
const LABELLED_SHARE = 0.05;

interface ResultProps {
  wrapped: Wrapped;
  results: readonly [ExamResult, ...ExamResult[]];
  senderPoints: number | undefined;
  onRetake: () => void;
  /** Puts a new exam on the table, for the next visitor. */
  onRestart: () => void;
}

/** The cover after the exam, marked, with where the grade falls among the year's. */
export function Result({ wrapped, results, senderPoints, onRetake, onRestart }: ResultProps) {
  const t = useMessages();
  const { share, outcome } = useShare();
  const words = t.wrapped.result;
  const latest = results.at(-1)!;
  const points = totalOf(latest.points);
  const grade = examGrade(points);
  const best = totalOf(bestResult(results).points);
  const next = pointsToNextGrade(points);
  const [regular, reExam] = results.map((result) => totalOf(result.points));
  const { august } = wrapped.reExam;

  const link = `${location.origin}${location.pathname}?points=${best}`;
  const shareResult = () => share(words.shareText(examGrade(best), best, wrapped.year), link);

  return (
    <Cover paper={latest.paper} points={latest.points}>
      <div className="flex flex-col gap-2">
        <Comment>{words.sameGrade[grade](wrapped.grades[grade] / attemptsOf(wrapped.grades))}</Comment>
        {next?.points === 1 && <Comment>{words.nearMiss(next.grade)}</Comment>}
        <YearBar grades={wrapped.grades} mark={grade} />
        {reExam !== undefined && regular !== undefined && <Comment>{words.both(regular, reExam, examGrade(best))}</Comment>}
        {senderPoints !== undefined && <Comment>{words.sender(senderPoints, best)}</Comment>}
        <p className="text-sm text-muted-foreground">{words.time(latest.seconds)}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="h-11 text-base sm:flex-1" onClick={() => void shareResult()}>
          {outcome === "copied" ? <CheckIcon /> : <Share2Icon />}
          <span aria-live="polite">{outcome === "copied" ? words.copied : words.share}</span>
        </Button>
        {results.length === 1 && (
          <Button size="lg" variant="outline" className="h-11 text-base sm:flex-1" onClick={onRetake}>
            {words.retake[grade]}
          </Button>
        )}
      </div>
      {outcome === "refused" && (
        <label role="alert" className="flex flex-col gap-1.5 text-sm">
          {words.copyByHand}
          <Input readOnly value={link} onFocus={(event) => event.target.select()} />
        </label>
      )}
      {results.length === 1 && <p className="text-sm text-muted-foreground">{words.retakeHint[grade](august.passes / august.attempts)}</p>}
      <button
        type="button"
        onClick={onRestart}
        className="cursor-pointer self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        {words.restart}
      </button>
    </Cover>
  );
}

/** The year's grades as one bar, with the visitor's own pointed out. */
function YearBar({ grades, mark }: { grades: Wrapped["grades"]; mark: ExamGrade }) {
  const t = useMessages();
  return (
    <div aria-hidden className="flex gap-0.5 pb-5">
      {GRADES.filter((grade) => grades[grade] > 0).map((grade) => (
        <span key={grade} style={{ flexGrow: grades[grade] }} className="relative basis-0">
          <span
            className={cn(
              "grid h-7 place-items-center rounded-sm text-xs font-semibold",
              GRADE_STYLE[grade].bg,
              GRADE_STYLE[grade].text,
              grade !== mark && "opacity-40",
            )}
          >
            {grades[grade] / attemptsOf(grades) > LABELLED_SHARE && grade}
          </span>
          {grade === mark && (
            <span className="absolute inset-x-0 top-full pt-0.5 text-center text-xs font-medium text-(--ink)">{t.wrapped.result.you}</span>
          )}
        </span>
      ))}
    </div>
  );
}
