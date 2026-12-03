/* ==========================================================================
   firebase-config.js — Configuración de Firebase y permisos iniciales
   - Conecta la web con nuestro proyecto de Firebase (soundazar-2dam).
   - Define qué correos reciben rol de Administrador automáticamente.
   - Define qué correos pueden abrir la vista privada de aplicacion.html.
   ========================================================================== */

// Credenciales públicas de la App Web registradas en Firebase Console
window.SOUNDAZAR_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAt2MhysVDuvC6GMcfjcmXnANsMb04tOo0',
  authDomain: 'soundazar-2dam.firebaseapp.com',
  projectId: 'soundazar-2dam',
  storageBucket: 'soundazar-2dam.firebasestorage.app',
  messagingSenderId: '182840823659',
  appId: '1:182840823659:web:c73f6baac6b4e70508462e',
  measurementId: 'G-0GYM6KKC7P'
};

// Únicos correos con rol de Administrador automático al iniciar sesión o registrarse
// (tanto con correo/contraseña como con Google). El resto entra como usuario normal.
window.SOUNDAZAR_ADMIN_EMAILS = [
  'descuderoc03@informatica.iesvalledeljerteplasencia.es',
  'jatarrerom01@informatica.iesvalledeljerteplasencia.es'
];

// Únicos correos autorizados para abrir el entorno Android Studio (aplicacion.html)
window.SOUNDAZAR_STUDIO_ALLOWED_EMAILS = [
  'descuderoc03@informatica.iesvalledeljerteplasencia.es',
  'jatarrerom01@informatica.iesvalledeljerteplasencia.es',
  'jarones@informatica.iesvalledeljerteplasencia.es'
];
