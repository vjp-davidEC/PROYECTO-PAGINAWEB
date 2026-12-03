/* ==========================================================================
   aplicacion.js — Control de acceso para la vista ampliada (aplicacion.html)
   - Comprueba en Firebase Auth si el usuario tiene correo autorizado.
   - Si está autorizado, oculta la puerta de acceso y monta el entorno completo.
   - Si no lo está, muestra un login con Google o correo/contraseña.
   ========================================================================== */

(function () {
  // Lista de correos permitidos definida en firebase-config.js
  const ALLOWED = (window.SOUNDAZAR_STUDIO_ALLOWED_EMAILS || []).map((e) => String(e).trim().toLowerCase());
  const gateEl = document.getElementById('studioGate');
  const gateCard = document.getElementById('gateCard');
  const rootEl = document.getElementById('emulatorFullRoot');
  let mounted = false;

  const GOOGLE_ICON =
    '<svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">' +
    '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
    '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
    '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
    '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
    '</svg>';

  // Comprueba si el correo pertenece a la lista blanca
  function isAllowedEmail(email) {
    return ALLOWED.includes(String(email || '').trim().toLowerCase());
  }

  // Oculta la pantalla de bloqueo inicial y carga la interfaz completa
  function unlockStudio() {
    if (mounted) return;
    mounted = true;
    gateEl.style.display = 'none';
    rootEl.style.display = 'block';
    SoundAzarEmulator.mount(rootEl, {
      fullscreen: true,
      logcatOnly: true,
      showCode: true,
      onStudioSignOut: () => window.location.reload()
    });
  }

  // Escapa caracteres HTML para evitar inyección al mostrar mensajes o correos
  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Dibuja la tarjeta de acceso (o de acceso denegado) y enlaza los botones de login
  function renderGate(deniedEmail, errorMsg) {
    const isDenied = Boolean(deniedEmail);
    gateCard.innerHTML = `
      <div class="gate-icon ${isDenied ? 'denied' : ''}">
        <img src="img/soundazar-logo.png" alt="SoundAzar">
      </div>
      <h1>${isDenied ? 'Acceso Denegado' : 'Entorno Android Studio'}</h1>
      <p>${
        isDenied
          ? 'Tu cuenta actual no tiene autorización para abrir el emulador Android Studio y la consola Logcat.'
          : 'Este apartado es privado. Inicia sesión con una cuenta autorizada para abrir el emulador Android Studio.'
      }</p>
      ${isDenied ? `<div class="gate-email-chip">${escHtml(deniedEmail)}</div>` : ''}
      ${errorMsg ? `<div class="sa-alert error show" style="margin-bottom:12px;text-align:left">${escHtml(errorMsg)}</div>` : ''}

      <div class="gate-actions">
        <button type="button" id="gateGoogleBtn" class="sa-btn sa-btn-google">${GOOGLE_ICON}<span>${isDenied ? 'Entrar con otra cuenta de Google' : 'Continuar con Google'}</span></button>
      </div>

      <div class="sa-divider" style="margin:14px 0">o con correo y contraseña</div>

      <form id="gateEmailForm" class="gate-form">
        <input class="sa-input" type="email" id="gateEmail" placeholder="Correo autorizado" required>
        <input class="sa-input" type="password" id="gatePass" placeholder="Contraseña" required>
        <button type="submit" class="sa-btn sa-btn-primary">Verificar y Entrar</button>
      </form>

      <div class="gate-actions">
        ${isDenied ? '<button type="button" id="gateSignOutBtn" class="sa-btn sa-btn-danger">Cerrar sesión actual</button>' : ''}
        <a class="sa-btn sa-btn-ghost" href="movil.html" style="text-decoration:none">Abrir Aplicación Móvil</a>
        <a class="sa-btn sa-btn-ghost" href="index.html" style="text-decoration:none;opacity:.85">Volver a la web</a>
      </div>
    `;

    const signOutBtn = document.getElementById('gateSignOutBtn');
    if (signOutBtn) {
      signOutBtn.addEventListener('click', async () => {
        try {
          await firebase.auth().signOut();
        } catch (_) {}
        renderGate('', '');
      });
    }

    // Inicio de sesión con cuenta de Google y creación de perfil en Firestore si es la primera vez
    document.getElementById('gateGoogleBtn').addEventListener('click', async () => {
      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const cred = await firebase.auth().signInWithPopup(provider);
        const fbUser = cred.user;
        const em = String((fbUser && fbUser.email) || '').toLowerCase();
        if (isAllowedEmail(em)) {
          try {
            const db = firebase.firestore();
            const ref = db.collection('users').doc(fbUser.uid);
            const snap = await ref.get();
            if (!snap.exists) {
              const base = (em.split('@')[0] || 'usuario').replace(/[^a-z0-9._-]/g, '').slice(0, 18);
              const adminList = (window.SOUNDAZAR_ADMIN_EMAILS || []).map((x) => String(x).toLowerCase());
              await ref.set({
                id: fbUser.uid,
                uid: fbUser.uid,
                username: base.length >= 3 ? base : 'user_' + fbUser.uid.slice(0, 5),
                usernameLower: (base.length >= 3 ? base : 'user_' + fbUser.uid.slice(0, 5)).toLowerCase(),
                fullName: fbUser.displayName || base,
                email: em,
                role: adminList.includes(em) ? 'admin' : 'user',
                favoriteMode: 'chill',
                bio: 'Conectado con Google en SoundAzar.',
                avatarColor: (window.SOUNDAZAR_AVATARS && window.SOUNDAZAR_AVATARS[0]) || 'linear-gradient(135deg,#00e5e9,#7958ff)',
                photoURL: fbUser.photoURL || '',
                provider: 'google',
                favorites: [],
                createdAt: new Date().toISOString(),
                lastLogin: new Date().toISOString()
              });
            }
          } catch (_) {}
          unlockStudio();
        } else {
          renderGate(em, '');
        }
      } catch (err) {
        renderGate(deniedEmail, err && err.message ? err.message : 'No se pudo iniciar sesión con Google.');
      }
    });

    // Inicio de sesión clásico con correo y contraseña mediante Firebase Auth
    document.getElementById('gateEmailForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('gateEmail').value.trim().toLowerCase();
      const pass = document.getElementById('gatePass').value;
      if (!isAllowedEmail(email)) {
        renderGate(email, '');
        return;
      }
      try {
        const cred = await firebase.auth().signInWithEmailAndPassword(email, pass);
        const em = String((cred.user && cred.user.email) || '').toLowerCase();
        if (isAllowedEmail(em)) {
          unlockStudio();
        } else {
          renderGate(em, '');
        }
      } catch (err) {
        renderGate('', 'Credenciales incorrectas o cuenta no registrada en Firebase.');
      }
    });
  }

  if (typeof firebase === 'undefined' || !window.SOUNDAZAR_FIREBASE_CONFIG) {
    renderGate('', 'No se pudo cargar Firebase Authentication.');
    return;
  }

  // Inicializa Firebase si aún no estaba activo y verifica la sesión actual al cargar la página
  if (!firebase.apps.length) {
    firebase.initializeApp(window.SOUNDAZAR_FIREBASE_CONFIG);
  }

  const unsub = firebase.auth().onAuthStateChanged((user) => {
    unsub();
    if (user && isAllowedEmail(user.email)) {
      unlockStudio();
    } else if (user) {
      renderGate(user.email, '');
    } else {
      renderGate('', '');
    }
  });
})();
