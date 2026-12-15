/**
 * Background loops of DinoLegado, one per zone of the world map. They are original
 * compositions written for DinoLegado (not taken from any game), short on purpose:
 * four bars that repeat without a seam.
 *
 * Every track has 32 steps of an eighth note (four bars of 4/4), separated by spaces;
 * `|` only marks the bars. A note is written as in `C4` or `F#5`, `-` holds the previous
 * note one more step and `.` is a rest. Drums use `k` kick, `s` snare, `h` hat, `t` tom,
 * and may be combined (`kh`).
 */
import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';

export type ThemeId =
	| 'dinoland'
	| 'dinowest'
	| 'jungle'
	| 'iles'
	| 'volcano'
	| 'steppe'
	| 'nimbao'
	| 'monisl'
	| 'caush'
	| 'darkworld'
	| 'fight'
	| 'dungeon';

export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth';

export type ThemeTrack = { wave: Wave; volume: number; cutoff: number; steps: string };

export type ZoneTheme = {
	bpm: number;
	melody: ThemeTrack;
	bass: ThemeTrack;
	/** One chord per bar, held softly under the melody. */
	pad: { wave: Wave; volume: number; chords: string[][] };
	drums: { volume: number; steps: string };
};

export const STEPS_PER_LOOP = 32;

/** In a fight the zone's loop goes on about a third faster, never above 165 bpm. */
export const fightTempo = (bpm: number) => Math.min(Math.round(bpm * 1.35), Math.max(bpm, 165));

const repeat = (bar: string) => Array(4).fill(bar).join(' | ');

