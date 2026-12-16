import { MapZone } from '@dinorpg/core/models/enums/MapZone.js';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';

import { placeList } from '../../src/constants/place.js';
import { isFightRoute, musicToPlay, resolveZoneTheme } from '../../src/music/zoneMusicResolve.js';
import {
	BARS_PER_LOOP,
	bassLine,
	chordNotes,
	fightTempo,
	noteToMidi,
	STEPS_PER_BAR,
	STEPS_PER_LOOP,
	type ThemeId,
	trackNotes,
	trackSteps,
	ZONE_THEME,
	ZONE_THEMES
} from '../../src/music/zoneMusicThemes.js';
import { musicStore } from '../../src/store/musicStore.js';

const themes = Object.entries(ZONE_THEMES) as [ThemeId, (typeof ZONE_THEMES)[ThemeId]][];

describe('zone music loops', () => {
	it.each(themes)('%s: every track fills the 64 steps of the loop with valid notes', (_id, theme) => {
		for (const track of [theme.melody.steps, theme.bass.steps]) {
			const steps = trackSteps(track);
			expect(steps).toHaveLength(STEPS_PER_LOOP);
			for (const token of steps) expect(token === '-' || token === '.' || noteToMidi(token) !== undefined).toBe(true);
			// A hold always continues a note.
			expect(steps[0]).not.toBe('-');
		}
		const drums = trackSteps(theme.drums.steps);
		expect(drums).toHaveLength(STEPS_PER_LOOP);
		for (const hit of drums) expect(hit).toMatch(/^(\.|[ksht]+)$/u);
		expect(theme.pad.chords).toHaveLength(BARS_PER_LOOP);
		for (const chord of theme.pad.chords) for (const note of chord) expect(noteToMidi(note)).toBeDefined();
		if (theme.pad.rhythm) {
			const rhythm = trackSteps(theme.pad.rhythm);
			expect(rhythm).toHaveLength(STEPS_PER_BAR);
			for (const token of rhythm) expect(token).toMatch(/^[x.]$/u);
		}
		// Adventure music: lively, but not frantic outside fights.
		expect(theme.bpm).toBeGreaterThanOrEqual(110);
		expect(theme.bpm).toBeLessThanOrEqual(155);
	});

	it('gives every zone a sound of its own: no two share their drums, lead, chords and bass', () => {
		const sounds = Object.values(ZONE_THEME).map(id => {
			const theme = ZONE_THEMES[id];
			const chords = theme.pad.arp ? 'arp' : theme.pad.rhythm ? 'struck' : 'held';
			return [
				theme.drums.kit,
				theme.melody.wave,
				theme.melody.gate,
				chords,
				theme.bass.steps.split(' ').slice(0, 8).join(' ')
			].join('/');
		});
		expect(new Set(sounds).size).toBe(sounds.length);
		for (const [, theme] of themes) {
			expect(theme.swing).toBeGreaterThanOrEqual(0);
			expect(theme.swing).toBeLessThanOrEqual(0.33);
		}
	});

	it('keeps each loop short enough to repeat easily (under 20 seconds)', () => {
		for (const [, theme] of themes) expect((STEPS_PER_LOOP * 60) / theme.bpm / 2).toBeLessThan(20);
	});

	it('builds chords and bass lines from a progression', () => {
		expect(chordNotes('C')).toEqual(['C3', 'E3', 'G3']);
		expect(chordNotes('Am')).toEqual(['A3', 'C4', 'E4']);
		expect(chordNotes('F#m')).toEqual(['F#3', 'A3', 'C#4']);
		expect(chordNotes('E5')).toEqual(['E3', 'B3', 'E4']);
		expect(() => chordNotes('Hm')).toThrow();
		// Root, octave and fifth of each bar's chord, kept between E1 and D#2.
		expect(bassLine(['A', 'C'], 'drive')).toBe('A1 A1 A2 A1 A1 A1 E2 A1 | C2 C2 C3 C2 C2 C2 G2 C2');
		for (const [, theme] of themes)
			for (const note of trackNotes(theme.bass.steps).filter(n => n.step % STEPS_PER_BAR === 0)) {
				expect(note.midi).toBeGreaterThanOrEqual(noteToMidi('E1')!);
				expect(note.midi).toBeLessThan(noteToMidi('E2')!);
			}
	});

	it('keeps the melodies low enough not to sound shrill (nothing above F5, about 700 Hz)', () => {
		for (const [id, theme] of themes)
			for (const note of trackNotes(theme.melody.steps)) expect(note.midi, id).toBeLessThanOrEqual(noteToMidi('F5')!);
	});

	it('reads notes and their holds', () => {
		expect(noteToMidi('C4')).toBe(60);
		expect(noteToMidi('A4')).toBe(69);
		expect(noteToMidi('F#5')).toBe(78);
		expect(noteToMidi('Bb4')).toBeUndefined();
		expect(trackNotes('E5 - G5 . ' + '. '.repeat(STEPS_PER_LOOP - 4))).toEqual([
			{ step: 0, midi: 76, length: 2 },
			{ step: 2, midi: 79, length: 1 }
		]);
	});
});

