/**
 * Plays the zone loops with the browser's own synthesizer (WebAudio): no audio file is
 * downloaded and the loop never has a seam. Notes are scheduled a little ahead of time,
 * as WebAudio expects, and a change of zone fades one loop into the next.
 *
 * To sound like music rather than bare test tones: the lead doubles its voice slightly
 * apart and sends an echo, every note opens with a brighter filter that settles, the
 * chords can be struck short through a light overdrive, the drums have a punchy kick
 * with a click and a snare with a body, and a compressor glues it all together.
 */
import {
	type DrumKit,
	fightTempo,
	midiToFrequency,
	noteToMidi,
	STEPS_PER_BAR,
	STEPS_PER_LOOP,
	type ThemeId,
	type ThemeTrack,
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
/** How much of the lead goes into the echo, and how much of the echo comes back each time. */
const ECHO_SEND = 0.22;
const ECHO_FEEDBACK = 0.3;

/** Length of an eighth note: the loop's own tempo, or its faster fight tempo. */
const stepSecondsOf = (bpm: number, fight: boolean) => 60 / (fight ? fightTempo(bpm) : bpm) / 2;

type Prepared = {
	theme: ZoneTheme;
	melody: Map<number, { midi: number; length: number }>;
	bass: Map<number, { midi: number; length: number }>;
	chords: number[][];
	rhythm?: boolean[];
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
		melody: byStep(theme.melody.steps),
		bass: byStep(theme.bass.steps),
		chords: theme.pad.chords.map(chord => chord.map(note => noteToMidi(note)!)),
		rhythm: theme.pad.rhythm ? trackSteps(theme.pad.rhythm).map(token => token === 'x') : undefined,
		drums: trackSteps(theme.drums.steps)
	};
	prepared.set(id, result);
	return result;
}

type ToneShape = {
	cutoff: number;
	attack: number;
	release: number;
	/** Cents between the two voices; 0 for one voice. */
	detune?: number;
	/** How much brighter the filter opens at the start of the note. */
	bite?: number;
	drive?: boolean;
	echo?: boolean;
};

export class ZoneMusicEngine {
	private readonly master: GainNode;
	private readonly echoIn: GainNode;
	private readonly echoDelay: DelayNode;
	private noise?: AudioBuffer;
	private driveCurve?: Float32Array<ArrayBuffer>;
	private current?: { id: ThemeId; out: GainNode; fight: boolean };
	private step = 0;
	private nextTime = 0;
	private timer?: ReturnType<typeof setInterval>;

	constructor(
		private readonly ctx: BaseAudioContext,
		destination: AudioNode = ctx.destination
	) {
		const glue = ctx.createDynamicsCompressor();
		glue.threshold.value = -18;
		glue.knee.value = 12;
		glue.ratio.value = 4;
		glue.attack.value = 0.005;
		glue.release.value = 0.2;
		glue.connect(destination);
		this.master = ctx.createGain();
		this.master.gain.value = MASTER_LEVEL;
		this.master.connect(glue);

		// The echo: a dotted eighth later, a little darker every time it comes back.
		this.echoIn = ctx.createGain();
		this.echoIn.gain.value = ECHO_SEND;
		this.echoDelay = ctx.createDelay(2);
		this.echoDelay.delayTime.value = 0.35;
		const darker = ctx.createBiquadFilter();
		darker.type = 'lowpass';
		darker.frequency.value = 2400;
		const feedback = ctx.createGain();
		feedback.gain.value = ECHO_FEEDBACK;
		this.echoIn.connect(this.echoDelay).connect(darker).connect(this.master);
		darker.connect(feedback).connect(this.echoDelay);
	}

	get themeId(): ThemeId | undefined {
		return this.current?.id;
	}

	/** 0 to 1. */
	setVolume(volume: number): void {
		const level = Math.min(1, Math.max(0, volume)) * MASTER_LEVEL;
		this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
	}

	get inFight(): boolean {
		return this.current?.fight ?? false;
	}

	/**
	 * Starts a loop, or fades the current one into it. With `fight` the same loop goes on
	 * faster and with a steady beat: entering or leaving a fight never restarts the music.
	 */
	play(id: ThemeId, fight = false): void {
		if (this.current?.id === id) {
			this.current.fight = fight;
			return;
		}
		const now = this.ctx.currentTime;
		const out = this.ctx.createGain();
		out.gain.setValueAtTime(0, now);
		out.gain.linearRampToValueAtTime(1, now + FADE_S);
		out.connect(this.master);
		this.fadeOut(now);
		this.current = { id, out, fight };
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
	render(id: ThemeId, start: number, loops = 1, fight = false): number {
		const theme = prepare(id);
		const stepSeconds = stepSecondsOf(theme.theme.bpm, fight);
		const out = this.ctx.createGain();
		out.connect(this.master);
		for (let step = 0; step < STEPS_PER_LOOP * loops; step++)
			this.scheduleStep(theme, step % STEPS_PER_LOOP, start + step * stepSeconds, out, stepSeconds, fight);
		return start + STEPS_PER_LOOP * loops * stepSeconds;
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
			// Read on every step, so that a fight speeds up the very next note.
			const stepSeconds = stepSecondsOf(theme.theme.bpm, current.fight);
			this.scheduleStep(theme, this.step, this.nextTime, current.out, stepSeconds, current.fight);
			this.step = (this.step + 1) % STEPS_PER_LOOP;
			this.nextTime += stepSeconds;
		}
	}

