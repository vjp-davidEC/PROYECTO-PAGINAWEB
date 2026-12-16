# Documentación del Desarrollo — SoundAzar

**Proyecto:** SoundAzar — Aplicación de reproducción de audio, autenticación y administración de usuarios  
**Autores:** David Escudero Coca y José Andrés Tarrero Méndez  
**Plataforma:** Aplicación Web interactiva con interfaz móvil (`movil.html` / `aplicacion.html`) conectada a **Firebase Authentication** y **Cloud Firestore** (`soundazar-2dam`)  
**Fecha:** Diciembre 2026

---

## Índice

1. [Introducción y Objetivo del Desarrollo](#1-introducción-y-objetivo-del-desarrollo)
2. [Identidad Visual y Diseño de la Aplicación](#2-identidad-visual-y-diseño-de-la-aplicación)
3. [Tecnologías Utilizadas y Arquitectura del Proyecto](#3-tecnologías-utilizadas-y-arquitectura-del-proyecto)
4. [Alta, Configuración y Conexión de los Servicios en la Nube (Firebase)](#4-alta-configuración-y-conexión-de-los-servicios-en-la-nube-firebase)
5. [Soluciones Implementadas — Parte Usuario](#5-soluciones-implementadas--parte-usuario)
6. [Soluciones Implementadas — Parte Administrador](#6-soluciones-implementadas--parte-administrador)
7. [Funcionalidades de Audio y Experiencia Móvil Interactiva](#7-funcionalidades-de-audio-y-experiencia-móvil-interactiva)
8. [Pruebas Realizadas y Evidencias (Capturas del Proceso y Ejecución)](#8-pruebas-realizadas-y-evidencias-capturas-del-proceso-y-ejecución)
9. [Conclusiones](#9-conclusiones)

---

## 1. Introducción y Objetivo del Desarrollo

**SoundAzar** es una aplicación centrada en la reproducción de audio en segundo plano (música por modos *Chill*, *Gym* y *Study*, sesiones MP3 y audio de YouTube) combinada con un sistema completo de gestión de cuentas y permisos.

Partiendo de la base y presentación construidas en las semanas anteriores (`index.html`), en esta fase del desarrollo se ha implementado la aplicación funcional completa cumpliendo todos los requisitos planteados:

- Definición e integración de la **identidad visual** propia (icono oficial, imagen de bienvenida, fondo de bloqueo y paleta cromática).
- **Alta y conexión con servicios en la nube** (**Firebase Authentication** y **Cloud Firestore**) para la persistencia real de usuarios, perfiles, favoritos y catálogo musical.
- **Parte Usuario:** registro con datos propios de la aplicación, inicio de sesión, pantalla de bienvenida personalizada con `@usuario`, modificación completa de datos personales (incluyendo foto de perfil) y control estricto de tipos de usuario.
- **Parte Administrador:** soporte para varios administradores, visualización en tiempo real de todos los usuarios registrados, cambio de roles, eliminación de cuentas y administración del catálogo musical.

---

## 2. Identidad Visual y Diseño de la Aplicación

Toda la interfaz mantiene una estética oscura moderna con acentos neón coherentes en la web principal, la pantalla de bienvenida, el reproductor y el panel de administración.

### 2.1 Recursos gráficos propios (`img/`)

| Recurso | Ruta en el proyecto | Uso dentro de la aplicación |
| --- | --- | --- |
| **Icono oficial** | `img/soundazar-logo.png` | Favicon del navegador, icono lanzador de la app en el menú móvil, barra superior, Splash Screen y portada por defecto de pistas. |
| **Imagen de bienvenida** | `img/soundazar-welcome.jpg` | Banner principal con auriculares neón y ondas sonoras mostrado en el Splash Screen, cabecera de Login y Pantalla de Bienvenida. |
| **Fondo de pantalla de bloqueo** | `img/android-wallpaper.jpg` | Fondo oscuro estilo Android 15 mostrado en la pantalla de bloqueo cuando no hay música activa. |

### 2.2 Paleta de colores oficial

| Elemento / Rol visual | Código Hex | Aplicación en la interfaz |
| --- | --- | --- |
| Fondo principal oscuro | `#030712` | Fondo general de la aplicación y pantallas del dispositivo. |
| Paneles y tarjetas | `#0b1120` / `#121a2e` | Contenedores, formularios, tarjetas de perfil y biblioteca musical. |
| Cian neón (primario) | `#00e5e9` | Botones principales, enlaces activos, estados seleccionados e iconos de navegación. |
| Morado eléctrico (secundario) | `#bc13fe` | Degradados de botones, bordes del icono oficial y detalles visuales. |
| Rosa neón (destacado Admin) | `#ff007f` | Etiquetas y accesos exclusivos del rol **Administrador**. |
| Verde neón (estado activo) | `#00ff91` | Indicadores de reproducción activa e insignia del rol **Oyente**. |
| Texto principal / secundario | `#f8fafc` / `#9aa9c0` | Jerarquía tipográfica de alto contraste sobre fondo oscuro. |

### 2.3 Tipografía

- **`Orbitron`:** títulos, marca *SOUNDAZAR*, reloj del dispositivo y etiquetas destacadas.
- **`Inter`:** textos de lectura, formularios, listados y controles interactivos.
- **`JetBrains Mono`:** consola de registro de eventos en directo (`Logcat`) e identificadores técnicos.

---

## 3. Tecnologías Utilizadas y Arquitectura del Proyecto

### 3.1 Stack tecnológico

| Tecnología | Función desempeñada en SoundAzar |
| --- | --- |
| **HTML5** | Estructura semántica de las tres vistas web: presentación (`index.html`), aplicación móvil directa (`movil.html`) y entorno interactivo con consola de registro (`aplicacion.html`). |
| **CSS3** | Diseño adaptable, variables CSS (`:root`), degradados neón, efecto cristal translúcido (`backdrop-filter`) y estilos del dispositivo móvil simulado. |
| **JavaScript (ES6+ modular)** | Lógica de pantallas, navegación interna, validaciones de formularios, control de sesiones, gestión de eventos y sincronización en tiempo real con Firebase. |
| **Firebase Authentication** | Servicio de autenticación en la nube para alta de usuarios, inicio de sesión con **Correo/Contraseña** y acceso con **Google (`GoogleAuthProvider`)**, además de persistencia de sesión y cambio de clave. |
| **Cloud Firestore** | Base de datos NoSQL en tiempo real donde se almacenan los perfiles de usuario (`/users`), sus favoritos, su foto de perfil y el catálogo musical (`/tracks` + bloques `/chunks`). |
| **Web Audio API, HTML5 Audio, YouTube IFrame API y Media Session API** | Motor de audio unificado (`js/audio.js`) que reproduce pistas sintetizadas originales, archivos MP3 desde Firestore/URL y flujos de solo audio de YouTube (`youtube-nocookie.com`), con compatibilidad móvil (iPhone/Android) y controles en la pantalla de bloqueo real mediante `navigator.mediaSession`. |
| **IndexedDB y LocalStorage** | Caché local en navegador para acelerar la reproducción de archivos MP3 descargados desde Firebase y respaldo offline en caso de falta de conectividad. |

### 3.2 Organización de archivos y carpetas

El proyecto está organizado separando los documentos HTML en la raíz y agrupando cada tipo de recurso en su propia carpeta (`img/`, `css/` y `js/`):

```text
PROYECTO-PAGINAWEB/
├── index.html                  # Página principal de presentación de SoundAzar
├── movil.html                  # Acceso directo a la aplicación móvil interactiva
├── aplicacion.html             # Entorno interactivo con consola de registro (acceso restringido)
├── DOCUMENTACION.md            # Documentación técnica del proyecto
├── img/
│   ├── soundazar-logo.png      # Icono oficial de la aplicación
│   ├── soundazar-welcome.jpg   # Imagen de bienvenida
│   └── android-wallpaper.jpg   # Fondo de pantalla de bloqueo sin música
├── css/
│   ├── index.css               # Estilos de la página principal
│   ├── movil.css               # Estilos de la vista móvil directa
│   ├── aplicacion.css          # Estilos de la puerta de acceso y vista ampliada
│   └── emulator.css            # Estilos del dispositivo móvil, pantallas de la app y reproductor
└── js/
    ├── firebase-config.js      # Configuración del proyecto Firebase y correos administradores
    ├── db.js                   # Capa de datos: Firebase Auth, Firestore, caché MP3 y validaciones
    ├── audio.js                # Motor de reproducción (Web Audio Synth + MP3 + YouTube)
    ├── emulator.js             # Interfaz móvil interactiva, pantallas de usuario/admin y bloqueo
    ├── kotlin-files.js         # Visor interactivo de archivos de arquitectura del proyecto
    ├── index.js                # Menú adaptable de la web principal
    ├── movil.js                # Inicialización de la vista móvil directa
    └── aplicacion.js           # Control de acceso por cuenta autorizada a la vista con consola
```

---

## 4. Alta, Configuración y Conexión de los Servicios en la Nube (Firebase)

Para guardar los datos de forma persistente y compartida entre distintos dispositivos y navegadores, se han dado de alta y configurado los servicios de **Google Firebase** bajo el proyecto **`soundazar-2dam`**.

### 4.1 Proceso de alta paso a paso

1. **Creación del proyecto en Firebase Console:**
   - Acceso a [Firebase Console](https://console.firebase.google.com/) y creación del proyecto `soundazar-2dam`.
   - Registro de una aplicación Web (`</>`) para obtener el objeto de configuración (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
   - Copia de las credenciales en `js/firebase-config.js`.
2. **Activación de Firebase Authentication:**
   - En **Compilación → Authentication → Sign-in method** se habilitaron dos proveedores:
     - **Correo electrónico y contraseña.**
     - **Google (`GoogleAuthProvider`).**
   - En **Authentication → Settings → Authorized domains** se autorizaron `localhost`, `127.0.0.1` (para pruebas locales) y el dominio de despliegue en GitHub Pages (`*.github.io`).
3. **Activación de Cloud Firestore:**
   - En **Compilación → Firestore Database** se creó la base de datos en región europea (`eur3` / `europe-southwest1`).
   - Se publicaron reglas de seguridad específicas en el servidor para impedir escaladas de privilegios o borrados no autorizados.

### 4.2 Modelo de datos en Cloud Firestore

#### Colección `/users/{uid}`

Cada usuario registrado tiene un documento identificado por su `uid` de Firebase Authentication:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` / `uid` | `string` | Identificador único del usuario generado por Firebase Auth. |
| `fullName` | `string` | Nombre completo del usuario. |
| `username` / `usernameLower` | `string` | Nombre de usuario único (`@usuario`) y versión en minúsculas para búsquedas sin duplicados. |
| `email` | `string` | Correo electrónico asociado a la cuenta. |
| `role` | `string` | Tipo de usuario: `"user"` (*Oyente*) o `"admin"` (*Administrador*). |
| `favoriteMode` | `string` | Modo musical favorito (`"chill"`, `"gym"`, `"study"` o `"podcast"`). |
| `bio` | `string` | Biografía breve personal (máximo 140 caracteres). |
| `avatarColor` | `string` | Degradado elegido para el avatar cuando no se usa foto propia. |
| `photoURL` | `string` | Foto de perfil (imagen comprimida JPEG en Data URL o foto de Google). |
| `favorites` | `array<string>` | Lista de IDs de canciones marcadas como favoritas (`★`). |
| `provider` | `string` | Método de acceso (`"password"` o `"google"`). |
| `createdAt` / `lastLogin` | `string (ISO)` | Fechas de registro y último acceso. |

#### Colección `/tracks/{trackId}` y subcolección `/tracks/{trackId}/chunks/{index}`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | `string` | Identificador único de la pista (`trk_youtube_...` o `trk_mp3_...`). |
| `title` / `sub` | `string` | Título de la canción y subtítulo descriptivo. |
| `mode` / `category` | `string` | Modo asignado (`"chill"`, `"gym"` o `"study"`) y etiqueta de categoría. |
| `sourceType` | `string` | Origen del audio: `"youtube"` o `"mp3"`. |
| `youtubeId` / `audioUrl` | `string` | ID de vídeo de YouTube o URL directa de archivo MP3. |
| `coverUrl` | `string` | Portada personalizada comprimida en JPEG Base64 o miniatura de YouTube. |
| `chunkCount` / `mimeType` | `number` / `string` | Número de bloques de 450 KB almacenados en la subcolección `/chunks` para archivos MP3 locales (hasta 10 MB) sin superar el límite de 1 MB por documento de Firestore. |
| `author` / `createdAt` | `string` | Administrador que publicó la canción y fecha de alta. |

### 4.3 Reglas de seguridad publicadas en Firestore

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }
    function isAdminEmail() {
      return isSignedIn() && request.auth.token.email in [
        'descuderoc03@informatica.iesvalledeljerteplasencia.es',
        'jatarrerom01@informatica.iesvalledeljerteplasencia.es'
      ];
    }
    function isAdmin() {
      return isAdminEmail() || (
        isSignedIn() &&
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin'
      );
    }

    // Colección de usuarios
    match /users/{userId} {
      // Lectura permitida para resolver @usuario en el login y cargar perfiles
      allow read: if true;
      // Alta del propio perfil tras registrarse en Firebase Auth
      allow create: if isSignedIn() && request.auth.uid == userId;
      // El usuario solo edita sus propios datos sin poder cambiar su rol a admin;
      // el administrador puede modificar cualquier rol
      allow update: if isAdmin() || (
        isSignedIn() &&
        request.auth.uid == userId &&
        request.resource.data.role == resource.data.role
      );
      // Solo un Administrador puede eliminar usuarios
      allow delete: if isAdmin();
    }

    // Colección del catálogo musical y bloques MP3
    match /tracks/{trackId} {
      allow read: if true;
      allow create, update, delete: if isAdmin();

      match /chunks/{chunkId} {
        allow read: if true;
        allow create, update, delete: if isAdmin();
      }
    }
  }
}
```

### 4.4 Conexión desde el código (`js/firebase-config.js` y `js/db.js`)

- Se cargan los SDK oficiales de Firebase (`firebase-app-compat`, `firebase-auth-compat` y `firebase-firestore-compat`).
- Al iniciar `SoundAzarDB.init()`, la aplicación inicializa `firebase.initializeApp(SOUNDAZAR_FIREBASE_CONFIG)`, escucha el estado de sesión con `onAuthStateChanged` y abre suscripciones en tiempo real (`onSnapshot`) sobre `/tracks` y (si el usuario es administrador) sobre `/users`.
- Cada operación queda registrada en el historial de eventos para facilitar la depuración y verificación en pruebas.

---

## 5. Soluciones Implementadas — Parte Usuario

Se han cubierto íntegramente los 5 puntos solicitados para la parte de usuario:

### 5.1 Registro de usuario

En la pantalla de **Registro**, un nuevo usuario puede crear su cuenta introduciendo los datos estimados necesarios para personalizar su experiencia en SoundAzar:

- **Nombre completo** (mín. 2 caracteres).
- **Nombre de usuario (`@usuario`)** (entre 3 y 24 caracteres alfanuméricos, `.` `_` `-`; se comprueba en Firestore que no exista otro igual mediante `usernameLower`).
- **Correo electrónico** (validado por formato y unicidad en Firebase Auth).
- **Contraseña y confirmación** (mín. 6 caracteres, comprobación de coincidencia).
- **Modo musical favorito** (*Chill & Lo-Fi*, *Gym & Energía*, *Study & Focus* o *Podcasts*).
- **Biografía breve** (opcional, hasta 140 caracteres).

Al pulsar **Registrarme y Entrar**, `db.register()` crea las credenciales en Firebase Authentication, guarda el perfil completo en `/users/{uid}` asignando el rol correspondiente (por defecto `"user"` salvo que el correo pertenezca a la lista de administradores) e inicia sesión automáticamente.

### 5.2 Acceso a la aplicación (Inicio de sesión)

Desde la pantalla de **Login**, el usuario dispone de dos formas de acceso:

1. **Correo o `@usuario` + contraseña:** si el usuario escribe un `@usuario`, el sistema consulta `/users` por `usernameLower` para localizar su correo y ejecuta `signInWithEmailAndPassword()`.
2. **Continuar con Google:** mediante `signInWithPopup(new GoogleAuthProvider())`. Si es la primera vez que entra con Google, se genera automáticamente su documento en `/users/{uid}` con un `@usuario` único y su foto de Google.

Además, si un administrador ha eliminado previamente el documento del usuario en Cloud Firestore, el sistema cierra su sesión y bloquea el acceso informando de que la cuenta fue eliminada.

### 5.3 Pantalla de bienvenida personalizada

Tras iniciar sesión o registrarse, la aplicación muestra la **Pantalla de Bienvenida**, que incluye:

- La imagen oficial de bienvenida (`img/soundazar-welcome.jpg`).
- El avatar o foto de perfil del usuario.
- El saludo personalizado **`¡Bienvenido/a, @usuario!`**.
- Insignia visual del tipo de usuario (**OYENTE** en verde o **ADMINISTRADOR** en rosa) y de su modo musical favorito.
- Indicadores en vivo (*Favoritos*, *Pistas disponibles* y estado conectado a *Firebase*) y tarjetas de acceso directo al **Reproductor**, a **Cambiar mis datos** y (solo si es administrador) al **Panel de Administración**.

### 5.4 Modificación de datos personales

Desde la pestaña **Perfil** (`Mi Perfil`), cualquier usuario autenticado puede modificar sus datos y guardarlos en tiempo real en Firebase:

- **Foto de perfil personalizable:** pulsando directamente sobre el avatar con el icono de cámara se puede seleccionar una imagen del dispositivo (se comprime automáticamente a JPEG 320 px para guardarse de forma ligera en `photoURL`), y eliminarla con el botón **Quitar foto** para volver a las iniciales con degradado.
- **Color de avatar** (5 degradados seleccionables).
- **Nombre completo, `@usuario`** (verificando que no esté ocupado por otra cuenta), **correo electrónico**, **modo musical favorito**, **biografía** y **nueva contraseña** (opcional).
- El campo **Tipo de cuenta** se muestra en modo solo lectura para impedir que un usuario normal modifique su propio rol.

### 5.5 Control de tipos de usuario

SoundAzar diferencia y controla dos tipos de usuario en tres capas simultáneas (**interfaz**, **lógica en `js/db.js`** y **reglas de seguridad en Firestore**):

| Funcionalidad | Oyente (`user`) | Administrador (`admin`) |
| --- | :---: | :---: |
| Registro, login (correo/Google) y pantalla de bienvenida | Sí | Sí |
| Escuchar música, guardar favoritos y editar perfil/foto | Sí | Sí |
| Acceso a la pestaña **Admin** | **Oculta y bloqueada** | **Sí** |
| Ver el listado completo de usuarios registrados | No | **Sí** |
| Cambiar el rol de otros usuarios (`Oyente ↔ Admin`) | No | **Sí** |
| Eliminar cuentas de otros usuarios | No | **Sí** |
| Añadir, modificar y eliminar canciones del catálogo | No | **Sí** |

---

## 6. Soluciones Implementadas — Parte Administrador

Se han implementado los 3 requisitos obligatorios de administración y se ha ampliado con la gestión del catálogo musical:

### 6.1 Existencia de uno o varios administradores

- El proyecto define inicialmente **dos cuentas administradoras** en `SOUNDAZAR_ADMIN_EMAILS` (`descuderoc03@informatica.iesvalledeljerteplasencia.es` y `jatarrerom01@informatica.iesvalledeljerteplasencia.es`), que reciben automáticamente el rol `admin` al acceder por correo o Google.
- Además, cualquier administrador puede promocionar a otros usuarios a **Administrador** o devolverlos a **Oyente** desde el propio panel, permitiendo múltiples administradores activos.

### 6.2 Visualización de usuarios existentes

En el **Panel de Administración → Usuarios**:

- Se consultan todos los documentos de `/users` en tiempo real mediante `onSnapshot`.
- Se muestran **contadores en directo** (*Total de usuarios*, *Administradores* y *Oyentes*).
- Incluye **buscador instantáneo** (por nombre, `@usuario` o correo) y **filtros por rol** (*Todos*, *Admins*, *Oyentes*).
- Cada tarjeta de usuario muestra su foto/avatar, nombre completo, `@usuario`, correo, fecha de alta y selector de rol.

### 6.3 Eliminación de usuarios

- Cada cuenta distinta de la del propio administrador activo incluye un botón **Eliminar**.
- Al pulsarlo se abre un **diálogo de confirmación** antes de ejecutar `db.collection('users').doc(uid).delete()`.
- **Protecciones implementadas:**
  - Un administrador no puede eliminarse a sí mismo ni degradar su propio rol mientras está en sesión.
  - El sistema impide dejar la aplicación sin ningún administrador activo.

### 6.4 Gestión exclusiva del Catálogo Musical (Ampliación)

En el **Panel de Administración → Catálogo Musical** (inaccesible para oyentes):

- **Publicar canciones:** permite añadir nuevas pistas mediante enlace de **YouTube** o archivo **MP3** (subido en bloques a Firestore o por URL directa), eligiendo portada personalizada y modo (*Chill*, *Gym* o *Study*).
- **Modificar canciones:** permite editar el título, el modo musical, el enlace de YouTube y cambiar o quitar la portada de cualquier pista personalizada.
- **Eliminar canciones:** borra la pista y todos sus bloques de audio (`/chunks`) en Cloud Firestore con confirmación previa.

---

## 7. Funcionalidades de Audio y Experiencia Móvil Interactiva

Para ofrecer una aplicación realista y completa acorde a la temática de SoundAzar:

- **Reproductor ordenado `CHILL → GYM → STUDY`:** las pistas se ordenan secuencialmente por modo (con las canciones personalizadas primero dentro de cada categoría), respetando ese mismo orden al pulsar **Siguiente** y **Anterior**.
- **Tres fuentes de audio integradas:** archivos MP3 almacenados en Firestore, streams de solo audio de YouTube (con barra de progreso y salto automático) y pistas originales sintetizadas con Web Audio API.
- **Favoritos sincronizados (`★`):** guardados en `/users/{uid}.favorites` con filtro `Todas` / `★ Favs`.
- **Controles de dispositivo simulado:** pantalla de inicio, vista de apps recientes (donde cerrar la app detiene la reproducción y retira el reproductor del escritorio) y **pantalla de bloqueo**:
  - Sin música activa: muestra el reloj sobre el fondo de pantalla de Android (`img/android-wallpaper.jpg`).
  - Con música activa: muestra un reproductor a pantalla completa con la portada grande, barra de progreso interactiva, estrella de favorito, anterior, pausa/play, siguiente y botón aleatorio.

### 7.1 Adaptación a dispositivos móviles reales (iPhone y Android)

Además del uso en escritorio, la aplicación está optimizada para ejecutarse directamente desde el navegador de un teléfono real (**iOS Safari** en iPhone y **Chrome** en Android):

- **Vista móvil a pantalla completa (`movil.html`):** en pantallas de hasta `768px` la interfaz ocupa `100dvh × 100vw` (`viewport-fit=cover`) dejando un margen limpio de `2px` alrededor, sin barras de desplazamiento exteriores ni elementos sobrantes.
- **Consulta de código en móvil (`aplicacion.html`):** en pantallas móviles se ocultan los paneles de escritorio y se muestra únicamente el explorador y visor táctil de archivos Kotlin (`.kt`) y Gradle (`build.gradle.kts`).
- **Audio real en iPhone y Android (`js/audio.js`):**
  - Desbloqueo síncrono de `AudioContext` y `<audio>` en el primer toque para cumplir las políticas de reproducción de iOS Safari y Android Chrome.
  - Atributo `playsinline` en `<audio>` y precarga de la API de YouTube (`youtube-nocookie.com`) en un contenedor invisible de `200×200` dentro del viewport.
  - Integración con **`navigator.mediaSession`** para mostrar título, artista, portada y botones *Play/Pausa/Anterior/Siguiente* en la pantalla de bloqueo y centro de control reales del teléfono.
- **Código comentado:** todos los archivos dentro de `js/` incluyen comentarios breves en español explicando cada módulo y función principal para facilitar su mantenimiento y exposición técnica.

---

## 8. Pruebas Realizadas y Evidencias (Capturas del Proceso y Ejecución)

### 8.1 Matriz de pruebas verificadas

| N.º | Caso de prueba | Resultado esperado | Estado |
| :-: | --- | --- | :-: |
| 1 | Registro de nuevo usuario con todos los campos | Cuenta creada en Firebase Auth + documento creado en `/users/{uid}` con rol `user` y acceso a Bienvenida. | Correcto |
| 2 | Registro con `@usuario` o correo ya existente | Mensaje de error claro impidiendo duplicados. | Correcto |
| 3 | Inicio de sesión con correo/usuario y con Google | Sesión iniciada y saludo `¡Bienvenido/a, @usuario!`. | Correcto |
| 4 | Edición de nombre, modo favorito, biografía y foto de perfil | Cambios reflejados al instante en la app y guardados en Cloud Firestore. | Correcto |
| 5 | Acceso como Oyente | Pestaña Admin oculta; sin acceso a gestión de usuarios ni edición de canciones. | Correcto |
| 6 | Acceso como Administrador → Ver usuarios | Listado en vivo de `/users`, contadores, buscador y filtros operativos. | Correcto |
| 7 | Cambio de rol y eliminación de usuario por Administrador | Rol actualizado / documento eliminado en Firestore tras confirmar; bloqueo si ese usuario intenta volver a entrar. | Correcto |
| 8 | Publicación, modificación y eliminación de canciones (Admin) | Pistas sincronizadas en `/tracks` y reproducibles en orden `CHILL → GYM → STUDY`. | Correcto |
| 9 | Uso y reproducción en móvil real (iPhone y Android) | `movil.html` a pantalla completa (margen `2px`), audio funcional con `Media Session` y `aplicacion.html` mostrando solo archivos Kotlin y Gradle. | Correcto |

### 8.2 Capturas de pantalla del proceso y ejecución

#### A. Capturas del proceso de desarrollo y configuración de servicios

1. **Captura 1 — Proyecto `SoundAzar` y registro de apps en Firebase Console.**

![Captura 1 - Proyecto Firebase](img_entregables/01_firebase_proyecto.png)

2. **Captura 2 — Firebase Authentication con Correo/Contraseña y Google habilitados.**

![Captura 2 - Firebase Authentication](img_entregables/02_firebase_auth.png)

3. **Captura 3 — Cloud Firestore mostrando las colecciones `tracks`, `users` y la subcolección `chunks` en región `eur3`.**

![Captura 3 - Colecciones de Cloud Firestore](img_entregables/03_firestore_colecciones.png)

4. **Captura 4 — Estructura ordenada del proyecto (`css/`, `img/`, `img_entregables/`, `js/` y archivos HTML).**

![Captura 4 - Estructura del proyecto](img_entregables/04_estructura_proyecto.png)

#### B. Capturas de la ejecución del programa

5. **Captura 5 — Web principal (`index.html`) con icono oficial, paleta neón y acceso a la aplicación.**

![Captura 5 - Web principal](img_entregables/05_web_principal.png)

6. **Captura 6 — Pantalla de Inicio de Sesión con correo/`@usuario`, contraseña y acceso con Google.**

![Captura 6 - Inicio de Sesión](img_entregables/06_inicio_sesion.png)

7. **Captura 7 — Pantalla de Bienvenida personalizada tras iniciar sesión con Google como Administrador (`@descuderoc03`).**

![Captura 7 - Bienvenida con Google Admin](img_entregables/07_bienvenida_google_admin.png)

8. **Captura 8 — Pantalla de Perfil editando datos personales, foto de perfil y confirmación de guardado en Firebase.**

![Captura 8 - Edición de Perfil](img_entregables/08_perfil_editar_datos.png)

9. **Captura 9 — Vista de Administrador actualizada (4 pestañas incluyendo `Admin` y tarjeta de acceso al Panel de Administración).**

![Captura 9 - Bienvenida Administrador](img_entregables/09_bienvenida_admin_actualizada.png)

10. **Captura 10 — Control de roles: registro y bienvenida de usuario Oyente (`@elvis_gomezz`), sin acceso a la pestaña ni al panel `Admin`.**

![Captura 10 - Bienvenida Oyente tras registro](img_entregables/10_bienvenida_oyente_registro.png)

11. **Captura 11 — Panel de Administración: listado en vivo de usuarios registrados, contadores, buscador, filtros y selector de rol.**

![Captura 11 - Panel Admin Listado de Usuarios](img_entregables/11_admin_listado_usuarios.png)

12. **Captura 12 — Panel de Administración tras eliminar al usuario `@elvis_gomezz` con actualización inmediata de contadores y listado.**

![Captura 12 - Panel Admin Usuario Eliminado](img_entregables/12_admin_usuario_eliminado.png)

13. **Captura 13 — Panel de Administración: gestión del Catálogo Musical (publicación YouTube/MP3, edición y borrado).**

![Captura 13 - Panel Admin Catálogo Musical](img_entregables/13_admin_catalogo_musical.png)

14. **Captura 14 — Reproductor musical en modo GYM y biblioteca ordenada por categorías.**

![Captura 14 - Reproductor Modo Gym](img_entregables/14_reproductor_gym.png)

15. **Captura 15 — Reproductor musical en modo CHILL reproduciendo pista MP3 desde Firebase con favorito activo (`★`).**

![Captura 15 - Reproductor Activo](img_entregables/15_reproductor_chill_activo.png)

16. **Captura 16 — Pantalla de bloqueo del dispositivo con reproductor a pantalla completa, portada y controles multimedia.**

![Captura 16 - Pantalla de Bloqueo](img_entregables/16_pantalla_bloqueo_reproductor.png)

#### C. Capturas de la ejecución en la aplicación Android nativa

17. **Captura 17 — Icono oficial corporativo de SoundAzar instalado en el lanzador de Android.**

![Captura 17 - Icono SoundAzar en Android](img_entregables/17_android_icono_app.png)

18. **Captura 18 — Pantalla de Inicio de Sesión en la app Android nativa (correo/`@usuario`, contraseña, Google y acceso a registro).**

![Captura 18 - Login en Android Nativo](img_entregables/18_android_login.jpg)

19. **Captura 19 — Pantalla de Registro (`Crear cuenta SoundAzar`) en Android con validación de campos, modo favorito y biografía.**

![Captura 19 - Registro en Android Nativo](img_entregables/19_android_registro.png)

20. **Captura 20 — Pantalla de Bienvenida personalizada en Android para usuario Oyente (`¡Bienvenido/a, @pedrox!`), sin pestaña `Admin`.**

![Captura 20 - Bienvenida Oyente en Android](img_entregables/20_android_bienvenida_oyente.jpg)

21. **Captura 21 — Reproductor musical en Android nativo con pestañas `Biblioteca`, `Dispositivo` y `YouTube` y modos `CHILL / GYM / STUDY`.**

![Captura 21 - Reproductor Biblioteca en Android](img_entregables/21_android_reproductor_biblioteca.jpg)

22. **Captura 22 — Panel de Administración en Android: listado en vivo de usuarios, contadores, buscador, cambio de rol y eliminación.**

![Captura 22 - Panel Admin Usuarios en Android](img_entregables/22_android_admin_usuarios.jpg)

23. **Captura 23 — Panel de Administración en Android: gestión del Catálogo Musical (publicar, editar y eliminar pistas YouTube/MP3).**

![Captura 23 - Panel Admin Catálogo en Android](img_entregables/23_android_admin_catalogo.jpg)

24. **Captura 24 — Buscador y reproductor de YouTube integrado directamente en la aplicación Android nativa.**

![Captura 24 - Reproductor YouTube en Android](img_entregables/24_android_reproductor_youtube.jpg)

---

## 9. Conclusiones

Con esta implementación se han cumplido todos los objetivos técnicos y funcionales establecidos para el desarrollo de **SoundAzar**: la aplicación cuenta con identidad visual propia, autenticación segura con correo y Google mediante Firebase Authentication, persistencia real en Cloud Firestore, separación estricta de permisos entre **Oyentes** y **Administradores**, edición completa de perfil con foto personalizable, gestión completa de usuarios y catálogo musical, y una experiencia móvil interactiva plenamente funcional desde el navegador.
