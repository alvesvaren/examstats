/**
 * Every word the site shows in English. The Swedish messages have the same shape. The build imports this file for page
 * titles and link previews, so imports use relative paths.
 */
import { LARGE_COURSE_ATTEMPTS, TREND_BASELINE_YEARS } from "../../domain/catalog.ts";
import { RECENT_YEARS } from "../../domain/course-stats.ts";
import { ANSWER_SCALE, BALANCED_WORKLOAD, EVALUATION_YEARS, RATING_YEARS, type Question } from "../../domain/evaluation.ts";
import type { Requirement, StudyPeriod, Theme, TrackKind } from "../../domain/programme-plans.ts";
import type { TrendPoint } from "../../domain/evaluation.ts";
import type { Spread } from "../../domain/spread.ts";
import { GRADE_LIMITS, MAX_POINTS, type ExamGrade } from "../../domain/wrapped-exam.ts";
import { FORMATS, periodsWith } from "../format.ts";
import { partLabel } from "./part-label.ts";

const f = FORMATS.en;

const credits = (value: number) => `${f.credits(value)} credits`;
const counted = (value: number, one: string, many: string) => `${f.count(value)} ${f.isOne(value) ? one : many}`;
const courses = (value: number) => counted(value, "course", "courses");
/** Points on the wrapped page's exam. */
const inPoints = (value: number) => `${value}\u00a0p`;

const RECENT = `the main exam over the last ${RECENT_YEARS} years`;
const SURVEY_WINDOW = `(${ANSWER_SCALE.min}–${ANSWER_SCALE.max}) over the last ${RATING_YEARS} years, weighted toward recent rounds`;
const SPREAD_HELP = "Stronger shade means more answers. The tick is the median.";

const QUESTIONS = {
  overall: { label: "Overall impression", short: "Rating" },
  teaching: { label: "Teaching", short: "Teaching" },
  structure: { label: "Course structure", short: "Structure" },
  literature: { label: "Course material", short: "Material" },
  assessment: { label: "Assessment", short: "Assessment" },
  administration: { label: "Administration", short: "Admin" },
  learningOutcomes: { label: "Clear learning outcomes", short: "Outcomes" },
  prerequisites: { label: "Enough prior knowledge", short: "Prereqs" },
  workload: { label: "Workload", short: "Workload" },
} satisfies Record<Question, { label: string; short: string }>;

const THEMES = {
  mts: { short: "MTS", name: "Human, technology and society" },
  environment: { short: "Environment", name: "Environment and sustainable development" },
} satisfies Record<Theme, { short: string; name: string }>;

const REQUIREMENTS: Partial<Record<Requirement["kind"], string>> = {
  compulsory: "Compulsory",
  compulsoryElective: "Compulsory elective",
  elective: "Elective",
};

const HINTS: Partial<Record<Question, string>> = { overall: QUESTIONS.overall.short, workload: `${ANSWER_SCALE.max} is too high` };

/** The planner's lane of courses whose study periods are not known yet. */
const NOT_SCHEDULED = "Not scheduled";

/** The words for each kind of track. */
const TRACKS = {
  specialisation: { label: "Specialisation", one: "specialisation", many: "specialisations" },
  concentration: { label: "Concentration", one: "concentration", many: "concentrations" },
} satisfies Record<TrackKind, { label: string; one: string; many: string }>;

const formatPeriods = periodsWith({ LP1: "LP1", LP2: "LP2", LP3: "LP3", LP4: "LP4", Summer: "Summer", Other: "Outside study periods" });