	private scheduleStep(
		p: Prepared,
		step: number,
		beat: number,
		out: AudioNode,
		stepSeconds: number,
		fight: boolean
	): void {
		const { theme } = p;
		// The echo follows the tempo: a dotted eighth.
		if (step === 0) this.echoDelay.delayTime.setTargetAtTime(stepSeconds * 1.5, beat, 0.05);
		// Swing: the off-beat eighths come a little late, for a lilt or a gallop.
		const time = step % 2 === 1 ? beat + theme.swing * stepSeconds : beat;
		const melody = p.melody.get(step);
		if (melody) this.trackTone(out, theme.melody, melody, time, stepSeconds, 0.012, 0.15, 1.8);
		const bass = p.bass.get(step);
		if (bass) this.trackTone(out, theme.bass, bass, time, stepSeconds, 0.006, 0.06, 3);

		const bar = Math.floor(step / STEPS_PER_BAR);
		const chord = p.chords[bar]!;
		const { pad } = theme;
		const shape = { cutoff: 2200, detune: 8, drive: pad.drive, bite: 1.6 };
		if (pad.arp) {
			// The chord's notes one after the other, an octave up, like chiming bells.
			const midi = chord[step % chord.length]! + 12;
			this.tone(out, pad.wave, midi, time, stepSeconds * 0.9, pad.volume, {
				...shape,
				detune: 0,
				attack: 0.004,
				release: 0.25,
				echo: true
			});
		} else if (p.rhythm) {
			// Struck short, on the theme's rhythm.
			if (p.rhythm[step % STEPS_PER_BAR])
				for (const midi of chord)
					this.tone(out, pad.wave, midi, time, stepSeconds * 0.8, pad.volume, {
						...shape,
						attack: 0.004,
						release: 0.06
					});
		} else if (step % STEPS_PER_BAR === 0) {
			for (const midi of chord)
				this.tone(out, pad.wave, midi, time, STEPS_PER_BAR * stepSeconds, pad.volume, {
					...shape,
					attack: 0.3,
					release: 0.5,
					bite: 1
				});
		}

		const hit = p.drums[step] ?? '.';
		const v = theme.drums.volume;
		if (v > 0) this.drums(out, theme.drums.kit, hit, time, v, step === 0 && theme.drums.crash);
		if (fight) {
			// A steady fight beat over the zone's own drums: a kick on every beat, a snare
			// on the off-beats, even in zones whose drums are lighter.
			const drive = 0.4;
			if (step % 2 === 0 && !hit.includes('k')) this.kick(out, time, drive);
			if (step % 4 === 2 && !hit.includes('s')) this.snare(out, time, drive * 0.7);
		}
	}

	/** One step of a zone's drums, in the sound of its kit. */
	private drums(out: AudioNode, kit: DrumKit, hit: string, time: number, v: number, crash: boolean): void {
		if (crash && kit !== 'tribal') this.crash(out, time, v * (kit === 'rock' ? 0.5 : 0.3));
		const kick = hit.includes('k');
		const snare = hit.includes('s');
		const hat = hit.includes('h');
		const tom = hit.includes('t');
		switch (kit) {
			case 'rock':
				if (kick) this.kick(out, time, v);
				if (tom) this.tom(out, time, v * 0.7);
				if (snare) this.snare(out, time, v);
				// The hat stays short and not too bright, so that the loop never gets shrill.
				if (hat) this.hiss(out, time, 0.03, 7500, 'highpass', v * 0.16);
				break;
			case 'tribal':
				// Deep drums: low toms for the snare, a wooden shaker for the hat.
				if (kick) this.drop(out, time, 120, 55, 0.3, v);
				if (tom) this.tom(out, time, v * 0.8);
				if (snare) this.drop(out, time, 160, 90, 0.25, v * 0.8);
				if (hat) this.hiss(out, time, 0.05, 4200, 'bandpass', v * 0.25);
				break;
			case 'light':
				// A soft kick, a rim click and a shaker: it moves without pushing.
				if (kick) this.drop(out, time, 140, 50, 0.16, v * 0.75);
				if (tom) this.tom(out, time, v * 0.5);
				if (snare) this.hiss(out, time, 0.045, 3200, 'bandpass', v * 0.55);
				if (hat) this.hiss(out, time, 0.06, 6000, 'bandpass', v * 0.14);
				break;
			case 'electro':
				// A tight machine kit: short kick, clap and ticking hats.
				if (kick) this.drop(out, time, 200, 45, 0.14, v);
				if (tom) this.tom(out, time, v * 0.6);
				if (snare) for (const delay of [0, 0.012, 0.024]) this.hiss(out, time + delay, 0.09, 1500, 'bandpass', v * 0.4);
				if (hat) this.hiss(out, time, 0.018, 9000, 'highpass', v * 0.2);
				break;
		}
	}

