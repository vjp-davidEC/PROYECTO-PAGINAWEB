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
