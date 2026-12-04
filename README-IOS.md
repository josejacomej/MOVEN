# MOVEN para iPhone

La versión 0.4.0 incluye el proyecto iOS de Capacitor 9 y sus cinco plugins: App, Preferences, Local Notifications, Filesystem y Share. Comparte las pantallas y registros del proyecto web. El código está preparado para compilarse en un Mac; esta entrega hecha en Windows no contiene un IPA firmado ni acredita una prueba en un iPhone.

## Preparar el Mac

Necesitas macOS, Node.js 24 o posterior, Xcode 27 o posterior y sus herramientas de línea de comandos. El proyecto admite iOS 16 o posterior. Instala Xcode, ábrelo para completar la configuración inicial y comprueba su instalación:

```sh
xcodebuild -version
xcode-select -p
```

Si faltan las herramientas de línea de comandos, instálalas con `xcode-select --install`. Estos requisitos proceden de la [preparación oficial de Capacitor 9](https://capacitorjs.com/docs/getting-started/environment-setup#ios-requirements).

Descarga o clona la versión actualizada del repositorio en el Mac y entra en la carpeta MOVEN. Desde esa carpeta:

```sh
npm install
npm test
npm run ios:sync
npm run ios:open
```

`ios:sync` compila la web y copia sus archivos y plugins a iOS. `ios:open` realiza esa misma sincronización y abre Xcode. Ambos comandos comprueban que se ejecutan en macOS con Xcode compatible; en Windows muestran una indicación y no intentan compilar. Se usa Swift Package Manager, por lo que este proyecto no necesita CocoaPods.

`ios/App/CapApp-SPM/Package.swift` forma parte de la configuración que administra Capacitor. Las rutas entregadas apuntan a `node_modules/@capacitor/…`; al sincronizar en el Mac se regeneran para la instalación local. No copies `node_modules`, `ios/App/App/public` ni carpetas de compilación entre equipos: se generan con los comandos anteriores.

## Probar en Xcode

1. Espera a que Xcode resuelva los paquetes y selecciona el esquema **App**.
2. En el destino **App → Signing & Capabilities**, elige tu equipo de desarrollo y comprueba el identificador `ec.moven.app`. Si ese identificador no está disponible en tu cuenta, utiliza uno propio antes de registrar la app en App Store Connect.
3. Selecciona un simulador o tu iPhone conectado y pulsa **Run**. Para un dispositivo real, completa los requisitos de firma, confianza y Developer Mode que indiquen Xcode y el teléfono.
4. Comprueba navegación, teclado, diseño vertical, tema oscuro, guardar y reabrir registros, exportación/importación y restablecimiento. Prueba también una notificación con MOVEN en segundo plano y la pantalla bloqueada, después de conceder el permiso.

El idioma se selecciona dentro de MOVEN. El proyecto declara español e inglés, conserva la orientación vertical en iPhone y registra el esquema `moven://app/…` para sus accesos internos. Incluye un icono MOVEN de 1024 × 1024 px y un manifiesto de privacidad incorporado al recurso de la app.

## Compartir con amigos

Para distribuir una beta a otras personas utiliza TestFlight: configura tu cuenta de Apple Developer Program y el registro de la app en App Store Connect; en Xcode crea un **Archive** y usa **Distribute App** para cargar una compilación. Después crea un grupo de pruebas en App Store Connect y añade la compilación y los testers. La primera compilación para un grupo externo necesita la revisión beta correspondiente. Consulta la [guía de testers externos de Apple](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers).

El APK de Android no se instala en iPhone. Publicar un archivo IPA en una Release de GitHub tampoco sustituye la firma y el proceso de distribución de Apple.

## Datos, avisos y funciones disponibles

Los registros se guardan en el dispositivo mediante Preferences. Para llevar tus datos de Android a iPhone, exporta un respaldo JSON desde MOVEN e impórtalo en la instalación iOS. No existe sincronización automática entre teléfonos.

Los avisos usan la programación nativa del sistema y requieren autorización. iOS limita las solicitudes pendientes; MOVEN reserva espacio para la prueba y prioriza los próximos avisos. El estado muestra hasta cuándo queda cubierta la programación, que se renueva al usar la app. Los modos de concentración y los ajustes de notificaciones del teléfono pueden afectar la presentación. La comprobación en un dispositivo real sigue siendo necesaria.

Los widgets MOVEN Hoy y el botón de 1 × 1 son implementaciones Android. Esta entrega no incluye una extensión WidgetKit para iPhone.

`PrivacyInfo.xcprivacy` declara el acceso a UserDefaults (`CA92.1`) y a marcas de tiempo de archivos (`C617.1`) que indican las instrucciones de [Preferences](https://capacitorjs.com/docs/apis/preferences#apple-privacy-manifest-requirements) y [Filesystem](https://capacitorjs.com/docs/apis/filesystem#apple-privacy-manifest-requirements). Antes de distribuir, revisa en Xcode el archivo resultante y completa en App Store Connect las declaraciones de privacidad de la aplicación que publiques.
