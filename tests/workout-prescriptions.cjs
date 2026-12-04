const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const modules = new Map();
function load(file) {
  file = path.resolve(__dirname, '../src/lib', file + '.ts');
  if (modules.has(file)) return modules.get(file);
  const exports = {}; modules.set(file, exports);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function('require', 'exports', output)(name => load(name.replace('./', '')), exports);
  return exports;
}
const { workoutSections } = load('workout-sections');
const { definitionsFromText } = load('exercise-logging');
const { createPrescribedEntry, fixedRepsFromText, prependWarmup, warmupsFirst, restoreLegacyDefaults, resolveExercisePrescription, prescribedSummary, individualInstructions, exerciseIdentity } = load('exercise-prescription');
const { suggestion } = load('training');
const description = 'Strict Press or Push Press 4x5. Weighted Pull-up or Lat Pulldown 4x6. Single-arm Row 3x8/side. Face pulls or band pull-aparts 3x15. Farmer carry 3x40m.';
const labels = ['Strict Press or Push Press', 'Weighted Pull-up or Lat Pulldown', 'Single-arm Row', 'Face pulls or band pull-aparts', 'Farmer carry'];
const sections = workoutSections(description, labels.map((label, i) => ({ id: String(i), label, sets: [4,4,3,3,3][i], reps: null })));
assert.deepEqual(sections[0].exercises.map(e => e.reps), [5,6,8,15,null]);
assert.match(sections[0].exercises[2].instructions, /Single-arm Row \/side/);
assert.doesNotMatch(sections[0].exercises[0].instructions, /Lat Pulldown/);
assert.match(sections[0].exercises[4].instructions, /3x40m/);
assert.deepEqual(definitionsFromText(description).map(e => e.reps), [5,6,8,15,null]);
assert.equal(definitionsFromText('1. Back squat – 3x5')[0].label, 'Back squat');
assert.equal(definitionsFromText('Back squat: 3x5')[0].label, 'Back squat');
for (const text of ['3x8-12', '3 x 8–12', '3x8 to 12', '3x30s', '3x40m', '3x400 m', '3x1:00', '3x5 min', '3x8/10', '3x5,4,3']) assert.equal(fixedRepsFromText(text), null, text);
assert.equal(fixedRepsFromText('4 × 6 @ RPE 8'),6);
assert.equal(fixedRepsFromText('3x8/side, controlled tempo'),8);
const fixed = sections[0].exercises[0], entry = createPrescribedEntry(fixed);
assert.equal(entry.sets.length,4); assert.ok(entry.sets.every(s => s.reps===5 && !s.completed && s.weight===null && s.rpe===null));
const changed = structuredClone(entry); changed.sets[0] = {reps:3,weight:135,rpe:8,completed:true};
const warm = prependWarmup(changed.sets); assert.equal(warm[0].set_type,'warmup'); assert.equal(warm[0].reps,null); assert.deepEqual(warm[1],changed.sets[0]);
const old = [...changed.sets,{set_type:'warmup',reps:8,weight:45,rpe:null,completed:true}];
assert.equal(warmupsFirst(old)[0].weight,45); assert.deepEqual(warmupsFirst(old).filter(s=>s.set_type!=='warmup'),changed.sets);
const restored = restoreLegacyDefaults([{...entry,sets:[{reps:null,weight:null,rpe:null,completed:false},{reps:3,weight:135,rpe:8,completed:true},{reps:null,weight:100,rpe:null,completed:false}]}],[fixed]);
assert.equal(restored[0].sets[0].reps,5); assert.equal(restored[0].sets[1].reps,3); assert.equal(restored[0].sets[2].reps,null);
const ranged = workoutSections('Dumbbell row 3x8-12/side @ RPE 7-8.',[{id:'row',label:'Dumbbell row',sets:3,reps:null}])[0].exercises[0];
assert.equal(ranged.reps,null); assert.match(prescribedSummary(ranged),/8-12 reps/); assert.match(ranged.instructions,/\/side @ RPE 7-8/); assert.ok(createPrescribedEntry(ranged).sets.every(s=>s.reps===null));
const rule={id:'squat',label:'Back squat',record_key:'squat',sets:3,reps:5,percent:70,strategy:'previous',increment:5,comfortable_increment:10,unit:'lb',rounding:5};
const fromRule = resolveExercisePrescription({id:'squat',label:'Back squat',sets:3,reps:null},[rule],'Back squat: complete with control.',['Back squat']);assert.equal(fromRule.reps,5);
const record={record_key:'squat',value:200,unit:'lb',achieved_at:'2026-12-01'};
assert.equal(suggestion(rule,[record],[]).value,140);
assert.equal(suggestion(rule,[record],[{label:'Back squat',record_key:'squat',sets:3,reps:5,unit:'lb',value:150,outcome:'hard',created_at:'2026-12-03'}]).value,155);
assert.equal(suggestion(rule,[record],[{label:'Front squat',record_key:'squat',sets:3,reps:5,unit:'lb',value:250,outcome:'comfortable',created_at:'2026-12-03'}]).value,140);
assert.equal(suggestion(rule,[],[]).value,null);
console.log('PASS: screenshot prescriptions; text/structured/rule targets; ranges, distance, duration, per-side cues; new rows unchecked; legacy draft preservation; warmups first without data loss; record and matching-history suggestions.');

