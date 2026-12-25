/**
 * Every word the site shows in English and Swedish, side by side. The build imports this file for page titles and link
 * previews, so imports use relative paths.
 */
import { LARGE_COURSE_ATTEMPTS, TREND_BASELINE_YEARS } from "../../domain/catalog.ts";
import { RECENT_YEARS } from "../../domain/course-stats.ts";
import {
  ANSWER_SCALE,
  BALANCED_WORKLOAD,
  EVALUATION_YEARS,
  RATING_YEARS,
  type Question,
  type TrendPoint,
} from "../../domain/evaluation.ts";
import type { Language } from "../../domain/names.ts";
import type { Requirement, StudyPeriod, Theme, TrackKind } from "../../domain/programme-plans.ts";
import type { Spread } from "../../domain/spread.ts";
import { FORMATS, periodsWith } from "../format.ts";
import { partLabel } from "./part-label.ts";

function buildMessages(language: Language) {
  const sv = language === "sv";
  const p = <T>(en: T, svText: T): T => (sv ? svText : en);
  const f = FORMATS[language];

  const counted = (n: number, enOne: string, enMany: string, svOne: string, svMany: string) =>
    `${f.count(n)} ${f.isOne(n) ? p(enOne, svOne) : p(enMany, svMany)}`;
  const credits = (n: number) => `${f.credits(n)} ${p("credits", "hp")}`;
  const courses = (n: number) => counted(n, "course", "courses", "kurs", "kurser");

  const RECENT = p(
    `the main exam over the last ${RECENT_YEARS} academic years with results`,
    `ordinarie tentan under de senaste ${RECENT_YEARS} läsåren med resultat`,
  );
  const SURVEY_SOURCE = p(
    `in Chalmers course surveys, from ${ANSWER_SCALE.min} to ${ANSWER_SCALE.max}, over the last ${RATING_YEARS} academic years`,
    `i Chalmers kursenkäter, från ${ANSWER_SCALE.min} till ${ANSWER_SCALE.max}, under de senaste ${RATING_YEARS} läsåren`,
  );
  const SPREAD_HELP = p(
    "In the mark, the darker a value, the larger its share of answers. The tick is the median.",
    "Ju mörkare ett värde är i markeringen, desto större andel av svaren. Strecket är medianen.",
  );
  const NOT_SCHEDULED = p("Not scheduled", "Utan läsperiod");
  const CHALMERS = p("https://www.chalmers.se/en/education/", "https://www.chalmers.se/utbildning/");

  const QUESTIONS = {
    overall: { label: p("Overall impression", "Helhetsintryck"), short: p("Rating", "Omdöme") },
    teaching: { label: p("Teaching", "Undervisning"), short: p("Teaching", "Undervisning") },
    structure: { label: p("Course structure", "Kursens upplägg"), short: p("Structure", "Upplägg") },
    literature: { label: p("Course material", "Kursmaterial"), short: p("Material", "Material") },
    assessment: { label: p("Assessment", "Examination"), short: p("Assessment", "Examination") },
    administration: { label: p("Administration", "Administration"), short: "Admin" },
    learningOutcomes: { label: p("Clear learning outcomes", "Tydliga lärandemål"), short: p("Outcomes", "Lärandemål") },
    prerequisites: { label: p("Enough prior knowledge", "Tillräckliga förkunskaper"), short: p("Prereqs", "Förkunskaper") },
    workload: { label: p("Workload", "Arbetsbelastning"), short: p("Workload", "Belastning") },
  } satisfies Record<Question, { label: string; short: string }>;

  const THEMES = {
    mts: { short: "MTS", name: p("Human, technology and society", "Människa, teknik och samhälle") },
    environment: { short: p("Environment", "Miljö"), name: p("Environment and sustainable development", "Miljö och hållbar utveckling") },
  } satisfies Record<Theme, { short: string; name: string }>;

  const REQUIREMENTS: Partial<Record<Requirement["kind"], string>> = {
    compulsory: p("Compulsory", "Obligatorisk"),
    compulsoryElective: p("Compulsory elective", "Obligatoriskt valbar"),
    elective: p("Elective", "Valbar"),
  };

  /** The words for each kind of track. The site calls both kinds inriktningar in Swedish. */
  const TRACKS = {
    specialisation: {
      label: p("Specialisation", "Inriktning"),
      one: p("specialisation", "inriktning"),
      many: p("specialisations", "inriktningar"),
    },
    concentration: {
      label: p("Concentration", "Inriktning"),
      one: p("concentration", "inriktning"),
      many: p("concentrations", "inriktningar"),
    },
  } satisfies Record<TrackKind, { label: string; one: string; many: string }>;

  const formatPeriods = periodsWith({
    LP1: "LP1",
    LP2: "LP2",
    LP3: "LP3",
    LP4: "LP4",
    Summer: p("Summer", "Sommar"),
    Other: p("Outside study periods", "Utanför läsperioderna"),
  });

  const HINTS: Partial<Record<Question, string>> = {
    overall: QUESTIONS.overall.short,
    workload: p(`${ANSWER_SCALE.max} is too high`, `${ANSWER_SCALE.max} är för hög`),
  };

  return {
    format: f,
    credits,
    courses,
    periods: formatPeriods,
    of: (have: string, total: string) => `${have} ${p("of", "av")} ${total}`,
    spread: ({ mean, median, sd }: Pick<Spread, "mean" | "median" | "sd">) =>
      `${p("Mean", "Medel")} ${f.number(mean)} · median ${f.number(median)} · ${p("SD", "std.avv.")} ${f.number(sd)}`,
    medianAndSd: (median: number, sd: number) => `Median ${f.number(median)} · ${p("SD", "std.avv.")} ${f.number(sd)}`,
    attempts: (n: number) => counted(n, "attempt", "attempts", "försök", "försök"),
    // Chalmers names the rules in English: F for voluntary courses and X for a thesis.
    ruleNames: (chalmers: Readonly<Record<string, string>>): Readonly<Record<string, string>> =>
      sv ? { ...chalmers, F: "Frivillig", X: "Examensarbete" } : chalmers,
    requirement: ({ kind, label }: Requirement) => REQUIREMENTS[kind] ?? label,
    // Chalmers names the parts in Swedish.
    part: sv ? (type: string) => type : partLabel,
    allCourses: p("All courses", "Alla kurser"),
    allProgrammes: p("All programmes", "Alla program"),
    sorted: { asc: p("sorted ascending", "stigande ordning"), desc: p("sorted descending", "fallande ordning") },
    noResultsYet: p("No results yet", "Inga resultat än"),
    newCourse: p("New course", "Ny kurs"),
    onChalmers: (course: string) => `${course} ${p("on", "på")} chalmers.se`,
    chalmers: {
      syllabus: (code: string) =>
        `${CHALMERS}${p("your-studies/find-course-and-programme-syllabi/course-syllabus", "dina-studier/hitta-kurs-och-programplaner/kursplaner")}/${encodeURIComponent(code)}/`,
      programme: (code: string) =>
        `${CHALMERS}${p("your-studies/find-course-and-programme-syllabi/programme-overview", "dina-studier/hitta-kurs-och-programplaner/programplaner")}/${encodeURIComponent(code)}/`,
      surveys: `${CHALMERS}${p("your-studies/plan-and-conduct-your-studies/course-evaluation/", "dina-studier/planera-och-genomfora-studier/kursvardering/")}`,
      masters: `${CHALMERS}${p("find-masters-programme/", "hitta-masterprogram/")}`,
    },

    layout: {
      siteHeading: p("Chalmers exam results", "Tentaresultat på Chalmers"),
      planner: p("Planner", "Planerare"),
      plannerHeading: p("Course planner", "Kursplanerare"),
      language: p("Language", "Språk"),
      theme: p("Theme", "Tema"),
      themes: { light: p("Light", "Ljust"), dark: p("Dark", "Mörkt"), system: "System" },
      backToTop: p("Back to top", "Till toppen"),
      dataFrom: p("Data from", "Data från"),
      surveys: p("Chalmers course surveys", "Chalmers kursenkäter"),
      and: p("and", "och"),
      loadError: p("Could not load the data", "Kunde inte ladda datan"),
      somethingWrong: p("Something went wrong.", "Något gick fel."),
      tryAgain: p("Try again", "Försök igen"),
      noSuchCourse: p("No such course", "Kursen finns inte"),
      noSuchPage: p("No such page", "Sidan finns inte"),
    },

    metrics: {
      about: (name: string) => `${p("About", "Om")} ${name}`,
      help: {
        passRate: p(
          `Share of attempts that passed ${RECENT}. A retake counts as a new attempt.`,
          `Andel av försöken som blev godkända på ${RECENT}. En omtenta räknas som ett nytt försök.`,
        ),
        averageGrade: p(
          `Mean of grades 3, 4 and 5 on ${RECENT}. Fails are left out.`,
          `Medelvärdet av betygen 3, 4 och 5 på ${RECENT}. Underkända räknas inte.`,
        ),
        attemptsPerYear: p(`Attempts per year on ${RECENT}.`, `Försök per år på ${RECENT}.`),
        trend: p(
          `Students' overall impression of the course per academic year in Chalmers course surveys, from ${ANSWER_SCALE.min} to ${ANSWER_SCALE.max}, over the last ${EVALUATION_YEARS} academic years. The number compares the last year with the mean of up to ${TREND_BASELINE_YEARS} years before it.`,
          `Studenternas helhetsintryck av kursen per läsår i Chalmers kursenkäter, från ${ANSWER_SCALE.min} till ${ANSWER_SCALE.max}, under de senaste ${EVALUATION_YEARS} läsåren. Siffran jämför det senaste läsåret med medelvärdet av upp till ${TREND_BASELINE_YEARS} läsår före.`,
        ),
        rating: p(
          `Students' overall impression of the course ${SURVEY_SOURCE}, counting every answer. ${SPREAD_HELP}`,
          `Studenternas helhetsintryck av kursen ${SURVEY_SOURCE}, räknat över alla svar. ${SPREAD_HELP}`,
        ),
      },
      recent: p(`Main exam, last ${RECENT_YEARS} years`, `Ordinarie tenta, senaste ${RECENT_YEARS} åren`),
      trend: ([firstYear, firstRating]: TrendPoint, [lastYear, lastRating]: TrendPoint) =>
        p(
          `Rating ${f.score(firstRating)} in ${f.academicYear(firstYear)}, ${f.score(lastRating)} in ${f.academicYear(lastYear)}`,
          `Helhetsintryck ${f.score(firstRating)} läsåret ${f.academicYear(firstYear)}, ${f.score(lastRating)} läsåret ${f.academicYear(lastYear)}`,
        ),
      change: (delta: number) => `${f.change(delta)} ${p("against the mean of the years before", "mot medelvärdet av åren före")}`,
    },

    survey: {
      title: p("Course survey", "Kursenkät"),
      questions: QUESTIONS,
      window: (question: Question) => `${QUESTIONS[question].label}, ${p(`last ${RATING_YEARS} years`, `senaste ${RATING_YEARS} åren`)}`,
      choose: p("Choose the course survey question", "Välj fråga ur kursenkäten"),
      meanAnswer: `${p("Mean answer", "Medelsvar")} ${SURVEY_SOURCE}. ${SPREAD_HELP}`,
      hints: HINTS,
      workloadScale: p(
        `${ANSWER_SCALE.min} too low, ${BALANCED_WORKLOAD} balanced, ${ANSWER_SCALE.max} too high`,
        `${ANSWER_SCALE.min} för låg, ${BALANCED_WORKLOAD} lagom, ${ANSWER_SCALE.max} för hög`,
      ),
      none: p(
        `No course surveys in the last ${RATING_YEARS} academic years.`,
        `Inga kursenkäter under de senaste ${RATING_YEARS} läsåren.`,
      ),
      sourceBefore: p("From ", "Från "),
      sourceAfter: (day: string) => p(`, fetched ${day}.`, `, hämtade ${day}.`),
      rounds: (n: number) => p(`all ${f.count(n)} rounds`, `alla ${f.count(n)} omgångar`),
      answered: (answers: number, respondents: number) =>
        `${f.count(answers)} ${p("of", "av")} ${f.count(respondents)} ${p("answered", "svarade")}`,
      answers: (n: number) => counted(n, "answer", "answers", "svar", "svar"),
      tooFewAnswers: p("Too few answers", "För få svar"),
      veryPoor: p("Very poor", "Mycket dåligt"),
      excellent: p("Excellent", "Utmärkt"),
      columns: {
        round: p("Round", "Omgång"),
        overall: p("Overall", "Helhet"),
        answers: p("Answers", "Svar"),
        minutes: p("Minutes", "Protokoll"),
      },
      allRounds: p("All rounds", "Alla omgångar"),
    },

    list: {
      searchPlaceholder: p("Course, programme or examiner, use ; for several", "Kurs, program eller examinator, ; för flera"),
      shortSearchPlaceholder: p("Course, programme or examiner", "Kurs, program eller examinator"),
      search: p("Search", "Sök"),
      examinerOf: (n: number) => `${p("Examiner of", "Examinator för")} ${courses(n)}`,
      examinerOfIn: (n: number, year: string) => p(`Examiner of ${courses(n)} in ${year}`, `Examinator för ${courses(n)} ${year}`),
      runsIn: (year: string) => p(`Runs in the study period in ${year}`, `Går i läsperioden ${year}`),
      large: `${LARGE_COURSE_ATTEMPTS}+ ${p("attempts", "försök")}`,
      largeHint: p(`At least ${LARGE_COURSE_ATTEMPTS} attempts a year`, `Minst ${LARGE_COURSE_ATTEMPTS} försök per år`),
      noMatch: p("No courses match.", "Inga kurser matchar."),
      searchAll: p("Search all courses", "Sök bland alla kurser"),
      clearFilters: p("Clear filters", "Rensa filter"),
      clearSearch: p("Clear search", "Rensa sökningen"),
      ended: p("Ended courses", "Nedlagda kurser"),
      columns: {
        name: p("Course", "Kurs"),
        programme: p("Programme", "Program"),
        attemptsPerYear: p("Attempts", "Försök"),
        passRate: p("Pass rate", "Godkända"),
        averageGrade: p("Grade", "Betyg"),
        trend: "Trend",
        lastResult: p("Last exam", "Senaste tenta"),
      },
    },

    course: {
      back: p("Back", "Tillbaka"),
      ended: p("Ended", "Nedlagd"),
      syllabus: p("Course syllabus", "Kursplan"),
      rating: (v: number) => `${p("Rating", "Omdöme")} ${f.score(v)}/${ANSWER_SCALE.max}`,
      noResults: p("No results.", "Inga resultat."),
      passRate: p("Pass rate", "Andel godkända"),
      averageGrade: p("Average grade", "Medelbetyg"),
      attemptsPerYear: p("Attempts per year", "Försök per år"),
      seatsIn: (rounds: readonly { seats: number; periods: string }[]) =>
        f.list(rounds.map(({ seats, periods }) => `${counted(seats, "seat", "seats", "plats", "platser")} ${p("in", "i")} ${periods}`)),
      latestExam: p("Latest exam", "Senaste tentan"),
      allGrades: (n: number) => p(`Grades, all ${f.count(n)} attempts`, `Betyg, alla ${f.count(n)} försök`),
      otherParts: p("Other parts", "Andra delar"),
      otherInstances: p("Other instances", "Samma kurs under andra koder"),
      examiners: (year: string) => `${p("Examiners", "Examinatorer")} ${year}`,
      programmeYears: (name: string, years: readonly number[]) =>
        `${name}, ${p(years.length > 1 ? "years" : "year", "år")} ${f.list(years.map(String))}`,
      sittings: (n: number, from: string, to: string) =>
        p(
          `${f.count(n)} sittings from ${f.day(from)} to ${f.day(to)}`,
          `${f.count(n)} tentatillfällen från ${f.day(from)} till ${f.day(to)}`,
        ),
      passed: (rate: number | null) => `${f.percent(rate)} ${p("passed", "godkända")}`,
      columnWidth: p("The wider the column, the more attempts.", "Ju bredare stapel, desto fler försök."),
      previousSitting: p("Previous exam", "Föregående tenta"),
      nextSitting: p("Next exam", "Nästa tenta"),
      closeSitting: p("Close", "Stäng"),
    },

    papers: {
      title: p("Old exams", "Gamla tentor"),
      count: (n: number) => counted(n, "old exam", "old exams", "gammal tenta", "gamla tentor"),
      kinds: { exam: p("Exams", "Tentor"), quiz: p("Quizzes", "Duggor") },
      date: p("Date", "Datum"),
      attempts: p("Attempts", "Försök"),
      unknownDate: p("Unknown date", "Okänt datum"),
      exam: p("Exam", "Tenta"),
      solution: p("Solutions", "Facit"),
      examWithSolution: p("Exam with solutions", "Tenta med facit"),
      quiz: p("Quiz", "Dugga"),
      quizWithSolution: p("Quiz with solutions", "Dugga med facit"),
      showAll: (n: number) => `${p("Show all", "Visa alla")} ${f.count(n)}`,
      otherCodes: p("The same course under other codes:", "Samma kurs under andra koder:"),
      source: (hosts: readonly string[]) =>
        p(
          `Shared by students and teachers. The links lead to ${f.list(hosts)}.`,
          `Delade av studenter och lärare. Länkarna går till ${f.list(hosts)}.`,
        ),
      needsLogin: p("needs a login", "kräver inloggning"),
      loginNote: p(
        "Links with a lock need a login, and some only open for those who took the course.",
        "Länkar med lås kräver inloggning, och en del öppnas bara för den som har läst kursen.",
      ),
      mark: p(
        "The exam or its solutions are available. Select the column for the link.",
        "Tentan eller facit finns. Välj stapeln för länken.",
      ),
      none: p("No link to this exam", "Ingen länk till tentan"),
    },

    planner: {
      findProgramme: p("Find your programme to plan a year of courses.", "Hitta ditt program för att planera ett år med kurser."),
      searchPlaceholder: p("Programme, such as Software Engineering or TKITE", "Program, till exempel Informationsteknik eller TKITE"),
      shortSearchPlaceholder: p("Programme, such as TKITE", "Program, till exempel TKITE"),
      searchProgrammes: p("Search programmes", "Sök program"),
      noProgrammeMatches: p("No programme matches.", "Inget program matchar."),
      noCourses: p(
        "The course planner has no courses for this programme yet.",
        "Kursplaneraren har inga kurser för det här programmet än.",
      ),
      mastersYears: p("Years 4 and 5:", "År 4 och 5:"),
      prerequisites: p("Prerequisites", "Förkunskapskrav"),
      prerequisitesOf: (code: string) => `${p("Prerequisites of", "Förkunskapskrav för")} ${code}`,
      startYear: p("Year you started the programme", "Året du började programmet"),
      started: (year: string) => `${p("Started", "Började")} ${year}`,
      yearOfStudy: p("Year of study", "Årskurs"),
      year: (n: number) => `${p("Year", "År")} ${n}`,
      changeMaster: p("Change master", "Byt master"),
      addMaster: p("Add master", "Lägg till master"),
      chooseStart: p("When did you start the programme?", "När började du programmet?"),
      chooseStartHint: p(
        "The plan of the year you started decides your courses and when they run.",
        "Planen från året du började avgör dina kurser och när de går.",
      ),
      trackLabel: (kind: TrackKind) => TRACKS[kind].label,
      noTrack: (kind: TrackKind) => `${p("No", "Ingen")} ${TRACKS[kind].one}`,
      chooseTrack: (kind: TrackKind) => p(`Which ${TRACKS[kind].one} do you follow?`, `Vilken ${TRACKS[kind].one} läser du?`),
      chooseTrackHint: (kind: TrackKind, plan: string) =>
        p(
          `${plan} has ${TRACKS[kind].many} with courses of their own. You can change it later.`,
          `${plan} har ${TRACKS[kind].many} med egna kurser. Du kan byta senare.`,
        ),
      everyTrack: p("Shows the courses of all of them", "Visar kurserna i alla inriktningar"),
      withoutDegree: p("Not for your degree", "Ger inte din examen"),

      chooseMaster: p("Choose your master's programme", "Välj ditt masterprogram"),
      mastersIntro: (n: number, programme: string) =>
        p(
          `${counted(n, "master's programme", "master's programmes", "", "")} complete ${programme} as years 4 and 5.`,
          `${f.count(n)} masterprogram kan bli år 4 och 5 i ${programme}.`,
        ),
      trackCount: (kind: TrackKind, n: number) => `${f.count(n)} ${f.isOne(n) ? TRACKS[kind].one : TRACKS[kind].many}`,
      compulsoryCredits: (n: number) => `${credits(n)} ${p("compulsory", "obligatoriskt")}`,
      compulsoryCourses: (n: number) => counted(n, "compulsory course", "compulsory courses", "obligatorisk kurs", "obligatoriska kurser"),
      nothingCompulsory: p("Nothing compulsory for all", "Inget obligatoriskt för alla"),
      electives: (n: number) => counted(n, "elective", "electives", "valbar kurs", "valbara kurser"),
      compulsory: (names: readonly string[]) => `${p("Compulsory", "Obligatoriskt")}: ${names.join(", ")}`,
      courseList: p("Course list", "Kurslista"),
      specialisations: (names: readonly string[]) =>
        `${p("Gives your degree only with the specialisation", "Ger din examen bara med inriktningen")} ${f.either(names)}`,
      mastersOnChalmers: p("Master's programmes on chalmers.se", "Masterprogram på chalmers.se"),
      accreditationMatrix: p("Accreditation matrix", "Ackrediteringsmatris"),
      mastersNotPublished: (year: string, shown: string) =>
        p(
          `Preliminary: Chalmers has not published the master's programmes of ${year} yet. These are the ones of ${shown}.`,
          `Preliminärt: Chalmers har inte publicerat masterprogrammen för ${year} än. Det här är de för ${shown}.`,
        ),
      upcomingMasters: (year: string, announced: string, shown: string) =>
        p(
          `Preliminary: Chalmers has not planned the master's programmes of ${year} yet.${announced === year ? "" : ` These are the ones of ${announced}.`} Courses keep their study periods from ${shown}, and new ones wait under ${NOT_SCHEDULED}.`,
          `Preliminärt: Chalmers har inte planerat masterprogrammen för ${year} än.${announced === year ? "" : ` Det här är de för ${announced}.`} Kurserna ligger i sina läsperioder från ${shown}, och nya kurser väntar under ${NOT_SCHEDULED}.`,
        ),

      noCoursesThisYear: p("The plan has no courses for this year.", "Planen har inga kurser för det här året."),
      yourYear: p("Your year", "Ditt år"),
      inYourYear: (n: number, pending: number) =>
        p(
          `${credits(n)} in your year${pending > 0 ? `, and ${courses(pending)} with credits not known yet` : ""}`,
          `${credits(n)} i ditt år${pending > 0 ? `, och ${courses(pending)} vars poäng inte är kända än` : ""}`,
        ),
      clearPicks: p("Clear my picks", "Rensa mina val"),
      picksCleared: p("Picks cleared.", "Valen är rensade."),
      undoClear: p("Undo", "Ångra"),
      toChooseFrom: (n: number) => `${f.count(n)} ${p("to choose from", "att välja bland")}`,
      allInYear: p(
        "Every course in this study period is already in your year.",
        "Alla kurser i den här läsperioden finns redan i ditt år.",
      ),
      noCoursesInPeriod: p("The plan has no courses in this study period.", "Planen har inga kurser i den här läsperioden."),
      notScheduled: NOT_SCHEDULED,
      notScheduledHint: p("New courses, without study periods or credits yet", "Nya kurser, utan läsperiod och poäng än"),
      inProgrammePlan: (name: string) => p(`${name} is part of the programme plan`, `${name} ingår i programplanen`),
      creditsNotKnown: p("Credits not known yet", "Poäng inte kända än"),
      preliminary: p("Preliminary", "Preliminär"),
      sameLectures: (name: string, compulsory: boolean) =>
        p(
          `Same lecture times as ${name}${compulsory ? ", which is compulsory" : ""}`,
          `Samma föreläsningstider som ${name}${compulsory ? ", som är obligatorisk" : ""}`,
        ),
      exclusive: (name: string) =>
        p(`Only one of this and ${name} counts towards the degree`, `Bara en av den här och ${name} räknas till examen`),
      shareLectures: p("Two of these share lecture times", "Två av dessa har samma föreläsningstider"),
      roomFor: (n: number) => `${p("Room for", "Plats för")} ${credits(n)}`,
      remove: (name: string) => `${p("Remove", "Ta bort")} ${name}`,
      pickAtLeast: (amount: string) =>
        p(`Pick at least ${amount} of the marked courses.`, `Välj minst ${amount} av de markerade kurserna.`),
      pickSome: p(
        "Compulsory electives. Chalmers has not said how many yet.",
        "Obligatoriskt valbara kurser. Chalmers har inte sagt hur många än.",
      ),
      themes: THEMES,
      themeCredits: p("Theme credits for the degree", "Temapoäng för examen"),
      courseForDegree: (code: string, offered: boolean) =>
        p(
          `${code} for the degree${offered ? "" : ", not in this plan"}`,
          `${code} för examen${offered ? "" : ", finns inte i den här planen"}`,
        ),
      someOfMarked: (n: number) =>
        `${n === 1 ? p("One", "En") : f.count(n)} ${p("of the marked courses for the degree", "av de markerade kurserna för examen")}`,
      oneOfDegree: p("One of the courses the degree needs", "En av kurserna som examen kräver"),
      oneOfPick: p("One of the courses to pick from", "En av kurserna att välja bland"),
      creditsIn: (total: number, here: number, period: string) => `${credits(total)}, ${f.number(here)} ${p("in", "i")} ${period}`,
      seats: (n: number) => counted(n, "seat", "seats", "plats", "platser"),
      inOtherYear: (name: string, year: number) => p(`${name} is in year ${year}`, `${name} finns i år ${year}`),
      removeFromYear: (name: string) => p(`Remove ${name} from your year`, `Ta bort ${name} från ditt år`),
      addToYear: (name: string) => p(`Add ${name} to your year`, `Lägg till ${name} i ditt år`),
      runs: (periods: string) => `${p("Runs", "Går")} ${periods}`,
      elsewhereInYear: (year: number, inPeriods: readonly StudyPeriod[]) =>
        `${p("In year", "I år")} ${year}${inPeriods.length > 0 ? ` ${p("in", "i")} ${formatPeriods(inPeriods)}` : ""}.`,
      elsewhereInThisYear: (periods: string) =>
        p(`In your year in ${periods}. Adding it here moves it.`, `I ditt år i ${periods}. Lägger du till den här flyttas den.`),

      admission: {
        heading: p("Admission", "Antagning"),
        guide: (year: string) => `${p("Chalmers' eligibility guide for", "Chalmers behörighetsguide för")} ${year}`,
        guideEarlier: (year: string) =>
          p(
            `The guide for ${year} comes out in October the year before and can differ from this one.`,
            `Guiden för ${year} kommer i oktober året före och kan skilja sig från den här.`,
          ),
        deadline: p(
          "A course counts if it ends in study period 3 of year 3 at the latest, since admission checks your courses in April. Admission can also accept similar courses.",
          "En kurs räknas om den slutar senast i läsperiod 3 i år 3, eftersom antagningen kontrollerar dina kurser i april. Antagningen kan också godta motsvarande kurser.",
        ),
        compulsory: (programme: string) =>
          p(
            `The compulsory courses of ${programme} meet the entry requirements.`,
            `De obligatoriska kurserna i ${programme} uppfyller behörighetskraven.`,
          ),
        met: p("Your courses meet the entry requirements.", "Dina kurser uppfyller behörighetskraven."),
        missing: p("For admission you also need", "För antagning behöver du också"),
        regulations: p(
          "The admission regulations decide by subjects and credits, as the prerequisites describe.",
          "Antagningsordningen avgör utifrån ämnen och poäng, som förkunskapskraven beskriver.",
        ),
        words: p("The guide says:", "Guiden säger:"),
        corrected: (guide: string, corrected: string) =>
          p(
            `The guide writes “${guide}”, which must be a typo. The planner reads it as “${corrected}”.`,
            `Guiden skriver ”${guide}”, vilket måste vara ett skrivfel. Planeraren läser det som ”${corrected}”.`,
          ),
        courseIn: (code: string, years: readonly { year: number; periods: readonly string[] }[]) =>
          `${code} ${p("in", "i")} ${years.map(({ year, periods }) => `${p("year", "år")} ${year} ${periods.join(", ")}`).join(p(" and ", " och "))}`,
        offeredIn: (places: readonly string[]) => `${p("In your plans", "I dina planer")}: ${places.join(" · ")}`,
        onlyLate: (places: readonly string[]) =>
          `${p("In your plans only after the application", "I dina planer bara efter ansökan")}: ${places.join(" · ")}`,
        metInPlans: p(
          "Your courses meet every requirement that your programme's plans can meet.",
          "Dina kurser uppfyller alla krav som ditt programs planer kan uppfylla.",
        ),
        outside: p("Outside your programme's plans", "Utanför ditt programs planer"),
        outsideHint: p(
          "You can take these courses on top of your plan, or ask admissions whether a course you take is enough.",
          "Du kan läsa kurserna utöver planen, eller fråga antagningen om en kurs du läser räcker.",
        ),
        runsIn: (code: string, periods: string) => p(`${code} runs in ${periods} this year`, `${code} går i ${periods} i år`),
        notThisYear: (code: string) => p(`${code} does not run this year`, `${code} ges inte i år`),
        late: (code: string, periods: string) =>
          p(`${code} in ${periods} of year 3 ends after the application`, `${code} i ${periods} i år 3 slutar efter ansökan`),
        recommended: (names: readonly string[]) => `${p("Recommended", "Rekommenderas")}: ${f.list(names)}`,
        someOf: (n: number, items: readonly string[]) => `${f.count(n)} ${p("of", "av")} ${items.join("; ")}`,
        summary: {
          compulsory: p("Admission: the compulsory courses suffice", "Antagning: de obligatoriska kurserna räcker"),
          met: p("Admission: your courses meet the requirements", "Antagning: dina kurser uppfyller kraven"),
          missing: (items: readonly string[]) => `${p("Admission also needs", "Antagning kräver också")} ${items.join("; ")}`,
          outside: (item: string) => `${item} (${p("outside your plans", "utanför planen")})`,
          regulations: p(
            "Admission: subjects and credits, as the prerequisites say",
            "Antagning: ämnen och poäng, som förkunskapskraven säger",
          ),
          words: p("Admission: see Chalmers' eligibility guide", "Antagning: se Chalmers behörighetsguide"),
        },
        rule: {
          course: (label: string, master: string) => `${label} ${p("for admission to", "för antagning till")} ${master}`,
          oneOf: (master: string) =>
            `${p("One of the marked courses for admission to", "En av de markerade kurserna för antagning till")} ${master}`,
          someOf: (n: number, master: string) =>
            `${f.count(n)} ${p("of the marked courses for admission to", "av de markerade kurserna för antagning till")} ${master}`,
          alternatives: (master: string) =>
            `${p("The marked courses of one of the guide's alternatives, for admission to", "De markerade kurserna i ett av guidens alternativ, för antagning till")} ${master}`,
        },
        mark: (master: string) => `${p("One of the courses for admission to", "En av kurserna för antagning till")} ${master}`,
      },
    },
  };
}

export type Messages = ReturnType<typeof buildMessages>;

export const MESSAGES: Record<Language, Messages> = { en: buildMessages("en"), sv: buildMessages("sv") };
