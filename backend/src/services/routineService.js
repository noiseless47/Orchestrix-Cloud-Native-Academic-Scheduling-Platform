import { DEFAULT_PERIODS_PER_DAY } from "../utils/constants.js";
import { generateTimetable } from "../utils/scheduler.js";
import { Routine } from "../models/Routine.js";
import { TeacherAssignmentHistory } from "../models/TeacherAssignmentHistory.js";
import { DAYS } from "../utils/constants.js";

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Request failed: ${response.status} ${url}`);
  return response.json();
}

export function findTeacherConstraintViolation(routine, profiles) {
  const teacherLoads = new Map();
  const teacherDailyLoads = new Map();
  const teacherPeriods = new Map();
  const occupiedTeachers = new Map();
  const constraints = routine.constraints || {};

  for (const section of routine.sections) {
    for (const day of DAYS) {
      const slots = section.timetable[day] || [];
      const holidays = routine.meta?.holidays?.[section.name] || [];
      for (let period = 0; period < slots.length; period++) {
        const slot = slots[period];
        if (!slot?.teacherId) continue;
        if (holidays.includes(day)) return `A class would be scheduled on ${section.name}'s ${day} holiday`;

        const teacherId = String(slot.teacherId);
        const profile = profiles[teacherId];
        if (!profile) return `Teacher ${slot.teacherName || teacherId} could not be validated`;

        const unavailable = Array.isArray(profile.availability)
          ? profile.availability.find((rule) => rule.day === day)?.periodsUnavailable || []
          : profile.availability?.day === day ? profile.availability.periodsUnavailable || [] : [];
        if (unavailable.includes(period)) return `${profile.name} is unavailable on ${day}, period ${period + 1}`;

        const position = `${day}:${period}`;
        if (occupiedTeachers.get(position)?.has(teacherId)) return `${profile.name} would be assigned to two sections at the same time`;
        if (!occupiedTeachers.has(position)) occupiedTeachers.set(position, new Set());
        occupiedTeachers.get(position).add(teacherId);

        teacherLoads.set(teacherId, (teacherLoads.get(teacherId) || 0) + 1);
        const dayKey = `${teacherId}:${day}`;
        teacherDailyLoads.set(dayKey, (teacherDailyLoads.get(dayKey) || 0) + 1);
        if (!teacherPeriods.has(dayKey)) teacherPeriods.set(dayKey, new Set());
        teacherPeriods.get(dayKey).add(period);
      }
    }
  }

  for (const [teacherId, weeklyLoad] of teacherLoads) {
    const profile = profiles[teacherId];
    const dailyLimit = Number(constraints.periodsPerDayMaxTeacher ?? constraints.maxClassesPerDay ?? profile.maxClassesPerDay);
    const weeklyLimit = Number(constraints.maxClassesPerWeek ?? profile.maxClassesPerWeek);
    const consecutiveLimit = Number(constraints.maxConsecutiveClasses ?? profile.maxConsecutiveClasses);
    if (Number.isFinite(weeklyLimit) && weeklyLoad > weeklyLimit) return `${profile.name} would exceed the weekly class limit`;

    for (const day of DAYS) {
      const periods = teacherPeriods.get(`${teacherId}:${day}`);
      if (!periods?.size) continue;
      if (Number.isFinite(dailyLimit) && periods.size > dailyLimit) return `${profile.name} would exceed the daily class limit on ${day}`;
      let run = 0;
      for (let period = 0; period < routine.periodsPerDay; period++) {
        if (periods.has(period)) run++;
        else run = 0;
        if (Number.isFinite(consecutiveLimit) && run > consecutiveLimit) return `${profile.name} would exceed the consecutive class limit on ${day}`;
      }
      const dailyCount = teacherDailyLoads.get(`${teacherId}:${day}`) || 0;
      if (dailyCount !== periods.size) return `Could not validate ${profile.name}'s daily assignments`;
    }
  }
  return null;
}

