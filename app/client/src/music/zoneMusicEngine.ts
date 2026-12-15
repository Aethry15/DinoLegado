/**
 * Plays the zone loops with the browser's own synthesizer (WebAudio): no audio file is
 * downloaded and the loop never has a seam. Notes are scheduled a little ahead of time,
 * as WebAudio expects, and a change of zone fades one loop into the next.
 */
import {
	midiToFrequency,
	noteToMidi,
	STEPS_PER_LOOP,
	type ThemeId,
	trackNotes,
	trackSteps,
	type Wave,
	ZONE_THEMES,
	type ZoneTheme
} from './zoneMusicThemes.js';

const LOOKAHEAD_S = 0.15;
const TICK_MS = 25;
const FADE_S = 1.5;
/** Overall level: the music stays behind the game. */
const MASTER_LEVEL = 0.5;

type Prepared = {
	theme: ZoneTheme;
	stepSeconds: number;
	melody: Map<number, { midi: number; length: number }>;
	bass: Map<number, { midi: number; length: number }>;
	chords: number[][];
	drums: string[];
};

const prepared = new Map<ThemeId, Prepared>();

function prepare(id: ThemeId): Prepared {
	const cached = prepared.get(id);
	if (cached) return cached;
	const theme = ZONE_THEMES[id];
	const byStep = (steps: string) => new Map(trackNotes(steps).map(note => [note.step, note]));
	const result: Prepared = {
		theme,
		stepSeconds: 60 / theme.bpm / 2,
		melody: byStep(theme.melody.steps),
		bass: byStep(theme.bass.steps),
		chords: theme.pad.chords.map(chord => chord.map(note => noteToMidi(note)!)),
		drums: trackSteps(theme.drums.steps)
	};
	prepared.set(id, result);
	return result;
}

export class ZoneMusicEngine {
	private readonly master: GainNode;
	private noise?: AudioBuffer;
	private current?: { id: ThemeId; out: GainNode };
	private step = 0;
	private nextTime = 0;
	private timer?: ReturnType<typeof setInterval>;

	constructor(
		private readonly ctx: BaseAudioContext,
		destination: AudioNode = ctx.destination
	) {
		this.master = ctx.createGain();
		this.master.gain.value = MASTER_LEVEL;
		this.master.connect(destination);
	}

	get themeId(): ThemeId | undefined {
		return this.current?.id;
	}

	/** 0 to 1. */
	setVolume(volume: number): void {
		const level = Math.min(1, Math.max(0, volume)) * MASTER_LEVEL;
		this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
	}

	/** Starts a loop, or fades the current one into it. */
	play(id: ThemeId): void {
		if (this.current?.id === id) return;
		const now = this.ctx.currentTime;
		const out = this.ctx.createGain();
		out.gain.setValueAtTime(0, now);
		out.gain.linearRampToValueAtTime(1, now + FADE_S);
		out.connect(this.master);
		this.fadeOut(now);
		this.current = { id, out };
		this.step = 0;
		this.nextTime = now + 0.05;
		this.timer ??= setInterval(() => this.tick(), TICK_MS);
		this.tick();
	}

	stop(): void {
		this.fadeOut(this.ctx.currentTime);
		this.current = undefined;
		if (this.timer) clearInterval(this.timer);
		this.timer = undefined;
	}

	/** Schedules `loops` whole loops from `start` at once (used to record a loop offline). */
	render(id: ThemeId, start: number, loops = 1): number {
		const theme = prepare(id);
		const out = this.ctx.createGain();
		out.connect(this.master);
		for (let step = 0; step < STEPS_PER_LOOP * loops; step++)
			this.scheduleStep(theme, step % STEPS_PER_LOOP, start + step * theme.stepSeconds, out);
		return start + STEPS_PER_LOOP * loops * theme.stepSeconds;
	}

	private fadeOut(now: number): void {
		const old = this.current?.out;
		if (!old) return;
		old.gain.cancelScheduledValues(now);
		old.gain.setValueAtTime(old.gain.value, now);
		old.gain.linearRampToValueAtTime(0, now + FADE_S);
		setTimeout(() => old.disconnect(), (FADE_S + 0.5) * 1000);
	}

	private tick(): void {
		const current = this.current;
		if (!current) return;
		const theme = prepare(current.id);
		while (this.nextTime < this.ctx.currentTime + LOOKAHEAD_S) {
			this.scheduleStep(theme, this.step, this.nextTime, current.out);
			this.step = (this.step + 1) % STEPS_PER_LOOP;
			this.nextTime += theme.stepSeconds;
		}
	}