describe('music preference', () => {
	it('starts muted: the player turns the music on with the button', () => {
		setActivePinia(createPinia());
		const music = musicStore();
		expect(music.enabled).toBe(false);
		music.toggle();
		expect(music.enabled).toBe(true);
	});
});

describe('which loop plays', () => {
	it('gives every zone with places of its own a loop', () => {
		const zones = new Set(placeList.map(place => place.map));
		for (const zone of zones) expect(ZONE_THEME[zone], zone).toBeDefined();
	});

	it.each([
		[MapZone.STEPPE, 'steppe'],
		[MapZone.ILES, 'iles'],
		[MapZone.GTOUTCHAUD, 'volcano'],
		[MapZone.NIMBAO, 'nimbao'],
		[MapZone.CAUSHEMESH, 'caush']
	])('uses the loop of %s for a Dinoz standing there', (zone, theme) => {
		const place = placeList.find(p => p.map === zone)!;
		expect(resolveZoneTheme('DinozPage', place.placeId)).toBe(theme);
	});

	it.each(['FightPage', 'FightReceiptPage', 'ShareFight', 'DevourerShareFight'])(
		'keeps the zone loop on %s and only makes it faster',
		route => {
			expect(isFightRoute(route)).toBe(true);
			expect(resolveZoneTheme(route, placeList[0]!.placeId)).toBeUndefined();
			expect(musicToPlay('steppe', isFightRoute(route))).toEqual({ theme: 'steppe', fight: true });
			expect(musicToPlay('dungeon', isFightRoute(route))).toEqual({ theme: 'dungeon', fight: true });
		}
	);

	it('plays the fight loop for a fight opened before any zone, and nothing outside fights', () => {
		expect(musicToPlay(undefined, true)).toEqual({ theme: 'fight', fight: false });
		expect(musicToPlay(undefined, false)).toBeUndefined();
		expect(musicToPlay('iles', false)).toEqual({ theme: 'iles', fight: false });
		expect(isFightRoute('DinozPage')).toBe(false);
	});

	it('speeds a zone up by about a third in a fight, without going wild', () => {
		for (const [, theme] of themes) {
			const tempo = fightTempo(theme.bpm);
			expect(tempo).toBeGreaterThan(theme.bpm);
			expect(tempo).toBeLessThanOrEqual(Math.max(theme.bpm, 165));
		}
		expect(fightTempo(96)).toBe(130);
		expect(fightTempo(126)).toBe(165);
	});

	it('plays the dungeon loop inside a dungeon and keeps the current loop elsewhere', () => {
		expect(resolveZoneTheme('DungeonPage', placeList[0]!.placeId)).toBe('dungeon');
		expect(resolveZoneTheme('ClanPage', undefined)).toBeUndefined();
		expect(resolveZoneTheme('DinozPage', -1)).toBeUndefined();
	});
});
