import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function packageExecutable(packageName, executableName) {
  const directory = path.join(projectRoot, 'node_modules', ...packageName.split('/'));
  const manifestPath = path.join(directory, 'package.json');
  if (!fs.existsSync(manifestPath)) return null;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const relative = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[executableName];
  if (!relative) return null;
  const executable = path.resolve(directory, relative);
  return fs.existsSync(executable) ? executable : null;
}

export function androidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(projectRoot, '.tooling', 'android-sdk'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
  ].filter(Boolean);
  return candidates.find(candidate => ['platforms', 'build-tools', 'platform-tools', 'cmdline-tools']
    .some(component => fs.existsSync(path.join(candidate, component)))) ?? null;
}

function javaRuntime() {
  const javaName = process.platform === 'win32' ? 'java.exe' : 'java';
  const homeExecutable = process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin', javaName);
  const executable = homeExecutable && fs.existsSync(homeExecutable) ? homeExecutable : javaName;
  const result = spawnSync(executable, ['-version'], { encoding: 'utf8', windowsHide: true, timeout: 10_000 });
  const version = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.match(/version\s+"([^"\s]+)"/)?.[1] ?? null;
  return { version, major: version ? Number(version.split('.')[0]) : null, javaHome: process.env.JAVA_HOME ?? null };
}

function configuredSdkVersion() {
  const variables = path.join(projectRoot, 'android', 'variables.gradle');
  if (!fs.existsSync(variables)) return 37;
  const match = fs.readFileSync(variables, 'utf8').match(/compileSdkVersion\s*=\s*(\d+)/);
  return match ? Number(match[1]) : 37;
}

function buildToolsInstalled(sdk) {
  if (!sdk) return false;
  const directory = path.join(sdk, 'build-tools');
  if (!fs.existsSync(directory)) return false;
  const executable = process.platform === 'win32' ? 'aapt2.exe' : 'aapt2';
  return fs.readdirSync(directory, { withFileTypes: true }).some(entry =>
    entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, executable)));
}

export function inspectEnvironment() {
  const sdk = androidSdk();
  const api = configuredSdkVersion();
  const java = javaRuntime();
  const platformTools = sdk && path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
  return {
    node: process.versions.node,
    nodeReady: Number(process.versions.node.split('.')[0]) >= 24,
    java,
    javaReady: java.major !== null && java.major >= 25,
    sdk,
    compileSdk: api,
    platformReady: Boolean(
      sdk && [`android-${api}`, `android-${api}.0`].some(folder =>
        fs.existsSync(path.join(sdk, 'platforms', folder, 'android.jar'))
      )
    ),
    buildToolsReady: buildToolsInstalled(sdk),
    adbReady: Boolean(platformTools && fs.existsSync(platformTools)),
    androidReady: fs.existsSync(path.join(projectRoot, 'android', 'app', 'build.gradle')),
    vite: packageExecutable('vite', 'vite'),
    capacitor: packageExecutable('@capacitor/cli', 'cap'),
  };
}

export function printEnvironment(result) {
  const line = (ready, text) => console.log(`${ready ? 'OK' : 'FALTA'}  ${text}`);
  console.log('MOVEN · Entorno de desarrollo\n');
  line(result.nodeReady, `Node.js ${result.node} (se requiere 24 o posterior)`);
  line(Boolean(result.vite), 'Vite y dependencias del proyecto');
  line(Boolean(result.capacitor), 'Capacitor CLI');
  line(result.javaReady, `JDK ${result.java.version ?? 'no encontrado'} (se requiere 25 o posterior para Android)`);
  line(Boolean(result.sdk), `Android SDK${result.sdk ? ` en ${result.sdk}` : ' no encontrado'}`);
  if (result.sdk) {
    line(result.platformReady, result.compileSdk ? `Plataforma Android API ${result.compileSdk}` : 'Directorio de plataformas Android');
    line(result.buildToolsReady, 'Android SDK Build-Tools');
    line(result.adbReady, 'Android SDK Platform-Tools, para instalar o depurar en un teléfono');
  }
  line(result.androidReady, 'Proyecto Android generado');
  console.log('\nLa vista previa web necesita Node.js y las dependencias. La generación del APK necesita además JDK y Android SDK.');
  if (!result.vite || !result.capacitor) console.log('Instala las dependencias desde esta carpeta con npm install.');
  if (!result.sdk) console.log('Instala el SDK desde Android Studio y define ANDROID_HOME. Consulta README.md.');
  if (!result.androidReady && result.capacitor) console.log('Genera el proyecto Android con npm run android:sync.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = inspectEnvironment();
  printEnvironment(result);
  process.exitCode = result.nodeReady && result.vite && result.capacitor ? 0 : 1;
}
