"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { moveScheduleSlot, swapScheduleSlots } from "@/lib/api";
import { getSchedules } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { PageHeader } from "@/components/common/PageHeader";
import { useToast } from "@/hooks/useToast";
import { DAYS } from "@/lib/helpers";
import type { Routine } from "@/lib/types";
import { EmptyState } from "@/components/common/EmptyState";

type Location = { sectionName: string; day: string; period: number };
const EMPTY_ROUTINE_SECTIONS: Routine["sections"] = [];

function errorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function EditSchedulePage() {
  const routinesQuery = useQuery<Routine[]>({ queryKey: ["schedules", "all"], queryFn: getSchedules });
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [routineId, setRoutineId] = useState("");
  const routines = routinesQuery.data ?? [];
  const routine = routines.find((item) => item._id === routineId) ?? routines[0];
  const sections = routine?.sections ?? EMPTY_ROUTINE_SECTIONS;
  const [sectionName, setSectionName] = useState("");
  const [source, setSource] = useState<Location | null>(null);
  const [swapTarget, setSwapTarget] = useState<Location | null>(null);
  const [busy, setBusy] = useState(false);
  const periods = routine?.periodsPerDay ?? 6;

  const currentSection = useMemo(
    () => sections.find((section) => section.name === (sectionName || sections[0]?.name)),
    [sections, sectionName],
  );

  const selectLocation = (day: string, period: number) => {
    if (!currentSection) return;
    const location = { sectionName: currentSection.name, day, period };
    if (!source) {
      if (!currentSection?.timetable?.[day]?.[period]) {
        toast("Select a filled class slot as the source.", "error");
        return;
      }
      setSource(location);
      toast("Source selected. Choose an occupied class to swap or an empty class to move.");
      return;
    }
    if (source.sectionName === location.sectionName && source.day === location.day && source.period === location.period) {
      setSource(null);
      setSwapTarget(null);
      return;
    }
    setSwapTarget(location);
  };

  const moveSource = async (target: Location) => {
    if (!source || !routine?._id) return;
    setBusy(true);
    try {
      await moveScheduleSlot(routine._id, {
        sectionName: source.sectionName,
        fromDay: source.day,
        fromPeriod: source.period,
        toDay: target.day,
        toPeriod: target.period,
      });
      await Promise.all([routinesQuery.refetch(), queryClient.invalidateQueries({ queryKey: ["schedule"] })]);
      toast("Class moved successfully.");
      setSource(null);
      setSwapTarget(null);
    } catch (error: unknown) {
      toast(errorMessage(error, "The move could not be applied."), "error");
    } finally {
      setBusy(false);
    }
  };

  const swapSources = async () => {
    if (!source || !swapTarget || !routine?._id) return;
    setBusy(true);
    try {
      await swapScheduleSlots(routine._id, { first: source, second: swapTarget });
      await Promise.all([routinesQuery.refetch(), queryClient.invalidateQueries({ queryKey: ["schedule"] })]);
      toast("Classes swapped successfully.");
      setSource(null);
      setSwapTarget(null);
    } catch (error: unknown) {
      toast(errorMessage(error, "The swap could not be applied."), "error");
    } finally {
      setBusy(false);
    }
  };

  if (routinesQuery.isLoading) return <div className="page-heading"><h1>Loading schedule editor...</h1></div>;
  if (routinesQuery.isError) return <EmptyState title="Could not load schedules" description="Your schedules could not be loaded. Try again."><Button variant="secondary" onClick={() => routinesQuery.refetch()}>Retry</Button></EmptyState>;
  if (!routine) return <EmptyState title="No schedule to edit" description="Generate a routine first." />;
  if (!sections.length || !currentSection) return <EmptyState title="No editable sections" description="This routine does not contain any sections to edit." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Edit schedule" description="Move or swap classes with conflict-safe validation." />
      <div className="rounded-md border bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Department, year, semester, and batch" value={routine._id} onChange={(event) => {
            setRoutineId(event.target.value);
            setSectionName("");
            setSource(null);
            setSwapTarget(null);
          }}>
            {routines.map((item) => <option key={item._id} value={item._id}>{item.department} · Year {item.year} · Semester {item.semester ?? "—"} · Batch {item.batchYear ?? "—"}</option>)}
          </Select>
          <Select
            label="Section"
            value={currentSection?.name ?? ""}
            onChange={(event) => {
              setSectionName(event.target.value);
              setSource(null);
              setSwapTarget(null);
            }}
          >
            {sections.map((section) => <option key={section.name} value={section.name}>{section.name}</option>)}
          </Select>
          {source && (
            <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm">
              Source: {source.day}, Period {source.period + 1}
            </div>
          )}
          {swapTarget && (
            <Button disabled={busy} onClick={swapSources}>Swap selected classes</Button>
          )}
        </div>

        <div className="overflow-auto rounded-md border">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="p-2 text-left">Day</th>
                {Array.from({ length: periods }, (_, period) => <th key={period} className="p-2 text-left">P{period + 1}</th>)}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((day) => (
                <tr key={day} className="border-t">
                  <td className="p-2 font-medium">{day}</td>
                  {Array.from({ length: periods }, (_, period) => {
                    const slot = currentSection?.timetable?.[day]?.[period];
                    const isSource = source?.day === day && source.period === period && source.sectionName === currentSection?.name;
                    const isTarget = swapTarget?.day === day && swapTarget.period === period && swapTarget.sectionName === currentSection?.name;
                    return (
                      <td key={period} className="p-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (source && !slot) {
                              moveSource({ sectionName: currentSection.name, day, period });
                            } else {
                              selectLocation(day, period);
                            }
                          }}
                          className={`min-h-16 w-full rounded-md border p-2 text-left ${isSource ? "border-green-700 bg-green-100" : isTarget ? "border-amber-500 bg-amber-50" : slot ? "bg-white" : "bg-gray-50"}`}
                        >
                          <span className="block font-medium">
                            {slot?.subjectCode || ((routine?.meta?.holidays?.[currentSection.name] || []).includes(day) ? "Holiday" : "")}
                          </span>
                          <span className="block text-xs text-gray-500">{slot?.subjectName || ""}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
