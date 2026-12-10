/* ==========================================================================
   emulator.js — Controlador principal de la interfaz móvil web de SoundAzar
   Gestiona todas las pantallas (Splash, Login, Registro, Bienvenida, Player,
   Perfil, Panel Admin), controles del dispositivo (Inicio, Bloqueo, Recientes)
   y la sincronización en directo con db.js (Firebase) y audio.js (reproductor).
   ========================================================================== */

(function (global) {
  'use strict';

  const ROLE_LABELS = {
    admin: 'Administrador',
    user: 'Oyente'
  };

  const MODE_LABELS = {
    chill: 'Chill & Lo-Fi',
    gym: 'Gym & Energía',
    study: 'Study & Focus',
    podcast: 'Podcasts'
  };

  // Escapa caracteres especiales para pintar texto de usuario de forma segura en HTML
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const GOOGLE_SVG =
    '<svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">' +
    '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
    '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
    '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
    '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
    '</svg>';

  // Realistic Material / Android & IDE vector SVG icons
  const ICONS = {
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.523 15.341a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5m-11.046 0a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5m11.405-6.02 1.997-3.46a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152L17.137 8.95a12.31 12.31 0 0 0-5.137-1.1c-1.845 0-3.59.396-5.137 1.1L4.84 5.446a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.46C2.688 11.186.343 14.658 0 18.76h24c-.344-4.102-2.689-7.574-6.118-9.439"/></svg>',
    run: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.8v14.4c0 .9 1 1.4 1.7.9l11.2-7.2c.7-.4.7-1.4 0-1.8L8.2 3.9c-.7-.5-1.7 0-1.7.9z"/></svg>',
    restart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    logcat: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="11" y1="18" x2="13" y2="18"/></svg>',
    power: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9"/><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/></svg>',
    volUp: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    volDown: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1.2" fill="currentColor" stroke="none"/></svg>',
    signal: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2" y="15" width="3" height="6" rx="1"/><rect x="7" y="12" width="3" height="9" rx="1"/><rect x="12" y="8" width="3" height="13" rx="1"/><rect x="17" y="4" width="3" height="17" rx="1"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>',
    headphones: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
    user: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    playFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.2v13.6c0 .9 1 1.4 1.8.9l10.6-6.8c.7-.4.7-1.4 0-1.8L8.8 4.3C8 3.8 7 4.3 7 5.2z"/></svg>',
    pauseFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4.5" height="16" rx="1.4"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.4"/></svg>',
    prevFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="2.4" height="14" rx="1"/><path d="M18.5 5.8v12.4c0 .8-.9 1.3-1.6.8l-8.4-6.2a1 1 0 0 1 0-1.6l8.4-6.2c.7-.5 1.6 0 1.6.8z"/></svg>',
    nextFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="16.6" y="5" width="2.4" height="14" rx="1"/><path d="M5.5 5.8v12.4c0 .8.9 1.3 1.6.8l8.4-6.2a1 1 0 0 0 0-1.6L7.1 5c-.7-.5-1.6 0-1.6.8z"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    musicNote: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c6.2 0 10 8 10 8a18.5 18.5 0 0 1-3.2 4.3"/><path d="M6.6 6.6A18.2 18.2 0 0 0 2 12s3.8 8 10 8c1.7 0 3.3-.5 4.7-1.3"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    arrowBack: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
    logOut: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    firebase: '<svg width="13" height="13" viewBox="0 0 32 32" aria-hidden="true"><path fill="#FFA000" d="M6.4 23.6 10.6 3.5c.2-.9 1.4-1.1 1.9-.3l3.9 7.3L6.4 23.6z"/><path fill="#F57C00" d="m16.4 10.5 3.4-3.3c.7-.6 1.8-.3 2 .6l3.8 15.8L16 29l-9.6-5.4 10-13.1z"/><path fill="#FFCA28" d="M25.6 23.6 21.8 7.8c-.2-.9-1.3-1.2-2-.6L6.4 23.6 16 29l9.6-5.4z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    // Realistic Android Home Screen System App Icons
    appSettings: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="sgBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#475569"/><stop offset="100%" stop-color="#1e293b"/></linearGradient><linearGradient id="sgGear" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#sgBg)"/><path fill="url(#sgGear)" d="M35.9 14h-7.8l-1.1 5.1c-1.3.4-2.5.9-3.6 1.6l-4.5-2.7-5.5 5.5 2.7 4.5c-.7 1.1-1.2 2.3-1.6 3.6L9.4 32.7v7.8l5.1 1.1c.4 1.3.9 2.5 1.6 3.6l-2.7 4.5 5.5 5.5 4.5-2.7c1.1.7 2.3 1.2 3.6 1.6l1.1 5.1h7.8l1.1-5.1c1.3-.4 2.5-.9 3.6-1.6l4.5 2.7 5.5-5.5-2.7-4.5c.7-1.1 1.2-2.3 1.6-3.6l5.1-1.1v-7.8l-5.1-1.1c-.4-1.3-.9-2.5-1.6-3.6l2.7-4.5-5.5-5.5-4.5 2.7c-1.1-.7-2.3-1.2-3.6-1.6L35.9 14z" transform="translate(0 -4.5) scale(.95) translate(1.6 1.6)"/><circle cx="32" cy="32" r="9.5" fill="#1e293b"/><circle cx="32" cy="32" r="5" fill="#38bdf8"/></svg>',
    appCamera: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="camBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient><radialGradient id="camLens" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="40%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#020617"/></radialGradient></defs><rect width="64" height="64" rx="16" fill="url(#camBg)"/><rect x="10" y="18" width="44" height="30" rx="8" fill="#1e293b"/><path d="M22 18l3-5h14l3 5z" fill="#334155"/><circle cx="32" cy="33" r="11" fill="#0f172a" stroke="#64748b" stroke-width="2"/><circle cx="32" cy="33" r="7.5" fill="url(#camLens)"/><circle cx="29.5" cy="30.5" r="2.2" fill="#e0f2fe" opacity=".85"/><circle cx="47" cy="24" r="2.2" fill="#ef4444"/></svg>',
    appChrome: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#ffffff"/><circle cx="32" cy="32" r="22" fill="#34A853"/><path d="M32 10A22 22 0 0 1 51.05 21H32a11 11 0 0 0-9.53 5.5L13.1 10.3A21.9 21.9 0 0 1 32 10z" fill="#EA4335"/><path d="M51.05 21A22 22 0 0 1 32 54l9.53-16.5A11 11 0 0 0 32 21h19.05z" fill="#FBBC05"/><path d="M32 54A22 22 0 0 1 13.1 20.6l9.37 16.2A11 11 0 0 0 32 43v11z" fill="#34A853"/><circle cx="32" cy="32" r="10.5" fill="#ffffff"/><circle cx="32" cy="32" r="8.2" fill="#4285F4"/></svg>'
  };

  function avatarInner(user) {
    if (user && user.photoURL) {
      return '<img src="' + esc(user.photoURL) + '" alt="' + esc(user.fullName) + '" referrerpolicy="no-referrer">';
    }
    return esc(initials(user ? user.fullName : 'SA'));
  }

  function trackCover(track) {
    return (track && track.coverUrl) || 'img/soundazar-logo.png';
  }

  function initials(name) {
    const parts = String(name || 'SA').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(name || 'SA').slice(0, 2).toUpperCase();
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) {
      return '—';
    }
  }

  function formatTimeMMSS(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  function formatTime00MMSS(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function getClockStrings() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dateStr = now.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    return {
      time: hh + ':' + mm,
      date: dateStr.charAt(0).toUpperCase() + dateStr.slice(1)
    };
  }

  // Single-pass Darcula Kotlin syntax highlighter (HTML-safe)
  const KT_TOKEN_RE = /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|@[A-Za-z_]\w*|\b(?:package|import|class|data|enum|object|companion|override|private|public|protected|internal|val|var|fun|suspend|if|else|when|return|by|lateinit|in|is|as|null|true|false|this|super|throw|try|catch)\b|\b\d+(?:\.\d+)?L?\b|\b[A-Z][A-Za-z0-9_]*\b)/g;

  function highlightKotlinLine(rawLine) {
    let out = '';
    let lastIndex = 0;
    KT_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = KT_TOKEN_RE.exec(rawLine)) !== null) {
      if (m.index > lastIndex) {
        out += esc(rawLine.slice(lastIndex, m.index));
      }
      const tok = m[0];
      let cls = '';
      if (tok.startsWith('//')) cls = 'kt-com';
      else if (tok.startsWith('"')) cls = 'kt-str';
      else if (tok.startsWith('@')) cls = 'kt-ann';
      else if (/^\d/.test(tok)) cls = 'kt-num';
      else if (/^[A-Z]/.test(tok)) cls = 'kt-ty';
      else cls = 'kt-kw';
      out += '<span class="' + cls + '">' + esc(tok) + '</span>';
      lastIndex = KT_TOKEN_RE.lastIndex;
    }
    if (lastIndex < rawLine.length) {
      out += esc(rawLine.slice(lastIndex));
    }
    return out || ' ';
  }

  function renderKotlinCodeHtml(source) {
    return String(source || '')
      .split('\n')
      .map(
        (line, idx) =>
          '<div class="as-code-line"><span class="as-ln">' +
          (idx + 1) +
          '</span><span class="as-lc">' +
          highlightKotlinLine(line) +
          '</span></div>'
      )
      .join('');
  }

  class EmulatorInstance {
    constructor(container, options) {
      this.container = container;
      this.options = Object.assign({ fullscreen: false, phoneOnly: false, logcatOnly: false, showCode: false }, options || {});
      this.db = global.SoundAzarDB;
      this.audio = global.SoundAzarAudio;

      // OS & App state
      this.osMode = 'app'; // 'app' | 'home' | 'lock' | 'recents' | 'off'
      this.previousOsMode = 'app';
      this.appRunning = true;
      this.mediaActive = false;
      this.screen = 'splash'; // 'splash' | 'login' | 'register' | 'welcome' | 'player' | 'profile' | 'admin'
      this.history = [];
      this.inspectorOpen = !this.options.logcatOnly;
      this.inspectorTab = this.options.logcatOnly ? 'logcat' : 'guide'; // 'guide' | 'db' | 'logcat'
      this.codeOpen = Boolean(this.options.showCode);
      this.kotlinFiles = Array.isArray(global.SOUNDAZAR_KOTLIN_FILES) ? global.SOUNDAZAR_KOTLIN_FILES : [];
      this.openKotlinTabs = [];
      this.activeKotlinFile = null;
      const isMobileScreen = typeof global.innerWidth === 'number' && global.innerWidth <= 768;
      this.treeExpanded = {
        app: true,
        java: isMobileScreen,
        gradle: isMobileScreen,
        tools: false
      };

      // Admin UI filter state
      this.adminSubTab = 'users'; // 'users' | 'catalog'
      this.adminQuery = '';
      this.adminRoleFilter = 'all';

      // Player filter state
      this.playerFilter = 'all'; // 'all' | 'favs'
      this.addTrackSource = 'youtube'; // 'youtube' | 'mp3'
      this.editingTrackId = null;
      this._lastSyncedTrackId = null;

      // Timers
      this.toastTimer = null;
      this.volTimer = null;
      this.splashTimer = null;
      this.clockTimer = null;
      this.pendingDialogAction = null;

      this._buildShell();
      this._bindGlobalEvents();
      this._boot();
    }

    // Arranca la base de datos, carga las pistas, conecta listeners y lanza la pantalla inicial
    async _boot() {
      await this.db.init();
      this.audio.setTracks(this.db.getTracks());

      // Check URL query param (?usuario=...) for backward compatibility
      const params = new URLSearchParams(global.location.search);
      const qUser = params.get('usuario');

      this.db.onLog(() => this._renderLogcat());
      this.db.onChange(() => {
        const prevCount = this.audio.tracks.length;
        const freshTracks = this.db.getTracks();
        this.audio.setTracks(freshTracks);
        this._updateBackendBadge();
        this._renderInspector();
        if (this.osMode === 'app' && this.screen === 'admin') {
          if (this.adminSubTab === 'users') this._renderAdminListOnly();
          else if (freshTracks.length !== prevCount) this._renderViewport();
        } else if (this.osMode === 'app' && this.screen === 'player' && freshTracks.length !== prevCount) {
          this._renderViewport();
        }
      });
      this.audio.onUpdate(() => this._syncAudioUI());
      if (this.audio.onError) {
        this.audio.onError((msg) => {
          this.db.log('W', 'AudioService', msg);
          this._toast(msg);
        });
      }

      this._startClock();
      this._updateBackendBadge();
      this._renderCodeEditor();
      this._renderInspector();
      this._launchApp(qUser);
    }

    // Construye el marco del teléfono (barra de estado, pantalla, botones y barra inferior)
    _buildShell() {
      const fs = this.options.fullscreen;
      const phoneOnly = this.options.phoneOnly;
      const topNavLink = fs
        ? `<button type="button" class="as-ide-btn stop" data-action="studio-signout" title="Cerrar sesión y bloquear el entorno Android Studio">${ICONS.logOut}<span>Cerrar sesión</span></button><a class="as-ide-btn" href="index.html">${ICONS.arrowBack}<span>Volver a la web</span></a>`
        : `<a class="as-ide-btn" href="aplicacion.html">${ICONS.phone}<span>Pantalla completa</span></a>`;

      const phoneStageHtml = `
        <div class="as-stage-body">
          <div class="avd-toolbar" aria-label="Controles del móvil">
            <button type="button" class="avd-tool-btn" data-action="hw-power" title="Encender / Apagar pantalla (Power)" aria-label="Power">${ICONS.power}</button>
            <button type="button" class="avd-tool-btn" data-action="hw-volup" title="Subir volumen" aria-label="Subir volumen">${ICONS.volUp}</button>
            <button type="button" class="avd-tool-btn" data-action="hw-voldown" title="Bajar volumen" aria-label="Bajar volumen">${ICONS.volDown}</button>
            <button type="button" class="avd-tool-btn" data-action="hw-screenshot" title="Hacer captura de pantalla" aria-label="Captura de pantalla">${ICONS.camera}</button>
            <div class="avd-tool-sep"></div>
            <button type="button" class="avd-tool-btn" data-action="nav-back" title="Atrás (Back)" aria-label="Atrás">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 5.2L6.8 11.1c-.7.4-.7 1.4 0 1.8l9.7 5.9c.7.4 1.5-.1 1.5-.9V6.1c0-.8-.8-1.3-1.5-.9z"/></svg>
            </button>
            <button type="button" class="avd-tool-btn" data-action="nav-home" title="Inicio Android (Home)" aria-label="Inicio">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.8"/></svg>
            </button>
            <button type="button" class="avd-tool-btn" data-action="nav-recents" title="Apps recientes (Overview)" aria-label="Recientes">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.6"/></svg>
            </button>
          </div>

          <div class="avd-phone-wrap">
            <div class="avd-phone">
              <button type="button" class="avd-hw-power" data-action="hw-power" aria-label="Botón Power"></button>
              <button type="button" class="avd-hw-volup" data-action="hw-volup" aria-label="Subir volumen"></button>
              <button type="button" class="avd-hw-voldown" data-action="hw-voldown" aria-label="Bajar volumen"></button>

              <div class="avd-screen">
                <div class="android-statusbar">
                  <div class="sb-left">
                    <span data-ref="sbClock">23:20</span>
                    <span class="sb-audio-pill" data-ref="sbAudio">♪ LIVE</span>
                  </div>
                  <div class="android-camera-hole" aria-hidden="true"></div>
                  <div class="sb-right">
                    <span class="sb-signal">${ICONS.wifi}${ICONS.signal}</span>
                    <span class="sb-battery">
                      94%
                      <span class="sb-battery-icon"><span class="sb-battery-fill"></span></span>
                    </span>
                  </div>
                </div>

                <div class="avd-viewport" data-ref="viewport"></div>

                <div class="avd-volume-hud" data-ref="volHud" aria-live="polite">
                  <span style="width:14px;height:14px;color:#00e5e9;display:grid;place-items:center">${ICONS.volUp}</span>
                  <div class="avd-vol-track"><div class="avd-vol-fill" data-ref="volFill" style="height:65%"></div></div>
                  <span class="avd-vol-pct" data-ref="volPct">65%</span>
                </div>

                <div class="avd-toast" data-ref="toast" role="status" aria-live="polite"></div>
                <div class="avd-flash" data-ref="flash"></div>

                <div class="avd-dialog-backdrop" data-ref="dialogBackdrop">
                  <div class="avd-dialog">
                    <h4 data-ref="dialogTitle">Confirmar acción</h4>
                    <p data-ref="dialogMsg"></p>
                    <div class="avd-dialog-actions">
                      <button type="button" class="sa-btn sa-btn-ghost" data-action="dialog-cancel">Cancelar</button>
                      <button type="button" class="sa-btn sa-btn-danger" data-action="dialog-confirm">Eliminar</button>
                    </div>
                  </div>
                </div>

                <div class="android-navbar" aria-label="Barra de navegación Android">
                  <button type="button" class="android-nav-btn" data-action="nav-back" title="Atrás" aria-label="Atrás">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 5.2L6.8 11.1c-.7.4-.7 1.4 0 1.8l9.7 5.9c.7.4 1.5-.1 1.5-.9V6.1c0-.8-.8-1.3-1.5-.9z"/></svg>
                  </button>
                  <button type="button" class="android-nav-btn" data-action="nav-home" title="Inicio" aria-label="Inicio">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.8"/></svg>
                  </button>
                  <button type="button" class="android-nav-btn" data-action="nav-recents" title="Aplicaciones recientes" aria-label="Recientes">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.6"/></svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      if (phoneOnly) {
        if (this.options.showCode) {
        this.container.innerHTML = `
          <div class="as-shell ${fs ? 'as-fullscreen' : ''}">
            <div class="as-topbar">
              <div class="as-brand-group">
                <span class="as-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                <span class="as-studio-badge">
                  <span class="as-studio-icon">${ICONS.android}</span>
                  Android Studio
                </span>
                <span class="as-breadcrumb">SoundAzar &rsaquo; app &rsaquo; <strong data-ref="activityName">SplashActivity.kt</strong></span>
              </div>
              <div class="as-run-controls">
                <button type="button" class="as-chip-select" data-ref="backendBadge" title="Estado de Firebase" style="cursor:default">
                  <span class="avd-dot"></span><span>Cargando...</span>
                </button>
                <button type="button" class="as-ide-btn run" data-action="ide-run" title="Ejecutar app SoundAzar">${ICONS.run}<span>Run 'app'</span></button>
                <button type="button" class="as-ide-btn" data-action="ide-restart" title="Reiniciar actividad">${ICONS.restart}<span>Restart</span></button>
                <button type="button" class="as-ide-btn stop" data-action="ide-stop" title="Detener app y apagar pantalla">${ICONS.stop}<span>Stop</span></button>
                ${topNavLink}
              </div>
            </div>

            <div class="as-ide-main">
              <div class="as-workspace with-code ${this.codeOpen ? '' : 'code-hidden'}" data-ref="workspace">
                <section class="as-code-pane" aria-label="Editor Kotlin de Android Studio">
                  <aside class="as-project-tree">
                    <div class="as-tree-head"><span>Project</span><span>Android</span></div>
                    <div class="as-tree-list" data-ref="projectTree"></div>
                  </aside>
                  <div class="as-editor-wrap">
                    <div class="as-editor-tabs" data-ref="editorTabs"></div>
                    <div class="as-editor-path" data-ref="editorPath">app &rsaquo; src &rsaquo; main &rsaquo; java &rsaquo; com.soundazar.app</div>
                    <div class="as-code-scroll" data-ref="codeBody"></div>
                  </div>
                </section>

                <div class="as-stage-pane" style="border-right:0">
                  <div class="as-pane-tabs">
                    <div class="as-pane-tab-left">
                      <span class="as-tab-active">${ICONS.phone}<span>Running Devices</span></span>
                      <span class="as-tab-sub">Pixel 8 Pro API 35</span>
                    </div>
                    <span class="as-tab-sub" data-ref="sessionPill">Sin sesión</span>
                  </div>
                  ${phoneStageHtml}
                </div>
              </div>

              <section class="as-bottom-logcat ${this.inspectorOpen ? '' : 'hidden'}" data-ref="bottomLogcat">
                <div class="as-bottom-logcat-head">
                  <span>Logcat · com.soundazar.app</span>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="as-ide-btn" data-action="clear-logcat" style="padding:3px 8px;font-size:10.5px">Limpiar</button>
                    <button type="button" class="as-ide-btn" data-action="toggle-inspector" style="padding:3px 8px;font-size:10.5px">Ocultar</button>
                  </div>
                </div>
                <div class="as-logcat" data-ref="logcatDrawerBox"></div>
              </section>
            </div>
          </div>
        `;

        this.refs = {};
        this.container.querySelectorAll('[data-ref]').forEach((el) => {
          this.refs[el.dataset.ref] = el;
        });
        return;
      }

      this.container.innerHTML = `<div class="as-shell as-phone-only">${phoneStageHtml}</div>`;
        this.refs = {};
        this.container.querySelectorAll('[data-ref]').forEach((el) => {
          this.refs[el.dataset.ref] = el;
        });
        return;
      }

      if (this.options.showCode) {
        this.container.innerHTML = `
          <div class="as-shell ${fs ? 'as-fullscreen' : ''}">
            <div class="as-topbar">
              <div class="as-brand-group">
                <span class="as-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                <span class="as-studio-badge">
                  <span class="as-studio-icon">${ICONS.android}</span>
                  Android Studio
                </span>
                <span class="as-breadcrumb">SoundAzar &rsaquo; app &rsaquo; <strong data-ref="activityName">SplashActivity.kt</strong></span>
              </div>
              <div class="as-run-controls">
                <button type="button" class="as-chip-select" data-ref="backendBadge" title="Estado de Firebase" style="cursor:default">
                  <span class="avd-dot"></span><span>Cargando...</span>
                </button>
                <button type="button" class="as-ide-btn run" data-action="ide-run" title="Ejecutar app SoundAzar">${ICONS.run}<span>Run 'app'</span></button>
                <button type="button" class="as-ide-btn" data-action="ide-restart" title="Reiniciar actividad">${ICONS.restart}<span>Restart</span></button>
                <button type="button" class="as-ide-btn stop" data-action="ide-stop" title="Detener app y apagar pantalla">${ICONS.stop}<span>Stop</span></button>
                ${topNavLink}
              </div>
            </div>

            <div class="as-ide-main">
              <div class="as-workspace with-code ${this.codeOpen ? '' : 'code-hidden'}" data-ref="workspace">
                <section class="as-code-pane" aria-label="Editor Kotlin de Android Studio">
                  <aside class="as-project-tree">
                    <div class="as-tree-head"><span>Project</span><span>Android</span></div>
                    <div class="as-tree-list" data-ref="projectTree"></div>
                  </aside>
                  <div class="as-editor-wrap">
                    <div class="as-editor-tabs" data-ref="editorTabs"></div>
                    <div class="as-editor-path" data-ref="editorPath">app &rsaquo; src &rsaquo; main &rsaquo; java &rsaquo; com.soundazar.app</div>
                    <div class="as-code-scroll" data-ref="codeBody"></div>
                  </div>
                </section>

                <div class="as-stage-pane" style="border-right:0">
                  <div class="as-pane-tabs">
                    <div class="as-pane-tab-left">
                      <span class="as-tab-active">${ICONS.phone}<span>Running Devices</span></span>
                      <span class="as-tab-sub">Pixel 8 Pro API 35</span>
                    </div>
                    <span class="as-tab-sub" data-ref="sessionPill">Sin sesión</span>
                  </div>
                  ${phoneStageHtml}
                </div>
              </div>

              <section class="as-bottom-logcat ${this.inspectorOpen ? '' : 'hidden'}" data-ref="bottomLogcat">
                <div class="as-bottom-logcat-head">
                  <span>Logcat · com.soundazar.app</span>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="as-ide-btn" data-action="clear-logcat" style="padding:3px 8px;font-size:10.5px">Limpiar</button>
                    <button type="button" class="as-ide-btn" data-action="toggle-inspector" style="padding:3px 8px;font-size:10.5px">Ocultar</button>
                  </div>
                </div>
                <div class="as-logcat" data-ref="logcatDrawerBox"></div>
              </section>
            </div>
          </div>
        `;

        this.refs = {};
        this.container.querySelectorAll('[data-ref]').forEach((el) => {
          this.refs[el.dataset.ref] = el;
        });
        return;
      }

      this.container.innerHTML = `
        <div class="as-shell ${fs ? 'as-fullscreen' : ''}">
          <div class="as-topbar">
            <div class="as-brand-group">
              <span class="as-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="as-studio-badge">
                <span class="as-studio-icon">${ICONS.android}</span>
                Android Studio
              </span>
              <span class="as-breadcrumb">SoundAzar &rsaquo; app &rsaquo; <strong data-ref="activityName">MainActivity.kt</strong></span>
            </div>
            <div class="as-run-controls">
              <button type="button" class="as-chip-select" ${this.options.logcatOnly ? '' : 'data-action="open-firebase-tab"'} data-ref="backendBadge" title="Estado de Firebase" style="${this.options.logcatOnly ? 'cursor:default' : 'cursor:pointer'}">
                <span class="avd-dot"></span><span>Cargando...</span>
              </button>
              <button type="button" class="as-ide-btn run" data-action="ide-run" title="Ejecutar app SoundAzar">${ICONS.run}<span>Run 'app'</span></button>
              <button type="button" class="as-ide-btn" data-action="ide-restart" title="Reiniciar actividad">${ICONS.restart}<span>Restart</span></button>
              <button type="button" class="as-ide-btn stop" data-action="ide-stop" title="Detener app y volver al escritorio Android">${ICONS.stop}<span>Stop</span></button>
              <button type="button" class="as-ide-btn ${this.inspectorOpen ? 'active-toggle' : ''}" data-action="toggle-inspector" data-ref="inspectorToggleBtn">${ICONS.logcat}<span>${this.options.logcatOnly ? 'Logcat' : 'Inspector'}</span></button>
              ${topNavLink}
            </div>
          </div>

          <div class="as-workspace ${this.inspectorOpen ? '' : 'inspector-hidden'}" data-ref="workspace">
            <div class="as-stage-pane">
              <div class="as-pane-tabs">
                <div class="as-pane-tab-left">
                  <span class="as-tab-active">${ICONS.phone}<span>Running Devices</span></span>
                  <span class="as-tab-sub">Pixel 8 Pro · Android 15 (API 35) · Kotlin Native Web Sim</span>
                </div>
                <span class="as-tab-sub" data-ref="sessionPill">Sin sesión</span>
              </div>
              ${phoneStageHtml}
            </div>

            <aside class="as-inspector" data-ref="inspector">
              <div class="as-insp-tabs">
                ${
                  this.options.logcatOnly
                    ? '<button type="button" class="as-insp-tab active" data-insp-tab="logcat">Logcat</button>'
                    : `<button type="button" class="as-insp-tab active" data-insp-tab="guide">Cuentas</button>
                       <button type="button" class="as-insp-tab" data-insp-tab="db">🔥 Firebase</button>
                       <button type="button" class="as-insp-tab" data-insp-tab="logcat">Logcat</button>`
                }
              </div>
              <div class="as-insp-body" data-ref="inspectorBody"></div>
            </aside>
          </div>
        </div>
      `;

      this.refs = {};
      this.container.querySelectorAll('[data-ref]').forEach((el) => {
        this.refs[el.dataset.ref] = el;
      });
    }

    // Delegación central de eventos (clics en botones, envíos de formularios y selección de archivos)
    _bindGlobalEvents() {
      this.container.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-insp-tab]');
        if (tabBtn) {
          this.inspectorTab = tabBtn.dataset.inspTab;
          this.container.querySelectorAll('[data-insp-tab]').forEach((b) => {
            b.classList.toggle('active', b === tabBtn);
          });
          this._renderInspector();
          return;
        }

        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;

        switch (action) {
          case 'ide-run':
            this._launchApp();
            this._toast('Build exitoso · Ejecutando SoundAzar');
            break;
          case 'ide-restart':
            this._launchApp();
            this._toast('Actividad reiniciada');
            break;
          case 'ide-stop':
            clearTimeout(this.splashTimer);
            this.audio.pause();
            this.appRunning = false;
            this.mediaActive = false;
            this.osMode = 'off';
            this._renderViewport();
            this.db.log('I', 'ActivityMgr', 'Proceso com.soundazar.app detenido · Pantalla en negro');
            break;
          case 'close-recent-app':
            clearTimeout(this.splashTimer);
            this.audio.pause();
            this.appRunning = false;
            this.mediaActive = false;
            this.osMode = 'home';
            this._renderViewport();
            this.db.log('I', 'ActivityMgr', 'SoundAzar cerrada desde Recientes');
            this._toast('SoundAzar cerrada');
            break;
          case 'toggle-code':
            this.codeOpen = !this.codeOpen;
            if (this.refs.workspace) this.refs.workspace.classList.toggle('code-hidden', !this.codeOpen);
            if (this.refs.codeToggleBtn) this.refs.codeToggleBtn.classList.toggle('active-toggle', this.codeOpen);
            break;
          case 'select-kt-file':
            if (btn.dataset.file) {
              const fid = btn.dataset.file;
              if (!this.openKotlinTabs.includes(fid)) {
                this.openKotlinTabs.push(fid);
              }
              this.activeKotlinFile = fid;
              this._renderCodeEditor();
            }
            break;
          case 'close-kt-tab': {
            e.stopPropagation();
            const fid = btn.dataset.file;
            const idx = this.openKotlinTabs.indexOf(fid);
            if (idx >= 0) {
              this.openKotlinTabs.splice(idx, 1);
              if (this.activeKotlinFile === fid) {
                this.activeKotlinFile =
                  this.openKotlinTabs[idx] ||
                  this.openKotlinTabs[idx - 1] ||
                  null;
              }
              this._renderCodeEditor();
            }
            break;
          }
          case 'toggle-tree-folder': {
            const key = btn.dataset.folder;
            if (key && key in this.treeExpanded) {
              this.treeExpanded[key] = !this.treeExpanded[key];
              this._renderCodeEditor();
            }
            break;
          }
          case 'toggle-inspector':
            this.inspectorOpen = !this.inspectorOpen;
            if (this.refs.bottomLogcat) {
              this.refs.bottomLogcat.classList.toggle('hidden', !this.inspectorOpen);
              if (this.inspectorOpen) this._renderLogcat();
              const logTreeBtn = this.container.querySelector('.as-tree-file[data-action="toggle-inspector"]');
              if (logTreeBtn) logTreeBtn.classList.toggle('active', this.inspectorOpen);
            } else if (this.refs.workspace) {
              this.refs.workspace.classList.toggle('inspector-hidden', !this.inspectorOpen);
            }
            if (this.refs.inspectorToggleBtn) {
              this.refs.inspectorToggleBtn.classList.toggle('active-toggle', this.inspectorOpen);
            }
            break;
          case 'hw-power':
            this._toggleLockScreen();
            break;
          case 'hw-volup':
            this._changeVolume(0.1);
            break;
          case 'hw-voldown':
            this._changeVolume(-0.1);
            break;
          case 'hw-screenshot':
            this._takeScreenshotEffect();
            break;
          case 'nav-back':
            this._handleBack();
            break;
          case 'nav-home':
            if (this.osMode === 'off') return;
            this.osMode = 'home';
            this._renderViewport();
            break;
          case 'nav-recents':
            if (this.osMode === 'off') return;
            this.osMode = this.osMode === 'recents' ? (this.appRunning ? 'app' : 'home') : 'recents';
            this._renderViewport();
            break;
          case 'open-soundazar':
            this._launchApp();
            break;
          case 'open-chrome':
            global.location.href = 'index.html';
            break;
          case 'os-dummy':
            this._toast('App del sistema Android · Abre SoundAzar');
            break;
          case 'unlock-screen':
            this._toggleLockScreen();
            break;
          case 'lock-open-player':
            this.osMode = 'app';
            if (this.db.getCurrentUser()) {
              this.screen = 'player';
            }
            this._renderViewport();
            break;
          case 'lock-dismiss-media':
            this.mediaActive = false;
            this.audio.pause();
            this._renderViewport();
            break;
          case 'resume-app':
            this.osMode = 'app';
            this._renderViewport();
            break;
          case 'goto-login':
            this._navigate('login', false);
            break;
          case 'goto-register':
            this._navigate('register');
            break;
          case 'google-login':
            this._handleGoogleLogin(btn);
            break;
          case 'goto-tab':
            this._navigate(btn.dataset.target);
            break;
          case 'try-admin-blocked':
            this._attemptAdminAccess();
            break;
          case 'open-firebase-tab':
            this.inspectorOpen = true;
            this.refs.workspace.classList.remove('inspector-hidden');
            this.refs.inspectorToggleBtn.classList.add('active-toggle');
            this.inspectorTab = 'db';
            this.container.querySelectorAll('[data-insp-tab]').forEach((b) => {
              b.classList.toggle('active', b.dataset.inspTab === 'db');
            });
            this._renderInspector();
            break;
          case 'clear-fb-override':
            this.db.clearFirebaseOverride();
            global.location.reload();
            break;
          case 'refresh-firestore':
            this.db.refreshUsers().then(() => {
              this._renderViewport();
              this._renderInspector();
              this._toast('🔥 Firestore sincronizado');
            }).catch((err) => this._toast(err.message));
            break;
          case 'studio-signout':
            this.audio.pause();
            Promise.resolve(this.db.logout()).then(() => {
              if (typeof this.options.onStudioSignOut === 'function') {
                this.options.onStudioSignOut();
              } else {
                global.location.reload();
              }
            });
            break;
          case 'logout':
            Promise.resolve(this.db.logout()).then(() => {
              this.history = [];
              this._navigate('login', false);
              this._toast('Sesión cerrada correctamente');
            });
            break;
          case 'quick-fill':
            this._quickFillLogin(btn.dataset.user, btn.dataset.pass);
            break;
          case 'open-register-from-insp':
            this.osMode = 'app';
            Promise.resolve(this.db.getCurrentUser() ? this.db.logout() : null).then(() => {
              this._navigate('register', false);
            });
            break;
          case 'reset-db':
            this._openDialog(
              'Restablecer base de datos',
              'Se restaurarán los 2 administradores y 3 usuarios de ejemplo iniciales. ¿Deseas continuar?',
              async () => {
                await this.db.resetDemoData();
                this._navigate('login', false);
                this._renderInspector();
                this._toast('Base de datos inicial restaurada');
              },
              'Restablecer'
            );
            break;
          case 'clear-logcat':
            this.db.logs = [];
            this._renderLogcat();
            break;
          case 'toggle-pass': {
            const input = btn.parentElement.querySelector('input');
            if (input) {
              input.type = input.type === 'password' ? 'text' : 'password';
              btn.innerHTML = input.type === 'password' ? ICONS.eye : ICONS.eyeOff;
            }
            break;
          }
          case 'audio-play':
            this.mediaActive = true;
            this.audio.togglePlay();
            this.db.log(
              'I',
              'AudioService',
              this.audio.playing
                ? 'ForegroundService: Reproduciendo "' + (this.audio.getCurrentTrack()?.title || '') + '"'
                : 'ForegroundService: Pausa'
            );
            break;
          case 'audio-prev':
            this.mediaActive = true;
            this.audio.prev();
            break;
          case 'audio-next':
            this.mediaActive = true;
            this.audio.next();
            break;
          case 'audio-shuffle': {
            this.mediaActive = true;
            const total = (this.audio.tracks || []).length;
            if (total > 1) {
              const cur = this.audio.getState().idx;
              let rnd = cur;
              while (rnd === cur) rnd = Math.floor(Math.random() * total);
              this.audio.selectTrack(rnd, true);
            } else {
              this.audio.next();
            }
            break;
          }
          case 'audio-mode':
            this.audio.selectMode(btn.dataset.mode);
            break;
          case 'audio-select':
            this.mediaActive = true;
            this.audio.selectTrack(Number(btn.dataset.idx), true);
            break;
          case 'audio-filter':
            this.playerFilter = btn.dataset.filter;
            this._renderViewport();
            break;
          case 'track-source':
            this.addTrackSource = btn.dataset.source === 'mp3' ? 'mp3' : 'youtube';
            this._renderViewport();
            break;
          case 'edit-track':
            e.stopPropagation();
            this.editingTrackId = btn.dataset.trackId || null;
            this._renderViewport();
            const editEl = this.container.querySelector('.sa-edit-track-box');
            if (editEl) editEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            break;
          case 'cancel-edit-track':
            this.editingTrackId = null;
            this._renderViewport();
            break;
          case 'delete-track':
            e.stopPropagation();
            this._confirmDeleteTrack(btn.dataset.trackId, btn.dataset.trackTitle);
            break;
          case 'toggle-fav':
            this._handleToggleFavorite(btn.dataset.trackId);
            break;
          case 'select-swatch':
            this._handleSelectSwatch(btn);
            break;
          case 'pick-profile-photo': {
            const inp = this.container.querySelector('#saProfilePhotoInput');
            if (inp) inp.click();
            break;
          }
          case 'remove-profile-photo':
            this._handleRemoveProfilePhoto();
            break;
          case 'admin-subtab':
            this.adminSubTab = btn.dataset.subtab === 'catalog' ? 'catalog' : 'users';
            this.editingTrackId = null;
            this._renderViewport();
            break;
          case 'admin-filter':
            this.adminRoleFilter = btn.dataset.role;
            this._renderViewport();
            break;
          case 'admin-delete':
            this._confirmDeleteUser(btn.dataset.uid, btn.dataset.uname);
            break;
          case 'dialog-cancel':
            this._closeDialog();
            break;
          case 'dialog-confirm':
            if (typeof this.pendingDialogAction === 'function') {
              const fn = this.pendingDialogAction;
              this._closeDialog();
              fn();
            } else {
              this._closeDialog();
            }
            break;
        }
      });

      this.container.addEventListener('submit', (e) => {
        const form = e.target.closest('form[data-form]');
        if (!form) return;
        e.preventDefault();
        const type = form.dataset.form;
        if (type === 'login') this._submitLogin(form);
        else if (type === 'register') this._submitRegister(form);
        else if (type === 'profile') this._submitProfile(form);
        else if (type === 'creator-track') this._submitCreatorTrack(form);
        else if (type === 'edit-track') this._submitEditTrack(form);
        else if (type === 'firebase-override') this._submitFirebaseOverride(form);
      });

      this.container.addEventListener('input', (e) => {
        if (e.target.matches('[data-input="admin-search"]')) {
          this.adminQuery = e.target.value;
          this._renderAdminListOnly();
        }
      });

      this.container.addEventListener('change', (e) => {
        if (e.target.matches('[data-select="admin-role"]')) {
          this._handleAdminRoleChange(e.target.dataset.uid, e.target.value);
        } else if (e.target.matches('#saProfilePhotoInput')) {
          const f = e.target.files && e.target.files[0];
          if (f) this._handleUploadProfilePhoto(f);
          e.target.value = '';
        } else if (e.target.matches('#saMp3FileInput')) {
          const f = e.target.files && e.target.files[0];
          const lbl = this.container.querySelector('#saMp3FileName');
          if (lbl) lbl.textContent = f ? f.name : 'Seleccionar archivo .mp3 / .wav...';
          const titleInp = this.container.querySelector('form[data-form="creator-track"] [name="title"]');
          if (f && titleInp && !titleInp.value.trim()) {
            titleInp.value = f.name.replace(/\.[^.]+$/, '');
          }
        } else if (e.target.matches('#saCoverFileInput')) {
          const cf = e.target.files && e.target.files[0];
          const lbl = this.container.querySelector('#saCoverFileName');
          if (lbl) lbl.textContent = cf ? cf.name : 'Portada / imagen (opcional)...';
        } else if (e.target.matches('#saEditCoverFileInput')) {
          const ef = e.target.files && e.target.files[0];
          const lbl = this.container.querySelector('#saEditCoverFileName');
          if (lbl) lbl.textContent = ef ? ef.name : 'Cambiar portada (opcional)...';
        }
      });
    }

    _startClock() {
      const tick = () => {
        const c = getClockStrings();
        if (this.refs.sbClock) this.refs.sbClock.textContent = c.time;
        const bigClock = this.container.querySelector('[data-live-clock]');
        if (bigClock) bigClock.textContent = c.time;
        const bigDate = this.container.querySelector('[data-live-date]');
        if (bigDate) bigDate.textContent = c.date;
      };
      tick();
      clearInterval(this.clockTimer);
      this.clockTimer = setInterval(tick, 15000);
    }

    _launchApp(prefillUser) {
      clearTimeout(this.splashTimer);
      this.appRunning = true;
      this.osMode = 'app';
      this.screen = 'splash';
      this.history = [];
      this._renderViewport();
      this.db.log('I', 'ActivityMgr', 'START u0 {cmp=com.soundazar.app/.SplashActivity}');

      this.splashTimer = setTimeout(() => {
        const current = this.db.getCurrentUser();
        if (current) {
          this._navigate('welcome', false);
        } else {
          this._navigate('login', false);
          if (prefillUser) {
            const uInput = this.container.querySelector('#saLoginId');
            if (uInput) uInput.value = prefillUser;
          }
        }
      }, 950);
    }

    // Cambia de pantalla dentro de la app guardando historial y comprobando permisos de admin
    _navigate(target, pushHistory = true) {
      const user = this.db.getCurrentUser();

      // Route guard: protected screens require login
      if (['welcome', 'player', 'profile', 'admin'].includes(target) && !user) {
        this._toast('Inicia sesión para acceder');
        target = 'login';
      }

      // Role guard: Admin screen strictly requires 'admin'
      if (target === 'admin' && user && user.role !== 'admin') {
        this._attemptAdminAccess();
        return;
      }

      if (pushHistory && this.screen && this.screen !== target && this.screen !== 'splash') {
        this.history.push(this.screen);
        if (this.history.length > 20) this.history.shift();
      }

      this.osMode = 'app';
      this.screen = target;
      this._updateTopMetadata();
      this._renderViewport();
      if (target === 'admin' && this.db.isFirebaseActive()) {
        this.db.refreshUsers().then(() => this._renderAdminListOnly()).catch(() => {});
      }
    }

    _attemptAdminAccess() {
      const u = this.db.getCurrentUser();
      this.db.log(
        'E',
        'AccessControl',
        'Bloqueado acceso a AdminUsersActivity para @' +
          (u ? u.username : 'anon') +
          ' (rol=' +
          (u ? u.role.toUpperCase() : 'NONE') +
          ')'
      );
      this._toast('🔒 Acceso denegado · Solo rol Administrador');
    }

    _handleBack() {
      if (this.osMode === 'lock') {
        this._toggleLockScreen();
        return;
      }
      if (this.osMode === 'recents') {
        this.osMode = this.appRunning ? 'app' : 'home';
        this._renderViewport();
        return;
      }
      if (this.osMode === 'home') {
        this._toast('Estás en la pantalla de inicio Android');
        return;
      }
      if (this.history.length) {
        const prev = this.history.pop();
        this._navigate(prev, false);
      } else if (this.screen === 'register') {
        this._navigate('login', false);
      } else if (this.screen !== 'welcome' && this.screen !== 'login') {
        this._navigate(this.db.getCurrentUser() ? 'welcome' : 'login', false);
      } else {
        this.osMode = 'home';
        this._renderViewport();
      }
    }

    // Alterna entre pantalla activa y pantalla de bloqueo del dispositivo (botón Power)
    _toggleLockScreen() {
      if (this.osMode === 'lock') {
        this.osMode = this.previousOsMode || 'app';
        this.db.log('D', 'PowerMgr', 'Pantalla encendida (WAKE_LOCK released)');
      } else {
        this.previousOsMode = this.osMode;
        this.osMode = 'lock';
        this.db.log(
          'I',
          'PowerMgr',
          this.audio.playing
            ? 'Pantalla apagada · Audio continúa en ForegroundService'
            : 'Pantalla bloqueada'
        );
      }
      this._renderViewport();
    }

    _changeVolume(delta) {
      const v = this.audio.adjustVolume(delta);
      const pct = Math.round(v * 100);
      if (this.refs.volFill) this.refs.volFill.style.height = pct + '%';
      if (this.refs.volPct) this.refs.volPct.textContent = pct + '%';
      if (this.refs.volHud) {
        this.refs.volHud.classList.add('show');
        clearTimeout(this.volTimer);
        this.volTimer = setTimeout(() => this.refs.volHud.classList.remove('show'), 1500);
      }
    }

    _takeScreenshotEffect() {
      if (this.refs.flash) {
        this.refs.flash.classList.add('flash');
        setTimeout(() => this.refs.flash.classList.remove('flash'), 200);
      }
      this.db.log('I', 'Screenshot', 'Captura de Pixel 8 Pro registrada (' + this.screen + ')');
      this._toast('📷 Captura simulada · Usa Win+Shift+S para guardarla en tu PDF');
    }

    _toast(msg) {
      if (!this.refs.toast) return;
      this.refs.toast.textContent = msg;
      this.refs.toast.classList.add('show');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        if (this.refs.toast) this.refs.toast.classList.remove('show');
      }, 2600);
    }

    _openDialog(title, message, onConfirm, confirmLabel = 'Eliminar') {
      this.refs.dialogTitle.textContent = title;
      this.refs.dialogMsg.textContent = message;
      const confirmBtn = this.container.querySelector('[data-action="dialog-confirm"]');
      if (confirmBtn) confirmBtn.textContent = confirmLabel;
      this.pendingDialogAction = onConfirm;
      this.refs.dialogBackdrop.classList.add('show');
    }

    _closeDialog() {
      this.pendingDialogAction = null;
      this.refs.dialogBackdrop.classList.remove('show');
    }

    _updateBackendBadge() {
      const el = this.refs.backendBadge;
      if (!el) return;
      const st = this.db.getStats();
      if (st.mode === 'firebase') {
        el.innerHTML = `<span class="avd-dot" style="background:#3ddc84;box-shadow:0 0 8px #3ddc84"></span>${ICONS.firebase}<span>Firebase · ${esc(st.projectId)}</span>`;
      } else {
        el.innerHTML = `<span class="avd-dot" style="background:#f59e0b;box-shadow:0 0 8px #f59e0b"></span><span>Modo Local · Conectar Firebase</span>`;
      }
    }

    _updateTopMetadata() {
      const activityMap = {
        splash: 'SplashActivity.kt',
        login: 'LoginActivity.kt',
        register: 'RegisterActivity.kt',
        welcome: 'WelcomeActivity.kt',
        player: 'PlayerActivity.kt',
        profile: 'ProfileEditActivity.kt',
        admin: 'AdminUsersActivity.kt'
      };
      if (this.refs.activityName) {
        this.refs.activityName.textContent =
          this.osMode === 'app' ? activityMap[this.screen] || 'MainActivity.kt' : 'SystemUI (Android 15)';
      }
      const user = this.db.getCurrentUser();
      if (this.refs.sessionPill) {
        this.refs.sessionPill.innerHTML = user
          ? `Sesión: <strong>@${esc(user.username)}</strong> (${esc(ROLE_LABELS[user.role])})`
          : 'Sin sesión activa';
      }
      if (this.options.showCode && this.osMode === 'app') {
        const match = this.kotlinFiles.find((f) => f.screen === this.screen);
        if (match && this.activeKotlinFile !== match.id && this.openKotlinTabs.includes(match.id)) {
          this.activeKotlinFile = match.id;
          this._renderCodeEditor();
        }
      }
    }

    _renderCodeEditor() {
      if (!this.options.showCode || !this.refs.codeBody || !this.kotlinFiles.length) return;
      const currentFile = this.activeKotlinFile
        ? this.kotlinFiles.find((f) => f.id === this.activeKotlinFile) || null
        : null;

      if (this.refs.projectTree) {
        const javaFiles = this.kotlinFiles.filter((f) => f.folder !== 'gradle');
        const gradleFiles = this.kotlinFiles.filter((f) => f.folder === 'gradle');
        const renderFileBtn = (f) => `
          <button type="button" class="as-tree-file ${currentFile && f.id === currentFile.id ? 'active' : ''}" data-action="select-kt-file" data-file="${esc(f.id)}" title="${esc(f.id)}">
            <span class="kt-badge ${f.folder === 'gradle' ? 'gradle' : ''}">${f.folder === 'gradle' ? 'G' : 'K'}</span>
            <span>${esc(f.label || f.id)}</span>
          </button>
        `;
        const te = this.treeExpanded;
        this.refs.projectTree.innerHTML = `
          <button type="button" class="as-tree-folder" data-action="toggle-tree-folder" data-folder="app">
            <span class="as-tree-caret">${te.app ? '▾' : '▸'}</span><span>app</span>
          </button>
          ${
            te.app
              ? `
                <button type="button" class="as-tree-folder sub" data-action="toggle-tree-folder" data-folder="java">
                  <span class="as-tree-caret">${te.java ? '▾' : '▸'}</span><span>java / com.soundazar.app</span>
                </button>
                ${te.java ? javaFiles.map(renderFileBtn).join('') : ''}
              `
              : ''
          }
          <button type="button" class="as-tree-folder" data-action="toggle-tree-folder" data-folder="gradle" style="margin-top:6px">
            <span class="as-tree-caret">${te.gradle ? '▾' : '▸'}</span><span>Gradle Scripts</span>
          </button>
          ${te.gradle ? gradleFiles.map(renderFileBtn).join('') : ''}
          <button type="button" class="as-tree-folder" data-action="toggle-tree-folder" data-folder="tools" style="margin-top:6px">
            <span class="as-tree-caret">${te.tools ? '▾' : '▸'}</span><span>Herramientas</span>
          </button>
          ${
            te.tools
              ? `
                <button type="button" class="as-tree-file ${this.inspectorOpen ? 'active' : ''}" data-action="toggle-inspector" title="Mostrar u ocultar Logcat">
                  <span class="kt-badge logcat">${ICONS.logcat}</span>
                  <span>Logcat</span>
                </button>
              `
              : ''
          }
        `;
      }

      if (this.refs.editorTabs) {
        this.refs.editorTabs.innerHTML = this.openKotlinTabs
          .map((id) => this.kotlinFiles.find((f) => f.id === id))
          .filter(Boolean)
          .map(
            (f) => `
              <div class="as-editor-tab ${currentFile && f.id === currentFile.id ? 'active' : ''}" role="tab" data-action="select-kt-file" data-file="${esc(f.id)}">
                <span class="kt-badge ${f.folder === 'gradle' ? 'gradle' : ''}">${f.folder === 'gradle' ? 'G' : 'K'}</span>
                <span>${esc(f.label || f.id)}</span>
                <button type="button" class="as-tab-close" data-action="close-kt-tab" data-file="${esc(f.id)}" title="Cerrar ${esc(f.id)}" aria-label="Cerrar ${esc(f.id)}">${ICONS.close}</button>
              </div>
            `
          )
          .join('');
      }

      if (!currentFile) {
        if (this.refs.editorPath) this.refs.editorPath.textContent = 'Sin archivos abiertos';
        this.refs.codeBody.innerHTML = `
          <div class="as-editor-empty">
            <img src="img/soundazar-logo.png" alt="SoundAzar">
            <strong>No hay archivos abiertos</strong>
            <span>Haz clic en cualquier archivo del panel Project para volver a abrirlo</span>
          </div>
        `;
        return;
      }

      if (this.refs.editorPath) {
        const pathLabel = currentFile.pathLabel || (
          currentFile.folder === 'gradle'
            ? 'SoundAzar › ' + currentFile.id.replace(/\//g, ' › ')
            : 'app › src › main › java › com.soundazar.app › ' + currentFile.folder.replace(/\//g, ' › ') + ' › ' + currentFile.id
        );
        this.refs.editorPath.textContent = pathLabel;
      }

      this.refs.codeBody.innerHTML = renderKotlinCodeHtml(currentFile.code);
      this.refs.codeBody.scrollTop = 0;
    }

    /* ---------------- Form Handlers ---------------- */

    _quickFillLogin(user, pass) {
      this.osMode = 'app';
      if (this.db.getCurrentUser()) {
        this.db.logout();
      }
      this._navigate('login', false);
      const uEl = this.container.querySelector('#saLoginId');
      const pEl = this.container.querySelector('#saLoginPass');
      if (uEl) uEl.value = user;
      if (pEl) pEl.value = pass;
      this._toast('Credenciales listas · Pulsa Iniciar Sesión');
    }

    // Procesa el inicio de sesión con cuenta de Google llamando a db.loginWithGoogle()
    async _handleGoogleLogin(btn) {
      const alertEl = this.container.querySelector('.sa-form [data-alert]');
      const prevHtml = btn ? btn.innerHTML : '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Conectando con Google...';
      }
      try {
        const user = await this.db.loginWithGoogle();
        if (alertEl) alertEl.className = 'sa-alert';
        this.history = [];
        this._navigate('welcome', false);
        this._toast('¡Bienvenido con Google, @' + user.username + '!');
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.className = 'sa-alert error show';
        } else {
          this._toast(err.message);
        }
      } finally {
        if (btn && document.contains(btn)) {
          btn.disabled = false;
          btn.innerHTML = prevHtml;
        }
      }
    }

    // Procesa el formulario de Login (correo o @usuario + contraseña)
    async _submitLogin(form) {
      const alertEl = form.querySelector('[data-alert]');
      const submitBtn = form.querySelector('button[type="submit"]');
      const id = form.querySelector('[name="identifier"]').value;
      const pass = form.querySelector('[name="password"]').value;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Conectando...';
      }
      try {
        const user = await this.db.login(id, pass);
        if (alertEl) alertEl.className = 'sa-alert';
        this.history = [];
        this._navigate('welcome', false);
        this._toast('¡Bienvenido, @' + user.username + '!');
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.className = 'sa-alert error show';
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Iniciar Sesión';
        }
      }
    }

    // Procesa el formulario de Registro y redirige a la Pantalla de Bienvenida
    async _submitRegister(form) {
      const alertEl = form.querySelector('[data-alert]');
      const submitBtn = form.querySelector('button[type="submit"]');
      const fd = new FormData(form);
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creando cuenta...';
      }
      try {
        const user = await this.db.register({
          fullName: fd.get('fullName'),
          username: fd.get('username'),
          email: fd.get('email'),
          password: fd.get('password'),
          confirmPassword: fd.get('confirmPassword'),
          favoriteMode: fd.get('favoriteMode'),
          role: fd.get('role'),
          bio: fd.get('bio')
        });
        this.history = [];
        this._navigate('welcome', false);
        this._toast('Cuenta creada · ¡Hola @' + user.username + '!');
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.className = 'sa-alert error show';
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Registrarme y Entrar';
        }
      }
    }

    // Guarda los cambios del perfil del usuario en Firebase (nombre, @usuario, modo, bio, clave)
    async _submitProfile(form) {
      const alertEl = form.querySelector('[data-alert]');
      const user = this.db.getCurrentUser();
      if (!user) return;
      const fd = new FormData(form);
      try {
        const updated = await this.db.updateProfile(user.id, {
          fullName: fd.get('fullName'),
          username: fd.get('username'),
          email: fd.get('email'),
          favoriteMode: fd.get('favoriteMode'),
          role: fd.get('role') || user.role,
          bio: fd.get('bio'),
          avatarColor: fd.get('avatarColor') || user.avatarColor,
          newPassword: fd.get('newPassword')
        });
        this._renderViewport();
        const freshAlert = this.container.querySelector('form[data-form="profile"] [data-alert]');
        if (freshAlert) {
          freshAlert.textContent = '✓ Datos guardados correctamente para @' + updated.username;
          freshAlert.className = 'sa-alert success show';
        }
        this._toast('Perfil actualizado en SoundAzarDB');
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.className = 'sa-alert error show';
        }
      }
    }

    // Publica una nueva canción (YouTube o MP3) desde el Panel Admin -> Catálogo Musical
    async _submitCreatorTrack(form) {
      const user = this.db.getCurrentUser();
      if (!user) return;
      const fd = new FormData(form);
      const fileInput = form.querySelector('#saMp3FileInput');
      const file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      const coverInput = form.querySelector('#saCoverFileInput');
      const coverFile = coverInput && coverInput.files && coverInput.files[0] ? coverInput.files[0] : null;
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Guardando...';
      }
      try {
        const track = await this.db.addCustomTrack(user.id, {
          title: fd.get('title'),
          mode: fd.get('mode'),
          sourceType: this.addTrackSource,
          youtubeUrl: fd.get('youtubeUrl'),
          mp3Url: fd.get('mp3Url'),
          file,
          coverFile
        });
        const allTracks = this.db.getTracks();
        this.audio.setTracks(allTracks);
        const newIdx = allTracks.findIndex((t) => t.id === track.id);
        this.audio.selectTrack(newIdx >= 0 ? newIdx : 0, true);
        this._renderViewport();
        this._toast(
          track.localOnly
            ? 'Guardada en tu navegador: "' + track.title + '"'
            : '✓ Guardada en Firebase: "' + track.title + '"'
        );
      } catch (err) {
        this._toast(err.message);
      } finally {
        if (submitBtn && document.contains(submitBtn)) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Publicar';
        }
      }
    }

    // Guarda las modificaciones de una canción existente (título, modo, enlace o portada)
    async _submitEditTrack(form) {
      const user = this.db.getCurrentUser();
      if (!user || !this.editingTrackId) return;
      const fd = new FormData(form);
      const coverInput = form.querySelector('#saEditCoverFileInput');
      const coverFile = coverInput && coverInput.files && coverInput.files[0] ? coverInput.files[0] : null;
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Guardando...';
      }
      try {
        const updated = await this.db.updateCustomTrack(user.id, this.editingTrackId, {
          title: fd.get('title'),
          mode: fd.get('mode'),
          youtubeUrl: fd.get('youtubeUrl'),
          coverFile,
          removeCover: fd.get('removeCover') === 'on'
        });
        this.editingTrackId = null;
        this.audio.setTracks(this.db.getTracks());
        this._renderViewport();
        this._syncAudioUI();
        this._toast('✓ Canción "' + updated.title + '" actualizada');
      } catch (err) {
        this._toast(err.message);
      } finally {
        if (submitBtn && document.contains(submitBtn)) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Guardar';
        }
      }
    }

    _confirmDeleteTrack(trackId, trackTitle) {
      this._openDialog(
        'Eliminar canción',
        '¿Seguro que deseas eliminar "' + (trackTitle || 'esta pista') + '" de forma permanente?',
        async () => {
          await this._handleDeleteTrack(trackId, trackTitle);
        },
        'Eliminar'
      );
    }

    async _handleDeleteTrack(trackId, trackTitle) {
      const user = this.db.getCurrentUser();
      if (!user || !trackId) return;
      try {
        const cur = this.audio.getCurrentTrack();
        if (cur && cur.id === trackId) this.audio.pause();
        if (this.editingTrackId === trackId) this.editingTrackId = null;
        await this.db.deleteCustomTrack(user.id, trackId);
        this.audio.setTracks(this.db.getTracks());
        this._renderViewport();
        this._toast('Canción "' + (trackTitle || '') + '" eliminada');
      } catch (err) {
        this._toast(err.message);
      }
    }

    _submitFirebaseOverride(form) {
      const alertEl = form.querySelector('[data-alert]');
      const fd = new FormData(form);
      try {
        const cfg = this.db.saveFirebaseOverride(fd.get('fbSnippet'), fd.get('adminEmails'));
        if (alertEl) {
          alertEl.textContent = '✓ Conectando con "' + cfg.projectId + '"...';
          alertEl.className = 'sa-alert success show';
        }
        setTimeout(() => global.location.reload(), 450);
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.className = 'sa-alert error show';
        }
      }
    }

    async _handleToggleFavorite(trackId) {
      const user = this.db.getCurrentUser();
      if (!user || !trackId) return;
      const favs = await this.db.toggleFavorite(user.id, trackId);
      const isFav = favs.includes(trackId);
      this._toast(isFav ? '⭐ Guardado en tus favoritos' : 'Quitado de favoritos');
      this._renderViewport();
    }

    _handleSelectSwatch(btn) {
      const hidden = this.container.querySelector('#saAvatarColorInput');
      if (hidden) hidden.value = btn.dataset.color;
      this.container.querySelectorAll('.sa-swatch').forEach((s) => s.classList.remove('selected'));
      btn.classList.add('selected');
      const preview = this.container.querySelector('#saProfileAvatarPreview');
      if (preview) preview.style.background = btn.dataset.color;
    }

    // Sube, comprime y guarda la nueva foto de perfil al pulsar sobre el avatar
    async _handleUploadProfilePhoto(file) {
      const user = this.db.getCurrentUser();
      if (!user || !file) return;
      if (!file.type || !file.type.startsWith('image/')) {
        this._toast('Selecciona una imagen válida (JPG, PNG o WEBP).');
        return;
      }
      try {
        this._toast('Subiendo foto de perfil...');
        const updated = await this.db.updateProfile(user.id, { photoFile: file });
        const preview = this.container.querySelector('#saProfileAvatarPreview');
        if (preview) preview.innerHTML = avatarInner(updated);
        const removeBtn = this.container.querySelector('[data-action="remove-profile-photo"]');
        if (removeBtn) removeBtn.style.display = updated.photoURL ? 'inline-flex' : 'none';
        const actionsRow = this.container.querySelector('.sa-photo-actions');
        if (actionsRow) actionsRow.style.display = updated.photoURL ? 'flex' : 'none';
        this._toast('✓ Foto de perfil actualizada');
      } catch (err) {
        this._toast(err && err.message ? err.message : 'No se pudo actualizar la foto.');
      }
    }

    // Elimina la foto de perfil personalizada y vuelve al avatar con iniciales
    async _handleRemoveProfilePhoto() {
      const user = this.db.getCurrentUser();
      if (!user) return;
      try {
        const updated = await this.db.updateProfile(user.id, { removePhoto: true });
        const preview = this.container.querySelector('#saProfileAvatarPreview');
        if (preview) preview.innerHTML = avatarInner(updated);
        const removeBtn = this.container.querySelector('[data-action="remove-profile-photo"]');
        if (removeBtn) removeBtn.style.display = 'none';
        const actionsRow = this.container.querySelector('.sa-photo-actions');
        if (actionsRow) actionsRow.style.display = 'none';
        this._toast('Foto de perfil eliminada');
      } catch (err) {
        this._toast(err && err.message ? err.message : 'No se pudo quitar la foto.');
      }
    }

    // Pide confirmación y elimina la cuenta de un usuario desde el Panel Admin
    _confirmDeleteUser(uid, uname) {
      this._openDialog(
        'Eliminar usuario',
        '¿Seguro que deseas eliminar la cuenta @' +
          uname +
          '? Sus datos se borrarán de SoundAzarDB.',
        async () => {
          const me = this.db.getCurrentUser();
          if (!me) return;
          try {
            await this.db.deleteUser(me.id, uid);
            this._renderViewport();
            this._renderInspector();
            this._toast('🗑️ Usuario @' + uname + ' eliminado');
          } catch (err) {
            this._toast(err.message);
          }
        },
        'Eliminar'
      );
    }

    // Cambia el rol de un usuario (Oyente <-> Administrador) desde el Panel Admin
    async _handleAdminRoleChange(uid, newRole) {
      const me = this.db.getCurrentUser();
      if (!me) return;
      try {
        const updated = await this.db.updateUserRole(me.id, uid, newRole);
        this._renderViewport();
        this._renderInspector();
        this._toast('Rol de @' + updated.username + ' -> ' + ROLE_LABELS[updated.role]);
      } catch (err) {
        this._toast(err.message);
        this._renderViewport();
      }
    }

    /* ---------------- Viewport Rendering ---------------- */

    // Decide qué vista pintar en el teléfono (Inicio OS, Bloqueo, Recientes o pantalla de la app)
    _renderViewport() {
      this._updateTopMetadata();
      const vp = this.refs.viewport;
      if (!vp) return;

      const screenEl = this.refs.avdScreen || this.container.querySelector('.avd-screen');
      if (screenEl) {
        screenEl.classList.toggle('is-stopped', this.osMode === 'off');
      }
      if (this.osMode === 'off') {
        vp.innerHTML = '';
        return;
      }

      if (this.osMode === 'home') {
        vp.innerHTML = this._tplOsHome();
        return;
      }
      if (this.osMode === 'lock') {
        vp.innerHTML = this._tplOsLock();
        this._bindLockProgressBar();
        return;
      }
      if (this.osMode === 'recents') {
        vp.innerHTML = this._tplOsRecents();
        return;
      }

      switch (this.screen) {
        case 'splash':
          vp.innerHTML = this._tplSplash();
          break;
        case 'login':
          vp.innerHTML = this._tplLogin();
          break;
        case 'register':
          vp.innerHTML = this._tplRegister();
          break;
        case 'welcome':
          vp.innerHTML = this._tplWelcome();
          break;
        case 'player':
          vp.innerHTML = this._tplPlayer();
          this._bindPlayerProgressBar();
          break;
        case 'profile':
          vp.innerHTML = this._tplProfile();
          break;
        case 'admin':
          vp.innerHTML = this._tplAdmin();
          break;
        default:
          vp.innerHTML = this._tplLogin();
      }
      this._syncAudioUI();
    }

    // Plantilla del escritorio móvil (reloj, mini reproductor si hay música activa e iconos de apps)
    _tplOsHome() {
      const c = getClockStrings();
      const st = this.audio.getState();
      const mediaHtml = this.appRunning && this.mediaActive && st.track
        ? `
          <div class="os-media-widget">
            <img src="${esc(trackCover(st.track))}" alt="${esc(st.track.title)}">
            <div class="os-media-info">
              <strong>${esc(st.track.title)}</strong>
            </div>
            <div class="os-media-btns">
              <button type="button" data-action="audio-prev" title="Anterior">${ICONS.prevFill}</button>
              <button type="button" data-action="audio-play" title="${st.playing ? 'Pausar' : 'Reproducir'}">${st.playing ? ICONS.pauseFill : ICONS.playFill}</button>
              <button type="button" data-action="audio-next" title="Siguiente">${ICONS.nextFill}</button>
            </div>
          </div>
        `
        : '';

      return `
        <div class="os-home">
          <div>
            <div class="os-clock-widget">
              <div class="os-clock-time" data-live-clock>${c.time}</div>
              <div class="os-clock-date" data-live-date>${esc(c.date)}</div>
            </div>
            ${mediaHtml}
          </div>

          <div>
            <div class="os-apps-grid">
              <button type="button" class="os-app-icon" data-action="open-soundazar">
                <span class="os-icon-box soundazar-launcher"><img src="img/soundazar-logo.png" alt="SoundAzar"></span>
                <span style="color:#00e5e9">SoundAzar</span>
              </button>
              <button type="button" class="os-app-icon" data-action="os-dummy">
                <span class="os-icon-box realistic-app">${ICONS.appSettings}</span>
                <span>Ajustes</span>
              </button>
              <button type="button" class="os-app-icon" data-action="os-dummy">
                <span class="os-icon-box realistic-app">${ICONS.appCamera}</span>
                <span>Cámara</span>
              </button>
              <button type="button" class="os-app-icon" data-action="open-chrome" title="Volver a la página web">
                <span class="os-icon-box realistic-app">${ICONS.appChrome}</span>
                <span>Chrome</span>
              </button>
            </div>
            <div class="os-search-pill">
              <span style="display:inline-flex;align-items:center;gap:8px">${GOOGLE_SVG}<span>Buscar en Pixel 8 Pro...</span></span>
              <span style="width:15px;height:15px;color:#94a3b8;display:grid;place-items:center">${ICONS.mic}</span>
            </div>
          </div>
        </div>
      `;
    }

    // Plantilla de la pantalla de bloqueo: fondo Android sin música o reproductor con portada si suena audio
    _tplOsLock() {
      const c = getClockStrings();
      const st = this.audio.getState();
      const t = st.track;
      const hasMedia = Boolean(this.appRunning && this.mediaActive && t);

      if (!hasMedia) {
        return `
          <div class="os-lock">
            <div>
              <div class="os-lock-badge" style="display:inline-flex;align-items:center;gap:6px"><span style="width:12px;height:12px;display:grid;place-items:center">${ICONS.lock}</span><span>Android 15 · Lock Screen</span></div>
              <div class="os-clock-time" style="margin-top:12px" data-live-clock>${c.time}</div>
              <div class="os-clock-date" data-live-date>${esc(c.date)}</div>
            </div>
            <button type="button" class="os-unlock-btn" data-action="unlock-screen">${ICONS.unlock}<span>Desbloquear pantalla</span></button>
          </div>
        `;
      }

      const user = this.db.getCurrentUser();
      const isFav = Boolean(user && Array.isArray(user.favorites) && user.favorites.includes(t.id));
      const pct = st.duration > 0 ? Math.min(100, Math.max(0, (st.elapsed / st.duration) * 100)) : 0;
      const artistSub = t.sub ? t.sub.split('•')[0].trim() : (t.author || 'SoundAzar');

      return `
        <div class="os-lock has-media ${st.playing ? 'is-playing' : ''}" data-lock-media="${esc(t.id)}">
          <div class="os-lock-mini-clock">
            <span class="os-lock-mini-icon">${ICONS.lock}</span>
            <span data-live-clock>${c.time}</span>
            <span class="os-lock-mini-sep">·</span>
            <span data-live-date>${esc(c.date)}</span>
          </div>

          <div class="os-lock-hero">
            <div class="os-lock-cover-card" data-action="lock-open-player" title="Abrir reproductor SoundAzar">
              <img src="${esc(trackCover(t))}" alt="${esc(t.title)}">
            </div>

            <div class="os-lock-hero-meta">
              <strong data-lock-player="title">${esc(t.title)}</strong>
              <span data-lock-player="sub">${esc(artistSub)}</span>
            </div>
          </div>

          <div class="os-lock-glass-card">
            <div class="os-lock-media-top">
              <span class="os-lock-media-app">
                <span class="os-lock-note-ico">${ICONS.musicNote}</span>
                <span>Altavoz del teléfono</span>
              </span>
              <button type="button" class="os-lock-output-pill" data-action="lock-open-player" title="Abrir reproductor SoundAzar">Salida multimedia</button>
            </div>

            <div class="os-lock-progress-wrap">
              <div class="os-lock-bar" data-lock-player="bar" role="slider" aria-label="Progreso de reproducción">
                <div class="os-lock-bar-track"></div>
                <div class="os-lock-bar-fill" data-lock-player="fill" style="width:${pct}%"></div>
                <span class="os-lock-bar-thumb" data-lock-player="thumb" style="left:${pct}%"></span>
              </div>
              <div class="os-lock-times">
                <span data-lock-player="elapsed">${formatTime00MMSS(st.elapsed)}</span>
                <span data-lock-player="duration">${st.duration > 0 ? formatTime00MMSS(st.duration) : '--:--'}</span>
              </div>
            </div>

            <div class="os-lock-controls">
              <button type="button" class="os-lock-ctrl fav ${isFav ? 'is-fav' : ''}" data-action="toggle-fav" data-track-id="${esc(t.id)}" title="${isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}" aria-label="Favorito">${ICONS.star}</button>
              <button type="button" class="os-lock-ctrl" data-action="audio-prev" title="Anterior" aria-label="Anterior">${ICONS.prevFill}</button>
              <button type="button" class="os-lock-ctrl play-main" data-action="audio-play" data-lock-player="playBtn" title="${st.playing ? 'Pausar' : 'Reproducir'}" aria-label="Reproducir o pausar">${st.playing ? ICONS.pauseFill : ICONS.playFill}</button>
              <button type="button" class="os-lock-ctrl" data-action="audio-next" title="Siguiente" aria-label="Siguiente">${ICONS.nextFill}</button>
              <button type="button" class="os-lock-ctrl" data-action="audio-shuffle" title="Reproducción aleatoria" aria-label="Aleatorio">${ICONS.shuffle}</button>
            </div>
          </div>

          <button type="button" class="os-unlock-btn os-unlock-compact" data-action="unlock-screen">${ICONS.unlock}<span>Desbloquear</span></button>
        </div>
      `;
    }

    // Plantilla de Apps Recientes (permite volver a la app o cerrarla deteniendo el reproductor)
    _tplOsRecents() {
      if (!this.appRunning) {
        return `
          <div class="os-recents">
            <div style="font-size:11px;color:#94a3b8;font-weight:700">APPS RECIENTES</div>
            <p style="font-size:12px;color:#64748b;text-align:center;margin:10px 0 18px">No hay aplicaciones abiertas en segundo plano</p>
            <button type="button" class="sa-btn sa-btn-ghost" data-action="nav-home">Volver al inicio</button>
          </div>
        `;
      }
      const u = this.db.getCurrentUser();
      return `
        <div class="os-recents">
          <div style="font-size:11px;color:#94a3b8;font-weight:700">APPS RECIENTES</div>
          <div class="os-recent-card">
            <div class="os-recent-head">
              <img src="img/soundazar-logo.png" alt="SoundAzar">
              <span>SoundAzar · ${u ? '@' + esc(u.username) : 'Autenticación'}</span>
            </div>
            <div class="os-recent-preview">
              <img src="img/soundazar-welcome.jpg" alt="SoundAzar preview">
              <div style="display:flex;gap:8px;justify-content:center">
                <button type="button" class="sa-btn sa-btn-primary" data-action="resume-app">Abrir App</button>
                <button type="button" class="sa-btn sa-btn-danger" data-action="close-recent-app">Cerrar</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // Plantilla de la pantalla de carga inicial (Splash) con logo e imagen de bienvenida
    _tplSplash() {
      const fb = this.db.isFirebaseActive();
      return `
        <div class="sa-splash">
          <img class="sa-splash-bg" src="img/soundazar-welcome.jpg" alt="">
          <div class="sa-splash-content">
            <img class="sa-splash-logo" src="img/soundazar-logo.png" alt="Icono SoundAzar">
            <h2>SOUND<span style="color:#00e5e9">AZAR</span></h2>
            <p>"Que el único límite sea tu ritmo"</p>
            <div class="sa-splash-bar"><div class="sa-splash-fill"></div></div>
            <small style="color:#94a3b8;font-size:10px">${fb ? 'Conectando con Firebase Auth &amp; Firestore...' : 'Iniciando SoundAzar (Modo local)...'}</small>
          </div>
        </div>
      `;
    }

    // Plantilla de Inicio de Sesión (correo/@usuario + contraseña y botón de Google)
    _tplLogin() {
      const isFb = this.db.isFirebaseActive();
      const helperHtml = isFb
        ? ''
        : `
          <details class="sa-quick-box">
            <summary>⚡ Cuentas locales de prueba (antes de conectar Firebase)</summary>
            <div class="sa-quick-list">
              <div class="sa-quick-item">
                <div><strong>@admin</strong> · <span style="color:#ff77bd">Admin</span><br><small style="color:#94a3b8">clave: admin123</small></div>
                <button type="button" data-action="quick-fill" data-user="admin" data-pass="admin123">Rellenar</button>
              </div>
              <div class="sa-quick-item">
                <div><strong>@dj_nova</strong> · <span style="color:#00e5e9">Creador</span><br><small style="color:#94a3b8">clave: demo1234</small></div>
                <button type="button" data-action="quick-fill" data-user="dj_nova" data-pass="demo1234">Rellenar</button>
              </div>
              <div class="sa-quick-item">
                <div><strong>@carlos_music</strong> · <span style="color:#00ff91">Oyente</span><br><small style="color:#94a3b8">clave: demo1234</small></div>
                <button type="button" data-action="quick-fill" data-user="carlos_music" data-pass="demo1234">Rellenar</button>
              </div>
            </div>
          </details>
        `;

      return `
        <div class="sa-scroll">
          <div class="sa-auth-hero">
            <img class="sa-auth-banner" src="img/soundazar-welcome.jpg" alt="Bienvenida SoundAzar">
            <div class="sa-auth-overlay">
              <img src="img/soundazar-logo.png" alt="Logo SoundAzar">
              <div>
                <h3>SOUND<span style="color:#00e5e9">AZAR</span></h3>
                <p>${isFb ? 'Firebase Auth &amp; Cloud Firestore' : 'Acceso de usuarios y administradores'}</p>
              </div>
            </div>
          </div>

          <form class="sa-form" data-form="login" novalidate>
            <div class="sa-alert" data-alert></div>

            <div class="sa-field">
              <label for="saLoginId">${isFb ? 'Correo electrónico (o @usuario)' : 'Usuario o correo electrónico'}</label>
              <input class="sa-input" id="saLoginId" name="identifier" type="text" placeholder="${isFb ? 'tu@correo.com' : 'Ej: admin o carlos_music'}" autocomplete="username" required>
            </div>

            <div class="sa-field">
              <label for="saLoginPass">Contraseña</label>
              <div class="sa-pass-wrap">
                <input class="sa-input" id="saLoginPass" name="password" type="password" placeholder="••••••••" autocomplete="current-password" required>
                <button type="button" class="sa-pass-toggle" data-action="toggle-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
              </div>
            </div>

            <button type="submit" class="sa-btn sa-btn-primary">Iniciar Sesión</button>
            <div class="sa-divider">o continúa con</div>
            <button type="button" class="sa-btn sa-btn-google" data-action="google-login">${GOOGLE_SVG}<span>Continuar con Google</span></button>
            <button type="button" class="sa-btn sa-btn-ghost" data-action="goto-register">¿No tienes cuenta? Regístrate</button>
          </form>

          ${helperHtml}
        </div>
      `;
    }

    // Plantilla de Registro de nuevo usuario con todos los datos necesarios de SoundAzar
    _tplRegister() {
      return `
        <div class="sa-appbar">
          <div class="sa-appbar-brand">
            <button type="button" class="sa-icon-btn" data-action="goto-login" aria-label="Volver">${ICONS.arrowBack}</button>
            <div>
              <div class="sa-appbar-title">Crear cuenta</div>
              <span class="sa-appbar-sub">Registro SoundAzar</span>
            </div>
          </div>
          <img src="img/soundazar-logo.png" alt="Logo" style="width:28px;height:28px;border-radius:7px">
        </div>

        <div class="sa-scroll">
          <form class="sa-form" data-form="register" novalidate>
            <div class="sa-alert" data-alert></div>

            <div class="sa-field">
              <label for="regName">Nombre completo *</label>
              <input class="sa-input" id="regName" name="fullName" type="text" placeholder="Ej: Elena García" required>
            </div>

            <div class="sa-field">
              <label for="regUser">Nombre de usuario *</label>
              <input class="sa-input" id="regUser" name="username" type="text" placeholder="Ej: elena_beats" required>
            </div>

            <div class="sa-field">
              <label for="regEmail">Correo electrónico *</label>
              <input class="sa-input" id="regEmail" name="email" type="email" placeholder="elena@correo.com" required>
            </div>

            <div class="sa-field">
              <label for="regMode">Modo musical favorito</label>
              <select class="sa-select" id="regMode" name="favoriteMode">
                <option value="chill">🎧 Chill & Lo-Fi</option>
                <option value="gym">⚡ Gym & Energía</option>
                <option value="study">📚 Study & Focus</option>
                <option value="podcast">🎙️ Podcasts</option>
              </select>
            </div>

            <div class="sa-field">
              <label for="regPass">Contraseña (mín. 6 caracteres) *</label>
              <div class="sa-pass-wrap">
                <input class="sa-input" id="regPass" name="password" type="password" placeholder="Mínimo 6 caracteres" required>
                <button type="button" class="sa-pass-toggle" data-action="toggle-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
              </div>
            </div>

            <div class="sa-field">
              <label for="regPass2">Confirmar contraseña *</label>
              <input class="sa-input" id="regPass2" name="confirmPassword" type="password" placeholder="Repite tu contraseña" required>
            </div>

            <div class="sa-field">
              <label for="regBio">Biografía breve (opcional)</label>
              <textarea class="sa-textarea" id="regBio" name="bio" placeholder="¿Qué te gusta escuchar en SoundAzar?"></textarea>
            </div>

            <button type="submit" class="sa-btn sa-btn-primary">Registrarme y Entrar</button>
            <div class="sa-divider">o regístrate con</div>
            <button type="button" class="sa-btn sa-btn-google" data-action="google-login">${GOOGLE_SVG}<span>Continuar con Google</span></button>
            <button type="button" class="sa-btn sa-btn-ghost" data-action="goto-login">Ya tengo cuenta · Iniciar Sesión</button>
          </form>
        </div>
      `;
    }

    _tplAppBar(title, subtitle) {
      const user = this.db.getCurrentUser();
      return `
        <div class="sa-appbar">
          <div class="sa-appbar-brand">
            <img src="img/soundazar-logo.png" alt="SoundAzar">
            <div>
              <div class="sa-appbar-title">${esc(title)}</div>
              <span class="sa-appbar-sub">${esc(subtitle)}</span>
            </div>
          </div>
          ${user ? `<span class="sa-role-badge ${esc(user.role)}">${esc(ROLE_LABELS[user.role])}</span>` : ''}
        </div>
      `;
    }

    _tplBottomNav(active) {
      const user = this.db.getCurrentUser();
      const isAdmin = user && user.role === 'admin';
      return `
        <nav class="sa-bottom-nav" aria-label="Navegación SoundAzar">
          <button type="button" class="sa-bnav-btn ${active === 'welcome' ? 'active' : ''}" data-action="goto-tab" data-target="welcome">
            <span class="ico">${ICONS.home}</span><span>Inicio</span>
          </button>
          <button type="button" class="sa-bnav-btn ${active === 'player' ? 'active' : ''}" data-action="goto-tab" data-target="player">
            <span class="ico">${ICONS.headphones}</span><span>Player</span>
          </button>
          <button type="button" class="sa-bnav-btn ${active === 'profile' ? 'active' : ''}" data-action="goto-tab" data-target="profile">
            <span class="ico">${ICONS.user}</span><span>Perfil</span>
          </button>
          ${
            isAdmin
              ? `<button type="button" class="sa-bnav-btn admin-tab ${active === 'admin' ? 'active' : ''}" data-action="goto-tab" data-target="admin">
                  <span class="ico">${ICONS.shield}</span><span>Admin</span>
                </button>`
              : ''
          }
        </nav>
      `;
    }

    // Plantilla de la Pantalla de Bienvenida con saludo personalizado "¡Bienvenido/a, @usuario!"
    _tplWelcome() {
      const user = this.db.getCurrentUser();
      if (!user) return this._tplLogin();
      const stats = this.db.getStats();
      const favCount = (user.favorites || []).length;

      const rolePanelCard =
        user.role === 'admin'
          ? `
            <button type="button" class="sa-action-tile admin-highlight" data-action="goto-tab" data-target="admin">
              <span class="sa-tile-ico" style="background:rgba(255,0,127,.2);color:#ff77bd">${ICONS.shield}</span>
              <div>
                <strong>Panel de Administración</strong>
                <small>Ver los ${stats.totalUsers} usuarios registrados y eliminar cuentas</small>
              </div>
            </button>
          `
          : '';

      return `
        ${this._tplAppBar('SOUNDAZAR', 'Pantalla de bienvenida')}
        <div class="sa-scroll">
          <div class="sa-welcome-card">
            <img class="sa-welcome-img" src="img/soundazar-welcome.jpg" alt="Imagen de bienvenida SoundAzar">
            <div class="sa-welcome-body">
              <div class="sa-welcome-top">
                <div class="sa-avatar-circle" style="background:${esc(user.avatarColor)}">${avatarInner(user)}</div>
                <div style="min-width:0">
                  <h3 class="sa-welcome-greeting">¡Bienvenido/a, @${esc(user.username)}!</h3>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <span class="sa-role-badge ${esc(user.role)}">${esc(ROLE_LABELS[user.role])}</span>
                <span class="sa-role-badge" style="background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);color:#e2e8f0">
                  ${esc(MODE_LABELS[user.favoriteMode] || 'Chill')}
                </span>
              </div>
              <p class="sa-welcome-bio">${esc(user.bio || 'Listo para escuchar música sin límites.')}</p>
            </div>
          </div>

          <div class="sa-kpi-row">
            <div class="sa-kpi"><strong>${favCount}</strong><span>Favoritos</span></div>
            <div class="sa-kpi"><strong>${stats.tracks}</strong><span>Pistas</span></div>
            <div class="sa-kpi"><strong style="color:${stats.mode === 'firebase' ? '#ff9f1c' : '#00ff91'}">${stats.mode === 'firebase' ? 'FIREBASE' : 'LOCAL'}</strong><span>${stats.mode === 'firebase' ? 'Firestore' : 'Demo DB'}</span></div>
          </div>

          <div class="sa-action-grid">
            <button type="button" class="sa-action-tile" data-action="goto-tab" data-target="player">
              <span class="sa-tile-ico" style="color:#00e5e9">${ICONS.headphones}</span>
              <div>
                <strong>Abrir Reproductor SoundAzar</strong>
                <small>Modos Chill, Gym, Study y audio en segundo plano</small>
              </div>
            </button>

            <button type="button" class="sa-action-tile" data-action="goto-tab" data-target="profile">
              <span class="sa-tile-ico" style="background:rgba(188,19,254,.2);color:#d8b4fe">${ICONS.edit}</span>
              <div>
                <strong>Cambiar mis datos</strong>
                <small>Editar nombre, usuario, email, modo favorito y clave</small>
              </div>
            </button>

            ${rolePanelCard}
          </div>
        </div>
        ${this._tplBottomNav('welcome')}
      `;
    }

    // Plantilla del Reproductor Musical (modos CHILL/GYM/STUDY, portada, progreso y biblioteca)
    _tplPlayer() {
      const user = this.db.getCurrentUser();
      if (!user) return this._tplLogin();
      const tracks = this.db.getTracks();
      const st = this.audio.getState();
      const cur = st.track || tracks[0];
      const favs = user.favorites || [];
      const isFav = cur && favs.includes(cur.id);
      const canCreate = user.role === 'admin';

      const visibleTracks = tracks
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => (this.playerFilter === 'favs' ? favs.includes(t.id) : true));

      const modeTitles = { chill: 'CHILL', gym: 'GYM', study: 'STUDY' };
      const modeColors = { chill: '#00e5e9', gym: '#ff007f', study: '#00ff91' };
      let lastGroupMode = null;

      const trackListHtml = visibleTracks.length
        ? visibleTracks
            .map(({ t, i }) => {
              const active = cur && cur.id === t.id;
              const f = favs.includes(t.id);
              const badge =
                t.sourceType === 'youtube'
                  ? '<span class="sa-src-badge yt">YT</span>'
                  : t.sourceType === 'mp3'
                    ? '<span class="sa-src-badge mp3">MP3</span>'
                    : '';
              const mKey = modeTitles[t.mode] ? t.mode : 'chill';
              let groupHeader = '';
              if (mKey !== lastGroupMode) {
                lastGroupMode = mKey;
                groupHeader = `
                  <div style="font:800 9px Orbitron,sans-serif;letter-spacing:1.4px;color:${modeColors[mKey]};margin:${i === 0 ? '2px' : '10px'} 2px 3px;display:flex;align-items:center;gap:6px">
                    <span>${modeTitles[mKey]}</span>
                    <span style="flex:1;height:1px;background:rgba(255,255,255,.09)"></span>
                  </div>
                `;
              }
              return `
                ${groupHeader}
                <div class="sa-track-item ${active ? 'active' : ''}" data-action="audio-select" data-idx="${i}">
                  <img src="${esc(trackCover(t))}" alt="" style="width:32px;height:32px;border-radius:8px;object-fit:cover;flex-shrink:0">
                  <div style="min-width:0;flex:1">
                    <strong>${badge}${esc(t.title)}</strong>
                    <small>${esc(t.sub)}</small>
                  </div>
                  <span style="color:${f ? '#facc15' : '#64748b'};font-size:13px">${f ? '★' : '☆'}</span>
                </div>
              `;
            })
            .join('')
        : '<p style="font-size:11px;color:#94a3b8;text-align:center;margin:10px 0">Aún no tienes pistas en favoritos. Pulsa ★ en el reproductor.</p>';

      return `
        ${this._tplAppBar('REPRODUCTOR', 'Audio en segundo plano')}
        <div class="sa-scroll">
          <div class="sa-mode-tabs">
            <button type="button" class="${cur && cur.mode === 'chill' ? 'active' : ''}" data-action="audio-mode" data-mode="chill">CHILL</button>
            <button type="button" class="${cur && cur.mode === 'gym' ? 'active' : ''}" data-action="audio-mode" data-mode="gym">GYM</button>
            <button type="button" class="${cur && cur.mode === 'study' ? 'active' : ''}" data-action="audio-mode" data-mode="study">STUDY</button>
          </div>

          <div class="sa-player-cover">
            <img class="sa-player-cover-bg ${cur && cur.coverUrl ? 'show' : ''}" data-player="coverBg" src="${esc(trackCover(cur))}" alt="">
            <img class="cover-logo" data-player="coverImg" src="${esc(trackCover(cur))}" alt="Portada">
            <span class="sa-player-cat" data-player="cat">${esc(cur ? cur.category : 'SOUNDAZAR')}</span>
            <div class="sa-eq ${st.playing ? 'playing' : ''}" data-player="eq"><i></i><i></i><i></i><i></i><i></i><i></i></div>
          </div>

          <div class="sa-track-row">
            <div style="min-width:0">
              <strong data-player="title">${esc(cur ? cur.title : 'Sin pista')}</strong>
              <span data-player="sub">${esc(cur ? cur.sub : '')}</span>
            </div>
            <button type="button" class="sa-fav-btn ${isFav ? 'fav' : ''}" data-action="toggle-fav" data-track-id="${esc(cur ? cur.id : '')}" title="Guardar en favoritos">
              ${ICONS.star}
            </button>
          </div>

          <div class="sa-progress-bar" data-player="bar">
            <div class="sa-progress-fill" data-player="fill" style="width:${st.duration > 0 ? Math.min(100, (st.elapsed / st.duration) * 100) : 0}%"></div>
          </div>
          <div class="sa-times">
            <span data-player="elapsed">${formatTimeMMSS(st.elapsed)}</span>
            <span data-player="duration">${st.duration > 0 ? formatTimeMMSS(st.duration) : '--:--'}</span>
          </div>

          <div class="sa-controls">
            <button type="button" data-action="audio-prev" aria-label="Anterior">${ICONS.prevFill}</button>
            <button type="button" class="sa-play-btn" data-action="audio-play" data-player="playBtn" aria-label="Reproducir o pausar">${st.playing ? ICONS.pauseFill : ICONS.playFill}</button>
            <button type="button" data-action="audio-next" aria-label="Siguiente">${ICONS.nextFill}</button>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span style="font-size:10px;font-weight:800;color:#94a3b8;font-family:Orbitron,sans-serif">BIBLIOTECA MUSICAL</span>
            <div style="display:flex;gap:5px">
              <button type="button" class="sa-chip ${this.playerFilter === 'all' ? 'active' : ''}" data-action="audio-filter" data-filter="all">Todas (${tracks.length})</button>
              <button type="button" class="sa-chip ${this.playerFilter === 'favs' ? 'active' : ''}" data-action="audio-filter" data-filter="favs">★ Favs (${favs.length})</button>
            </div>
          </div>
          <div class="sa-track-list">${trackListHtml}</div>
        </div>
        ${this._tplBottomNav('player')}
      `;
    }

    _bindPlayerProgressBar() {
      const bar = this.container.querySelector('[data-player="bar"]');
      if (!bar) return;
      bar.addEventListener('click', (e) => {
        const r = bar.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        this.audio.seek(ratio * this.audio.duration);
      });
    }

    _bindLockProgressBar() {
      const bar = this.container.querySelector('[data-lock-player="bar"]');
      if (!bar) return;
      bar.addEventListener('click', (e) => {
        const r = bar.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        if (this.audio.duration > 0) {
          this.audio.seek(ratio * this.audio.duration);
        }
      });
    }

    // Actualiza barra de progreso, tiempos y botones en vivo sin recargar toda la pantalla
    _syncAudioUI() {
      const st = this.audio.getState();
      if (this.refs.sbAudio) {
        this.refs.sbAudio.classList.toggle('show', st.playing);
      }
      if (this.osMode === 'home') {
        this._renderViewport();
        return;
      }
      if (this.osMode === 'lock') {
        const card = this.container.querySelector('[data-lock-media]');
        const shouldShow = this.appRunning && this.mediaActive && st.track;
        if (!shouldShow || !card || card.dataset.lockMedia !== st.track.id) {
          this._renderViewport();
          return;
        }
        const pct = st.duration > 0 ? Math.min(100, Math.max(0, (st.elapsed / st.duration) * 100)) : 0;
        const fill = card.querySelector('[data-lock-player="fill"]');
        const thumb = card.querySelector('[data-lock-player="thumb"]');
        const elapsed = card.querySelector('[data-lock-player="elapsed"]');
        const durationEl = card.querySelector('[data-lock-player="duration"]');
        const playBtn = card.querySelector('[data-lock-player="playBtn"]');
        card.classList.toggle('is-playing', st.playing);
        if (fill) fill.style.width = pct + '%';
        if (thumb) thumb.style.left = pct + '%';
        if (elapsed) elapsed.textContent = formatTime00MMSS(st.elapsed);
        if (durationEl) durationEl.textContent = st.duration > 0 ? formatTime00MMSS(st.duration) : '--:--';
        if (playBtn) {
          playBtn.innerHTML = st.playing ? ICONS.pauseFill : ICONS.playFill;
          playBtn.title = st.playing ? 'Pausar' : 'Reproducir';
        }
        return;
      }
      if (this.screen !== 'player') return;

      const t = st.track;
      const fill = this.container.querySelector('[data-player="fill"]');
      const elapsed = this.container.querySelector('[data-player="elapsed"]');
      const durationEl = this.container.querySelector('[data-player="duration"]');
      const playBtn = this.container.querySelector('[data-player="playBtn"]');
      const eq = this.container.querySelector('[data-player="eq"]');
      const title = this.container.querySelector('[data-player="title"]');
      const sub = this.container.querySelector('[data-player="sub"]');
      const cat = this.container.querySelector('[data-player="cat"]');

      if (fill) fill.style.width = (st.duration > 0 ? Math.min(100, (st.elapsed / st.duration) * 100) : 0) + '%';
      if (elapsed) elapsed.textContent = formatTimeMMSS(st.elapsed);
      if (durationEl) durationEl.textContent = st.duration > 0 ? formatTimeMMSS(st.duration) : '--:--';
      if (playBtn) playBtn.innerHTML = st.playing ? ICONS.pauseFill : ICONS.playFill;
      if (eq) eq.classList.toggle('playing', st.playing);
      if (t) {
        if (title) title.textContent = t.title;
        if (sub) sub.textContent = t.sub;
        if (cat) cat.textContent = t.category;
        const coverImg = this.container.querySelector('[data-player="coverImg"]');
        const coverBg = this.container.querySelector('[data-player="coverBg"]');
        const cUrl = trackCover(t);
        if (coverImg && coverImg.getAttribute('src') !== cUrl) coverImg.src = cUrl;
        if (coverBg) {
          if (coverBg.getAttribute('src') !== cUrl) coverBg.src = cUrl;
          coverBg.classList.toggle('show', Boolean(t.coverUrl));
        }

        // Sync mode tabs, favorite button, and active playlist row when track or play state changes
        this.container.querySelectorAll('.sa-mode-tabs button').forEach((b) => {
          b.classList.toggle('active', b.dataset.mode === t.mode);
        });
        const favBtn = this.container.querySelector('.sa-fav-btn');
        const user = this.db.getCurrentUser();
        const isFav = Boolean(user && Array.isArray(user.favorites) && user.favorites.includes(t.id));
        if (favBtn) {
          favBtn.dataset.trackId = t.id;
          favBtn.classList.toggle('fav', isFav);
          favBtn.innerHTML = ICONS.star;
        }
        if (this._lastSyncedTrackId !== t.id) {
          this._lastSyncedTrackId = t.id;
          this.container.querySelectorAll('.sa-track-item').forEach((item) => {
            const idx = Number(item.dataset.idx);
            const isCur = idx === st.idx;
            item.classList.toggle('active', isCur);
          });
        }
      }
    }

    // Plantilla de Mi Perfil (cambio de foto en el avatar, colores y formulario de edición de datos)
    _tplProfile() {
      const user = this.db.getCurrentUser();
      if (!user) return this._tplLogin();
      const swatches = (global.SOUNDAZAR_AVATARS || [])
        .map(
          (g) => `
            <button type="button" class="sa-swatch ${user.avatarColor === g ? 'selected' : ''}"
              style="background:${esc(g)}" data-action="select-swatch" data-color="${esc(g)}" aria-label="Color de avatar"></button>
          `
        )
        .join('');

      const roleField = `
        <div class="sa-field">
          <label>Tipo de cuenta</label>
          <input class="sa-input" type="text" value="${esc(ROLE_LABELS[user.role] || 'Oyente')}" disabled style="opacity:.75">
        </div>
      `;

      return `
        ${this._tplAppBar('MI PERFIL', 'Editar datos personales')}
        <div class="sa-scroll">
          <div class="sa-profile-hero-card">
            <div class="sa-avatar-picker" data-action="pick-profile-photo" title="Cambiar foto de perfil">
              <div id="saProfileAvatarPreview" class="sa-avatar-circle" style="background:${esc(user.avatarColor)}">${avatarInner(user)}</div>
              <span class="sa-avatar-cam-badge">${ICONS.camera}</span>
            </div>
            <input type="file" id="saProfilePhotoInput" accept="image/*" hidden>
            <div style="min-width:0;flex:1">
              <strong style="display:block;font-size:13px">@${esc(user.username)}</strong>
              <span style="font-size:10px;color:#94a3b8">Miembro desde ${esc(formatDate(user.createdAt))}</span>
              <div class="sa-photo-actions" style="display:${user.photoURL ? 'flex' : 'none'}">
                <button type="button" class="sa-photo-btn danger" data-action="remove-profile-photo" style="display:${user.photoURL ? 'inline-flex' : 'none'}">Quitar foto</button>
              </div>
              <div class="sa-swatches">${swatches}</div>
            </div>
          </div>

          <form class="sa-form" data-form="profile" novalidate>
            <div class="sa-alert" data-alert></div>
            <input type="hidden" id="saAvatarColorInput" name="avatarColor" value="${esc(user.avatarColor)}">

            <div class="sa-field">
              <label for="profName">Nombre completo</label>
              <input class="sa-input" id="profName" name="fullName" type="text" value="${esc(user.fullName)}" required>
            </div>

            <div class="sa-field">
              <label for="profUser">Nombre de usuario</label>
              <input class="sa-input" id="profUser" name="username" type="text" value="${esc(user.username)}" required>
            </div>

            <div class="sa-field">
              <label for="profEmail">Correo electrónico</label>
              <input class="sa-input" id="profEmail" name="email" type="email" value="${esc(user.email)}" required>
            </div>

            <div class="sa-field">
              <label for="profMode">Modo musical favorito</label>
              <select class="sa-select" id="profMode" name="favoriteMode">
                <option value="chill" ${user.favoriteMode === 'chill' ? 'selected' : ''}>🎧 Chill & Lo-Fi</option>
                <option value="gym" ${user.favoriteMode === 'gym' ? 'selected' : ''}>⚡ Gym & Energía</option>
                <option value="study" ${user.favoriteMode === 'study' ? 'selected' : ''}>📚 Study & Focus</option>
                <option value="podcast" ${user.favoriteMode === 'podcast' ? 'selected' : ''}>🎙️ Podcasts</option>
              </select>
            </div>

            ${roleField}

            <div class="sa-field">
              <label for="profBio">Biografía</label>
              <textarea class="sa-textarea" id="profBio" name="bio">${esc(user.bio)}</textarea>
            </div>

            <div class="sa-field">
              <label for="profPass">Nueva contraseña (opcional)</label>
              <div class="sa-pass-wrap">
                <input class="sa-input" id="profPass" name="newPassword" type="password" placeholder="Dejar vacía para no cambiar">
                <button type="button" class="sa-pass-toggle" data-action="toggle-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
              </div>
            </div>

            <button type="submit" class="sa-btn sa-btn-primary">Guardar cambios</button>
            <button type="button" class="sa-btn sa-btn-danger" data-action="logout">Cerrar sesión</button>
          </form>
        </div>
        ${this._tplBottomNav('profile')}
      `;
    }

    // Plantilla del Panel de Administración (subpestañas Usuarios y Catálogo Musical, solo rol admin)
    _tplAdmin() {
      const me = this.db.getCurrentUser();
      if (!me || me.role !== 'admin') {
        return `
          ${this._tplAppBar('ACCESO RESTRINGIDO', 'Control de roles')}
          <div class="sa-scroll" style="text-align:center;padding-top:40px">
            <div style="font-size:38px;margin-bottom:10px">🔒</div>
            <h3 style="font-family:Orbitron,sans-serif;font-size:14px">Solo Administradores</h3>
            <p style="font-size:11.5px;color:#94a3b8">Tu cuenta actual no tiene permisos para gestionar usuarios.</p>
            <button type="button" class="sa-btn sa-btn-primary" data-action="goto-tab" data-target="welcome">Volver al inicio</button>
          </div>
          ${this._tplBottomNav('welcome')}
        `;
      }

      const stats = this.db.getStats();
      const isCatalog = this.adminSubTab === 'catalog';
      const subTabsHtml = `
        <div class="sa-src-tabs" style="margin-bottom:12px">
          <button type="button" class="sa-src-tab ${!isCatalog ? 'active' : ''}" data-action="admin-subtab" data-subtab="users">Usuarios (${stats.totalUsers})</button>
          <button type="button" class="sa-src-tab ${isCatalog ? 'active' : ''}" data-action="admin-subtab" data-subtab="catalog">Catálogo Musical</button>
        </div>
      `;

      if (isCatalog) {
        const DEFAULT_IDS = ['trk_chill_1', 'trk_gym_1', 'trk_study_1', 'trk_pod_1'];
        const allTracks = this.db.getTracks();
        const customTracks = allTracks.filter((t) => t.custom || !DEFAULT_IDS.includes(t.id));
        const editingTrack = this.editingTrackId
          ? allTracks.find((t) => t.id === this.editingTrackId) || null
          : null;

        const isYtSrc = this.addTrackSource === 'youtube';
        const sourceInputHtml = isYtSrc
          ? `<input class="sa-input" name="youtubeUrl" type="text" placeholder="Enlace de YouTube (youtube.com / youtu.be)" required>`
          : `
            <label class="sa-file-label">
              <span id="saMp3FileName" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Seleccionar archivo .mp3 / .wav...</span>
              <span style="color:#00e5e9;font-weight:700;flex-shrink:0">Elegir</span>
              <input id="saMp3FileInput" type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a">
            </label>
            <input class="sa-input" name="mp3Url" type="url" placeholder="O pega una URL directa .mp3 (opcional)">
          `;

        const editBoxHtml = editingTrack
          ? `
            <form class="sa-form sa-edit-track-box" data-form="edit-track" style="margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span style="font-size:10.5px;font-weight:800;color:#d8b4fe;font-family:Orbitron,sans-serif">MODIFICAR CANCIÓN</span>
                <button type="button" class="sa-track-del" data-action="cancel-edit-track" title="Cancelar">${ICONS.close}</button>
              </div>
              <input class="sa-input" name="title" type="text" value="${esc(editingTrack.title)}" placeholder="Título de la canción" required>
              ${
                editingTrack.sourceType === 'youtube'
                  ? `<input class="sa-input" name="youtubeUrl" type="text" value="https://youtu.be/${esc(editingTrack.youtubeId || '')}" placeholder="Enlace de YouTube">`
                  : ''
              }
              <select class="sa-select" name="mode">
                <option value="chill" ${editingTrack.mode === 'chill' ? 'selected' : ''}>Modo Chill</option>
                <option value="gym" ${editingTrack.mode === 'gym' ? 'selected' : ''}>Modo Gym</option>
                <option value="study" ${editingTrack.mode === 'study' ? 'selected' : ''}>Modo Study</option>
              </select>
              <label class="sa-file-label" style="border-color:rgba(188,19,254,.45);background:rgba(188,19,254,.1)">
                <span id="saEditCoverFileName" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Cambiar portada (opcional)...</span>
                <span style="color:#d8b4fe;font-weight:700;flex-shrink:0">Imagen</span>
                <input id="saEditCoverFileInput" type="file" accept="image/*">
              </label>
              ${
                editingTrack.coverUrl
                  ? '<label style="display:flex;align-items:center;gap:6px;font-size:10.5px;color:#cbd5e1"><input type="checkbox" name="removeCover"> Quitar portada actual</label>'
                  : ''
              }
              <div style="display:flex;gap:6px">
                <button type="button" class="sa-btn sa-btn-ghost" data-action="cancel-edit-track" style="flex:1;padding:8px">Cancelar</button>
                <button type="submit" class="sa-btn sa-btn-primary" style="flex:1;padding:8px">Guardar</button>
              </div>
            </form>
          `
          : '';

        const catalogListHtml = customTracks.length
          ? customTracks
              .map((t) => {
                const badge =
                  t.sourceType === 'youtube'
                    ? '<span class="sa-src-badge yt">YT</span>'
                    : '<span class="sa-src-badge mp3">MP3</span>';
                return `
                  <div class="sa-track-item" style="cursor:default">
                    <img src="${esc(trackCover(t))}" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover;flex-shrink:0">
                    <div style="min-width:0;flex:1">
                      <strong>${badge}${esc(t.title)}</strong>
                      <small>${esc(t.category || t.mode)}</small>
                    </div>
                    <div style="display:flex;align-items:center;gap:3px">
                      <button type="button" class="sa-track-edit" data-action="edit-track" data-track-id="${esc(t.id)}" title="Editar canción" aria-label="Editar canción">${ICONS.edit}</button>
                      <button type="button" class="sa-track-del" data-action="delete-track" data-track-id="${esc(t.id)}" data-track-title="${esc(t.title)}" title="Eliminar canción" aria-label="Eliminar canción">${ICONS.trash}</button>
                    </div>
                  </div>
                `;
              })
              .join('')
          : '<p style="font-size:11px;color:#94a3b8;text-align:center;padding:12px 0">Todavía no has subido canciones al catálogo.</p>';

        return `
          ${this._tplAppBar('PANEL ADMIN', 'Gestión del Catálogo Musical')}
          <div class="sa-scroll">
            ${subTabsHtml}

            <form class="sa-form" data-form="creator-track" style="padding:12px;border-radius:14px;background:rgba(0,229,233,.06);border:1px solid rgba(0,229,233,.25);margin-bottom:14px">
              <div style="font-size:10.5px;font-weight:800;color:#00e5e9;font-family:Orbitron,sans-serif">PUBLICAR EN CATÁLOGO SOUNDAZAR</div>
              <small style="font-size:10px;color:#94a3b8;margin-top:-4px">Solo administradores · Visible para todos los oyentes</small>
              <div class="sa-src-tabs">
                <button type="button" class="sa-src-tab ${isYtSrc ? 'active' : ''}" data-action="track-source" data-source="youtube">YouTube</button>
                <button type="button" class="sa-src-tab ${!isYtSrc ? 'active' : ''}" data-action="track-source" data-source="mp3">MP3</button>
              </div>
              ${sourceInputHtml}
              <input class="sa-input" name="title" type="text" placeholder="${isYtSrc ? 'Nombre de la canción o sesión' : 'Título (se rellena del archivo si lo dejas vacío)'}">
              <label class="sa-file-label" style="border-color:rgba(188,19,254,.45);background:rgba(188,19,254,.08)">
                <span id="saCoverFileName" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Portada / imagen (opcional)...</span>
                <span style="color:#d8b4fe;font-weight:700;flex-shrink:0">Imagen</span>
                <input id="saCoverFileInput" type="file" accept="image/*">
              </label>
              <div style="display:flex;gap:6px">
                <select class="sa-select" name="mode" style="flex:1">
                  <option value="chill">Modo Chill</option>
                  <option value="gym">Modo Gym</option>
                  <option value="study">Modo Study</option>
                </select>
                <button type="submit" class="sa-btn sa-btn-primary" style="padding:8px 12px">Publicar</button>
              </div>
            </form>

            ${editBoxHtml}

            <div style="font-size:10px;font-weight:800;color:#94a3b8;font-family:Orbitron,sans-serif;margin-bottom:6px">
              CANCIONES DEL CATÁLOGO (${customTracks.length})
            </div>
            <div class="sa-track-list">${catalogListHtml}</div>
          </div>
          ${this._tplBottomNav('admin')}
        `;
      }

      return `
        ${this._tplAppBar('PANEL ADMIN', 'Gestión de usuarios · ' + stats.totalUsers + ' registros')}
        <div class="sa-scroll">
          ${subTabsHtml}

          <div class="sa-kpi-row" style="grid-template-columns:repeat(3,1fr);gap:6px">
            <div class="sa-kpi"><strong>${stats.totalUsers}</strong><span>Total</span></div>
            <div class="sa-kpi"><strong style="color:#ff77bd">${stats.admins}</strong><span>Admins</span></div>
            <div class="sa-kpi"><strong style="color:#00ff91">${stats.listeners}</strong><span>Oyentes</span></div>
          </div>

          <div class="sa-search-wrap">
            <span class="sa-search-ico">${ICONS.search}</span>
            <input class="sa-input" type="search" data-input="admin-search" value="${esc(this.adminQuery)}" placeholder="Buscar por nombre, @usuario o email...">
          </div>

          <div class="sa-filter-chips">
            <button type="button" class="sa-chip ${this.adminRoleFilter === 'all' ? 'active' : ''}" data-action="admin-filter" data-role="all">Todos</button>
            <button type="button" class="sa-chip ${this.adminRoleFilter === 'admin' ? 'active' : ''}" data-action="admin-filter" data-role="admin">Admins</button>
            <button type="button" class="sa-chip ${this.adminRoleFilter === 'user' ? 'active' : ''}" data-action="admin-filter" data-role="user">Oyentes</button>
          </div>

          <div data-ref="adminList">${this._buildAdminListHtml()}</div>
        </div>
        ${this._tplBottomNav('admin')}
      `;
    }

    _buildAdminListHtml() {
      const me = this.db.getCurrentUser();
      if (!me || me.role !== 'admin') return '';
      let users = [];
      try {
        users = this.db.getAllUsers(me.id);
      } catch (_) {
        return '';
      }

      const q = this.adminQuery.trim().toLowerCase();
      const filtered = users.filter((u) => {
        if (this.adminRoleFilter !== 'all' && u.role !== this.adminRoleFilter) return false;
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      });

      if (!filtered.length) {
        return '<p style="text-align:center;font-size:11.5px;color:#94a3b8;padding:18px 0">No hay usuarios que coincidan con el filtro.</p>';
      }

      return filtered
        .map((u) => {
          const isMe = u.id === me.id;
          return `
            <div class="sa-user-card">
              <div class="sa-user-card-top">
                <div class="sa-avatar-circle" style="width:36px;height:36px;font-size:12px;border-radius:11px;background:${esc(u.avatarColor)}">${avatarInner(u)}</div>
                <div class="sa-user-card-info">
                  <strong>${esc(u.fullName)} ${isMe ? '<span style="color:#00e5e9;font-size:9px">(TÚ)</span>' : ''}</strong>
                  <span>@${esc(u.username)} · ${esc(u.email)}</span>
                </div>
                <span class="sa-role-badge ${esc(u.role)}">${esc(u.role === 'admin' ? 'Admin' : 'Oyente')}</span>
              </div>
              <div class="sa-user-card-meta">
                <div style="display:flex;align-items:center;gap:6px">
                  <select class="sa-mini-select" data-select="admin-role" data-uid="${esc(u.id)}" ${isMe ? 'disabled title="No puedes cambiar tu propio rol"' : ''}>
                    <option value="user" ${u.role !== 'admin' ? 'selected' : ''}>Oyente</option>
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                  </select>
                  <span style="font-size:9.5px;color:#8b9bb4">${esc(formatDate(u.createdAt))}</span>
                </div>
                <button type="button" class="sa-del-btn" data-action="admin-delete" data-uid="${esc(u.id)}" data-uname="${esc(u.username)}" ${isMe ? 'disabled title="No puedes eliminar tu cuenta activa"' : ''}>
                  ${ICONS.trash}<span>Eliminar</span>
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    _renderAdminListOnly() {
      const container = this.container.querySelector('[data-ref="adminList"]');
      if (container) container.innerHTML = this._buildAdminListHtml();
    }

    /* ---------------- Android Studio Inspector ---------------- */

    _renderInspector() {
      const body = this.refs.inspectorBody;
      if (!body) return;

      if (this.inspectorTab === 'guide') {
        body.innerHTML = this._tplInspectorGuide();
      } else if (this.inspectorTab === 'db') {
        body.innerHTML = this._tplInspectorDB();
      } else {
        this._renderLogcat();
      }
    }

    _tplInspectorGuide() {
      const st = this.db.getStats();
      const isFb = st.mode === 'firebase';
      const adminEmails = this.db.getAdminEmails();

      if (isFb) {
        return `
          <div class="as-insp-card" style="border-color:rgba(61,220,132,.4)">
            <h4><span>🔥 Firebase Conectado</span><span class="as-mini-pill ok">LIVE</span></h4>
            <div class="as-status-pills">
              <span class="as-mini-pill">Proyecto: <strong style="color:#fff">${esc(st.projectId)}</strong></span>
              <span class="as-mini-pill">Auth + Google</span>
              <span class="as-mini-pill">Firestore</span>
            </div>
            <p>Todos los registros, accesos, ediciones de perfil, favoritos y borrados se guardan en tiempo real en la nube.</p>
            <button type="button" class="as-ide-btn run" style="width:100%;justify-content:center;padding:8px 10px" data-action="open-register-from-insp">
              ＋ Registrar nuevo usuario
            </button>
          </div>

          <div class="as-insp-card">
            <h4><span>🛡️ Cuentas Administrador</span><span class="as-mini-pill">${adminEmails.length}</span></h4>
            <p>Iniciando sesión con Google o correo con estas cuentas tendrás acceso de <strong>Administrador</strong>. Cualquier otra cuenta entra como usuario normal:</p>
            <div style="display:grid;gap:7px">
              ${adminEmails
                .map(
                  (e, i) => `
                  <div class="as-admin-item">
                    <div class="as-admin-item-head">
                      <strong>Administrador ${i + 1}</strong>
                      <span class="sa-role-badge admin" style="font-size:8px;padding:2px 7px">Admin</span>
                    </div>
                    <div class="as-admin-email">${esc(e)}</div>
                  </div>
                `
                )
                .join('')}
            </div>
          </div>

          <div class="as-insp-card">
            <h4><span>📋 Funciones activas</span></h4>
            <ul class="as-checklist">
              <li><span><strong>Firebase Auth:</strong> registro, login con correo o Google y cambio de clave</span></li>
              <li><span><strong>Cloud Firestore:</strong> colecciones <code>users</code> y <code>tracks</code> en vivo</span></li>
              <li><span><strong>Bienvenida:</strong> saludo personalizado con <code>@usuario</code></span></li>
              <li><span><strong>Control de roles:</strong> Admin, Creador/DJ y Oyente</span></li>
              <li><span><strong>Panel Admin:</strong> consultar y eliminar usuarios registrados</span></li>
            </ul>
          </div>
        `;
      }

      return `
        <div class="as-insp-card" style="border-color:rgba(245,158,11,.5)">
          <h4>🔥 Conecta tu Firebase <span style="color:#f59e0b;font-size:10px">PENDIENTE</span></h4>
          <p>Ahora mismo estás en <strong>modo local de prueba</strong>. Pega tu <code>firebaseConfig</code> en la pestaña <strong>🔥 Firebase</strong> (o en <code>js/firebase-config.js</code>) para conectar tu propio <strong>Firebase Auth + Cloud Firestore</strong>.</p>
          <button type="button" class="as-ide-btn run" style="width:100%;justify-content:center" data-action="open-firebase-tab">
            🔥 Pegar mi firebaseConfig ahora
          </button>
        </div>

        <div class="as-insp-card">
          <h4>🔑 Cuentas locales de prueba (1 clic)</h4>
          <p>Mientras pegas tu Firebase puedes probar los roles en modo local:</p>

          <div class="as-cred-row">
            <div>
              <strong style="color:#ff77bd">Administrador 1</strong> · <code>admin</code> / <code>admin123</code>
              <small>David Escudero · Ve y elimina usuarios</small>
            </div>
            <button type="button" class="as-ide-btn" data-action="quick-fill" data-user="admin" data-pass="admin123">Usar</button>
          </div>

          <div class="as-cred-row">
            <div>
              <strong style="color:#00e5e9">Creador / DJ</strong> · <code>dj_nova</code> / <code>demo1234</code>
              <small>Publica sesiones · Sin acceso a Admin</small>
            </div>
            <button type="button" class="as-ide-btn" data-action="quick-fill" data-user="dj_nova" data-pass="demo1234">Usar</button>
          </div>

          <div class="as-cred-row">
            <div>
              <strong style="color:#00ff91">Oyente</strong> · <code>carlos_music</code> / <code>demo1234</code>
              <small>Usuario estándar · Edita perfil y favoritos</small>
            </div>
            <button type="button" class="as-ide-btn" data-action="quick-fill" data-user="carlos_music" data-pass="demo1234">Usar</button>
          </div>
        </div>
      `;
    }

    _tplInspectorDB() {
      const stats = this.db.getStats();
      const isFb = stats.mode === 'firebase';
      const rows = this.db
        .getPublicUsersSnapshot()
        .map(
          (u) => `
            <tr>
              <td>@${esc(u.username)}</td>
              <td><span class="sa-role-badge ${esc(u.role)}" style="font-size:8px;padding:2px 6px">${esc(u.role)}</span></td>
              <td>${esc(u.favoriteMode)}</td>
              <td>${u.favoritesCount}★</td>
            </tr>
          `
        )
        .join('');

      const tableContent = rows
        ? `
          <div style="overflow-x:auto">
            <table class="as-db-table">
              <thead><tr><th>Usuario</th><th>Rol</th><th>Modo</th><th>Favs</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `
        : `<p style="color:#94a3b8;font-style:italic">${
            isFb
              ? 'Inicia sesión como Administrador para ver toda la colección /users de Firestore en tiempo real.'
              : 'No hay usuarios cargados.'
          }</p>`;

      return `
        <div class="as-insp-card" style="border-color:${isFb ? 'rgba(61,220,132,.45)' : 'rgba(245,158,11,.45)'}">
          <h4>🔥 Estado de Firebase</h4>
          <p>Motor: <strong style="color:${isFb ? '#3ddc84' : '#f59e0b'}">${esc(stats.engine)}</strong><br>
          Origen config: <code>${esc(stats.configSource === 'file' ? 'js/firebase-config.js' : stats.configSource === 'override' ? 'Pegado en navegador' : 'Sin configurar')}</code></p>
          ${stats.fbError ? `<div class="sa-alert error show" style="margin-bottom:8px">${esc(stats.fbError)}</div>` : ''}
          ${tableContent}
          <div style="margin-top:10px;display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">
            ${isFb ? '<button type="button" class="as-ide-btn" data-action="refresh-firestore">⟳ Sincronizar Firestore</button>' : '<button type="button" class="as-ide-btn stop" data-action="reset-db">⟳ Restablecer local</button>'}
            ${this.db.hasFirebaseOverride() ? '<button type="button" class="as-ide-btn stop" data-action="clear-fb-override">Quitar config temporal</button>' : ''}
          </div>
        </div>

        <div class="as-insp-card">
          <h4>⚙️ Pegar firebaseConfig (Prueba rápida)</h4>
          <p>Copia el bloque <code>const firebaseConfig = { ... }</code> desde <strong>Firebase Console</strong> y pégalo aquí para conectarlo al instante (para GitHub Pages, pégalo también en <code>js/firebase-config.js</code>):</p>
          <form data-form="firebase-override" style="display:grid;gap:8px">
            <div class="sa-alert" data-alert></div>
            <textarea class="sa-textarea" name="fbSnippet" style="min-height:94px;font-family:Consolas,monospace;font-size:10.5px" placeholder='const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "..."\n};'></textarea>
            <input class="sa-input" name="adminEmails" type="text" value="${esc(this.db.getAdminEmails().join(', '))}" placeholder="Correos admin separados por comas">
            <button type="submit" class="as-ide-btn run" style="justify-content:center">🔥 Guardar y Conectar Firebase</button>
          </form>
        </div>
      `;
    }

    // Pinta la consola de registro de eventos en directo (operaciones de Auth, Firestore y Audio)
    _renderLogcat() {
      const lines = this.db.logs
        .slice(-45)
        .map(
          (l) => `
            <div class="log-line">
              <span class="log-time">${esc(l.time)}</span>
              <span class="log-lvl ${esc(l.level)}">${esc(l.level)}</span>
              <span class="log-tag">${esc(l.tag)}:</span>
              <span>${esc(l.message)}</span>
            </div>
          `
        )
        .join('');

      if (this.refs.logcatDrawerBox) {
        this.refs.logcatDrawerBox.innerHTML =
          lines || '<span style="color:#6b7280">Esperando eventos de com.soundazar.app...</span>';
        this.refs.logcatDrawerBox.scrollTop = this.refs.logcatDrawerBox.scrollHeight;
        return;
      }

      if (this.inspectorTab !== 'logcat' || !this.refs.inspectorBody) return;

      this.refs.inspectorBody.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <strong style="font-size:11.5px">Logcat · com.soundazar.app</strong>
          <button type="button" class="as-ide-btn" data-action="clear-logcat">Limpiar</button>
        </div>
        <div class="as-logcat" data-ref="logcatBox">${lines || '<span style="color:#6b7280">Esperando eventos...</span>'}</div>
      `;
      const box = this.refs.inspectorBody.querySelector('[data-ref="logcatBox"]');
      if (box) box.scrollTop = box.scrollHeight;
    }
  }

  global.SoundAzarEmulator = {
    mount(container, options) {
      if (!container) return null;
      return new EmulatorInstance(container, options);
    }
  };
})(window);
