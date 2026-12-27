import { FieldSelect } from "@/components/field-select";
import { Button } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { attemptsOf } from "@/domain/grades";
import { byName, inLanguage } from "@/domain/names";
import type { Wrapped } from "@/domain/wrapped";
import { useLanguage } from "@/hooks/use-language";
import { useMessages } from "@/hooks/use-messages";
import { Cover, CoverRow } from "./cover";

interface StartProps {
  wrapped: Wrapped;
  programme: string | undefined;
  onProgrammeChange: (code: string | undefined) => void;
  /** Points of whoever shared the link, when it says. */
  senderPoints: number | undefined;
  onStart: () => void;
}

/** The cover before the exam, with its conditions and the visitor's programme. */
export function Start({ wrapped, programme, onProgrammeChange, senderPoints, onStart }: StartProps) {
  const t = useMessages();
  const language = useLanguage();
  const programmes = wrapped.programmes.map((p) => inLanguage(p, language)).toSorted(byName);
  return (
    <Cover paper="regular" points={null}>
      <dl className="flex flex-col gap-1.5 text-sm">
        <CoverRow label={t.wrapped.time}>{t.wrapped.minutes}</CoverRow>
        <CoverRow label={t.wrapped.aids}>{t.wrapped.gutFeeling}</CoverRow>
        <CoverRow label={t.wrapped.limits}>{t.wrapped.limitsValue}</CoverRow>
        <CoverRow label={t.wrapped.basis}>{t.wrapped.basisValue(attemptsOf(wrapped.grades), wrapped.through)}</CoverRow>
        <CoverRow label={t.wrapped.programme} className="items-center">
          <FieldSelect
            aria-label={t.wrapped.programme}
            aria-describedby="programme-hint"
            value={programme ?? ""}
            onChange={(event) => onProgrammeChange(event.target.value || undefined)}
            className="w-full"
          >
            <NativeSelectOption value="">{t.wrapped.allOfChalmers}</NativeSelectOption>
            {programmes.map(({ code, name }) => (
              <NativeSelectOption key={code} value={code}>
                {name} ({code})
              </NativeSelectOption>
            ))}
          </FieldSelect>
          <p id="programme-hint" className="mt-1 text-xs text-muted-foreground">
            {t.wrapped.programmeHint}
          </p>
        </CoverRow>
      </dl>
      {senderPoints !== undefined && <p className="text-sm font-medium">{t.wrapped.senderGot(senderPoints)}</p>}
      <Button size="lg" className="h-11 text-base" onClick={onStart}>
        {t.wrapped.start}
      </Button>
      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        <p>
          {t.wrapped.rules}{" "}
          <a href={t.wrapped.rulesUrl} className="underline underline-offset-4 hover:text-foreground">
            {t.wrapped.rulesLink}
          </a>
          .
        </p>
        <p>{t.wrapped.disclaimer}</p>
      </div>
    </Cover>
  );
}
