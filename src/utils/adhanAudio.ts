import type { AdhanPhrase, MuezzinId, RingBehavior } from '../types/fajr';

export interface MuezzinProfile {
  id: MuezzinId;
  name: string;
  maqam: string;
  origin: string;
  audioUrl: string;
  fadeInSeconds?: number;
}

export const MUEZZIN_PROFILES: Record<MuezzinId, MuezzinProfile> = {
  makkah: {
    id: 'makkah',
    name: 'Makkah Al-Haram Style',
    maqam: 'Full Adhan Recitation',
    origin: 'Resonant & Commanding',
    audioUrl: '/audio/adhan-makkah.mp3',
  },
  madinah: {
    id: 'madinah',
    name: 'Madinah Al-Nabawi Style',
    maqam: 'Full Adhan Recitation',
    origin: 'Warm & Contemplative',
    audioUrl: '/audio/adhan-madinah.mp3',
  },
  alaqsa: {
    id: 'alaqsa',
    name: 'Traditional Fajr Adhan',
    maqam: 'Includes As-salatu khayrun minan-nawm',
    origin: 'Dawn Recitation',
    audioUrl: '/audio/adhan-fajr.mp3',
  },
  dawn_chime: {
    id: 'dawn_chime',
    name: 'Gentle Dawn Fade-In',
    maqam: 'Fajr Adhan · Soft Start',
    origin: 'Gradual Volume Wake',
    audioUrl: '/audio/adhan-fajr.mp3',
    fadeInSeconds: 4,
  },
};

/**
 * Full Fajr Adhan phrase sequence including the dawn-specific Takbir &
 * "As-salatu khayrun minan-nawm" ("Prayer is better than sleep").
 */
export const FAJR_ADHAN_PHRASES: AdhanPhrase[] = [
  {
    arabic: 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ',
    transliteration: 'Allāhu Akbar, Allāhu Akbar',
    english: 'God is the Greatest, God is the Greatest',
    durationMs: 14000,
    notes: [],
  },
  {
    arabic: 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ',
    transliteration: 'Ash-hadu an lā ilāha illā Allāh',
    english: 'I bear witness that there is no deity worthy of worship except God',
    durationMs: 16000,
    notes: [],
  },
  {
    arabic: 'أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ',
    transliteration: 'Ash-hadu anna Muḥammadan Rasūlullāh',
    english: 'I bear witness that Muhammad is the Messenger of God',
    durationMs: 16000,
    notes: [],
  },
  {
    arabic: 'حَيَّ عَلَى الصَّلَاةِ',
    transliteration: 'Ḥayya ʿalaṣ-ṣalāh',
    english: 'Hasten to prayer',
    durationMs: 16000,
    notes: [],
  },
  {
    arabic: 'حَيَّ عَلَى الْفَلَاحِ',
    transliteration: 'Ḥayya ʿalal-falāḥ',
    english: 'Hasten to success',
    durationMs: 16000,
    notes: [],
  },
  {
    arabic: 'الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ',
    transliteration: 'Aṣ-ṣalātu khayrun minan-nawm',
    english: 'Prayer is better than sleep',
    durationMs: 16000,
    notes: [],
  },
  {
    arabic: 'الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ',
    transliteration: 'Aṣ-ṣalātu khayrun minan-nawm',
    english: 'Prayer is better than sleep',
    durationMs: 16000,
    notes: [],
  },
  {
    arabic: 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ',
    transliteration: 'Allāhu Akbar, Allāhu Akbar',
    english: 'God is the Greatest, God is the Greatest',
    durationMs: 14000,
    notes: [],
  },
  {
    arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ',
    transliteration: 'Lā ilāha illā Allāh',
    english: 'There is no deity worthy of worship except God',
    durationMs: 16000,
    notes: [],
  },
];

class AdhanAudioEngine {
  private ctx: AudioContext | null = null;
  private ringMasterGain: GainNode | null = null;
  private ringTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private activeOscillators: OscillatorNode[] = [];

  private adhanAudioEl: HTMLAudioElement | null = null;
  private primedAudioEl: HTMLAudioElement | null = null;
  private primedMuezzin: MuezzinId | null = null;
  private fadeTimer: number | null = null;

