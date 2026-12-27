import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercises from '../src/exercise-catalog.js';
import { registerGymNutrition } from '../src/gym-nutrition.js';

function data(values) { const f=new FormData(); for(const [key,value] of Object.entries(values)) f.set(key,value); return f; }
function field(value='') { return {value,setCustomValidity(){},reportValidity(){},addEventListener(){}}; }
function harness(customExercises=[],language='es') {
  const routes=new Map(),forms=new Map(),actions=new Map(),navigation=[],messages=[];
  const app={today:'2026-12-26',now:'2026-12-26T12:00',locale:language==='en'?'en-US':'es-EC',
    state:{routines:[],sessions:[],meals:[],mealTemplates:[],customExercises},
    t:(es,en)=>language==='en'?en:es,
    esc:value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
    icon:()=>'',nav:(name)=>`data-route="${name}"`,page:({body})=>body,heading:(title,copy='',action='')=>`${title}${copy}${action}`,
    empty:(_,title,copy)=>`${title}${copy}`,date:value=>value,
    shift:(day,offset)=>new Date(new Date(`${day}T12:00Z`).getTime()+offset*86400000).toISOString().slice(0,10),
    register:(name,fn)=>routes.set(name,fn),form:(name,fn)=>forms.set(name,fn),action:(name,fn)=>actions.set(name,fn),
    go:(route,params)=>navigation.push({route,params}),id:()=> 'created',back(){},toast:msg=>messages.push(msg),
    commitState:async(next)=>{app.state=next;return true;},
  };
  registerGymNutrition(app);
  return {app,routes,forms,actions,navigation,messages};
}

test('cada ejercicio base declara equipo sin inferirlo del patrón compartido',()=>{
  assert.equal(exercises.EXERCISE_CATALOG.length,32);
  for(const exercise of exercises.EXERCISE_CATALOG) assert.ok(typeof exercise.equipment==='string'&&typeof exercise.equipmentEn==='string',exercise.id);
  assert.equal(exercises.EXERCISE_CATALOG.find(x=>x.id==='dumbbell-row').equipment,'Mancuernas');
  assert.equal(exercises.EXERCISE_CATALOG.find(x=>x.id==='barbell-row').equipment,'Barra');
  assert.equal(exercises.EXERCISE_CATALOG.find(x=>x.id==='squat').equipment,'Sin especificar');
});

test('músculo y equipo combinados reducen resultados sin alterar el catálogo',()=>{
  const before=structuredClone(exercises.EXERCISE_CATALOG);
  const result=exercises.filterExercises(exercises.EXERCISE_CATALOG,{muscle:'Espalda',equipment:'Mancuernas'});
  assert.deepEqual(result.map(x=>x.id),['dumbbell-row']);
  assert.deepEqual(exercises.EXERCISE_CATALOG,before);
});

test('la búsqueda acepta texto español sin tilde e inglés y los propios sin equipo siguen disponibles',()=>{
  assert.ok(exercises.filterExercises(exercises.EXERCISE_CATALOG,{q:'biceps'}).some(x=>x.id==='biceps-curl'));
  assert.ok(exercises.filterExercises(exercises.EXERCISE_CATALOG,{q:'seated cable'}).some(x=>x.id==='seated-row'));
  assert.equal(exercises.filterExercises([{id:'own',name:'Mi movimiento',muscle:'Espalda',pattern:'row'}],{equipment:'Sin especificar'}).length,1);
  assert.deepEqual(exercises.filterExercises(exercises.EXERCISE_CATALOG,{muscle:'Pecho',equipment:'Barra de dominadas'}),[]);
});

test('la biblioteca muestra filtros combinables, conteo y restablecer con una tarjeta filtrada',()=>{
  const h=harness();
  const html=h.routes.get('gym')({tab:'catalog',muscle:'Espalda',equipment:'Mancuernas'});
  assert.match(html,/data-form="exercise-filter"/); assert.match(html,/name="muscle"/); assert.match(html,/name="equipment"/);
  assert.match(html,/data-action="exercise-filter-reset"/); assert.match(html,/1 de 32/);
  assert.match(html,/<h3>Remo con mancuerna<\/h3>/); assert.doesNotMatch(html,/<h3>Remo con barra<\/h3>/);
  assert.match(html,/Patrón:/);
  h.routes.get('gym')({tab:'routines'});
  assert.match(h.routes.get('gym')({tab:'catalog'}),/1 de 32/);
});

test('un filtro sin resultados conserva controles y el inglés traduce equipo y controles',()=>{
  const h=harness();
  assert.match(h.routes.get('gym')({tab:'catalog',muscle:'Pecho',equipment:'Barra de dominadas'}),/No hay coincidencias/);
  const en=harness([], 'en').routes.get('gym')({tab:'catalog',muscle:'Espalda',equipment:'Mancuernas'});
  assert.match(en,/Muscle group/); assert.match(en,/Equipment/); assert.match(en,/Dumbbells/); assert.match(en,/1 of 32/);
  assert.doesNotMatch(en,/>Sin especificar</);
});

test('aplicar conserva las selecciones y restablecer limpia los tres filtros',()=>{
  const h=harness();
  h.forms.get('exercise-filter')(data({muscle:'Espalda',equipment:'Mancuernas',q:' remo '}));
  assert.deepEqual(h.navigation.at(-1),{route:'gym',params:{tab:'catalog',muscle:'Espalda',equipment:'Mancuernas',q:'remo'}});
  h.actions.get('exercise-filter-reset')();
  assert.deepEqual(h.navigation.at(-1),{route:'gym',params:{tab:'catalog',muscle:'',equipment:'',q:''}});
});

test('el equipo opcional de un ejercicio propio se edita sin cambiar rutinas ni sesiones',async()=>{
  const h=harness([{id:'own',name:'Remo propio',muscle:'Espalda',pattern:'row',equipment:'<Banda>',note:'Conservar'}]);
  assert.match(h.routes.get('exercise-edit')({id:'own'}),/name="equipment"[^>]*value="&lt;Banda&gt;"/);
  await h.forms.get('exercise-save')(data({id:'own',pattern:'row',equipment:' Banda elástica '}),{elements:{name:field('Remo propio'),muscle:field('Espalda')}});
  assert.equal(h.app.state.customExercises[0].equipment,'Banda elástica');
  assert.equal(h.app.state.customExercises[0].note,'Conservar'); assert.equal(h.app.state.customExercises[0].id,'own');
  await h.forms.get('exercise-save')(data({id:'own',pattern:'row'}),{elements:{name:field('Remo propio'),muscle:field('Espalda')}});
  assert.equal(h.app.state.customExercises[0].equipment,'Banda elástica');
});

test('equipo vacío significa sin especificar y un equipo demasiado largo no modifica datos',async()=>{
  const h=harness([{id:'own',name:'Propio',muscle:'Core',pattern:'core',equipment:'Banda'}]);
  const fields={elements:{name:field('Propio'),muscle:field('Core')}};
  await h.forms.get('exercise-save')(data({id:'own',pattern:'core',equipment:''}),fields);
  assert.equal(h.app.state.customExercises[0].equipment,'');
  const before=structuredClone(h.app.state);
  await h.forms.get('exercise-save')(data({id:'own',pattern:'core',equipment:'x'.repeat(61)}),fields);
  assert.deepEqual(h.app.state,before); assert.match(h.messages.at(-1),/60/);
});
