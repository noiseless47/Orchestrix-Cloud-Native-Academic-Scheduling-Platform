import test from "node:test";
import assert from "node:assert/strict";
import { validateSubjectIds } from "../src/services/teacherService.js";

const subjects = [
  { _id: "subject-ise", department: "ISE" },
  { _id: "subject-cs", department: "CS" },
];

test("accepts subject links in the teacher's department", () => {
  assert.deepEqual(validateSubjectIds("ISE", ["subject-ise"], subjects), ["subject-ise"]);
});

test("deduplicates repeated subject links", () => {
  assert.deepEqual(validateSubjectIds("ISE", ["subject-ise", "subject-ise"], subjects), ["subject-ise"]);
});

test("rejects missing or cross-department subjects", () => {
  assert.throws(() => validateSubjectIds("ISE", ["subject-cs"], subjects), { status: 400 });
  assert.throws(() => validateSubjectIds("ISE", ["missing"], subjects), { status: 400 });
});