export const routineService = {
  async generateRoutine({ department, year, semester, batchYear, periodsPerDay = DEFAULT_PERIODS_PER_DAY, sectionsInput, constraints = {} }) {
    let sections = sectionsInput;
    if (!sections || !Array.isArray(sections) || sections.length === 0) {
      const sectionsUrl = process.env.SECTIONS_URL || "http://sections:5103";
      const subjectsUrl = process.env.SUBJECTS_URL || "http://subjects:5101";
      const fromDb = await fetchJson(`${sectionsUrl}/api/sections?department=${encodeURIComponent(department)}&year=${year}${semester ? `&semester=${semester}` : ""}${batchYear ? `&batchYear=${batchYear}` : ""}`);
      const subjects = await fetchJson(`${subjectsUrl}/api/subjects?department=${encodeURIComponent(department)}`);
      const subjMap = new Map(subjects.map((s) => [String(s._id), s]));
      sections = fromDb.map((s) => ({
        name: s.name,
        holidays: s.holidays || [],
        subjects: s.subjects.map((sub) => ({
          subjectId: String(sub.subjectId),
          subjectName: subjMap.get(String(sub.subjectId))?.subjectName,
          subjectCode: subjMap.get(String(sub.subjectId))?.subjectCode,
          classesPerWeek: sub.classesPerWeek,
          teacherId: String(sub.teacherId),
        })),
      }));
    }

    // Ensure subject details present if input provided
    const missingSubjectIds = [];
    sections.forEach((sec) => {
      sec.subjects.forEach((s) => {
        if (!s.subjectName || !s.subjectCode) missingSubjectIds.push(s.subjectId);
      });
    });
    if (missingSubjectIds.length) {
      const uniq = [...new Set(missingSubjectIds)];
      const subjectsUrl = process.env.SUBJECTS_URL || "http://subjects:5101";
      const subjects = await fetchJson(`${subjectsUrl}/api/subjects`);
      const subjMap = new Map(subjects.map((s) => [String(s._id), s]));
      sections.forEach((sec) => {
        sec.subjects.forEach((s) => {
          if (!s.subjectName || !s.subjectCode) {
            const sub = subjMap.get(String(s.subjectId));
            if (sub) {
              s.subjectName = sub.subjectName;
              s.subjectCode = sub.subjectCode;
            }
          }
        });
      });
    }

    const teacherProfiles = await this.fetchTeacherProfiles(department);
    for (const section of sections) {
      for (const subject of section.subjects) {
        const profile = teacherProfiles[String(subject.teacherId)];
        if (!profile) {
          const error = new Error(`Teacher ${subject.teacherId} is not available in department ${department}`);
          error.status = 400;
          throw error;
        }
        if (!profile.subjectIds.includes(String(subject.subjectId))) {
          const error = new Error(`Teacher ${profile.name} is not assigned to subject ${subject.subjectName || subject.subjectId}`);
          error.status = 400;
          throw error;
        }
      }
    }

    const scheduled = generateTimetable({
      department,
      year,
      semester,
      batchYear,
      periodsPerDay,
      sections,
      constraints,
      teacherProfiles,
    });
    const meta = {
      periodsPerDay,
      days: DAYS,
      semester,
      batchYear,
      holidays: Object.fromEntries(sections.map((s) => [s.name, s.holidays || []]))
    };

    const routine = await Routine.findOneAndUpdate(
      { department, year, ...(semester != null ? { semester } : {}), ...(batchYear != null ? { batchYear } : {}) },
      {
        department,
        year,
        ...(semester != null ? { semester } : {}),
        ...(batchYear != null ? { batchYear } : {}),
        periodsPerDay,
        sections: scheduled.sections,
        unsatisfied: scheduled.unsatisfied,
        constraints,
        quality: scheduled.quality,
        meta,
      },
      { new: true, upsert: true }
    );

    // Keep one current assignment snapshot for each upserted routine.
    try {
      const docs = [];
      for (const sec of scheduled.sections) {
        for (const day of DAYS) {
          const arr = sec.timetable[day] || [];
          arr.forEach((slot, periodIndex) => {
            if (slot && slot.teacherId) {
              docs.push({
                teacherId: slot.teacherId,
                date: new Date(),
                day,
                periodIndex,
                sectionName: sec.name,
                routineId: routine._id,
              });
            }
          });
        }
      }
      await TeacherAssignmentHistory.deleteMany({ routineId: routine._id });
      if (docs.length) await TeacherAssignmentHistory.insertMany(docs);
    } catch (_) {
      // ignore history errors
    }

    return routine;
  },

  async getRoutine({ department, year, semester, batchYear }) {
    const filter = { department, year };
    if (semester != null) filter.semester = semester;
    if (batchYear != null) filter.batchYear = batchYear;
    const routine = await Routine.findOne(filter).lean();
    if (!routine) {
      const err = new Error("Routine not found");
      err.status = 404;
      throw err;
    }
    return routine;
  },

  async getRoutineById(id) {
    const routine = await Routine.findById(id);
    if (!routine) {
      const err = new Error("Routine not found");
      err.status = 404;
      throw err;
    }
    return routine;
  },

  async fetchTeacherProfiles(department) {
    const teachersUrl = process.env.TEACHERS_URL || "http://teachers:5102";
    let teachers;
    try {
      teachers = await fetchJson(`${teachersUrl}/api/teachers?department=${encodeURIComponent(department)}`);
    } catch (cause) {
      const error = new Error("Teacher service is unavailable; schedule generation was stopped to preserve teacher constraints", { cause });
      error.status = 503;
      throw error;
    }
    return Object.fromEntries(teachers.map((teacher) => [
      String(teacher._id),
      {
        name: teacher.name,
        subjectIds: (teacher.subjects || []).map((subject) => String(subject._id)),
        availability: teacher.availability,
        maxClassesPerDay: teacher.maxClassesPerDay,
        maxClassesPerWeek: teacher.maxClassesPerWeek,
        maxConsecutiveClasses: teacher.maxConsecutiveClasses,
      },
    ]));
  },

  async moveRoutineSlot({ id, sectionName, fromDay, fromPeriod, toDay, toPeriod }) {
    const routine = await this.getRoutineById(id);
    const section = routine.sections.find((item) => item.name === sectionName);
    if (!section) {
      const err = new Error("Section not found");
      err.status = 404;
      throw err;
    }

    const timetable = section.timetable;
    const source = timetable[fromDay]?.[fromPeriod];
    if (!source) {
      const err = new Error("No class exists in the source slot");
      err.status = 400;
      throw err;
    }
    if (fromDay === toDay && fromPeriod === toPeriod) return routine;
    if (!DAYS.includes(toDay) || toPeriod < 0 || toPeriod >= routine.periodsPerDay) {
      const err = new Error("Target slot is outside the timetable");
      err.status = 400;
      throw err;
    }

    const holidays = routine.meta?.holidays?.[sectionName] || [];
    if (holidays.includes(toDay)) {
      const err = new Error("Target day is a section holiday");
      err.status = 409;
      throw err;
    }
    if (timetable[toDay]?.[toPeriod]) {
      const err = new Error("Target slot is occupied. Use the swap operation instead.");
      err.status = 409;
      throw err;
    }

    const profiles = await this.fetchTeacherProfiles(routine.department);
    const target = timetable[toDay][toPeriod];
    timetable[fromDay][fromPeriod] = null;
    timetable[toDay][toPeriod] = { ...source, day: toDay, period: toPeriod };
    const violation = findTeacherConstraintViolation(routine, profiles);
    if (violation) {
      timetable[fromDay][fromPeriod] = source;
      timetable[toDay][toPeriod] = target;
      const err = new Error(violation);
      err.status = 409;
      throw err;
    }
    routine.markModified("sections");
    return routine.save();
  },

  async swapRoutineSlots({ id, first, second }) {
    const routine = await this.getRoutineById(id);
    const firstSection = routine.sections.find((item) => item.name === first.sectionName);
    const secondSection = routine.sections.find((item) => item.name === second.sectionName);
    if (!firstSection || !secondSection) {
      const err = new Error("A section was not found");
      err.status = 404;
      throw err;
    }
    if (!DAYS.includes(first.day) || !DAYS.includes(second.day)
      || first.period < 0 || second.period < 0
      || first.period >= routine.periodsPerDay || second.period >= routine.periodsPerDay) {
      const err = new Error("A swap location is outside the timetable");
      err.status = 400;
      throw err;
    }
    const firstSlot = firstSection.timetable[first.day]?.[first.period];
    const secondSlot = secondSection.timetable[second.day]?.[second.period];
    if (!firstSlot || !secondSlot) {
      const err = new Error("Both swap slots must contain a class");
      err.status = 400;
      throw err;
    }

    const profiles = await this.fetchTeacherProfiles(routine.department);
    firstSection.timetable[first.day][first.period] = { ...secondSlot, day: first.day, period: first.period };
    secondSection.timetable[second.day][second.period] = { ...firstSlot, day: second.day, period: second.period };
    const violation = findTeacherConstraintViolation(routine, profiles);
    if (violation) {
      firstSection.timetable[first.day][first.period] = firstSlot;
      secondSection.timetable[second.day][second.period] = secondSlot;
      const err = new Error(violation);
      err.status = 409;
      throw err;
    }
    routine.markModified("sections");
    return routine.save();
  }
};
