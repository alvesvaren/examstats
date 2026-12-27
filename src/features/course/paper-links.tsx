import { ExternalLinkIcon, LockIcon } from "lucide-react";
import { cn } from "cn";
import type { ExamPaper } from "@/domain/exam-papers";
import { useMessages } from "@/hooks/use-messages";

interface PaperLinksProps {
  paper: ExamPaper;
  /** Names the exam to screen readers, which can read a link without the text around it. */
  day: string;
  className?: string;
}

/** Links to a paper and its solutions on another site, or one link when both are in the same file. */
export function PaperLinks({ paper: { paper, solution, kind, needsLogin = [] }, day, className }: PaperLinksProps) {
  const t = useMessages();
  const isQuiz = kind === "quiz" || kind === "mock-quiz";
  if (paper && paper === solution) {
    const label = isQuiz ? t.papers.quizWithSolution : t.papers.examWithSolution;
    return <PaperLink href={paper} label={label} day={day} locked={needsLogin.includes("paper")} className={cn("col-span-2", className)} />;
  }
  return (
    <>
      {paper && (
        <PaperLink
          href={paper}
          label={isQuiz ? t.papers.quiz : t.papers.exam}
          day={day}
          locked={needsLogin.includes("paper")}
          className={className}
        />
      )}
      {solution && (
        <PaperLink
          href={solution}
          label={t.papers.solution}
          day={day}
          locked={needsLogin.includes("solution")}
          className={cn("-col-end-1", className)}
        />
      )}
    </>
  );
}

interface PaperLinkProps {
  href: string;
  label: string;
  day: string;
  /** Whether the file opens only for those who sign in. */
  locked: boolean;
  className?: string;
}

function PaperLink({ href, label, day, locked, className }: PaperLinkProps) {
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
