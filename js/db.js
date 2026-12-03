/* ==========================================================================
   db.js — Capa de Datos, Autenticación y Persistencia (Firebase + caché local)
   - Conecta con Firebase Authentication (Correo/Contraseña y Google) y Cloud Firestore.
   - Gestiona registro, login, edición de perfil (y foto), favoritos y control de roles.
   - Administra el catálogo musical (/tracks) y divide MP3 grandes en bloques (/chunks).
   - Incluye IndexedDB/localStorage como caché local de audio y respaldo sin conexión.
   ========================================================================== */

(function (global) {
  'use strict';

  const DB_NAME = 'SoundAzarRoomDB';
  const DB_VERSION = 1;
  const MEDIA_DB_NAME = 'SoundAzarMediaBlobs';
  const LOCAL_MP3_KEY = 'soundazar_local_mp3_tracks_v1';
  const MIRROR_KEY = 'soundazar_room_mirror_v2';
  const SESSION_KEY = 'soundazar_session_v2';
  const FB_OVERRIDE_KEY = 'soundazar_firebase_override_v1';

  // Extrae el ID de 11 caracteres de cualquier enlace de YouTube (watch, youtu.be, shorts, etc.)
  function extractYouTubeId(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
    try {
      const url = new URL(raw.startsWith('http') ? raw : 'https://' + raw);
      const host = url.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') {
        const seg = url.pathname.split('/').filter(Boolean)[0];
        return seg && /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
      }
      if (host.endsWith('youtube.com')) {
        const v = url.searchParams.get('v');
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
        const parts = url.pathname.split('/').filter(Boolean);
        const idx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live');
        if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
          return parts[idx + 1];
        }
      }
    } catch (_) {}
    const m = raw.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function compressCoverImage(file) {
    return new Promise((resolve) => {
      if (!file || !file.size) return resolve('');
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          } catch (_) {
            resolve(String(reader.result || ''));
          }
        };
        img.onerror = () => resolve('');
        img.src = String(reader.result || '');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  function openMediaBlobDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // Pure-JS SHA-256 with UTF-8 support (used in local fallback mode)
  function sha256(str) {
    let ascii = unescape(encodeURIComponent(String(str)));
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    let result = '';
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};

    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function hashPassword(raw) {
    return sha256('SoundAzarSalt::2026::' + String(raw));
  }

  function mapFirebaseError(err) {
    const code = (err && err.code) || '';
    switch (code) {
      case 'auth/email-already-in-use':
        return 'Ese correo electrónico ya está registrado en Firebase.';
      case 'auth/invalid-email':
        return 'El correo electrónico no tiene un formato válido.';
      case 'auth/weak-password':
        return 'La contraseña debe tener al menos 6 caracteres.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
      case 'auth/invalid-login-credentials':
        return 'Correo/usuario o contraseña incorrectos.';
      case 'auth/too-many-requests':
        return 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.';
      case 'auth/operation-not-allowed':
        return 'Activa "Correo electrónico/contraseña" en Firebase Console -> Authentication -> Sign-in method.';
      case 'auth/operation-not-supported-in-this-environment':
        return 'Firebase Auth necesita ejecutarse en http://localhost (Live Server) o HTTPS (GitHub Pages), no en file://.';
      case 'auth/requires-recent-login':
        return 'Por seguridad de Firebase, cierra sesión y vuelve a entrar para cambiar tu contraseña o correo.';
      case 'auth/network-request-failed':
        return 'Error de red al conectar con Firebase. Comprueba tu conexión a internet.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Has cerrado la ventana de Google antes de completar el acceso.';
      case 'auth/popup-blocked':
        return 'El navegador bloqueó la ventana emergente de Google. Permite los popups para este sitio.';
      case 'auth/unauthorized-domain': {
        const host = typeof location !== 'undefined' ? location.hostname : '';
        if (!host) {
          return 'Google no funciona abriendo el archivo local (file://). Ábrelo con Live Server en http://localhost:5500 o en GitHub Pages.';
        }
        return (
          'El dominio "' +
          host +
          '" no está autorizado en Firebase. Añádelo en Firebase Console -> Authentication -> Settings -> Dominios autorizados (o cambia 127.0.0.1 por localhost).'
        );
      }
      case 'permission-denied':
        return 'Permiso denegado en Cloud Firestore. Revisa las reglas de seguridad de tu proyecto (ver DOCUMENTACION.md).';
      default:
        return (err && err.message) || 'Error inesperado al comunicar con Firebase.';
    }
  }

  function isValidFirebaseConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    const keys = ['apiKey', 'authDomain', 'projectId'];
    return keys.every((k) => {
      const v = String(cfg[k] || '').trim();
      return v.length > 4 && !v.includes('PEGA_AQUI');
    });
  }

  // Parses either JSON or a copy-pasted JS firebaseConfig snippet from Firebase Console
  function parseFirebaseSnippet(rawText) {
    const text = String(rawText || '').trim();
    if (!text) throw new Error('Pega el bloque firebaseConfig de Firebase Console.');

    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      throw new Error('No se encontró un objeto { ... } válido de firebaseConfig.');
    }
    const block = text.slice(start, end + 1);

    // Try JSON directly first
    try {
      const parsed = JSON.parse(block);
      if (!isValidFirebaseConfig(parsed)) {
        throw new Error('Faltan apiKey, authDomain o projectId válidos.');
      }
      return parsed;
    } catch (_) {}

    // Extract standard Firebase keys with regex (safe, no eval)
    const keys = [
      'apiKey',
      'authDomain',
      'projectId',
      'storageBucket',
      'messagingSenderId',
      'appId',
      'measurementId'
    ];
    const extracted = {};
    keys.forEach((k) => {
      const re = new RegExp('["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']');
      const m = block.match(re);
      if (m && m[1]) extracted[k] = m[1].trim();
    });

    if (!isValidFirebaseConfig(extracted)) {
      throw new Error(
        'No se pudieron leer apiKey, authDomain y projectId. Copia el bloque completo de firebaseConfig.'
      );
    }
    return extracted;
  }

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg,#00e5e9,#7958ff)',
    'linear-gradient(135deg,#bc13fe,#ff007f)',
    'linear-gradient(135deg,#00ff91,#00b8d4)',
    'linear-gradient(135deg,#ff8a00,#ff007f)',
    'linear-gradient(135deg,#38bdf8,#bc13fe)'
  ];

  function normalizeUserDoc(id, raw) {
    const d = raw || {};
    const email = String(d.email || '').trim().toLowerCase();
    const rawUser =
      d.username ||
      d.nombreUsuario ||
      (email ? email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') : '') ||
      'user_' + String(id || 'sa').slice(0, 5);
    const fullName = String(d.fullName || d.nombre || d.name || rawUser).trim();
    const role = d.role === 'admin' ? 'admin' : 'user';
    const favoriteMode = ['chill', 'gym', 'study', 'podcast'].includes(d.favoriteMode)
      ? d.favoriteMode
      : 'chill';
    const idx = String(id || 'a').charCodeAt(0) % AVATAR_GRADIENTS.length;

    return Object.assign({}, d, {
      id: String(id || d.id || d.uid || ''),
      uid: String(d.uid || id || ''),
      username: String(rawUser),
      usernameLower: String(rawUser).toLowerCase(),
      fullName,
      email,
      role,
      favoriteMode,
      bio: typeof d.bio === 'string' ? d.bio : '',
      avatarColor: d.avatarColor || AVATAR_GRADIENTS[idx] || AVATAR_GRADIENTS[0],
      photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
      favorites: Array.isArray(d.favorites) ? d.favorites : [],
      createdAt: d.createdAt || new Date().toISOString()
    });
  }

  const DEFAULT_TRACKS = [
    {
      id: 'trk_chill_1',
      mode: 'chill',
      title: 'Aurora Chillscape',
      sub: 'SoundAzar Original • Ambient Synth',
      category: 'CHILL · AMBIENT',
      hint: 'Chill ambient',
      tempo: 76,
      notes: [220, 261.63, 329.63, 392, 329.63, 261.63],
      wave: 'sine',
      author: 'SoundAzar Studio'
    },
    {
      id: 'trk_gym_1',
      mode: 'gym',
      title: 'Neon Pulse Workout',
      sub: 'SoundAzar Original • Electro Beat',
      category: 'GYM · ENERGY',
      hint: 'Electro beat + bass',
      tempo: 112,
      notes: [55, 55, 82.41, 55, 73.42, 55, 98, 82.41],
      wave: 'sawtooth',
      author: 'SoundAzar Studio'
    },
    {
      id: 'trk_study_1',
      mode: 'study',
      title: 'Deep Focus Keys',
      sub: 'SoundAzar Original • Soft Keys',
      category: 'STUDY · FOCUS',
      hint: 'Soft keyboard tones',
      tempo: 68,
      notes: [261.63, 329.63, 392, 493.88, 392, 329.63, 293.66, 349.23],
      wave: 'triangle',
      author: 'SoundAzar Studio'
    },
    {
      id: 'trk_pod_1',
      mode: 'chill',
      title: 'Podcast Kotlin #42',
      sub: 'Android Dev España • Lo-Fi Intro',
      category: 'PODCAST · TECH',
      hint: 'Ambient podcast bed',
      tempo: 72,
      notes: [196, 246.94, 293.66, 329.63, 293.66, 246.94],
      wave: 'sine',
      author: 'Comunidad Kotlin'
    }
  ];

  function createSeedUsers() {
    const now = Date.now();
    return [
      {
        id: 'usr_admin_1',
        username: 'admin',
        fullName: 'David Escudero Coca',
        email: 'admin@soundazar.com',
        passwordHash: hashPassword('admin123'),
        role: 'admin',
        favoriteMode: 'chill',
        bio: 'Co-desarrollador Android & Administrador principal de SoundAzar.',
        avatarColor: AVATAR_GRADIENTS[0],
        favorites: ['trk_chill_1', 'trk_pod_1'],
        createdAt: new Date(now - 86400000 * 14).toISOString(),
        lastLogin: new Date(now - 3600000 * 2).toISOString()
      },
      {
        id: 'usr_admin_2',
        username: 'jose_admin',
        fullName: 'José Andrés Tarrero Méndez',
        email: 'jose@soundazar.com',
        passwordHash: hashPassword('admin123'),
        role: 'admin',
        favoriteMode: 'study',
        bio: 'Co-desarrollador Android & Arquitecto de Firebase.',
        avatarColor: AVATAR_GRADIENTS[1],
        favorites: ['trk_study_1'],
        createdAt: new Date(now - 86400000 * 12).toISOString(),
        lastLogin: new Date(now - 86400000).toISOString()
      },
      {
        id: 'usr_creator_1',
        username: 'dj_nova',
        fullName: 'Laura Martínez',
        email: 'nova@soundazar.com',
        passwordHash: hashPassword('demo1234'),
        role: 'creator',
        favoriteMode: 'gym',
        bio: 'Productora de sesiones electrónicas y playlists para entrenar.',
        avatarColor: AVATAR_GRADIENTS[3],
        favorites: ['trk_gym_1'],
        createdAt: new Date(now - 86400000 * 6).toISOString(),
        lastLogin: new Date(now - 7200000).toISOString()
      },
      {
        id: 'usr_user_1',
        username: 'carlos_music',
        fullName: 'Carlos Ruiz',
        email: 'carlos@soundazar.com',
        passwordHash: hashPassword('demo1234'),
        role: 'user',
        favoriteMode: 'chill',
        bio: 'Amante del Lo-Fi y los podcasts de tecnología.',
        avatarColor: AVATAR_GRADIENTS[2],
        favorites: ['trk_chill_1'],
        createdAt: new Date(now - 86400000 * 3).toISOString(),
        lastLogin: new Date(now - 43200000).toISOString()
      },
      {
        id: 'usr_user_2',
        username: 'sofia_study',
        fullName: 'Sofía Navarro',
        email: 'sofia@soundazar.com',
        passwordHash: hashPassword('demo1234'),
        role: 'user',
        favoriteMode: 'study',
        bio: 'Estudiante de DAM · Modo Study siempre activado.',
        avatarColor: AVATAR_GRADIENTS[4],
        favorites: ['trk_study_1', 'trk_pod_1'],
        createdAt: new Date(now - 86400000 * 1).toISOString(),
        lastLogin: null
      }
    ];
  }

  class SoundAzarDataService {
    constructor() {
      this.mode = 'local'; // 'firebase' | 'local'
      this.fbApp = null;
      this.fbAuth = null;
      this.fbDb = null;
      this.fbConfig = null;
      this.fbConfigSource = 'none'; // 'file' | 'override' | 'none'
      this.fbError = null;
      this.unsubUsers = null;
      this.unsubSelf = null;
      this.unsubTracks = null;
      this._authActionInProgress = false;

      this.idb = null;
      this.mediaDb = null;
      this.blobUrlCache = {};
      this.localMp3Tracks = this._loadLocalMp3Tracks();
      this.engineName = 'Inicializando...';
      this.state = { users: [], tracks: DEFAULT_TRACKS.slice() };
      this.currentUser = null;
      this.logs = [];
      this.logListeners = [];
      this.changeListeners = [];
      this.readyPromise = null;
    }

    _getOverrideData() {
      try {
        const raw = localStorage.getItem(FB_OVERRIDE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    getAdminEmails() {
      const list = [];
      if (Array.isArray(global.SOUNDAZAR_ADMIN_EMAILS)) {
        global.SOUNDAZAR_ADMIN_EMAILS.forEach((e) => {
          const clean = String(e || '').trim().toLowerCase();
          if (clean && !list.includes(clean)) list.push(clean);
        });
      }
      const ov = this._getOverrideData();
      if (ov && Array.isArray(ov.adminEmails)) {
        ov.adminEmails.forEach((e) => {
          const clean = String(e || '').trim().toLowerCase();
          if (clean && !list.includes(clean)) list.push(clean);
        });
      }
      return list;
    }

    saveFirebaseOverride(rawSnippet, adminEmailsCsv) {
      const cfg = parseFirebaseSnippet(rawSnippet);
      const adminEmails = String(adminEmailsCsv || '')
        .split(/[\s,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.includes('@'));

      localStorage.setItem(
        FB_OVERRIDE_KEY,
        JSON.stringify({ config: cfg, adminEmails })
      );
      this.log('I', 'Firebase', 'Configuración guardada para proyecto "' + cfg.projectId + '". Recargando...');
      return cfg;
    }

    clearFirebaseOverride() {
      try {
        localStorage.removeItem(FB_OVERRIDE_KEY);
      } catch (_) {}
      this.log('W', 'Firebase', 'Override local eliminado. Usando js/firebase-config.js.');
    }

    hasFirebaseOverride() {
      const ov = this._getOverrideData();
      return Boolean(ov && ov.config);
    }

    isFirebaseActive() {
      return this.mode === 'firebase';
    }

    log(level, tag, message) {
      const now = new Date();
      const pad = (n, l = 2) => String(n).padStart(l, '0');
      const time =
        pad(now.getHours()) +
        ':' +
        pad(now.getMinutes()) +
        ':' +
        pad(now.getSeconds()) +
        '.' +
        pad(now.getMilliseconds(), 3);
      const entry = { id: Date.now() + Math.random(), time, level, tag, message };
      this.logs.push(entry);
      if (this.logs.length > 140) this.logs.shift();
      this.logListeners.forEach((fn) => {
        try {
          fn(entry);
        } catch (_) {}
      });
    }

    onLog(fn) {
      this.logListeners.push(fn);
      return () => {
        this.logListeners = this.logListeners.filter((f) => f !== fn);
      };
    }

    onChange(fn) {
      this.changeListeners.push(fn);
      return () => {
        this.changeListeners = this.changeListeners.filter((f) => f !== fn);
      };
    }

    _notifyChange() {
      this.changeListeners.forEach((fn) => {
        try {
          fn(this.getStats());
        } catch (_) {}
      });
    }

    init() {
      if (this.readyPromise) return this.readyPromise;
      this.readyPromise = this._initInternal();
      return this.readyPromise;
    }

    // Inicializa la base de datos: conecta con Firebase si hay config válida o usa modo local
    async _initInternal() {
      // 1. Check Firebase configuration (Inspector override OR js/firebase-config.js)
      const override = this._getOverrideData();
      let candidateCfg = null;
      if (override && isValidFirebaseConfig(override.config)) {
        candidateCfg = override.config;
        this.fbConfigSource = 'override';
      } else if (isValidFirebaseConfig(global.SOUNDAZAR_FIREBASE_CONFIG)) {
        candidateCfg = global.SOUNDAZAR_FIREBASE_CONFIG;
        this.fbConfigSource = 'file';
      }

      if (candidateCfg) {
        if (typeof global.firebase === 'undefined') {
          this.fbError = 'El SDK de Firebase no se pudo cargar (¿sin conexión a internet?).';
          this.log('E', 'Firebase', this.fbError);
        } else {
          try {
            await this._initFirebase(candidateCfg);
            return true;
          } catch (err) {
            this.fbError = mapFirebaseError(err);
            this.log('E', 'Firebase', 'Error inicializando Firebase: ' + this.fbError);
          }
        }
      } else {
        this.log(
          'W',
          'Firebase',
          'firebaseConfig aún no configurado. Usando modo local hasta que pegues tus credenciales.'
        );
      }

      // 2. Fallback to Local IndexedDB + LocalStorage
      await this._initLocal();
      return true;
    }

    /* ================= FIREBASE MODE ================= */

    // Arranca Firebase Auth y Firestore y escucha cambios de sesión en tiempo real
    async _initFirebase(cfg) {
      this.fbConfig = cfg;
      this.fbApp = global.firebase.apps.length
        ? global.firebase.app()
        : global.firebase.initializeApp(cfg);
      this.fbAuth = global.firebase.auth();
      this.fbDb = global.firebase.firestore();
      this.mode = 'firebase';
      this.engineName = 'Firebase Auth + Firestore (' + cfg.projectId + ')';

      this.log('I', 'Firebase', 'Conectado a proyecto "' + cfg.projectId + '" (Auth + Firestore)');

      // Load initial tracks and subscribe to real-time updates in Firestore
      await this._subscribeFirestoreTracks();

      // Wait for initial Firebase Auth state resolution
      await new Promise((resolve) => {
        let resolved = false;
        this.fbAuth.onAuthStateChanged(async (fbUser) => {
          if (this._authActionInProgress) {
            if (!resolved) {
              resolved = true;
              resolve();
            }
            return;
          }
          if (fbUser) {
            await this._loadFirebaseSessionUser(fbUser);
          } else {
            this._detachFirebaseUserListeners();
            this.currentUser = null;
            this.state.users = [];
            this._notifyChange();
          }
          if (!resolved) {
            resolved = true;
            resolve();
          }
        });
      });
    }

    _detachFirebaseUserListeners() {
      if (this.unsubSelf) {
        this.unsubSelf();
        this.unsubSelf = null;
      }
      if (this.unsubUsers) {
        this.unsubUsers();
        this.unsubUsers = null;
      }
    }

    // Escucha en vivo la colección /tracks de Firestore para actualizar el catálogo al instante
    async _subscribeFirestoreTracks() {
      if (!this.fbDb) return;
      if (this.unsubTracks) this.unsubTracks();

      // Load initial tracks synchronously before splash finishes so saved songs appear immediately
      try {
        const initSnap = await this.fbDb.collection('tracks').get();
        const initCustom = [];
        initSnap.forEach((doc) => {
          const data = doc.data();
          if (data && data.title) initCustom.push(Object.assign({ id: doc.id }, data));
        });
        initCustom.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        this.state.tracks = initCustom.concat(DEFAULT_TRACKS);
        this.log('I', 'Firestore', 'Colección /tracks cargada (' + initCustom.length + ' canciones guardadas)');
      } catch (err) {
        this.log('D', 'Firestore', 'Pistas por defecto activas (' + (err && err.code) + ')');
        this.state.tracks = DEFAULT_TRACKS.slice();
      }

      this.unsubTracks = this.fbDb.collection('tracks').onSnapshot(
        (snap) => {
          const custom = [];
          snap.forEach((doc) => {
            const data = doc.data();
            if (data && data.title) custom.push(Object.assign({ id: doc.id }, data));
          });
          custom.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          this.state.tracks = custom.concat(DEFAULT_TRACKS);
          this._notifyChange();
        },
        (err) => {
          this.log('D', 'Firestore', 'Listener /tracks: ' + (err && err.code));
        }
      );
    }

    // Carga el perfil del usuario autenticado desde /users/{uid} y verifica si es administrador
    async _loadFirebaseSessionUser(fbUser) {
      try {
        const docRef = this.fbDb.collection('users').doc(fbUser.uid);
        const snap = await docRef.get();
        if (!snap.exists) {
          // Document deleted by an admin
          this.log('W', 'FirebaseAuth', 'Cuenta sin perfil en Firestore (eliminada por admin). Cerrando sesión.');
          await this.fbAuth.signOut();
          this.currentUser = null;
          this._notifyChange();
          return null;
        }
        const userData = normalizeUserDoc(snap.id, snap.data());
        const fbEmail = String(fbUser.email || userData.email || '').trim().toLowerCase();
        const isDesignatedAdmin = this.getAdminEmails().includes(fbEmail);
        if (isDesignatedAdmin && userData.role !== 'admin') {
          userData.role = 'admin';
          await docRef.set({ role: 'admin', email: fbEmail }, { merge: true }).catch(() => {});
          this.log('I', 'AccessControl', 'Rol ADMIN asignado automáticamente a ' + fbEmail);
        }
        this.currentUser = userData;
        this.log(
          'I',
          'Firestore',
          'Perfil cargado: @' + userData.username + ' [ROLE=' + String(userData.role || 'user').toUpperCase() + ']'
        );

        // Live listener on own profile doc
        if (this.unsubSelf) this.unsubSelf();
        this.unsubSelf = docRef.onSnapshot(
          (liveSnap) => {
            if (!liveSnap.exists) {
              this.fbAuth.signOut();
              return;
            }
            const nextData = normalizeUserDoc(liveSnap.id, liveSnap.data());
            if (this.getAdminEmails().includes(String(nextData.email || fbEmail).toLowerCase())) {
              nextData.role = 'admin';
            }
            this.currentUser = nextData;
            this._notifyChange();
          },
          () => {}
        );

        // If admin, subscribe to all users collection in real time
        if (userData.role === 'admin') {
          await this._subscribeAllUsersFirestore();
        } else {
          if (this.unsubUsers) {
            this.unsubUsers();
            this.unsubUsers = null;
          }
          this.state.users = [this._clone(userData)];
        }
        this._notifyChange();
        return this._clone(userData);
      } catch (err) {
        this.log('E', 'Firestore', mapFirebaseError(err));
        return null;
      }
    }

    // Solo para administradores: escucha en tiempo real toda la colección /users de Firestore
    async _subscribeAllUsersFirestore() {
      if (!this.fbDb) return;
      if (this.unsubUsers) this.unsubUsers();
      try {
        const initialSnap = await this.fbDb.collection('users').get();
        const list = [];
        initialSnap.forEach((d) => list.push(normalizeUserDoc(d.id, d.data())));
        this.state.users = list;
        this.log('I', 'Firestore', 'Colección /users cargada (' + list.length + ' usuarios)');

        this.unsubUsers = this.fbDb.collection('users').onSnapshot(
          (snap) => {
            const updated = [];
            snap.forEach((d) => updated.push(normalizeUserDoc(d.id, d.data())));
            this.state.users = updated;
            this._notifyChange();
          },
          (err) => {
            this.log('E', 'Firestore', 'Listener /users: ' + mapFirebaseError(err));
          }
        );
      } catch (err) {
        this.log('E', 'Firestore', mapFirebaseError(err));
      }
    }

    async refreshUsers() {
      if (this.mode !== 'firebase') return this.state.users;
      if (!this.currentUser || this.currentUser.role !== 'admin') return [];
      try {
        const snap = await this.fbDb.collection('users').get();
        const list = [];
        snap.forEach((d) => list.push(normalizeUserDoc(d.id, d.data())));
        this.state.users = list;
        this._notifyChange();
        return this._clone(list);
      } catch (err) {
        throw new Error(mapFirebaseError(err));
      }
    }

    /* ================= LOCAL FALLBACK MODE ================= */

    async _initLocal() {
      this.mode = 'local';
      if (typeof indexedDB !== 'undefined') {
        try {
          this.idb = await new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
              const db = e.target.result;
              if (!db.objectStoreNames.contains('users')) db.createObjectStore('users', { keyPath: 'id' });
              if (!db.objectStoreNames.contains('tracks')) db.createObjectStore('tracks', { keyPath: 'id' });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          this.engineName = 'Local (IndexedDB) — Firebase pendiente';
        } catch (_) {
          this.idb = null;
          this.engineName = 'Local (LocalStorage) — Firebase pendiente';
        }
      } else {
        this.engineName = 'LocalStorage — Firebase pendiente';
      }

      let loadedUsers = [];
      let loadedTracks = [];

      if (this.idb) {
        try {
          loadedUsers = await this._idbGetAll('users');
          loadedTracks = await this._idbGetAll('tracks');
        } catch (_) {}
      }

      if (!loadedUsers.length) {
        try {
          const raw = localStorage.getItem(MIRROR_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.users) && parsed.users.length) loadedUsers = parsed.users;
            if (Array.isArray(parsed.tracks) && parsed.tracks.length) loadedTracks = parsed.tracks;
          }
        } catch (_) {}
      }

      if (!loadedUsers.length) {
        loadedUsers = createSeedUsers();
      }
      if (!loadedTracks.length) {
        loadedTracks = DEFAULT_TRACKS.slice();
      }

      this.state = { users: loadedUsers, tracks: loadedTracks };
      await this._persistLocalAll();

      const savedId = this._getLocalSessionId();
      if (savedId) {
        this.currentUser = this.state.users.find((u) => u.id === savedId) || null;
      }

      if (typeof global !== 'undefined') {
        global.addEventListener('storage', (e) => {
          if (this.mode !== 'local') return;
          if (e.key === MIRROR_KEY && e.newValue) {
            try {
              const parsed = JSON.parse(e.newValue);
              if (Array.isArray(parsed.users)) this.state.users = parsed.users;
              if (Array.isArray(parsed.tracks)) this.state.tracks = parsed.tracks;
              const sid = this._getLocalSessionId();
              this.currentUser = sid ? this.state.users.find((u) => u.id === sid) || null : null;
              this._notifyChange();
            } catch (_) {}
          }
        });
      }

      this.log('I', 'LocalDB', 'Modo local listo (' + this.state.users.length + ' usuarios de prueba)');
      this._notifyChange();
    }

    _idbGetAll(storeName) {
      return new Promise((resolve, reject) => {
        if (!this.idb) return resolve([]);
        const tx = this.idb.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    }

    async _persistLocalAll() {
      try {
        localStorage.setItem(MIRROR_KEY, JSON.stringify(this.state));
      } catch (_) {}
      if (this.idb) {
        try {
          await new Promise((resolve, reject) => {
            const tx = this.idb.transaction(['users', 'tracks'], 'readwrite');
            const uStore = tx.objectStore('users');
            const tStore = tx.objectStore('tracks');
            uStore.clear();
            this.state.users.forEach((u) => uStore.put(u));
            tStore.clear();
            this.state.tracks.forEach((t) => tStore.put(t));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        } catch (_) {}
      }
      this._notifyChange();
    }

    _getLocalSessionId() {
      try {
        return localStorage.getItem(SESSION_KEY) || null;
      } catch (_) {
        return null;
      }
    }

    _setLocalSessionId(id) {
      try {
        if (id) localStorage.setItem(SESSION_KEY, id);
        else localStorage.removeItem(SESSION_KEY);
      } catch (_) {}
    }

    _clone(obj) {
      return obj ? JSON.parse(JSON.stringify(obj)) : null;
    }

    /* ================= PUBLIC API (UNIFIED) ================= */

    getStats() {
      const users = this.state.users || [];
      return {
        mode: this.mode,
        projectId: this.fbConfig ? this.fbConfig.projectId : null,
        configSource: this.fbConfigSource,
        fbError: this.fbError,
        engine: this.engineName,
        totalUsers: users.length,
        admins: users.filter((u) => u.role === 'admin').length,
        creators: users.filter((u) => u.role === 'creator').length,
        listeners: users.filter((u) => u.role === 'user').length,
        tracks: (this.state.tracks || []).length
      };
    }

    getCurrentUser() {
      if (this.mode === 'firebase') {
        return this._clone(this.currentUser);
      }
      const id = this._getLocalSessionId();
      if (!id) return null;
      const u = this.state.users.find((item) => item.id === id);
      if (!u) {
        this._setLocalSessionId(null);
        return null;
      }
      return this._clone(u);
    }

    // Registra un usuario nuevo: valida campos, comprueba @usuario único y guarda en Auth + Firestore
    async register(payload) {
      const fullName = String(payload.fullName || '').trim();
      const username = String(payload.username || '').trim().replace(/^@+/, '');
      const email = String(payload.email || '').trim().toLowerCase();
      const password = String(payload.password || '');
      const confirmPassword = String(payload.confirmPassword ?? '');
      const favoriteMode = ['chill', 'gym', 'study', 'podcast'].includes(payload.favoriteMode)
        ? payload.favoriteMode
        : 'chill';
      const bio = String(payload.bio || '').trim().slice(0, 140);

      if (fullName.length < 2) throw new Error('Introduce tu nombre completo (mín. 2 caracteres).');
      if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) {
        throw new Error('El usuario debe tener 3-24 caracteres (letras, números, . _ -).');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Introduce un correo electrónico válido.');
      }
      if (password.length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres.');
      }
      if (payload.confirmPassword !== undefined && password !== confirmPassword) {
        throw new Error('Las contraseñas no coinciden.');
      }

      const isDesignatedAdmin = this.getAdminEmails().includes(email);
      const finalRole = isDesignatedAdmin ? 'admin' : 'user';

      /* --- FIREBASE REGISTER --- */
      if (this.mode === 'firebase') {
        this._authActionInProgress = true;
        try {
          const cred = await this.fbAuth.createUserWithEmailAndPassword(email, password);
          const uid = cred.user.uid;
          this.log('I', 'FirebaseAuth', 'Usuario creado en Auth (uid=' + uid.slice(0, 8) + '...)');

          // Check username uniqueness in Firestore now that user is authenticated
          try {
            const dupSnap = await this.fbDb
              .collection('users')
              .where('usernameLower', '==', username.toLowerCase())
              .limit(1)
              .get();
            if (!dupSnap.empty) {
              await cred.user.delete();
              throw new Error('El nombre de usuario @' + username + ' ya está registrado.');
            }
          } catch (checkErr) {
            if (checkErr && checkErr.message && checkErr.message.includes('ya está registrado')) {
              throw checkErr;
            }
          }

          await cred.user.updateProfile({ displayName: username });

          const colorIdx = uid.charCodeAt(0) % AVATAR_GRADIENTS.length;
          const userDoc = {
            id: uid,
            uid,
            username,
            usernameLower: username.toLowerCase(),
            fullName,
            email,
            role: finalRole,
            favoriteMode,
            bio: bio || 'Nuevo miembro de SoundAzar.',
            avatarColor: AVATAR_GRADIENTS[colorIdx],
            provider: 'password',
            favorites: [],
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString()
          };

          await this.fbDb.collection('users').doc(uid).set(userDoc);
          this.log(
            'I',
            'Firestore',
            'SET /users/' + uid.slice(0, 8) + '... (@' + username + ', role=' + finalRole.toUpperCase() + ')'
          );

          await this._loadFirebaseSessionUser(cred.user);
          return this._clone(userDoc);
        } catch (err) {
          const msg = err && err.code ? mapFirebaseError(err) : err.message;
          this.log('E', 'FirebaseAuth', 'Registro fallido: ' + msg);
          throw new Error(msg);
        } finally {
          this._authActionInProgress = false;
        }
      }

      /* --- LOCAL FALLBACK REGISTER --- */
      const lowerUser = username.toLowerCase();
      if (this.state.users.some((u) => u.username.toLowerCase() === lowerUser)) {
        throw new Error('El nombre de usuario @' + username + ' ya está registrado.');
      }
      if (this.state.users.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('Ese correo electrónico ya está asociado a otra cuenta.');
      }

      const newUser = {
        id: 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        username,
        fullName,
        email,
        passwordHash: hashPassword(password),
        role: finalRole,
        favoriteMode,
        bio: bio || 'Nuevo miembro de la comunidad SoundAzar.',
        avatarColor: AVATAR_GRADIENTS[this.state.users.length % AVATAR_GRADIENTS.length],
        favorites: [],
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString()
      };

      this.state.users.push(newUser);
      this.currentUser = newUser;
      this._setLocalSessionId(newUser.id);
      await this._persistLocalAll();
      this.log('I', 'LocalAuth', 'Usuario registrado en local: @' + username + ' (' + finalRole + ')');
      return this._clone(newUser);
    }

    // Inicia sesión permitiendo escribir tanto correo electrónico como @usuario + contraseña
    async login(identifier, password) {
      const idTrim = String(identifier || '').trim().replace(/^@+/, '').toLowerCase();
      const rawPass = String(password || '');
      if (!idTrim || !rawPass) {
        throw new Error('Introduce tu correo/usuario y tu contraseña.');
      }

      /* --- FIREBASE LOGIN --- */
      if (this.mode === 'firebase') {
        let emailToUse = idTrim;
        if (!idTrim.includes('@')) {
          // Resolve username -> email from Firestore
          try {
            const snap = await this.fbDb
              .collection('users')
              .where('usernameLower', '==', idTrim)
              .limit(1)
              .get();
            if (snap.empty) {
              throw new Error('No existe ningún usuario @' + idTrim + ' en Firestore.');
            }
            emailToUse = snap.docs[0].data().email;
          } catch (lookupErr) {
            if (lookupErr && lookupErr.code === 'permission-denied') {
              throw new Error('Inicia sesión usando tu correo electrónico (o revisa las reglas de Firestore).');
            }
            throw new Error(lookupErr.code ? mapFirebaseError(lookupErr) : lookupErr.message);
          }
        }

        this._authActionInProgress = true;
        try {
          const cred = await this.fbAuth.signInWithEmailAndPassword(emailToUse, rawPass);
          const docRef = this.fbDb.collection('users').doc(cred.user.uid);
          const snap = await docRef.get();

          if (!snap.exists) {
            await this.fbAuth.signOut();
            this.log('W', 'FirebaseAuth', 'Acceso bloqueado: cuenta eliminada por un administrador.');
            throw new Error('Esta cuenta ha sido eliminada por un administrador.');
          }

          await docRef.update({ lastLogin: new Date().toISOString() }).catch(() => {});
          const loaded = await this._loadFirebaseSessionUser(cred.user);
          this.log(
            'I',
            'FirebaseAuth',
            'Login OK -> @' + loaded.username + ' [ROLE=' + loaded.role.toUpperCase() + ']'
          );
          return loaded;
        } catch (err) {
          const msg = err && err.code ? mapFirebaseError(err) : err.message;
          this.log('W', 'FirebaseAuth', 'Login fallido: ' + msg);
          throw new Error(msg);
        } finally {
          this._authActionInProgress = false;
        }
      }

      /* --- LOCAL FALLBACK LOGIN --- */
      const found = this.state.users.find(
        (u) => u.username.toLowerCase() === idTrim || u.email.toLowerCase() === idTrim
      );
      if (!found || found.passwordHash !== hashPassword(rawPass)) {
        this.log('W', 'LocalAuth', 'Login fallido para "' + idTrim + '"');
        throw new Error('Credenciales incorrectas. Verifica tu usuario y contraseña.');
      }

      found.lastLogin = new Date().toISOString();
      this.currentUser = found;
      this._setLocalSessionId(found.id);
      await this._persistLocalAll();
      this.log('I', 'LocalAuth', 'Login OK -> @' + found.username + ' [' + found.role.toUpperCase() + ']');
      return this._clone(found);
    }

    // Inicia sesión con Google (popup) y crea el documento en Firestore si es la primera vez
    async loginWithGoogle() {
      if (this.mode !== 'firebase' || !this.fbAuth) {
        throw new Error('Conecta tu proyecto de Firebase para iniciar sesión con Google.');
      }

      this._authActionInProgress = true;
      try {
        const provider = new global.firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });

        const cred = await this.fbAuth.signInWithPopup(provider);
        const fbUser = cred.user;
        const uid = fbUser.uid;
        const email = String(fbUser.email || '').toLowerCase();
        const docRef = this.fbDb.collection('users').doc(uid);
        const snap = await docRef.get();

        if (snap.exists) {
          const existing = snap.data() || {};
          const patch = {
            lastLogin: new Date().toISOString(),
            photoURL: existing.photoURL || fbUser.photoURL || ''
          };
          if (this.getAdminEmails().includes(email) && existing.role !== 'admin') {
            patch.role = 'admin';
          }
          await docRef.set(patch, { merge: true }).catch(() => {});
          const loaded = await this._loadFirebaseSessionUser(fbUser);
          this.log(
            'I',
            'GoogleAuth',
            'Login Google OK -> @' + loaded.username + ' [ROLE=' + loaded.role.toUpperCase() + ']'
          );
          return loaded;
        }

        // First-time Google sign-in: build a clean unique username and store profile in Firestore
        const rawBase = (email.split('@')[0] || fbUser.displayName || 'soundazar')
          .toLowerCase()
          .replace(/[^a-z0-9._-]/g, '')
          .slice(0, 18);
        let candidateUsername = rawBase.length >= 3 ? rawBase : 'user_' + uid.slice(0, 5);

        try {
          const dup = await this.fbDb
            .collection('users')
            .where('usernameLower', '==', candidateUsername.toLowerCase())
            .limit(1)
            .get();
          if (!dup.empty) {
            candidateUsername = candidateUsername.slice(0, 16) + '_' + uid.slice(0, 4).toLowerCase();
          }
        } catch (_) {}

        const role = this.getAdminEmails().includes(email) ? 'admin' : 'user';
        const colorIdx = uid.charCodeAt(0) % AVATAR_GRADIENTS.length;
        const userDoc = {
          id: uid,
          uid,
          username: candidateUsername,
          usernameLower: candidateUsername.toLowerCase(),
          fullName: fbUser.displayName || candidateUsername,
          email,
          role,
          favoriteMode: 'chill',
          bio: 'Conectado con Google en SoundAzar.',
          avatarColor: AVATAR_GRADIENTS[colorIdx],
          photoURL: fbUser.photoURL || '',
          provider: 'google',
          favorites: [],
          createdAt: new Date().toISOString(),
          lastLogin: new Date().toISOString()
        };

        await docRef.set(userDoc);
        this.log(
          'I',
          'GoogleAuth',
          'Cuenta Google creada en Firestore: @' + candidateUsername + ' [ROLE=' + role.toUpperCase() + ']'
        );
        const loaded = await this._loadFirebaseSessionUser(fbUser);
        return loaded || this._clone(userDoc);
      } catch (err) {
        const msg = err && err.code ? mapFirebaseError(err) : err.message;
        this.log('E', 'GoogleAuth', 'Error Google Sign-In: ' + msg);
        throw new Error(msg);
      } finally {
        this._authActionInProgress = false;
      }
    }

    // Cierra la sesión activa y desconecta los listeners de administrador
    async logout() {
      const current = this.getCurrentUser();
      if (this.mode === 'firebase' && this.fbAuth) {
        this._detachFirebaseUserListeners();
        await this.fbAuth.signOut();
        this.currentUser = null;
        this.state.users = [];
        if (current) this.log('I', 'FirebaseAuth', 'signOut() OK para @' + current.username);
        this._notifyChange();
        return;
      }

      this._setLocalSessionId(null);
      this.currentUser = null;
      if (current) this.log('I', 'LocalAuth', 'Sesión cerrada para @' + current.username);
      this._notifyChange();
    }

    // Actualiza datos personales, contraseña opcional y foto de perfil comprimida en Firestore
    async updateProfile(userId, updates) {
      const user = this.getCurrentUser();
      if (!user || user.id !== userId) throw new Error('Sesión no válida.');

      const fullName = String(updates.fullName ?? user.fullName).trim();
      const username = String(updates.username ?? user.username).trim().replace(/^@+/, '');
      const email = String(updates.email ?? user.email).trim().toLowerCase();
      const favoriteMode = ['chill', 'gym', 'study', 'podcast'].includes(updates.favoriteMode)
        ? updates.favoriteMode
        : user.favoriteMode;
      const bio = String(updates.bio ?? user.bio ?? '').trim().slice(0, 140);
      const avatarColor = String(updates.avatarColor || user.avatarColor || AVATAR_GRADIENTS[0]);
      const newPassword = String(updates.newPassword || '');
      const newRole = user.role === 'admin' ? 'admin' : 'user';
      let photoURL = typeof user.photoURL === 'string' ? user.photoURL : '';
      if (updates.removePhoto) {
        photoURL = '';
      } else if (updates.photoFile && updates.photoFile.size > 0) {
        const compressed = await compressCoverImage(updates.photoFile);
        if (!compressed) throw new Error('No se pudo procesar la imagen seleccionada.');
        photoURL = compressed;
      } else if (typeof updates.photoURL === 'string') {
        photoURL = updates.photoURL.trim();
      }

      if (fullName.length < 2) throw new Error('El nombre completo debe tener al menos 2 caracteres.');
      if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) {
        throw new Error('El usuario debe tener 3-24 caracteres (letras, números, . _ -).');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Correo electrónico no válido.');
      }
      if (newPassword && newPassword.length < 6) {
        throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
      }

      /* --- FIREBASE UPDATE --- */
      if (this.mode === 'firebase') {
        try {
          const fbUser = this.fbAuth.currentUser;
          if (!fbUser) throw new Error('No hay sesión activa en Firebase Auth.');

          // Check username collision if changed (gracefully skipped if rules restrict collection list)
          if (username.toLowerCase() !== String(user.username || '').toLowerCase()) {
            try {
              const dup = await this.fbDb
                .collection('users')
                .where('usernameLower', '==', username.toLowerCase())
                .limit(1)
                .get();
              if (!dup.empty && dup.docs[0].id !== userId) {
                throw new Error('El nombre de usuario @' + username + ' ya está en uso.');
              }
            } catch (dupErr) {
              if (dupErr && dupErr.message && dupErr.message.includes('ya está en uso')) {
                throw dupErr;
              }
              this.log('D', 'Firestore', 'Comprobación global de @usuario omitida por reglas');
            }
          }

          if (newPassword) {
            await fbUser.updatePassword(newPassword);
            this.log('I', 'FirebaseAuth', 'Contraseña actualizada correctamente');
          }

          if (email !== user.email) {
            await fbUser.updateEmail(email);
            this.log('I', 'FirebaseAuth', 'Correo actualizado en Auth a ' + email);
          }

          await fbUser.updateProfile({ displayName: username });

          const patch = {
            fullName,
            username,
            usernameLower: username.toLowerCase(),
            email,
            favoriteMode,
            bio,
            avatarColor,
            photoURL,
            role: newRole
          };
          await this.fbDb.collection('users').doc(userId).set(patch, { merge: true });
          this.currentUser = normalizeUserDoc(userId, Object.assign({}, this.currentUser, patch));
          this.log('I', 'Firestore', 'UPDATE /users/' + userId.slice(0, 8) + '... (@' + username + ')');
          this._notifyChange();
          return this._clone(this.currentUser);
        } catch (err) {
          const msg = err && err.code ? mapFirebaseError(err) : err.message;
          this.log('E', 'Firestore', 'Error al actualizar perfil: ' + msg);
          throw new Error(msg);
        }
      }

      /* --- LOCAL FALLBACK UPDATE --- */
      const target = this.state.users.find((u) => u.id === userId);
      if (!target) throw new Error('Usuario no encontrado.');
      if (
        this.state.users.some(
          (u) => u.id !== userId && u.username.toLowerCase() === username.toLowerCase()
        )
      ) {
        throw new Error('El nombre de usuario @' + username + ' ya está en uso.');
      }
      if (this.state.users.some((u) => u.id !== userId && u.email.toLowerCase() === email)) {
        throw new Error('El correo ' + email + ' ya pertenece a otra cuenta.');
      }
      if (newPassword) target.passwordHash = hashPassword(newPassword);
      target.fullName = fullName;
      target.username = username;
      target.email = email;
      target.favoriteMode = favoriteMode;
      target.bio = bio;
      target.avatarColor = avatarColor;
      target.photoURL = photoURL;
      target.role = newRole;
      this.currentUser = target;
      await this._persistLocalAll();
      this.log('I', 'LocalDB', 'UPDATE users (@' + username + ')');
      return this._clone(target);
    }

    // Devuelve el listado de todos los usuarios (solo permitido si requesterId tiene rol admin)
    getAllUsers(requesterId) {
      const requester = this.getCurrentUser();
      if (!requester || requester.id !== requesterId || requester.role !== 'admin') {
        this.log('E', 'AccessControl', 'Permiso denegado: getAllUsers requiere rol ADMIN');
        throw new Error('Acceso denegado: solo los administradores pueden ver todos los usuarios.');
      }
      const order = { admin: 0, creator: 1, user: 2 };
      return this._clone(
        (this.state.users || []).slice().sort((a, b) => {
          if ((order[a.role] ?? 9) !== (order[b.role] ?? 9)) return (order[a.role] ?? 9) - (order[b.role] ?? 9);
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        })
      );
    }

    getPublicUsersSnapshot() {
      return (this.state.users || []).map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        favoriteMode: u.favoriteMode,
        favoritesCount: (u.favorites || []).length,
        createdAt: u.createdAt
      }));
    }

    // Elimina una cuenta de Firestore (solo admin; impide auto-eliminarse o dejar 0 admins)
    async deleteUser(requesterId, targetUserId) {
      const requester = this.getCurrentUser();
      if (!requester || requester.id !== requesterId || requester.role !== 'admin') {
        this.log('E', 'AccessControl', 'Permiso denegado: deleteUser requiere rol ADMIN');
        throw new Error('Acceso denegado: se requieren permisos de Administrador.');
      }
      if (requesterId === targetUserId) {
        throw new Error('No puedes eliminar tu propia cuenta de administrador activa.');
      }
      const target = this.state.users.find((u) => u.id === targetUserId);
      if (!target) throw new Error('El usuario ya no existe.');

      if (target.role === 'admin') {
        const remainingAdmins = this.state.users.filter(
          (u) => u.role === 'admin' && u.id !== targetUserId
        );
        if (remainingAdmins.length < 1) {
          throw new Error('Debe existir al menos un usuario administrador en la aplicación.');
        }
      }

      if (this.mode === 'firebase') {
        try {
          await this.fbDb.collection('users').doc(targetUserId).delete();
          this.state.users = this.state.users.filter((u) => u.id !== targetUserId);
          this.log(
            'W',
            'Firestore',
            'DELETE /users/' + targetUserId.slice(0, 8) + '... (@' + target.username + ') por @' + requester.username
          );
          this._notifyChange();
          return target;
        } catch (err) {
          const msg = mapFirebaseError(err);
          this.log('E', 'Firestore', 'Error al eliminar usuario: ' + msg);
          throw new Error(msg);
        }
      }

      this.state.users = this.state.users.filter((u) => u.id !== targetUserId);
      await this._persistLocalAll();
      this.log('W', 'LocalDB', 'DELETE @' + target.username + ' por @' + requester.username);
      return target;
    }

    // Cambia el rol de otro usuario entre Oyente ('user') y Administrador ('admin')
    async updateUserRole(requesterId, targetUserId, newRole) {
      const requester = this.getCurrentUser();
      if (!requester || requester.id !== requesterId || requester.role !== 'admin') {
        throw new Error('Acceso denegado: solo administradores pueden cambiar roles.');
      }
      if (!['admin', 'user'].includes(newRole)) throw new Error('Rol no válido.');
      const target = this.state.users.find((u) => u.id === targetUserId);
      if (!target) throw new Error('Usuario no encontrado.');
      if (target.id === requesterId && newRole !== 'admin') {
        throw new Error('No puedes quitarte a ti mismo el rol de administrador.');
      }
      if (target.role === 'admin' && newRole !== 'admin') {
        const adminsLeft = this.state.users.filter((u) => u.role === 'admin' && u.id !== targetUserId);
        if (adminsLeft.length < 1) {
          throw new Error('Debe quedar al menos un administrador en el sistema.');
        }
      }

      if (this.mode === 'firebase') {
        try {
          await this.fbDb.collection('users').doc(targetUserId).update({ role: newRole });
          target.role = newRole;
          this.log('I', 'Firestore', 'ROLE @' + target.username + ' -> ' + newRole.toUpperCase());
          this._notifyChange();
          return this._clone(target);
        } catch (err) {
          throw new Error(mapFirebaseError(err));
        }
      }

      target.role = newRole;
      await this._persistLocalAll();
      this.log('I', 'LocalDB', 'ROLE @' + target.username + ' -> ' + newRole.toUpperCase());
      return this._clone(target);
    }

    // Añade o quita una canción de los favoritos del usuario en Firestore
    async toggleFavorite(userId, trackId) {
      const user = this.getCurrentUser();
      if (!user || user.id !== userId) return [];
      const favs = Array.isArray(user.favorites) ? user.favorites.slice() : [];
      const idx = favs.indexOf(trackId);
      if (idx >= 0) favs.splice(idx, 1);
      else favs.push(trackId);

      if (this.mode === 'firebase') {
        try {
          await this.fbDb.collection('users').doc(userId).update({ favorites: favs });
          this.currentUser.favorites = favs;
          this.log('I', 'Firestore', 'Favoritos actualizados en /users/' + userId.slice(0, 8) + '...');
          this._notifyChange();
          return favs;
        } catch (err) {
          this.log('E', 'Firestore', mapFirebaseError(err));
          return user.favorites || [];
        }
      }

      const target = this.state.users.find((u) => u.id === userId);
      if (target) {
        target.favorites = favs;
        this.currentUser = target;
        await this._persistLocalAll();
      }
      return favs;
    }

    _loadLocalMp3Tracks() {
      try {
        const raw = localStorage.getItem(LOCAL_MP3_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (_) {
        return [];
      }
    }

    _saveLocalMp3Tracks() {
      try {
        localStorage.setItem(LOCAL_MP3_KEY, JSON.stringify(this.localMp3Tracks));
      } catch (_) {}
    }

    async saveAudioBlob(key, blob) {
      if (!this.mediaDb) {
        try { this.mediaDb = await openMediaBlobDB(); } catch (_) {}
      }
      const objectUrl = URL.createObjectURL(blob);
      this.blobUrlCache[key] = objectUrl;
      if (this.mediaDb) {
        await new Promise((resolve, reject) => {
          const tx = this.mediaDb.transaction('blobs', 'readwrite');
          tx.objectStore('blobs').put({ id: key, blob });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        }).catch(() => {});
      }
      return objectUrl;
    }

    _blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = String(reader.result || '');
          const comma = str.indexOf(',');
          resolve(comma >= 0 ? str.slice(comma + 1) : str);
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    }

    _base64ToBlob(base64, mimeType) {
      const bin = atob(base64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mimeType || 'audio/mpeg' });
    }

    // Obtiene la URL reproducible de un MP3: usa caché IndexedDB o descarga y une los bloques /chunks de Firestore
    async getAudioBlobUrl(key, trackObj) {
      const cacheKey = key || (trackObj && (trackObj.localBlobKey || trackObj.id));
      if (!cacheKey) return null;
      if (this.blobUrlCache[cacheKey]) return this.blobUrlCache[cacheKey];
      if (!this.mediaDb) {
        try { this.mediaDb = await openMediaBlobDB(); } catch (_) {}
      }

      // 1. Try local IndexedDB cache first (instant)
      if (this.mediaDb) {
        const localUrl = await new Promise((resolve) => {
          const tx = this.mediaDb.transaction('blobs', 'readonly');
          const req = tx.objectStore('blobs').get(cacheKey);
          req.onsuccess = () => {
            if (req.result && req.result.blob) {
              const url = URL.createObjectURL(req.result.blob);
              this.blobUrlCache[cacheKey] = url;
              resolve(url);
            } else {
              resolve(null);
            }
          };
          req.onerror = () => resolve(null);
        });
        if (localUrl) return localUrl;
      }

      // 2. If stored as chunked MP3 in Cloud Firestore, download & cache locally
      if (this.mode === 'firebase' && this.fbDb && trackObj && trackObj.chunkCount > 0) {
        try {
          this.log('I', 'Firestore', 'Descargando MP3 desde Firebase: "' + trackObj.title + '"...');
          const snap = await this.fbDb
            .collection('tracks')
            .doc(trackObj.id)
            .collection('chunks')
            .get();
          const parts = [];
          snap.forEach((d) => {
            const data = d.data();
            if (data && typeof data.data === 'string') {
              parts.push({ index: Number(data.index || 0), data: data.data });
            }
          });
          if (!parts.length) return null;
          parts.sort((a, b) => a.index - b.index);
          const fullBase64 = parts.map((p) => p.data).join('');
          const blob = this._base64ToBlob(fullBase64, trackObj.mimeType || 'audio/mpeg');
          const url = await this.saveAudioBlob(cacheKey, blob);
          this.log('I', 'Firestore', 'MP3 listo y cacheado localmente');
          return url;
        } catch (err) {
          this.log('E', 'Firestore', 'Error descargando MP3: ' + mapFirebaseError(err));
          return null;
        }
      }

      return null;
    }

    async deleteAudioBlob(key) {
      if (this.blobUrlCache[key]) {
        try { URL.revokeObjectURL(this.blobUrlCache[key]); } catch (_) {}
        delete this.blobUrlCache[key];
      }
      if (!this.mediaDb) {
        try { this.mediaDb = await openMediaBlobDB(); } catch (_) {}
      }
      if (!this.mediaDb) return;
      await new Promise((resolve) => {
        const tx = this.mediaDb.transaction('blobs', 'readwrite');
        tx.objectStore('blobs').delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      }).catch(() => {});
    }

    // Devuelve todas las canciones ordenadas estrictamente por modo: CHILL -> GYM -> STUDY
    getTracks() {
      const base = this.state.tracks || DEFAULT_TRACKS;
      const seen = new Set();
      const merged = [];
      this.localMp3Tracks.concat(base).forEach((t) => {
        if (t && t.id && !seen.has(t.id)) {
          seen.add(t.id);
          merged.push(t);
        }
      });
      const modeOrder = { chill: 0, gym: 1, study: 2 };
      merged.sort((a, b) => {
        const ma = modeOrder[a.mode] ?? 9;
        const mb = modeOrder[b.mode] ?? 9;
        if (ma !== mb) return ma - mb;
        const aCustom = a.custom || !DEFAULT_TRACKS.some((d) => d.id === a.id) ? 0 : 1;
        const bCustom = b.custom || !DEFAULT_TRACKS.some((d) => d.id === b.id) ? 0 : 1;
        if (aCustom !== bCustom) return aCustom - bCustom;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });
      return this._clone(merged);
    }

    // Publica una nueva canción (YouTube o MP3 en bloques de 450 KB con portada) — exclusivo Admin
    async addCustomTrack(requesterId, payload) {
      const requester = this.getCurrentUser();
      if (!requester || requester.id !== requesterId || requester.role !== 'admin') {
        this.log('E', 'AccessControl', 'Solo Administradores pueden añadir pistas');
        throw new Error('Solo usuarios Administrador pueden añadir nuevas pistas.');
      }

      const mode = ['chill', 'gym', 'study'].includes(payload.mode) ? payload.mode : 'chill';
      const sourceKind = payload.sourceType || 'youtube'; // 'youtube' | 'mp3'
      const rawTitle = String(payload.title || '').trim();
      const id = 'trk_' + sourceKind + '_' + Date.now();
      const modeLabel = mode.toUpperCase();

      // Optional custom cover image (uploaded file compressed to ~25 KB JPEG, or URL)
      let customCover = String(payload.coverUrl || '').trim();
      if (payload.coverFile && payload.coverFile.size > 0) {
        const dataUrl = await compressCoverImage(payload.coverFile);
        if (dataUrl) customCover = dataUrl;
      }

      // 1. YouTube URL
      if (sourceKind === 'youtube') {
        const ytId = extractYouTubeId(payload.youtubeUrl);
        if (!ytId) {
          throw new Error('Introduce un enlace de YouTube válido (youtube.com o youtu.be).');
        }
        const title = rawTitle.length >= 2 ? rawTitle : 'YouTube Audio · ' + ytId;
        const coverUrl = customCover || 'https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg';
        const track = {
          id,
          sourceType: 'youtube',
          youtubeId: ytId,
          coverUrl,
          mode,
          title,
          sub: 'YouTube Stream · Solo audio • @' + requester.username,
          category: modeLabel + ' · YOUTUBE',
          author: '@' + requester.username,
          authorUid: requester.id,
          custom: true,
          createdAt: new Date().toISOString()
        };

        if (this.mode === 'firebase') {
          try {
            await this.fbDb.collection('tracks').doc(track.id).set(track);
            if (!this.state.tracks.some((t) => t.id === track.id)) {
              this.state.tracks.unshift(track);
            }
            this.log('I', 'Firestore', 'Pista YouTube guardada en Firebase: "' + title + '" (' + ytId + ')');
            this._notifyChange();
            return track;
          } catch (err) {
            throw new Error(mapFirebaseError(err));
          }
        }
        this.state.tracks.unshift(track);
        await this._persistLocalAll();
        this.log('I', 'LocalDB', 'Pista YouTube añadida: "' + title + '"');
        return track;
      }

      // 2. MP3 (Local file OR Direct MP3 URL)
      const file = payload.file || null;
      const mp3Url = String(payload.mp3Url || '').trim();

      if (file && file.size > 0) {
        const cleanFileTitle = String(file.name || 'Audio MP3').replace(/\.[^.]+$/, '');
        const title = rawTitle.length >= 2 ? rawTitle : cleanFileTitle;
        const blobKey = 'blob_' + id;
        await this.saveAudioBlob(blobKey, file);

        const maxCloudBytes = 10 * 1024 * 1024; // 10 MB max for Firestore chunking
        let savedInCloud = false;
        let chunkCount = 0;

        if (this.mode === 'firebase' && this.fbDb && file.size <= maxCloudBytes) {
          try {
            const base64 = await this._blobToBase64(file);
            const CHUNK_SIZE = 450000; // ~450 KB per Firestore doc (well under 1 MB limit)
            const totalChunks = Math.ceil(base64.length / CHUNK_SIZE);
            const cloudTrack = {
              id,
              sourceType: 'mp3',
              localBlobKey: blobKey,
              mimeType: file.type || 'audio/mpeg',
              chunkCount: totalChunks,
              coverUrl: customCover,
              mode,
              title,
              sub: 'MP3 en Firebase • ' + (file.size / (1024 * 1024)).toFixed(1) + ' MB',
              category: modeLabel + ' · MP3 CLOUD',
              author: '@' + requester.username,
              authorUid: requester.id,
              custom: true,
              createdAt: new Date().toISOString()
            };

            const trackRef = this.fbDb.collection('tracks').doc(id);
            await trackRef.set(cloudTrack);
            for (let i = 0; i < totalChunks; i++) {
              const slice = base64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
              await trackRef.collection('chunks').doc(String(i)).set({ index: i, data: slice });
            }

            if (!this.state.tracks.some((t) => t.id === cloudTrack.id)) {
              this.state.tracks.unshift(cloudTrack);
            }
            savedInCloud = true;
            chunkCount = totalChunks;
            this.log('I', 'Firestore', 'MP3 guardado en Firebase (' + totalChunks + ' bloques): "' + title + '"');
            this._notifyChange();
            return cloudTrack;
          } catch (cloudErr) {
            this.log(
              'W',
              'Firestore',
              'No se pudo subir MP3 a Firestore (' + mapFirebaseError(cloudErr) + '). Guardado en local.'
            );
          }
        }

        const track = {
          id,
          sourceType: 'mp3',
          localBlobKey: blobKey,
          localOnly: !savedInCloud,
          chunkCount,
          coverUrl: customCover,
          mode,
          title,
          sub: 'MP3 Local • ' + (file.size / (1024 * 1024)).toFixed(1) + ' MB',
          category: modeLabel + ' · MP3 LOCAL',
          author: '@' + requester.username,
          authorUid: requester.id,
          custom: true,
          createdAt: new Date().toISOString()
        };

        this.localMp3Tracks.unshift(track);
        this._saveLocalMp3Tracks();
        this.log('I', 'MediaDB', 'MP3 guardado en IndexedDB local: "' + title + '"');
        this._notifyChange();
        return track;
      }

      if (mp3Url && /^https?:\/\//i.test(mp3Url)) {
        const title = rawTitle.length >= 2 ? rawTitle : 'Pista MP3 Online';
        const track = {
          id,
          sourceType: 'mp3',
          audioUrl: mp3Url,
          coverUrl: customCover,
          mode,
          title,
          sub: 'MP3 Stream • @' + requester.username,
          category: modeLabel + ' · MP3',
          author: '@' + requester.username,
          authorUid: requester.id,
          custom: true,
          createdAt: new Date().toISOString()
        };

        if (this.mode === 'firebase') {
          try {
            await this.fbDb.collection('tracks').doc(track.id).set(track);
            if (!this.state.tracks.some((t) => t.id === track.id)) {
              this.state.tracks.unshift(track);
            }
            this.log('I', 'Firestore', 'Pista MP3 URL guardada en Firebase: "' + title + '"');
            this._notifyChange();
            return track;
          } catch (err) {
            throw new Error(mapFirebaseError(err));
          }
        }
        this.state.tracks.unshift(track);
        await this._persistLocalAll();
        return track;
      }

      throw new Error('Selecciona un archivo .mp3 de tu equipo o pega una URL directa .mp3.');
    }

    // Modifica título, modo, enlace YouTube o portada de una canción publicada — exclusivo Admin
    async updateCustomTrack(requesterId, trackId, updates) {
      const requester = this.getCurrentUser();
      if (!requester || requester.id !== requesterId || requester.role !== 'admin') {
        throw new Error('Solo Administradores pueden modificar pistas.');
      }
      const all = this.getTracks();
      const existing = all.find((t) => t.id === trackId);
      if (!existing) throw new Error('Canción no encontrada.');

      const title = String(updates.title ?? existing.title).trim();
      if (title.length < 2) throw new Error('El título debe tener al menos 2 caracteres.');

      const mode = ['chill', 'gym', 'study'].includes(updates.mode) ? updates.mode : existing.mode || 'chill';
      const suffix = existing.sourceType === 'youtube'
        ? 'YOUTUBE'
        : existing.localOnly
          ? 'MP3 LOCAL'
          : existing.sourceType === 'mp3'
            ? 'MP3 CLOUD'
            : 'CUSTOM';

      const patch = {
        title,
        mode,
        category: mode.toUpperCase() + ' · ' + suffix
      };

      if (existing.sourceType === 'youtube' && updates.youtubeUrl) {
        const ytId = extractYouTubeId(updates.youtubeUrl);
        if (!ytId) throw new Error('El enlace de YouTube no es válido.');
        patch.youtubeId = ytId;
      }

      if (updates.removeCover) {
        patch.coverUrl = '';
      } else if (updates.coverFile && updates.coverFile.size > 0) {
        const dataUrl = await compressCoverImage(updates.coverFile);
        if (dataUrl) patch.coverUrl = dataUrl;
      }

      // 1. Update local MP3 track if present there
      const localIdx = this.localMp3Tracks.findIndex((t) => t.id === trackId);
      if (localIdx >= 0) {
        this.localMp3Tracks[localIdx] = Object.assign({}, this.localMp3Tracks[localIdx], patch);
        this._saveLocalMp3Tracks();
      }

      // 2. Update Firestore track if in Firebase mode and not local-only
      if (this.mode === 'firebase' && !existing.localOnly) {
        try {
          await this.fbDb.collection('tracks').doc(trackId).set(patch, { merge: true });
          const stIdx = this.state.tracks.findIndex((t) => t.id === trackId);
          if (stIdx >= 0) {
            this.state.tracks[stIdx] = Object.assign({}, this.state.tracks[stIdx], patch);
          }
          this.log('I', 'Firestore', 'UPDATE /tracks/' + trackId + ' ("' + title + '")');
          this._notifyChange();
          return Object.assign({}, existing, patch);
        } catch (err) {
          throw new Error(mapFirebaseError(err));
        }
      }

      const stIdx = this.state.tracks.findIndex((t) => t.id === trackId);
      if (stIdx >= 0) {
        this.state.tracks[stIdx] = Object.assign({}, this.state.tracks[stIdx], patch);
        await this._persistLocalAll();
      } else {
        this._notifyChange();
      }
      this.log('I', 'MediaDB', 'Pista actualizada: "' + title + '"');
      return Object.assign({}, existing, patch);
    }

    // Elimina una canción y todos sus bloques /chunks de Firestore y caché local — exclusivo Admin
    async deleteCustomTrack(requesterId, trackId) {
      const requester = this.getCurrentUser();
      if (!requester || requester.id !== requesterId || requester.role !== 'admin') {
        throw new Error('Solo Administradores pueden eliminar pistas.');
      }
      const localIdx = this.localMp3Tracks.findIndex((t) => t.id === trackId);
      if (localIdx >= 0) {
        const removed = this.localMp3Tracks[localIdx];
        this.localMp3Tracks.splice(localIdx, 1);
        this._saveLocalMp3Tracks();
        if (removed.localBlobKey) await this.deleteAudioBlob(removed.localBlobKey);
        this.log('W', 'MediaDB', 'Pista MP3 local eliminada: ' + removed.title);
        this._notifyChange();
        return true;
      }

      if (this.mode === 'firebase') {
        const trackRef = this.fbDb.collection('tracks').doc(trackId);
        try {
          const chunksSnap = await trackRef.collection('chunks').get();
          const dels = [];
          chunksSnap.forEach((d) => dels.push(d.ref.delete()));
          if (dels.length) await Promise.all(dels);
        } catch (_) {}
        await trackRef.delete();
        await this.deleteAudioBlob('blob_' + trackId);
        this.state.tracks = this.state.tracks.filter((t) => t.id !== trackId);
        this.log('W', 'Firestore', 'DELETE /tracks/' + trackId);
        this._notifyChange();
        return true;
      }

      this.state.tracks = this.state.tracks.filter((t) => t.id !== trackId);
      await this._persistLocalAll();
      return true;
    }

    async resetDemoData() {
      if (this.mode === 'firebase') {
        throw new Error('En modo Firebase los datos viven en tu Cloud Firestore real.');
      }
      this.state = {
        users: createSeedUsers(),
        tracks: DEFAULT_TRACKS.slice()
      };
      this.currentUser = null;
      this._setLocalSessionId(null);
      await this._persistLocalAll();
      this.log('W', 'LocalDB', 'Base de datos local restablecida a valores iniciales');
      return true;
    }
  }

  global.SoundAzarDB = new SoundAzarDataService();
  global.SOUNDAZAR_AVATARS = AVATAR_GRADIENTS;
})(window);
