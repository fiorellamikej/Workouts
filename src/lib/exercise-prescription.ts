import { exerciseKey, fixedRepsFromText, type ExerciseDefinition, type ExerciseEntry, type LoggedSet } from './exercise-logging'
import type { Prescription } from './training'

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const volumePattern = /\b\d+\s*[x×]\s*\d+(?:\s*[-–\u2014]\s*\d+)?/i
// The prescription appended to a display name may change between weeks. Keep
// the exercise/alternatives intact so different lifts are never conflated.
export function exerciseIdentity(label: string): string {
  return exerciseKey(label.replace(/\s+\d+\s*[x×]\s*\d+.*$/i, '').replace(/\s+\d+(?:\s*[-–\u2014]\s*\d+)?\s*(?:min(?:ute)?s?|sec(?:ond)?s?|km|mi|m)\b.*$/i, '')).replace(/[-–\u2014]/g, ' ').replace(/\s+/g, ' ')
}
function namePattern(label: string): string {
  return exerciseIdentity(label).split(/\s+/).map(escapeRegex).join('[\\s\\-–\\u2014]+')
}
export function individualInstructions(label: string, context: string, labels: string[]): string {
  const pattern = namePattern(label)
  if (!pattern) return ''
  const target = new RegExp(`(^|[^\\p{L}\\p{N}])(${pattern})(?=$|[^\\p{L}\\p{N}])`, 'iu')
  // A sentence/clause is a hard boundary even if another exercise is missing
  // from structured data. Never use the whole section as an exercise fallback.
  const clauses = context.split(/\n|;\s*|[.!?]\s+(?=[A-Z])/)
  for (const clause of clauses) {
    const match = target.exec(clause)
    if (!match) continue
    const start = match.index + match[1].length
    let end = clause.length
    for (const other of labels.filter(other => exerciseIdentity(other) !== exerciseIdentity(label))) {
      const otherPattern = namePattern(other)
      if (!otherPattern) continue
      const next = new RegExp(`(^|[^\\p{L}\\p{N}])(${otherPattern})(?=$|[^\\p{L}\\p{N}])`, 'iu').exec(clause.slice(start + match[2].length))
      if (next) end = Math.min(end, start + match[2].length + next.index)
    }
    // Keep a duration leading a conditioning description, e.g. Then 12-18 min
    // strength-endurance metcon. Ordinary lift descriptions start at the name.
    const from = /\b\d+(?:\s*[-–\u2014]\s*\d+)?\s*min/i.test(clause.slice(0, start)) ? 0 : start
    return clause.slice(from, end).replace(/[\s;.,]+$/, '').trim()
  }
  return ''
}
function repRange(text: string): string | undefined {
  return text.match(/\b\d+\s*[x×]\s*(\d+\s*[-–\u2014]\s*\d+)(?!\d)(?!\s*(?:min|sec|m\b|km\b|mi\b))/i)?.[1].replace(/\s+/g, '')
}
function displayInstructions(text: string): string {
  // Volume has its own prominent summary. Keep per-side, effort, rest and
  // conditioning details with this exercise instead of repeating the volume.
  return text.replace(new RegExp(`${volumePattern.source}(?:\\s*(?:reps?|sets?))?`, 'gi'), (volume, offset: number, original: string) => /^\s*(?:km|mi|m|s|sec(?:ond)?s?|min(?:ute)?s?)\b/i.test(original.slice(offset + volume.length)) ? volume : '').replace(/\s+/g, ' ').replace(/[\s;.,]+$/, '').trim()
}
export function resolveExercisePrescription(definition: ExerciseDefinition, rules: Prescription[], context: string, labels: string[]): ExerciseDefinition {
  const rule = rules.find(r => r.id === definition.id || exerciseKey(r.label) === exerciseKey(definition.label))
  const specific = individualInstructions(definition.label, context, labels)
  const authored = definition.instructions?.trim() || ''
  const ownAuthored = individualInstructions(definition.label, authored, labels)
  // Older imports sometimes repeat the entire section in every instructions
  // field. Use its matching clause; do not propagate unrelated exercises.
  const hasOtherExercises = labels.some(other => exerciseIdentity(other) !== exerciseIdentity(definition.label) && individualInstructions(other, authored, labels))
  const isolated = ownAuthored || (hasOtherExercises || authored === context.trim() ? '' : authored)
  const details = specific && isolated && !specific.includes(isolated) && !isolated.includes(specific) ? `${specific}\n${isolated}` : specific || isolated
  const range = repRange(specific) || repRange(ownAuthored) || repRange(definition.label) || repRange(isolated)
  return {
    ...definition,
    sets: rule ? Math.min(50, rule.sets) : definition.sets,
    reps: rule?.reps ?? (range || (!volumePattern.test(specific || definition.label) && /\b\d+(?:\s*[-–\u2014]\s*\d+)?\s*(?:min(?:ute)?s?|sec(?:ond)?s?)\b/i.test(specific || definition.label)) ? null : definition.reps ?? fixedRepsFromText(details)),
    rep_range: rule ? undefined : range,
    instructions: displayInstructions(details),
  }
}
export function prescribedSummary(definition: ExerciseDefinition): string {
  return `${definition.sets} working set${definition.sets === 1 ? '' : 's'}${definition.rep_range ? ` × ${definition.rep_range} reps` : definition.reps != null ? ` × ${definition.reps} reps` : ' · follow the instructions below'}`
}
export function newWorkingSet(reps: number | null = null): LoggedSet {
  return { set_type: 'working', reps, weight: null, rpe: null, completed: false }
}
export function createPrescribedEntry(definition: ExerciseDefinition, unit: 'lb' | 'kg' = 'lb'): ExerciseEntry {
  return { id: definition.id, label: definition.label, unit, sets: Array.from({ length: definition.sets }, () => newWorkingSet(definition.reps)) }
}
export function warmupsFirst(sets: LoggedSet[]): LoggedSet[] {
  return [...sets.filter(s => s.set_type === 'warmup'), ...sets.filter(s => s.set_type !== 'warmup')]
}
export function prependWarmup(sets: LoggedSet[]): LoggedSet[] {
  return [{ ...newWorkingSet(), set_type: 'warmup' }, ...warmupsFirst(sets)]
}
export function restoreLegacyDefaults(entries: ExerciseEntry[], definitions: ExerciseDefinition[]): ExerciseEntry[] {
  return entries.map(entry => {
    const definition = definitions.find(d => d.id === entry.id || exerciseKey(d.label) === exerciseKey(entry.label))
    return { ...entry, sets: warmupsFirst(entry.sets).map(set => set.set_type !== 'warmup' && set.reps === null && set.weight === null && set.rpe === null && !set.completed && definition?.reps != null ? { ...set, reps: definition.reps } : set) }
  })
}
export { fixedRepsFromText } from './exercise-logging'
