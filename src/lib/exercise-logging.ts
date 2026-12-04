export type ExerciseDefinition = {
  id: string;
  label: string;
  sets: number;
  reps: number | null;
  /** Display-only range resolved from the authored prescription. */
  rep_range?: string;
  instructions?: string;
  section?: string;
  superset?: string;
};
export type LoggedSet = {
  set_type?: "working" | "warmup";
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  completed: boolean;
};
export type ExerciseEntry = {
  id: string;
  label: string;
  unit: "lb" | "kg";
  sets: LoggedSet[];
  duration_seconds?: number | null;
  distance?: number | null;
  distance_unit?: "m" | "km" | "mi";
  notes?: string;
};
export type PreviousExercise = {
  label_key: string;
  entry: ExerciseEntry;
  completed_at: string;
  source: string;
};
export const exerciseKey = (label: string) =>
  label.trim().toLowerCase().replace(/\s+/g, " ");
export function validateDefinitions(value: unknown): ExerciseDefinition[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 100)
    throw new Error("Use at most 100 exercises per workout.");
  const ids = new Set<string>();
  return value.map((v) => {
    if (!v || typeof v !== "object") throw new Error("Invalid exercise.");
    const r = v as ExerciseDefinition;
    if (
      typeof r.id !== "string" ||
      !r.id.trim() ||
      r.id.length > 100 ||
      ids.has(r.id) ||
      typeof r.label !== "string" ||
      !r.label.trim() ||
      r.label.length > 100 ||
      !Number.isInteger(r.sets) ||
      r.sets < 1 ||
      r.sets > 50 ||
      (r.reps !== null &&
        (!Number.isInteger(r.reps) || r.reps < 0 || r.reps > 10000)) ||
      (r.instructions !== undefined &&
        (typeof r.instructions !== "string" || r.instructions.length > 1000))
    )
      throw new Error(
        "Check exercise names, unique IDs, sets (1–50), and reps (0–10000 or null).",
      );
    for (const key of ["section", "superset"] as const) {
      if (r[key] !== undefined && (typeof r[key] !== "string" || r[key]!.length > 100)) throw new Error("Section and superset names must be at most 100 characters.");
    }
    ids.add(r.id);
    return {
      id: r.id,
      label: r.label.trim(),
      sets: r.sets,
      reps: r.reps,
      instructions: r.instructions || "",
      ...(r.section ? { section: r.section.trim() } : {}),
      ...(r.superset ? { superset: r.superset.trim() } : {}),
    };
  });
}
export function entriesForSave(entries: ExerciseEntry[]): ExerciseEntry[] {
  return entries.filter(
    (e) =>
      e.label.trim() ||
      e.notes?.trim() ||
      e.duration_seconds != null ||
      e.distance != null ||
      e.sets.some(
        (s) =>
          s.reps != null || s.weight != null || s.rpe != null || s.completed,
      ),
  );
}
export function validateEntries(entries: ExerciseEntry[]) {
  if (
    entries.length > 100 ||
    entries.reduce((n, e) => n + e.sets.length, 0) > 500
  )
    return "Use at most 100 exercises and 500 total sets.";
  const keys = new Set<string>();
  for (const e of entries) {
    const key = exerciseKey(e.label);
    if (!key)
      return `Exercise ${entries.indexOf(e) + 1} needs a name. Name it or remove that exercise card.`;
    if (e.label.length > 100)
      return `Shorten the name for "${e.label.slice(0, 40)}" to 100 characters or fewer.`;
    if (keys.has(key))
      return `"${e.label.trim()}" appears more than once. Add sets to the existing exercise card, or remove the duplicate card.`;
    if (!["lb", "kg"].includes(e.unit))
      return `Choose lb or kg for ${e.label}.`;
    if (!e.sets.length || e.sets.length > 50)
      return `${e.label} needs 1–50 set rows. Use + Set within its exercise card.`;
    if ((e.notes?.length || 0) > 1000)
      return `Shorten the notes for ${e.label} to 1000 characters or fewer.`;
    keys.add(key);
    for (const s of e.sets)
      if (
        (s.set_type !== undefined && !["working", "warmup"].includes(s.set_type)) ||
        (s.reps !== null &&
          (!Number.isInteger(s.reps) || s.reps < 0 || s.reps > 10000)) ||
        (s.weight !== null &&
          (!Number.isFinite(s.weight) ||
            s.weight < 0 ||
            s.weight >= 1000000)) ||
        (s.rpe !== null && (!Number.isFinite(s.rpe) || s.rpe < 1 || s.rpe > 10))
      )
        return `Check reps, weight, and RPE (1–10) for ${e.label}.`;
    if (
      (e.duration_seconds != null &&
        (!Number.isInteger(e.duration_seconds) ||
          e.duration_seconds <= 0 ||
          e.duration_seconds >= 1000000)) ||
      (e.distance != null &&
        (!Number.isFinite(e.distance) ||
          e.distance <= 0 ||
          e.distance >= 1000000))
    )
      return `Check time and distance for ${e.label}.`;
  }
  return null;
}
// Preserve ranges, distances, durations, tempo and effort cues as written. Only
// an unambiguous fixed rep count may seed the editable actual-reps field.
export function fixedRepsFromText(text: string): number | null {
  const volume = text.match(/\b\d+\s*[x×]\s*(\d+)(.*)/i)
  if (!volume) return null
  if (/^\s*(?:(?:[-–\u2014]|to|\/|,)\s*\d|:|[\"′″']|(?:m|km|mi|met(?:er|re)s?|s|sec(?:ond)?s?|min(?:ute)?s?)\b)/i.test(volume[2])) return null
  const reps = Number(volume[1])
  return Number.isInteger(reps) && reps > 0 && reps <= 10000 ? reps : null
}

// Conservative preparation for older text-only programs. Alternatives remain manual.
export function definitionsFromText(
  description: string | null | undefined,
): ExerciseDefinition[] {
  if (!description || /OPTION\s+[A-Z]\s*[\u2014–-]/i.test(description)) return [];
  const rows: ExerciseDefinition[] = [];
  for (const line of description.split(/\n|;\s*|(?<=[.!?])\s+(?=[A-Z])/)) {
    const row = line.match(/^\s*(?:(?:\d+\.|[A-Za-z]\d[.)]?)\s+)?(.+?)\s*(?:[–\u2014:-]\s*|\s+)(\d+\s*[×x]\s*\d+.*)$/);
    if (!row) continue;
    const label = row[1].trim();
    const sets = Number(row[2].match(/^\d+/)![0]);
    if (sets < 1 || sets > 50 || label.length > 100 || /^(?:complete|perform|repeat|do|use)\b/i.test(label)) continue;
    rows.push({
      id: `text-${rows.length + 1}`,
      label,
      sets,
      reps: fixedRepsFromText(row[2]),
      instructions: row[2].slice(0, 1000),
    });
  }
  if (new Set(rows.map((r) => exerciseKey(r.label))).size !== rows.length)
    return [];
  return rows;
}
