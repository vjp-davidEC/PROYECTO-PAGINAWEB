/* ==========================================================================
   SoundAzar — Interactive Android Studio Emulator & Mobile App Controller
   Implements full Auth, Welcome Screen, Profile Edit, Role Control, Admin
   User Management, Live Audio Player, Android OS Chrome, Room DB Inspector
   and Logcat.
   ========================================================================== */

(function (global) {
  'use strict';

  const ROLE_LABELS = {
    admin: 'Administrador',
    creator: 'Creador / DJ',
    user: 'Oyente'
  };

  const MODE_LABELS = {
    chill: 'Chill & Lo-Fi',
    gym: 'Gym & Energía',
    study: 'Study & Focus',
    podcast: 'Podcasts'
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  class EmulatorInstance {
    constructor(container, options) {
      this.container = container;
      this.options = Object.assign({ fullscreen: false }, options || {});
      this.db = global.SoundAzarDB;
      this.audio = global.SoundAzarAudio;

      // OS & App state
      this.osMode = 'app'; // 'app' | 'home' | 'lock' | 'recents'
      this.previousOsMode = 'app';
      this.screen = 'splash'; // 'splash' | 'login' | 'register' | 'welcome' | 'player' | 'profile' | 'admin'
      this.history = [];
      this.inspectorOpen = true;
      this.inspectorTab = 'guide'; // 'guide' | 'db' | 'logcat'

      // Admin UI filter state
      this.adminQuery = '';
      this.adminRoleFilter = 'all';

      // Player filter state
      this.playerFilter = 'all'; // 'all' | 'favs'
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

    async _boot() {
      await this.db.init();
      this.audio.setTracks(this.db.getTracks());

      // Check URL query param (?usuario=...) for backward compatibility
      const params = new URLSearchParams(global.location.search);
      const qUser = params.get('usuario');

      this.db.onLog(() => this._renderLogcat());
      this.db.onChange(() => {
        this.audio.setTracks(this.db.getTracks());
        this._renderInspector();
      });
      this.audio.onUpdate(() => this._syncAudioUI());

      this._startClock();
      this._renderInspector();
      this._launchApp(qUser);
    }

    _buildShell() {
      const fs = this.options.fullscreen;
      const topNavLink = fs
        ? '<a class="as-ide-btn" href="index.html">← Volver a la web</a>'
        : '<a class="as-ide-btn" href="demo.html">↗ Pantalla completa</a>';

      this.container.innerHTML = `
        <div class="as-shell ${fs ? 'as-fullscreen' : ''}">
          <div class="as-topbar">
            <div class="as-brand-group">
              <span class="as-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="as-studio-badge">
                <span class="as-studio-icon">A</span>
                Android Studio
              </span>
              <span class="as-breadcrumb">SoundAzar &rsaquo; app &rsaquo; <strong data-ref="activityName">MainActivity.kt</strong></span>
            </div>
            <div class="as-run-controls">
              <span class="as-chip-select"><span class="avd-dot"></span>Pixel 8 Pro API 35</span>
              <button type="button" class="as-ide-btn run" data-action="ide-run" title="Ejecutar app SoundAzar">▶ Run 'app'</button>
              <button type="button" class="as-ide-btn" data-action="ide-restart" title="Reiniciar actividad">⟳ Restart</button>
              <button type="button" class="as-ide-btn stop" data-action="ide-stop" title="Detener app y volver al escritorio Android">■ Stop</button>
              <button type="button" class="as-ide-btn active-toggle" data-action="toggle-inspector" data-ref="inspectorToggleBtn">☰ Inspector</button>
              ${topNavLink}
            </div>
          </div>

          <div class="as-workspace" data-ref="workspace">
            <div class="as-stage-pane">
              <div class="as-pane-tabs">
                <div class="as-pane-tab-left">
                  <span class="as-tab-active">📱 Running Devices</span>
                  <span class="as-tab-sub">Pixel 8 Pro · Android 15 (API 35) · Kotlin Native Web Sim</span>
                </div>
                <span class="as-tab-sub" data-ref="sessionPill">Sin sesión</span>
              </div>

              <div class="as-stage-body">
                <div class="avd-toolbar" aria-label="Controles del emulador Android">
                  <button type="button" class="avd-tool-btn" data-action="hw-power" title="Encender / Apagar pantalla (Power)">⏻</button>
                  <button type="button" class="avd-tool-btn" data-action="hw-volup" title="Subir volumen">🔊</button>
                  <button type="button" class="avd-tool-btn" data-action="hw-voldown" title="Bajar volumen">🔉</button>
                  <button type="button" class="avd-tool-btn" data-action="hw-screenshot" title="Hacer captura de pantalla">📷</button>
                  <div class="avd-tool-sep"></div>
                  <button type="button" class="avd-tool-btn" data-action="nav-back" title="Atrás (Back)">◁</button>
                  <button type="button" class="avd-tool-btn" data-action="nav-home" title="Inicio Android (Home)">○</button>
                  <button type="button" class="avd-tool-btn" data-action="nav-recents" title="Apps recientes (Overview)">▢</button>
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
                          <span>5G</span>
                          <span class="sb-battery">
                            94%
                            <span class="sb-battery-icon"><span class="sb-battery-fill"></span></span>
                          </span>
                        </div>
                      </div>

                      <div class="avd-viewport" data-ref="viewport"></div>

                      <div class="avd-volume-hud" data-ref="volHud" aria-live="polite">
                        <span style="font-size:12px">🔊</span>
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
                        <button type="button" class="android-nav-btn" data-action="nav-back" title="Atrás">◀</button>
                        <button type="button" class="android-nav-btn" data-action="nav-home" title="Inicio Android">●</button>
                        <button type="button" class="android-nav-btn" data-action="nav-recents" title="Recientes">■</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <aside class="as-inspector" data-ref="inspector">
              <div class="as-insp-tabs">
                <button type="button" class="as-insp-tab active" data-insp-tab="guide">Cuentas</button>
                <button type="button" class="as-insp-tab" data-insp-tab="db">Room DB</button>
                <button type="button" class="as-insp-tab" data-insp-tab="logcat">Logcat</button>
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
            this.audio.pause();
            this.osMode = 'home';
            this._renderViewport();
            this.db.log('I', 'ActivityMgr', 'Proceso com.soundazar.app detenido');
            this._toast('App detenida · Pantalla de inicio Android');
            break;
          case 'toggle-inspector':
            this.inspectorOpen = !this.inspectorOpen;
            this.refs.workspace.classList.toggle('inspector-hidden', !this.inspectorOpen);
            this.refs.inspectorToggleBtn.classList.toggle('active-toggle', this.inspectorOpen);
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
            this.osMode = 'home';
            this._renderViewport();
            break;
          case 'nav-recents':
            this.osMode = this.osMode === 'recents' ? 'app' : 'recents';
            this._renderViewport();
            break;
          case 'open-soundazar':
            this._launchApp();
            break;
          case 'os-dummy':
            this._toast('App del sistema Android · Abre SoundAzar');
            break;
          case 'unlock-screen':
            this._toggleLockScreen();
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
          case 'goto-tab':
            this._navigate(btn.dataset.target);
            break;
          case 'try-admin-blocked':
            this._attemptAdminAccess();
            break;
          case 'logout':
            this.db.logout();
            this.history = [];
            this._navigate('login', false);
            this._toast('Sesión cerrada correctamente');
            break;
          case 'quick-fill':
            this._quickFillLogin(btn.dataset.user, btn.dataset.pass);
            break;
          case 'open-register-from-insp':
            this.osMode = 'app';
            if (this.db.getCurrentUser()) this.db.logout();
            this._navigate('register', false);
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
              btn.textContent = input.type === 'password' ? '👁' : '🙈';
            }
            break;
          }
          case 'audio-play':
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
            this.audio.prev();
            break;
          case 'audio-next':
            this.audio.next();
            break;
          case 'audio-mode':
            this.audio.selectMode(btn.dataset.mode);
            break;
          case 'audio-select':
            this.audio.selectTrack(Number(btn.dataset.idx), true);
            break;
          case 'audio-filter':
            this.playerFilter = btn.dataset.filter;
            this._renderViewport();
            break;
          case 'toggle-fav':
            this._handleToggleFavorite(btn.dataset.trackId);
            break;
          case 'select-swatch':
            this._handleSelectSwatch(btn);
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
        else if (type === 'cloud-config') this._submitCloudConfig(form);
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
        this.osMode = 'app';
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

    async _submitLogin(form) {
      const alertEl = form.querySelector('[data-alert]');
      const id = form.querySelector('[name="identifier"]').value;
      const pass = form.querySelector('[name="password"]').value;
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
      }
    }

    async _submitRegister(form) {
      const alertEl = form.querySelector('[data-alert]');
      const fd = new FormData(form);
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
      }
    }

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

    async _submitCreatorTrack(form) {
      const user = this.db.getCurrentUser();
      if (!user) return;
      const fd = new FormData(form);
      try {
        const track = await this.db.addCustomTrack(user.id, {
          title: fd.get('title'),
          mode: fd.get('mode')
        });
        this.audio.setTracks(this.db.getTracks());
        this.audio.selectTrack(0, false);
        this._renderViewport();
        this._toast('🎛️ Sesión "' + track.title + '" añadida');
      } catch (err) {
        this._toast(err.message);
      }
    }

    _submitCloudConfig(form) {
      const fd = new FormData(form);
      const url = fd.get('cloudUrl');
      const enabled = fd.get('cloudEnabled') === 'on';
      this.db.saveCloudConfig(url, enabled);
      this._renderInspector();
      this._toast(enabled && url ? 'Firebase REST configurado' : 'Modo local Room DB activo');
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

    _renderViewport() {
      this._updateTopMetadata();
      const vp = this.refs.viewport;
      if (!vp) return;

      if (this.osMode === 'home') {
        vp.innerHTML = this._tplOsHome();
        return;
      }
      if (this.osMode === 'lock') {
        vp.innerHTML = this._tplOsLock();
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

    _tplOsHome() {
      const c = getClockStrings();
      const st = this.audio.getState();
      const mediaHtml = st.playing && st.track
        ? `
          <div class="os-media-widget">
            <img src="soundazar-logo.png" alt="SoundAzar">
            <div class="os-media-info">
              <strong>${esc(st.track.title)}</strong>
              <span>● En segundo plano</span>
            </div>
            <div class="os-media-btns">
              <button type="button" data-action="audio-play" title="Pausar">${st.playing ? 'Ⅱ' : '▶'}</button>
              <button type="button" data-action="audio-next" title="Siguiente">⏭</button>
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
                <span class="os-icon-box soundazar-launcher"><img src="soundazar-logo.png" alt="SoundAzar"></span>
                <span style="color:#00e5e9">SoundAzar</span>
              </button>
              <button type="button" class="os-app-icon" data-action="os-dummy">
                <span class="os-icon-box">⚙️</span>
                <span>Ajustes</span>
              </button>
              <button type="button" class="os-app-icon" data-action="os-dummy">
                <span class="os-icon-box">📷</span>
                <span>Cámara</span>
              </button>
              <button type="button" class="os-app-icon" data-action="os-dummy">
                <span class="os-icon-box">🌐</span>
                <span>Chrome</span>
              </button>
            </div>
            <div class="os-search-pill">
              <span>🔍 Buscar en Pixel 8 Pro...</span>
              <span>🎤</span>
            </div>
          </div>
        </div>
      `;
    }

    _tplOsLock() {
      const c = getClockStrings();
      const st = this.audio.getState();
      const mediaHtml = st.playing && st.track
        ? `
          <div class="os-media-widget" style="width:100%;text-align:left">
            <img src="soundazar-logo.png" alt="SoundAzar">
            <div class="os-media-info">
              <strong>${esc(st.track.title)}</strong>
              <span>● Audio en segundo plano activo</span>
            </div>
            <div class="os-media-btns">
              <button type="button" data-action="audio-play">${st.playing ? 'Ⅱ' : '▶'}</button>
              <button type="button" data-action="audio-next">⏭</button>
            </div>
          </div>
        `
        : '<p style="font-size:11px;color:#64748b">Pantalla bloqueada · Pulsa Power o Desbloquear</p>';

      return `
        <div class="os-lock">
          <div>
            <div class="os-lock-badge">🔒 Android 15 · Lock Screen</div>
            <div class="os-clock-time" style="margin-top:12px" data-live-clock>${c.time}</div>
            <div class="os-clock-date" data-live-date>${esc(c.date)}</div>
          </div>
          ${mediaHtml}
          <button type="button" class="os-unlock-btn" data-action="unlock-screen">🔓 Desbloquear pantalla</button>
        </div>
      `;
    }

    _tplOsRecents() {
      const u = this.db.getCurrentUser();
      return `
        <div class="os-recents">
          <div style="font-size:11px;color:#94a3b8;font-weight:700">APPS RECIENTES</div>
          <div class="os-recent-card">
            <div class="os-recent-head">
              <img src="soundazar-logo.png" alt="SoundAzar">
              <span>SoundAzar · ${u ? '@' + esc(u.username) : 'Autenticación'}</span>
            </div>
            <div class="os-recent-preview">
              <img src="soundazar-welcome.jpg" alt="SoundAzar preview">
              <div style="display:flex;gap:8px;justify-content:center">
                <button type="button" class="sa-btn sa-btn-primary" data-action="resume-app">Abrir App</button>
                <button type="button" class="sa-btn sa-btn-danger" data-action="ide-stop">Cerrar</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    _tplSplash() {
      return `
        <div class="sa-splash">
          <img class="sa-splash-bg" src="soundazar-welcome.jpg" alt="">
          <div class="sa-splash-content">
            <img class="sa-splash-logo" src="soundazar-logo.png" alt="Icono SoundAzar">
            <h2>SOUND<span style="color:#00e5e9">AZAR</span></h2>
            <p>"Que el único límite sea tu ritmo"</p>
            <div class="sa-splash-bar"><div class="sa-splash-fill"></div></div>
            <small style="color:#94a3b8;font-size:10px">Conectando con SoundAzarRoomDB...</small>
          </div>
        </div>
      `;
    }

    _tplLogin() {
      return `
        <div class="sa-scroll">
          <div class="sa-auth-hero">
            <img class="sa-auth-banner" src="soundazar-welcome.jpg" alt="Bienvenida SoundAzar">
            <div class="sa-auth-overlay">
              <img src="soundazar-logo.png" alt="Logo SoundAzar">
              <div>
                <h3>SOUND<span style="color:#00e5e9">AZAR</span></h3>
                <p>Acceso de usuarios y administradores</p>
              </div>
            </div>
          </div>

          <form class="sa-form" data-form="login" novalidate>
            <div class="sa-alert" data-alert></div>

            <div class="sa-field">
              <label for="saLoginId">Usuario o correo electrónico</label>
              <input class="sa-input" id="saLoginId" name="identifier" type="text" placeholder="Ej: admin o carlos_music" autocomplete="username" required>
            </div>

            <div class="sa-field">
              <label for="saLoginPass">Contraseña</label>
              <div class="sa-pass-wrap">
                <input class="sa-input" id="saLoginPass" name="password" type="password" placeholder="••••••••" autocomplete="current-password" required>
                <button type="button" class="sa-pass-toggle" data-action="toggle-pass" aria-label="Mostrar contraseña">👁</button>
              </div>
            </div>

            <button type="submit" class="sa-btn sa-btn-primary">Iniciar Sesión</button>
            <button type="button" class="sa-btn sa-btn-ghost" data-action="goto-register">¿No tienes cuenta? Regístrate</button>
          </form>

          <details class="sa-quick-box">
            <summary>⚡ Cuentas de prueba (Admin / Creador / Oyente)</summary>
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
        </div>
      `;
    }

    _tplRegister() {
      return `
        <div class="sa-appbar">
          <div class="sa-appbar-brand">
            <button type="button" class="sa-icon-btn" data-action="goto-login">←</button>
            <div>
              <div class="sa-appbar-title">Crear cuenta</div>
              <span class="sa-appbar-sub">Registro SoundAzar</span>
            </div>
          </div>
          <img src="soundazar-logo.png" alt="Logo" style="width:28px;height:28px;border-radius:7px">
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
              <label for="regRole">Tipo de usuario</label>
              <select class="sa-select" id="regRole" name="role">
                <option value="user">🎵 Oyente (Usuario estándar)</option>
                <option value="creator">🎛️ Creador / DJ (Publica sesiones)</option>
              </select>
              <small style="font-size:9.5px;color:#8b9bb4">Por seguridad, el rol Administrador solo lo asigna otro Admin.</small>
            </div>

            <div class="sa-field">
              <label for="regPass">Contraseña (mín. 6 caracteres) *</label>
              <div class="sa-pass-wrap">
                <input class="sa-input" id="regPass" name="password" type="password" placeholder="Mínimo 6 caracteres" required>
                <button type="button" class="sa-pass-toggle" data-action="toggle-pass">👁</button>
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
            <img src="soundazar-logo.png" alt="SoundAzar">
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
            <span class="ico">🏠</span><span>Inicio</span>
          </button>
          <button type="button" class="sa-bnav-btn ${active === 'player' ? 'active' : ''}" data-action="goto-tab" data-target="player">
            <span class="ico">🎧</span><span>Player</span>
          </button>
          <button type="button" class="sa-bnav-btn ${active === 'profile' ? 'active' : ''}" data-action="goto-tab" data-target="profile">
            <span class="ico">👤</span><span>Perfil</span>
          </button>
          ${
            isAdmin
              ? `<button type="button" class="sa-bnav-btn admin-tab ${active === 'admin' ? 'active' : ''}" data-action="goto-tab" data-target="admin">
                  <span class="ico">🛡️</span><span>Admin</span>
                </button>`
              : ''
          }
        </nav>
      `;
    }

    _tplWelcome() {
      const user = this.db.getCurrentUser();
      if (!user) return this._tplLogin();
      const stats = this.db.getStats();
      const favCount = (user.favorites || []).length;

      const rolePanelCard =
        user.role === 'admin'
          ? `
            <button type="button" class="sa-action-tile admin-highlight" data-action="goto-tab" data-target="admin">
              <span class="sa-tile-ico" style="background:rgba(255,0,127,.2)">🛡️</span>
              <div>
                <strong>Panel de Administración</strong>
                <small>Ver los ${stats.totalUsers} usuarios registrados y eliminar cuentas</small>
              </div>
            </button>
          `
          : `
            <button type="button" class="sa-action-tile" data-action="try-admin-blocked" style="border-style:dashed;opacity:.85">
              <span class="sa-tile-ico" style="background:rgba(239,68,68,.15)">🔒</span>
              <div>
                <strong>Control de Roles (${esc(ROLE_LABELS[user.role])})</strong>
                <small>El panel Admin está restringido · Pulsa para comprobar bloqueo</small>
              </div>
            </button>
          `;

      return `
        ${this._tplAppBar('SOUNDAZAR', 'Pantalla de bienvenida')}
        <div class="sa-scroll">
          <div class="sa-welcome-card">
            <img class="sa-welcome-img" src="soundazar-welcome.jpg" alt="Imagen de bienvenida SoundAzar">
            <div class="sa-welcome-body">
              <div class="sa-welcome-top">
                <div class="sa-avatar-circle" style="background:${esc(user.avatarColor)}">${esc(initials(user.fullName))}</div>
                <div style="min-width:0">
                  <h3 class="sa-welcome-greeting">¡Bienvenido/a, @${esc(user.username)}!</h3>
                  <p class="sa-welcome-sub">${esc(user.fullName)} · ${esc(user.email)}</p>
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
            <div class="sa-kpi"><strong style="color:#00ff91">ONLINE</strong><span>Room DB</span></div>
          </div>

          <div class="sa-action-grid">
            <button type="button" class="sa-action-tile" data-action="goto-tab" data-target="player">
              <span class="sa-tile-ico">▶️</span>
              <div>
                <strong>Abrir Reproductor SoundAzar</strong>
                <small>Modos Chill, Gym, Study y audio en segundo plano</small>
              </div>
            </button>

            <button type="button" class="sa-action-tile" data-action="goto-tab" data-target="profile">
              <span class="sa-tile-ico" style="background:rgba(188,19,254,.2)">✏️</span>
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

    _tplPlayer() {
      const user = this.db.getCurrentUser();
      if (!user) return this._tplLogin();
      const tracks = this.db.getTracks();
      const st = this.audio.getState();
      const cur = st.track || tracks[0];
      const favs = user.favorites || [];
      const isFav = cur && favs.includes(cur.id);
      const canCreate = user.role === 'creator' || user.role === 'admin';

      const visibleTracks = tracks
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => (this.playerFilter === 'favs' ? favs.includes(t.id) : true));

      const trackListHtml = visibleTracks.length
        ? visibleTracks
            .map(({ t, i }) => {
              const active = cur && cur.id === t.id;
              const f = favs.includes(t.id);
              return `
                <div class="sa-track-item ${active ? 'active' : ''}" data-action="audio-select" data-idx="${i}">
                  <div style="min-width:0">
                    <strong>${active && st.playing ? '🔊 ' : ''}${esc(t.title)}</strong>
                    <small>${esc(t.sub)}</small>
                  </div>
                  <span style="color:${f ? '#facc15' : '#64748b'};font-size:13px">${f ? '★' : '☆'}</span>
                </div>
              `;
            })
            .join('')
        : '<p style="font-size:11px;color:#94a3b8;text-align:center;margin:10px 0">Aún no tienes pistas en favoritos. Pulsa ★ en el reproductor.</p>';

      const creatorBox = canCreate
        ? `
          <form class="sa-form" data-form="creator-track" style="margin-top:14px;padding:11px;border-radius:14px;background:rgba(0,229,233,.06);border:1px solid rgba(0,229,233,.25)">
            <div style="font-size:10.5px;font-weight:800;color:#00e5e9;font-family:Orbitron,sans-serif">🎛️ ESTUDIO CREADOR · NUEVA SESIÓN</div>
            <input class="sa-input" name="title" type="text" placeholder="Nombre de tu sesión o podcast" required>
            <div style="display:flex;gap:6px">
              <select class="sa-select" name="mode" style="flex:1">
                <option value="chill">Modo Chill</option>
                <option value="gym">Modo Gym</option>
                <option value="study">Modo Study</option>
              </select>
              <button type="submit" class="sa-btn sa-btn-primary" style="padding:8px 12px">Publicar</button>
            </div>
          </form>
        `
        : '';

      return `
        ${this._tplAppBar('REPRODUCTOR', 'ForegroundService · Web Audio')}
        <div class="sa-scroll">
          <div class="sa-mode-tabs">
            <button type="button" class="${cur && cur.mode === 'chill' ? 'active' : ''}" data-action="audio-mode" data-mode="chill">CHILL</button>
            <button type="button" class="${cur && cur.mode === 'gym' ? 'active' : ''}" data-action="audio-mode" data-mode="gym">GYM</button>
            <button type="button" class="${cur && cur.mode === 'study' ? 'active' : ''}" data-action="audio-mode" data-mode="study">STUDY</button>
          </div>

          <div class="sa-player-cover">
            <img class="cover-logo" src="soundazar-logo.png" alt="SoundAzar">
            <span class="sa-player-cat" data-player="cat">${esc(cur ? cur.category : 'SOUNDAZAR')}</span>
            <div class="sa-eq ${st.playing ? 'playing' : ''}" data-player="eq"><i></i><i></i><i></i><i></i><i></i><i></i></div>
          </div>

          <div class="sa-track-row">
            <div style="min-width:0">
              <strong data-player="title">${esc(cur ? cur.title : 'Sin pista')}</strong>
              <span data-player="sub">${esc(cur ? cur.sub : '')}</span>
            </div>
            <button type="button" class="sa-fav-btn ${isFav ? 'fav' : ''}" data-action="toggle-fav" data-track-id="${esc(cur ? cur.id : '')}" title="Guardar en favoritos">
              ${isFav ? '★' : '☆'}
            </button>
          </div>

          <div class="sa-progress-bar" data-player="bar">
            <div class="sa-progress-fill" data-player="fill" style="width:${Math.min(100, (st.elapsed / st.duration) * 100)}%"></div>
          </div>
          <div class="sa-times">
            <span data-player="elapsed">${formatTimeMMSS(st.elapsed)}</span>
            <span>0:30</span>
          </div>

          <div class="sa-controls">
            <button type="button" data-action="audio-prev" aria-label="Anterior">|◀</button>
            <button type="button" class="sa-play-btn" data-action="audio-play" data-player="playBtn" aria-label="Reproducir o pausar">${st.playing ? 'Ⅱ' : '▶'}</button>
            <button type="button" data-action="audio-next" aria-label="Siguiente">▶|</button>
          </div>

          <button type="button" class="sa-btn sa-btn-ghost" data-action="hw-power" style="width:100%;margin-bottom:12px">
            ⏻ Simular pantalla apagada (2º plano)
          </button>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span style="font-size:10px;font-weight:800;color:#94a3b8;font-family:Orbitron,sans-serif">BIBLIOTECA ROOM DB</span>
            <div style="display:flex;gap:5px">
              <button type="button" class="sa-chip ${this.playerFilter === 'all' ? 'active' : ''}" data-action="audio-filter" data-filter="all">Todas (${tracks.length})</button>
              <button type="button" class="sa-chip ${this.playerFilter === 'favs' ? 'active' : ''}" data-action="audio-filter" data-filter="favs">★ Favs (${favs.length})</button>
            </div>
          </div>
          <div class="sa-track-list">${trackListHtml}</div>
          ${creatorBox}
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

    _syncAudioUI() {
      const st = this.audio.getState();
      if (this.refs.sbAudio) {
        this.refs.sbAudio.classList.toggle('show', st.playing);
      }
      if (this.osMode === 'home' || this.osMode === 'lock') {
        this._renderViewport();
        return;
      }
      if (this.screen !== 'player') return;

      const t = st.track;
      const fill = this.container.querySelector('[data-player="fill"]');
      const elapsed = this.container.querySelector('[data-player="elapsed"]');
      const playBtn = this.container.querySelector('[data-player="playBtn"]');
      const eq = this.container.querySelector('[data-player="eq"]');
      const title = this.container.querySelector('[data-player="title"]');
      const sub = this.container.querySelector('[data-player="sub"]');
      const cat = this.container.querySelector('[data-player="cat"]');

      if (fill) fill.style.width = Math.min(100, (st.elapsed / st.duration) * 100) + '%';
      if (elapsed) elapsed.textContent = formatTimeMMSS(st.elapsed);
      if (playBtn) playBtn.textContent = st.playing ? 'Ⅱ' : '▶';
      if (eq) eq.classList.toggle('playing', st.playing);
      if (t) {
        if (title) title.textContent = t.title;
        if (sub) sub.textContent = t.sub;
        if (cat) cat.textContent = t.category;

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
          favBtn.textContent = isFav ? '★' : '☆';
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

      const roleField =
        user.role === 'admin'
          ? `<div class="sa-field">
               <label>Tipo de cuenta</label>
               <input class="sa-input" type="text" value="Administrador (gestionado por sistema)" disabled style="opacity:.7">
             </div>`
          : `<div class="sa-field">
               <label for="profRole">Tipo de usuario</label>
               <select class="sa-select" id="profRole" name="role">
                 <option value="user" ${user.role === 'user' ? 'selected' : ''}>🎵 Oyente (Estándar)</option>
                 <option value="creator" ${user.role === 'creator' ? 'selected' : ''}>🎛️ Creador / DJ</option>
               </select>
             </div>`;

      return `
        ${this._tplAppBar('MI PERFIL', 'Editar datos personales')}
        <div class="sa-scroll">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;padding:11px;border-radius:14px;background:rgba(15,23,42,.85);border:1px solid rgba(255,255,255,.1)">
            <div id="saProfileAvatarPreview" class="sa-avatar-circle" style="background:${esc(user.avatarColor)}">${esc(initials(user.fullName))}</div>
            <div style="min-width:0">
              <strong style="display:block;font-size:13px">@${esc(user.username)}</strong>
              <span style="font-size:10px;color:#94a3b8">Miembro desde ${esc(formatDate(user.createdAt))}</span>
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
                <button type="button" class="sa-pass-toggle" data-action="toggle-pass">👁</button>
              </div>
            </div>

            <button type="submit" class="sa-btn sa-btn-primary">Guardar cambios</button>
            <button type="button" class="sa-btn sa-btn-danger" data-action="logout">Cerrar sesión</button>
          </form>
        </div>
        ${this._tplBottomNav('profile')}
      `;
    }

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
      return `
        ${this._tplAppBar('PANEL ADMIN', 'Gestión de usuarios · ' + stats.totalUsers + ' registros')}
        <div class="sa-scroll">
          <div class="sa-kpi-row" style="grid-template-columns:repeat(4,1fr);gap:6px">
            <div class="sa-kpi"><strong>${stats.totalUsers}</strong><span>Total</span></div>
            <div class="sa-kpi"><strong style="color:#ff77bd">${stats.admins}</strong><span>Admins</span></div>
            <div class="sa-kpi"><strong style="color:#00e5e9">${stats.creators}</strong><span>DJ</span></div>
            <div class="sa-kpi"><strong style="color:#00ff91">${stats.listeners}</strong><span>Oyentes</span></div>
          </div>

          <input class="sa-input" type="search" data-input="admin-search" value="${esc(this.adminQuery)}" placeholder="🔍 Buscar por nombre, @usuario o email...">

          <div class="sa-filter-chips">
            <button type="button" class="sa-chip ${this.adminRoleFilter === 'all' ? 'active' : ''}" data-action="admin-filter" data-role="all">Todos</button>
            <button type="button" class="sa-chip ${this.adminRoleFilter === 'admin' ? 'active' : ''}" data-action="admin-filter" data-role="admin">Admins</button>
            <button type="button" class="sa-chip ${this.adminRoleFilter === 'creator' ? 'active' : ''}" data-action="admin-filter" data-role="creator">Creadores</button>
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
                <div class="sa-avatar-circle" style="width:36px;height:36px;font-size:12px;border-radius:11px;background:${esc(u.avatarColor)}">${esc(initials(u.fullName))}</div>
                <div class="sa-user-card-info">
                  <strong>${esc(u.fullName)} ${isMe ? '<span style="color:#00e5e9;font-size:9px">(TÚ)</span>' : ''}</strong>
                  <span>@${esc(u.username)} · ${esc(u.email)}</span>
                </div>
                <span class="sa-role-badge ${esc(u.role)}">${esc(u.role === 'creator' ? 'DJ' : u.role)}</span>
              </div>
              <div class="sa-user-card-meta">
                <div style="display:flex;align-items:center;gap:6px">
                  <select class="sa-mini-select" data-select="admin-role" data-uid="${esc(u.id)}" ${isMe ? 'disabled title="No puedes cambiar tu propio rol"' : ''}>
                    <option value="user" ${u.role === 'user' ? 'selected' : ''}>Oyente</option>
                    <option value="creator" ${u.role === 'creator' ? 'selected' : ''}>Creador/DJ</option>
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                  </select>
                  <span style="font-size:9.5px;color:#8b9bb4">${esc(formatDate(u.createdAt))}</span>
                </div>
                <button type="button" class="sa-del-btn" data-action="admin-delete" data-uid="${esc(u.id)}" data-uname="${esc(u.username)}" ${isMe ? 'disabled title="No puedes eliminar tu cuenta activa"' : ''}>
                  🗑️ Eliminar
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
      return `
        <div class="as-insp-card">
          <h4>📱 Emulador Android Studio <span style="color:#3ddc84;font-size:10px">ACTIVO</span></h4>
          <p>Interactúa con la app móvil SoundAzar exactamente como en el emulador <strong>Pixel 8 Pro (API 35)</strong> de Android Studio. Usa la barra lateral para <strong>Power (pantalla apagada)</strong>, <strong>Volumen</strong>, <strong>Home</strong> y <strong>Atrás</strong>.</p>
          <button type="button" class="as-ide-btn run" style="width:100%;justify-content:center" data-action="open-register-from-insp">
            ＋ Probar Registro de nuevo usuario
          </button>
        </div>

        <div class="as-insp-card">
          <h4>🔑 Cuentas precargadas (1 clic)</h4>
          <p>Pulsa <em>Usar</em> para rellenar el formulario de inicio de sesión dentro del móvil:</p>

          <div class="as-cred-row">
            <div>
              <strong style="color:#ff77bd">Administrador 1</strong> · <code>admin</code> / <code>admin123</code>
              <small>David Escudero · Ve y elimina usuarios</small>
            </div>
            <button type="button" class="as-ide-btn" data-action="quick-fill" data-user="admin" data-pass="admin123">Usar</button>
          </div>

          <div class="as-cred-row">
            <div>
              <strong style="color:#ff77bd">Administrador 2</strong> · <code>jose_admin</code> / <code>admin123</code>
              <small>José Andrés Tarrero · Rol Admin</small>
            </div>
            <button type="button" class="as-ide-btn" data-action="quick-fill" data-user="jose_admin" data-pass="admin123">Usar</button>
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

        <div class="as-insp-card">
          <h4>✅ Requisitos del PDF integrados</h4>
          <p style="margin-bottom:4px">• Icono, imagen de bienvenida y paleta SoundAzar</p>
          <p style="margin-bottom:4px">• Registro con datos propios + hash SHA-256</p>
          <p style="margin-bottom:4px">• Login + Pantalla de bienvenida con @usuario</p>
          <p style="margin-bottom:4px">• Edición de datos personales en Perfil</p>
          <p style="margin-bottom:4px">• Control de roles (Admin / Creador / Oyente)</p>
          <p style="margin-bottom:0">• Panel Admin: ver y eliminar usuarios en vivo</p>
        </div>
      `;
    }

    _tplInspectorDB() {
      const stats = this.db.getStats();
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

      const cc = this.db.cloudConfig;
      return `
        <div class="as-insp-card">
          <h4>🗄️ App Inspection · Room DB</h4>
          <p>Motor activo: <strong style="color:#3ddc84">${esc(stats.engine)}</strong><br>
          Tabla <code>users</code> (${stats.totalUsers} filas) · Tabla <code>tracks</code> (${stats.tracks} filas)</p>
          <div style="overflow-x:auto">
            <table class="as-db-table">
              <thead>
                <tr><th>Usuario</th><th>Rol</th><th>Modo</th><th>Favs</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div style="margin-top:10px;display:flex;justify-content:flex-end">
            <button type="button" class="as-ide-btn stop" data-action="reset-db">⟳ Restablecer BD inicial</button>
          </div>
        </div>

        <div class="as-insp-card">
          <h4>☁️ Conector Cloud (Firebase REST opcional)</h4>
          <p>Los datos ya se guardan en tiempo real en <strong>IndexedDB + LocalStorage</strong>. Si además quieres sincronizar con tu proyecto de Firebase Realtime Database, pega aquí su URL:</p>
          <form data-form="cloud-config" style="display:grid;gap:8px">
            <input class="sa-input" name="cloudUrl" type="url" value="${esc(cc.url)}" placeholder="https://tu-proyecto-default-rtdb.firebaseio.com">
            <label style="display:flex;align-items:center;gap:7px;font-size:11px;color:#cbd5e1">
              <input type="checkbox" name="cloudEnabled" ${cc.enabled ? 'checked' : ''}> Activar sincronización automática
            </label>
            <button type="submit" class="as-ide-btn run" style="justify-content:center">Guardar conexión</button>
          </form>
        </div>
      `;
    }

    _renderLogcat() {
      if (this.inspectorTab !== 'logcat' || !this.refs.inspectorBody) return;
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
