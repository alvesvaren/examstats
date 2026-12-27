import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { catalogQuery } from "@/data/queries";
import { useLanguage } from "@/hooks/use-language";
import { useMessages } from "@/hooks/use-messages";

interface ExaminerNamesProps {
  names: readonly string[];
  /** Styles the names that are links. */
  linkClassName?: string;
}

/** Examiners as a list in words. Each who examines a course this year links to the list of their courses. */
export function ExaminerNames({ names, linkClassName }: ExaminerNamesProps) {
  const { listParts } = useMessages().format;
  const { data: snapshot } = useSuspenseQuery(catalogQuery(useLanguage()));
  const hasCourses = (name: string) => snapshot.examiners.some((examiner) => examiner.name === name);
  return listParts(names).map((part, i) =>
    part.type === "element" && hasCourses(part.value) ? (
      <Link key={i} to="/" search={{ examiner: part.value }} className={cn("underline-offset-4 hover:underline", linkClassName)}>
        {part.value}
      </Link>
    ) : (
      part.value
    ),
  );
}
