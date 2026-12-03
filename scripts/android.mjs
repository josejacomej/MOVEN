import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { inspectEnvironment, printEnvironment, projectRoot } from './doctor.mjs';

function run(executable, args, cwd = projectRoot, extraEnvironment = {}) {
  const result = spawnSync(executable, args, {
    cwd,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
    env: { ...process.env, CAP_TELEMETRY_DISABLED: '1', ...extraEnvironment },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`El comando terminó con código ${result.status ?? 'desconocido'}.`);
}

function requireDependencies(environment) {
  if (!environment.nodeReady) throw new Error('MOVEN necesita Node.js 24 o posterior.');
  if (!environment.vite || !environment.capacitor) {
    throw new Error('Faltan las dependencias del proyecto. Ejecuta npm install desde la carpeta MOVEN.');
  }
}

function sync(environment) {
  run(process.execPath, [environment.vite, 'build']);
  if (!environment.androidReady) run(process.execPath, [environment.capacitor, 'add', 'android']);
  run(process.execPath, [environment.capacitor, 'sync', 'android']);
}

function buildApk(environment) {
  if (!environment.javaReady || !environment.sdk || !environment.platformReady || !environment.buildToolsReady) {
    printEnvironment(environment);
    throw new Error('Faltan herramientas de Android. Revisa README.md y vuelve a ejecutar npm run android:apk cuando estén instaladas.');
  }
  const nativeDirectory = path.join(projectRoot, 'android');
  const nativeEnvironment = { ANDROID_HOME: environment.sdk, ANDROID_SDK_ROOT: environment.sdk };
  if (process.platform === 'win32') {
    run(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', 'gradlew.bat', '--no-daemon', 'assembleDebug'], nativeDirectory, nativeEnvironment);
  } else {
    run(path.join(nativeDirectory, 'gradlew'), ['--no-daemon', 'assembleDebug'], nativeDirectory, nativeEnvironment);
  }
  const source = path.join(nativeDirectory, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  if (!fs.existsSync(source)) throw new Error('Gradle terminó sin producir el APK esperado. Revisa su salida.');
  const destination = path.join(projectRoot, 'builds', 'MOVEN-debug.apk');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  console.log(`\nAPK de desarrollo guardado en ${destination}`);
}

try {
  const command = process.argv[2];
  if (!['sync', 'open', 'apk'].includes(command)) throw new Error('Usa node scripts/android.mjs sync, open o apk.');
  const environment = inspectEnvironment();
  requireDependencies(environment);
  sync(environment);
  if (command === 'open') run(process.execPath, [environment.capacitor, 'open', 'android']);
  if (command === 'apk') buildApk(inspectEnvironment());
  if (command === 'sync') console.log('\nProyecto Android actualizado con la última compilación web.');
} catch (error) {
  console.error(`\nMOVEN: ${error.message}`);
  process.exitCode = 1;
}
