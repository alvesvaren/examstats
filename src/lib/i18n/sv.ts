/** Every word the site shows in Swedish, in the shape of the English messages. */
import { LARGE_COURSE_ATTEMPTS, TREND_BASELINE_YEARS } from "@/domain/catalog";
import { RECENT_YEARS } from "@/domain/course-stats";
import { ANSWER_SCALE, BALANCED_WORKLOAD, EVALUATION_YEARS, RATING_YEARS, type Question } from "@/domain/evaluation";
import type { Requirement, Theme, TrackKind } from "@/domain/programme-plans";
import { FORMATS, periodsWith } from "@/lib/format";
import type { Messages } from "./en";

const f = FORMATS.sv;

const credits = (value: number) => `${f.credits(value)} hp`;
const counted = (value: number, one: string, many: string) => `${f.count(value)} ${f.isOne(value) ? one : many}`;
const courses = (value: number) => counted(value, "kurs", "kurser");

const RECENT = `ordinarie tentan under de senaste ${RECENT_YEARS} läsåren med resultat`;
const SURVEY_SOURCE = `i Chalmers kursenkäter, från ${ANSWER_SCALE.min} till ${ANSWER_SCALE.max}, under de senaste ${RATING_YEARS} läsåren`;
const SPREAD_HELP = "Ju mörkare ett värde är i markeringen, desto större andel av svaren. Strecket är medianen.";

const QUESTIONS = {
  overall: { label: "Helhetsintryck", short: "Omdöme" },
  teaching: { label: "Undervisning", short: "Undervisning" },
  structure: { label: "Kursens upplägg", short: "Upplägg" },
  literature: { label: "Kursmaterial", short: "Material" },
  assessment: { label: "Examination", short: "Examination" },
  administration: { label: "Administration", short: "Admin" },
  learningOutcomes: { label: "Tydliga lärandemål", short: "Lärandemål" },
  prerequisites: { label: "Tillräckliga förkunskaper", short: "Förkunskaper" },
  workload: { label: "Arbetsbelastning", short: "Belastning" },
} satisfies Record<Question, { label: string; short: string }>;

const THEMES = {
  mts: { short: "MTS", name: "Människa, teknik och samhälle" },
  environment: { short: "Miljö", name: "Miljö och hållbar utveckling" },
} satisfies Record<Theme, { short: string; name: string }>;

const REQUIREMENTS: Partial<Record<Requirement["kind"], string>> = {
  compulsory: "Obligatorisk",
  compulsoryElective: "Obligatoriskt valbar",
  elective: "Valbar",
};

const HINTS: Partial<Record<Question, string>> = { overall: QUESTIONS.overall.short, workload: `${ANSWER_SCALE.max} är för hög` };

/** The planner's lane of courses whose study periods are not known yet. */
const NOT_SCHEDULED = "Utan läsperiod";

/** The words for each kind of track. The site calls both kinds inriktningar in Swedish. */
const TRACKS = {
  specialisation: { label: "Inriktning", one: "inriktning", many: "inriktningar" },
  concentration: { label: "Inriktning", one: "inriktning", many: "inriktningar" },
} satisfies Record<TrackKind, { label: string; one: string; many: string }>;

const formatPeriods = periodsWith({ LP1: "LP1", LP2: "LP2", LP3: "LP3", LP4: "LP4", Summer: "Sommar", Other: "Utanför läsperioderna" });

