# MOVEN 0.6.0

Ponerme al día por módulo, CSV/Markdown con revisión por registro y sin sobrescritura, pagos de tarjeta en Hoy/Calendario y avisos opcionales, recetas ecuatorianas orientativas, 32 ejercicios con filtros por músculo/equipo y voz quiteña. Cada módulo tiene resumen propio y vista cómoda/compacta configurable. Instrucciones de actualización: ACTUALIZAR-v0.6.0.md.

## Historial 0.5.0

App personal para organizar dinero, gym, nutrición, hábitos, medicación, notas, recordatorios y calendario. Código editable en VS Code con Vite y Capacitor. Esta entrega se aplica manualmente; no modifica por sí sola tu proyecto de OneDrive.

## Cambios de esta versión

- Detalle individual antes de editar o eliminar, sin botón global en la esquina.
- Medicación flexible con jornada y hora real separadas, hora aproximada e historial corregible. Los pendientes anteriores se conservan en Hoy, Medicación y el widget.
- Avisos propios de eventos con varias anticipaciones y un interruptor de Calendario, conservando el planificador compartido.
- Paletas completas en las ocho apariencias, incluidos estados, gráficos y widgets, con el logo original.
- Respaldos v3/v4 compatibles y conservación de los datos nuevos. Instrucciones: ACTUALIZAR-v0.5.0.txt.

## Funciones incorporadas en 0.4.1

- Intervalos de medicación de 4, 6, 8, 10 y 12 horas. Cada 10 horas mantiene una secuencia continua entre días; la vista previa muestra las próximas ocurrencias con fecha.
- Edición de medicación desde hoy, con cambios inmediatos en pendientes, avisos, recomendaciones y widget. El editor permite elegir una fecha futura y conserva las versiones futuras ya programadas.
- Las tomas confirmadas y omitidas conservan una instantánea de sus datos originales; editar no las convierte en tomas pendientes ni pierde el historial. Los pendientes explícitos retirados se eliminan para mantener respaldos válidos.
- Preguntas frecuentes plegadas en Configuración, incluyendo la ayuda sobre avisos con la app cerrada. Se conservan controles, estado, prueba y diagnóstico.
- Renombrar una categoría o subcategoría actualiza las etiquetas de movimientos y presupuestos, sin cambiar importes ni copias históricas.

## Funciones incorporadas en 0.4.0

- Tarjetas de crédito con deuda o saldo a favor, límite, día de corte y día de pago. Dinero disponible, patrimonio bruto, deuda y dinero neto separados en Dinero, Hoy y widget. Un pago se registra como transferencia y no duplica gastos.
- Medicación diaria, por intervalos, en horas personalizadas, al despertar y dormir o después de las comidas. Cada opción utiliza las horas que introduce el usuario.
- Tutorial de diez pasos que se puede omitir y volver a abrir desde Configuración → Conoce MOVEN.
- Paletas Petróleo, Océano, Violeta y Atardecer, combinables con modo claro, oscuro o el del teléfono.
- Widget grande renovado, con avance de hábitos, mensajes de progreso, deuda separada y accesos a medicación, recordatorios, gym y comidas. El botón de actualizar renueva la vista; las acciones abren su módulo para confirmar el registro en la app.
- Aviso para registrar el día una vez al día o cada 1–12 horas, dentro de una franja configurable. Los horarios anteriores siguen siendo diarios hasta que el usuario los cambie.
- Horarios precisos opcionales en Android mediante autorización explícita de Alarmas y recordatorios. Sin ella, los avisos siguen siendo aproximados y pueden retrasarse. No se solicita USE_EXACT_ALARM.
- Programación nativa verificada con los avisos pendientes del teléfono; diagnóstico de permisos, canales, fabricante y ahorro de batería. Prueba independiente a 2 minutos y accesos a Ajustes. La confirmación de guardado espera a la sincronización nativa; informa si no se pudo comprobar.
- Menú Añadir y controles de avance legibles al seleccionar, enfocar o pulsar en modo oscuro.
- Los recordatorios nuevos y los cambios de horario deben quedar en el futuro. Se puede corregir el título de un registro histórico conservando su horario original.
- Botón Editar o eliminar en cada módulo y confirmaciones que explican los registros asociados.
- Edición de ejercicios propios con ID estable. Se actualiza el nombre en rutinas vinculadas y se conserva el nombre registrado en sesiones históricas.
- Restablecimiento de datos y ajustes, con confirmación escrita y posibilidad de exportar primero.
- Proyecto iOS preparado, con icono MOVEN, idiomas, enlaces internos y privacidad. Necesita un Mac con Xcode para compilar y probar. Consulta README-IOS.md.

