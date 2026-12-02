# Eminus para Android

Aplicación Android de Eminus (Universidad Veracruzana), versión hermana de `Eminus_iOS`.

Hecha sin Kotlin propio: React + TypeScript + [UI SDK (`@ui-sdk/react`)](https://github.com/vercel-labs/ui), empaquetada para Android con Capacitor 8.

## Instalar en tu celular

La app no está en Google Play: se instala con el archivo APK.

1. En el celular Android, abre **[Releases](https://github.com/Hiramrr/Eminus_Android/releases/latest)** y descarga `Eminus.apk` (en *Assets*).
2. Abre el archivo descargado (desde la notificación de descarga o la app **Archivos**).
3. Android pedirá permiso para instalar apps de fuentes desconocidas: toca **Configuración**, activa **Permitir de esta fuente** para tu navegador o la app Archivos y regresa.
4. Toca **Instalar**. Si aparece *Google Play Protect* avisando que la app es desconocida, elige **Más detalles → Instalar de todas formas**.
5. Abre **Eminus** e inicia sesión con tu cuenta institucional de la UV.

Para actualizar, descarga el APK de la versión nueva y repite los pasos: se instala encima y conserva tu sesión. Si Android dice que el paquete *no es compatible* o *entra en conflicto*, desinstala la versión anterior y vuelve a instalar.

Requisitos: Android 7.0 o superior y *Android System WebView* (o Chrome) versión 80 o mayor. Si es más viejo, la app muestra cómo actualizarlo desde Play Store.

### Instalar desde la computadora (USB)

Con la [depuración USB activada](https://developer.android.com/studio/debug/dev-options) en el celular y `adb` instalado:

```bash
adb install -r Eminus.apk
```

## Qué incluye

- **Hoy**: resumen de pendientes, siguiente entrega, clases del día desde MiUV (con acceso a la credencial y horario) y agenda filtrable (Pendientes, Listas, Archivadas).
- **Actividades**: detalle completo con texto enriquecido seguro (sin ejecutar scripts), adjuntos con descarga nativa y pantalla de entrega (texto, borrador, archivos de hasta 25 MB y confirmación explícita antes de enviar).
- **Compartir en Eminus**: desde cualquier app, *Compartir → Eminus* con uno o varios archivos abre la lista de actividades abiertas; al elegir una, los archivos quedan listos en "Mi entrega" para guardarlos como borrador o entregarlos (nada se envía sin pulsar el botón). Los filtros de intent están en `android/app/src/main/AndroidManifest.xml`.
- **Cursos**: cursos actuales y anteriores, favoritos, personalización de color/ícono, contenido por unidades, exámenes, integrantes, foros (lectura y comentarios), mensajes (lectura y respuesta), seguimiento, sala interactiva y enlace a la Biblioteca Virtual.
- **Calificaciones**: promedio calculado en la app, desglose por curso y acceso directo al kárdex en MiUV.
- **MiUV**: credencial digital con foto, QR y reloj en vivo; horario por día; calificaciones (kárdex por periodo); avance de créditos por área y calendario de exámenes.
- **Buscar y Perfil**: búsqueda unificada de cursos y actividades, 8 temas con modo claro/oscuro/sistema y cierre de sesión con borrado local.

## Desarrollo

```bash
npm install
npm run dev
```

Abre `http://localhost:5173/?demo` para probar la app con datos de ejemplo (sin red).

## Verificación

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Compilar APK para Android

Requiere Android SDK (por ejemplo en `~/Library/Android/sdk`) y JDK 21 (`JAVA_HOME`; Gradle pide exactamente la versión 21, por ejemplo `brew install openjdk@21`).

```bash
npm run android
cd android && ./gradlew assembleDebug
```

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Para pasarlo al celular conectado por USB: `adb install -r app/build/outputs/apk/debug/app-debug.apk` (desde `android/`), o cópialo al teléfono y sigue los pasos de [Instalar en tu celular](#instalar-en-tu-celular).

### Teléfonos con WebView antiguo

La app corre dentro de *Android System WebView*, que en muchos teléfonos no se actualiza. El bundle se compila para Chrome 80 (`build.target` en `vite.config.ts`) y `src/polyfills.ts` agrega `Object.hasOwn`, `.at()` y `replaceAll`. Antes de Chrome 99/105 `src/legacyStyles.ts` carga los estilos de UI SDK sin `@layer` y cambia `:has(svg)` por un atributo. Con un WebView menor a 80, Capacitor muestra `public/actualizar-webview.html`, que explica cómo actualizarlo. Probado en emulador Android 10 (WebView 91) y Android 15.
