import { Teacher } from "../models/Teacher.js";
async function fetchSubjects() {
  const url = process.env.SUBJECTS_URL || "http://subjects:5101";
  const response = await fetch(`${url}/api/subjects`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Subject service returned ${response.status}`);
  return response.json();
}

export function validateSubjectIds(department, subjectIds, subjects) {
  const uniqueIds = [...new Set((subjectIds || []).map((id) => String(id)))];
  const validIds = new Set(subjects
    .filter((subject) => subject.department === department && uniqueIds.includes(String(subject._id)))
    .map((subject) => String(subject._id)));
  if (validIds.size !== uniqueIds.length) {
    const error = new Error("Every selected subject must exist in the teacher's department");
    error.status = 400;
    throw error;
  }
  return uniqueIds;
}

export const teacherService = {
  async createTeacher({ name, department, email, subjectIds, ...constraints }) {
    const validSubjectIds = validateSubjectIds(department, subjectIds, await fetchSubjects());
    return Teacher.create({ name, department, email, subjects: validSubjectIds, ...constraints });
  },

  async listTeachers(department) {
    const query = department ? { department } : {};
    const teachers = await Teacher.find(query).lean();
    const subjects = await fetchSubjects();
    const subjectMap = new Map(subjects.map((subject) => [String(subject._id), subject]));

    return teachers.map((teacher) => ({
      ...teacher,
      subjects: (teacher.subjects || [])
        .map((subjectId) => subjectMap.get(String(subjectId)))
        .filter(Boolean),
      // Kept for API compatibility; this workflow does not attach teachers to
      // sections or classes.
      assignedSubjects: [],
    }));
  },

  async updateTeacher(id, patch) {
    const teacher = await Teacher.findById(id);
    if (!teacher) return null;
    if (patch.subjects != null || patch.department != null) {
      const department = patch.department ?? teacher.department;
      const subjectIds = patch.subjects ?? teacher.subjects;
      patch.subjects = validateSubjectIds(department, subjectIds, await fetchSubjects());
    }
    return Teacher.findByIdAndUpdate(id, patch, { new: true });
  },

  async deleteTeacher(id) {
    return Teacher.findByIdAndDelete(id);
  },
};
