# Documentación del Desarrollo — SoundAzar (Emulador Android Studio Web)

**Proyecto:** SoundAzar — Reproductor de audio y gestión de usuarios  
**Autores:** David Escudero Coca & José Andrés Tarrero Méndez  
**Entorno:** Aplicación web interactiva con emulador móvil estilo **Android Studio (Pixel 8 Pro · API 35)**

---

## 1. Identidad Visual de la Aplicación

- **Icono de la aplicación:** `soundazar-logo.png` (favicon de la web, icono lanzador en la pantalla de inicio Android, cabecera y Splash Screen).
- **Imagen de bienvenida:** `soundazar-welcome.jpg` (banner neón de auriculares y ondas sonoras presente en el Splash Screen, Login y Pantalla de Bienvenida).
- **Paleta de colores oficial:**
  - Fondo principal oscuro: `#030712`
  - Paneles y tarjetas: `#0b1120` / `#121a2e`
  - Cian neón (acento principal): `#00e5e9`
  - Morado eléctrico (acento secundario): `#bc13fe`
  - Rosa neón (destacados / rol Admin): `#ff007f`
  - Verde neón (estado activo / rol Oyente): `#00ff91`
  - Entorno IDE Android Studio: `#1e1f22`, `#2b2d30`, `#393b40`

---

## 2. Tecnologías Utilizadas y Arquitectura

| Tecnología | Uso en el proyecto |
| --- | --- |
| **HTML5 Semántico** | Estructura de `index.html` (web principal con emulador integrado) y `demo.html` (emulador Android Studio a pantalla completa). |
| **CSS3 (Grid, Flexbox, Variables)** | Diseño de la web (`index.html`) y hoja de estilos dedicada del emulador Android Studio (`css/emulator.css`) con marco Pixel 8 Pro, barra de estado, botones hardware, barra de navegación Android y diálogos Material Design 3. |
| **JavaScript (Modular)** | Separación limpia de responsabilidades en tres módulos: `js/db.js` (datos y auth), `js/audio.js` (sintetizador Web Audio en segundo plano) y `js/emulator.js` (interfaz del emulador y pantallas de la app). |
| **IndexedDB (`SoundAzarRoomDB`)** | Base de datos estructurada en el navegador (equivalente web a Room/SQLite en Android) con almacenes de objetos `users` y `tracks`. |
| **LocalStorage (Espejo y Sesión)** | Sincronización en tiempo real entre pestañas (`index.html` ↔ `demo.html`) y respaldo de sesión activa. |
| **SHA-256 (JS puro)** | Cifrado hash de contraseñas con sal (`SoundAzarSalt::2026::`) para no almacenar nunca claves en texto plano. |
| **Firebase Realtime DB REST (Opcional)** | Conector configurable desde la pestaña *Room DB* del Inspector para sincronizar la base de datos en la nube mediante peticiones `PUT` JSON. |
| **Web Audio API** | Generación de audio original en directo para los modos *Chill*, *Gym* y *Study* con simulación de reproducción en segundo plano cuando la pantalla se apaga. |

---

## 3. Servicios de Persistencia de Datos

El servicio `SoundAzarDB` (`js/db.js`) gestiona toda la persistencia de usuarios, sesiones, pistas y favoritos:

1. **Inicialización (`init()`):** Abre la base de datos `SoundAzarRoomDB` en IndexedDB, sincroniza con el espejo `localStorage` y, si está vacía, carga los datos iniciales de prueba (2 administradores, 1 creador y 2 oyentes).
2. **Inspección en tiempo real:** Desde la ventana lateral **Room DB** del emulador Android Studio se puede consultar la tabla `users` en vivo, configurar una URL de **Firebase Realtime Database** o restablecer los datos iniciales.
3. **Logcat integrado:** Cada consulta (`INSERT`, `SELECT`, `UPDATE`, `DELETE`, `Login`, `AccessControl`) emite una línea en tiempo real en la pestaña **Logcat**.

---

## 4. Funcionalidades Implementadas (Requisitos del PDF)

### 4.1 Parte Usuario