export const ZONE_THEMES: Record<ThemeId, ZoneTheme> = {
	/** Royaume de Dinoland: bright and pastoral, C major. */
	dinoland: {
		bpm: 112,
		melody: {
			wave: 'square',
			volume: 0.24,
			cutoff: 1500,
			steps: 'E4 - G4 - C5 - G4 E4 | A4 - G4 E4 C4 - . . | F4 - A4 - C5 - A4 F4 | G4 - D4 - B3 - G3 .'
		},
		bass: {
			wave: 'square',
			volume: 0.18,
			cutoff: 900,
			steps: 'C2 . G2 . C3 . G2 . | A1 . E2 . A2 . E2 . | F1 . C2 . F2 . C2 . | G1 . D2 . G2 . B1 .'
		},
		pad: {
			wave: 'sine',
			volume: 0.12,
			chords: [
				['C4', 'E4', 'G4'],
				['A3', 'C4', 'E4'],
				['F3', 'A3', 'C4'],
				['G3', 'B3', 'D4']
			]
		},
		drums: { volume: 0.35, steps: 'k h s h k h s h | k h s h k h s h | k h s h k h s h | k h s h k k s s' }
	},
	/** Dinoland Oeste: a western gallop in A minor. */
	dinowest: {
		bpm: 126,
		melody: {
			wave: 'square',
			volume: 0.22,
			cutoff: 1600,
			steps: 'E4 - - A4 C5 - B4 A4 | E4 - - - . . . . | F4 - A4 - D5 - C5 A4 | G#4 - B4 - E4 - . .'
		},
		bass: {
			wave: 'triangle',
			volume: 0.45,
			cutoff: 1200,
			steps: 'A1 . A2 A2 E2 . E2 E2 | A1 . A2 A2 E2 . E2 E2 | D2 . D3 D3 A2 . A2 A2 | E2 . E3 E3 B1 . G#2 .'
		},
		pad: {
			wave: 'sine',
			volume: 0.1,
			chords: [
				['A3', 'C4', 'E4'],
				['A3', 'C4', 'E4'],
				['D4', 'F4', 'A4'],
				['E3', 'G#3', 'B3']
			]
		},
		drums: { volume: 0.35, steps: repeat('k . h h s . h h') }
	},
	/** Jungle: wooden plucks and toms, D dorian. */
	jungle: {
		bpm: 100,
		melody: {
			wave: 'triangle',
			volume: 0.5,
			cutoff: 1800,
			steps: 'A4 . F4 A4 . G4 F4 D4 | B4 . G4 B4 . A4 G4 D4 | A4 . F4 A4 . C5 B4 A4 | G4 . E4 C4 . D4 E4 .'
		},
		bass: {
			wave: 'triangle',
			volume: 0.45,
			cutoff: 1000,
			steps: 'D2 . . D2 A1 . C2 . | G1 . . G1 D2 . F2 . | D2 . . D2 A1 . C2 . | C2 . . C2 G1 . B1 .'
		},
		pad: {
			wave: 'sine',
			volume: 0.08,
			chords: [
				['D4', 'F4', 'A4'],
				['G3', 'B3', 'D4'],
				['D4', 'F4', 'A4'],
				['C4', 'E4', 'G4']
			]
		},
		drums: { volume: 0.4, steps: repeat('k . t k . t s t') }
	},
	/** Islas Atlanteídas: calm and watery, F major. */
	iles: {
		bpm: 84,
		melody: {
			wave: 'triangle',
			volume: 0.45,
			cutoff: 1500,
			steps: 'A4 - C5 - F4 - - - | D5 - C5 A4 - - . . | D5 - F5 - D5 C5 - - | C5 - A4 - G4 - - -'
		},
		bass: {
			wave: 'sine',
			volume: 0.5,
			cutoff: 800,
			steps: 'F2 - - - C3 - - - | D2 - - - A2 - - - | A#1 - - - F2 - - - | C2 - - - G2 - - -'
		},
		pad: {
			wave: 'triangle',
			volume: 0.09,
			chords: [
				['F3', 'A3', 'C4'],
				['D3', 'F3', 'A3'],
				['A#3', 'D4', 'F4'],
				['C4', 'E4', 'G4']
			]
		},
		drums: { volume: 0.2, steps: repeat('k . h . h . h .') }
	},
	/** Gran Todo-Caliente (volcán): low ostinato, E phrygian. */
	volcano: {
		bpm: 92,
		melody: {
			wave: 'sawtooth',
			volume: 0.18,
			cutoff: 1800,
			steps: 'B4 - - C5 B4 - G4 - | C5 - - D5 C5 - A4 - | D5 - - E5 D5 - B4 - | C5 - B4 A4 G4 - F4 -'
		},
		bass: {
			wave: 'square',
			volume: 0.2,
			cutoff: 600,
			steps: 'E1 E1 . E2 E1 E1 . F1 | E1 E1 . E2 E1 E1 . F1 | G1 G1 . G2 G1 G1 . F1 | F1 F1 . F2 F1 . E1 .'
		},
		pad: {
			wave: 'sawtooth',
			volume: 0.05,
			chords: [
				['E3', 'G3', 'B3'],
				['F3', 'A3', 'C4'],
				['G3', 'B3', 'D4'],
				['F3', 'A3', 'C4']
			]
		},
		drums: { volume: 0.45, steps: repeat('k . s . k k s .') }
	},
	/** Estepas Magnéticas: a humming arpeggio, D lydian. */
	steppe: {
		bpm: 96,
		melody: {
			wave: 'sawtooth',
			volume: 0.16,
			cutoff: 1400,
			steps:
				'D4 A4 F#4 A4 D5 A4 F#4 A4 | E4 B4 G#4 B4 E5 B4 G#4 B4 | D4 A4 F#4 A4 D5 A4 G#4 A4 | C4 G4 E4 G4 C5 G4 E4 G4'
		},
		bass: {
			wave: 'sine',
			volume: 0.5,
			cutoff: 700,
			steps: 'D2 - - - - - - - | D2 - - - - - - - | D2 - - - - - - - | C2 - - - - - - -'
		},
		pad: {
			wave: 'triangle',
			volume: 0.1,
			chords: [
				['D4', 'F#4', 'A4'],
				['E4', 'G#4', 'B4'],
				['D4', 'F#4', 'A4'],
				['C4', 'E4', 'G4']
			]
		},
		drums: { volume: 0.25, steps: repeat('k . h . k . h .') }
	},
	/** Nimbao: airy bells above the clouds, G lydian, no drums. */
	nimbao: {
		bpm: 76,
		melody: {
			wave: 'triangle',
			volume: 0.42,
			cutoff: 1700,
			steps: 'D5 - B4 - G4 - B4 - | C#5 - A4 - E4 - A4 - | B4 - G4 - E4 - G4 - | A4 - F#4 - D4 - - -'
		},
		bass: {
			wave: 'sine',
			volume: 0.4,
			cutoff: 700,
			steps: 'G2 - - - D3 - - - | A2 - - - E3 - - - | E2 - - - B2 - - - | D2 - - - A2 - - -'
		},
		pad: {
			wave: 'triangle',
			volume: 0.1,
			chords: [
				['G3', 'B3', 'D4'],
				['A3', 'C#4', 'E4'],
				['E3', 'G3', 'B3'],
				['D3', 'F#3', 'A3']
			]
		},
		drums: { volume: 0, steps: repeat('. . . . . . . .') }
	},
	/** Isla Monstruo: playful but restless, B minor. */
	monisl: {
		bpm: 108,
		melody: {
			wave: 'square',
			volume: 0.2,
			cutoff: 1500,
			steps: 'F#4 . D4 . B3 . D4 F#4 | G4 . D4 . B3 . G3 . | E4 . G4 . B4 . G4 E4 | F#4 . C#4 . A#3 . F#3 .'
		},
		bass: {
			wave: 'triangle',
			volume: 0.45,
			cutoff: 1000,
			steps: 'B1 . B2 . F#2 . B2 . | G1 . G2 . D2 . G2 . | E2 . E3 . B2 . E3 . | F#2 . F#3 . C#3 . A#2 .'
		},
		pad: {
			wave: 'sine',
			volume: 0.08,
			chords: [
				['B3', 'D4', 'F#4'],
				['G3', 'B3', 'D4'],
				['E3', 'G3', 'B3'],
				['F#3', 'A#3', 'C#4']
			]
		},
		drums: { volume: 0.35, steps: repeat('k h s h k k s h') }
	},
	/** Caushemesh: an underground city, A harmonic minor. */
	caush: {
		bpm: 88,
		melody: {
			wave: 'sawtooth',
			volume: 0.17,
			cutoff: 1500,
			steps: 'A4 - G#4 A4 B4 - C5 B4 | A4 - F4 - D4 - . . | E4 F4 G#4 - B4 - G#4 F4 | E4 - - - A3 - . .'
		},
		bass: {
			wave: 'sine',
			volume: 0.5,
			cutoff: 800,
			steps: 'A1 . E2 . A1 . E2 . | D2 . A2 . D2 . A2 . | E2 . B2 . E2 . G#2 . | A1 . E2 . A1 . . .'
		},
		pad: {
			wave: 'sawtooth',
			volume: 0.04,
			chords: [
				['A3', 'C4', 'E4'],
				['D4', 'F4', 'A4'],
				['E3', 'G#3', 'B3'],
				['A3', 'C4', 'E4']
			]
		},
		drums: { volume: 0.35, steps: repeat('k . . t s . t .') }
	},
	/** Mundo Oscuro: a slow drone and sparse bells, C minor. */
	darkworld: {
		bpm: 66,
		melody: {
			wave: 'triangle',
			volume: 0.4,
			cutoff: 1400,
			steps: 'G4 - - - D#4 - - - | . . C4 - - - . . | G4 - G#4 - G4 - D#4 - | D4 - - - . . . .'
		},
		bass: {
			wave: 'sawtooth',
			volume: 0.18,
			cutoff: 400,
			steps: 'C2 - - - - - - - | G#1 - - - - - - - | C2 - - - - - - - | G1 - - - - - - -'
		},
		pad: {
			wave: 'triangle',
			volume: 0.1,
			chords: [
				['C3', 'D#3', 'G3'],
				['G#2', 'C3', 'D#3'],
				['C3', 'D#3', 'G3'],
				['G2', 'B2', 'D3']
			]
		},
		drums: { volume: 0.3, steps: repeat('k . k . . . . .') }
	},
	/** Combates: driving and low, E minor, a galloping bass under a brassy riff. */
	fight: {
		bpm: 138,
		melody: {
			wave: 'sawtooth',
			volume: 0.2,
			cutoff: 1300,
			steps: 'E4 - . E4 G4 - A4 - | B4 - . A4 G4 - E4 - | C5 - . B4 A4 - G4 - | F#4 - G4 - A4 - B4 -'
		},
		bass: {
			wave: 'square',
			volume: 0.22,
			cutoff: 600,
			steps: 'E2 E2 E3 E2 E2 E2 D3 E2 | E2 E2 E3 E2 E2 E2 G2 A2 | C2 C2 C3 C2 C2 C2 B2 C2 | B1 B1 B2 B1 B1 B1 D#2 F#2'
		},
		pad: {
			wave: 'sawtooth',
			volume: 0.04,
			chords: [
				['E3', 'G3', 'B3'],
				['E3', 'G3', 'B3'],
				['C3', 'E3', 'G3'],
				['B2', 'D#3', 'F#3']
			]
		},
		drums: { volume: 0.5, steps: repeat('k . h k s . kh .') }
	},
	/** Mazmorras (Katakumbas and the others): a low pulse, D minor. */
	dungeon: {
		bpm: 72,
		melody: {
			wave: 'triangle',
			volume: 0.4,
			cutoff: 2000,
			steps: 'A4 - - - D5 - C5 - | A#4 - - - F4 - . . | G4 - A#4 - D5 - C5 A#4 | A4 - - - C#5 - . .'
		},
		bass: {
			wave: 'square',
			volume: 0.15,
			cutoff: 500,
			steps: 'D2 . . D2 . . D2 . | A#1 . . A#1 . . A#1 . | G1 . . G1 . . G1 . | A1 . . A1 . . A1 .'
		},
		pad: {
			wave: 'sine',
			volume: 0.1,
			chords: [
				['D3', 'F3', 'A3'],
				['A#2', 'D3', 'F3'],
				['G2', 'A#2', 'D3'],
				['A2', 'C#3', 'E3']
			]
		},
		drums: { volume: 0.35, steps: repeat('k . . . s . . .') }
	}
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
	[MapZone.DARKWORLD]: 'darkworld'
};

const NOTE_OFFSETS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note such as `C4` (60) or `F#5`; undefined for anything else. */
export function noteToMidi(note: string): number | undefined {
	const match = /^([A-G])(#?)(-?\d)$/u.exec(note);
	if (!match) return undefined;
	return (Number(match[3]) + 1) * 12 + NOTE_OFFSETS[match[1]!]! + (match[2] ? 1 : 0);
}

export const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** The 32 tokens of a track, without the bar marks. */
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