  private muted = false;
  private speakerphone = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
      this.ringMasterGain = this.ctx.createGain();
      this.ringMasterGain.gain.value = this.muted ? 0 : 0.35;
      this.ringMasterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getTargetAdhanVolume(): number {
    if (this.muted) return 0;
    return this.speakerphone ? 1.0 : 0.4;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ringMasterGain && this.ctx) {
      this.ringMasterGain.gain.setTargetAtTime(
        muted ? 0 : 0.35,
        this.ctx.currentTime,
        0.04
      );
    }
    if (this.adhanAudioEl) {
      this.adhanAudioEl.muted = muted;
      this.adhanAudioEl.volume = this.getTargetAdhanVolume();
    }
  }

  setSpeakerphone(speaker: boolean): void {
    this.speakerphone = speaker;
    if (this.adhanAudioEl) {
      this.adhanAudioEl.volume = this.getTargetAdhanVolume();
    }
  }

  /**
   * Generates a realistic dual-tone telephone ring burst (440 Hz + 480 Hz with
   * 20 Hz amplitude modulation) — unmistakable as an incoming phone call rather
   * than musical chimes.
   */
  private playTelephoneRingBurst(): void {
    const ctx = this.ensureContext();
    const master = this.ringMasterGain;
    if (!ctx || !master) return;

    const now = ctx.currentTime + 0.02;
    const duration = 1.65;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const ringEnv = ctx.createGain();
    const bandpass = ctx.createBiquadFilter();

    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(440, now);
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(480, now);

    // 20 Hz ring warble modulation
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(20, now);
    lfoGain.gain.setValueAtTime(0.28, now);

    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1100, now);
    bandpass.Q.setValueAtTime(0.7, now);

    ringEnv.gain.setValueAtTime(0.0001, now);
    ringEnv.gain.linearRampToValueAtTime(0.45, now + 0.04);
    ringEnv.gain.setValueAtTime(0.45, now + duration - 0.06);
    ringEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    lfo.connect(lfoGain);
    lfoGain.connect(ringEnv.gain);

    oscA.connect(bandpass);
    oscB.connect(bandpass);
    bandpass.connect(ringEnv);
    ringEnv.connect(master);

    oscA.start(now);
    oscB.start(now);
    lfo.start(now);

    oscA.stop(now + duration + 0.03);
    oscB.stop(now + duration + 0.03);
    lfo.stop(now + duration + 0.03);

    this.activeOscillators.push(oscA, oscB, lfo);
    this.activeNodes.push(lfoGain, ringEnv, bandpass);
  }

  startRinging(
    ringBehavior: RingBehavior,
    muezzin: MuezzinId,
    onPhrase?: (idx: number) => void
  ): void {
    this.stop();

    if (ringBehavior === 'direct_adhan') {
      this.startAdhan(muezzin, onPhrase);
      return;
    }

    this.playTelephoneRingBurst();
    this.ringTimer = window.setInterval(() => {
      this.playTelephoneRingBurst();
    }, 3600);
  }

  clearPrimed(): void {
    if (this.primedAudioEl) {
      try {
        this.primedAudioEl.pause();
        this.primedAudioEl.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.primedAudioEl = null;
      this.primedMuezzin = null;
    }
  }

  /**
   * Unlocks audio playback synchronously during a user click so a delayed trigger
   * (such as Fast-Fajr 10s test mode) is not blocked by browser autoplay policy.
   */
  primeForDelayedStart(muezzin: MuezzinId): void {
    this.ensureContext();
    this.clearPrimed();
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

    const profile = MUEZZIN_PROFILES[muezzin];
    const audio = new Audio(profile.audioUrl);
    audio.preload = 'auto';
    audio.muted = true;
    audio.volume = 0;
    this.primedAudioEl = audio;
    this.primedMuezzin = muezzin;

    audio
      .play()
      .then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = this.muted;
      })
      .catch(() => {
        // Fallback will create a fresh Audio element on playback
      });
  }

  startAdhan(
    muezzin: MuezzinId,
    onPhrase?: (phraseIndex: number) => void,
    onComplete?: () => void
  ): void {
    this.stop();
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

    const profile = MUEZZIN_PROFILES[muezzin];
    let audio: HTMLAudioElement;
    if (this.primedAudioEl && this.primedMuezzin === muezzin) {
      audio = this.primedAudioEl;
      this.primedAudioEl = null;
      this.primedMuezzin = null;
      audio.currentTime = 0;
    } else {
      this.clearPrimed();
      audio = new Audio(profile.audioUrl);
      audio.preload = 'auto';
    }
    audio.muted = this.muted;
    this.adhanAudioEl = audio;

    onPhrase?.(0);

    const targetVol = this.getTargetAdhanVolume();
    if (profile.fadeInSeconds && profile.fadeInSeconds > 0 && !this.muted) {
      audio.volume = 0.08;
      const steps = 20;
      const stepMs = (profile.fadeInSeconds * 1000) / steps;
      let step = 0;
      this.fadeTimer = window.setInterval(() => {
        step += 1;
        if (!this.adhanAudioEl) return;
        const nextVol = Math.min(
          this.getTargetAdhanVolume(),
          0.08 + ((this.getTargetAdhanVolume() - 0.08) * step) / steps
        );
        this.adhanAudioEl.volume = nextVol;
        if (step >= steps && this.fadeTimer !== null) {
          window.clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
      }, stepMs);
    } else {
      audio.volume = targetVol;
    }

    audio.addEventListener('timeupdate', () => {
      if (!audio.duration || !Number.isFinite(audio.duration)) return;
      const progress = Math.min(0.999, Math.max(0, audio.currentTime / audio.duration));
      const idx = Math.floor(progress * FAJR_ADHAN_PHRASES.length);
      onPhrase?.(idx);
    });

    audio.addEventListener('ended', () => {
      onComplete?.();
    });

    audio.play().catch(() => {
      // Ignore autoplay blocks if triggered without user gesture
    });
  }

  stop(): void {
    if (this.ringTimer !== null) {
      window.clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.activeOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    });
    this.activeOscillators = [];
    this.activeNodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // Already disconnected
      }
    });
    this.activeNodes = [];

    if (this.adhanAudioEl) {
      try {
        this.adhanAudioEl.pause();
        this.adhanAudioEl.currentTime = 0;
        this.adhanAudioEl.src = '';
      } catch {
        // Ignore teardown errors
      }
      this.adhanAudioEl = null;
    }
  }
}

export const adhanAudio = new AdhanAudioEngine();
