"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  exerciseKey,
  type ExerciseEntry,
  type ExerciseDefinition,
  type PreviousExercise,
} from "@/lib/exercise-logging";
import { ExerciseHelp } from "./ExerciseHelp";
import { timeText } from "@/lib/training";
import { workingSets } from "@/lib/workout-performance";
import { prescribedSummary, newWorkingSet, prependWarmup, warmupsFirst } from '@/lib/exercise-prescription';
export function ExerciseSetLogger({
  entries,
  onChange,
  excludeResultId,
  disabled = false,
  compact = false,
  collapsible = false,
  groupLabels = {},
  instructions = {},
  definitions = [],
  recommendations = {},
}: {
  entries: ExerciseEntry[];
  onChange: (entries: ExerciseEntry[]) => void;
  excludeResultId?: string;
  disabled?: boolean;
  compact?: boolean;
  collapsible?: boolean;
  groupLabels?: Record<string, string>;
  instructions?: Record<string, string>;
  definitions?: ExerciseDefinition[];
  recommendations?: Record<string, { text: string; basis: string } | undefined>;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [previous, setPrevious] = useState<PreviousExercise[]>([]);
  const [historyError, setHistoryError] = useState("");
  const names = JSON.stringify(
    entries.map((e) => e.label.trim()).filter(Boolean),
  );
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data, error } = await createClient().rpc(
        "previous_exercise_performance",
        { p_labels: JSON.parse(names), p_exclude: excludeResultId || null },
      );
      if (!cancelled) {
        setPrevious(data || []);
        setHistoryError(
          error
            ? "Previous results could not load. Your current entries are still editable."
            : "",
        );
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [names, excludeResultId]);
  const field =
    "w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-900 min-h-11 p-2 text-base";
  function patch(i: number, value: Partial<ExerciseEntry>) {
    onChange(entries.map((e, n) => (n === i ? { ...e, ...value } : e)));
  }
  return (
    <section className="space-y-4">
      {!compact && <div>
        <h3 className="font-semibold">Exercise log</h3>
        <p className="text-xs text-zinc-400">
          Use one card per exercise. Add each additional set with + Add set
          inside that card, including ramped loads. Blank values stay blank. Use
          the same exercise name to find previous performance. These entries
          can suggest a progression baseline when completed working sets meet the prescribed reps. Warm-up logging is optional.
        </p>
      </div>}
      {historyError && (
        <p role="status" className="text-xs text-amber-400">
          {historyError}
        </p>
      )}
      {entries.map((e, i) => {
        const definition = definitions.find(d => d.id === e.id || exerciseKey(d.label) === exerciseKey(e.label));
        const detail = definition?.instructions || instructions[e.id];
        const recommendation = recommendations[definition?.id || e.id];
        const orderedSets = warmupsFirst(e.sets);
        const isCollapsed = collapsible && !!collapsed[e.id];
        const last = previous.find((p) => p.label_key === exerciseKey(e.label));
        return (
          <fieldset
            disabled={disabled}
            key={e.id}
            className={`space-y-3 border border-zinc-700 p-4 ${groupLabels[e.id] ? "border-l-2 border-l-orange-500" : ""}`}
          >
            {!isCollapsed && groupLabels[e.id] && <p className="ss-label text-orange-300">{groupLabels[e.id]}</p>}
            {(compact || collapsible) && <div className="flex items-start justify-between gap-2"><h3 className="text-xl font-bold">{e.label || "New exercise"}</h3>{isCollapsed ? <button type="button" aria-expanded={false} aria-label={`Expand exercise: ${e.label}`} className="ss-secondary text-orange-300" onClick={() => setCollapsed(old => ({ ...old, [e.id]: false }))}>Expand exercise</button> : compact && <ExerciseHelp label={e.label} />}</div>}
            <div hidden={isCollapsed} className="space-y-3">
            {definition && <p className="text-sm font-semibold text-amber-200">Prescribed: {prescribedSummary(definition)}</p>}
            {definition?.reps != null && <p className="text-sm text-zinc-300">Working-set reps start at the prescribed target. Adjust to what you completed and check Done after each set.</p>}
            {detail && <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">{detail}</p>}
            {recommendation && <div className="border-l-2 border-orange-500 pl-3 text-sm"><p className="font-semibold text-orange-300">Suggested target: {recommendation.text}</p>{recommendation.basis && <p className="text-zinc-200">{recommendation.basis}</p>}</div>}
            <details open={compact ? undefined : true}><summary className={compact ? "cursor-pointer text-xs text-orange-300 min-h-11 py-3" : "hidden"}>Edit exercise / unit</summary>
            <div className="flex gap-2">
              <label className="flex-1 text-xs">
                Exercise
                <input
                  aria-label={`Exercise ${i + 1} name`}
                  className={field}
                  value={e.label}
                  maxLength={100}
                  onChange={(v) => patch(i, { label: v.target.value })}
                />
              </label>
              <label className="text-xs">
                Unit
                <select
                  className={field}
                  value={e.unit}
                  onChange={(v) =>
                    patch(i, { unit: v.target.value as "lb" | "kg" })
                  }
                >
                  <option value="lb">lb</option>
                  <option value="kg">kg</option>
                </select>
              </label>
              <button
                type="button"
                aria-label={`Remove ${e.label || "exercise"}`}
                className="text-sm text-red-400"
                onClick={() => onChange(entries.filter((_, n) => n !== i))}
              >
                Remove
              </button>
            </div>
            </details>
            {last ? (
              <div className="rounded-lg bg-orange-950/30 p-2 text-xs text-orange-200">
                <p>
                  Last time · {new Date(last.completed_at).toLocaleDateString()}{" "}
                  · {last.source}
                </p>
                {workingSets(last.entry).filter(s => s.completed).map((s, n) => (
                  <span className="mr-3 inline-block" key={n}>
                    Set {n + 1}: {s.reps ?? "N/A"} reps ·{" "}
                    {s.weight == null ? "N/A" : `${s.weight} ${last.entry.unit}`}{" "}
                    {s.rpe != null ? `· RPE ${s.rpe}` : ""}
                    {s.completed ? " ✓" : ""}
                  </span>
                ))}
                {last.entry.notes && <p>{last.entry.notes}</p>}
                {last.entry.duration_seconds && (
                  <p>{timeText(last.entry.duration_seconds)}</p>
                )}
                {last.entry.distance && (
                  <p>
                    {last.entry.distance} {last.entry.distance_unit}
                  </p>
                )}
              </div>
            ) : (
              e.label && (
                <p className="text-xs text-zinc-500">
                  No previous set log for this exercise yet.
                </p>
              )
            )}
            <div className="border-b border-zinc-700 pb-3"><p className="mb-2 text-sm text-zinc-200">Warm-up (optional)</p><button type="button" className="ss-secondary text-amber-200" disabled={e.sets.length >= 50} onClick={() => patch(i, { sets: prependWarmup(e.sets) })}>+ Add warm-up set</button></div>
            {orderedSets.map((s, n) => (
              <div
                key={n}
                className="grid grid-cols-[2.75rem_1fr_1fr_1fr_2rem] items-end gap-1 sm:gap-2"
              >
                <button type="button" className="min-h-11 rounded border border-zinc-600 text-sm text-amber-200" aria-pressed={s.set_type === 'warmup'} aria-label={`${e.label} row ${n + 1}: ${s.set_type === 'warmup' ? 'warm-up, change to working set' : 'working set, change to warm-up'}`} onClick={() => patch(i, { sets: warmupsFirst(orderedSets.map((t, j) => j === n ? { ...t, set_type: t.set_type === 'warmup' ? 'working' : 'warmup' } : t)) })}>{s.set_type === 'warmup' ? 'W' : orderedSets.slice(0, n + 1).filter(t => t.set_type !== 'warmup').length}</button>
                {(["reps", "weight", "rpe"] as const).map((k) => (
                  <label key={k} className="text-xs">
                    {k === "weight" ? e.unit : k === "rpe" ? "RPE" : "Reps"}
                    <input
                      aria-label={`${e.label} set ${n + 1} ${k}`}
                      type="number"
                      className={field}
                      min={k === "rpe" ? 1 : 0}
                      max={k === "rpe" ? 10 : k === "reps" ? 10000 : 999999}
                      step={k === "reps" ? 1 : "any"}
                      value={s[k] ?? ""}
                      onChange={(v) =>
                        patch(i, {
                          sets: orderedSets.map((t, j) =>
                            j === n
                              ? {
                                  ...t,
                                  [k]:
                                    v.target.value === ""
                                      ? null
                                      : Number(v.target.value),
                                }
                              : t,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
                <label className="pb-2 text-center text-xs">
                  Done
                  <input
                    aria-label={`${e.label} set ${n + 1} completed`}
                    type="checkbox"
                    className="mt-2 block h-5 w-5"
                    checked={s.completed}
                    onChange={(v) =>
                      patch(i, {
                        sets: orderedSets.map((t, j) =>
                          j === n ? { ...t, completed: v.target.checked } : t,
                        ),
                      })
                    }
                  />
                </label>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-orange-500/70 bg-orange-500/15 px-5 py-3 text-sm font-semibold text-orange-300 hover:bg-orange-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 disabled:opacity-40"
                disabled={e.sets.length >= 50}
                onClick={() =>
                  patch(i, {
                    sets: [
                      ...orderedSets,
                      newWorkingSet(definition?.reps ?? null),
                    ],
                  })
                }
              >
                + Add set
              </button>
              {e.sets.length > 1 && (
                <button
                  type="button"
                  className="min-h-11 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:text-white"
                  onClick={() => patch(i, { sets: orderedSets.slice(0, -1) })}
                >
                  Remove last set
                </button>
              )}
              {collapsible && <button type="button" aria-expanded={true} aria-label={`Collapse exercise: ${e.label}`} onClick={() => setCollapsed(old => ({ ...old, [e.id]: true }))} className="ml-auto inline-flex min-h-11 items-center justify-center border border-orange-500/70 bg-orange-500/15 px-5 py-3 text-sm font-semibold text-orange-300 hover:bg-orange-500/25">Collapse exercise</button>}
            </div>
            <details>
              <summary className="cursor-pointer text-xs text-zinc-400">
                Add time, distance, or exercise notes
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="text-xs">
                  Time (seconds)
                  <input
                    className={field}
                    type="number"
                    min={1}
                    step={1}
                    value={e.duration_seconds ?? ""}
                    onChange={(v) =>
                      patch(i, {
                        duration_seconds: v.target.value
                          ? Number(v.target.value)
                          : null,
                      })
                    }
                  />
                </label>
                <label className="text-xs">
                  Distance
                  <input
                    className={field}
                    type="number"
                    min={0}
                    step="any"
                    value={e.distance ?? ""}
                    onChange={(v) =>
                      patch(i, {
                        distance: v.target.value
                          ? Number(v.target.value)
                          : null,
                      })
                    }
                  />
                </label>
                <select
                  aria-label={`${e.label} distance unit`}
                  className={field}
                  value={e.distance_unit || "m"}
                  onChange={(v) =>
                    patch(i, {
                      distance_unit: v.target.value as "m" | "km" | "mi",
                    })
                  }
                >
                  <option value="m">Meters</option>
                  <option value="km">Kilometers</option>
                  <option value="mi">Miles</option>
                </select>
                <input
                  aria-label={`${e.label} notes`}
                  className={field}
                  placeholder="Exercise notes"
                  maxLength={1000}
                  value={e.notes || ""}
                  onChange={(v) => patch(i, { notes: v.target.value })}
                />
              </div>
            </details>

            </div>
          </fieldset>
        );
      })}
      <button
        type="button"
        disabled={disabled || entries.length >= 100}
        className="min-h-11 rounded-lg bg-zinc-800 px-4 py-3 text-sm font-medium disabled:opacity-40"
        onClick={() =>
          onChange([
            ...entries,
            {
              id: crypto.randomUUID(),
              label: "",
              unit: "lb",
              sets: [{ reps: null, weight: null, rpe: null, completed: false }],
            },
          ])
        }
      >
        + Add different exercise
      </button>
    </section>
  );
}
