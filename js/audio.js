/* ==========================================================================
   SoundAzar — Web Audio Synthesizer Engine (ForegroundService Simulation)
   Generates original live audio for Chill, Gym, Study modes with volume control.
   ========================================================================== */

(function (global) {
  'use strict';

  class SoundAzarAudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.playing = false;
      this.volume = 0.65;
      this.tracks = [];
      this.idx = 0;
      this.elapsed = 0;
      this.duration = 30;
      this.step = 0;
      this.timer = null;
      this.beatTimer = null;
      this.listeners = [];
    }

    setTracks(tracks) {
      const currentId = this.tracks[this.idx] ? this.tracks[this.idx].id : null;
      this.tracks = Array.isArray(tracks) && tracks.length ? tracks.slice() : [];
      if (currentId) {
        const foundIdx = this.tracks.findIndex((t) => t.id === currentId);
        this.idx = foundIdx >= 0 ? foundIdx : 0;
      } else if (this.idx >= this.tracks.length) {
        this.idx = 0;
      }
      this._emit();
    }

    onUpdate(fn) {
      this.listeners.push(fn);
      return () => {
        this.listeners = this.listeners.filter((f) => f !== fn);
      };
    }

    _emit() {
      const snapshot = this.getState();
      this.listeners.forEach((fn) => {
        try {
          fn(snapshot);
        } catch (_) {}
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

    _ensureAudio() {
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

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
      if (this.master && this.ctx && this.playing) {
        this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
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

    _scheduleBeat() {
      const t = this.getCurrentTrack();
      if (!this.playing || !this.ctx || !t) return;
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

    play() {
      if (!this.tracks.length) return false;
      if (!this._ensureAudio()) return false;
      this.playing = true;
      this.step = 0;
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
      }
      const t = this.getCurrentTrack();
      this._scheduleBeat();
      clearInterval(this.beatTimer);
      clearInterval(this.timer);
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

    pause() {
      this.playing = false;
      clearInterval(this.timer);
      clearInterval(this.beatTimer);
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.035);
      }
      this._emit();
    }

    togglePlay() {
      if (this.playing) {
        this.pause();
      } else {
        this.play();
      }
    }

    selectTrack(index, autoPlay = false) {
      if (!this.tracks.length) return;
      const wasPlaying = this.playing;
      this.pause();
      this.idx = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
      this.elapsed = 0;
      if (autoPlay || wasPlaying) {
        this.play();
      } else {
        this._emit();
      }
    }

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

    seek(seconds) {
      this.elapsed = Math.max(0, Math.min(this.duration, Math.round(seconds)));
      this._emit();
    }
  }

  global.SoundAzarAudio = new SoundAzarAudioEngine();
})(window);
