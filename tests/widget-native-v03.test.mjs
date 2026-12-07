import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNotificationPlan, deepLinkDestination } from '../src/notification-schedule.js';
import { medicationTypes } from '../src/medication-types.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const res = resolve(root, 'android/app/src/main/res');
const java = resolve(root, 'android/app/src/main/java/ec/moven/app');
const read = (path) => readFileSync(path, 'utf8');
const resources = readdirSync(res, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap((entry) => readdirSync(join(res, entry.name)).filter((name) => name.endsWith('.xml')).map((name) => join(res, entry.name, name)));
const widgetResources = resources.filter((path) => /(?:widget|ic_medication_)/.test(path));
const resourceText = resources.map(read).join('\n');
const attributes = (text) => Object.fromEntries([...text.matchAll(/android:([\w]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));

test('los dos widgets están declarados y el acceso rápido ocupa una celda sin redimensionar', () => {
  const manifest = read(resolve(root, 'android/app/src/main/AndroidManifest.xml'));
  for (const [provider, xml] of [['MovenTodayWidget', 'moven_today_widget'], ['MovenQuickWidget', 'moven_quick_widget']]) {
    assert.match(manifest, new RegExp(`<receiver[^>]+android:name="\\.${provider}"[\\s\\S]*?android:resource="@xml/${xml}"`));
    assert.ok(existsSync(join(java, `${provider}.java`)));
  }
  const quick = attributes(read(join(res, 'xml/moven_quick_widget.xml')));
  assert.equal(quick.targetCellWidth, '1');
  assert.equal(quick.targetCellHeight, '1');
  assert.equal(quick.minWidth, '40dp');
  assert.equal(quick.minHeight, '40dp');
  assert.equal(quick.resizeMode, 'none');
  const full = attributes(read(join(res, 'xml/moven_today_widget.xml')));
  assert.equal(full.targetCellWidth, '4');
  assert.equal(full.targetCellHeight, '5');
  assert.equal(full.resizeMode, 'horizontal|vertical');
  assert.match(read(join(java, 'MovenQuickWidget.java')), /moven:\/\/app\/capture/);
  assert.equal(deepLinkDestination('moven://app/capture'), 'capture');
});

test('todos los recursos de widgets e IDs nativos existen y los ocho iconos de medicación difieren', () => {
  for (const path of widgetResources) {
    for (const [, kind, name] of read(path).matchAll(/@(?:\+)?(drawable|layout|xml|string|id)\/([\w]+)/g)) {
      if (kind === 'string') assert.match(resourceText, new RegExp(`<string\\s+name="${name}"`), `${path}: ${name}`);
      else if (kind === 'id') assert.match(resourceText, new RegExp(`@\\+id/${name}(?:"|\\s)`), `${path}: ${name}`);
      else assert.ok(existsSync(join(res, kind, `${name}.xml`)), `${path}: @${kind}/${name}`);
    }
  }
  for (const provider of ['MovenTodayWidget.java', 'MovenQuickWidget.java', 'MovenWidgetTheme.java']) {
    for (const [, kind, name] of read(join(java, provider)).matchAll(/R\.(layout|drawable|string|id)\.([\w]+)/g)) {
      if (kind === 'id') assert.match(resourceText, new RegExp(`@\\+id/${name}(?:"|\\s)`), `${provider}: ${name}`);
      else if (kind === 'string') assert.match(resourceText, new RegExp(`<string\\s+name="${name}"`), `${provider}: ${name}`);
      else assert.ok(existsSync(join(res, kind, `${name}.xml`)), `${provider}: ${name}`);
    }
  }
  const icons = medicationTypes.map(({ type }) => read(join(res, 'drawable', `ic_medication_${type}.xml`)));
  assert.equal(new Set(icons.map((icon) => icon.match(/android:pathData="([^"]+)"/)[1])).size, 8);
  assert.match(read(join(res, 'layout/widget_moven_today.xml')), /<ImageView[^>]+widget_habit_progress/);
});

const now = new Date(2026, 11, 3, 12);
const settings = { language: 'es', notifications: { enabled: true, reminders: false, medication: true, capture: false } };
const plan = (state, language = 'es') => buildNotificationPlan(state, { ...settings, language }, now, { permission: 'granted', horizonDays: 3 });

test('los avisos usan tipo e icono de la pauta efectiva, conservan nombre y evitan toma oral para cremas', () => {
  const state = { medication: [{ id: 'care', schedules: [
    { start: '2026-12-01', name: 'Nombre original', dose: 'Indicaciones guardadas', medicationType: 'cream', times: ['20:00'] },
    { start: '2026-12-04', name: 'Nombre futuro', dose: '', medicationType: 'inhaler', times: ['10:00'] },
  ] }], medicationLog: {} };
  const notifications = plan(state).notifications;
  assert.equal(notifications[0].title, 'Nombre original');
  assert.equal(notifications[0].extra.medicationType, 'cream');
  assert.equal(notifications[0].smallIcon, 'ic_medication_cream');
  assert.match(notifications[0].body, /Crema.*Indicaciones guardadas.*aplicación/);
  assert.doesNotMatch(notifications[0].body, /toma/);
  assert.equal(notifications[1].title, 'Nombre futuro');
  assert.equal(notifications[1].extra.medicationType, 'inhaler');
  assert.equal(notifications[1].smallIcon, 'ic_medication_inhaler');
  assert.match(plan(state, 'en').notifications[1].body, /inhalation/);
  state.medicationLog['care|2026-12-03|20:00'] = 'taken';
  assert.ok(plan(state).notifications.every((entry) => entry.extra.date > '2026-12-03'));
});

test('tipos legacy y desconocidos tienen recursos válidos y editar el tipo sustituye la identidad del aviso', () => {
  const schedule = { start: '2026-12-01', name: 'Medicación', dose: '', times: ['20:00'] };
  const state = { medication: [{ id: 'med', schedules: [schedule] }], medicationLog: {} };
  const original = plan(state).notifications[0];
  assert.equal(original.extra.medicationType, 'pill');
  assert.equal(original.smallIcon, 'ic_medication_pill');
  schedule.medicationType = 'unknown';
  const changed = plan(state).notifications[0];
  assert.equal(changed.extra.medicationType, 'other');
  assert.equal(changed.smallIcon, 'ic_medication_other');
  assert.notEqual(original.id, changed.id);
  assert.match(changed.body, /este registro/);
  assert.ok(existsSync(join(res, 'drawable', `${changed.smallIcon}.xml`)));
});
