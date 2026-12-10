# SoundAzar combinado

Este proyecto conserva las pantallas, colores, navegación, autenticación y catálogo Firebase de `Kotlin_DA`. La pantalla Player incorpora la búsqueda y reproducción de fuentes de `SA`.

## Abrir en Android Studio

1. Abre esta carpeta (`SoundAzar`) desde Android Studio.
2. Espera a que termine la sincronización de Gradle.
3. Ejecuta la aplicación en un emulador o dispositivo Android.

El proyecto incluye el `google-services.json` que venía dentro de `Kotlin_DA`.

## Fuentes de audio integradas

- **Dispositivo**: busca archivos de audio locales después de conceder el permiso correspondiente.
- **YouTube**: busca cuando se escribe un término y resuelve el audio al seleccionar un resultado.
- **Pixabay**: conserva el catálogo de ejemplo que traía `SA` (pistas SoundHelix con nombres de muestra; no es una consulta a la API de Pixabay).

El reproductor tiene un selector para alternar entre la biblioteca propia (CHILL, GYM y STUDY), el audio del dispositivo y YouTube. Al elegir una fuente externa se muestran solo sus resultados; los modos CHILL, GYM y STUDY quedan disponibles en la biblioteca propia. Al cambiar de fuente, se detiene la reproducción actual para evitar mezclar las listas.

Al seleccionar una pista externa aparecen sus controles y se puede pausar, avanzar, retroceder y ajustar la posición. La base de datos Firebase y la administración de `Kotlin_DA` siguen disponibles.

## Nota

La extracción de audio de YouTube depende de servicios y restricciones externas; algunos vídeos pueden no estar disponibles para reproducción.

---

## Guía completa de `kotlin/SoundAzar` para Android Studio

A continuación se explican los **comandos de terminal (Gradle)**, los **archivos de configuración** y **todos los archivos Kotlin (`.kt`)** de la carpeta `kotlin/SoundAzar`, detallando para qué sirve cada clase, función e instrucción principal.

---

### 1. Comandos de terminal en Android Studio (`gradlew`)

Desde la pestaña **Terminal** de Android Studio (situado dentro de la carpeta `kotlin/SoundAzar`), puedes ejecutar los siguientes comandos con `gradlew.bat` (Windows) o `./gradlew` (macOS/Linux):

| Comando (Windows) | ¿Para qué sirve? |
| --- | --- |
| `.\gradlew.bat assembleDebug` | Compila el proyecto en modo depuración y genera el APK de pruebas en `app/build/outputs/apk/debug/`. |
| `.\gradlew.bat assembleRelease` | Compila el proyecto en modo lanzamiento (*release*) en `app/build/outputs/apk/release/`. |
| `.\gradlew.bat installDebug` | Compila e instala la app en el emulador o móvil Android conectado por USB/ADB. |
| `.\gradlew.bat clean` | Borra la carpeta `build/` y compilaciones anteriores (útil si Android Studio da errores de caché). |
| `.\gradlew.bat clean assembleDebug` | Limpia por completo y vuelve a compilar desde cero. |
| `.\gradlew.bat compileDebugKotlin` | Comprueba únicamente que todo el código Kotlin (`.kt`) compila sin errores de sintaxis o tipos. |
| `.\gradlew.bat lintDebug` | Analiza el código Kotlin y XML buscando posibles errores, advertencias de rendimiento o problemas de Android. |
| `.\gradlew.bat dependencies` | Muestra el árbol completo de librerías y dependencias descargadas (Firebase, OkHttp, NewPipe, Material, etc.). |
| `.\gradlew.bat tasks` | Lista todas las tareas de Gradle disponibles en el proyecto `SoundAzar`. |

---

### 2. Archivos de configuración del proyecto (Gradle y Manifest)

- **`settings.gradle.kts`**:
  - `pluginManagement` y `dependencyResolutionManagement`: indican de qué repositorios descargar plugins y librerías (`google()`, `mavenCentral()` y `jitpack.io`, necesario para `NewPipeExtractor`).
  - `rootProject.name = "SoundAzar"` e `include(":app")`: definen el nombre del proyecto y registran el módulo principal `:app`.
- **`build.gradle.kts` (raíz)**:
  - Declara las versiones globales de los plugins usados en el proyecto: Android Gradle Plugin (`com.android.application`), Kotlin (`org.jetbrains.kotlin.android`) y Google Services (`com.google.gms.google-services`) para leer `google-services.json`.
