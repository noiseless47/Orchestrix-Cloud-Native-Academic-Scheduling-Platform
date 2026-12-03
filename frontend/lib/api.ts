import axios from "./axiosInstance";
import type { AuthSession, Routine, RoutineGenerationInput, ScheduleQuery, Section, SectionInput, Subject, SubjectInput, Teacher, TeacherInput } from "./types";

// Authentication
export const getAuthSession = async () => (await axios.get<AuthSession>("/auth/session")).data;
export const logout = async () => axios.post("/auth/logout");

// Health
export const getHealth = async () => (await axios.get("/health")).data;

// Teachers
export const getTeachers = async () => (await axios.get<Teacher[]>("/teachers")).data;
export const createTeacher = async (payload: TeacherInput) => (await axios.post<Teacher>("/teachers", payload)).data;
export const updateTeacher = async (id: string, payload: Partial<TeacherInput>) => (await axios.put<Teacher>(`/teachers/${id}`, payload)).data;
export const deleteTeacher = async (id: string) => (await axios.delete(`/teachers/${id}`)).data;

// Subjects
export const getSubjects = async (params?: ScheduleQuery) => (await axios.get<Subject[]>("/subjects", { params })).data;
export const createSubject = async (payload: SubjectInput) => (await axios.post<Subject>("/subjects", payload)).data;

// Sections
export const getSections = async () => (await axios.get<Section[]>("/sections")).data;
export const createSection = async (payload: SectionInput) => (await axios.post<Section[]>("/sections", payload)).data;

// Schedule
export const generateSchedule = async (payload: RoutineGenerationInput) => (await axios.post<Routine>("/routines", payload)).data;
export const getSchedule = async (params?: ScheduleQuery) => (await axios.get<Routine>("/routines", { params })).data;
export const getSchedules = async () => (await axios.get<Routine[]>("/routines", { params: { all: true } })).data;
export const moveScheduleSlot = async (
  id: string,
  payload: { sectionName: string; fromDay: string; fromPeriod: number; toDay: string; toPeriod: number },
) => (await axios.patch(`/routines/${id}/slot`, payload)).data;
export const swapScheduleSlots = async (
  id: string,
  payload: {
    first: { sectionName: string; day: string; period: number };
    second: { sectionName: string; day: string; period: number };
  },
) => (await axios.post(`/routines/${id}/swaps`, payload)).data;
