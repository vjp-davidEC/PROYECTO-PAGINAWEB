/* ==========================================================================
   audio.js — Motor de Audio Unificado de SoundAzar
   Gestiona 3 fuentes de sonido desde una sola interfaz:
   1) Pistas MP3 (subidas a Firebase en bloques o por URL directa) con HTML5 Audio.
   2) Flujos de solo audio de YouTube usando la YouTube IFrame Player API oculta.
   3) Pistas originales generadas en tiempo real con Web Audio API (Chill/Gym/Study).
   ========================================================================== */

(function (global) {
  'use strict';

  class SoundAzarAudioEngine {
    constructor() {
      // Web Audio synth state
      this.ctx = null;
      this.master = null;
      this.step = 0;
      this.timer = null;
      this.beatTimer = null;

      // HTML5 <audio> adjunto al DOM sin display:none (requisito de iOS WebKit para mantener audio al bloquear)
      this.htmlAudio = document.createElement('audio');
      this.htmlAudio.preload = 'auto';
      this.htmlAudio.playsInline = true;
      this.htmlAudio.setAttribute('playsinline', '');
      this.htmlAudio.setAttribute('webkit-playsinline', '');
      this.htmlAudio.style.cssText =
        'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0.001;pointer-events:none;';
      if (document.body) {
        document.body.appendChild(this.htmlAudio);
      } else {
        document.addEventListener('DOMContentLoaded', () => {
          if (document.body && !this.htmlAudio.parentNode) document.body.appendChild(this.htmlAudio);
        });
      }
      this._synthWavCache = {};
      this._coverBlobCache = {};
      this._lastMediaSessionKey = '';
      this._lastPosUpdateSec = -1;
      this._mobileUnlocked = false;
      this._bindHtmlAudioEvents();
      this._bindMobileUnlock();
      this._initMediaSession();

      // YouTube IFrame API state
      this.ytPlayer = null;
      this.ytReady = false;
      this.ytLoading = false;
      this.ytPollTimer = null;
      this.pendingYtVideoId = null;
      this.pendingYtAutoPlay = false;

      // Unified player state
      this.playing = false;
      this.volume = 0.7;
      this.tracks = [];
      this.idx = 0;
      this.elapsed = 0;
      this.duration = 30;
      this.errorMessage = '';
      this.listeners = [];
      this.errorListeners = [];
    }

    // Conecta los eventos del reproductor HTML5 <audio> (MP3 y pistas originales WAV para iPhone en bloqueo)
    _bindHtmlAudioEvents() {
      const usesHtmlAudio = (t) => t && (t.sourceType === 'mp3' || !t.sourceType || t.sourceType === 'synth');

      this.htmlAudio.addEventListener('timeupdate', () => {
        const t = this.getCurrentTrack();
        if (!usesHtmlAudio(t)) return;
        this.elapsed = Math.floor(this.htmlAudio.currentTime || 0);
        if (isFinite(this.htmlAudio.duration) && this.htmlAudio.duration > 0) {
          this.duration = Math.floor(this.htmlAudio.duration);
        }
        this._emit();
      });

      this.htmlAudio.addEventListener('loadedmetadata', () => {
        const t = this.getCurrentTrack();
        if (!usesHtmlAudio(t)) return;
        if (isFinite(this.htmlAudio.duration) && this.htmlAudio.duration > 0) {
          this.duration = Math.floor(this.htmlAudio.duration);
          this._emit();
        }
      });

      this.htmlAudio.addEventListener('ended', () => {
        const t = this.getCurrentTrack();
        if (!usesHtmlAudio(t)) return;
        this.next(true);
      });

      this.htmlAudio.addEventListener('pause', () => {
        const t = this.getCurrentTrack();
        if (this._switchingTrack || !usesHtmlAudio(t) || !this.playing) return;
        if (this.htmlAudio.ended) return;
        this.playing = false;
        this._emit();
      });

      this.htmlAudio.addEventListener('play', () => {
        const t = this.getCurrentTrack();
        if (!usesHtmlAudio(t)) return;
        if (!this.playing) {
          this.playing = true;
          this._emit();
        }
      });

      this.htmlAudio.addEventListener('error', () => {
        const t = this.getCurrentTrack();
        if (!usesHtmlAudio(t) || !this.playing) return;
        this.playing = false;
        this._emitError('No se pudo reproducir el audio. Verifica que el archivo o enlace sea válido.');
        this._emit();
      });
    }

    // Desbloquea AudioContext y HTML5 <audio> en el primer toque para iPhone (iOS Safari) y Android
    _bindMobileUnlock() {
      const unlockOnce = () => {
        this._unlockMobileAudio();
        global.removeEventListener('touchstart', unlockOnce, true);
        global.removeEventListener('pointerdown', unlockOnce, true);
        global.removeEventListener('click', unlockOnce, true);
      };
      global.addEventListener('touchstart', unlockOnce, { capture: true, passive: true });
      global.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });
      global.addEventListener('click', unlockOnce, { capture: true, passive: true });
    }

    // Ejecuta desbloqueo síncrono dentro del gesto del usuario para que los await posteriores suenen en iOS
    _unlockMobileAudio() {
      try {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (AC) {
          if (!this.ctx) {
            this.ctx = new AC();
            this.master = this.ctx.createGain();
            this.master.gain.value = this.volume;
            this.master.connect(this.ctx.destination);
          }
          if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          const silent = this.ctx.createBuffer(1, 1, 22050);
          const src = this.ctx.createBufferSource();
          src.buffer = silent;
          src.connect(this.ctx.destination);
          src.start(0);
        }
      } catch (_) {}

      if (!this._mobileUnlocked) {
        this._mobileUnlocked = true;
        try {
          if (!this.htmlAudio.src) {
            // WAV silencioso mínimo de 44 bytes para habilitar reproducción tras promesas en iOS Safari
            this.htmlAudio.src =
              'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
            const p = this.htmlAudio.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                if (!this.playing) this.htmlAudio.pause();
              }).catch(() => {});
            }
          }
        } catch (_) {}
      }
    }

    // Registra controles multimedia nativos en la pantalla de bloqueo de iPhone y Android
    _initMediaSession() {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.setActionHandler('play', () => this.play());
        navigator.mediaSession.setActionHandler('pause', () => this.pause());
        navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
        navigator.mediaSession.setActionHandler('nexttrack', () => this.next(true));
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details && typeof details.seekTime === 'number') this.seek(details.seekTime);
        });
      } catch (_) {}
    }

    // Convierte portada (relativa, https o data:image base64) a una URL válida para la pantalla de bloqueo de iOS
    _resolveArtworkForMediaSession(coverUrl) {
      const fallbackUrl = new URL('img/soundazar-logo.png', global.location.href).href;
      const raw = String(coverUrl || '').trim();
      if (!raw) {
        return [{ src: fallbackUrl, sizes: '290x290', type: 'image/png' }];
      }
      if (/^https?:\/\//i.test(raw)) {
        return [
          { src: raw, sizes: '480x360', type: 'image/jpeg' },
          { src: fallbackUrl, sizes: '290x290', type: 'image/png' }
        ];
      }
      if (raw.startsWith('data:image/')) {
        if (!this._coverBlobCache[raw]) {
          try {
            const parts = raw.split(',');
            const mimeMatch = parts[0].match(/data:(image\/[a-zA-Z0-9.+-]+);base64/i);
            const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
            const bin = atob(parts[1] || '');
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            this._coverBlobCache[raw] = {
              url: URL.createObjectURL(new Blob([bytes], { type: mime })),
              mime
            };
          } catch (_) {
            return [{ src: fallbackUrl, sizes: '290x290', type: 'image/png' }];
          }
        }
        const entry = this._coverBlobCache[raw];
        return [
          { src: entry.url, sizes: '320x320', type: entry.mime },
          { src: fallbackUrl, sizes: '290x290', type: 'image/png' }
        ];
      }
      try {
        const abs = new URL(raw, global.location.href).href;
        const type = abs.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
        return [{ src: abs, sizes: '320x320', type }];
      } catch (_) {
        return [{ src: fallbackUrl, sizes: '290x290', type: 'image/png' }];
      }
    }

    // Actualiza título, artista y portada en la pantalla de bloqueo real del móvil (solo cuando cambia de pista)
    _syncMediaSession(forceMeta = false) {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      const t = this.getCurrentTrack();
      if (!t) return;
      try {
        navigator.mediaSession.playbackState = this.playing ? 'playing' : 'paused';
        const metaKey = `${t.id}|${t.title}|${t.coverUrl || ''}`;
        if ((forceMeta || metaKey !== this._lastMediaSessionKey) && typeof global.MediaMetadata === 'function') {
          this._lastMediaSessionKey = metaKey;
          navigator.mediaSession.metadata = new global.MediaMetadata({
            title: t.title || 'SoundAzar',
            artist: (t.sub && t.sub.split('•')[0].trim()) || 'SoundAzar',
            album: t.category || 'SoundAzar',
            artwork: this._resolveArtworkForMediaSession(t.coverUrl)
          });
        }
        if (
          typeof navigator.mediaSession.setPositionState === 'function' &&
          this.duration > 0 &&
          this.elapsed !== this._lastPosUpdateSec
        ) {
          this._lastPosUpdateSec = this.elapsed;
          navigator.mediaSession.setPositionState({
            duration: this.duration,
            playbackRate: 1,
            position: Math.min(this.duration, Math.max(0, this.elapsed))
          });
        }
      } catch (_) {}
    }

    // Sintetiza una pista original SoundAzar en un WAV en memoria para que siga sonando con el iPhone bloqueado
    _getSynthWavUrl(track) {
      const key = track.id || track.mode || 'chill';
      if (this._synthWavCache[key]) return this._synthWavCache[key];

      const sampleRate = 22050;
      const durationSec = 30;
      const numSamples = sampleRate * durationSec;
      const notes = track.notes || [220, 261.63, 329.63, 392, 329.63, 261.63];
      const tempo = track.tempo || 80;
      const beatSec = 60 / tempo;
      const mode = track.mode || 'chill';

      const buffer = new ArrayBuffer(44 + numSamples * 2);
      const view = new DataView(buffer);
      const writeStr = (off, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + numSamples * 2, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, 1, true); // Mono
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, numSamples * 2, true);

      const tri = (ph) => 4 * Math.abs(ph - Math.floor(ph) - 0.5) - 1;
      const saw = (ph) => 2 * (ph - Math.floor(ph)) - 1;

      for (let i = 0; i < numSamples; i++) {
        const t = i / sampleRate;
        const step = Math.floor(t / beatSec);
        const localT = t - step * beatSec;
        const norm = localT / beatSec;
        const f = notes[step % notes.length];
        const attack = Math.min(1, localT / 0.03);
        const decay = Math.exp(-2.4 * norm);
        const env = attack * decay;

        let mix = 0;
        if (mode === 'gym') {
          const lead = saw(f * t) * 0.16 * env;
          const sub = Math.sin(2 * Math.PI * (f * 0.5) * t) * 0.18 * env;
          let kick = 0;
          if (step % 2 === 0 && localT < 0.16) {
            const kFreq = 135 * Math.exp(-18 * localT) + 42;
            kick = Math.sin(2 * Math.PI * kFreq * localT) * Math.exp(-14 * localT) * 0.36;
          }
          mix = lead + sub + kick;
        } else if (mode === 'study') {
          const keys = tri(f * t) * 0.18 * env;
          const third = Math.sin(2 * Math.PI * (f * 1.25) * t) * 0.07 * env;
          const fifth = Math.sin(2 * Math.PI * (f * 1.5) * t) * 0.05 * env;
          mix = keys + third + fifth;
        } else {
          const pad = Math.sin(2 * Math.PI * f * t) * 0.2 * Math.sin(Math.PI * norm);
          const sub = tri(f * 0.5 * t) * 0.11 * Math.sin(Math.PI * norm);
          const shimmer = Math.sin(2 * Math.PI * (f * 1.5) * t) * 0.04 * env;
          mix = pad + sub + shimmer;
        }

        // Suavizado al principio y final de los 30s
        const fade = Math.min(1, t / 0.15, (durationSec - t) / 0.3);
        const sample = Math.max(-0.92, Math.min(0.92, mix * fade));
        view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
      }

      const blob = new Blob([buffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      this._synthWavCache[key] = url;
      return url;
    }

    // Carga de forma diferida la API de YouTube IFrame en un contenedor oculto de solo audio
    _ensureYouTubeAPI() {
      if (this.ytReady && this.ytPlayer) return Promise.resolve(this.ytPlayer);

      return new Promise((resolve) => {
        const createPlayer = () => {
          if (this.ytPlayer) {
            if (this.ytReady) resolve(this.ytPlayer);
            return;
          }
          let host = document.getElementById('sa-yt-hidden-host');
          if (!host) {
            host = document.createElement('div');
            host.id = 'sa-yt-hidden-host';
            host.style.cssText =
              'position:fixed;width:200px;height:200px;right:0;bottom:0;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;';
            const inner = document.createElement('div');
            inner.id = 'sa-yt-player-frame';
            host.appendChild(inner);
            document.body.appendChild(host);
          }

          this.ytPlayer = new global.YT.Player('sa-yt-player-frame', {
            host: 'https://www.youtube-nocookie.com',
            height: '200',
            width: '200',
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              rel: 0,
              modestbranding: 1,
              iv_load_policy: 3,
              playsinline: 1,
              origin: global.location && global.location.origin && global.location.origin !== 'null'
                ? global.location.origin
                : undefined
            },
            events: {
              onReady: () => {
                this.ytReady = true;
                try {
                  this.ytPlayer.setVolume(Math.round(this.volume * 100));
                } catch (_) {}
                if (this.pendingYtVideoId) {
                  const vid = this.pendingYtVideoId;
                  const auto = this.pendingYtAutoPlay;
                  this.pendingYtVideoId = null;
                  if (auto) this.ytPlayer.loadVideoById(vid);
                  else this.ytPlayer.cueVideoById(vid);
                }
                resolve(this.ytPlayer);
              },
              onStateChange: (ev) => {
                const t = this.getCurrentTrack();
                if (!t || t.sourceType !== 'youtube') return;
                const YTState = global.YT ? global.YT.PlayerState : {};
                if (ev.data === YTState.PLAYING) {
                  this.playing = true;
                  this._startYtPoller();
                  this._emit();
                } else if (ev.data === YTState.PAUSED) {
                  this.playing = false;
                  this._stopYtPoller();
                  this._emit();
                } else if (ev.data === YTState.ENDED) {
                  this._stopYtPoller();
                  this.next(true);
                }
              },
              onError: (ev) => {
                this.playing = false;
                this._stopYtPoller();
                const code = ev && ev.data;
                if (code === 101 || code === 150) {
                  this._emitError('Este vídeo de YouTube bloquea reproducción externa. Prueba otro enlace.');
                } else {
                  this._emitError('No se pudo cargar el audio de YouTube (código ' + code + ').');
                }
                this._emit();
              }
            }
          });
        };

        if (global.YT && global.YT.Player) {
          createPlayer();
          return;
        }

        const prevCallback = global.onYouTubeIframeAPIReady;
        global.onYouTubeIframeAPIReady = () => {
          if (typeof prevCallback === 'function') {
            try { prevCallback(); } catch (_) {}
          }
          createPlayer();
        };

        if (!this.ytLoading) {
          this.ytLoading = true;
          const script = document.createElement('script');
          script.src = 'https://www.youtube.com/iframe_api';
          script.async = true;
          document.head.appendChild(script);
        }
      });
    }

    // Consulta cada 500 ms el segundo actual y la duración del vídeo de YouTube
    _startYtPoller() {
      this._stopYtPoller();
      this.ytPollTimer = setInterval(() => {
        if (!this.ytPlayer || !this.ytReady) return;
        try {
          const cur = this.ytPlayer.getCurrentTime();
          const dur = this.ytPlayer.getDuration();
          if (isFinite(cur)) this.elapsed = Math.floor(cur);
          if (isFinite(dur) && dur > 0) this.duration = Math.floor(dur);
          this._emit();
        } catch (_) {}
      }, 500);
    }

    _stopYtPoller() {
      clearInterval(this.ytPollTimer);
      this.ytPollTimer = null;
    }

    // Actualiza la lista de canciones manteniendo seleccionada la pista actual si sigue existiendo
    setTracks(tracks) {
      const currentId = this.tracks[this.idx] ? this.tracks[this.idx].id : null;
      this.tracks = Array.isArray(tracks) && tracks.length ? tracks.slice() : [];
      if (currentId) {
        const foundIdx = this.tracks.findIndex((t) => t.id === currentId);
        this.idx = foundIdx >= 0 ? foundIdx : 0;
      } else if (this.idx >= this.tracks.length) {
        this.idx = 0;
      }
      // Precarga en segundo plano las URLs de caché local de los MP3 para que cambien sin cortes con pantalla apagada
      this._prefetchMp3Cache();
      this._emit();
    }

    // Calienta la caché local de MP3 en segundo plano para evitar esperas async al cambiar de canción en iOS
    _prefetchMp3Cache() {
      if (!global.SoundAzarDB || !global.SoundAzarDB.getAudioBlobUrl) return;
      this.tracks
        .filter((t) => t && t.sourceType === 'mp3' && (t.localBlobKey || t.chunkCount > 0))
        .slice(0, 6)
        .forEach((t) => {
          global.SoundAzarDB.getAudioBlobUrl(t.localBlobKey || t.id, t).catch(() => {});
        });
    }

    // Destruye el iframe de YouTube al cambiar a MP3 o pista original para que iOS libere su portada y sesión
    _destroyYouTubePlayer() {
      this._stopYtPoller();
      this.pendingYtVideoId = null;
      this.pendingYtAutoPlay = false;
      if (this.ytPlayer) {
        try { this.ytPlayer.stopVideo(); } catch (_) {}
        try { this.ytPlayer.destroy(); } catch (_) {}
        this.ytPlayer = null;
      }
      this.ytReady = false;
      const host = document.getElementById('sa-yt-hidden-host');
      if (host && host.parentNode) {
        host.parentNode.removeChild(host);
      }
    }

    onUpdate(fn) {
      this.listeners.push(fn);
      return () => {
        this.listeners = this.listeners.filter((f) => f !== fn);
      };
    }

    onError(fn) {
      this.errorListeners.push(fn);
      return () => {
        this.errorListeners = this.errorListeners.filter((f) => f !== fn);
      };
    }

    _emitError(msg) {
      this.errorMessage = msg;
      this.errorListeners.forEach((fn) => {
        try { fn(msg); } catch (_) {}
      });
    }

    _emit() {
      this._syncMediaSession();
      const snapshot = this.getState();
      this.listeners.forEach((fn) => {
        try { fn(snapshot); } catch (_) {}
      });
    }

    getCurrentTrack() {
      return this.tracks[this.idx] || null;
    }

    getState() {
      return {
        playing: this.playing,
        volume: this.volume,
        idx: this.idx,
        elapsed: this.elapsed,
        duration: this.duration,
        track: this.getCurrentTrack()
      };
    }

    // Inicializa el contexto de Web Audio API para las pistas sintetizadas originales
    _ensureSynthAudio() {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return true;
    }

    // Ajusta el volumen (0 a 1) a la vez en MP3, Web Audio y YouTube
    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
      this.htmlAudio.volume = this.volume;
      if (this.master && this.ctx && this.playing) {
        this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
      }
      if (this.ytPlayer && this.ytReady) {
        try { this.ytPlayer.setVolume(Math.round(this.volume * 100)); } catch (_) {}
      }
      this._emit();
      return this.volume;
    }

    adjustVolume(delta) {
      return this.setVolume(Math.round((this.volume + delta) * 10) / 10);
    }

    _tone(freq, duration, when, type = 'sine', volume = 0.12, attack = 0.025) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, when);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), when + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      osc.connect(env);
      env.connect(this.master);
      osc.start(when);
      osc.stop(when + duration + 0.03);
    }

    _noiseKick(when, duration = 0.13, volume = 0.11) {
      const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      src.buffer = buffer;
      filter.type = 'lowpass';
      filter.frequency.value = 150;
      env.gain.setValueAtTime(volume, when);
      env.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.master);
      src.start(when);
      src.stop(when + duration);
    }

    // Genera el ritmo y acordes de cada compás según el modo (chill, gym o study)
    _scheduleBeat() {
      const t = this.getCurrentTrack();
      if (!this.playing || !this.ctx || !t || (t.sourceType && t.sourceType !== 'synth')) return;
      const now = this.ctx.currentTime;
      const notes = t.notes || [220, 261.63, 329.63];
      const beat = 60 / (t.tempo || 80);
      const n = this.step % notes.length;

      if (t.mode === 'chill') {
        this._tone(notes[n], beat * 1.65, now, 'sine', 0.085, 0.12);
        if (n === 0 || n === 3) this._tone(notes[n] / 2, beat * 1.7, now, 'triangle', 0.045, 0.08);
      } else if (t.mode === 'gym') {
        if (this.step % 2 === 0) this._noiseKick(now, 0.16, 0.13);
        this._tone(notes[n], beat * 0.72, now, 'sawtooth', 0.055, 0.008);
        if (this.step % 4 === 2) this._tone(220, beat * 0.18, now, 'square', 0.025, 0.005);
      } else {
        this._tone(notes[n], beat * 1.75, now, 'triangle', 0.07, 0.035);
        if (n === 0 || n === 4) {
          this._tone(notes[n] * 1.25, beat * 1.5, now, 'sine', 0.026, 0.06);
          this._tone(notes[n] * 1.5, beat * 1.4, now, 'sine', 0.018, 0.06);
        }
      }
      this.step++;
    }

    // Detiene los motores que no se vayan a usar (sin pausar <audio> innecesariamente en cambios continuos)
    _stopAllBackends(keepHtmlAudio = false) {
      clearInterval(this.timer);
      clearInterval(this.beatTimer);
      this._stopYtPoller();
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
      }
      if (!keepHtmlAudio) {
        try { this.htmlAudio.pause(); } catch (_) {}
      }
      if (this.ytPlayer && this.ytReady) {
        try { this.ytPlayer.pauseVideo(); } catch (_) {}
      }
    }

    // Reproduce la pista activa eligiendo automáticamente el motor (MP3, YouTube o Synth)
    async play() {
      const t = this.getCurrentTrack();
      if (!t) return false;
      this.errorMessage = '';
      this._unlockMobileAudio();

      // 1. MP3 Track (Local file Blob or Direct MP3 URL)
      if (t.sourceType === 'mp3') {
        // Destruye el iframe de YouTube para que iOS libere la portada antigua y deje el control a <audio>
        this._destroyYouTubePlayer();
        this._stopAllBackends(true);
        const cacheKey = t.localBlobKey || t.id;
        let srcUrl =
          (global.SoundAzarDB && global.SoundAzarDB.blobUrlCache && global.SoundAzarDB.blobUrlCache[cacheKey]) ||
          t.audioUrl ||
          '';
        if (!srcUrl && (t.localBlobKey || t.chunkCount > 0) && global.SoundAzarDB && global.SoundAzarDB.getAudioBlobUrl) {
          const blobUrl = await global.SoundAzarDB.getAudioBlobUrl(cacheKey, t);
          if (blobUrl) srcUrl = blobUrl;
        }
        if (!srcUrl) {
          this._emitError('El archivo MP3 local no está disponible en este navegador.');
          return false;
        }
        this._switchingTrack = true;
        if (this.htmlAudio.dataset.trackId !== t.id || this.htmlAudio.src !== srcUrl) {
          this.htmlAudio.src = srcUrl;
          this.htmlAudio.dataset.trackId = t.id;
          this.elapsed = 0;
        }
        this.htmlAudio.volume = this.volume;
        try {
          await this.htmlAudio.play();
          this._switchingTrack = false;
          this.playing = true;
          this._syncMediaSession(true);
          this._emit();
          return true;
        } catch (err) {
          this._switchingTrack = false;
          this.playing = false;
          this._emitError('Pulsa de nuevo para reproducir el audio MP3.');
          this._emit();
          return false;
        }
      }

      // 2. YouTube Track
      if (t.sourceType === 'youtube' && t.youtubeId) {
        this._stopAllBackends(false);
        this.playing = true;
        this._syncMediaSession(true);
        this._emit();

        if (!this.ytReady || !this.ytPlayer) {
          this.pendingYtVideoId = t.youtubeId;
          this.pendingYtAutoPlay = true;
          this._ensureYouTubeAPI();
          return true;
        }

        try {
          const currentData = this.ytPlayer.getVideoData ? this.ytPlayer.getVideoData() : null;
          if (currentData && currentData.video_id === t.youtubeId && this.elapsed > 0) {
            this.ytPlayer.playVideo();
          } else {
            this.elapsed = 0;
            this.ytPlayer.loadVideoById(t.youtubeId);
          }
          this.ytPlayer.setVolume(Math.round(this.volume * 100));
          this._startYtPoller();
          return true;
        } catch (_) {
          this._emitError('Error iniciando YouTube Player.');
          this.playing = false;
          this._emit();
          return false;
        }
      }

      // 3. Original Synth Track (reproducida como WAV en <audio> para funcionar con pantalla bloqueada en iPhone/Android)
      this._destroyYouTubePlayer();
      this._stopAllBackends(true);
      this._switchingTrack = true;
      try {
        const wavUrl = this._getSynthWavUrl(t);
        if (this.htmlAudio.dataset.trackId !== t.id || this.htmlAudio.src !== wavUrl) {
          this.htmlAudio.src = wavUrl;
          this.htmlAudio.dataset.trackId = t.id;
          this.elapsed = 0;
        }
        this.duration = 30;
        this.htmlAudio.volume = this.volume;
        await this.htmlAudio.play();
        this._switchingTrack = false;
        this.playing = true;
        this._syncMediaSession(true);
        this._emit();
        return true;
      } catch (_) {
        this._switchingTrack = false;
        // Respaldo Web Audio API si el navegador bloqueó <audio>
        if (!this._ensureSynthAudio()) return false;
        this.duration = 30;
        this.playing = true;
        this.step = 0;
        if (this.master && this.ctx) {
          this.master.gain.cancelScheduledValues(this.ctx.currentTime);
          this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
        }
        this._scheduleBeat();
        this.beatTimer = setInterval(
          () => this._scheduleBeat(),
          Math.round(60000 / ((t && t.tempo) || 80))
        );
        this.timer = setInterval(() => {
          this.elapsed++;
          if (this.elapsed >= this.duration) {
            this.next(true);
            return;
          }
          this._emit();
        }, 1000);
        this._emit();
        return true;
      }
    }

    // Pausa la reproducción activa y notifica a la interfaz
    pause() {
      this.playing = false;
      this._stopAllBackends();
      this._emit();
    }

    togglePlay() {
      if (this.playing) this.pause();
      else this.play();
    }

    // Cambia a la pista indicada sin cortar la sesión de audio de iOS si ya estaba sonando
    selectTrack(index, autoPlay = false) {
      if (!this.tracks.length) return;
      const shouldPlay = autoPlay || this.playing;
      this.idx = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
      this.elapsed = 0;
      const t = this.getCurrentTrack();
      this.duration = t && (!t.sourceType || t.sourceType === 'synth') ? 30 : 0;
      if (shouldPlay) {
        this.play();
      } else {
        this._stopAllBackends(false);
        this.playing = false;
        this._syncMediaSession(true);
        this._emit();
      }
    }

    // Salta a la primera canción del modo elegido (chill, gym o study)
    selectMode(mode) {
      const i = this.tracks.findIndex((t) => t.mode === mode);
      if (i >= 0) this.selectTrack(i, this.playing);
    }

    next(autoPlay = false) {
      this.selectTrack(this.idx + 1, autoPlay);
    }

    prev() {
      this.selectTrack(this.idx - 1, this.playing);
    }

    // Adelanta o retrocede la reproducción al segundo exacto (barra de progreso)
    seek(seconds) {
      const t = this.getCurrentTrack();
      const maxDur = this.duration > 0 ? this.duration : 30;
      const targetSec = Math.max(0, Math.min(maxDur, Math.round(seconds)));
      this.elapsed = targetSec;

      if (t && (t.sourceType === 'mp3' || !t.sourceType || t.sourceType === 'synth')) {
        try { this.htmlAudio.currentTime = targetSec; } catch (_) {}
      } else if (t && t.sourceType === 'youtube' && this.ytPlayer && this.ytReady) {
        try { this.ytPlayer.seekTo(targetSec, true); } catch (_) {}
      }
      this._emit();
    }
  }

  global.SoundAzarAudio = new SoundAzarAudioEngine();
})(window);