- **`app/build.gradle.kts`**:
  - `android { ... }`: configura `namespace` y `applicationId` (`com.soundazar.app`), SDK mínimo (`minSdk = 24`, Android 7.0) y objetivo (`compileSdk = 34`, `targetSdk = 34`), versión (`1.0.0`), compatibilidad con Java 17 y `isCoreLibraryDesugaringEnabled = true` (necesario para librerías modernas en Android antiguos).
  - `buildFeatures { viewBinding = true }`: activa **ViewBinding**, que genera automáticamente clases `*Binding` para acceder a vistas XML sin usar `findViewById`.
  - `dependencies { ... }`: añade las librerías del proyecto: AndroidX, Material Design, Coroutines, Firebase Auth, Cloud Firestore, Google Sign-In, `NewPipeExtractor` (búsqueda/extracción de audio de YouTube), `OkHttp` (peticiones HTTP) y `androidx.media` (controles multimedia en notificaciones).
- **`gradle.properties` y `gradle/wrapper/gradle-wrapper.properties`**:
  - Ajustan la memoria máxima de Gradle (`-Xmx2048m`), codificación UTF-8, uso de AndroidX y la versión fija de Gradle (`8.7`).
- **`app/src/main/AndroidManifest.xml`**:
  - `<uses-permission>`: declara los permisos necesarios de la app:
    - `INTERNET` y `ACCESS_NETWORK_STATE`: conexión a Firebase, YouTube y MP3 online.
    - `READ_MEDIA_AUDIO` (Android 13+) y `READ_EXTERNAL_STORAGE` (hasta Android 12): leer canciones locales del dispositivo.
    - `WAKE_LOCK`: mantener el audio estable mientras reproduce.
    - `POST_NOTIFICATIONS`: mostrar la notificación multimedia con controles en Android 13+.
  - `<activity>`: registra las 4 pantallas Activity (`SplashActivity` como lanzador inicial `MAIN`/`LAUNCHER`, `LoginActivity`, `RegisterActivity` y `MainActivity`).

---

### 3. Explicación de todos los archivos Kotlin (`.kt`)

Todos los archivos de código fuente están dentro de `app/src/main/java/com/soundazar/app/`.

#### 3.1 Paquete `audio/` (Motor de reproducción, fuentes externas y notificación)

##### `audio/SoundAzarPlayerManager.kt`
Es un **`object` (singleton)** central que controla toda la reproducción de música en la app (pistas sintetizadas, MP3 de Firebase/URL, YouTube y fuentes externas).

- **`data class State`**: guarda el estado actual del reproductor (`tracks`, `index`, `playing`, `elapsedSec`, `durationSec`, `loading`, `error` y `currentTrack`).
- **`sealed class YouTubeCommand`**: define los comandos que el reproductor envía al `WebView` oculto de `MainActivity`:
  - `LoadAndPlay(videoId)`: carga y reproduce un vídeo de YouTube por su ID.
  - `Resume`: reanuda el vídeo pausado.
  - `Pause`: pausa el vídeo.
  - `Seek(sec)`: salta al segundo indicado.
  - `Stop`: detiene el reproductor de YouTube.
- **Gestión de estado y oyentes (*listeners*)**:
  - `getState()`: devuelve el estado actual del reproductor.
  - `addListener(...)` / `removeListener(...)`: suscriben o desuscriben pantallas (como `PlayerFragment`, `WelcomeFragment` o la notificación) para actualizar la UI cada vez que cambia el estado.
  - `addYouTubeCommandListener(...)` / `removeYouTubeCommandListener(...)`: conectan los comandos `YouTubeCommand` con `MainActivity`.
  - `emit(...)` / `dispatchYt(...)`: publican el nuevo estado o comando en el hilo principal (`mainHandler.post`).
- **Control de audio del sistema**:
  - `requestAudioFocus(context)`: pide al sistema Android el foco de audio (`AudioManager`) para pausar otras apps musicales y pausar SoundAzar si entra una llamada u otro audio.
  - `abandonAudioFocus()`: libera el foco de audio al detener todo.