const screenshot = 'Bench or strict press heavy 5×4–5. Weighted pull-ups 4×5–7. Rows 4×6–8. Then 12–18 min strength-endurance metcon (e.g., dense couplets of push/pull + light conditioning).';
const imported = [
{id:'press',label:'Bench or Strict Press 5×4-5',sets:5,reps:4,instructions:screenshot},
{id:'pull',label:'Weighted Pull-ups 4×5-7',sets:4,reps:6,instructions:screenshot},
{id:'rows',label:'Rows 4×6-8',sets:4,reps:7,instructions:screenshot},
{id:'metcon',label:'Strength-Endurance Metcon 12-18 min',sets:1,reps:1,instructions:screenshot}];
const resolved = workoutSections(screenshot,imported)[0].exercises;
assert.equal(resolved[0].instructions,'Bench or strict press heavy');
assert.equal(resolved[1].instructions,'Weighted pull-ups');
assert.equal(resolved[2].instructions,'Rows');
assert.match(resolved[3].instructions,/12–18 min strength-endurance metcon/);
assert.doesNotMatch(resolved[3].instructions,/Weighted pull-ups|Bench or strict/);
assert.match(prescribedSummary(resolved[0]),/5 working sets × 4–5 reps/);assert.equal(resolved[0].reps,null);
assert.match(prescribedSummary(resolved[1]),/5–7 reps/);assert.equal(resolved[3].reps,null);
assert.equal(individualInstructions('Missing exercise',screenshot,imported.map(e=>e.label)),'');
assert.equal(resolveExercisePrescription({id:'no',label:'Missing exercise',sets:3,reps:5},[],screenshot,imported.map(e=>e.label)).instructions,'');
assert.equal(exerciseIdentity('Bench or Strict Press 5×4-5'),exerciseIdentity('Bench or strict press 4x6-8'));
assert.notEqual(exerciseIdentity('Bench or strict press'),exerciseIdentity('Bench press'));
assert.equal(resolveExercisePrescription({id:'sq',label:'Back squat',sets:3,reps:5,instructions:'Rest 90 sec. RPE 8.'},[],'Back squat 3x5. Bench press 3x8.',['Back squat','Bench press']).instructions,'Back squat Rest 90 sec. RPE 8');
const { previousProgramPerformance }=load('workout-performance');
const schedule=[{id:'one',week_number:1,day_number:1},{id:'two',week_number:2,day_number:1},{id:'current',week_number:3,day_number:1},{id:'future',week_number:4,day_number:1}];
const logged=(label,weight,reps=5,type='working',completed=true)=>({id:'p',label,unit:'lb',sets:[{reps,weight,rpe:7,completed,set_type:type}]});
const results=[{id:'old',session_id:'one',completed_at:'2026-12-20',exercise_entries:[logged('Bench or Strict Press 5×4-5',100)]},{id:'near',session_id:'two',completed_at:'2026-12-02',exercise_entries:[logged('Bench or Strict Press 4x6-8',135),logged('Rows 3x8',65)]},{id:'this',session_id:'current',completed_at:'2026-12-03',exercise_entries:[logged('Bench or Strict Press 5x5',200)]},{id:'later',session_id:'future',completed_at:'2026-12-04',exercise_entries:[logged('Bench or Strict Press 5x5',250)]}];
let past=previousProgramPerformance(schedule,results,'current');assert.equal(past[0].entry.sets[0].weight,135);assert.equal(past[0].source,'Week 2, day 1');assert.equal(past[0].entry.sets[0].rpe,7);
results[1].exercise_entries[0]=logged('Bench or Strict Press 4x6-8',135,5,'warmup');past=previousProgramPerformance(schedule,results,'current');assert.equal(past.find(p=>p.label_key===exerciseIdentity('Bench or strict press')).entry.sets[0].weight,100);
results[1].exercise_entries[0]=logged('Bench or Strict Press 4x6-8',135,5,'working',false);past=previousProgramPerformance(schedule,results,'current');assert.equal(past.find(p=>p.label_key===exerciseIdentity('Bench or strict press')).entry.sets[0].weight,100);
assert.equal(previousProgramPerformance(schedule,results,'one').length,0);assert.equal(previousProgramPerformance(schedule,results,'missing').length,0);
console.log('PASS: real decorated-name screenshot, isolated descriptions in preview/active, accurate rep ranges, timed metcon, no full-section fallback, same-series prior sets/RPE, changed volume, current/future/incomplete/warmup exclusion.');
