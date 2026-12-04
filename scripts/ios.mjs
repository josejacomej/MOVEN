import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { packageExecutable, projectRoot } from './doctor.mjs';

function run(executable, args) {
  const result = spawnSync(executable, args, {
    cwd: projectRoot,
    shell: false,
    stdio: 'inherit',
    env: { ...process.env, CAP_TELEMETRY_DISABLED: '1' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`El comando terminó con código ${result.status ?? 'desconocido'}.`);
}

try {
  const command = process.argv[2];
  if (!['sync', 'open'].includes(command)) throw new Error('Usa node scripts/ios.mjs sync u open.');
  if (process.platform !== 'darwin') throw new Error('Para sincronizar y compilar MOVEN para iPhone necesitas macOS con Xcode 27 o posterior. En Windows puedes editar el código y usar la vista previa web. Consulta README-IOS.md.');
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('MOVEN necesita Node.js 24 o posterior.');
  const xcode = spawnSync('xcodebuild', ['-version'], { encoding: 'utf8', shell: false });
  const xcodeVersion = xcode.stdout?.match(/Xcode\s+(\d+)/)?.[1];
  if (xcode.error || xcode.status !== 0 || !xcodeVersion || Number(xcodeVersion) < 27) throw new Error('Instala y abre Xcode 27 o posterior, completa su configuración y comprueba xcode-select -p. Consulta README-IOS.md.');
  const vite = packageExecutable('vite', 'vite');
  const capacitor = packageExecutable('@capacitor/cli', 'cap');
  if (!vite || !capacitor || !fs.existsSync(path.join(projectRoot, 'node_modules', '@capacitor', 'ios', 'package.json'))) throw new Error('Faltan dependencias. Ejecuta npm install desde la carpeta MOVEN.');
  run(process.execPath, [vite, 'build']);
  if (!fs.existsSync(path.join(projectRoot, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'))) run(process.execPath, [capacitor, 'add', 'ios']);
  run(process.execPath, [capacitor, 'sync', 'ios']);
  if (command === 'open') run(process.execPath, [capacitor, 'open', 'ios']);
  else console.log('\nProyecto iOS sincronizado. Abre Xcode con npm run ios:open para compilar y configurar la firma.');
} catch (error) {
  console.error(`\nMOVEN iOS: ${error.message}`);
  process.exitCode = 1;
}