	private scheduleStep(p: Prepared, step: number, time: number, out: AudioNode): void {
		const { theme, stepSeconds } = p;
		const melody = p.melody.get(step);
		if (melody)
			this.tone(out, theme.melody.wave, melody.midi, time, melody.length * stepSeconds * 0.92, theme.melody.volume, {
				cutoff: theme.melody.cutoff,
				attack: 0.012,
				release: 0.12
			});
		const bass = p.bass.get(step);
		if (bass)
			this.tone(out, theme.bass.wave, bass.midi, time, bass.length * stepSeconds * 0.9, theme.bass.volume, {
				cutoff: theme.bass.cutoff,
				attack: 0.01,
				release: 0.08
			});
		if (step % 8 === 0) {
			const chord = p.chords[step / 8]!;
			for (const midi of chord)
				this.tone(out, theme.pad.wave, midi, time, 8 * stepSeconds, theme.pad.volume, {
					cutoff: 1800,
					attack: 0.35,
					release: 0.45
				});
		}
		const hit = p.drums[step] ?? '.';
		if (theme.drums.volume > 0 && hit !== '.') {
			const v = theme.drums.volume;
			if (hit.includes('k')) this.drop(out, time, 150, 45, 0.16, v);
			if (hit.includes('t')) this.drop(out, time, 220, 120, 0.22, v * 0.6);
			if (hit.includes('s')) this.hiss(out, time, 0.12, 1800, 'bandpass', v * 0.5);
			// The hat stays soft and not too bright, so that the loop never gets shrill.
			if (hit.includes('h')) this.hiss(out, time, 0.035, 5000, 'highpass', v * 0.15);
		}
	}

	private tone(
		out: AudioNode,
		wave: Wave,
		midi: number,
		start: number,
		length: number,
		volume: number,
		shape: { cutoff: number; attack: number; release: number }
	): void {
		const ctx = this.ctx;
		const osc = ctx.createOscillator();
		osc.type = wave;
		osc.frequency.setValueAtTime(midiToFrequency(midi), start);
		const filter = ctx.createBiquadFilter();
		filter.type = 'lowpass';
		filter.frequency.value = shape.cutoff;
		const gain = ctx.createGain();
		const peak = volume * 0.5;
		gain.gain.setValueAtTime(0, start);
		gain.gain.linearRampToValueAtTime(peak, start + shape.attack);
		gain.gain.setTargetAtTime(peak * 0.6, start + shape.attack, Math.max(0.05, length * 0.4));
		gain.gain.setValueAtTime(peak * 0.6, start + length);
		gain.gain.linearRampToValueAtTime(0, start + length + shape.release);
		osc.connect(filter).connect(gain).connect(out);
		osc.start(start);
		osc.stop(start + length + shape.release + 0.05);
	}

	/** Kick and tom: a sine whose pitch drops. */
	private drop(out: AudioNode, start: number, from: number, to: number, length: number, volume: number): void {
		const osc = this.ctx.createOscillator();
		osc.frequency.setValueAtTime(from, start);
		osc.frequency.exponentialRampToValueAtTime(to, start + length);
		const gain = this.ctx.createGain();
		gain.gain.setValueAtTime(volume * 0.8, start);
		gain.gain.exponentialRampToValueAtTime(0.001, start + length);
		osc.connect(gain).connect(out);
		osc.start(start);
		osc.stop(start + length + 0.02);
	}

	/** Snare and hat: filtered noise. */
	private hiss(
		out: AudioNode,
		start: number,
		length: number,
		frequency: number,
		type: BiquadFilterType,
		volume: number
	): void {
		const source = this.ctx.createBufferSource();
		source.buffer = this.noiseBuffer();
		const filter = this.ctx.createBiquadFilter();
		filter.type = type;
		filter.frequency.value = frequency;
		const gain = this.ctx.createGain();
		gain.gain.setValueAtTime(volume, start);
		gain.gain.exponentialRampToValueAtTime(0.001, start + length);
		source.connect(filter).connect(gain).connect(out);
		source.start(start);
		source.stop(start + length + 0.02);
	}

	private noiseBuffer(): AudioBuffer {
		if (this.noise) return this.noise;
		const length = Math.floor(this.ctx.sampleRate * 0.5);
		const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
		const data = buffer.getChannelData(0);
		let seed = 12345;
		for (let i = 0; i < length; i++) {
			// Fixed pseudo-random noise: the same hiss every time.
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			data[i] = (seed / 0x7fffffff) * 2 - 1;
		}
		this.noise = buffer;
		return buffer;
	}
}
