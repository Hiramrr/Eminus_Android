# Eminus para Android

Versión Android de `../Eminus_iOS`, hecha sin Kotlin: React + TypeScript + [UI SDK](https://github.com/vercel-labs/ui) (`@ui-sdk/react`), empaquetada con Capacitor 8. La referencia de funciones, textos y comportamiento es la app de iOS (`../Eminus_iOS/Sources`) y sus documentos (`../Eminus_iOS/docs/api.md`, `miuv.md`, `guia-android.md`).

## Reglas

- No escribir Kotlin ni Java propios. El proyecto `android/` lo genera Capacitor.
- La interfaz es nuestra (React) dentro del contenedor de Capacitor. Nunca cargar páginas de Eminus o MiUV para mostrarlas: nada de iframes, `window.location` a sitios de la UV ni `dangerouslySetInnerHTML`.
- Las peticiones van a la API de Eminus con `src/core/http.ts` (CapacitorHttp en Android y el proxy de Vite en el navegador). No descargar HTML ni JavaScript de Eminus.
- El HTML de las descripciones pasa por `src/core/richtext.ts` (DOMParser inerte) y se pinta con `<RichText>`. No se ejecutan scripts.
- Documentos: `src/core/files.ts` los descarga con el Bearer y los abre con la app del sistema. Los enlaces externos usan `openExternal`.
- MiUV (`dsia.uv.mx`) no tiene API: solo ahí se permite descargar el HTML de `login.aspx` y de `portales/estudiantes/*.aspx` y leer los textos por `id`, igual que en iOS (ver `../Eminus_iOS/docs/miuv.md`). Sin ejecutar su JavaScript y sin mostrar sus páginas.
- Ninguna escritura (entregar, comentar, responder) ocurre sin que la persona pulse su botón.
- Usar componentes de UI SDK antes de escribir un `role=` propio (lee `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` y `node_modules/@ui-sdk/react/docs/llms.txt`). Importar desde entradas como `@ui-sdk/react/select`.
- Textos de la interfaz en español de México.

## Estructura

- `src/core/`: API (`api.ts`), cifrado del acceso (`crypto.ts`), sesión (`session.ts`), almacén (`store.ts`, hook `useCampus()`), modelos y utilidades (`models.ts`, `format.ts`), texto enriquecido, archivos, datos de ejemplo (`sample.ts`).
- `src/app/`: pestañas, navegación por pila (`nav.tsx`: `useNav().push({ screen, params })`), registro de pantallas y apariencia.
- `src/ui/`: piezas compartidas (`kit.tsx`: `Screen`, `Section`, `Card`, `List`, `Row`, `Badge`, `Empty`, `Loading`, `ErrorNote`, `RichText`, `FileList`, `CourseMark`, `Person`) e íconos (`Icon.tsx`).
- `src/screens/<área>/`: cada área exporta su mapa en `index.ts`; `src/app/registry.ts` los une. Los nombres de pantalla son únicos.

## Comandos

- `npm run dev` y abrir `http://localhost:5173/?demo` para los datos de ejemplo.
- `npm run typecheck`, `npm test`, `npm run build`.
- `npm run android` compila y sincroniza `android/`; luego `cd android && ./gradlew assembleDebug`.
