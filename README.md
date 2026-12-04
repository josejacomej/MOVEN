# MOVEN

## Novedades de la versión 0.3.0

Dinero permite crear cuentas y consultar sus saldos por moneda. El saldo incluye el importe inicial, ingresos, gastos, ajustes y transferencias; el neto del período muestra ingresos menos gastos. Los ajustes de saldo y las transferencias no se cuentan como ingresos ni gastos. Puedes gestionar categorías y subcategorías; al transferir entre monedas, indicas los dos importes sin conversión automática.

Gym incluye 6 plantillas: Upper, Lower, Push, Pull, Legs y Full Body. Cada plantilla se abre en el editor para cambiar ejercicios y series antes de guardarla. La biblioteca contiene 15 ejercicios con ilustraciones SVG originales y permite registrar ejercicios propios. El historial conserva las sesiones y sus pesos aunque edites una rutina. Las estadísticas muestran sesiones de los últimos 7 días, volumen registrado (kg × repeticiones) y récords con comparaciones cuando existen datos previos.

Nutrición estima calorías y macros a partir de gramos y 38 alimentos de USDA FoodData Central, disponibles sin conexión. Elige la referencia que corresponda a la preparación: el peso de un alimento crudo y el de uno cocido no son intercambiables. Las comidas y recetas indican su cobertura; cuando faltan referencias o gramos, el total se presenta como parcial. Los alimentos desconocidos no se convierten en cero y los valores manuales se conservan.

El objetivo diario puede introducirse manualmente o estimarse con Mifflin–St Jeor, un factor de actividad ajustable (1,4; 1,6; 1,8 o 2) y un déficit de 0–20 %. La estimación es orientativa y solo se ofrece a adultos de 18–100 años, fuera de embarazo y lactancia. Para menores de edad, mayores de 100 años, embarazo o lactancia, utiliza un objetivo manual con orientación profesional. Los objetivos inferiores a 1000 kcal requieren revisión y no se aceptan como metas válidas; esto no limita las calorías que puedes registrar en una comida.

Hábitos admite objetivos con cantidades y unidades, muestra el avance proporcional y conserva los registros previos. Medicación distingue 8 presentaciones: pastilla, jarabe, crema, inyección, gotas, inhalador, parche y otra. El texto de confirmación cambia según corresponda a una toma, aplicación, inhalación o registro.

Android incluye un widget de resumen 4 × 4 y un acceso rápido 1 × 1. Se añaden desde Configuración o desde el selector de widgets del teléfono. El resumen usa los registros locales y señala cuando los datos nutricionales son parciales. La pantalla de apertura permanece al menos 700 ms y dispone de una salida de respaldo a los 4 segundos.

Se conservan el tema claro, oscuro o del sistema; el idioma español o inglés; el inicio de semana; las vistas de calendario y los bloques de Hoy configurables. En Configuración → Tus datos puedes exportar e importar respaldos de MOVEN en JSON o Markdown, revisar la vista previa y combinar o reemplazar registros. La copia preventiva permite deshacer la última importación incluso después de reabrir la app.

Los avisos locales para recordatorios, medicación y registro diario requieren permiso en Android. Las tomas y el aviso diario se preparan para 90 días y se renuevan al abrir o usar la app, con un máximo de 450 próximos avisos. Android puede retrasar su entrega.

La validación de esta versión incluye pruebas automatizadas, compilación web y análisis de los XML nativos. La compilación del APK y las pruebas en un dispositivo siguen pendientes porque el SDK Android no está accesible en el entorno de trabajo. Los widgets, avisos y tiempos de apertura deben comprobarse en el teléfono cuando esté disponible.

La versión Android usa `versionCode 3` y `versionName 0.3.0`. Se conservan el identificador `ec.moven.app` y las claves de datos. Para actualizar tu proyecto manualmente, sigue [ACTUALIZAR-v0.3.txt](ACTUALIZAR-v0.3.txt).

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
- `src/finance-ledger.js` contiene cuentas, saldos, categorías, ajustes y transferencias.
- `src/gym-nutrition.js` contiene Gym, sesiones, comidas y recetas.
- `src/exercise-catalog.js` y `src/exercise-visuals.js` contienen ejercicios, plantillas e ilustraciones propias.
- `src/nutrition-model.js` calcula estimaciones y objetivos; `src/food-catalog.json` contiene los alimentos y sus enlaces de origen.
- `src/day-modules.js` contiene Recordatorios y Hábitos.
- `src/medication-types.js` define las presentaciones e iconos de medicación.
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

## Guardar una versión con Git

Antes de aplicar una actualización, exporta un respaldo JSON desde Configuración → Tus datos y conserva un punto de regreso del código. En la carpeta original del proyecto, revisa los archivos antes de incluirlos en el commit:

```sh
git status
git add -A
git commit -m "Respaldo antes de MOVEN 0.3"
```

Si todavía no usas Git en esa carpeta, puedes ejecutar `git init` antes de esos pasos. Conserva `.git`, `android/local.properties` y tus claves de firma. La actualización se copia manualmente al proyecto original; no hace falta que una herramienta modifique tu carpeta de OneDrive.

## Datos y funciones del teléfono

En Android, los registros se guardan en el teléfono mediante Capacitor Preferences (SharedPreferences). En la vista previa web se utiliza el almacenamiento local del navegador. La app instalada y el navegador mantienen registros separados; tampoco se sincronizan entre dispositivos. Borrar los datos o desinstalar la app elimina sus registros locales. Usa datos ficticios durante las pruebas de la demostración.

Medicación y Recordatorios programan avisos locales cuando están activados y Android ha concedido el permiso. Configuración muestra su estado. El navegador permite configurar y probar las pantallas; la entrega de avisos y el widget se comprueban en el APK instalado.

## Referencias de desarrollo

- [Capacitor para Android](https://capacitorjs.com/docs/android)
- [Preparación del entorno de Capacitor](https://capacitorjs.com/docs/getting-started/environment-setup)
- [USDA FoodData Central](https://fdc.nal.usda.gov/) — cada entrada de `src/food-catalog.json` enlaza su ficha.
- [Mifflin–St Jeor, publicación original en PubMed](https://pubmed.ncbi.nlm.nih.gov/2305711/)
- [NIDDK Body Weight Planner](https://www.niddk.nih.gov/bwp) — referencia sobre límites y uso del planificador; los factores de actividad de MOVEN son ajustables.
- [Prototipo de MOVEN en Figma](https://www.figma.com/make/eVjmPt6q4GAWBN7HXdqk1H)
