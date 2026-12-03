import test from "node:test";
import assert from "node:assert/strict";
import { DAYS } from "../src/utils/constants.js";
import { findTeacherConstraintViolation } from "../src/services/routineService.js";

const section = (name, slots = {}) => ({
  name,
  timetable: Object.fromEntries(DAYS.map((day) => [
    day,
    Array.from({ length: 4 }, (_, period) => slots[`${day}:${period}`] ?? null),
  ])),
});

const slot = (teacherId, day, period) => ({ teacherId, day, period });
const routine = (sections, constraints = {}) => ({
  sections,
  periodsPerDay: 4,
  constraints,
  meta: { holidays: {} },
});

test("rejects simultaneous classes assigned to the same teacher", () => {
  const candidate = routine([
    section("A", { "Monday:0": slot("teacher-1", "Monday", 0) }),
    section("B", { "Monday:0": slot("teacher-1", "Monday", 0) }),
  ]);

  assert.match(findTeacherConstraintViolation(candidate, { "teacher-1": { name: "Teacher One" } }), /two sections/);
});

test("rejects moves that exceed a teacher's weekly workload", () => {
  const candidate = routine([
    section("A", {
      "Monday:0": slot("teacher-1", "Monday", 0),
      "Tuesday:0": slot("teacher-1", "Tuesday", 0),
    }),
  ], { maxClassesPerWeek: 1 });

  assert.match(findTeacherConstraintViolation(candidate, { "teacher-1": { name: "Teacher One" } }), /weekly class limit/);
});

test("rejects assignments during teacher unavailability", () => {
  const candidate = routine([
    section("A", { "Monday:2": slot("teacher-1", "Monday", 2) }),
  ]);
  const profiles = { "teacher-1": { name: "Teacher One", availability: [{ day: "Monday", periodsUnavailable: [2] }] } };

  assert.match(findTeacherConstraintViolation(candidate, profiles), /unavailable/);
});

test("accepts a schedule within teacher constraints", () => {
  const candidate = routine([
    section("A", { "Monday:0": slot("teacher-1", "Monday", 0) }),
    section("B", { "Monday:1": slot("teacher-1", "Monday", 1) }),
  ], { maxClassesPerDay: 2, maxClassesPerWeek: 4, maxConsecutiveClasses: 2 });

  assert.equal(findTeacherConstraintViolation(candidate, { "teacher-1": { name: "Teacher One" } }), null);
});
