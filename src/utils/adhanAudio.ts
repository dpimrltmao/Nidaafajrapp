import type { AdhanPhrase, MuezzinId, RingBehavior } from '../types/fajr';

export interface MuezzinProfile {
  id: MuezzinId;
  name: string;
  maqam: string;
  origin: string;
  audioUrl: string;
  phraseStarts?: readonly number[];
  sourceUrl: string;
  credit: string;
  license: string;
  licenseUrl: string;
  edits?: string;
}

export const MUEZZIN_PROFILES: Record<MuezzinId, MuezzinProfile> = {
  malmo: {
    id: 'malmo',
    name: 'Malmö Mosque',
    maqam: 'Fajr Adhan',
    origin: 'Islamic Center Malmö',
    audioUrl: '/audio/malmo.mp3',
    phraseStarts: [0, 30.9, 72.4, 112.6, 151.1, 188.2, 197.1, 209.5, 222.9],
    sourceUrl: 'https://commons.wikimedia.org/?curid=69511708',
    credit: 'Islamic Center Malmö, 19 August 2012',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    edits: 'Audio excerpt, level adjusted and converted to MP3.',
  },
  bodufolhudhoo: {
    id: 'bodufolhudhoo',
    name: 'Bodufolhudhoo',
    maqam: 'Fajr Adhan',
    origin: 'Maldives',
    audioUrl: '/audio/bodufolhudhoo.mp3',
    sourceUrl: 'https://freesound.org/people/jrosin/sounds/861625/',
    credit: 'Field recording by jrosin',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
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

  gentle = false;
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

    onPhrase?.(profile.phraseStarts ? 0 : -1);

    const targetVol = this.getTargetAdhanVolume();
    if (this.gentle && !this.muted) {
      audio.volume = 0.08;
      const steps = 20;
      const stepMs = 4000 / steps;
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
      if (!profile.phraseStarts || !audio.duration || !Number.isFinite(audio.duration)) return;
      onPhrase?.(profile.phraseStarts.filter(start => start <= audio.currentTime).length - 1);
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