	private trackTone(
		out: AudioNode,
		track: ThemeTrack,
		note: { midi: number; length: number },
		time: number,
		stepSeconds: number,
		attack: number,
		release: number,
		bite: number
	): void {
		this.tone(out, track.wave, note.midi, time, note.length * stepSeconds * track.gate, track.volume, {
			cutoff: track.cutoff,
			attack,
			release,
			detune: track.detune,
			echo: track.echo,
			bite
		});
	}

	private tone(
		out: AudioNode,
		wave: Wave,
		midi: number,
		start: number,
		length: number,
		volume: number,
		shape: ToneShape
	): void {
		const ctx = this.ctx;
		const frequency = midiToFrequency(midi);
		const detune = shape.detune ?? 0;
		const voices = detune > 0 ? [-detune / 2, detune / 2] : [0];
		const stop = start + length + shape.release + 0.05;

		const filter = ctx.createBiquadFilter();
		filter.type = 'lowpass';
		filter.Q.value = 1.2;
		// The note opens brighter and settles: a pluck rather than a flat beep.
		const bite = shape.bite ?? 1;
		filter.frequency.setValueAtTime(shape.cutoff * bite, start);
		filter.frequency.setTargetAtTime(shape.cutoff, start + shape.attack, 0.08);

		const gain = ctx.createGain();
		const peak = (volume * 0.5) / Math.sqrt(voices.length);
		gain.gain.setValueAtTime(0, start);
		gain.gain.linearRampToValueAtTime(peak, start + shape.attack);
		gain.gain.setTargetAtTime(peak * 0.65, start + shape.attack, Math.max(0.05, length * 0.35));
		gain.gain.setValueAtTime(peak * 0.65, start + length);
		gain.gain.linearRampToValueAtTime(0, start + length + shape.release);

		let into: AudioNode = filter;
		if (shape.drive) {
			const shaper = ctx.createWaveShaper();
			shaper.curve = this.overdrive();
			shaper.connect(filter);
			into = shaper;
		}
		for (const cents of voices) {
			const osc = ctx.createOscillator();
			osc.type = wave;
			osc.frequency.setValueAtTime(frequency, start);
			osc.detune.value = cents;
			osc.connect(into);
			osc.start(start);
			osc.stop(stop);
		}
		filter.connect(gain).connect(out);
		if (shape.echo) gain.connect(this.echoIn);
	}

	/** A punchy kick: a sine that drops fast, with a short click on top. */
	private kick(out: AudioNode, start: number, volume: number): void {
		this.drop(out, start, 170, 42, 0.2, volume);
		this.hiss(out, start, 0.012, 3000, 'highpass', volume * 0.35);
	}

	/** A snare with a body: a short tone under a burst of noise. */
	private snare(out: AudioNode, start: number, volume: number): void {
		this.drop(out, start, 230, 170, 0.08, volume * 0.35);
		this.hiss(out, start, 0.16, 1900, 'bandpass', volume * 0.55);
		this.hiss(out, start, 0.06, 6000, 'highpass', volume * 0.2);
	}

	private tom(out: AudioNode, start: number, volume: number): void {
		this.drop(out, start, 210, 105, 0.22, volume);
	}

	/** A cymbal at the start of the loop, soft and short so that it marks the turn without hissing. */
	private crash(out: AudioNode, start: number, volume: number): void {
		this.hiss(out, start, 1.1, 5200, 'highpass', volume * 0.35);
	}

	/** Kick and tom: a sine whose pitch drops. */
	private drop(out: AudioNode, start: number, from: number, to: number, length: number, volume: number): void {
		const osc = this.ctx.createOscillator();
		osc.frequency.setValueAtTime(from, start);
		osc.frequency.exponentialRampToValueAtTime(to, start + length);
		const gain = this.ctx.createGain();
		gain.gain.setValueAtTime(volume * 0.9, start);
		gain.gain.exponentialRampToValueAtTime(0.001, start + length);
		osc.connect(gain).connect(out);
		osc.start(start);
		osc.stop(start + length + 0.02);
	}

	/** Snare, hat and cymbal: filtered noise. */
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

	/** A soft overdrive curve, for the gritty chords. */
	private overdrive(): Float32Array<ArrayBuffer> {
		if (this.driveCurve) return this.driveCurve;
		const curve = new Float32Array(1024);
		for (let i = 0; i < curve.length; i++) {
			const x = (i / (curve.length - 1)) * 2 - 1;
			curve[i] = Math.tanh(x * 3) / Math.tanh(3);
		}
		this.driveCurve = curve;
		return curve;
	}

	private noiseBuffer(): AudioBuffer {
		if (this.noise) return this.noise;
		// Long enough for the cymbal.
		const length = Math.floor(this.ctx.sampleRate * 1.5);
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
