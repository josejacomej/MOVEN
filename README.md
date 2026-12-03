# MOVEN

## Novedades de la versión 0.2.0

Configuración de tema claro, oscuro o del sistema; interfaz en español o inglés; moneda por movimiento y balances separados; período financiero del día 1 al 31 con ajuste a meses cortos; inicio de semana, calendario en mes/semana/agenda y orden de actividades; bloques de Hoy reordenables y ocultables.

En Configuración → Tus datos puedes exportar e importar copias completas JSON o Markdown. La vista previa permite combinar registros sin duplicar IDs o reemplazar con confirmación. La copia preventiva permite deshacer la última importación incluso después de reabrir la app. Solo se importan respaldos de MOVEN.

El código Android incluye notificaciones locales para recordatorios, medicación y registro diario; widget MOVEN Hoy con balance por moneda, hábitos y recordatorio. En Android se solicita permiso al activar avisos. Las tomas y el aviso diario se preparan para 90 días y se renuevan al abrir/usar la app, hasta 450 próximos avisos. Android puede retrasar su entrega. El widget se añade desde Configuración o desde el selector del inicio de Android.

Para probar funciones del teléfono hay que compilar e instalar el APK. La revisión realizada aquí incluye 49 pruebas automatizadas, compilación web, sincronización de plugins Android, revisión XML y recorridos de navegador a 360 px. La compilación nativa y la prueba en un teléfono quedan pendientes de disponer del SDK.

Para actualizar dependencias en PowerShell usa npm.cmd install y después .\iniciar.cmd Sincronizar. El identificador ec.moven.app y las claves de datos se conservan. La versión Android pasa a versionCode 2 y versionName 0.2.0.


Proyecto editable de MOVEN para VS Code, con vista previa web mediante Vite y proyecto Android mediante Capacitor. La interfaz conserva la base del prototipo de Figma.

## Abrir y ver los cambios

Abre `MOVEN.code-workspace` con VS Code. Si las dependencias ya están instaladas, en Windows puedes iniciar la vista previa desde **Terminal → Ejecutar tarea → MOVEN · Vista previa**, hacer doble clic en `iniciar.cmd` o usar este comando en la terminal:

```powershell
.\iniciar.cmd
```

El lanzador encuentra Node.js en el equipo y ejecuta las herramientas locales del proyecto sin depender de npm en el PATH. Para abrir los ejemplos, usa `.\iniciar.cmd Demo`. Detén la vista previa con `Ctrl+C` antes de cambiar entre uso personal y demostración. El lanzador no instala programas ni modifica la política de PowerShell.

Si preparas el proyecto en otro equipo:

1. Instala Node.js 24 o posterior, que incluye npm.
2. Abre la carpeta MOVEN en VS Code.
3. En la terminal de esa carpeta, ejecuta lo siguiente.

```sh
npm install
npm run dev
```

Abre la dirección que imprima Vite. Los cambios en `src/` se reflejan en la vista previa mientras el servidor está activo. En las herramientas del navegador puedes seleccionar un ancho de 412 px o 360 px para revisar el diseño de teléfono.

La aplicación empieza con tus listas vacías y utiliza la fecha local actual. Para revisar los ejemplos del prototipo con datos ficticios, usa `.\iniciar.cmd Demo` o `npm run dev:demo`. La demostración y el uso personal mantienen datos separados.

## Archivos para editar

- `index.html` carga la aplicación.
- `src/main.js` coordina Hoy, Módulos, navegación y acciones compartidas.
- `src/money-notes.js` contiene Dinero, presupuestos y Notas.
- `src/gym-nutrition.js` contiene Gym, sesiones, comidas y recetas.
- `src/day-modules.js` contiene Recordatorios y Hábitos.
- `src/planning.js` contiene Medicación y Calendario.
- Las hojas CSS en `src/` controlan colores, distribución y tamaños.
- `capacitor.config.json` configura el identificador y el paquete Android.
- `android/` contiene el proyecto nativo cuando se haya generado.

Edita los archivos de `src/` para cambiar la app. `dist/` y los recursos web dentro de `android/` se generan con los comandos de compilación.

## Preparar Android

Para compilar el APK necesitas Android Studio 2026.1.4 o posterior, JDK 25 y un Android SDK compatible con Capacitor 9. Desde el SDK Manager de Android Studio instala la plataforma Android API 37, Android SDK Build-Tools y Platform-Tools. Completa las licencias que muestre el instalador y configura `ANDROID_HOME` con la carpeta del SDK. En Windows normalmente está en `%LOCALAPPDATA%\Android\Sdk`. Android Studio incluye el JDK compatible.

```sh
npm run doctor
npm run android:sync
npm run android:open
```

Desde la terminal también puedes usar `.\iniciar.cmd Diagnostico`, `.\iniciar.cmd Sincronizar` y `.\iniciar.cmd AbrirAndroid`, respectivamente. Las tareas de VS Code usan este lanzador.

`doctor` informa de las herramientas encontradas y de las que faltan. `android:sync` compila la versión web y la copia al proyecto Android. `android:open` hace esa misma sincronización y abre el proyecto en Android Studio.

## Generar el APK

```sh
npm run android:apk
```

Alternativa: `.\iniciar.cmd Android`, o la tarea **MOVEN · Generar APK** de VS Code.

El comando compila la web, sincroniza Android y ejecuta `assembleDebug` con el Gradle Wrapper del proyecto. El APK de desarrollo queda en `builds/MOVEN-debug.apk`. Puedes transferir ese archivo a tu Android para instalarlo y probarlo. Cada nueva compilación con el mismo identificador y firma de desarrollo permite actualizar la instalación. Conserva tu clave de desarrollo para continuar actualizando esa instalación.

La primera compilación necesita Internet para que Gradle descargue sus dependencias. El APK incluye los archivos de la aplicación y puede funcionar sin conexión para los registros locales.

La publicación en Google Play y una versión de producción firmada requieren configurar una clave de firma propia y los datos de publicación.

## Comprobar antes de cada cambio

```sh
npm test
npm run build
```

Sin npm en el PATH: `.\iniciar.cmd Pruebas` y `.\iniciar.cmd Compilar`. También están disponibles en **Terminal → Ejecutar tarea**.

Después de modificar la interfaz o las funciones, prueba en el navegador la pantalla afectada. Para comprobar ese cambio en el teléfono, vuelve a generar e instalar el APK.

## Datos y funciones del teléfono

En Android, los registros se guardan en el teléfono mediante Capacitor Preferences (SharedPreferences). En la vista previa web se utiliza el almacenamiento local del navegador. La app instalada y el navegador mantienen registros separados; tampoco se sincronizan entre dispositivos. Borrar los datos o desinstalar la app elimina sus registros locales. Usa datos ficticios durante las pruebas de la demostración.

Medicación y Recordatorios programan avisos locales cuando están activados y Android ha concedido el permiso. Configuración muestra su estado. El navegador permite configurar y probar las pantallas; la entrega de avisos y el widget se comprueban en el APK instalado.

## Referencias de desarrollo

- [Capacitor para Android](https://capacitorjs.com/docs/android)
- [Preparación del entorno de Capacitor](https://capacitorjs.com/docs/getting-started/environment-setup)
- [Prototipo de MOVEN en Figma](https://www.figma.com/make/eVjmPt6q4GAWBN7HXdqk1H)
