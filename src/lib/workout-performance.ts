import { exerciseIdentity } from './exercise-prescription';
import { exerciseKey, type ExerciseEntry, type PreviousExercise } from './exercise-logging';
import { convertWeight, progressionAmounts, RECORDS, type Prescription } from './training';

export const workingSets = (entry: ExerciseEntry) => entry.sets.filter(s => s.set_type !== 'warmup');
export function setBaseline(rule: Prescription, entries: ExerciseEntry[]) {
  if (RECORDS[rule.record_key].kind === 'time') return null;
  const entry = entries.find(e => exerciseKey(e.label) === exerciseKey(rule.label));
  if (!entry) return null;
  const eligible = workingSets(entry).filter(s => s.completed && s.reps != null && s.reps >= rule.reps && s.weight != null && s.weight > 0);
  if (!eligible.length) return null;
  return { value: Number(Math.max(...eligible.map(s => convertWeight(s.weight!, entry.unit, rule.unit))).toFixed(4)), count: eligible.length, complete: eligible.length >= rule.sets };
}
export function historySummary(previous: PreviousExercise) {
  const sets = workingSets(previous.entry).filter(s => s.completed && s.reps != null && s.weight != null);
  if (sets.length) return sets.map(s => `${s.weight} ${previous.entry.unit} × ${s.reps}`).join(', ');
  if (previous.entry.duration_seconds) return `${previous.entry.duration_seconds} seconds${previous.entry.distance ? ` / ${previous.entry.distance} ${previous.entry.distance_unit}` : ''}`;
  if (previous.entry.distance) return `${previous.entry.distance} ${previous.entry.distance_unit}`;
  return 'No completed working sets recorded';
}
export function feedbackGuidance(rule: Prescription) {
  if (rule.strategy !== 'previous') return { hard: 'Keep the prescribed PR percentage.', comfortable: 'Keep the prescribed PR percentage.', missed: 'Adjust manually; the program percentage stays fixed.' };
  const a = progressionAmounts(rule), unit = a.mode === 'percentage' ? '%' : ` ${rule.unit}`;
  return { hard: `Standard increase: +${a.hard}${unit}, subject to rounding.`, comfortable: `Larger increase: +${a.comfortable}${unit}, subject to rounding.`, missed: 'Repeat the logged load or adjust manually.' };
}

// Callers supply only this user's current enrollment/run results. Find the
// nearest earlier scheduled matching exercise, rather than another program or
// a future day that happened to be logged more recently.
export function previousProgramPerformance(sessions: { id: string; week_number: number; day_number: number }[], results: { id: string; session_id: string; completed_at: string; exercise_entries?: ExerciseEntry[] }[], currentSessionId: string): PreviousExercise[] {
  const index = sessions.findIndex(s => s.id === currentSessionId);
  if (index < 0) return [];
  const seen = new Set<string>(), history: PreviousExercise[] = [];
  for (const session of sessions.slice(0, index).reverse()) {
    const result = results.find(r => r.session_id === session.id);
    if (!result) continue;
    for (const entry of result.exercise_entries || []) {
      const key = exerciseIdentity(entry.label);
      if (!key || seen.has(key) || (!workingSets(entry).some(s => s.completed) && !entry.duration_seconds && !entry.distance)) continue;
      history.push({ label_key: key, entry, completed_at: result.completed_at, source: `Week ${session.week_number}, day ${session.day_number}` });
      seen.add(key);
    }
  }
  return history;
}
