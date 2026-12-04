import type { PreviousExercise } from '@/lib/exercise-logging';
import { timeText } from '@/lib/training';
import { workingSets } from '@/lib/workout-performance';
export function LastPerformance({ label, previous, scope }: { label: string; previous?: PreviousExercise; scope: string }) {
  const sets = previous ? workingSets(previous.entry).filter(s => s.completed) : [];
  return <section aria-label={`Last time: ${label}`} className="min-w-0 border border-orange-500/70 bg-orange-500/15 px-5 py-3 text-sm text-orange-300">
    <h4 className="font-semibold">Last time</h4>
    {previous && (sets.length || previous.entry.duration_seconds || previous.entry.distance) ? <><p className="mt-1 text-zinc-200">{previous.source} · {new Date(previous.completed_at).toLocaleDateString()}</p>
      {previous.entry.duration_seconds && <p className="mt-2 text-zinc-100">Time: {timeText(previous.entry.duration_seconds)}</p>}
      {previous.entry.distance && <p className="mt-2 text-zinc-100">Distance: {previous.entry.distance} {previous.entry.distance_unit}</p>}
      {!!sets.length && <table className="mt-3 w-full table-fixed text-left"><caption className="sr-only">Previous completed working sets for {label}; read only</caption><thead><tr>{['Set', 'Reps', 'Weight', 'RPE'].map(name => <th key={name} scope="col" className="pb-2 pr-2 font-semibold">{name}</th>)}</tr></thead><tbody>{sets.map((set, i) => <tr key={i} className="border-t border-orange-500/30 text-zinc-100"><th scope="row" className="py-2 pr-2 font-normal">{i + 1}</th><td className="py-2 pr-2">{set.reps ?? 'Not logged'}</td><td className="py-2 pr-2">{set.weight == null ? 'Not logged' : `${set.weight} ${previous.entry.unit}`}</td><td className="py-2">{set.rpe ?? 'Not logged'}</td></tr>)}</tbody></table>}
    </> : <p className="mt-1 text-zinc-200">No previous completed matching exercise in {scope} yet.</p>}
  </section>;
}
