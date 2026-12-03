"use client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useSubjects } from "@/hooks/useSubjects";
import { useState } from "react";
import type { TeacherInput } from "@/lib/types";

export default function TeacherForm({ onSubmit, isPending = false }: { onSubmit: (data: TeacherInput) => void; isPending?: boolean }) {
  const { list } = useSubjects();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("ISE");
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [subjectSelectionError, setSubjectSelectionError] = useState("");
  const [maxClassesPerDay, setMaxClassesPerDay] = useState("4");
  const [maxClassesPerWeek, setMaxClassesPerWeek] = useState("18");
  const [maxConsecutiveClasses, setMaxConsecutiveClasses] = useState("2");
  const [unavailablePeriods, setUnavailablePeriods] = useState<Record<string, string>>({});
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const departmentSubjects = (list.data ?? []).filter((subject) => subject.department === department);

  return (
    <form
      onSubmit={(e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (subjectIds.length === 0) {
          setSubjectSelectionError("Select at least one subject for this teacher.");
          return;
        }
        setSubjectSelectionError("");
        const availability = days
          .filter((day) => unavailablePeriods[day]?.trim())
          .map((day) => ({
            day,
            periodsUnavailable: unavailablePeriods[day]
              .split(",")
              .map((value) => Number(value.trim()))
              .filter((value) => Number.isInteger(value) && value >= 0),
          }));
        onSubmit({
          name,
          email: email || undefined,
          department,
          subjectIds,
          maxClassesPerDay: Number(maxClassesPerDay),
          maxClassesPerWeek: Number(maxClassesPerWeek),
          maxConsecutiveClasses: Number(maxConsecutiveClasses),
          availability,
        });
      }}
      className="space-y-4"
    >
      <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
      <Input label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <Input label="Department" value={department} onChange={(event) => {
        const nextDepartment = event.target.value;
        setDepartment(nextDepartment);
        setSubjectIds((current) => current.filter((id) => list.data?.some((subject) => subject._id === id && subject.department === nextDepartment)));
      }} required />
      <fieldset className="space-y-2 rounded-md border p-3" aria-describedby={subjectSelectionError ? "teacher-subject-error" : "teacher-subject-help"}>
        <legend className="px-1 text-sm font-medium">Subjects <span aria-hidden="true" className="text-red-700">*</span></legend>
        <p id="teacher-subject-help" className="text-xs text-gray-600">Select every subject this teacher can teach. Class and section assignment happens in the schedule workflow.</p>
        {list.isLoading ? <p className="text-sm text-gray-600" role="status">Loading subjects…</p> : departmentSubjects.length ? (
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {departmentSubjects.map((subject) => <label key={subject._id} className="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-gray-50">
              <input type="checkbox" checked={subjectIds.includes(subject._id)} onChange={(event) => {
                setSubjectIds((current) => event.target.checked ? [...current, subject._id] : current.filter((id) => id !== subject._id));
                setSubjectSelectionError("");
              }} />
              <span>{subject.subjectName} ({subject.subjectCode})</span>
            </label>)}
          </div>
        ) : <p className="text-sm text-gray-600">No subjects are available for {department}.</p>}
        {subjectSelectionError && <p id="teacher-subject-error" className="text-sm text-red-700" role="alert">{subjectSelectionError}</p>}
      </fieldset>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Input label="Max classes / day" type="number" min={1} max={24} value={maxClassesPerDay} onChange={(event) => setMaxClassesPerDay(event.target.value)} />
        <Input label="Max classes / week" type="number" min={1} max={168} value={maxClassesPerWeek} onChange={(event) => setMaxClassesPerWeek(event.target.value)} />
        <Input label="Max consecutive classes" type="number" min={1} max={24} value={maxConsecutiveClasses} onChange={(event) => setMaxConsecutiveClasses(event.target.value)} />
      </div>
      <fieldset className="rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">Unavailable periods</legend>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {days.map((day) => (
            <Input
              key={day}
              label={day}
              placeholder="e.g. 0,1,5"
              value={unavailablePeriods[day] ?? ""}
              onChange={(event) => setUnavailablePeriods((old) => ({ ...old, [day]: event.target.value }))}
            />
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save teacher"}</Button>
    </form>
  );
}
