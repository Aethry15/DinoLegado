/**
 * Background loops of DinoLegado, one per zone of the world map. They are original
 * compositions written for DinoLegado (not taken from any game): eight bars of adventure
 * music that repeat without a seam, the second half answering the first so that the loop
 * does not sound like the same four bars over and over.
 *
 * Every track has 64 steps of an eighth note (eight bars of 4/4), separated by spaces;
 * `|` only marks the bars. A note is written as in `C4` or `F#5`, `-` holds the previous
 * note one more step and `.` is a rest. Drums use `k` kick, `s` snare, `h` hat, `t` tom,
 * and may be combined (`kh`).
 *
 * The bass and the chords follow a progression of one chord per bar: the bass is built
 * from its roots with one of a few driving patterns, and the chords are struck in a
 * rhythm (`x` strikes, `.` rests) or held through the bar.
 */
import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';

export type ThemeId =
	| 'dinoland'
	| 'dinowest'
	| 'jungle'
	| 'iles'
	| 'jazz'
	| 'volcano'
	| 'steppe'
	| 'nimbao'
	| 'monisl'
	| 'caush'
	| 'darkworld'
	| 'fight'
	| 'dungeon';

export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth';

export type ThemeTrack = {
	wave: Wave;
	volume: number;
	cutoff: number;
	steps: string;
	/** Two voices this many cents apart, for a fuller sound. 0: a single voice. */
	detune: number;
	/** An echo a dotted eighth later. */
	echo: boolean;
	/** Share of each note's length that sounds: short for plucked or struck sounds, long for sung ones. */
	gate: number;
};

/**
 * How a zone's drums sound: `rock` a full kit, `tribal` toms and a shaker instead of the snare
 * and hat, `light` a soft kick with a rim click and a shaker, `electro` a tight machine kit.
 */
export type DrumKit = 'rock' | 'tribal' | 'light' | 'electro';

export type ZoneTheme = {
	bpm: number;
	/** 0 to 0.33: how late the off-beat eighths come, for a lilting or galloping feel. */
	swing: number;
	melody: ThemeTrack;
	bass: ThemeTrack;
	/**
	 * One chord per bar. `rhythm` (8 steps of `x` and `.`) strikes them short, on the beat;
	 * `arp` plays their notes one after the other on every eighth, up high; otherwise they are
	 * held through the bar. `drive` gives them a gritty, guitar-like edge.
	 */
	pad: { wave: Wave; volume: number; chords: string[][]; rhythm?: string; arp: boolean; drive: boolean };
	/** `crash` marks the start of every loop with a cymbal. */
	drums: { volume: number; steps: string; crash: boolean; kit: DrumKit };
};

export const BARS_PER_LOOP = 8;
export const STEPS_PER_BAR = 8;
export const STEPS_PER_LOOP = BARS_PER_LOOP * STEPS_PER_BAR;

/** In a fight the zone's loop goes on about a third faster, never above 165 bpm. */
export const fightTempo = (bpm: number) => Math.min(Math.round(bpm * 1.35), Math.max(bpm, 165));

const NOTE_OFFSETS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** MIDI number of a note such as `C4` (60) or `F#5`; undefined for anything else. */
export function noteToMidi(note: string): number | undefined {
	const match = /^([A-G])(#?)(-?\d)$/u.exec(note);
	if (!match) return undefined;
	return (Number(match[3]) + 1) * 12 + NOTE_OFFSETS[match[1]!]! + (match[2] ? 1 : 0);
}

const midiToNote = (midi: number) => `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

export const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * The notes of a chord written as `C`, `Am`, `F#m`, `Bdim` or `E5` (a power chord: root,
 * fifth and octave), from the root in the third octave.
 */
