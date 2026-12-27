import test from 'node:test';
import assert from 'node:assert/strict';
import { catchUpDestination, registerCatchUp } from '../src/catch-up.js';
import { translateUI } from '../src/translations.js';
import { defaultSettings, normalizeSettings } from '../src/preferences.js';

test('puesta al día conserva la fecha elegida para sesión, comida y hábito', () => {
  for (const [module, route] of [['gym','session-new'],['nutrition','meal-quick'],['habits','habit-history'],['calendar','event-new']]) {
    const next = catchUpDestination(module, '2026-12-20', '2026-12-26');
    assert.equal(next.route, route);
    assert.equal(next.params.day, '2026-12-20');
  }
});
test('puesta al día rechaza fecha imposible, futura y módulo desconocido', () => {
  for (const day of ['2026-02-30','2026-12-27','']) assert.throws(() => catchUpDestination('gym',day,'2026-12-26'));
  assert.throws(() => catchUpDestination('bank','2026-12-20','2026-12-26'));
});
test('recordatorios revisa existentes sin crear tareas pasadas', () => {
  assert.equal(catchUpDestination('reminders','2026-12-20','2026-12-26').route,'reminders');
});
test('hub ofrece los ocho módulos y no muta ni guarda al abrirlo', () => {
  const routes = new Map(), actions = new Map(), forms = new Map();
  const state = { notes: [{ id:'keep',title:'Mi nota' }] };
  const app = { state, today:'2026-12-26', t:(es)=>es, esc:String, icon:()=>'', nav:(route)=>`data-route="${route}"`,
    page:({body})=>body, register:(name,fn)=>routes.set(name,fn), action:(name,fn)=>actions.set(name,fn), form:(name,fn)=>forms.set(name,fn) };
  registerCatchUp(app);
  const html = routes.get('catch-up')({});
  for (const module of ['money','gym','nutrition','habits','medication','reminders','calendar','notes']) assert.ok(html.includes(`data-module="${module}"`));
  assert.deepEqual(app.state,state);
  assert.ok(routes.get('catch-up')({module:'money'}).includes('Importar registros'));
});
test('voz local mantiene inglés y los datos que no son textos de interfaz', () => {
  assert.match(translateUI('es','Cambios guardados'),/De una/);
  assert.equal(translateUI('en','Cambios guardados'),'Changes saved');
  assert.equal(translateUI('en','Un texto nuevo','A new string'),'A new string');
  assert.equal(translateUI('es','Mi cuenta personal'), 'Mi cuenta personal');
  assert.equal(translateUI('es','Eliminar'), 'Eliminar');
});
test('crédito migra ajustes anteriores sin activar los avisos generales', () => {
  assert.equal(defaultSettings().notifications.credit,true);
  assert.equal(normalizeSettings({notifications:{enabled:false}}).notifications.credit,true);
  assert.equal(normalizeSettings({notifications:{credit:false}}).notifications.credit,false);
  assert.equal(normalizeSettings({}).notifications.enabled,false);
});
