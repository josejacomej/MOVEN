import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, normalizeSettings, HOME_SECTIONS, moveHomeSection, resolveTheme } from '../src/preferences.js';

test('usuarios existentes reciben preferencias completas sin compartir listas', () => {
  const a = normalizeSettings(); const b = defaultSettings();
  a.homeOrder.reverse();
  assert.deepEqual(b.homeOrder, HOME_SECTIONS);
  assert.equal(b.language, 'es'); assert.equal(b.notifications.enabled, false);
});
test('reordenar inicio mantiene cada bloque una vez y respeta los bordes', () => {
  const s = normalizeSettings({ homeOrder: ['money','money','unknown','attention'], hiddenHomeSections: ['unknown','money','money'] });
  assert.equal(s.homeOrder.length, HOME_SECTIONS.length);
  assert.deepEqual(s.hiddenHomeSections, ['money']);
  assert.equal(moveHomeSection(s, 'money', -1).homeOrder[0], 'money');
  assert.equal(moveHomeSection(s, 'money', 1).homeOrder[1], 'money');
});
test('configuración inválida no rompe fechas, moneda o permisos', () => {
  const s = normalizeSettings({ language:'xx', monthStartsOn:99, weekStartsOn:5, currency:'XSS', notifications:{enabled:'true',captureTime:'29:77'} });
  assert.equal(s.language,'es'); assert.equal(s.monthStartsOn,1); assert.equal(s.currency,'USD');
  assert.equal(s.notifications.enabled,false); assert.equal(s.notifications.captureTime,'20:00');
});
test('tema de sistema sigue el teléfono y los temas explícitos lo reemplazan', () => {
  assert.equal(resolveTheme({theme:'system'},true),'dark');
  assert.equal(resolveTheme({theme:'light'},true),'light');
  assert.equal(resolveTheme({theme:'dark'},false),'dark');
});
