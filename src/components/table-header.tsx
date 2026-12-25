import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import type { SortDir } from "@/domain/catalog";
import { isQuestion, QUESTIONS, type Question } from "@/domain/evaluation";
import { useMessages } from "@/hooks/use-preferences";

interface SortHeaderProps<K extends string> {
  sortKey: K;
  label: string;
  sort: K;
  dir: SortDir;
  onSort: (key: K) => void;
  className?: string;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

/** A column header that sorts by its column, and shows the order when the list is sorted by it. */
export function SortHeader<K extends string>({ sortKey, label, sort, dir, onSort, className, children, ref }: SortHeaderProps<K>) {
  const t = useMessages();
  const active = sortKey === sort;
  const Arrow = dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <div ref={ref} className={cn("flex items-center gap-1", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        // The padding makes the header easier to tap without making it taller.
        className={cn(
          "-my-2 inline-flex items-center gap-0.5 py-2 font-medium whitespace-nowrap hover:text-foreground",
          active && "text-foreground",
        )}
      >
        {label}
        {active && (
          <>
            <Arrow className="size-3" aria-hidden />
            <span className="sr-only">, {t.sorted[dir]}</span>
          </>
        )}
      </button>
      {children}
    </div>
  );
}

/** Picks the course survey question that the survey column shows and sorts by. Sits beside the column's header. */
export function SurveyColumnPicker({ question, onPick }: { question: Question; onPick: (question: Question) => void }) {
  const t = useMessages();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t.survey.choose}
        className="relative -mx-0.5 grid size-5 place-items-center rounded-md after:absolute after:-inset-y-2 after:-right-2 after:left-0 hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground"
      >
        <ChevronDownIcon className="size-3.5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="flex flex-col gap-1">
          {t.survey.title}
          <span className="text-xs font-normal text-muted-foreground">{t.survey.meanAnswer}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={question} onValueChange={(next) => isQuestion(next) && onPick(next)}>
          {QUESTIONS.map((q) => (
            <DropdownMenuRadioItem key={q} value={q} className="justify-between gap-3">
              {t.survey.questions[q].label}
              {t.survey.hints[q] && <span className="text-xs text-muted-foreground">{t.survey.hints[q]}</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