- **Controles de reproducción y cola**:
  - `setTracks(newTracks)`: sustituye la lista de reproducción actual manteniendo seleccionada la canción activa si sigue existiendo.
  - `selectTrack(context, repo, index, autoPlay)`: selecciona la pista del índice indicado (con navegación circular), reinicia el tiempo y opcionalmente empieza a reproducirla.
  - `selectMode(context, repo, mode)`: busca la primera pista del modo (`chill`, `gym` o `study`) y la selecciona.
  - `next(...)` / `prev(...)`: pasan a la pista siguiente o anterior.
  - `shuffleNext(...)`: elige una pista aleatoria distinta a la actual.
  - `togglePlay(...)`: alterna entre reproducir y pausar.
  - `play(context, repo)`: motor unificado que decide cómo reproducir según `track.sourceType`:
    - `"youtube"`: envía `LoadAndPlay` o `Resume` al puente de YouTube.
    - `"mp3"` o `"external"`: resuelve la URL o archivo (desde `AudioSourceProvider`, caché descargada de Firebase o `audioUrl`) y lo reproduce con `MediaPlayer` (`prepareAsync()`).
    - `"synth"` (por defecto): inicia la síntesis de audio en vivo con `AudioTrack`.
  - `pause()`: pausa YouTube, `MediaPlayer` y cancela las corrutinas de sintetizador y progreso.
  - `stopAll()` / `stopInternal()` / `stopNonYouTube()`: detienen cualquier fuente activa, liberan recursos y resetean el progreso.
  - `seekTo(sec)`: adelanta o atrasa la reproducción al segundo indicado.
- **Búsqueda externa**:
  - `searchExternal(context, query, sourceName)`: ejecuta en paralelo (`async(Dispatchers.IO)`) la búsqueda en el proveedor seleccionado (`Dispositivo`, `YouTube` o `Pixabay`).
- **Callbacks de YouTube**:
  - `onYouTubeStateChanged(...)`, `onYouTubeProgress(...)`, `onYouTubeEnded()`, `onYouTubeError(code)`: reciben eventos desde `MainActivity` (JavaScript del `WebView`) y actualizan el estado o pasan a la siguiente pista.
- **Sintetizador integrado**:
  - `startMp3ProgressPoller()`: corrutina que consulta cada 500 ms la posición de `MediaPlayer`.
  - `triangleWave(phase)` / `sawWave(phase)`: funciones matemáticas para generar ondas triangulares y diente de sierra.
  - `startSynthPlayback(...)`: genera audio PCM de 16 bits en tiempo real mediante `AudioTrack` con patrones distintos para `chill`, `gym` y `study`.

##### `audio/ExternalAudioSources.kt`
Define el contrato y los proveedores de búsqueda de audio externo.

- **`data class AudioSearchTrack`**: modelo temporal para un resultado de búsqueda (`id`, `title`, `artist`, `source`, `durationMs`, `artworkUrl`).
- **`interface AudioSourceProvider`**: interfaz común con `name`, `suspend fun search(context, query)` y `suspend fun resolve(trackId)`.
- **`class LocalAudioProvider`**:
  - `search(...)`: consulta `MediaStore.Audio.Media.EXTERNAL_CONTENT_URI` mediante `contentResolver.query(...)` filtrando música del dispositivo cuyo título coincida con `query`.
  - `resolve(trackId)`: devuelve directamente la URI `content://` del archivo local.
- **`class PixabayAudioProvider`**:
  - Mantiene un catálogo local de ejemplo (`SoundHelix`) y filtra por texto en `search(...)` devolviendo su URL MP3 en `resolve(...)`.
- **`class YoutubeAudioProvider`**:
  - En `init`: inicializa `NewPipe` con `OkHttpAudioDownloader()` y localización española (`es`, `ES`).
  - `search(...)`: usa `ServiceList.YouTube.getSearchExtractor(query)` para obtener vídeos y sus miniaturas.
  - `resolve(trackId)`: usa `getStreamExtractor(trackId)` para extraer la URL del stream de audio con mayor bitrate disponible.

##### `audio/SoundAzarMediaNotification.kt`
Gestiona los controles multimedia en la barra de notificaciones y en la pantalla de bloqueo de Android.

