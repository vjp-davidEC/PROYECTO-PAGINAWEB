/* ==========================================================================
   movil.js — Punto de entrada de la vista móvil directa (movil.html)
   Monta únicamente el teléfono interactivo (sin paneles extra de depuración).
   ========================================================================== */

SoundAzarEmulator.mount(document.getElementById('phoneOnlyRoot'), { phoneOnly: true });
