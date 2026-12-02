/* ==========================================================================
   SoundAzar — Data Persistence & Authentication Service (Room-like DB)
   Uses IndexedDB ("SoundAzarRoomDB") + localStorage mirror + optional Firebase
   REST sync so it works reliably on file://, localhost, and GitHub Pages.
   ========================================================================== */

(function (global) {
  'use strict';

  const DB_NAME = 'SoundAzarRoomDB';
  const DB_VERSION = 1;
  const MIRROR_KEY = 'soundazar_room_mirror_v2';
  const SESSION_KEY = 'soundazar_session_v2';
  const CLOUD_KEY = 'soundazar_cloud_config_v2';

  // Pure-JS SHA-256 with UTF-8 support (works even on file:// without crypto.subtle)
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

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg,#00e5e9,#7958ff)',
    'linear-gradient(135deg,#bc13fe,#ff007f)',
    'linear-gradient(135deg,#00ff91,#00b8d4)',
    'linear-gradient(135deg,#ff8a00,#ff007f)',
    'linear-gradient(135deg,#38bdf8,#bc13fe)'
  ];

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
        bio: 'Co-desarrollador Android & Arquitecto de Room Database.',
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
      this.idb = null;
      this.engineName = 'IndexedDB + LocalStorage';
      this.state = { users: [], tracks: [] };
      this.logs = [];
      this.logListeners = [];
      this.changeListeners = [];
      this.cloudConfig = this._loadCloudConfig();
      this.readyPromise = null;
    }

    _loadCloudConfig() {
      try {
        const raw = localStorage.getItem(CLOUD_KEY);
        return raw ? JSON.parse(raw) : { enabled: false, provider: 'Firebase Realtime DB', url: '' };
      } catch (_) {
        return { enabled: false, provider: 'Firebase Realtime DB', url: '' };
      }
    }

    saveCloudConfig(url, enabled) {
      const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
      this.cloudConfig = {
        enabled: Boolean(enabled && cleanUrl),
        provider: 'Firebase Realtime DB',
        url: cleanUrl
      };
      try {
        localStorage.setItem(CLOUD_KEY, JSON.stringify(this.cloudConfig));
      } catch (_) {}
      this.log(
        this.cloudConfig.enabled ? 'I' : 'D',
        'CloudSync',
        this.cloudConfig.enabled
          ? 'Conectado a Firebase REST: ' + cleanUrl
          : 'Modo local Room/IndexedDB activo'
      );
      this._notifyChange();
      if (this.cloudConfig.enabled) {
        this._syncToCloud();
      }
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
      if (this.logs.length > 120) this.logs.shift();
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

    async _initInternal() {
      this.log('I', 'AppBoot', 'Iniciando SoundAzarDataService (Room Web Adapter)...');

      // Try opening IndexedDB
      if (typeof indexedDB !== 'undefined') {
        try {
          this.idb = await new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
              const db = e.target.result;
              if (!db.objectStoreNames.contains('users')) {
                db.createObjectStore('users', { keyPath: 'id' });
              }
              if (!db.objectStoreNames.contains('tracks')) {
                db.createObjectStore('tracks', { keyPath: 'id' });
              }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          this.engineName = 'IndexedDB (Room) + LocalStorage';
          this.log('I', 'RoomDB', 'IndexedDB "' + DB_NAME + '" conectado correctamente');
        } catch (err) {
          this.idb = null;
          this.engineName = 'LocalStorage Fallback';
          this.log('W', 'RoomDB', 'IndexedDB no disponible, usando LocalStorage: ' + err.message);
        }
      } else {
        this.engineName = 'LocalStorage';
      }

      // Load existing state from IndexedDB or localStorage mirror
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
            if (Array.isArray(parsed.users) && parsed.users.length) {
              loadedUsers = parsed.users;
            }
            if (Array.isArray(parsed.tracks) && parsed.tracks.length) {
              loadedTracks = parsed.tracks;
            }
          }
        } catch (_) {}
      }

      if (!loadedUsers.length) {
        loadedUsers = createSeedUsers();
        this.log('I', 'RoomSeeder', 'Base de datos inicializada con 2 admins y 3 usuarios de prueba');
      }
      if (!loadedTracks.length) {
        loadedTracks = DEFAULT_TRACKS.slice();
      }

      this.state = { users: loadedUsers, tracks: loadedTracks };
      await this._persistAll();

      // Listen for cross-tab localStorage updates (syncs index.html <-> demo.html)
      if (typeof window !== 'undefined') {
        window.addEventListener('storage', (e) => {
          if (e.key === MIRROR_KEY && e.newValue) {
            try {
              const parsed = JSON.parse(e.newValue);
              if (Array.isArray(parsed.users)) this.state.users = parsed.users;
              if (Array.isArray(parsed.tracks)) this.state.tracks = parsed.tracks;
              this._notifyChange();
            } catch (_) {}
          }
        });
      }

      this.log(
        'D',
        'UserDao',
        'SELECT * FROM users -> ' + this.state.users.length + ' registros cargados'
      );
      this._notifyChange();
      return true;
    }

    _idbGetAll(storeName) {
      return new Promise((resolve, reject) => {
        if (!this.idb) return resolve([]);
        const tx = this.idb.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    }

    async _persistAll() {
      // 1. LocalStorage mirror
      try {
        localStorage.setItem(MIRROR_KEY, JSON.stringify(this.state));
      } catch (_) {}

      // 2. IndexedDB sync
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
        } catch (err) {
          this.log('W', 'RoomDB', 'Error al sincronizar IndexedDB: ' + err.message);
        }
      }

      // 3. Optional Firebase REST sync
      if (this.cloudConfig.enabled && this.cloudConfig.url) {
        this._syncToCloud();
      }

      this._notifyChange();
    }

    async _syncToCloud() {
      if (!this.cloudConfig.enabled || !this.cloudConfig.url) return;
      try {
        const safeUsers = this.state.users.map((u) => Object.assign({}, u));
        const res = await fetch(this.cloudConfig.url + '/soundazar.json', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            updatedAt: new Date().toISOString(),
            users: safeUsers,
            tracks: this.state.tracks
          })
        });
        if (res.ok) {
          this.log('I', 'CloudSync', 'PUT /soundazar.json -> 200 OK');
        } else {
          this.log('W', 'CloudSync', 'Respuesta Firebase HTTP ' + res.status);
        }
      } catch (err) {
        this.log('W', 'CloudSync', 'Sin conexión remota (guardado en local): ' + err.message);
      }
    }

    getStats() {
      const users = this.state.users;
      return {
        engine: this.engineName,
        cloudEnabled: this.cloudConfig.enabled,
        totalUsers: users.length,
        admins: users.filter((u) => u.role === 'admin').length,
        creators: users.filter((u) => u.role === 'creator').length,
        listeners: users.filter((u) => u.role === 'user').length,
        tracks: this.state.tracks.length
      };
    }

    getSessionUserId() {
      try {
        return localStorage.getItem(SESSION_KEY) || null;
      } catch (_) {
        return null;
      }
    }

    _setSessionUserId(id) {
      try {
        if (id) localStorage.setItem(SESSION_KEY, id);
        else localStorage.removeItem(SESSION_KEY);
      } catch (_) {}
    }

    getCurrentUser() {
      const id = this.getSessionUserId();
      if (!id) return null;
      const u = this.state.users.find((item) => item.id === id);
      if (!u) {
        this._setSessionUserId(null);
        return null;
      }
      return this._clone(u);
    }

    _clone(obj) {
      return JSON.parse(JSON.stringify(obj));
    }

    async register(payload) {
      const fullName = String(payload.fullName || '').trim();
      const username = String(payload.username || '').trim().replace(/^@+/, '');
      const email = String(payload.email || '').trim().toLowerCase();
      const password = String(payload.password || '');
      const confirmPassword = String(payload.confirmPassword || '');
      const favoriteMode = ['chill', 'gym', 'study', 'podcast'].includes(payload.favoriteMode)
        ? payload.favoriteMode
        : 'chill';
      const bio = String(payload.bio || '').trim().slice(0, 140);
      // Security: public registration only allows 'user' or 'creator' (never 'admin')
      const role = payload.role === 'creator' ? 'creator' : 'user';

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

      const lowerUser = username.toLowerCase();
      if (this.state.users.some((u) => u.username.toLowerCase() === lowerUser)) {
        this.log('W', 'AuthRepo', 'Registro rechazado: usuario @' + username + ' ya existe');
        throw new Error('El nombre de usuario @' + username + ' ya está registrado.');
      }
      if (this.state.users.some((u) => u.email.toLowerCase() === email)) {
        this.log('W', 'AuthRepo', 'Registro rechazado: email ya registrado');
        throw new Error('Ese correo electrónico ya está asociado a otra cuenta.');
      }

      const newUser = {
        id: 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        username,
        fullName,
        email,
        passwordHash: hashPassword(password),
        role,
        favoriteMode,
        bio: bio || 'Nuevo miembro de la comunidad SoundAzar.',
        avatarColor: AVATAR_GRADIENTS[this.state.users.length % AVATAR_GRADIENTS.length],
        favorites: [],
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString()
      };

      this.state.users.push(newUser);
      this._setSessionUserId(newUser.id);
      await this._persistAll();

      this.log(
        'I',
        'AuthRepo',
        'INSERT INTO users (@' + newUser.username + ', role=' + newUser.role.toUpperCase() + ')'
      );
      return this._clone(newUser);
    }

    async login(identifier, password) {
      const idTrim = String(identifier || '').trim().replace(/^@+/, '').toLowerCase();
      const rawPass = String(password || '');
      if (!idTrim || !rawPass) {
        throw new Error('Introduce tu usuario/correo y tu contraseña.');
      }

      const found = this.state.users.find(
        (u) => u.username.toLowerCase() === idTrim || u.email.toLowerCase() === idTrim
      );
      if (!found || found.passwordHash !== hashPassword(rawPass)) {
        this.log('W', 'AuthRepo', 'Login fallido para "' + idTrim + '"');
        throw new Error('Credenciales incorrectas. Verifica tu usuario y contraseña.');
      }

      found.lastLogin = new Date().toISOString();
      this._setSessionUserId(found.id);
      await this._persistAll();

      this.log(
        'I',
        'AuthRepo',
        'Login OK -> @' + found.username + ' [ROLE=' + found.role.toUpperCase() + ']'
      );
      return this._clone(found);
    }

    logout() {
      const current = this.getCurrentUser();
      this._setSessionUserId(null);
      if (current) {
        this.log('I', 'AuthRepo', 'Sesión cerrada para @' + current.username);
      }
      this._notifyChange();
    }

    async updateProfile(userId, updates) {
      const user = this.state.users.find((u) => u.id === userId);
      if (!user) throw new Error('Usuario no encontrado.');

      const fullName = String(updates.fullName ?? user.fullName).trim();
      const username = String(updates.username ?? user.username).trim().replace(/^@+/, '');
      const email = String(updates.email ?? user.email).trim().toLowerCase();
      const favoriteMode = ['chill', 'gym', 'study', 'podcast'].includes(updates.favoriteMode)
        ? updates.favoriteMode
        : user.favoriteMode;
      const bio = String(updates.bio ?? user.bio).trim().slice(0, 140);
      const avatarColor = updates.avatarColor || user.avatarColor;
      const newPassword = String(updates.newPassword || '');

      if (fullName.length < 2) throw new Error('El nombre completo debe tener al menos 2 caracteres.');
      if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) {
        throw new Error('El usuario debe tener 3-24 caracteres (letras, números, . _ -).');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Correo electrónico no válido.');
      }

      if (
        this.state.users.some(
          (u) => u.id !== userId && u.username.toLowerCase() === username.toLowerCase()
        )
      ) {
        throw new Error('El nombre de usuario @' + username + ' ya está en uso.');
      }
      if (
        this.state.users.some((u) => u.id !== userId && u.email.toLowerCase() === email)
      ) {
        throw new Error('El correo ' + email + ' ya pertenece a otra cuenta.');
      }

      if (newPassword) {
        if (newPassword.length < 6) {
          throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
        }
        user.passwordHash = hashPassword(newPassword);
      }

      // Non-admin users may switch between 'user' (Oyente) and 'creator' (Creador/DJ), never escalate to 'admin'
      if (user.role !== 'admin' && (updates.role === 'user' || updates.role === 'creator')) {
        user.role = updates.role;
      }

      user.fullName = fullName;
      user.username = username;
      user.email = email;
      user.favoriteMode = favoriteMode;
      user.bio = bio;
      user.avatarColor = avatarColor;

      await this._persistAll();
      this.log('I', 'UserDao', 'UPDATE users SET ... WHERE id=' + user.id + ' (@' + user.username + ')');
      return this._clone(user);
    }

    getAllUsers(requesterId) {
      const requester = this.state.users.find((u) => u.id === requesterId);
      if (!requester || requester.role !== 'admin') {
        this.log('E', 'AccessControl', 'Permiso denegado: getAllUsers requiere rol ADMIN');
        throw new Error('Acceso denegado: solo los administradores pueden ver todos los usuarios.');
      }
      const order = { admin: 0, creator: 1, user: 2 };
      return this._clone(
        this.state.users.slice().sort((a, b) => {
          if (order[a.role] !== order[b.role]) return order[a.role] - order[b.role];
          return new Date(b.createdAt) - new Date(a.createdAt);
        })
      );
    }

    getPublicUsersSnapshot() {
      // For the Android Studio Database Inspector (developer tool view)
      return this.state.users.map((u) => ({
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

    async deleteUser(requesterId, targetUserId) {
      const requester = this.state.users.find((u) => u.id === requesterId);
      if (!requester || requester.role !== 'admin') {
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

      this.state.users = this.state.users.filter((u) => u.id !== targetUserId);
      await this._persistAll();
      this.log(
        'W',
        'AdminDao',
        'DELETE FROM users WHERE id=' + targetUserId + ' (@' + target.username + ') by @' + requester.username
      );
      return target;
    }

    async updateUserRole(requesterId, targetUserId, newRole) {
      const requester = this.state.users.find((u) => u.id === requesterId);
      if (!requester || requester.role !== 'admin') {
        throw new Error('Acceso denegado: solo administradores pueden cambiar roles.');
      }
      if (!['admin', 'creator', 'user'].includes(newRole)) {
        throw new Error('Rol no válido.');
      }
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

      const oldRole = target.role;
      target.role = newRole;
      await this._persistAll();
      this.log(
        'I',
        'AdminDao',
        'ROLE CHANGE @' + target.username + ': ' + oldRole.toUpperCase() + ' -> ' + newRole.toUpperCase()
      );
      return this._clone(target);
    }

    async toggleFavorite(userId, trackId) {
      const user = this.state.users.find((u) => u.id === userId);
      if (!user) return [];
      if (!Array.isArray(user.favorites)) user.favorites = [];
      const idx = user.favorites.indexOf(trackId);
      if (idx >= 0) {
        user.favorites.splice(idx, 1);
        this.log('D', 'RoomFavs', 'Favorito eliminado: ' + trackId + ' (@' + user.username + ')');
      } else {
        user.favorites.push(trackId);
        this.log('I', 'RoomFavs', 'Favorito guardado: ' + trackId + ' (@' + user.username + ')');
      }
      await this._persistAll();
      return user.favorites.slice();
    }

    getTracks() {
      return this._clone(this.state.tracks);
    }

    async addCustomTrack(requesterId, payload) {
      const requester = this.state.users.find((u) => u.id === requesterId);
      if (!requester || (requester.role !== 'creator' && requester.role !== 'admin')) {
        this.log('E', 'AccessControl', 'Solo Creadores/DJ o Admins pueden publicar sesiones');
        throw new Error('Solo usuarios Creador / DJ o Administrador pueden añadir sesiones.');
      }
      const title = String(payload.title || '').trim();
      const mode = ['chill', 'gym', 'study'].includes(payload.mode) ? payload.mode : 'chill';
      if (title.length < 3) throw new Error('Escribe un título para la pista (mín. 3 caracteres).');

      const presets = {
        chill: {
          category: 'CHILL · CUSTOM',
          hint: 'Chill synth personalizado',
          tempo: 78,
          notes: [246.94, 293.66, 369.99, 440, 369.99, 293.66],
          wave: 'sine'
        },
        gym: {
          category: 'GYM · CUSTOM',
          hint: 'Bass beat personalizado',
          tempo: 118,
          notes: [65.41, 65.41, 98, 65.41, 87.31, 65.41, 110, 98],
          wave: 'sawtooth'
        },
        study: {
          category: 'STUDY · CUSTOM',
          hint: 'Teclado suave personalizado',
          tempo: 70,
          notes: [293.66, 349.23, 440, 523.25, 440, 349.23],
          wave: 'triangle'
        }
      };

      const p = presets[mode];
      const track = {
        id: 'trk_custom_' + Date.now(),
        mode,
        title,
        sub: 'Sesión de @' + requester.username + ' • SoundAzar Creator',
        category: p.category,
        hint: p.hint,
        tempo: p.tempo,
        notes: p.notes,
        wave: p.wave,
        author: '@' + requester.username
      };

      this.state.tracks.unshift(track);
      await this._persistAll();
      this.log('I', 'CreatorDao', 'Nueva sesión publicada: "' + title + '" por @' + requester.username);
      return track;
    }

    async resetDemoData() {
      this.state = {
        users: createSeedUsers(),
        tracks: DEFAULT_TRACKS.slice()
      };
      this._setSessionUserId(null);
      await this._persistAll();
      this.log('W', 'RoomDB', 'Base de datos restablecida a valores iniciales de demostración');
      return true;
    }
  }

  global.SoundAzarDB = new SoundAzarDataService();
  global.SOUNDAZAR_AVATARS = AVATAR_GRADIENTS;
})(window);