1. **Registro de usuario (`RegisterActivity`):**
   - Recoge los datos necesarios para SoundAzar: **nombre completo**, **nombre de usuario (`@usuario`)**, **correo electrónico**, **contraseña con confirmación**, **modo musical favorito** (*Chill, Gym, Study, Podcasts*), **tipo de usuario** (*Oyente* o *Creador/DJ*) y **biografía breve**.
   - Valida formato, longitud mínima y unicidad de `@usuario` y correo electrónico.
2. **Acceso / Inicio de sesión (`LoginActivity`):**
   - Permite iniciar sesión usando nombre de usuario o correo + contraseña verificada contra el hash SHA-256.
3. **Pantalla de bienvenida con nombre de usuario (`WelcomeActivity`):**
   - Muestra la imagen de bienvenida (`soundazar-welcome.jpg`), el avatar con iniciales, el saludo personalizado **`¡Bienvenido/a, @usuario!`**, el badge de rol, estadísticas de favoritos y accesos directos.
4. **Modificación de datos personales (`ProfileEditActivity`):**
   - Permite editar nombre completo, `@usuario`, correo, color del avatar, modo musical favorito, biografía, tipo de cuenta (entre *Oyente* y *Creador/DJ* para no-admins) y cambiar la contraseña.
5. **Control de diferentes tipos de usuario (Roles):**
   - **`user` (Oyente):** Bienvenida, reproductor, favoritos y edición de perfil. El Panel Admin permanece oculto y bloqueado por control de acceso (`AccessControl`).
   - **`creator` (Creador / DJ):** Todo lo del oyente + módulo exclusivo **Estudio Creador** en el reproductor para publicar nuevas sesiones de audio en la biblioteca.
   - **`admin` (Administrador):** Acceso completo + pestaña exclusiva **Admin** para listar, filtrar, cambiar roles y eliminar usuarios.

### 4.2 Parte Administrador

1. **Usuarios administradores precargados:**
   - Administrador 1: `admin` / `admin123` (David Escudero Coca)
   - Administrador 2: `jose_admin` / `admin123` (José Andrés Tarrero Méndez)
2. **Visualización de usuarios existentes:**
   - Panel con contadores por rol, buscador instantáneo por nombre/`@usuario`/correo y filtros (*Todos, Admins, Creadores, Oyentes*).
3. **Eliminación de usuarios:**
   - Botón `Eliminar` en cada usuario con diálogo de confirmación Material 3.
   - Protecciones de seguridad: un administrador no puede eliminarse a sí mismo ni dejar el sistema sin al menos un administrador.

---

## 5. Emulador estilo Android Studio en la Web

- **Barra superior IDE:** Controles `▶ Run 'app'`, `⟳ Restart`, `■ Stop` y selector `Pixel 8 Pro API 35`.
- **Barra lateral del emulador (AVD):** Botón `⏻ Power` (pantalla de bloqueo Android 15 con widget multimedia en segundo plano), `🔊/🔉 Volumen` (HUD Android + volumen real Web Audio), `📷 Captura`, `◁ Back`, `○ Home` (escritorio Android con el icono SoundAzar) y `▢ Recents`.
- **Panel Inspector:** Pestañas *Cuentas* (acceso rápido de pruebas), *Room DB* (tabla viva y conexión Firebase) y *Logcat*.

---

## 6. Guía de Capturas para el Entregable

> Añade aquí tus capturas tomadas durante la ejecución (puedes usar `Win + Shift + S` sobre el emulador en `index.html` o `demo.html`):

1. *[Captura 1: Estructura del proyecto y código fuente (`js/db.js`, `js/emulator.js`)]*
2. *[Captura 2: Emulador Android Studio mostrando el Splash Screen y la pantalla de Login]*
3. *[Captura 3: Formulario de Registro de un nuevo usuario]*
4. *[Captura 4: Pantalla de Bienvenida personalizada con el nombre de `@usuario` e imagen de bienvenida]*
5. *[Captura 5: Edición de datos personales en la pestaña Perfil y confirmación de guardado]*
6. *[Captura 6: Demostración de control de roles (acceso denegado como Oyente / publicación como Creador)]*
7. *[Captura 7: Panel de Administrador mostrando el listado de usuarios y el diálogo de eliminación]*
8. *[Captura 8: Inspector de Room DB y Logcat verificando la persistencia de datos]*