export function chordNotes(name: string): string[] {
	const match = /^([A-G]#?)(m|dim|5)?$/u.exec(name);
	if (!match) throw new Error(`Unknown chord ${name}`);
	const root = noteToMidi(`${match[1]}3`)!;
	const intervals = { m: [0, 3, 7], dim: [0, 3, 6], 5: [0, 7, 12] }[match[2] ?? ''] ?? [0, 4, 7];
	return intervals.map(interval => midiToNote(root + interval));
}

/**
 * Bass patterns over a bar, from the chord's root: `R` root, `O` its octave, `F` its fifth,
 * `-` hold, `.` rest.
 */
export const BASS_STYLES = {
	/** Straight driving eighths with an octave jump. */
	drive: 'R R O R R R F R',
	/** The rider's gallop. */
	gallop: 'R . R R R . R R',
	/** Heavy palm-muted chugs. */
	chug: 'R R . R R R . R',
	/** A rolling line up and down. */
	roll: 'R . F . O . F .',
	/** Drums' partner: hits between the beats. */
	tribal: 'R . R . F . R R',
	/** A marching step. */
	march: 'R . R R F . R .',
	/** A slow, tense pulse. */
	pulse: 'R . . R . . R .'
} as const;
export type BassStyle = keyof typeof BASS_STYLES;

/** The bass line of a progression: each bar's pattern on its chord's root, low but clear (E1 to D#2). */
export function bassLine(progression: string[], style: BassStyle): string {
	return progression
		.map(chord => {
			const rootName = /^([A-G]#?)/u.exec(chord)![1]!;
			let root = noteToMidi(`${rootName}1`)!;
			if (root < noteToMidi('E1')!) root += 12;
			return BASS_STYLES[style]
				.split(' ')
				.map(token =>
					token === 'R'
						? midiToNote(root)
						: token === 'O'
							? midiToNote(root + 12)
							: token === 'F'
								? midiToNote(root + 7)
								: token
				)
				.join(' ');
		})
		.join(' | ');
}

/** Seven bars of the same beat, then a fill into the next loop. */
const drumLoop = (bar: string, fill: string) => [...Array<string>(BARS_PER_LOOP - 1).fill(bar), fill].join(' | ');

type ThemeSpec = {
	bpm: number;
	swing?: number;
	progression: string[];
	melody: string[];
	lead: { wave: Wave; volume: number; cutoff: number; detune: number; echo: boolean; gate: number };
	bass: { style: BassStyle; wave: Wave; volume: number; cutoff: number };
	pad: { wave: Wave; volume: number; rhythm?: string; arp?: boolean; drive: boolean };
	drums: { volume: number; bar: string; fill: string; crash: boolean; kit: DrumKit };
};

function theme(spec: ThemeSpec): ZoneTheme {
	return {
		bpm: spec.bpm,
		swing: spec.swing ?? 0,
		melody: { ...spec.lead, steps: spec.melody.join(' | ') },
		bass: {
			wave: spec.bass.wave,
			volume: spec.bass.volume,
			cutoff: spec.bass.cutoff,
			steps: bassLine(spec.progression, spec.bass.style),
			detune: 0,
			echo: false,
			gate: 0.85
		},
		pad: { ...spec.pad, arp: spec.pad.arp ?? false, chords: spec.progression.map(chordNotes) },
		drums: {
			volume: spec.drums.volume,
			steps: drumLoop(spec.drums.bar, spec.drums.fill),
			crash: spec.drums.crash,
			kit: spec.drums.kit
		}
	};
}

/** The bright lead of the hero: two square waves a little apart. */
const HERO_LEAD = { wave: 'square', volume: 0.2, cutoff: 2600, detune: 9, echo: true, gate: 0.9 } as const;
/** A brassy, edgy lead for the fiercer zones. */
const BRASS_LEAD = { wave: 'sawtooth', volume: 0.17, cutoff: 2200, detune: 12, echo: true, gate: 0.92 } as const;
/** A round, sung lead for the airy and watery zones. */
const SOFT_LEAD = { wave: 'triangle', volume: 0.42, cutoff: 3000, detune: 6, echo: true, gate: 0.95 } as const;
/** Struck wood: a short triangle, like a marimba. */
const MARIMBA = { wave: 'triangle', volume: 0.55, cutoff: 3200, detune: 0, echo: false, gate: 0.4 } as const;
/** A twangy plucked string. */
const TWANG = { wave: 'square', volume: 0.2, cutoff: 1900, detune: 5, echo: true, gate: 0.55 } as const;

const STABS = 'x . . x . . x .';
const OFFBEAT = '. x . x . x . x';
const PUSH = 'x . x . . x . x';

export const ZONE_THEMES: Record<ThemeId, ZoneTheme> = {
	/**
	 * Royaume de Dinoland: the hero sets out, C major. A hook of two bars that comes back four
	 * times, each time answered differently, so that it sticks.
	 */
	dinoland: theme({
		bpm: 136,
		progression: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
		melody: [
			'C5 . G4 C5 - E5 D5 C5',
			'D5 . B4 G4 - - . G4',
			'C5 . A4 C5 - E5 D5 C5',
			'F5 - E5 - D5 - C5 -',
			'C5 . G4 C5 - E5 D5 C5',
			'D5 . B4 D5 - F5 E5 D5',
			'C5 - A4 - C5 - D5 E5',
			'D5 - - - G4 A4 B4 D5'
		],
		lead: HERO_LEAD,
		bass: { style: 'drive', wave: 'sawtooth', volume: 0.2, cutoff: 700 },
		pad: { wave: 'sawtooth', volume: 0.06, rhythm: PUSH, drive: false },
		drums: { volume: 0.5, bar: 'k h s h k k s h', fill: 's . s s t t t t', crash: true, kit: 'rock' }
	}),
	/** Dinoland Oeste: a western ride, A minor, with a gallop's swing and a plucked twang. */
	dinowest: theme({
		bpm: 132,
		swing: 0.28,
		progression: ['Am', 'Am', 'Dm', 'E', 'Am', 'G', 'F', 'E'],
		melody: [
			'E4 - A4 - C5 - B4 A4',
			'E5 - - D5 C5 - B4 -',
			'D5 - F5 - E5 D5 C5 A4',
			'G#4 - B4 - E5 - - -',
			'A4 - C5 E5 - D5 C5 B4',
			'B4 - D5 - G4 - B4 D5',
			'C5 - A4 - F4 - A4 C5',
			'B4 - G#4 - E4 - . .'
		],
		lead: TWANG,
		bass: { style: 'gallop', wave: 'triangle', volume: 0.5, cutoff: 1100 },
		pad: { wave: 'square', volume: 0.05, rhythm: OFFBEAT, drive: false },
		drums: { volume: 0.45, bar: 'k h h k s h h h', fill: 's s t t s s t t', crash: false, kit: 'light' }
	}),
	/** Jungle: marimbas and war drums among the trees, D dorian. */
	jungle: theme({
		bpm: 124,
		progression: ['Dm', 'C', 'G', 'Dm', 'F', 'C', 'G', 'Am'],
		melody: [
			'D5 . A4 D5 . C5 A4 G4',
			'E4 . G4 C5 . E5 D5 C5',
			'B4 . G4 D5 . B4 G4 B4',
			'A4 . F4 . D4 . . .',
			'C5 . A4 F4 . A4 C5 F5',
			'E5 . C5 . G4 . E4 G4',
			'D5 . B4 G4 . B4 D5 E5',
			'C5 . A4 . E4 . A4 .'
		],
		lead: MARIMBA,
		bass: { style: 'tribal', wave: 'sine', volume: 0.6, cutoff: 900 },
		pad: { wave: 'triangle', volume: 0.07, drive: false },
		drums: { volume: 0.6, bar: 'k t . k s t k t', fill: 't t t t s s s s', crash: false, kit: 'tribal' }
	}),
	/** Islas Atlanteídas: sailing into the wind, F major, with a sea shanty's lilt. */
	iles: theme({
		bpm: 116,
		swing: 0.22,
		progression: ['F', 'C', 'Dm', 'A#', 'F', 'C', 'A#', 'C'],
		melody: [
			'A4 - C5 - F5 - E5 C5',
			'G4 - - - E4 - G4 -',
			'A4 - D5 - F5 - E5 D5',
			'D5 - C5 - A#4 - . .',
			'C5 - A4 - F4 - A4 C5',
			'E5 - D5 - C5 - G4 -',
			'F4 - A#4 - D5 - C5 A#4',
			'C5 - - - - - . .'
		],
		lead: SOFT_LEAD,
		bass: { style: 'roll', wave: 'triangle', volume: 0.5, cutoff: 1000 },
		pad: { wave: 'triangle', volume: 0.08, drive: false },
		drums: { volume: 0.42, bar: 'k h h s . h k h', fill: 'k . s . s s s s', crash: true, kit: 'light' }
	}),
	/** Isla de Jazz, in its golden age: the islands' tune before the fall, with a full swing and struck chords. */
	jazz: theme({
		bpm: 122,
		swing: 0.33,
		progression: ['F', 'Dm', 'Gm', 'C', 'F', 'Am', 'A#', 'C'],
		melody: [
			'A4 - C5 - F5 E5 C5 -',
			'D5 - F5 D5 - A4 - .',
			'A#4 - D5 - F5 D5 A#4 -',
			'E5 - C5 G4 - E4 G4 .',
			'A4 C5 F5 - C5 - F5 C5',
			'E5 - C5 - A4 - C5 E5',
			'D5 - F5 D5 A#4 - D5 -',
			'C5 - - E5 - G4 . .'
		],
		lead: { wave: 'triangle', volume: 0.45, cutoff: 3000, detune: 4, echo: true, gate: 0.65 },
		bass: { style: 'roll', wave: 'triangle', volume: 0.5, cutoff: 1000 },
		pad: { wave: 'triangle', volume: 0.07, rhythm: OFFBEAT, drive: false },
		drums: { volume: 0.42, bar: 'k h s h k h s h', fill: 'k h s h k s s s', crash: false, kit: 'light' }
	}),
	/** Gran Todo-Caliente (volcán): heavy metal riffs over the lava, E phrygian. */
	volcano: theme({
		bpm: 140,
		progression: ['E5', 'E5', 'F5', 'E5', 'G5', 'F5', 'E5', 'F5'],
		melody: [
			'E4 - - B4 - - E5 -',
			'D5 - C5 - B4 - G4 -',
			'F4 - - C5 - - F5 -',
			'E5 - D5 C5 B4 - - -',
			'G4 - - D5 - - G4 B4',
			'C5 - B4 A4 G4 - F4 -',
			'E4 - G4 B4 E5 - D5 C5',
			'B4 - - - F4 - . .'
		],
		lead: BRASS_LEAD,
		bass: { style: 'chug', wave: 'sawtooth', volume: 0.22, cutoff: 600 },
		pad: { wave: 'sawtooth', volume: 0.08, rhythm: 'x x . x x x . x', drive: true },
		drums: { volume: 0.55, bar: 'k k s . k k s k', fill: 's s s s t t k k', crash: true, kit: 'rock' }
	}),
	/** Estepas Magnéticas: a humming electric run, D lydian, arpeggios over a machine beat. */
	steppe: theme({
		bpm: 136,
		progression: ['D', 'E', 'Bm', 'A', 'D', 'E', 'G', 'A'],
		melody: [
			'D5 - - - A4 - - -',
			'E5 - - - B4 - - -',
			'D5 - - - F#4 - B4 -',
			'C#5 - - - A4 - E5 -',
			'A4 - D5 - E5 - D5 A4',
			'G#4 - B4 - E5 - B4 G#4',
			'G4 - B4 - D5 - B4 G4',
			'A4 - C#5 - E5 - - -'
		],
		lead: { wave: 'sawtooth', volume: 0.15, cutoff: 2400, detune: 14, echo: true, gate: 0.95 },
		bass: { style: 'drive', wave: 'square', volume: 0.16, cutoff: 650 },
		pad: { wave: 'square', volume: 0.07, arp: true, drive: false },
		drums: { volume: 0.5, bar: 'k h k h k h k h', fill: 'k k s s k k s s', crash: true, kit: 'electro' }
	}),
	/** Nimbao: flying above the clouds, G lydian, bells chiming under a sung melody. */
	nimbao: theme({
		bpm: 120,
		progression: ['G', 'A', 'Em', 'D', 'C', 'A', 'D', 'D'],
		melody: [
			'D5 - - - B4 - - -',
			'E5 - - - C#5 - - -',
			'B4 - - G4 E4 - G4 B4',
			'A4 - - - F#4 - D4 -',
			'E4 - G4 - C5 - E5 -',
			'C#5 - - A4 E4 - A4 C#5',
			'D5 - A4 - F#4 - A4 D5',
			'D5 - - - - - . .'
		],
		lead: SOFT_LEAD,
		bass: { style: 'roll', wave: 'sine', volume: 0.55, cutoff: 900 },
		pad: { wave: 'sine', volume: 0.12, arp: true, drive: false },
		drums: { volume: 0.35, bar: 'k . h . s . h h', fill: 'k . s s t t s s', crash: true, kit: 'light' }
	}),
	/** Isla Monstruo: running from what lurks there, B minor. */
	monisl: theme({
		bpm: 146,
		progression: ['Bm', 'G', 'Em', 'F#', 'Bm', 'G', 'A', 'F#'],
		melody: [
			'F#4 B4 D5 B4 F#4 B4 D5 B4',
			'G4 B4 D5 B4 G4 B4 D5 E5',
			'E4 G4 B4 G4 E4 G4 B4 E5',
			'C#5 - A#4 - F#4 - A#4 C#5',
			'D5 - - B4 - - F#4 -',
			'G4 - B4 - D5 - E5 D5',
			'C#5 - A4 - E4 - A4 C#5',
			'A#4 - - - F#4 - . .'
		],
		lead: HERO_LEAD,
		bass: { style: 'gallop', wave: 'sawtooth', volume: 0.19, cutoff: 700 },
		pad: { wave: 'sawtooth', volume: 0.06, rhythm: STABS, drive: true },
		drums: { volume: 0.55, bar: 'k h s h k h s k', fill: 'k s s k s s s s', crash: true, kit: 'rock' }
	}),
	/** Caushemesh: an army marching through the underground city, A harmonic minor. */
	caush: theme({
		bpm: 120,
		progression: ['Am', 'Dm', 'E', 'Am', 'F', 'Dm', 'E', 'E'],
		melody: [
			'A4 - - E4 A4 - B4 C5',
			'D5 - - A4 D5 - E5 F5',
			'E5 - D5 C5 B4 - G#4 -',
			'A4 - - - E4 - . .',
			'C5 - - A4 F4 - A4 C5',
			'D5 - F5 - E5 D5 C5 B4',
			'G#4 - B4 - E5 - D5 C5',
			'B4 - - - G#4 - E4 .'
		],
		lead: BRASS_LEAD,
		bass: { style: 'march', wave: 'square', volume: 0.17, cutoff: 700 },
		pad: { wave: 'sawtooth', volume: 0.07, drive: true },
		drums: { volume: 0.5, bar: 'k . s s k . s .', fill: 's s s s s s s s', crash: true, kit: 'rock' }
	}),
	/** Mundo Oscuro: something is coming, C minor, a slow heavy pulse. */
	darkworld: theme({
		bpm: 112,
		progression: ['Cm', 'Cm', 'G#', 'G', 'Cm', 'Fm', 'G#', 'G'],
		melody: [
			'C5 - - - G4 - - -',
			'D#5 - D5 - C5 - G4 -',
			'G#4 - - C5 - - D#5 -',
			'D5 - - - B4 - G4 -',
			'C5 - G4 C5 D#5 - D5 C5',
			'F4 - G#4 - C5 - D#5 -',
			'D#5 - D5 - C5 - G#4 -',
			'G4 - - - B4 - D5 -'
		],
		lead: SOFT_LEAD,
		bass: { style: 'pulse', wave: 'sawtooth', volume: 0.22, cutoff: 450 },
		pad: { wave: 'sawtooth', volume: 0.07, rhythm: 'x . . . . . . .', drive: true },
		drums: { volume: 0.55, bar: 'k . . . s . . .', fill: 'k . k . s s s s', crash: true, kit: 'tribal' }
	}),
	/** Combates: all out, E minor. */
	fight: theme({
		bpm: 150,
		progression: ['Em', 'Em', 'C', 'D', 'Em', 'G', 'C', 'B'],
		melody: [
			'E4 - E5 - D5 - B4 -',
			'G4 A4 B4 - E5 - D5 B4',
			'C5 - - G4 C5 - E5 -',
			'D5 - - A4 D5 - F#4 -',
			'E5 - B4 - G4 - E4 G4',
			'B4 - D5 - G4 - B4 D5',
			'E5 - D5 C5 B4 - A4 G4',
			'F#4 - B4 - D#5 - - -'
		],
		lead: BRASS_LEAD,
		bass: { style: 'drive', wave: 'sawtooth', volume: 0.22, cutoff: 650 },
		pad: { wave: 'sawtooth', volume: 0.07, rhythm: PUSH, drive: true },
		drums: { volume: 0.58, bar: 'k h s k k h s h', fill: 's s s s t t t t', crash: true, kit: 'rock' }
	}),
	/** Mazmorras (Katakumbas and the others): creeping through the dark, D minor, dripping bells. */
	dungeon: theme({
		bpm: 116,
		progression: ['Dm', 'Dm', 'A#', 'A', 'Dm', 'Gm', 'A#', 'A'],
		melody: [
			'D5 - - A4 - - D5 -',
			'F5 - E5 - D5 - A4 -',
			'A#4 - - F4 - - A#4 -',
			'A4 - C#5 - E5 - - -',
			'D5 - A4 - F4 - A4 D5',
			'D5 - - A#4 G4 - A#4 D5',
			'F5 - D5 - A#4 - F4 -',
			'E4 - G4 - A4 - C#5 -'
		],
		lead: { wave: 'triangle', volume: 0.42, cutoff: 2400, detune: 7, echo: true, gate: 0.6 },
		bass: { style: 'pulse', wave: 'sawtooth', volume: 0.2, cutoff: 500 },
		pad: { wave: 'sine', volume: 0.08, arp: true, drive: false },
		drums: { volume: 0.48, bar: 'k . . k s . . .', fill: 'k . s . s s s s', crash: false, kit: 'light' }
	})
};

/** Music of each zone of the map; places outside any zone keep the music already playing. */
export const ZONE_THEME: Partial<Record<MapZone, ThemeId>> = {
	[MapZone.DINOLAND]: 'dinoland',
	[MapZone.DINOWEST]: 'dinowest',
	[MapZone.JUNGLE]: 'jungle',
	[MapZone.ILES]: 'iles',
	[MapZone.GTOUTCHAUD]: 'volcano',
	[MapZone.STEPPE]: 'steppe',
	[MapZone.NIMBAO]: 'nimbao',
	[MapZone.ILEMONSTRE]: 'monisl',
	[MapZone.CAUSHEMESH]: 'caush',
	[MapZone.JAZZ]: 'jazz',
	[MapZone.DARKWORLD]: 'darkworld'
};

/** The tokens of a track, without the bar marks. */
export function trackSteps(steps: string): string[] {
	return steps.split(/\s+/u).filter(token => token && token !== '|');
}

export type ScheduledNote = { step: number; midi: number; length: number };

/** Notes of a melodic track with their start step and length in steps (holds included). */
export function trackNotes(steps: string): ScheduledNote[] {
	const tokens = trackSteps(steps);
	const notes: ScheduledNote[] = [];
	tokens.forEach((token, step) => {
		const midi = noteToMidi(token);
		if (midi === undefined) return;
		let length = 1;
		while (tokens[step + length] === '-') length++;
		notes.push({ step, midi, length });
	});
	return notes;
}
