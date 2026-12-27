/** Every word the site shows in Swedish, in the shape of the English messages. */
import { LARGE_COURSE_ATTEMPTS, TREND_BASELINE_YEARS } from "@/domain/catalog";
import { RECENT_YEARS } from "@/domain/course-stats";
import { ANSWER_SCALE, BALANCED_WORKLOAD, EVALUATION_YEARS, RATING_YEARS, type Question } from "@/domain/evaluation";
import type { Requirement, Theme, TrackKind } from "@/domain/programme-plans";
import { GRADE_LIMITS, MAX_POINTS } from "@/domain/wrapped-exam";
import { FORMATS, periodsWith } from "@/lib/format";
import type { Messages } from "./en";

const f = FORMATS.sv;

const credits = (value: number) => `${f.credits(value)} hp`;
const counted = (value: number, one: string, many: string) => `${f.count(value)} ${f.isOne(value) ? one : many}`;
const courses = (value: number) => counted(value, "kurs", "kurser");
/** Points on the wrapped page's exam. */
const inPoints = (value: number) => `${value}\u00a0p`;

const RECENT = `tentan de senaste ${RECENT_YEARS} läsåren`;
const SURVEY_WINDOW = `(${ANSWER_SCALE.min}–${ANSWER_SCALE.max}) de senaste ${RATING_YEARS} läsåren, viktat mot senaste året`;
const SPREAD_HELP = "Starkare fält visar fler svar. Strecket är medianen.";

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
    examsFrom: "Tentor från",
    examContributors: "sektioner och lärare",
    fetchedOn: (day) => `Hämtade ${day}`,
    loadError: "Kunde inte ladda datan",
    somethingWrong: "Något gick fel.",
    tryAgain: "Försök igen",
    noSuchCourse: "Kursen finns inte",
    noSuchPage: "Sidan finns inte",
  },

  metrics: {
    about: (name) => `Om ${name}`,
    help: {
      passRate: `Godkända försök på ${RECENT}. Omtentor räknas som nya försök.`,
      averageGrade: `Snitt av betyg 3–5 på ${RECENT}. Underkända räknas inte.`,
      attemptsPerYear: `Försök per år på ${RECENT}.`,
      trend: `Helhetsintryck (${ANSWER_SCALE.min}–${ANSWER_SCALE.max}) per läsår de senaste ${EVALUATION_YEARS} åren. Siffran visar skillnaden mot snittet av de ${TREND_BASELINE_YEARS} åren före.`,
      rating: `Helhetsintryck ${SURVEY_WINDOW}. ${SPREAD_HELP}`,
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
    meanAnswer: `Medelsvar ${SURVEY_WINDOW}. ${SPREAD_HELP}`,
    hints: HINTS,
    workloadScale: `${ANSWER_SCALE.min} för låg, ${BALANCED_WORKLOAD} lagom, ${ANSWER_SCALE.max} för hög`,
    none: `Inga kursenkäter under de senaste ${EVALUATION_YEARS} läsåren.`,
    rounds: (count) => `${f.count(count)} omgångar`,
    answered: (answers, respondents) => `${f.count(answers)} av ${f.count(respondents)} svarade`,
    answers: (count) => counted(count, "svar", "svar"),
    tooFewAnswers: "För få svar",
    veryPoor: "Mycket dåligt",
    excellent: "Utmärkt",
    columns: { round: "Omgång", overall: "Helhet", answers: "Svar", minutes: "Protokoll" },
    ratedRounds: `Senaste ${RATING_YEARS} läsåren`,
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
    noResults: "Inga resultat.",
    passRate: "Andel godkända",
    averageGrade: "Medelbetyg",
    attemptsPerYear: "Försök per år",
    seatsIn: (rounds) => f.list(rounds.map(({ seats, periods }) => `${counted(seats, "plats", "platser")} i ${periods}`)),
    latestExam: "Senaste tentan",
    allGrades: (attemptCount) => `Betyg, alla ${f.count(attemptCount)} försök`,
    otherInstances: "Samma kurs under andra koder",
    examiners: (academicYear) => `Examinatorer ${academicYear}`,
    examiner: (count) => (f.isOne(count) ? "Examinator" : "Examinatorer"),
    programmeYears: (name, years) => `${name}, år ${f.list(years.map(String))}`,
    sittings: (count, from, to) => `${f.count(count)} tentatillfällen från ${f.day(from)} till ${f.day(to)}`,
    passed: (rate) => `${f.percent(rate)} godkända`,
    previousSitting: "Föregående tenta",
    nextSitting: "Nästa tenta",
    closeSitting: "Stäng",
  },

  papers: {
    title: "Gamla tentor",
    titleWithMocks: "Gamla tentor och övningstentor",
    mockTitle: "Övningstentor",
    count: (value) => counted(value, "gammal tenta", "gamla tentor"),
    countShort: (value) => `${f.count(value)} st`,
    kinds: { exam: "Tentor", quiz: "Duggor", mock: "Övningstentor" },
    mocks: { "mock-exam": "Övningstenta", "mock-quiz": "Övningsdugga" },
    mockNote: "Skrivna för att öva på, så de har inga resultat.",
    date: "Datum",
    attempts: "Försök",
    unknownDate: "Okänt datum",
    exam: "Tenta",
    solution: "Facit",
    examWithSolution: "Tenta med facit",
    quiz: "Dugga",
    quizWithSolution: "Dugga med facit",
    showAll: (count) => `Visa alla ${f.count(count)}`,
    needsLogin: "kräver inloggning",
    loginNote: "Länkar med lås kräver inloggning, och en del öppnas bara för den som har läst kursen.",
    mark: "Finns att hämta",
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
    compulsoryLabel: "Obligatoriskt:",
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
    sameLectures: (name, compulsory) => `Samma tider: ${name}${compulsory ? " (obligatorisk)" : ""}`,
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
      requires: "Krävs:",
      atLeastShort: (count) => `${f.count(count)} av`,
      guideShort: (academicYear) => `Behörighetsguide ${academicYear}`,
      guideEarlier: (year) => `Guiden för ${year} kommer i oktober året före och kan skilja sig från den här.`,
      corrected: (guide, corrected) =>
        `Guiden skriver ”${guide}”, vilket måste vara ett skrivfel. Planeraren läser det som ”${corrected}”.`,
      courseIn: (code, years) => `${code} i ${years.map(({ year, periods }) => `år ${year} ${periods.join(", ")}`).join(" och ")}`,
      whenInPlans: (years) => years.map(({ year, periods }) => `År ${year} ${periods.join(", ")}`).join(" · "),
      offeredIn: (places) => `I dina planer: ${places.join(" · ")}`,
      onlyLateShort: (places) => `Bara efter ansökan i april: ${places.join(" · ")}`,
      outside: "Utanför planen",
      outsideHint: "Du kan läsa kurserna utöver planen, eller fråga antagningen om en kurs du läser räcker.",
      runsIn: (code, periods) => `${code} går i ${periods} i år`,
      notThisYear: (code) => `${code} ges inte i år`,
      late: (code, periods) => `${code} i ${periods} i år 3 slutar efter ansökan i april.`,
      recommended: (names) => `Rekommenderas: ${f.list(names)}`,
      either: (items) => f.either(items),
      all: (items) => f.list(items),
      someOf: (count, items) => `${f.count(count)} av ${items.join("; ")}`,
      summary: {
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

  wrapped: {
    title: (year) => `Chalmers wrapped ${year}: tentan`,
    entry: "Årets sista tenta handlar om årets tentor",
    footer: (year) => `Wrapped ${year}`,
    tagline: "Chalmers wrapped, fast du får betyg",
    papers: { regular: "Tentamen", reExam: "Omtentamen" },
    subject: (year) => `Chalmers ${year}`,

    time: "Skrivtid",
    minutes: "4 minuter",
    aids: "Hjälpmedel",
    gutFeeling: "Magkänsla",
    limits: "Betygsgränser",
    limitsValue: `${inPoints(GRADE_LIMITS["3"])}\u00a0för\u00a03, ${inPoints(GRADE_LIMITS["4"])}\u00a0för\u00a04, ${inPoints(GRADE_LIMITS["5"])}\u00a0för\u00a05`,
    basis: "Underlag",
    basisValue: (results, through) => `${f.count(results)} tentaresultat, till och med ${f.dayInYear(through)}`,
    programme: "Program",
    allOfChalmers: "Hela Chalmers",
    programmeHint: "Uppgift 4 jämför programmets egna kurser.",
    rules: "Röd penna och nötter är förbjudna, enligt",
    rulesLink: "Chalmers regler",
    rulesUrl: "https://www.chalmers.se/utbildning/dina-studier/tentamen-och-ovrig-examination/pa-tentamensdagen/",
    disclaimer: "Gjord av U345. Varken Chalmers eller Spotify har något med den att göra.",
    start: "Börja skriva",
    senderGot: (points) => `Den som skickade länken fick ${points} av ${MAX_POINTS} poäng.`,

    question: (number) => `Uppgift ${number}`,
    questionLabel: "Uppgift",
    pointsLabel: "Poäng",
    points: inPoints,
    pointsOf: (value, of) => `${value} av ${of} poäng`,
    total: "Summa",
    grade: "Betyg",
    handIn: "Lämna in",
    next: "Nästa uppgift",
    finish: "Se betyget",
    seeCourse: (code) => `${code} på U345`,
    seePaper: "Där finns tentan också, om du vill testa.",

    hall: {
      askPassed: (seats, date) => `${f.count(seats)} skrev den ${f.dayInYear(date)}. Hur många klarade sig? Dra över platserna i salen.`,
      askFives: (seats, date) => `${f.count(seats)} skrev den ${f.dayInYear(date)}. Hur många fick en femma? Dra över platserna i salen.`,
      front: "Tavlan",
      passed: (value) => `${f.count(value)} klarade sig`,
      gotFives: (value) => `${f.count(value)} fick en femma`,
      toughest: (passes, fives, large, year) =>
        `${f.count(passes)} klarade sig${fives > 0 ? `, varav ${fives === 1 ? "en" : f.count(fives)} med en femma` : ""}. Ingen annan kurs hade en tenta med minst ${large} resultat som gick så dåligt ${year}.`,
      kindest: (fives, seats, fails, large) =>
        `${f.count(fives)} av ${f.count(seats)} fick en femma och ${fails === 0 ? "ingen" : f.count(fails)} fick U. Ingen annan kurs hade så stor andel femmor på en tenta med minst ${large} resultat.`,
    },

    days: {
      calendar: (year) => `Kalender över ${year}`,
      busiest: "Årets största tentadag",
      askBusiest: (year) => `Vilken dag ${year} var det flest som skrev tenta? Peka ut den.`,
      worst: "Årets sämsta tentadag",
      askWorst: (large) => `Vilken dag gick det sämst? Bara dagar med minst ${large} resultat räknas.`,
      busiestAnswer: (date, results, exams) => `${f.weekday(date)}: ${f.count(results)} resultat på ${f.count(exams)} tentor.`,
      worstAnswer: (date, passRate, results) =>
        `${f.weekday(date)}: ${f.percent(passRate)} av ${f.count(results)} klarade sig.${date.endsWith("-01-05") ? " God fortsättning." : ""}`,
      explore: "Dra över kalendern för att se hur det gick andra dagar.",
      noExams: (date) => `${f.weekday(date)}: inga tentor`,
      noResultsYet: (date) => `${f.weekday(date)}: inga resultat än`,
      day: (date, results, exams) => `${f.weekday(date)}: ${f.count(results)} resultat på ${counted(exams, "tenta", "tentor")}`,
      passed: (rate) => `${f.percent(rate)} godkända`,
      largest: (course) => `Störst: ${course}`,
    },

    split: {
      ask: (seats, date) => `${f.count(seats)} skrev den ${f.dayInYear(date)}. Hur föll betygen ut? Dra i staplarna.`,
      grade: (grade) => `Antal som fick ${grade}`,
      youSaid: (value) => `du: ${f.count(value)}`,
      splitAnswer: (fails, between, fives) =>
        `${f.count(fails)} fick U och ${f.count(fives)} fick en femma. Däremellan: ${f.count(between)}.`,
      withoutThrees: (fails, threes, fours, fives) =>
        `${f.count(fives)} femmor, ${f.count(fours)} fyror och ${f.count(fails)} U. Och ${threes === 1 ? "en enda trea" : `${f.count(threes)} treor`}.`,
    },

    duels: {
      title: "Var gick det sämst?",
      ask: (year) => `Vilken kurs hade störst andel U ${year}?`,
      compulsoryOn: (programme) => `Obligatoriska kurser på ${programme}.`,
      failed: (rate) => `${f.percent(rate)} U`,
      askSizes: (year) => `Vad var vanligast ${year}?`,
      largeExam: (large) => `En tenta med minst ${large} resultat`,
      singleExam: "En tenta med ett enda resultat",
      exams: (value) => counted(value, "tenta", "tentor"),
      sizesAnswer: (single, passed) => `${f.count(single)} tentor hade ett enda resultat. ${f.count(passed)} av dem blev godkända.`,
      askMonths: "Vilken månad gavs flest tentor?",
      monthsAnswer: (perAugustExam, perJanuaryExam) =>
        `En augustitenta hade ${f.count(Math.round(perAugustExam))} resultat i snitt. En januaritenta hade ${f.count(Math.round(perJanuaryExam))}.`,
    },

    curve: {
      years: (from) => `Andel godkända sedan ${from}`,
      askYears: (from, rate) => `${from} var ${f.percent(rate)} av alla tentaresultat godkända. Rita hur det gick sedan.`,
      months: (year) => `Andel godkända, månad för månad ${year}`,
      askMonths: (from, rate) => `I ${f.monthInYear(from)} var ${f.percent(rate)} av alla tentaresultat godkända. Rita resten av året.`,
      yearsAnswer: (low, high, best) =>
        `Mellan ${f.percent(low)} och ${f.percent(high)}, varje år. Toppen är ${best}. Mer än så händer inte.`,
      monthsAnswer: (dips, areReExams) =>
        `Svackorna är ${f.list(dips.map(({ at, rate }) => `${f.monthInYear(at)} (${f.percent(rate)})`))}${areReExams ? ", när det är omtentor" : ""}.`,
      yearSoFar: (year, through) => `${year} till och med ${f.monthInYear(through)}`,
      point: (at, rate, drawn) => `${at}: ${f.percent(rate)}. Du ritade ${f.percent(drawn)}.`,
    },

    result: {
      you: "Du",
      sameGrade: {
        U: (share) => `Underkänt. Det blev ${f.percent(share)} av årets tentaresultat också.`,
        "3": (share) => `Godkänt är godkänt. ${f.percent(share)} av årets tentaresultat var också treor.`,
        "4": (share) => `En fyra, precis som ${f.percent(share)} av årets tentaresultat.`,
        "5": (share) => `En femma. Det var ${f.percent(share)} av årets tentaresultat.`,
      },
      nearMiss: (grade) => `En poäng från en ${grade}:a. Omprövning söks hos examinatorn, som är ett skript.`,
      time: (seconds) => `Inlämnad efter ${f.duration(seconds)}. På en riktig tenta måste man sitta kvar i minst en timme.`,
      sender: (theirs, yours) => `Den som skickade länken fick ${inPoints(theirs)}. Du fick ${inPoints(yours)}.`,
      both: (regular, reExam, grade) =>
        `Tentan gav ${inPoints(regular)} och omtentan ${inPoints(reExam)}. Det högsta betyget gäller, precis som på Chalmers: ${grade}.`,
      retake: { U: "Skriv omtentan", "3": "Plussa", "4": "Plussa", "5": "Skriv omtentan ändå" },
      retakeHint: {
        U: (augustRate) => `Fem nya uppgifter. I augusti var ${f.percent(augustRate)} av tentaresultaten godkända.`,
        "3": () => "Fem nya uppgifter. Du behåller det högsta betyget.",
        "4": () => "Fem nya uppgifter. Du behåller det högsta betyget.",
        "5": () => "Fem nya uppgifter, och inget att plussa.",
      },
      share: "Dela resultatet",
      copied: "Kopierat",
      copyByHand: "Webbläsaren ville inte kopiera länken. Här är den:",
      restart: "Börja om med en tom tenta",
      shareText: (grade, points, year) =>
        `${grade === "U" ? "Jag kuggade" : `Jag fick en ${grade}:a på`} tentan om Chalmers ${year}, med ${points} av ${MAX_POINTS} poäng.`,
    },
  },
};