- **`actionReceiver` (`BroadcastReceiver`)**: escucha los botones pulsados en la notificación (`ACTION_PREV`, `ACTION_TOGGLE`, `ACTION_NEXT`) y llama a `SoundAzarPlayerManager`.
- **`init`**: crea el canal de notificación, configura `MediaSessionCompat` (con callbacks `onPlay`, `onPause`, `onSkipToNext`, `onSkipToPrevious`, `onSeekTo`, `onStop`) y registra el `BroadcastReceiver`.
- **`ensureChannel()`**: crea el `NotificationChannel` obligatorio desde Android 8 (API 26+).
- **`update(state)`**: detecta si cambió la portada, la descarga en segundo plano con `CoverLoader.loadBitmap(...)` y actualiza la notificación.
- **`publishSessionAndNotification(...)`**: actualiza el estado de reproducción y metadatos de `MediaSessionCompat`, verifica el permiso `POST_NOTIFICATIONS` en Android 13+ y construye la notificación estilo `MediaStyle` con botones Anterior / Play-Pausa / Siguiente.
- **`actionPendingIntent(...)`**: genera los `PendingIntent` seguros (`FLAG_IMMUTABLE`) para cada botón de la notificación.
- **`release()`**: desregistra el receptor, cancela la notificación y libera `MediaSessionCompat` al cerrar `MainActivity`.

---

#### 3.2 Paquete `data/model/` (Modelos de datos)

