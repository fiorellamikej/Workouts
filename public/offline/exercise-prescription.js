import { exerciseKey, fixedRepsFromText } from './exercise-logging.js';
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function individualInstructions(label, context, labels) {
    const pattern = label.trim().split(/\s+/).map(escapeRegex).join('\\s+');
    const match = new RegExp(`(^|[^\\p{L}\\p{N}])(${pattern})(?=$|[^\\p{L}\\p{N}])`, 'iu').exec(context);
    if (!match)
        return '';
    const start = match.index + match[1].length;
    let end = context.length;
    for (const other of labels.filter(other => exerciseKey(other) !== exerciseKey(label))) {
        const nextPattern = other.trim().split(/\s+/).map(escapeRegex).join('\\s+');
        const next = new RegExp(`(^|[^\\p{L}\\p{N}])(${nextPattern})(?=$|[^\\p{L}\\p{N}])`, 'iu').exec(context.slice(start + label.length));
        if (next)
            end = Math.min(end, start + label.length + next.index);
    }
    return context.slice(start, end).replace(/[\s;.]+$/, '').trim();
}
export function resolveExercisePrescription(definition, rules, context, labels) {
    const rule = rules.find(r => r.id === definition.id || exerciseKey(r.label) === exerciseKey(definition.label));
    const specific = individualInstructions(definition.label, context, labels);
    const authored = definition.instructions?.trim() || '';
    const details = specific && authored && !specific.includes(authored) && !authored.includes(specific) ? `${specific}\n${authored}` : authored || specific;
    return {
        ...definition,
        sets: rule ? Math.min(50, rule.sets) : definition.sets,
        reps: rule?.reps ?? definition.reps ?? fixedRepsFromText(details),
        // If older imported data cannot be matched reliably, keep the section's
        // exact instructions within reach instead of manufacturing a prescription.
        instructions: details || context.trim(),
    };
}
export function prescribedSummary(definition) {
    return `${definition.sets} working sets${definition.reps != null ? ` × ${definition.reps} reps` : ' · follow the instructions below'}`;
}
export function newWorkingSet(reps = null) {
    return { set_type: 'working', reps, weight: null, rpe: null, completed: false };
}
export function createPrescribedEntry(definition, unit = 'lb') {
    return { id: definition.id, label: definition.label, unit, sets: Array.from({ length: definition.sets }, () => newWorkingSet(definition.reps)) };
}
export function warmupsFirst(sets) {
    return [...sets.filter(s => s.set_type === 'warmup'), ...sets.filter(s => s.set_type !== 'warmup')];
}
export function prependWarmup(sets) {
    return [{ ...newWorkingSet(), set_type: 'warmup' }, ...warmupsFirst(sets)];
}
export function restoreLegacyDefaults(entries, definitions) {
    return entries.map(entry => {
        const definition = definitions.find(d => d.id === entry.id || exerciseKey(d.label) === exerciseKey(entry.label));
        return { ...entry, sets: warmupsFirst(entry.sets).map(set => set.set_type !== 'warmup' && set.reps === null && set.weight === null && set.rpe === null && !set.completed && definition?.reps != null ? { ...set, reps: definition.reps } : set) };
    });
}
export { fixedRepsFromText } from './exercise-logging.js';