export const en = {
  format: f,
  credits,
  courses,
  periods: formatPeriods,
  /** "3 of 15 credits". */
  of: (have: string, total: string) => `${have} of ${total}`,
  spread: ({ mean, median, sd }: Pick<Spread, "mean" | "median" | "sd">) =>
    `Mean ${f.number(mean)} · median ${f.number(median)} · SD ${f.number(sd)}`,
  medianAndSd: (median: number, sd: number) => `Median ${f.number(median)} · SD ${f.number(sd)}`,
  attempts: (value: number) => counted(value, "attempt", "attempts"),
  /** Chalmers' name of each rule code, which labels the rules that have no label of their own, such as a thesis. */
  ruleNames: (chalmers: Readonly<Record<string, string>>): Readonly<Record<string, string>> => chalmers,
  /** How much a plan asks of a student for a course. Other rules, such as a thesis, take their name from `ruleNames`. */
  requirement: ({ kind, label }: Requirement) => REQUIREMENTS[kind] ?? label,
  part: partLabel,
  allCourses: "All courses",
  allProgrammes: "All programmes",
  /** The order of a sorted column, for screen readers. */
  sorted: { asc: "sorted ascending", desc: "sorted descending" },
  noResultsYet: "No results yet",
  newCourse: "New course",
  /** A course without results, which links to chalmers.se instead of a page here. */
  onChalmers: (course: string) => `${course} on chalmers.se`,
  chalmers: {
    syllabus: (code: string) =>
      `https://www.chalmers.se/en/education/your-studies/find-course-and-programme-syllabi/course-syllabus/${encodeURIComponent(code)}/`,
    programme: (code: string) =>
      `https://www.chalmers.se/en/education/your-studies/find-course-and-programme-syllabi/programme-overview/${encodeURIComponent(code)}/`,
    surveys: "https://www.chalmers.se/en/education/your-studies/plan-and-conduct-your-studies/course-evaluation/",
    masters: "https://www.chalmers.se/en/education/find-masters-programme/",
  },

  layout: {
    siteHeading: "Chalmers exam results",
    courses: "Courses",
    planner: "Planner",
    plannerHeading: "Course planner",
    language: "Language",
    theme: "Theme",
    themes: { light: "Light", dark: "Dark", system: "System" },
    backToTop: "Back to top",
    dataFrom: "Data from",
    surveys: "Chalmers course surveys",
    and: "and",
    examsFrom: "Old exams from",
    examContributors: "student divisions and teachers",
    fetchedOn: (day: string) => `Fetched ${day}`,
    loadError: "Could not load the data",
    somethingWrong: "Something went wrong.",
    tryAgain: "Try again",
    noSuchCourse: "No such course",
    noSuchPage: "No such page",
  },

  metrics: {
    about: (name: string) => `About ${name}`,
    help: {
      passRate: `Passed attempts on ${RECENT}. Retakes count as new attempts.`,
      averageGrade: `Mean of grades 3–5 on ${RECENT}. Fails are excluded.`,
      attemptsPerYear: `Attempts per year on ${RECENT}.`,
      trend: `Overall impression (${ANSWER_SCALE.min}–${ANSWER_SCALE.max}) per year over the last ${EVALUATION_YEARS} years. The number compares the latest year with the ${TREND_BASELINE_YEARS} before it.`,
      rating: `Overall impression ${SURVEY_WINDOW}. ${SPREAD_HELP}`,
    },
    recent: `Main exam, last ${RECENT_YEARS} years`,
    trend: ([firstYear, firstRating]: TrendPoint, [lastYear, lastRating]: TrendPoint) =>
      `Rating ${f.score(firstRating)} in ${f.academicYear(firstYear)}, ${f.score(lastRating)} in ${f.academicYear(lastYear)}`,
    change: (delta: number) => `${f.change(delta)} against the mean of the years before`,
  },

  survey: {
    title: "Course survey",
    questions: QUESTIONS,
    /** The question and the years its answers are pooled over, shown above them on hover. */
    window: (question: Question) => `${QUESTIONS[question].label}, last ${RATING_YEARS} years`,
    choose: "Choose the course survey question",
    meanAnswer: `Mean answer ${SURVEY_WINDOW}. ${SPREAD_HELP}`,
    hints: HINTS,
    workloadScale: `${ANSWER_SCALE.min} too low, ${BALANCED_WORKLOAD} balanced, ${ANSWER_SCALE.max} too high`,
    none: `No course surveys in the last ${EVALUATION_YEARS} academic years.`,
    rounds: (count: number) => `${f.count(count)} rounds`,
    answered: (answers: number, respondents: number) => `${f.count(answers)} of ${f.count(respondents)} answered`,
    answers: (count: number) => counted(count, "answer", "answers"),
    tooFewAnswers: "Too few answers",
    veryPoor: "Very poor",
    excellent: "Excellent",
    columns: { round: "Round", overall: "Overall", answers: "Answers", minutes: "Minutes" },
    ratedRounds: `Last ${RATING_YEARS} years`,
  },

  list: {
    searchPlaceholder: "Course, programme or examiner, use ; for several",
    /** Fits a phone. */
    shortSearchPlaceholder: "Course, programme or examiner",
    search: "Search",
    examinerOf: (courseCount: number) => `Examiner of ${courses(courseCount)}`,
    examinerOfIn: (courseCount: number, academicYear: string) => `Examiner of ${courses(courseCount)} in ${academicYear}`,
    runsIn: (academicYear: string) => `Runs in the study period in ${academicYear}`,
    large: `${LARGE_COURSE_ATTEMPTS}+ attempts`,
    largeHint: `At least ${LARGE_COURSE_ATTEMPTS} attempts a year`,
    noMatch: "No courses match.",
    searchAll: "Search all courses",
    clearFilters: "Clear filters",
    clearSearch: "Clear search",
    ended: "Ended courses",
    columns: {
      name: "Course",
      programme: "Programme",
      attemptsPerYear: "Attempts",
      passRate: "Pass rate",
      averageGrade: "Grade",
      trend: "Trend",
      lastResult: "Last exam",
    },
  },

  course: {
    back: "Back",
    ended: "Ended",
    syllabus: "Course syllabus",
    noResults: "No results.",
    passRate: "Pass rate",
    averageGrade: "Average grade",
    attemptsPerYear: "Attempts per year",
    /** "185 seats in LP2 and 165 seats in LP3", or nothing without rounds. */
    seatsIn: (rounds: readonly { seats: number; periods: string }[]) =>
      f.list(rounds.map(({ seats, periods }) => `${counted(seats, "seat", "seats")} in ${periods}`)),
    latestExam: "Latest exam",
    allGrades: (attemptCount: number) => `Grades, all ${f.count(attemptCount)} attempts`,
    otherInstances: "Other instances",
    examiners: (academicYear: string) => `Examiners ${academicYear}`,
    examiner: (count: number): string => (f.isOne(count) ? "Examiner" : "Examiners"),
    programmeYears: (name: string, years: readonly number[]) =>
      `${name}, ${years.length > 1 ? "years" : "year"} ${f.list(years.map(String))}`,
    sittings: (count: number, from: string, to: string) => `${f.count(count)} sittings from ${f.day(from)} to ${f.day(to)}`,
    passed: (rate: number | null) => `${f.percent(rate)} passed`,
    previousSitting: "Previous exam",
    nextSitting: "Next exam",
    closeSitting: "Close",
  },

  papers: {
    title: "Old exams",
    /** Over the list of a course that also has mock exams, or has only those. */
    titleWithMocks: "Old exams and mock exams",
    mockTitle: "Mock exams",
    count: (value: number) => counted(value, "old exam", "old exams"),
    countShort: (value: number) => f.count(value),
    /** The switch between a course's exams, quizzes and mock exams. */
    kinds: { exam: "Exams", quiz: "Quizzes", mock: "Mock exams" },
    /** Names a mock by its number, as in "Mock exam 1, 2024". */
    mocks: { "mock-exam": "Mock exam", "mock-quiz": "Practice quiz" },
    mockNote: "Written for practice, so they have no results.",
    date: "Date",
    attempts: "Attempts",
    unknownDate: "Unknown date",
    exam: "Exam",
    solution: "Solutions",
    examWithSolution: "Exam with solutions",
    quiz: "Quiz",
    quizWithSolution: "Quiz with solutions",
    showAll: (count: number) => `Show all ${f.count(count)}`,
    needsLogin: "needs a login",
    loginNote: "Links with a lock need a login, and some only open for those who took the course.",
    /** Explains the mark under a column of the timeline. */
    mark: "Paper available",
    none: "No link to this exam",
  },

  planner: {
    findProgramme: "Find your programme to plan a year of courses.",
    searchPlaceholder: "Programme, such as Software Engineering or TKITE",
    /** Fits a phone. */
    shortSearchPlaceholder: "Programme, such as TKITE",
    searchProgrammes: "Search programmes",
    noProgrammeMatches: "No programme matches.",
    noCourses: "The course planner has no courses for this programme yet.",
    mastersYears: "Years 4 and 5:",
    prerequisites: "Prerequisites",
    prerequisitesOf: (code: string) => `Prerequisites of ${code}`,
    startYear: "Year you started the programme",
    started: (academicYear: string) => `Started ${academicYear}`,
    yearOfStudy: "Year of study",
    year: (number: number) => `Year ${number}`,
    changeMaster: "Change master",
    addMaster: "Add master",
    chooseStart: "When did you start the programme?",
    chooseStartHint: "The plan of the year you started decides your courses and when they run.",
    trackLabel: (kind: TrackKind) => TRACKS[kind].label,
    noTrack: (kind: TrackKind) => `No ${TRACKS[kind].one}`,
    chooseTrack: (kind: TrackKind) => `Which ${TRACKS[kind].one} do you follow?`,
    chooseTrackHint: (kind: TrackKind, plan: string) =>
      `${plan} has ${TRACKS[kind].many} with courses of their own. You can change it later.`,
    everyTrack: "Shows the courses of all of them",
    /** Marks a specialisation that the master's programme does not give the student's degree with. */
    withoutDegree: "Not for your degree",

    chooseMaster: "Choose your master's programme",
    mastersIntro: (count: number, programme: string) =>
      `${counted(count, "master's programme", "master's programmes")} complete ${programme} as years 4 and 5.`,
    trackCount: (kind: TrackKind, count: number) => counted(count, TRACKS[kind].one, TRACKS[kind].many),
    compulsoryCredits: (value: number) => `${credits(value)} compulsory`,
    /** Counts them when their credits are not known yet. */
    compulsoryCourses: (count: number) => counted(count, "compulsory course", "compulsory courses"),
    nothingCompulsory: "Nothing compulsory for all",
    electives: (count: number) => counted(count, "elective", "electives"),
    compulsoryLabel: "Compulsory:",
    courseList: "Course list",
    specialisations: (names: readonly string[]) => `Gives your degree only with the specialisation ${f.either(names)}`,
    mastersOnChalmers: "Master's programmes on chalmers.se",
    accreditationMatrix: "Accreditation matrix",
    mastersNotPublished: (year: string, shown: string) =>
      `Preliminary: Chalmers has not published the master's programmes of ${year} yet. These are the ones of ${shown}.`,
    upcomingMasters: (year: string, announced: string, shown: string) =>
      `Preliminary: Chalmers has not planned the master's programmes of ${year} yet.${announced === year ? "" : ` These are the ones of ${announced}.`} Courses keep their study periods from ${shown}, and new ones wait under ${NOT_SCHEDULED}.`,

    noCoursesThisYear: "The plan has no courses for this year.",
    yourYear: "Your year",
    inYourYear: (value: number, pending: number) =>
      `${credits(value)} in your year${pending > 0 ? `, and ${courses(pending)} with credits not known yet` : ""}`,
    clearPicks: "Clear my picks",
    picksCleared: "Picks cleared.",
    undoClear: "Undo",
    toChooseFrom: (count: number) => `${f.count(count)} to choose from`,
    allInYear: "Every course in this study period is already in your year.",
    noCoursesInPeriod: "The plan has no courses in this study period.",
    notScheduled: NOT_SCHEDULED,
    notScheduledHint: "New courses, without study periods or credits yet",
    inProgrammePlan: (name: string) => `${name} is part of the programme plan`,
    creditsNotKnown: "Credits not known yet",
    preliminary: "Preliminary",
    sameLectures: (name: string, compulsory: boolean) => `Same times: ${name}${compulsory ? " (compulsory)" : ""}`,
    exclusive: (name: string) => `Only one of this and ${name} counts towards the degree`,
    shareLectures: "Two of these share lecture times",
    roomFor: (value: number) => `Room for ${credits(value)}`,
    remove: (name: string) => `Remove ${name}`,
    /** `amount` is a number of courses or of credits. */
    pickAtLeast: (amount: string) => `Pick at least ${amount} of the marked courses.`,
    pickSome: "Compulsory electives. Chalmers has not said how many yet.",
    themes: THEMES,
    themeCredits: "Theme credits for the degree",
    courseForDegree: (code: string, offered: boolean) => `${code} for the degree${offered ? "" : ", not in this plan"}`,
    someOfMarked: (count: number) => `${count === 1 ? "One" : f.count(count)} of the marked courses for the degree`,
    oneOfDegree: "One of the courses the degree needs",
    oneOfPick: "One of the courses to pick from",
    creditsIn: (total: number, here: number, period: string) => `${credits(total)}, ${f.number(here)} in ${period}`,
    block: (block: string) => `block ${block}`,
    seats: (value: number) => counted(value, "seat", "seats"),
    inOtherYear: (name: string, year: number) => `${name} is in year ${year}`,
    removeFromYear: (name: string) => `Remove ${name} from your year`,
    addToYear: (name: string) => `Add ${name} to your year`,
    runs: (periods: string) => `Runs ${periods}`,
    /** Where a course is picked in another year. A course whose study periods are not known yet is only in the year. */
    elsewhereInYear: (year: number, inPeriods: readonly StudyPeriod[]) =>
      `In year ${year}${inPeriods.length > 0 ? ` in ${formatPeriods(inPeriods)}` : ""}.`,
    elsewhereInThisYear: (periods: string) => `In your year in ${periods}. Adding it here moves it.`,

    admission: {
      requires: "Requires:",
      atLeastShort: (count: number) => `${f.count(count)} of`,
      guideShort: (academicYear: string) => `Eligibility guide ${academicYear}`,
      /** The guide is for an earlier year than the one the student's master's programme starts in. */
      guideEarlier: (year: string) => `The guide for ${year} comes out in October the year before and can differ from this one.`,
      corrected: (guide: string, corrected: string) =>
        `The guide writes “${guide}”, which must be a typo. The planner reads it as “${corrected}”.`,
      courseIn: (code: string, years: readonly { year: number; periods: readonly string[] }[]) =>
        `${code} in ${years.map(({ year, periods }) => `year ${year} ${periods.join(", ")}`).join(" and ")}`,
      whenInPlans: (years: readonly { year: number; periods: readonly string[] }[]) =>
        years.map(({ year, periods }) => `Year ${year} ${periods.join(", ")}`).join(" · "),
      offeredIn: (places: readonly string[]) => `In your plans: ${places.join(" · ")}`,
      /** Where the plans of years 1 to 3 have a course a requirement names, but only after the application. */
      onlyLateShort: (places: readonly string[]) => `Only after the April deadline: ${places.join(" · ")}`,
      outside: "Outside your plans",
      outsideHint: "You can take these courses on top of your plan, or ask admissions whether a course you take is enough.",
      runsIn: (code: string, periods: string) => `${code} runs in ${periods} this year`,
      notThisYear: (code: string) => `${code} does not run this year`,
      late: (code: string, periods: string) => `${code} in ${periods} of year 3 ends after the April deadline.`,
      recommended: (names: readonly string[]) => `Recommended: ${f.list(names)}`,
      either: (items: readonly string[]) => f.either(items),
      all: (items: readonly string[]) => f.list(items),
      someOf: (count: number, items: readonly string[]) => `${f.count(count)} of ${items.join("; ")}`,
      summary: {
        regulations: "Admission: subjects and credits, as the prerequisites say",
        words: "Admission: see Chalmers' eligibility guide",
      },
      rule: {
        course: (label: string, master: string) => `${label} for admission to ${master}`,
        oneOf: (master: string) => `One of the marked courses for admission to ${master}`,
        someOf: (count: number, master: string) => `${f.count(count)} of the marked courses for admission to ${master}`,
        alternatives: (master: string) => `The marked courses of one of the guide's alternatives, for admission to ${master}`,
      },
      mark: (master: string) => `One of the courses for admission to ${master}`,
    },
  },

  wrapped: {
    title: (year: number) => `Chalmers wrapped ${year}: the exam`,
    /** The link on the course list. */
    entry: "The last exam of the year is about the year's exams",
    footer: (year: number) => `Wrapped ${year}`,
    tagline: "Like Spotify Wrapped, but you get a grade",
    papers: { regular: "Exam", reExam: "Re-exam" },
    subject: (year: number) => `Chalmers ${year}`,

    time: "Time",
    minutes: "4 minutes",
    aids: "Permitted aids",
    gutFeeling: "Gut feeling",
    limits: "Grade limits",
    limitsValue: `${inPoints(GRADE_LIMITS["3"])}\u00a0for\u00a0a\u00a03, ${inPoints(GRADE_LIMITS["4"])}\u00a0for\u00a0a\u00a04, ${inPoints(GRADE_LIMITS["5"])}\u00a0for\u00a0a\u00a05`,
    basis: "Based on",
    basisValue: (results: number, through: string) => `${f.count(results)} exam results, through ${f.dayInYear(through)}`,
    programme: "Programme",
    allOfChalmers: "All of Chalmers",
    programmeHint: "Question 4 compares the programme's own courses.",
    /** Two real rules of Chalmers' exam halls, before a link to them. */
    rules: "Red pens and nuts are not allowed, as per",
    rulesLink: "Chalmers' rules",
    rulesUrl: "https://www.chalmers.se/en/education/your-studies/examinations-and-other-summative-assessments/on-examination-day/",
    disclaimer: "Made by U345. Neither Chalmers nor Spotify has anything to do with it.",
    start: "Start writing",
    senderGot: (points: number) => `Whoever sent you the link got ${points} of ${MAX_POINTS} points.`,

    question: (number: number) => `Question ${number}`,
    /** Heads the cover's table of points per question. */
    questionLabel: "Question",
    pointsLabel: "Points",
    points: inPoints,
    pointsOf: (value: number, of: number) => `${value} of ${of} points`,
    total: "Total",
    grade: "Grade",
    handIn: "Hand in",
    next: "Next question",
    finish: "See the grade",
    seeCourse: (code: string) => `${code} on U345`,
    seePaper: "The exam is there too, if you want to try it.",

    hall: {
      askPassed: (seats: number, date: string) =>
        `${f.count(seats)} students sat it on ${f.dayInYear(date)}. How many passed? Drag across the seats.`,
      askFives: (seats: number, date: string) =>
        `${f.count(seats)} students sat it on ${f.dayInYear(date)}. How many got a 5? Drag across the seats.`,
      front: "Front of the hall",
      passed: (value: number) => `${f.count(value)} passed`,
      gotFives: (value: number) => `${f.count(value)} got a 5`,
      toughest: (passes: number, fives: number, large: number, year: number) =>
        `${f.count(passes)} passed${fives > 0 ? `, ${fives === 1 ? "one" : f.count(fives)} of them with a 5` : ""}. No other course's exam with ${large} results or more went this badly in ${year}.`,
      kindest: (fives: number, seats: number, fails: number, large: number) =>
        `${f.count(fives)} of ${f.count(seats)} got a 5, and ${fails === 0 ? "nobody" : f.count(fails)} failed. No other course's exam with ${large} results or more had as large a share of 5s.`,
    },

    days: {
      calendar: (year: number) => `Calendar of ${year}`,
      busiest: "The busiest exam day",
      askBusiest: (year: number) => `On which day of ${year} did the most people sit an exam? Pick a day.`,
      worst: "The worst exam day",
      askWorst: (large: number) => `On which day did it go the worst? Only days with ${large} results or more count.`,
      busiestAnswer: (date: string, results: number, exams: number) =>
        `${f.weekday(date)}: ${f.count(results)} results from ${f.count(exams)} exams.`,
      worstAnswer: (date: string, passRate: number, results: number) =>
        `${f.weekday(date)}: ${f.percent(passRate)} of ${f.count(results)} passed.${date.endsWith("-01-05") ? " Happy new year." : ""}`,
      explore: "Drag across the calendar to see the other days.",
      noExams: (date: string) => `${f.weekday(date)}: no exams`,
      /** A day after the last one with results. */
      noResultsYet: (date: string) => `${f.weekday(date)}: no results yet`,
      day: (date: string, results: number, exams: number) =>
        `${f.weekday(date)}: ${counted(results, "result", "results")} from ${counted(exams, "exam", "exams")}`,
      passed: (rate: number) => `${f.percent(rate)} passed`,
      largest: (course: string) => `Largest: ${course}`,
    },

    split: {
      ask: (seats: number, date: string) =>
        `${f.count(seats)} students sat it on ${f.dayInYear(date)}. How did the grades turn out? Drag the bars.`,
      grade: (grade: ExamGrade) => `Number who got ${grade}`,
      youSaid: (value: number) => `you: ${f.count(value)}`,
      splitAnswer: (fails: number, between: number, fives: number) =>
        `${f.count(fails)} failed and ${f.count(fives)} got a 5. In between: ${f.count(between)}.`,
      withoutThrees: (fails: number, threes: number, fours: number, fives: number) =>
        `${f.count(fives)} got a 5, ${f.count(fours)} got a 4 and ${f.count(fails)} failed. ${threes === 1 ? "Exactly one person" : f.count(threes)} got a 3.`,
    },

    duels: {
      title: "Which was worse?",
      ask: (year: number) => `Which course had the larger share of fails in ${year}?`,
      compulsoryOn: (programme: string) => `Compulsory courses on ${programme}.`,
      failed: (rate: number) => `${f.percent(rate)} failed`,
      askSizes: (year: number) => `Which was more common in ${year}?`,
      largeExam: (large: number) => `An exam with ${large} results or more`,
      singleExam: "An exam with a single result",
      exams: (value: number) => counted(value, "exam", "exams"),
      sizesAnswer: (single: number, passed: number) =>
        `${f.count(single)} exams had a single result. ${f.count(passed)} of those were a pass.`,
      askMonths: "Which month had more exams?",
      monthsAnswer: (perAugustExam: number, perJanuaryExam: number) =>
        `An August exam had ${f.count(Math.round(perAugustExam))} results on average. One in January had ${f.count(Math.round(perJanuaryExam))}.`,
    },

    curve: {
      years: (from: string) => `Share of passes since ${from}`,
      askYears: (from: string, rate: number) => `In ${from}, ${f.percent(rate)} of all exam attempts were a pass. Draw what happened next.`,
      months: (year: number) => `Share of passes, month by month in ${year}`,
      askMonths: (from: string, rate: number) =>
        `In ${f.monthInYear(from)}, ${f.percent(rate)} of all exam attempts were a pass. Draw the rest of the year.`,
      yearsAnswer: (low: number, high: number, best: string) =>
        `Between ${f.percent(low)} and ${f.percent(high)}, every single year. The peak is ${best}. That is all that happens.`,
      /** `areReExams` when both months have re-exam periods. */
      monthsAnswer: (dips: readonly { at: string; rate: number }[], areReExams: boolean) =>
        `The dips are ${f.list(dips.map(({ at, rate }) => `${f.monthInYear(at)} (${f.percent(rate)})`))}${areReExams ? ", when the re-exams are" : ""}.`,
      /** The current year up to the month of `through`. */
      yearSoFar: (year: string, through: string) => `${year}, to ${f.monthInYear(through)}`,
      point: (at: string, rate: number, drawn: number) => `${at}: ${f.percent(rate)}. You drew ${f.percent(drawn)}.`,
    },

    result: {
      /** Points out the visitor's grade among the year's. */
      you: "You",
      /** `share` of the year's results had the same grade. */
      sameGrade: {
        U: (share: number) => `A fail. So were ${f.percent(share)} of the year's exam results.`,
        "3": (share: number) => `A pass is a pass. ${f.percent(share)} of the year's exam results were a 3 too.`,
        "4": (share: number) => `A 4, like ${f.percent(share)} of the year's exam results.`,
        "5": (share: number) => `A 5. ${f.percent(share)} of the year's exam results were.`,
      } satisfies Record<ExamGrade, (share: number) => string>,
      nearMiss: (grade: ExamGrade) => `One point short of a ${grade}. Appeals go to the examiner, which is a script.`,
      time: (seconds: number) => `Handed in after ${f.duration(seconds)}. In a real exam you have to stay for the first hour.`,
      sender: (theirs: number, yours: number) => `Whoever sent you the link got ${inPoints(theirs)}. You got ${inPoints(yours)}.`,
      both: (regular: number, reExam: number, grade: ExamGrade) =>
        `The exam gave you ${inPoints(regular)} and the re-exam ${inPoints(reExam)}. The higher grade counts, as it does at Chalmers: ${grade}.`,
      retake: { U: "Sit the re-exam", "3": "Retake for a higher grade", "4": "Retake for a higher grade", "5": "Sit the re-exam anyway" },
      retakeHint: {
        U: (augustRate: number) => `Five new questions. In August, ${f.percent(augustRate)} of attempts were a pass.`,
        "3": () => "Five new questions. You keep the higher grade.",
        "4": () => "Five new questions. You keep the higher grade.",
        "5": () => "Five new questions, and nothing to gain.",
      } satisfies Record<ExamGrade, (augustRate: number) => string>,
      share: "Share the result",
      copied: "Copied",
      /** Above a field with the link, when the browser would neither share nor copy it. */
      copyByHand: "Your browser would not copy the link. Here it is:",
      restart: "Start over with an empty exam",
      shareText: (grade: ExamGrade, points: number, year: number) =>
        `${grade === "U" ? "I failed" : `I got a ${grade} on`} the exam about Chalmers ${year}, with ${points} of ${MAX_POINTS} points.`,
    },
  },
};

export type Messages = typeof en;