##### `data/model/Track.kt`
- **`data class Track`**: representa una canción en la app y en Firestore (`id`, `title`, `sub`, `mode`, `category`, `sourceType`, `youtubeId`, `audioUrl`, `coverUrl`, `mimeType`, `chunkCount`, `custom`, `author`, `createdAt`, `sourceTrackId`, `sourceName`).
- **`companion object`**: define `DEFAULT_IDS` y `DEFAULT_TRACKS` (las 4 pistas sintetizadas originales: *Aurora Chillscape*, *Podcast Kotlin #42*, *Neon Pulse Workout* y *Deep Focus Keys*).
- **`isCustomTrack`** (anotado con `@get:Exclude` para no guardarse en Firestore): indica si la pista fue subida por un administrador o no pertenece a las pistas por defecto.

##### `data/model/User.kt`
- **`data class User`**: representa un perfil de usuario en Firestore (`id`, `uid`, `username`, `usernameLower`, `fullName`, `email`, `role`, `favoriteMode`, `bio`, `avatarColor`, `photoURL`, `provider`, `favorites`, `createdAt`, `lastLogin`).
- **`isAdmin`** (`@get:Exclude`): devuelve `true` si el rol es `"admin"`.
- **`initials`** (`@get:Exclude`): calcula las 2 iniciales del nombre completo o del usuario para mostrarlas en el avatar cuando no hay foto.

---

#### 3.3 Paquete `data/` (Acceso a Firebase, red y portadas)

##### `data/FirebaseRepository.kt`
Centraliza toda la lógica de **Firebase Authentication** y **Cloud Firestore**.

- **`companion object`**:
  - `ADMIN_EMAILS`: conjunto de correos con privilegios automáticos de administrador.
  - `extractYouTubeId(input)`: extrae el ID de 11 caracteres desde cualquier formato de enlace de YouTube (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `live/`).
- **Funciones auxiliares privadas**:
  - `nowIso()`: devuelve la fecha y hora actual en formato ISO-8601 UTC.
  - `isAdminEmail(email)`: comprueba si un correo está en `ADMIN_EMAILS`.
  - `normalizeUser(doc)` / `normalizeTrack(doc)`: convierten documentos de Firestore en objetos `User` y `Track` con valores por defecto seguros.
  - `sortTracks(tracks)`: ordena las canciones estrictamente en orden `CHILL → GYM → STUDY`, priorizando pistas personalizadas y más recientes.
  - `mapError(e)`: traduce códigos de error técnicos de Firebase a mensajes comprensibles en español.
- **Autenticación y usuarios**:
  - `getCurrentUser()`: obtiene el documento del usuario autenticado actualmente en `/users/{uid}` (y promociona a `admin` si su correo está en `ADMIN_EMAILS`).
  - `register(...)`: valida nombre, `@usuario`, correo y contraseña, crea la cuenta en Firebase Auth, comprueba que el `@usuario` no esté duplicado y guarda el perfil en Firestore.
  - `login(identifier, password)`: permite iniciar sesión tanto con correo como con `@usuario` (buscando antes su correo en Firestore) y actualiza `lastLogin`.
  - `loginWithGoogleIdToken(idToken)`: autentica mediante `GoogleAuthProvider.getCredential(...)`; si el usuario es nuevo, genera automáticamente su `@usuario` y crea su documento en Firestore.
  - `updateProfile(...)`: valida los cambios del perfil, verifica que el nuevo `@usuario` esté libre, actualiza contraseña/nombre en Firebase Auth y guarda los cambios en Firestore.
  - `updateProfilePhoto(context, photoUri, removePhoto)`: comprime la imagen elegida a Base64 (o la borra) y actualiza `photoURL` en Firestore.
  - `toggleFavorite(trackId)`: añade o quita el ID de una pista en la lista `favorites` del usuario.
  - `observeAllUsers(onResult, onError)`: escucha en tiempo real (`addSnapshotListener`) todos los documentos de la colección `users` ordenados con administradores primero.
  - `updateUserRole(targetUid, newRole)`: cambia el rol entre `"admin"` y `"user"` (solo permitido a administradores y nunca sobre sí mismos).
  - `deleteUser(targetUid)`: elimina el documento de un usuario en Firestore (solo administradores y nunca su propia cuenta).
  - `logout()`: cierra la sesión en Firebase Auth (`auth.signOut()`).
- **Catálogo musical**:
  - `observeTracks(onResult)`: escucha en tiempo real la colección `tracks`, la combina con `Track.DEFAULT_TRACKS` y la devuelve ordenada.
  - `compressCoverUri(context, uri)`: redimensiona una imagen a máximo 320 px, la comprime en JPEG y la devuelve como `data:image/jpeg;base64,...`.
  - `addYouTubeTrack(...)`: crea y guarda en Firestore una nueva pista de YouTube con portada personalizada o miniatura automática de YouTube.
  - `addMp3Track(...)`: permite subir un archivo MP3 local (hasta 10 MB, dividido en fragmentos de 450.000 caracteres Base64 en la subcolección `/tracks/{id}/chunks` y guardado en caché local) o registrar una URL directa `.mp3`.
  - `downloadMp3ToCache(context, track)`: descarga y une los fragmentos `chunks` desde Firestore, decodifica el Base64 y guarda el `.mp3` en `context.cacheDir` para reproducirlo con `MediaPlayer`.
  - `updateTrack(...)`: actualiza título, modo, enlace de YouTube o portada de una canción existente.
  - `deleteTrack(context, track)`: borra los `chunks`, el documento de Firestore y el archivo temporal de la caché local.

##### `data/CoverLoader.kt`
- **`object CoverLoader`**: cargador ligero de imágenes con caché en memoria (`LruCache<String, Bitmap>(32)`).
  - `load(scope, imageView, coverUrl)`: carga una portada en un `ImageView` de forma asíncrona (evitando errores de reciclado en listas usando `imageView.tag`) y muestra `soundazar_logo` por defecto.
  - `loadBitmap(coverUrl)`: versión `suspend` usada por la notificación multimedia para obtener el `Bitmap`.
  - `decodeCover(url)`: decodifica tanto imágenes `data:image/...;base64,...` como URLs `http://` / `https://`.

##### `data/OkHttpAudioDownloader.kt`
- **`class OkHttpAudioDownloader : Downloader()`**: adaptador HTTP basado en `OkHttpClient` que necesita la librería `NewPipeExtractor` para realizar peticiones a YouTube.
  - `execute(request)`: ejecuta peticiones `GET`, `POST` o `HEAD` añadiendo cabecera `User-Agent`, detecta bloqueos `HTTP 429` lanzando `ReCaptchaException` y devuelve la respuesta a NewPipe.

---

#### 3.4 Paquete `ui/` (Pantalla principal y puente de YouTube)

##### `ui/MainActivity.kt`
Activity principal tras iniciar sesión. Contiene la barra de navegación inferior (`BottomNavigationView`), el contenedor de fragmentos y un `WebView` oculto para reproducir audio de YouTube de la biblioteca Firebase.

- **`onCreate(...)`**: ajusta el volumen multimedia (`STREAM_MUSIC`), infla el diseño, crea `SoundAzarMediaNotification`, solicita permiso de notificaciones, configura el `WebView` oculto, conecta la navegación entre `WelcomeFragment`, `PlayerFragment`, `ProfileFragment` y `AdminFragment`, empieza a observar las pistas de Firebase (`repo.observeTracks`) y carga el usuario actual.
- **`requestNotificationPermissionIfNeeded()`**: solicita `POST_NOTIFICATIONS` en Android 13+.
- **`setupHiddenYouTubeWebView()`** y **`ensureYouTubeShellLoaded()`**: configuran el `WebView` con JavaScript activado y cargan un HTML mínimo con la API oficial de YouTube IFrame (`saLoad`, `saPlay`, `saPause`, `saSeek`, `saStop`).
- **`handleYouTubeCommand(cmd)`**: ejecuta funciones JavaScript dentro del `WebView` mediante `evaluateJavascript(...)` al recibir cada `YouTubeCommand`.
- **`inner class YouTubeJsBridge`**: expone métodos `@JavascriptInterface` (`onApiReady`, `onStateChange`, `onProgress`, `onEnded`, `onError`) que JavaScript llama para informar a `SoundAzarPlayerManager`.
- **`showFragment(fragment)`** y **`switchToTab(menuId)`**: cambian la pantalla activa dentro de `fragmentContainer` o seleccionan una pestaña del menú inferior.
- **`updateAdminTabVisibility(user)`**: muestra u oculta la pestaña `Admin` según `user.isAdmin`.
- **`addUserListener(...)`**, **`removeUserListener(...)`**, **`updateLocalUser(...)`** y **`refreshCurrentUser(...)`**: sincronizan los datos del usuario actual entre todos los fragmentos.
- **`logoutAndExit()`**: detiene el reproductor, cierra sesión en Firebase y redirige a `LoginActivity` limpiando el historial de pantallas.
- **`onDestroy()`**: libera listeners de Firestore y del reproductor, cierra la notificación multimedia y destruye el `WebView`.

---

#### 3.5 Paquete `ui/auth/` (Pantalla de inicio, Login y Registro)

##### `ui/auth/SplashActivity.kt`
- **`onCreate(...)`**: muestra la pantalla de carga durante 750 ms (`delay(750L)`), comprueba si ya hay sesión iniciada con `repo.getCurrentUser()` y abre `MainActivity` o `LoginActivity`, cerrándose después con `finish()`.

##### `ui/auth/LoginActivity.kt`
- **`googleLauncher`**: recibe el resultado del selector de cuentas de Google, obtiene `account.idToken` y llama a `repo.loginWithGoogleIdToken(idToken)`.
- **`onCreate(...)`**: conecta los botones de iniciar sesión, acceder con Google e ir a `RegisterActivity`.
- **`doLogin()`**: recoge identificador (correo o `@usuario`) y contraseña, llama a `repo.login(...)` y abre `MainActivity`.
- **`launchGoogleSignIn()`**: lee `default_web_client_id` (generado desde `google-services.json`), configura `GoogleSignInOptions` y lanza el diálogo de Google.
- **`openMain()`**, **`setLoading(loading)`** y **`toast(msg)`**: navegan a la pantalla principal, bloquean botones durante la carga y muestran avisos emergentes.

##### `ui/auth/RegisterActivity.kt`
- **`onCreate(...)`**: configura la flecha de volver en la barra superior, rellena el desplegable (`Spinner`) con los modos musicales (`Chill`, `Gym`, `Study`, `Podcast`) y conecta el botón de registro.
- **`doRegister()`**: lee todos los campos del formulario, llama a `repo.register(...)` y, si tiene éxito, abre `MainActivity` limpiando la pila de pantallas.
- **`setLoading(loading)`**: muestra u oculta el indicador de carga y deshabilita el botón mientras se crea la cuenta.

---

#### 3.6 Paquete `ui/home/` (Pantalla de Bienvenida)

##### `ui/home/WelcomeFragment.kt`
- **`onCreateView(...)` / `onViewCreated(...)`**: infla `FragmentWelcomeBinding`, se suscribe a cambios del usuario y del reproductor (para actualizar en vivo el contador total de pistas) y enlaza las tarjetas de acceso rápido hacia *Player*, *Perfil* y *Admin*.
- **`renderUser(user)`**: muestra el avatar (foto o iniciales), saludo `@usuario`, modo favorito, biografía, número de favoritos y la insignia de rol (`ADMINISTRADOR` o `OYENTE`), ocultando la tarjeta de Admin a los oyentes.
- **`onDestroyView()`**: elimina los listeners y libera `_binding` para evitar fugas de memoria.

---

#### 3.7 Paquete `ui/player/` (Reproductor y lista de canciones)

##### `ui/player/PlayerFragment.kt`
- **`enum class AudioSource`**: define las 3 fuentes del selector superior: `LIBRARY` (biblioteca propia), `DEVICE` (dispositivo) y `YOUTUBE`.
- **`audioPermission`**: lanzador `RequestPermission` que pide acceso al audio local y dispara `searchExternalTracks()` si el usuario lo concede.
- **`onViewCreated(...)`**:
  - Inicializa `TrackAdapter` para manejar clics en canciones y en la estrella de favoritos.
  - Configura el grupo de botones de fuente (`groupAudioSource`), el botón de búsqueda externa, los modos (`CHILL`, `GYM`, `STUDY`), controles de reproducción (`Play/Pause`, `Anterior`, `Siguiente`, `Aleatorio`, `Favorito`), filtros (`Todas` / `★ Favs`) y la barra de progreso (`SeekBar`).
- **`selectAudioSource(source)`**: guarda la lista de la biblioteca, detiene la reproducción actual (`stopAll()`), cambia la fuente activa, limpia resultados externos y lanza la carga del dispositivo si corresponde.
- **`updateSourceUi()`**: muestra u oculta la barra de búsqueda externa, los modos musicales y los filtros según si estás en `LIBRARY` o en una fuente externa.
- **`toggleFavorite(main, trackId)`**: guarda el cambio de favorito en Firestore y actualiza el usuario local.
- **`renderState(state)`**: refresca portada, título, subtítulo, estado (`CARGANDO...`, `♪ SONANDO`, `EN PAUSA`), barra `SeekBar`, tiempos, errores y la lista del `RecyclerView` usando un `listFingerprint` para no repintar innecesariamente cada 500 ms.
- **`searchExternalTracks()`**: consulta `SoundAzarPlayerManager.searchExternal(...)`, transforma los resultados en objetos `Track` con `sourceType = "external"` y los muestra en la lista.
- **`styleModeButton(...)`**, **`styleFilterButton(...)`** y **`formatSec(sec)`**: aplican estilos visuales activos/inactivos y formatean segundos a `m:ss`.
- **`onDestroyView()`**: limpia listeners y `_binding`.

##### `ui/player/TrackAdapter.kt`
- **`class TrackAdapter`**: adaptador de `RecyclerView` reutilizado tanto en `PlayerFragment` (`adminMode = false`) como en `AdminFragment` (`adminMode = true`).
  - `submit(tracks, favIds, activeId)`: actualiza los datos de la lista y notifica el repintado (`notifyDataSetChanged()`).
  - `onCreateViewHolder(...)`: infla `ItemTrackBinding` para cada fila.
  - `onBindViewHolder(...)`: pinta portada (`CoverLoader`), título, subtítulo, modo, etiqueta de origen (`YT`, `MP3` o fuente externa), resalta la pista activa y muestra el botón de favorito (en modo reproductor) o los botones Editar/Eliminar (en modo administrador).

---

#### 3.8 Paquete `ui/profile/` (Perfil de usuario)

##### `ui/profile/ProfileFragment.kt`
- **`pickPhotoLauncher`**: abre el selector de archivos del sistema (`ActivityResultContracts.OpenDocument`) filtrado a `image/*` para elegir nueva foto de perfil.
- **`onViewCreated(...)`**: configura el desplegable de modo favorito y conecta los botones de cambiar foto, quitar foto, guardar cambios y cerrar sesión.
- **`populate(user)`**: rellena los campos del formulario con los datos actuales del usuario y muestra la foto o iniciales.
- **`uploadProfilePhoto(main, uri, remove)`**: llama a `repo.updateProfilePhoto(...)` y actualiza el usuario en `MainActivity`.
- **`saveChanges(main)`**: envía nombre, `@usuario`, correo, modo favorito, biografía y nueva contraseña opcional a `repo.updateProfile(...)`.
- **`setLoading(loading)`** y **`onDestroyView()`**: controlan el estado visual de carga y limpian recursos.

---

#### 3.9 Paquete `ui/admin/` (Panel de administración)

##### `ui/admin/AdminFragment.kt`
Pantalla exclusiva para administradores dividida en dos sub-pestañas: **Usuarios** y **Catálogo Musical**.

- **`pickMp3Launcher`**, **`pickCoverLauncher`** y **`pickEditCoverLauncher`**: selectores de documentos del sistema para elegir archivos `audio/*` e `image/*`.
- **`tracksStateListener`**: escucha los cambios del catálogo y muestra solo las pistas personalizadas (`isCustomTrack`) evitando repintados duplicados con `lastCatalogFingerprint`.
- **`onViewCreated(...)`**: verifica que `currentUser.isAdmin == true` (si no, redirige a Inicio), inicializa los adaptadores `UsersAdminAdapter` y `TrackAdapter`, conecta el buscador de usuarios (`doAfterTextChanged`), observa todos los usuarios en tiempo real (`repo.observeAllUsers`) y configura el formulario de publicación de canciones.
- **`showSection(users)`** y **`setSourceMode(mode)`**: alternan entre las pestañas *Usuarios/Catálogo* y entre origen *YouTube/MP3*.
- **`applyUserFilter()`**: filtra la lista de usuarios por nombre completo, `@usuario` o correo.
- **`confirmRoleChange(...)`** y **`confirmDeleteUser(...)`**: muestran diálogos de confirmación (`MaterialAlertDialogBuilder`) antes de cambiar rol o borrar una cuenta en Firestore.
- **`publishTrack(main)`** y **`resetUploadForm()`**: publican la pista en Firebase (`addYouTubeTrack` o `addMp3Track`) y limpian el formulario.
- **`showEditTrackDialog(main, track)`**: abre un diálogo con `DialogEditTrackBinding` para editar título, modo, enlace de YouTube y portada (o eliminar portada) llamando a `repo.updateTrack(...)`.
- **`confirmDeleteTrack(main, track)`**: pide confirmación antes de ejecutar `repo.deleteTrack(...)`.
- **`queryDisplayName(uri)`**: consulta `OpenableColumns.DISPLAY_NAME` para mostrar el nombre real del archivo MP3 o imagen seleccionada.
- **`onDestroyView()`**: detiene la escucha de usuarios/pistas y libera referencias.

##### `ui/admin/UsersAdminAdapter.kt`
- **`class UsersAdminAdapter`**: adaptador de `RecyclerView` para la lista de cuentas registradas en `AdminFragment`.
  - `submit(list)`: actualiza la lista filtrada de usuarios.
  - `onBindViewHolder(...)`: muestra avatar, nombre (marcando `(Tú)` en la cuenta propia), `@usuario • correo`, insignia `ADMIN` / `OYENTE` y botones para cambiar rol o eliminar (deshabilitados para la propia cuenta del administrador activo).

---

### 4. Palabras clave e instrucciones Kotlin/Android más usadas en este proyecto

Si estás estudiando el código `.kt` en Android Studio, estas son las instrucciones clave que aparecen repetidamente en `SoundAzar`:

- **`object Nombre`**: crea una única instancia global compartida en toda la app (usado en `SoundAzarPlayerManager` y `CoverLoader`).
- **`data class`**: clase pensada para guardar datos (`Track`, `User`, `State`), que genera automáticamente `copy()`, `equals()` y `toString()`.
- **`sealed class`**: jerarquía cerrada de tipos usada en `YouTubeCommand` para que el `when` controle todos los comandos posibles.
- **`suspend fun`**: función asíncrona que puede pausarse sin bloquear la pantalla mientras espera red, disco o Firebase.
- **`lifecycleScope.launch` / `viewLifecycleOwner.lifecycleScope.launch`**: lanza una corrutina atada al ciclo de vida de la Activity o Fragment (se cancela automáticamente si se cierra la pantalla).
- **`withContext(Dispatchers.IO)` / `Dispatchers.Default`**: cambia el hilo de ejecución a entrada/salida (red, archivos, `MediaStore`) o cálculo intensivo (síntesis PCM, Base64).
- **`.await()`**: espera el resultado de una tarea de Firebase (`Task`) dentro de una corrutina sin usar callbacks anidados.
- **`addSnapshotListener`**: suscribe una consulta de Cloud Firestore en tiempo real (avisa automáticamente si cambia cualquier usuario o canción).
- **`registerForActivityResult(...)`**: forma moderna en Android de pedir permisos (`RequestPermission`), seleccionar archivos (`OpenDocument`) o recibir resultados de Google Sign-In (`StartActivityForResult`).
- **`ViewBinding` (`Activity*Binding` / `Fragment*Binding`)**: enlaza los archivos XML de `res/layout/` con Kotlin de forma segura sin `findViewById`.
- **`runCatching { ... }`**: ejecuta un bloque capturando excepciones de forma segura sin cerrar la app por un error puntual.
- **`require(...)`**: valida condiciones obligatorias (por ejemplo longitud de contraseña o permisos de admin) y lanza `IllegalArgumentException` con un mensaje si no se cumplen.
