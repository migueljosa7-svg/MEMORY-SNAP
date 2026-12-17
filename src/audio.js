/*
 * src/audio.js - SoundEngine usando Web Audio API
 * 100% puro, sin dependencias externas
*/

/**
 * Clase SoundEngine - sintetizador de audio en tiempo de ejecución
 * Usa la Web Audio API para generar sonidos de calidad
*/
class SoundEngine {
  constructor() {
    this.context = null;
    this.masterGain = null;
    this.muted = false;
    this.soundCount = 0;
  }

  /** Inicializar el contexto de audio */
  init() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.context = new AudioContext();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = 1.0;
      this.masterGain.connect(this.context.destination);
    } catch (e) {
      console.warn('Web Audio API no soportada en este navegador');
      this.context = null;
    }
  }

  /** Alternar mute/desmute */
  toggleMute() {
    if (!this.context) return;
    this.muted = !this.muted;
    // Visual feedback could be added here
  }

  /** Sonido suave al voltear una carta */
  flip() {
    if (!this.context || this.muted) return;
    try {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = 'sine';
      osc.frequency.value = 440; // La4
      gain.gain.value = 0.1;
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      osc.stop(this.context.currentTime + 0.1);
    } catch (e) { /* silencioso */ }
  }

  /** Acorde agradable al acertar pareja */
  match() {
    if (!this.context || this.muted) return;
    try {
      // Arpegio mayor simple
      const notes = [330, 392, 440]; // La3, Do4, Si3
      notes.forEach((freq, i) => {
        setTimeout(() => {
          if (!this.context) return;
          const osc = this.context.createOscillator();
          const gain = this.context.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          gain.gain.value = 0.15;
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start();
          osc.stop(this.context.currentTime + 0.3);
        }, i * 100);
      });
    } catch (e) { /* silencioso */ }
  }

  /** Chasquido/crujido seco y golpe contundente al cortar o sufrir castigo */
  snapCut() {
    if (!this.context || this.muted) return;
    try {
      // Ruido blanco filtrado tipo chasquido
      const noise = this.context.createWhiteNoise ? this.context.createWhiteNoise() : this._createNoiseBuffer();
      const gain = this.context.createGain();
        const osc = this.context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 2000;
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      osc.stop(this.context.currentTime + 0.05);

      // Envelope de chasquido
      const cutGain = this.context.createGain();
      cutGain.gain.value = 1.0;
      cutGain.gain.exponentialRampToValueAtTime(0.01, this.context.currentTime + 0.1);
      noise.connect(cutGain);
      cutGain.connect(this.masterGain);

      setTimeout(() => { if (cutGain) cutGain.disconnect(); }, 150);
    } catch (e) { /* silencioso */ }
  }

  /** Sonido de nivel completado (victoria) */
  win() {
    if (!this.context || this.muted) return;
    try {
      // Secuencia de celebración
      const frequencies = [392, 523, 659, 784, 1047]; // Do4, Mi4, Sol5, Do6, Do7
      frequencies.forEach((freq, i) => {
        setTimeout(() => {
          if (!this.context) return;
          const osc = this.context.createOscillator();
          const gain = this.context.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.value = 0.12;
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start();
          osc.stop(this.context.currentTime + 0.2);
        }, i * 150);
      });
      // Final con un arpegio ascendente
      setTimeout(() => {
        if (!this.context) return;
        const osc = this.context.createOscillator();
        const gain = this.context.createGain();
        osc.type = 'sine';
        osc.frequency.value = 523;
        gain.gain.value = 0.1;
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();
        osc.stop(this.context.currentTime + 0.5);
        // Glissando rápido
        gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + 0.5);
      }, 600);
    } catch (e) { /* silencioso */ }
  }

  /** Helper - crear buffer de ruido simple */
  _createNoiseBuffer() {
    if (!this.context) return null;
    const buffer = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < output.length; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    // Filtrado tipo pasa-altos para chasquido
    const filter = this.context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1000;
    return { buffer, filter };
  }
}

export { SoundEngine };