export const sv: Messages = {
  format: f,
  credits,
  courses,
  periods: formatPeriods,
  of: (have, total) => `${have} av ${total}`,
  spread: ({ mean, median, sd }) => `Medel ${f.number(mean)} · median ${f.number(median)} · std.avv. ${f.number(sd)}`,
  medianAndSd: (median, sd) => `Median ${f.number(median)} · std.avv. ${f.number(sd)}`,
  attempts: (value) => counted(value, "försök", "försök"),
  // Chalmers names the rules in English: F for voluntary courses and X for a thesis.
  ruleNames: (chalmers) => ({ ...chalmers, F: "Frivillig", X: "Examensarbete" }),
  requirement: ({ kind, label }) => REQUIREMENTS[kind] ?? label,
  // Chalmers names the parts in Swedish.
  part: (type) => type,
  allCourses: "Alla kurser",
  allProgrammes: "Alla program",
  sorted: { asc: "stigande ordning", desc: "fallande ordning" },
  noResultsYet: "Inga resultat än",
  newCourse: "Ny kurs",
  onChalmers: (course) => `${course} på chalmers.se`,
  chalmers: {
    syllabus: (code) =>
      `https://www.chalmers.se/utbildning/dina-studier/hitta-kurs-och-programplaner/kursplaner/${encodeURIComponent(code)}/`,
    programme: (code) =>
      `https://www.chalmers.se/utbildning/dina-studier/hitta-kurs-och-programplaner/programplaner/${encodeURIComponent(code)}/`,
    surveys: "https://www.chalmers.se/utbildning/dina-studier/planera-och-genomfora-studier/kursvardering/",
    masters: "https://www.chalmers.se/utbildning/hitta-masterprogram/",
  },

  layout: {
    siteHeading: "Tentaresultat på Chalmers",
    courses: "Kurser",
    planner: "Planerare",
    plannerHeading: "Kursplanerare",
    language: "Språk",
    theme: "Tema",
    themes: { light: "Ljust", dark: "Mörkt", system: "System" },
    backToTop: "Till toppen",
    dataFrom: "Data från",
    surveys: "Chalmers kursenkäter",
    and: "och",
    loadError: "Kunde inte ladda datan",
    somethingWrong: "Något gick fel.",
    tryAgain: "Försök igen",
    noSuchCourse: "Kursen finns inte",
    noSuchPage: "Sidan finns inte",
  },

  metrics: {
    about: (name) => `Om ${name}`,
    help: {
      passRate: `Andel av försöken som blev godkända på ${RECENT}. En omtenta räknas som ett nytt försök.`,
      averageGrade: `Medelvärdet av betygen 3, 4 och 5 på ${RECENT}. Underkända räknas inte.`,
      attemptsPerYear: `Försök per år på ${RECENT}.`,
      trend: `Studenternas helhetsintryck av kursen per läsår i Chalmers kursenkäter, från ${ANSWER_SCALE.min} till ${ANSWER_SCALE.max}, under de senaste ${EVALUATION_YEARS} läsåren. Siffran jämför det senaste läsåret med medelvärdet av upp till ${TREND_BASELINE_YEARS} läsår före.`,
      rating: `Studenternas helhetsintryck av kursen ${SURVEY_SOURCE}, räknat över alla svar. ${SPREAD_HELP}`,
    },
    recent: `Ordinarie tenta, senaste ${RECENT_YEARS} åren`,
    trend: ([firstYear, firstRating], [lastYear, lastRating]) =>
      `Helhetsintryck ${f.score(firstRating)} läsåret ${f.academicYear(firstYear)}, ${f.score(lastRating)} läsåret ${f.academicYear(lastYear)}`,
    change: (delta) => `${f.change(delta)} mot medelvärdet av åren före`,
  },

  survey: {
    title: "Kursenkät",
    questions: QUESTIONS,
    window: (question) => `${QUESTIONS[question].label}, senaste ${RATING_YEARS} åren`,
    choose: "Välj fråga ur kursenkäten",
    meanAnswer: `Medelsvar ${SURVEY_SOURCE}. ${SPREAD_HELP}`,
    hints: HINTS,
    workloadScale: `${ANSWER_SCALE.min} för låg, ${BALANCED_WORKLOAD} lagom, ${ANSWER_SCALE.max} för hög`,
    none: `Inga kursenkäter under de senaste ${RATING_YEARS} läsåren.`,
    source: { before: "Från ", link: "Chalmers kursenkäter", after: (day) => `, hämtade ${day}.` },
    rounds: (count) => `alla ${f.count(count)} omgångar`,
    answered: (answers, respondents) => `${f.count(answers)} av ${f.count(respondents)} svarade`,
    answers: (count) => counted(count, "svar", "svar"),
    tooFewAnswers: "För få svar",
    veryPoor: "Mycket dåligt",
    excellent: "Utmärkt",
    columns: { round: "Omgång", overall: "Helhet", answers: "Svar", minutes: "Protokoll" },
    allRounds: "Alla omgångar",
  },

  list: {
    searchPlaceholder: "Kurs, program eller examinator, ; för flera",
    shortSearchPlaceholder: "Kurs, program eller examinator",
    search: "Sök",
    examinerOf: (courseCount) => `Examinator för ${courses(courseCount)}`,
    examinerOfIn: (courseCount, academicYear) => `Examinator för ${courses(courseCount)} ${academicYear}`,
    runsIn: (academicYear) => `Går i läsperioden ${academicYear}`,
    large: `${LARGE_COURSE_ATTEMPTS}+ försök`,
    largeHint: `Minst ${LARGE_COURSE_ATTEMPTS} försök per år`,
    noMatch: "Inga kurser matchar.",
    searchAll: "Sök bland alla kurser",
    clearFilters: "Rensa filter",
    clearSearch: "Rensa sökningen",
    ended: "Nedlagda kurser",
    columns: {
      name: "Kurs",
      programme: "Program",
      attemptsPerYear: "Försök",
      passRate: "Godkända",
      averageGrade: "Betyg",
      trend: "Trend",
      lastResult: "Senaste tenta",
    },
  },

  course: {
    back: "Tillbaka",
    ended: "Nedlagd",
    syllabus: "Kursplan",
    rating: (value) => `Omdöme ${f.score(value)}/${ANSWER_SCALE.max}`,
    noResults: "Inga resultat.",
    passRate: "Andel godkända",
    averageGrade: "Medelbetyg",
    attemptsPerYear: "Försök per år",
    seatsIn: (rounds) => f.list(rounds.map(({ seats, periods }) => `${counted(seats, "plats", "platser")} i ${periods}`)),
    latestExam: "Senaste tentan",
    allGrades: (attemptCount) => `Betyg, alla ${f.count(attemptCount)} försök`,
    otherParts: "Andra delar",
    otherInstances: "Samma kurs under andra koder",
    examiners: (academicYear) => `Examinatorer ${academicYear}`,
    programmeYears: (name, years) => `${name}, år ${f.list(years.map(String))}`,
    sittings: (count, from, to) => `${f.count(count)} tentatillfällen från ${f.day(from)} till ${f.day(to)}`,
    passed: (rate) => `${f.percent(rate)} godkända`,
    columnWidth: "Ju bredare stapel, desto fler försök.",
    previousSitting: "Föregående tenta",
    nextSitting: "Nästa tenta",
    closeSitting: "Stäng",
  },

  papers: {
    title: "Gamla tentor",
    count: (value) => counted(value, "gammal tenta", "gamla tentor"),
    kinds: { exam: "Tentor", quiz: "Duggor" },
    date: "Datum",
    attempts: "Försök",
    unknownDate: "Okänt datum",
    exam: "Tenta",
    solution: "Facit",
    examWithSolution: "Tenta med facit",
    quiz: "Dugga",
    quizWithSolution: "Dugga med facit",
    showAll: (count) => `Visa alla ${f.count(count)}`,
    otherCodes: "Samma kurs under andra koder:",
    countOf: (code, count) => `${code} (${f.count(count)})`,
    source: (hosts) => `Delade av studenter och lärare. Länkarna går till ${f.list(hosts)}.`,
    needsLogin: "kräver inloggning",
    loginNote: "Länkar med lås kräver inloggning, och en del öppnas bara för den som har läst kursen.",
    mark: "Tentan eller facit finns. Välj stapeln för länken.",
    none: "Ingen länk till tentan",
  },

  planner: {
    findProgramme: "Hitta ditt program för att planera ett år med kurser.",
    searchPlaceholder: "Program, till exempel Informationsteknik eller TKITE",
    shortSearchPlaceholder: "Program, till exempel TKITE",
    searchProgrammes: "Sök program",
    noProgrammeMatches: "Inget program matchar.",
    noCourses: "Kursplaneraren har inga kurser för det här programmet än.",
    mastersYears: "År 4 och 5:",
    prerequisites: "Förkunskapskrav",
    prerequisitesOf: (code) => `Förkunskapskrav för ${code}`,
    startYear: "Året du började programmet",
    started: (academicYear) => `Började ${academicYear}`,
    yearOfStudy: "Årskurs",
    year: (number) => `År ${number}`,
    changeMaster: "Byt master",
    addMaster: "Lägg till master",
    chooseStart: "När började du programmet?",
    chooseStartHint: "Planen från året du började avgör dina kurser och när de går.",
    trackLabel: (kind) => TRACKS[kind].label,
    noTrack: (kind) => `Ingen ${TRACKS[kind].one}`,
    chooseTrack: (kind) => `Vilken ${TRACKS[kind].one} läser du?`,
    chooseTrackHint: (kind, plan) => `${plan} har ${TRACKS[kind].many} med egna kurser. Du kan byta senare.`,
    everyTrack: "Visar kurserna i alla inriktningar",
    withoutDegree: "Ger inte din examen",

    chooseMaster: "Välj ditt masterprogram",
    mastersIntro: (count, programme) => `${counted(count, "masterprogram", "masterprogram")} kan bli år 4 och 5 i ${programme}.`,
    trackCount: (kind, count) => counted(count, TRACKS[kind].one, TRACKS[kind].many),
    compulsoryCredits: (value) => `${credits(value)} obligatoriskt`,
    compulsoryCourses: (count) => counted(count, "obligatorisk kurs", "obligatoriska kurser"),
    nothingCompulsory: "Inget obligatoriskt för alla",
    electives: (count) => counted(count, "valbar kurs", "valbara kurser"),
    compulsory: (names) => `Obligatoriskt: ${names.join(", ")}`,
    courseList: "Kurslista",
    specialisations: (names) => `Ger din examen bara med inriktningen ${f.either(names)}`,
    mastersOnChalmers: "Masterprogram på chalmers.se",
    accreditationMatrix: "Ackrediteringsmatris",
    mastersNotPublished: (year, shown) =>
      `Preliminärt: Chalmers har inte publicerat masterprogrammen för ${year} än. Det här är de för ${shown}.`,
    upcomingMasters: (year, announced, shown) =>
      `Preliminärt: Chalmers har inte planerat masterprogrammen för ${year} än.${announced === year ? "" : ` Det här är de för ${announced}.`} Kurserna ligger i sina läsperioder från ${shown}, och nya kurser väntar under ${NOT_SCHEDULED}.`,

    noCoursesThisYear: "Planen har inga kurser för det här året.",
    yourYear: "Ditt år",
    inYourYear: (value, pending) =>
      `${credits(value)} i ditt år${pending > 0 ? `, och ${courses(pending)} vars poäng inte är kända än` : ""}`,
    clearPicks: "Rensa mina val",
    picksCleared: "Valen är rensade.",
    undoClear: "Ångra",
    toChooseFrom: (count) => `${f.count(count)} att välja bland`,
    allInYear: "Alla kurser i den här läsperioden finns redan i ditt år.",
    noCoursesInPeriod: "Planen har inga kurser i den här läsperioden.",
    notScheduled: NOT_SCHEDULED,
    notScheduledHint: "Nya kurser, utan läsperiod och poäng än",
    inProgrammePlan: (name) => `${name} ingår i programplanen`,
    creditsNotKnown: "Poäng inte kända än",
    preliminary: "Preliminär",
    sameLectures: (name, compulsory) => `Samma föreläsningstider som ${name}${compulsory ? ", som är obligatorisk" : ""}`,
    exclusive: (name) => `Bara en av den här och ${name} räknas till examen`,
    shareLectures: "Två av dessa har samma föreläsningstider",
    roomFor: (value) => `Plats för ${credits(value)}`,
    remove: (name) => `Ta bort ${name}`,
    pickAtLeast: (amount) => `Välj minst ${amount} av de markerade kurserna.`,
    pickSome: "Obligatoriskt valbara kurser. Chalmers har inte sagt hur många än.",
    themes: THEMES,
    themeCredits: "Temapoäng för examen",
    courseForDegree: (code, offered) => `${code} för examen${offered ? "" : ", finns inte i den här planen"}`,
    someOfMarked: (count) => `${count === 1 ? "En" : f.count(count)} av de markerade kurserna för examen`,
    oneOfDegree: "En av kurserna som examen kräver",
    oneOfPick: "En av kurserna att välja bland",
    creditsIn: (total, here, period) => `${credits(total)}, ${f.number(here)} i ${period}`,
    block: (block) => `block ${block}`,
    seats: (value) => counted(value, "plats", "platser"),
    inOtherYear: (name, year) => `${name} finns i år ${year}`,
    removeFromYear: (name) => `Ta bort ${name} från ditt år`,
    addToYear: (name) => `Lägg till ${name} i ditt år`,
    runs: (periods) => `Går ${periods}`,
    elsewhereInYear: (year, inPeriods) => `I år ${year}${inPeriods.length > 0 ? ` i ${formatPeriods(inPeriods)}` : ""}.`,
    elsewhereInThisYear: (periods) => `I ditt år i ${periods}. Lägger du till den här flyttas den.`,

    admission: {
      heading: "Antagning",
      guide: (academicYear) => `Chalmers behörighetsguide för ${academicYear}`,
      guideEarlier: (year) => `Guiden för ${year} kommer i oktober året före och kan skilja sig från den här.`,
      deadline:
        "En kurs räknas om den slutar senast i läsperiod 3 i år 3, eftersom antagningen kontrollerar dina kurser i april. Antagningen kan också godta motsvarande kurser.",
      compulsory: (programme) => `De obligatoriska kurserna i ${programme} uppfyller behörighetskraven.`,
      met: "Dina kurser uppfyller behörighetskraven.",
      missing: "För antagning behöver du också",
      regulations: "Antagningsordningen avgör utifrån ämnen och poäng, som förkunskapskraven beskriver.",
      words: "Guiden säger:",
      corrected: (guide, corrected) =>
        `Guiden skriver ”${guide}”, vilket måste vara ett skrivfel. Planeraren läser det som ”${corrected}”.`,
      courseIn: (code, years) => `${code} i ${years.map(({ year, periods }) => `år ${year} ${periods.join(", ")}`).join(" och ")}`,
      offeredIn: (places) => `I dina planer: ${places.join(" · ")}`,
      onlyLate: (places) => `I dina planer bara efter ansökan: ${places.join(" · ")}`,
      metInPlans: "Dina kurser uppfyller alla krav som ditt programs planer kan uppfylla.",
      outside: "Utanför ditt programs planer",
      outsideHint: "Du kan läsa kurserna utöver planen, eller fråga antagningen om en kurs du läser räcker.",
      runsIn: (code, periods) => `${code} går i ${periods} i år`,
      notThisYear: (code) => `${code} ges inte i år`,
      late: (code, periods) => `${code} i ${periods} i år 3 slutar efter ansökan`,
      recommended: (names) => `Rekommenderas: ${f.list(names)}`,
      either: (items) => f.either(items),
      all: (items) => f.list(items),
      someOf: (count, items) => `${f.count(count)} av ${items.join("; ")}`,
      summary: {
        compulsory: "Antagning: de obligatoriska kurserna räcker",
        met: "Antagning: dina kurser uppfyller kraven",
        missing: (items) => `Antagning kräver också ${items.join("; ")}`,
        outside: (item) => `${item} (utanför planen)`,
        regulations: "Antagning: ämnen och poäng, som förkunskapskraven säger",
        words: "Antagning: se Chalmers behörighetsguide",
      },
      rule: {
        course: (label, master) => `${label} för antagning till ${master}`,
        oneOf: (master) => `En av de markerade kurserna för antagning till ${master}`,
        someOf: (count, master) => `${f.count(count)} av de markerade kurserna för antagning till ${master}`,
        alternatives: (master) => `De markerade kurserna i ett av guidens alternativ, för antagning till ${master}`,
      },
      mark: (master) => `En av kurserna för antagning till ${master}`,
    },
  },
};
