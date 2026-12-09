# SoundAzar — Proyecto Nativo Completo para Android Studio (Kotlin + Firebase)

Esta carpeta `Kotlin/` contiene la aplicación **completa** de SoundAzar para Android Studio, conectada en tiempo real a tu proyecto de **Firebase (`soundazar-2dam`)** y 100% compatible con la versión web.

## Qué incluye esta versión completa

- **Splash + Login + Registro**: acceso con correo, `@usuario`, contraseña y botón **Continuar con Google**.
- **Barra de navegación inferior (`MainActivity`)**:
  - **Inicio**: banner de SoundAzar, avatar con iniciales, rol (`ADMINISTRADOR` / `OYENTE`), modo favorito, KPIs en vivo (`Favoritos`, `Pistas`, `Firebase`) y accesos directos.
  - **Player (Reproductor completo)**:
    - Modos **CHILL**, **GYM** y **STUDY** ordenados estrictamente `CHILL → GYM → STUDY` (siguiendo exactamente ese orden al pulsar Siguiente/Anterior).
    - Reproducción real de **MP3 subidos a Firebase** (reconstruidos desde `/tracks/{id}/chunks`), **MP3 por URL**, **YouTube** (audio en segundo plano) y **pistas originales SoundAzar** con `AudioTrack`.
    - Portadas personalizadas (`coverUrl`), barra de progreso `SeekBar`, favoritos (`★`) sincronizados con Firestore y filtro `Todas` / `★ Favs`.
  - **Perfil**: editar nombre completo, `@usuario`, correo, modo musical favorito, biografía, contraseña y cerrar sesión.
  - **Admin** *(visible solo si inicias sesión con cuenta de administrador)*:
    - **Usuarios**: contadores en vivo (`Total`, `Admins`, `Oyentes`), buscador, cambio de rol (`Oyente ↔ Admin`) y eliminación con confirmación.
    - **Catálogo Musical**: subir canciones de **YouTube** o **MP3 local** (máx. 10 MB) con portada personalizada, además de **Editar** y **Eliminar** canciones publicadas.

## Cómo abrirlo en Android Studio

1. **Copia tu `google-services.json`** (el que ya tenías del proyecto anterior) dentro de:
   ```
   Kotlin/app/google-services.json
   ```
2. En Android Studio pulsa **File → Open...** y selecciona esta carpeta `Kotlin`.
3. Espera a que termine **Gradle Sync** y pulsa **Run ▶**.

> **Nota sobre roles:**
> - Si entras con `descuderoc03@informatica.iesvalledeljerteplasencia.es` o `jatarrerom01@informatica.iesvalledeljerteplasencia.es`, tendrás rol **ADMINISTRADOR** y verás la pestaña **Admin** (Usuarios + Catálogo Musical).
> - Con cualquier otro correo (por ejemplo `descu07@gmail.com`) entrarás como **OYENTE** y verás **Inicio**, **Player** y **Perfil**.