## Abrir y compilar

En PowerShell, dentro de MOVEN:

    $env:Path = "C:\Program Files\nodejs;$env:Path"
    npm.cmd install
    npm.cmd test
    .\iniciar.cmd Sincronizar
    .\iniciar.cmd

Sincronizar compila la web y copia los recursos a Android. El último comando abre la vista previa. Detén esa vista con Ctrl+C. Para ejemplos ficticios usa .\iniciar.cmd Demo; sus datos están separados de tu perfil personal.

Para el APK:

    .\iniciar.cmd Diagnostico
    .\iniciar.cmd Android

Se requieren Node.js 24+, JDK 25 para Gradle, JDK 21 para compilar algunos plugins, Android API 37.0, Build-Tools y Platform-Tools. El proyecto acepta las carpetas SDK android-37 y android-37.0. La variable MOVEN_JDK21 debe apuntar al JDK 21; android/gradle.properties ya indica que Gradle lea esa variable. JAVA_HOME debe seguir apuntando al JDK 25.

Para comprobar qué JDK detecta Gradle:

    .\android\gradlew.bat -p .\android -q javaToolchains

El APK de desarrollo se guarda en builds/MOVEN-debug.apk. Instálalo como actualización con el mismo identificador ec.moven.app y la misma firma. Conserva la clave de desarrollo. Los cambios de esta versión no requieren desinstalar MOVEN.

## Probar las notificaciones

En el teléfono abre Configuración, activa notificaciones y elige recordatorios, medicación o registro del día. Guarda los cambios y concede el permiso cuando se solicite.

Para pedir mayor precisión, activa Usar horarios precisos y pulsa Guardar y revisar horarios precisos. En la pantalla de Android autoriza Alarmas y recordatorios y vuelve a MOVEN. El estado debe confirmar el permiso y los avisos programados. Cambiar este ajuste vuelve a programar las alarmas anteriores.

Usa Probar aviso en 2 minutos y deja MOVEN en segundo plano con la pantalla bloqueada. Prueba por separado un recordatorio próximo, una medicación y el aviso periódico. La prueba funciona con programación nativa, no con un temporizador JavaScript. También se conserva al navegar o guardar otros registros.

El usuario confirmó que los avisos funcionan tras la actualización anterior. Si aparecen problemas, la ayuda está en Configuración → Preguntas frecuentes → ¿Qué hago si no llegan con la app cerrada? Se conserva el acceso a los ajustes y el diagnóstico. En Honor busca Inicio de aplicaciones o Batería y revisa la actividad en segundo plano de MOVEN; los nombres varían según la versión de MagicOS. El código no puede garantizar que un fabricante permita esa actividad. Forzar detención cancela el funcionamiento hasta volver a abrir la app.

Los avisos se renuevan al usar MOVEN. En Android se priorizan hasta 450; en iPhone esta implementación prepara hasta 63 y reserva una plaza para la prueba. La frecuencia elegida puede llenar ese cupo antes del horizonte de 90 días: el diagnóstico muestra hasta qué fecha se programó realmente.

## Editar y eliminar

En cada módulo pulsa Editar o eliminar. Las confirmaciones muestran el efecto antes de guardar:

- Medicación: elimina sus horarios y registros de tomas/aplicaciones, y cancela sus próximos avisos al sincronizar.
- Rutina: elimina también sus sesiones vinculadas; sus datos dejan de contar en las estadísticas.
- Ejercicio propio: lo quita de la biblioteca. Sus apariciones en rutinas y sesiones conservan nombre, series y pesos como entradas manuales.
- Categoría: conserva los importes de los movimientos y los reasigna a una categoría general. Elimina los presupuestos que dependían de ella. Una subcategoría conserva la categoría principal de los movimientos.
- Cuenta: elimina movimientos, ajustes y transferencias vinculadas. Retirar una transferencia puede cambiar el saldo de otra cuenta; se advierte antes de confirmar. Archivar sigue disponible como opción independiente en el editor de la cuenta.
- Comidas, recetas, hábitos, recordatorios, notas, eventos, sesiones, transferencias y presupuestos: elimina el registro seleccionado y recalcula los resúmenes que lo usan.

Las eliminaciones se guardan antes de cerrar su confirmación. Cancelar o fallar al guardar conserva los registros.

## Restablecer e importar

Configuración → Restablecer toda la app permite exportar una copia antes de borrar. Exige escribir BORRAR (RESET en inglés). Borra los registros del perfil activo, la copia interna para deshacer importaciones, los archivos temporales de exportación dentro de MOVEN y los avisos de MOVEN. Vuelve a datos vacíos y ajustes iniciales. Si no puede cancelar los avisos o guardar el cambio, informa del fallo y conserva los registros. Las copias que guardaste fuera de la app siguen siendo tuyas.

Los respaldos JSON y Markdown con formato interno 1 y 2 siguen siendo válidos, incluidos los exportados por MOVEN 0.3. Conserva el documento completo y su bloque de restauración JSON. El archivo se valida antes de aplicarlo; si está incompleto o no es válido, no se reemplazan los datos.

Para recuperar el contenido completo de la versión 3 en una instalación vacía, selecciona Reemplazar y revisa los conteos antes de confirmar. Combinar conserva los registros y ajustes actuales cuando encuentra el mismo ID, y añade los nuevos. Si completas una tarjeta en la versión 4 y luego vuelves a combinar el respaldo antiguo, sus datos nuevos se conservan. Reemplazar recupera el contenido del archivo, por lo que también restaura los datos antiguos de esa tarjeta. Puedes deshacer la última importación desde la misma pantalla.

Una tarjeta antigua conserva su saldo firmado, movimientos, ajustes y pagos. Los nuevos campos se dejan sin completar y la app lo indica; no se inventa un límite ni se vuelve a cargar la deuda. Los horarios antiguos de medicación se convierten en Horas personalizadas manteniendo las mismas horas y el historial de tomas. Los ajustes nuevos reciben valores predeterminados sin cambiar los anteriores.

El almacenamiento personal sigue usando moven-personal-v1; la demostración usa otro perfil. Navegador y teléfono tienen almacenes separados. No hay sincronización automática de datos entre dispositivos.

## Usar tarjetas y horarios

En Dinero → Cuentas crea una cuenta de tipo Tarjeta de crédito. Introduce la deuda como un monto positivo con la opción Deuda pendiente; si el banco te debe dinero, elige Saldo a favor. Las compras se registran como gastos en esa tarjeta y aumentan su deuda. Registrar pago de tarjeta abre una transferencia desde la cuenta con la que pagas: baja el dinero de esa cuenta y reduce la deuda sin crear otro gasto. El límite de crédito es informativo y no se suma a tu dinero. Los días de corte y pago se ajustan al último día disponible en meses más cortos; no se calculan intereses, cuotas ni pagos mínimos.

