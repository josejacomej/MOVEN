import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Capacitor CLI owns these parsers; using its resolver works with npm and pnpm.
const cliRequire = createRequire(import.meta.resolve('@capacitor/cli'));
const plist = cliRequire('plist');
const xcode = cliRequire('xcode');
const root = fileURLToPath(new URL('../', import.meta.url));
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const unquote = value => String(value).replace(/^"|"$/g, '');

test('iOS declara idiomas, orientación iPhone y esquema de enlaces internos', () => {
  const info = plist.parse(read('ios/App/App/Info.plist'));
  assert.equal(info.CFBundleDisplayName, 'MOVEN');
  assert.equal(info.CFBundleDevelopmentRegion, 'es');
  assert.deepEqual(info.CFBundleLocalizations, ['es', 'en']);
  assert.deepEqual(info.UISupportedInterfaceOrientations, ['UIInterfaceOrientationPortrait']);
  assert.equal(info.CFBundleURLTypes[0].CFBundleURLName, 'ec.moven.app');
  assert.deepEqual(info.CFBundleURLTypes[0].CFBundleURLSchemes, ['moven']);
  assert.match(read('ios/App/App/App.swift'), /onOpenURL[\s\S]*SceneDelegateProxy\.shared\.handle\(openURL: url\)/);
});

test('el manifiesto de privacidad contiene los motivos de Preferences y Filesystem y está en Resources', () => {
  const privacy = plist.parse(read('ios/App/App/PrivacyInfo.xcprivacy'));
  assert.equal(privacy.NSPrivacyTracking, false);
  assert.deepEqual(privacy.NSPrivacyCollectedDataTypes, []);
  const reasons = Object.fromEntries(privacy.NSPrivacyAccessedAPITypes.map(entry => [entry.NSPrivacyAccessedAPIType, entry.NSPrivacyAccessedAPITypeReasons]));
  assert.deepEqual(reasons.NSPrivacyAccessedAPICategoryUserDefaults, ['CA92.1']);
  assert.deepEqual(reasons.NSPrivacyAccessedAPICategoryFileTimestamp, ['C617.1']);
  const project = xcode.project(path.join(root, 'ios/App/App.xcodeproj/project.pbxproj'));
  project.parseSync();
  const objects = project.hash.project.objects;
  const file = Object.entries(objects.PBXFileReference).find(([, entry]) => entry?.path === 'PrivacyInfo.xcprivacy');
  assert.ok(file, 'debe existir una referencia al manifiesto');
  const build = Object.entries(objects.PBXBuildFile).find(([, entry]) => entry?.fileRef === file[0]);
  assert.ok(build, 'el manifiesto debe formar parte de los archivos de compilación');
  assert.ok(Object.values(objects.PBXResourcesBuildPhase).some(entry => entry?.files?.some(ref => ref.value === build[0])), 'el manifiesto debe copiarse al paquete final');
});

test('Debug y Release conservan identificador y usan versión 0.4.0, build 4 e iOS 16', () => {
  const project = xcode.project(path.join(root, 'ios/App/App.xcodeproj/project.pbxproj'));
  project.parseSync();
  const configurations = Object.values(project.hash.project.objects.XCBuildConfiguration).filter(entry => entry?.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER);
  assert.equal(configurations.length, 2);
  for (const { buildSettings: settings } of configurations) {
    assert.equal(unquote(settings.PRODUCT_BUNDLE_IDENTIFIER), 'ec.moven.app');
    assert.equal(unquote(settings.MARKETING_VERSION), '0.4.0');
    assert.equal(unquote(settings.CURRENT_PROJECT_VERSION), '4');
    assert.equal(unquote(settings.IPHONEOS_DEPLOYMENT_TARGET), '16.0');
  }
});

test('las seis dependencias SPM apuntan a paquetes locales disponibles sin rutas pnpm de otro equipo', () => {
  const source = read('ios/App/CapApp-SPM/Package.swift');
  assert.doesNotMatch(source, /\.pnpm/);
  const dependencies = [...source.matchAll(/\.package\(name: "([^"]+)", path: "([^"]+)"\)/g)];
  assert.equal(dependencies.length, 6);
  for (const [, name, relative] of dependencies) {
    assert.match(relative, /^\.\.\/\.\.\/\.\.\/node_modules\/@capacitor\//);
    assert.ok(fs.existsSync(path.resolve(root, 'ios/App/CapApp-SPM', relative, 'Package.swift')), `${name} debe incluir su manifiesto Swift`);
  }
});

test('el icono referenciado existe, tiene 1024 píxeles y un PNG sin canal alfa', () => {
  const manifest = JSON.parse(read('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json'));
  const icon = fs.readFileSync(path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset', manifest.images[0].filename));
  assert.equal(icon.subarray(1, 4).toString(), 'PNG');
  assert.equal(icon.readUInt32BE(16), 1024); assert.equal(icon.readUInt32BE(20), 1024);
  assert.equal(icon[25], 2, 'el icono debe ser RGB opaco');
});

test('el lanzador iOS detiene Windows antes de intentar compilar o modificar recursos', { skip: process.platform === 'darwin' }, () => {
  const infoBefore = read('ios/App/App/Info.plist');
  const result = spawnSync(process.execPath, ['scripts/ios.mjs', 'sync'], { cwd: root, encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /necesitas macOS con Xcode 27/);
  assert.equal(read('ios/App/App/Info.plist'), infoBefore);
});
