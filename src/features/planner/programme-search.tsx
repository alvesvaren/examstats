import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { SearchField } from "@/components/search-field";
import type { InLanguage } from "@/domain/names";
import { otherNameOf } from "@/domain/names";
import { searchProgrammes } from "@/domain/planner";
import { useIsPhone } from "@/hooks/use-media-query";
import { useMessages } from "@/hooks/use-messages";
import type { ProgrammePlan } from "@/domain/programme-plans";

interface ProgrammeSearchProps {
  programmes: readonly ProgrammePlan[];
  /** Programme names by code. Most students know their programme by its Swedish name. */
  names: Readonly<Record<string, InLanguage>>;
  /** Opens a programme's plan, and remembers it as the one last worked on. */
  onOpen: (code: string) => void;
  /** Remembers a programme as the one last worked on, for a link that opens it on its own. */
  onRemember: (code: string) => void;
}

/** The planner before a programme is picked: a search over every programme, by code or by name in either language. */
export function ProgrammeSearch({ programmes, names, onOpen, onRemember }: ProgrammeSearchProps) {
  const t = useMessages();
  const isPhone = useIsPhone();
  const [query, setQuery] = useState("");
  const matches = searchProgrammes(programmes, names, query);
  const [best] = matches;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t.layout.plannerHeading}</h1>
        <p className="text-muted-foreground">{t.planner.findProgramme}</p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!best) return;
          onOpen(best.code);
        }}
      >
        <SearchField
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={isPhone ? t.planner.shortSearchPlaceholder : t.planner.searchPlaceholder}
          aria-label={t.planner.searchProgrammes}
          enterKeyHint="go"
        />
      </form>
      {matches.length === 0 && <p className="py-6 text-center text-muted-foreground">{t.planner.noProgrammeMatches}</p>}
      <ul className="grid gap-1 sm:grid-cols-2">
        {matches.map((programme) => (
          <li key={programme.code}>
            <Link
              to="/planner"
              search={{ programme: programme.code }}
              onClick={() => onRemember(programme.code)}
              className="flex h-full flex-col rounded-md border px-3 py-2 hover:bg-muted/50"
            >
              <span className="font-medium">{programme.name}</span>
              <span className="text-sm text-muted-foreground">
                {[programme.code, otherNameOf(names, programme.code)].filter(Boolean).join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
