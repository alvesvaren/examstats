import { describe, expect, it } from "vitest";
import { courseDescription } from "./page-meta.ts";

describe("courseDescription", () => {
  it("counts the old exams of a course that has some", () => {
    expect(courseDescription({ paperCount: 71 })).toBe("Exam results, 71 old exams and course survey ratings for this Chalmers course.");
    expect(courseDescription({ paperCount: 1 })).toBe("Exam results, 1 old exam and course survey ratings for this Chalmers course.");
    expect(courseDescription({ paperCount: 0 })).toBe("Exam results and course survey ratings for this Chalmers course.");
  });
});