En Medicación elige una frecuencia y configura sus horas según las indicaciones que ya tienes. Los intervalos de 4, 6, 8, 10 y 12 horas utilizan una primera toma con fecha y hora y continúan durante la noche. Las pautas nuevas guardan ese inicio en UTC para conservar el intervalo al cambiar de zona horaria. Cambiar solo nombre, indicaciones o presentación conserva el intervalo en curso. Los horarios de despertar, dormir y comidas se introducen a mano: la app no detecta cuándo ocurre cada actividad. Después de las comidas permite elegir cuáles y sumar de 0 a 180 minutos sin cruzar la medianoche. La app no calcula ni recomienda dosis.

Al editar, Aplicar cambios desde propone hoy para una pauta activa. Cambian los pendientes de esa fecha; las tomas ya registradas mantienen sus datos originales en el historial. Si una toma registrada ya no está en la pauta actual, Deshacer registro retira esa confirmación histórica. Si eliges una fecha futura, hasta entonces sigue la pauta actual. Los cambios programados se pueden abrir desde Medicación. Guardar espera a que se conserven los datos y se sincronicen los avisos; un fallo de persistencia mantiene la versión anterior.

El widget grande ocupa inicialmente 4 × 5 celdas y adapta su contenido al reducirlo. Sigue las preferencias de color e idioma de MOVEN. Para ver su nuevo tamaño si conservas uno antiguo, quita solo ese widget y vuelve a añadirlo desde Configuración. El widget de + de 1 × 1 sigue disponible.

## Validación de esta entrega

225 pruebas automatizadas aprobadas; compilación web y sincronización Android correctas. La suite comprueba cálculos de crédito, pagos sin gastos duplicados, frecuencias de medicación, cambios de zona horaria, migraciones, importación y opciones de configuración. Incluye un Markdown ficticio congelado, generado por el exportador original de 0.3, para comprobar todos los módulos y la importación repetida. En esta actualización se probaron a 360 px la edición inmediata de hora, nombre y presentación, la toma anterior conservada y las preguntas frecuentes en modo oscuro. Sin errores de consola en ese recorrido. Se ejecutaron además 47 comprobaciones de métodos Java reales del widget con JDK 21, sin el SDK Android; esto verifica cálculos y no equivale a compilar el APK. iOS tiene seis verificaciones estáticas de plist, proyecto Xcode, privacidad, rutas e icono.

Los nuevos intervalos y sus avisos necesitan la comprobación en el teléfono. No se ha compilado el IPA. En este entorno la lectura del SDK de tu cuenta sigue siendo denegada por Windows, por lo que el APK nuevo debe compilarse desde tu terminal y probarse en el teléfono.

## Archivos principales

- src/main.js: navegación, persistencia e integración.
- src/notification-schedule.js y notification-controller.js: horarios y coordinación con el sistema.
- src/native-features.js y android/.../MovenDevicePlugin.java: permisos y diagnóstico del teléfono.
- src/record-deletion.js y record-actions.js: eliminación por módulo y confirmaciones.
- src/data-reset.js: restablecimiento del perfil con protección ante fallos.
- src/settings.js y preferences.js: ajustes, frecuencia y migración.
- src/tour.js y palettes.css: tutorial y paletas de colores.
- src/finance-ledger.js: cuentas, crédito y separación de patrimonio y deuda.
- src/medication-schedule.js: horarios compartidos entre vistas y notificaciones.
- src/medication-history.js: ediciones efectivas, instantáneas de tomas registradas y persistencia del historial.
- tests/fixtures/moven-v0.3.0-complete.md: respaldo ficticio generado con el exportador original de 0.3.
- src/day-modules.js y reminder-validation.js: hábitos y recordatorios.
- src/gym-nutrition.js, money-notes.js y planning.js: funciones de los demás módulos.
- README-IOS.md y scripts/ios.mjs: preparación para iPhone.

## Fuentes

- https://capacitorjs.com/docs/apis/local-notifications
- https://developer.android.com/develop/background-work/services/alarms
- https://capacitorjs.com/docs/ios
- https://capacitorjs.com/docs/getting-started/environment-setup
- https://docs.gradle.org/current/userguide/toolchains.html
- https://developer.android.com/develop/ui/views/appwidgets/overview
