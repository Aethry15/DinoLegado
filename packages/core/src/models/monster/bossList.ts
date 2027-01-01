/**
 * This file contains code derived from or adapted from:
 * Eternaltwin DinoRPG
 * Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/core/src/models/fight/BossList.mts
 *
 * Copyright in the original contributions remains with the respective
 * authors and contributors.
 *
 * Modified by DinoRPG Remastered contributors from 2026-02-09 through 2026-08-04.
 * See NOTICE.md and the Git history for provenance and modification details.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { BIOSHA_MAX_HP } from '../biosha/bioshaEvent.js';
import { MapZone } from '../enums/MapZone.js';
import { EntranceEffect } from '../fight/transpiler.js';
import { Skill } from '../skills/skillList.js';
import { MonsterFiche } from './monsterFiche.js';

export enum Boss {
	TOWER_GUARDIAN = 'TOWER_GUARDIAN',
	SUMMIT_GUARDIAN = 'SUMMIT_GUARDIAN',
	LOWER_GUARDIAN = 'LOWER_GUARDIAN',
	STEEL_ALCHEMIST = 'STEEL_ALCHEMIST',
	ELEMENTAIRE_FEU = 'ELEMENTAIRE_FEU',
	ELEMENTAIRE_EAU = 'ELEMENTAIRE_EAU',
	RASCAPHANDRE = 'RASCAPHANDRE',
	ELEMENTAIRE_TERRE = 'ELEMENTAIRE_TERRE',
	PTEROZ = 'PTEROZ',
	HIPPOCLAMP = 'HIPPOCLAMP',
	ROCKY = 'ROCKY',
	MASTER_CHA = 'MASTER_CHA',
	PIRHANOS_3 = 'PIRHANOS_3',
	TW_DESTROYER = 'TW_DESTROYER',
	TW_NIGHTMARE = 'TW_NIGHTMARE',
	TW_THUNDER = 'TW_THUNDER',
	TW_CAPTAIN = 'TW_CAPTAIN',
	TW_BIGBEASTLY_1 = 'TW_BIGBEASTLY_1',
	TW_BIGBEASTLY_2 = 'TW_BIGBEASTLY_2',
	MAGNETITE_DARK_SMASHROOM = 'MAGNETITE_DARK_SMASHROOM',
	PR_IGOR = 'PR_IGOR',
	IGOR_BARBARA = 'IGOR_BARBARA',
	IGOR_CHOUPETTE = 'IGOR_CHOUPETTE',
	IGOR_POUPOULE = 'IGOR_POUPOULE',
	VENERABLE = 'VENERABLE',
	VENERABLE_2 = 'VENERABLE_2',
	VENERABLE_3 = 'VENERABLE_3',
	VENERABLE_4 = 'VENERABLE_4',
	SCORPIOUS = 'SCORPIOUS',
	YAKUZI = 'YAKUZI',
	DARK_MEGASHROOM = 'DARK_MEGASHROOM',
	DARK_MEGASHROOM_2 = 'DARK_MEGASHROOM_2',
	MASKED_KORGON = 'MASKED_KORGON',
	SOUTHERN_KORGON = 'SOUTHERN_KORGON',
	BIO_METALIC_LEECH = 'BIO_METALIC_LEECH',
	DEMYOM_DEFENDER = 'DEMYOM_DEFENDER',
	GROTOX = 'GROTOX',
	ANTRAXOV = 'ANTRAXOV',
	BEHEMOUNT = 'BEHEMOUNT',
	SERPETHER = 'SERPETHER',
	SERPETHER_2 = 'SERPETHER_2',
	MORG = 'MORG',
	MORG_2 = 'MORG_2',
	MUTATED_MORG = 'MUTATED_MORG',
	GRIZORG = 'GRIZORG',
	GRIZOU = 'GRIZOU',
	MUTATED_GRIZORG = 'MUTATED_GRIZORG',
	ULTIMATE_GRIZORG = 'ULTIMATE_GRIZORG',
	CHIEF_DOROGON = 'CHIEF_DOROGON',
	MANDRAGORE = 'MANDRAGORE',
	SOFIA = 'SOFIA',
	MEGA_WOLF = 'MEGA_WOLF',
	FIODOR_PIGNIGHT = 'FIODOR_PIGNIGHT',
	DIMITRI_PIGNIGHT = 'DIMITRI_PIGNIGHT',
	INTRO_DARKI_1 = 'INTRO_DARKI_1',
	INTRO_DARKI_2 = 'INTRO_DARKI_2',
	INTRO_DARKI_3 = 'INTRO_DARKI_3',
	TAURUS = 'TAURUS',
	MONSTER_HUNT_MIMIC = 'MONSTER_HUNT_MIMIC',
	MONSTER_HUNT_MEGA_WOLF = 'MONSTER_HUNT_MEGA_WOLF',
	MONSTER_HUNT_WEREZORE = 'MONSTER_HUNT_WEREZORE',
	LUCETTE = 'LUCETTE',
	STRANGE_PROWLER = 'STRANGE_PROWLER',
	// Colosos de Caushemesh que andan sueltos por Dinoland (pasos 28 a 30).
	BEHEMOTIN = 'BEHEMOTIN',
	DWARF_ARCHELION = 'DWARF_ARCHELION',
	MANDRAGORE_CAUSH = 'MANDRAGORE_CAUSH',
	// Caushemesh, parte 5: Belius sale de la grieta del Complejo de Extracción y Taurus viene a ayudarlo.
	BELIUS = 'BELIUS',
	BELIUS_2 = 'BELIUS_2',
	TAURUS_2 = 'TAURUS_2',
	RHUBARBAPAPA = 'RHUBARBAPAPA',
	// Bioshas Atack
	BIOSHA = 'BIOSHA'
}

export const bossList: Readonly<Record<Boss, MonsterFiche>> = {
	[Boss.TOWER_GUARDIAN]: {
		id: Boss.TOWER_GUARDIAN,
		boss: true,
		name: 'towgrd',
		hp: 300,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		resilience: 0,
		xp: 40,
		odds: 100,
		level: 30,
		zones: [],
		canBeCaptured: false,
		skills: [Skill.M_ELEMENTAL],
		display: 'towgrd',
		entrance: EntranceEffect.FALL
	},
	[Boss.SUMMIT_GUARDIAN]: {
		id: Boss.SUMMIT_GUARDIAN,
		boss: true,
		name: 'upgrd',
		level: 40,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		resilience: 0,
		groups: [
			{ quantity: 0, odds: 1 },
			{ quantity: 1, odds: 0 },
			{ quantity: 2, odds: 0 }
		],
		hp: 500,
		xp: 40,
		odds: 100,
		zones: [],
		canBeCaptured: false,
		skills: [Skill.M_ELEMENTAL],
		display: 'upgrd',
		entrance: EntranceEffect.FALL
	},
	[Boss.LOWER_GUARDIAN]: {
		id: Boss.LOWER_GUARDIAN,
		boss: true,
		name: 'updwn',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		resilience: 0,
		groups: [
			{ quantity: 0, odds: 1 },
			{ quantity: 1, odds: 0 },
			{ quantity: 2, odds: 0 }
		],
		hp: 600,
		xp: 60,
		odds: 100,
		zones: [],
		canBeCaptured: false,
		skills: [Skill.M_ELEMENTAL],
		entrance: EntranceEffect.FALL
	},
	[Boss.STEEL_ALCHEMIST]: {
		id: Boss.STEEL_ALCHEMIST,
		boss: true,
		name: 'fullgd',
		level: 60,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 40,
		bonus_defense: 100,
		resilience: 0,
		groups: [
			{ quantity: 0, odds: 1 },
			{ quantity: 1, odds: 0 },
			{ quantity: 2, odds: 0 }
		],
		hp: 1000,
		xp: 60,
		odds: 100,
		zones: [],
		canBeCaptured: false,
		skills: [],
		entrance: EntranceEffect.FALL
	},
	[Boss.ELEMENTAIRE_FEU]: {
		id: Boss.ELEMENTAIRE_FEU,
		boss: true,
		name: 'efire',
		hp: 60,
		elements: {
			fire: 4,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		resilience: 0,
		gold: 1.5,
		xp: 50,
		odds: 1,
		level: 5,
		zones: [MapZone.DARKWORLD],
		canBeCaptured: false,
		display: 'efire',
		entrance: EntranceEffect.GROUND
	},
	[Boss.ELEMENTAIRE_EAU]: {
		id: Boss.ELEMENTAIRE_EAU,
		boss: true,
		name: 'ewater',
		hp: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 4,
			lightning: 0,
			air: 0
		},
		resilience: 0,
		gold: 1.5,
		xp: 50,
		odds: 1,
		level: 5,
		zones: [MapZone.DARKWORLD],
		canBeCaptured: false,
		display: 'ewater',
		entrance: EntranceEffect.GROUND
	},
	[Boss.RASCAPHANDRE]: {
		id: Boss.RASCAPHANDRE,
		boss: true,
		name: 'rasca',
		hp: 60,
		elements: {
			fire: 1,
			wood: 2,
			water: 8,
			lightning: 1,
			air: 2
		},
		resilience: 0,
		gold: 1.5,
		xp: 100,
		odds: 1,
		level: 10,
		zones: [MapZone.ILES],
		canBeCaptured: false,
		display: 'rasca',
		entrance: EntranceEffect.FALL
	},
	[Boss.ELEMENTAIRE_TERRE]: {
		id: Boss.ELEMENTAIRE_TERRE,
		boss: true,
		name: 'eearth',
		hp: 100,
		elements: {
			fire: 3,
			wood: 10,
			water: 3,
			lightning: 3,
			air: 3
		},
		resilience: 0,
		gold: 1.5,
		xp: 100,
		odds: 1,
		level: 10,
		zones: [MapZone.ILES],
		canBeCaptured: false,
		display: 'eearth',
		entrance: EntranceEffect.GROUND
	},
	[Boss.PTEROZ]: {
		id: Boss.PTEROZ,
		boss: true,
		name: 'pteroz',
		hp: 70,
		elements: {
			fire: 4,
			wood: 1,
			water: 0,
			lightning: 2,
			air: 3
		},
		resilience: 0,
		gold: 2,
		xp: 50,
		odds: 1,
		level: 7,
		zones: [MapZone.ALL],
		skills: [Skill.COLERE, Skill.FORCE, Skill.FOCUS, Skill.GRIFFES_ENFLAMMEES, Skill.ENVOL],
		canBeCaptured: false,
		display: 'pteroz'
	},
	[Boss.HIPPOCLAMP]: {
		id: Boss.HIPPOCLAMP,
		boss: true,
		name: 'hippo',
		hp: 70,
		elements: {
			fire: 2,
			wood: 4,
			water: 3,
			lightning: 1,
			air: 1
		},
		resilience: 0,
		gold: 2,
		xp: 50,
		odds: 1,
		level: 7,
		zones: [MapZone.ALL],
		skills: [Skill.CARAPACE, Skill.SAUVAGERIE, Skill.CANON_A_EAU, Skill.ENDURANCE],
		canBeCaptured: false,
		display: 'hippo'
	},
	[Boss.ROCKY]: {
		id: Boss.ROCKY,
		boss: true,
		name: 'rocky',
		hp: 100,
		elements: {
			fire: 1,
			wood: 2,
			water: 3,
			lightning: 6,
			air: 3
		},
		resilience: 0,
		gold: 2,
		xp: 50,
		odds: 1,
		level: 12,
		zones: [MapZone.ALL],
		skills: [Skill.FOUDRE, Skill.FOCUS, Skill.CARAPACE, Skill.CELERITE, Skill.COUP_DOUBLE],
		canBeCaptured: false,
		display: 'rocky'
	},
	[Boss.MASTER_CHA]: {
		id: Boss.MASTER_CHA,
		boss: true,
		name: 'mcha',
		level: 80,
		elements: {
			fire: 20,
			wood: 40,
			water: 20,
			lightning: 40,
			air: 20
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		hp: 500,
		odds: 100,
		xp: 200,
		skills: [
			Skill.BRAVE,
			Skill.ZERO_ABSOLU,
			Skill.CLONE_AQUEUX,
			Skill.MUR_DE_BOUE,
			// Missing Skill.SKILL_FORGER
			Skill.MAINS_COLLANTES,
			Skill.BERSERK,
			Skill.AMAZONIE,
			Skill.PERCEPTION,
			Skill.M_ELECTROCUTION
		],
		zones: [],
		canBeCaptured: false
	},
	[Boss.PIRHANOS_3]: {
		id: Boss.PIRHANOS_3,
		boss: true,
		name: 'pirao3',
		zones: [],
		level: 15,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 30,
		bonus_defense: 20,
		resilience: 40,
		odds: 100,
		hp: 30,
		groups: [
			{ quantity: 0, odds: 0 },
			{ quantity: 1, odds: 0 },
			{ quantity: 2, odds: 1 }
		],
		xp: 50,
		skills: [Skill.M_FLIGHT],
		canBeCaptured: false,
		display: 'piraos',
		dark: true,
		size: 150
	},
	[Boss.TW_DESTROYER]: {
		id: Boss.TW_DESTROYER,
		boss: true,
		name: 'wteam1',
		display: 'dinoz:B9OyiKpiwfXdML00',
		level: 20,
		hp: 120,
		xp: 40,
		elements: {
			fire: 0,
			wood: 11,
			water: 0,
			lightning: 15,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		odds: 0,
		skills: [Skill.CELERITE, Skill.VIGNES, Skill.FOCUS, Skill.TENACITE, Skill.COUP_DOUBLE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.TW_NIGHTMARE]: {
		id: Boss.TW_NIGHTMARE,
		boss: true,
		name: 'wteam2',
		display: 'dinoz:B9ZfndPKdEVihM00',
		level: 25,
		hp: 150,
		xp: 40,
		elements: {
			fire: 0,
			wood: 11,
			water: 0,
			lightning: 17,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		odds: 0,
		skills: [
			Skill.FOCUS,
			Skill.VIGNES,
			Skill.AGILITE,
			Skill.CELERITE,
			Skill.ATTAQUE_ECLAIR,
			Skill.GRIFFES_ENFLAMMEES,
			Skill.COUP_DOUBLE
		],
		zones: [],
		canBeCaptured: false
	},
	[Boss.TW_THUNDER]: {
		id: Boss.TW_THUNDER,
		boss: true,
		name: 'wteam3',
		display: 'dinoz:B9ceIUF05YYDcC00',
		level: 30,
		hp: 200,
		xp: 40,
		elements: {
			fire: 0,
			wood: 11,
			water: 0,
			lightning: 20,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		odds: 0,
		skills: [Skill.CELERITE, Skill.COUP_DOUBLE, Skill.AGILITE, Skill.ATTAQUE_ECLAIR, Skill.FOUDRE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.TW_CAPTAIN]: {
		id: Boss.TW_CAPTAIN,
		name: 'wteamc',
		display: 'wteamc',
		level: 0,
		hp: 100,
		xp: 0,
		gold: 0,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		odds: 0,
		skills: [],
		zones: [],
		canBeCaptured: false
	},
	[Boss.TW_BIGBEASTLY_1]: {
		id: Boss.TW_BIGBEASTLY_1,
		name: 'wbour1',
		display: 'dinoz:Baq5OVIyhYmJ7U00',
		level: 35,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		hp: 300,
		odds: 100,
		xp: 0,
		skills: [Skill.M_DISABLE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.TW_BIGBEASTLY_2]: {
		id: Boss.TW_BIGBEASTLY_2,
		name: 'wbour2',
		display: 'dinoz:Baq5OVIyhYmJ7U00',
		level: 35,
		hp: 300,
		xp: 50,
		elements: {
			fire: 0,
			wood: 11,
			water: 0,
			lightning: 20,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		odds: 0,
		skills: [
			Skill.CELERITE,
			Skill.CELERITE,
			Skill.CELERITE,
			Skill.ATTAQUE_ECLAIR,
			Skill.FOUDRE,
			Skill.COUP_DOUBLE,
			Skill.DANSE_FOUDROYANTE,
			Skill.M_RESISTANCE
		],
		zones: [],
		canBeCaptured: false
	},
	[Boss.MAGNETITE_DARK_SMASHROOM]: {
		id: Boss.MAGNETITE_DARK_SMASHROOM,
		boss: true,
		name: 'darkgp',
		level: 30,
		hp: 30,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 80,
		bonus_defense: 50,
		resilience: 40,
		xp: 0,
		gold: 0,
		odds: 0,
		skills: [Skill.M_RENFORTS, Skill.M_RENFORTS],
		zones: [],
		canBeCaptured: false,
		dark: true,
		display: 'goupi',
		size: 150
	},
	[Boss.IGOR_BARBARA]: {
		skills: [Skill.TORNADE],
		id: Boss.IGOR_BARBARA,
		boss: true,
		name: 'Barbara',
		level: 20,
		hp: 100,
		elements: { fire: 1, wood: 3, water: 3, lightning: 3, air: 15 },
		resilience: 40,
		odds: 0,
		xp: 0,
		gold: 0,
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:C9twtwj1Qnx1rU00'
	},
	[Boss.IGOR_CHOUPETTE]: {
		skills: [Skill.TORNADE],
		id: Boss.IGOR_CHOUPETTE,
		boss: true,
		name: 'Choupette',
		level: 20,
		hp: 100,
		elements: { fire: 1, wood: 3, water: 3, lightning: 3, air: 15 },
		resilience: 40,
		odds: 0,
		xp: 0,
		gold: 0,
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:C9Sk5SB6gUNcIh00'
	},
	[Boss.IGOR_POUPOULE]: {
		skills: [Skill.PRINTEMPS_PRECOCE],
		id: Boss.IGOR_POUPOULE,
		boss: true,
		name: 'Poupoule',
		level: 20,
		hp: 100,
		elements: { fire: 1, wood: 20, water: 0, lightning: 2, air: 0 },
		resilience: 40,
		odds: 0,
		xp: 0,
		gold: 0,
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:A9vt0tsX7DwlRS00'
	},
	[Boss.PR_IGOR]: {
		id: Boss.PR_IGOR,
		boss: true,
		name: 'igor',
		level: 20,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 20,
		bonus_defense: 20,
		resilience: 40,
		hp: 200,
		odds: 100,
		skills: [Skill.M_RESISTANCE, Skill.M_INVISIBILITY],
		zones: [],
		canBeCaptured: false,
		display: 'igor'
	},
	[Boss.VENERABLE]: {
		id: Boss.VENERABLE,
		boss: true,
		name: 'vener',
		level: 50,
		gold: 5,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 60,
		resilience: 0,
		hp: 1000,
		odds: 100,
		skills: [Skill.M_VENERABLE],
		xp: 1000,
		zones: [],
		canBeCaptured: false,
		noMove: true,
		display: 'vener',
		entrance: EntranceEffect.STAND
	},
	[Boss.VENERABLE_2]: {
		id: Boss.VENERABLE_2,
		boss: true,
		name: 'vener2',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 60,
		resilience: 0,
		hp: 1000,
		odds: 100,
		skills: [Skill.M_VENERABLE],
		xp: 0,
		zones: [],
		canBeCaptured: false,
		noMove: true,
		display: 'vener',
		entrance: EntranceEffect.STAND
	},
	[Boss.VENERABLE_3]: {
		id: Boss.VENERABLE_3,
		boss: true,
		name: 'vener3',
		level: 20,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 5,
		resilience: 0,
		hp: 500,
		odds: 100,
		skills: [Skill.M_VENERABLE],
		xp: 0,
		gold: 0,
		zones: [],
		canBeCaptured: false,
		noMove: true,
		display: 'vener',
		entrance: EntranceEffect.STAND
	},
	[Boss.VENERABLE_4]: {
		id: Boss.VENERABLE_4,
		boss: true,
		name: 'vener4',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 40,
		resilience: 0,
		hp: 700,
		odds: 100,
		skills: [Skill.M_VENERABLE],
		xp: 100,
		zones: [],
		canBeCaptured: false,
		noMove: true,
		display: 'vener',
		entrance: EntranceEffect.STAND
	},
	[Boss.SCORPIOUS]: {
		id: Boss.SCORPIOUS,
		boss: true,
		name: 'scorpu',
		level: 90,
		elements: {
			fire: 40,
			wood: 30,
			water: 20,
			lightning: 0,
			air: 30
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		hp: 1200,
		odds: 100,
		xp: 800,
		skills: [
			Skill.PERCEPTION,
			Skill.M_ELEMENTAL,
			Skill.CELERITE,
			Skill.COUP_DOUBLE,
			Skill.FOCUS,
			Skill.CARAPACE,
			Skill.BRAVE,
			Skill.ZERO_ABSOLU,
			Skill.CLONE_AQUEUX,
			Skill.SOUFFLE_DE_VIE
		],
		zones: [],
		canBeCaptured: false
	},
	[Boss.YAKUZI]: {
		id: Boss.YAKUZI,
		boss: true,
		name: 'yakuzi',
		level: 15,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 22,
		bonus_defense: 22,
		resilience: 40,
		hp: 50,
		odds: 100,
		skills: [Skill.M_YAKUZI, Skill.PERCEPTION],
		zones: [],
		canBeCaptured: false,
		display: 'yakuzi'
	},
	[Boss.DARK_MEGASHROOM]: {
		id: Boss.DARK_MEGASHROOM,
		boss: true,
		name: 'megoup',
		level: 7,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 60,
		bonus_defense: 12,
		resilience: 40,
		hp: 50,
		odds: 100,
		skills: [Skill.M_CONTAMINATION],
		zones: [],
		canBeCaptured: false,
		display: 'gropi',
		size: 200,
		dark: true
	},
	[Boss.DARK_MEGASHROOM_2]: {
		id: Boss.DARK_MEGASHROOM_2,
		boss: true,
		name: 'megou2',
		level: 7,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 60,
		bonus_defense: 12,
		resilience: 40,
		hp: 50,
		odds: 100,
		xp: 60,
		skills: [Skill.M_CONTAMINATION],
		zones: [],
		canBeCaptured: false,
		display: 'gropi',
		dark: true,
		size: 200
	},
	[Boss.MASKED_KORGON]: {
		id: Boss.MASKED_KORGON,
		boss: true,
		name: 'kvenbs',
		level: 15,
		elements: {
			fire: 6,
			wood: 12,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 40,
		hp: 60,
		odds: 100,
		skills: [Skill.M_CURSED_WAND, Skill.LANCEUR_DE_GLAND, Skill.LANCEUR_DE_GLAND],
		zones: [],
		canBeCaptured: false,
		display: 'kmask'
	},
	[Boss.SOUTHERN_KORGON]: {
		id: Boss.SOUTHERN_KORGON,
		boss: true,
		name: 'ksudbs',
		level: 35,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 40,
		bonus_defense: 30,
		resilience: 40,
		hp: 150,
		odds: 100,
		skills: [Skill.M_CURSED_WAND, Skill.LANCEUR_DE_GLAND],
		zones: [],
		canBeCaptured: false,
		// Original MT (monsters.xml): ksudbs frame="kmask"; there is no ksudbs animation of its own.
		display: 'kmask'
	},
	[Boss.BIO_METALIC_LEECH]: {
		id: Boss.BIO_METALIC_LEECH,
		boss: true,
		name: 'saboss',
		level: 80,
		elements: {
			fire: 20,
			wood: 5,
			water: 30,
			lightning: 20,
			air: 30
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 0,
		hp: 500,
		odds: 100,
		xp: 150,
		skills: [Skill.PERCEPTION, Skill.M_INITIATIVE_RESET],
		zones: [],
		canBeCaptured: false
	},
	[Boss.DEMYOM_DEFENDER]: {
		id: Boss.DEMYOM_DEFENDER,
		boss: true,
		name: 'cuzbos',
		display: 'singmu',
		size: 500,
		level: 30,
		elements: {
			fire: 10,
			wood: 20,
			water: 10,
			lightning: 10,
			air: 10
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 40,
		hp: 300,
		odds: 100,
		xp: 130,
		skills: [Skill.M_DEMYOM_ATTACK, Skill.M_DEMYOM_HEAL],
		zones: [],
		canBeCaptured: false,
		entrance: EntranceEffect.FALL
	},
	[Boss.GROTOX]: {
		// This boss has a weird patch in the source code
		// It's not implemented as it's unclear if we need it
		id: Boss.GROTOX,
		boss: true,
		name: 'frking',
		level: 30,
		xp: 30,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 40,
		bonus_defense: 30,
		resilience: 40,
		hp: 50,
		odds: 100,
		skills: [Skill.M_GROTOX],
		zones: [],
		canBeCaptured: false,
		entrance: EntranceEffect.FALL
	},
	[Boss.ANTRAXOV]: {
		id: Boss.ANTRAXOV,
		boss: true,
		name: 'muking',
		level: 30,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 40,
		bonus_defense: 30,
		resilience: 40,
		hp: 50,
		odds: 100,
		skills: [],
		zones: [],
		canBeCaptured: false,
		entrance: EntranceEffect.GROUND
	},
	[Boss.BEHEMOUNT]: {
		id: Boss.BEHEMOUNT,
		boss: true,
		name: 'behem2',
		level: 75,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 80,
		bonus_defense: 120,
		resilience: 0,
		hp: 500,
		odds: 100,
		skills: [],
		zones: [],
		canBeCaptured: false,
		// MT monsters.xml: behem2 frame="behemu"
		display: 'behemu'
	},
	[Boss.SERPETHER]: {
		id: Boss.SERPETHER,
		boss: true,
		name: 'serpe',
		// DinoLegado: bajado para que 3 Dinos de nivel 40 lo venzan la mayoría de las veces
		// (antes nivel 75, 1000 PV, +60 ataque, +110 defensa).
		level: 55,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 50,
		bonus_defense: 50,
		resilience: 0,
		hp: 750,
		xp: 500,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU, Skill.CELERITE, Skill.COUP_DOUBLE, Skill.SOURCE_DE_VIE],
		zones: [],
		canBeCaptured: false
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	[Boss.SERPETHER_2]: {
		id: Boss.SERPETHER_2,
		boss: true,
		name: 'serpe2',
		level: 75,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 70,
		bonus_defense: 120,
		resilience: 0,
		hp: 1000,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false,
		// MT monsters.xml: serpe2 frame="serpe"
		display: 'serpe'
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	[Boss.MORG]: {
		id: Boss.MORG,
		boss: true,
		name: 'morg',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 60,
		bonus_defense: 90,
		resilience: 0,
		hp: 500,
		xp: 400,
		odds: 100,
		skills: [Skill.FEU_DE_ST_ELME, Skill.FOCUS, Skill.CELERITE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.MORG_2]: {
		id: Boss.MORG_2,
		boss: true,
		name: 'morgu',
		// MT monsters.xml: morgu frame="morg"
		display: 'morg',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 60,
		bonus_defense: 90,
		resilience: 0,
		hp: 500,
		xpBonus: 10,
		odds: 100,
		skills: [Skill.FEU_DE_ST_ELME, Skill.FOCUS, Skill.CELERITE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.MUTATED_MORG]: {
		id: Boss.MUTATED_MORG,
		boss: true,
		name: 'morg2',
		level: 60,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 55,
		bonus_defense: 100,
		resilience: 0,
		hp: 800,
		xp: 500,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false,
		entrance: EntranceEffect.FALL
	},
	[Boss.GRIZORG]: {
		id: Boss.GRIZORG,
		boss: true,
		name: 'grizor',
		// DinoLegado: bajado a nivel 50 en proporción (antes nivel 80, 700 PV, +65 / +90).
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 40,
		bonus_defense: 56,
		resilience: 0,
		hp: 440,
		xp: 0,
		gold: 0,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	[Boss.GRIZOU]: {
		id: Boss.GRIZOU,
		boss: true,
		name: 'grizou',
		level: 80,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 200,
		bonus_defense: 400,
		resilience: 0,
		hp: 1000,
		xp: 0,
		gold: 0,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false,
		// MT monsters.xml: grizou frame="grizor"
		display: 'grizor'
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	[Boss.MUTATED_GRIZORG]: {
		id: Boss.MUTATED_GRIZORG,
		boss: true,
		name: 'grizo2',
		// DinoLegado: bajado a nivel 50 en proporción (antes nivel 90, 1200 PV, +120 / +150).
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 67,
		bonus_defense: 83,
		resilience: 0,
		hp: 670,
		xp: 0,
		gold: 0,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	[Boss.ULTIMATE_GRIZORG]: {
		id: Boss.ULTIMATE_GRIZORG,
		boss: true,
		name: 'grizo3',
		// DinoLegado: bajado a nivel 50 en proporción (antes nivel 99, 1800 PV, +150 / +150).
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 76,
		bonus_defense: 76,
		resilience: 0,
		hp: 910,
		xp: 0,
		gold: 0,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	[Boss.SOFIA]: {
		id: Boss.SOFIA,
		boss: true,
		name: 'sofia',
		level: 85,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 250,
		bonus_defense: 100,
		resilience: 0,
		hp: 5000,
		odds: 100,
		noMove: true,
		skills: [Skill.M_GRIZOU],
		zones: [],
		canBeCaptured: false
		// TODO not implemented
		//entrance: EntranceEffect.FIXED
	},
	// Mandragore fights at the Dino's side against the transformed Grizorg (nimba2 step 48). MT monsters.xml: mandra.
	[Boss.MANDRAGORE]: {
		id: Boss.MANDRAGORE,
		boss: true,
		name: 'mandra',
		level: 80,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 200,
		bonus_defense: 100,
		resilience: 0,
		hp: 7000,
		xp: 0,
		gold: 0,
		odds: 100,
		skills: [Skill.FOCUS, Skill.COUP_DOUBLE],
		zones: [],
		canBeCaptured: false,
		noMove: true,
		display: 'mandragore'
	},
	[Boss.CHIEF_DOROGON]: {
		id: Boss.CHIEF_DOROGON,
		boss: true,
		name: 'dorou',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 55,
		bonus_defense: 85,
		resilience: 0,
		hp: 450,
		xpBonus: 10,
		odds: 100,
		skills: [Skill.FEU_DE_ST_ELME, Skill.FOCUS, Skill.CELERITE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.MEGA_WOLF]: {
		id: Boss.MEGA_WOLF,
		boss: true,
		name: 'megawf',
		display: 'wolf',
		level: 10,
		gold: 2,
		elements: {
			fire: 7,
			wood: 7,
			water: 7,
			lightning: 7,
			air: 7
		},
		bonus_attack: 0,
		bonus_defense: 0,
		resilience: 40,
		hp: 60,
		xpBonus: 10,
		odds: 100,
		size: 150,
		dark: true,
		skills: [Skill.COUP_DOUBLE],
		zones: [],
		canBeCaptured: false
	},
	[Boss.FIODOR_PIGNIGHT]: {
		id: Boss.FIODOR_PIGNIGHT,
		boss: true,
		name: 'pign1',
		hp: 50,
		level: 15,
		elements: {
			fire: 10,
			wood: 1,
			water: 1,
			lightning: 1,
			air: 0
		},
		resilience: 40,
		odds: 100,
		skills: [Skill.BRASERO],
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:19yZFtcIipAwiq00',
		size: 150
	},
	[Boss.DIMITRI_PIGNIGHT]: {
		id: Boss.DIMITRI_PIGNIGHT,
		boss: true,
		name: 'pign2',
		hp: 50,
		level: 15,
		elements: {
			fire: 10,
			wood: 1,
			water: 1,
			lightning: 1,
			air: 0
		},
		resilience: 40,
		odds: 100,
		skills: [Skill.DETONATION],
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:19DVYpUf3pkF3M00',
		size: 150
	},
	[Boss.INTRO_DARKI_1]: {
		id: Boss.INTRO_DARKI_1,
		boss: true,
		name: 'darki1',
		hp: 500,
		elements: {
			fire: 30,
			wood: 20,
			water: 10,
			lightning: 5,
			air: 15
		},
		resilience: 0,
		xp: 0,
		gold: 0,
		odds: 100,
		level: 50,
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:0A0A03B1917200000',
		dark: true,
		size: 250
	},

	[Boss.INTRO_DARKI_2]: {
		id: Boss.INTRO_DARKI_2,
		boss: true,
		name: 'darki2',
		hp: 600,
		elements: {
			fire: 30,
			wood: 15,
			water: 10,
			lightning: 10,
			air: 5
		},
		resilience: 0,
		xp: 0,
		gold: 0,
		odds: 100,
		level: 50,
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:1A054333407200000',
		dark: true,
		size: 250
	},
	[Boss.INTRO_DARKI_3]: {
		id: Boss.INTRO_DARKI_3,
		boss: true,
		name: 'darki3',
		hp: 700,
		elements: {
			fire: 5,
			wood: 10,
			water: 35,
			lightning: 20,
			air: 10
		},
		resilience: 0,
		xp: 50,
		gold: 0,
		odds: 100,
		level: 50,
		zones: [],
		canBeCaptured: false,
		display: 'dinoz:2A0935B1627200000',
		dark: true,
		size: 350
	},
	[Boss.TAURUS]: {
		id: Boss.TAURUS,
		boss: true,
		name: 'taurus',
		hp: 1000,
		elements: {
			fire: 60,
			wood: 20,
			water: 20,
			lightning: 20,
			air: 20
		},
		resilience: 0,
		xp: 0,
		gold: 0,
		odds: 100,
		level: 90,
		zones: [],
		canBeCaptured: false,
		skills: [Skill.BOULE_DE_FEU, Skill.COULEE_DE_LAVE, Skill.VULCAIN],
		display: 'taurus'
	},
	[Boss.MONSTER_HUNT_MIMIC]: {
		id: Boss.MONSTER_HUNT_MIMIC,
		boss: true,
		name: 'mimic3',
		level: 35,
		hp: 40,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 35,
		bonus_defense: 50,
		resilience: 40,
		groups: [
			{ quantity: 0, odds: 3 },
			{ quantity: 1, odds: 1 },
			{ quantity: 2, odds: 0 },
			{ quantity: 3, odds: 0 }
		],
		odds: 0,
		xp: 80,
		zones: [],
		canBeCaptured: false,
		display: 'mimic',
		dark: true,
		size: 150
	},
	[Boss.MONSTER_HUNT_MEGA_WOLF]: {
		id: Boss.MONSTER_HUNT_MEGA_WOLF,
		boss: true,
		name: 'megaw2',
		level: 10,
		hp: 80,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 7,
		bonus_defense: 0,
		resilience: 40,
		odds: 0,
		xp: 40,
		zones: [],
		canBeCaptured: false,
		display: 'wolf',
		dark: true,
		size: 200,
		skills: [Skill.COUP_DOUBLE]
	},
	[Boss.MONSTER_HUNT_WEREZORE]: {
		id: Boss.MONSTER_HUNT_WEREZORE,
		boss: true,
		name: 'garou2',
		level: 20,
		hp: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 30,
		bonus_defense: 30,
		resilience: 40,
		odds: 0,
		xp: 90,
		zones: [],
		canBeCaptured: false,
		display: 'garouz',
		size: 150
	},
	/**
	 * MT monsters.xml: lucet «Lucette», level 200, elts 250:100, life 3000, xp 0, gold 0,
	 * skills focus:celer:quetza («Cheaté»). El Quetzu de Mandrágora: se pierde siempre
	 * en la búsqueda de Nimbao (combate guionizado, ver processDialogFight).
	 */
	[Boss.LUCETTE]: {
		id: Boss.LUCETTE,
		boss: true,
		name: 'lucet',
		level: 200,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 250,
		bonus_defense: 100,
		resilience: 0,
		hp: 3000,
		xp: 0,
		gold: 0,
		odds: 100,
		skills: [Skill.FOCUS, Skill.CELERITE],
		zones: [],
		canBeCaptured: false
	},
	/**
	 * Merodeador Extraño de Caushemesh (paso 6, con darki1 y darki4).
	 * MT monsters.xml: rodeur level="50" elts="70:30" life="400" xp="0" gold="0" balance="1" boss="1".
	 */
	[Boss.STRANGE_PROWLER]: {
		id: Boss.STRANGE_PROWLER,
		boss: true,
		name: 'rodeur',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 70,
		bonus_defense: 30,
		resilience: 40,
		hp: 400,
		xp: 0,
		gold: 0,
		odds: 100,
		zones: [],
		canBeCaptured: false
	},
	/**
	 * Colosos sueltos (pasos 28 a 30): aparecen al azar en su zona, ver caushColossus.ts.
	 * MT monsters.xml: behemu level="75" elts="90:100" skills="celer:sdevie:double" life="1000" xp="500".
	 */
	[Boss.BEHEMOTIN]: {
		id: Boss.BEHEMOTIN,
		boss: true,
		name: 'behemu',
		// DinoLegado: bajado para que 3 Dinos de nivel 40 lo venzan la mayoría de las veces
		// (antes nivel 75, 1000 PV, +90 ataque, +100 defensa).
		level: 55,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 55,
		bonus_defense: 60,
		resilience: 0,
		hp: 800,
		xp: 500,
		odds: 100,
		skills: [Skill.CELERITE, Skill.SOURCE_DE_VIE, Skill.COUP_DOUBLE],
		zones: [],
		canBeCaptured: false
	},
	/** MT monsters.xml: arcadu level="75" skills="celer:sdevie:double" elts="80:120" life="1000" xp="500". */
	[Boss.DWARF_ARCHELION]: {
		id: Boss.DWARF_ARCHELION,
		boss: true,
		name: 'arcadu',
		// DinoLegado: bajado para que 3 Dinos de nivel 40 lo venzan la mayoría de las veces
		// (antes nivel 75, 1000 PV, +80 ataque, +120 defensa).
		level: 55,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 55,
		bonus_defense: 60,
		resilience: 0,
		hp: 800,
		xp: 500,
		odds: 100,
		skills: [Skill.CELERITE, Skill.SOURCE_DE_VIE, Skill.COUP_DOUBLE],
		zones: [],
		canBeCaptured: false
	},
	/**
	 * Mandrágora no quiere ir a ver a Sofía (Caushemesh, paso 32). MT monsters.xml:
	 * mandr3 frame="mandragore" level="80" nomove="1" elts="80:140" gold="0" xp="0" life="2000".
	 */
	[Boss.MANDRAGORE_CAUSH]: {
		id: Boss.MANDRAGORE_CAUSH,
		boss: true,
		name: 'mandr3',
		// DinoLegado: bajada para pelearla en grupo (antes nivel 80, 2000 PV, +80 ataque, +140 defensa).
		level: 60,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 70,
		bonus_defense: 120,
		resilience: 0,
		hp: 1500,
		xp: 0,
		gold: 0,
		odds: 100,
		skills: [],
		zones: [],
		canBeCaptured: false,
		noMove: true,
		display: 'mandragore'
	},
	/**
	 * Belius, el Polvorón infernal, sale de la grieta (Caushemesh, paso 40). MT monsters.xml:
	 * belius level="90" elts="10:10:20:10:40" life="1000" boss="1" xp="1000" skills="sdevie:halein:rayonk:brave:acroba".
	 */
	[Boss.BELIUS]: {
		id: Boss.BELIUS,
		boss: true,
		name: 'belius',
		// DinoLegado: ajustado para que un grupo de 3 Dinos de nivel 40 gane cerca del 80 % (antes nivel 60,
		// 670 PV, elementos 7:7:13:7:27, que casi nunca se ganaba; original nivel 90, 1000 PV, 10:10:20:10:40).
		level: 50,
		elements: {
			fire: 5,
			wood: 5,
			water: 10,
			lightning: 5,
			air: 20
		},
		resilience: 0,
		hp: 400,
		xp: 1000,
		odds: 100,
		skills: [Skill.SOURCE_DE_VIE, Skill.HALEINE_FETIVE, Skill.RAYON_KAAR_SHER, Skill.BRAVE, Skill.ACROBATE],
		zones: [],
		canBeCaptured: false,
		display: 'belius'
	},
	/**
	 * Belius vuelve con Taurus; Mandrágora y Sofía pelean al lado del Dino (paso 41). MT monsters.xml:
	 * beliu2 frame="belius" level="90" elts="10:10:20:10:40" life="1500" xp="0" gold="0".
	 */
	[Boss.BELIUS_2]: {
		id: Boss.BELIUS_2,
		boss: true,
		name: 'beliu2',
		// DinoLegado: bajado junto con Taurus 2 para que los Dinos del jugador sobrevivan al combate final
		// (antes nivel 90, 1500 PV, elementos 10:10:20:10:40).
		level: 55,
		elements: {
			fire: 4,
			wood: 4,
			water: 8,
			lightning: 4,
			air: 16
		},
		resilience: 0,
		hp: 750,
		xp: 0,
		gold: 0,
		odds: 100,
		skills: [Skill.SOURCE_DE_VIE, Skill.HALEINE_FETIVE, Skill.RAYON_KAAR_SHER, Skill.BRAVE, Skill.ACROBATE],
		zones: [],
		canBeCaptured: false,
		display: 'belius'
	},
	/**
	 * MT monsters.xml: tauru2 frame="taurus" level="90" elts="40:10:10:10:10" life="2000" xp="0" gold="0"
	 * skills="bdefeu:coulee:meteor:brave:acroba".
	 */
	[Boss.TAURUS_2]: {
		id: Boss.TAURUS_2,
		boss: true,
		name: 'tauru2',
		// DinoLegado: el combate final se ganaba siempre gracias a Mandrágora y Sofía, pero los Dinos del
		// jugador morían en todos. Bajado para que un grupo de 3 Dinos de nivel 40 suela sobrevivir
		// (antes nivel 90, 2000 PV, elementos 40:10:10:10:10).
		level: 55,
		elements: {
			fire: 16,
			wood: 4,
			water: 4,
			lightning: 4,
			air: 4
		},
		resilience: 0,
		hp: 1000,
		xp: 0,
		gold: 0,
		odds: 100,
		skills: [Skill.BOULE_DE_FEU, Skill.COULEE_DE_LAVE, Skill.METEORES, Skill.BRAVE, Skill.ACROBATE],
		zones: [],
		canBeCaptured: false,
		display: 'taurus'
	},
	/**
	 * Espíritu de Rhubarbapapa (Templo Celeste). MT monsters.xml: rhubar level="75" elts="100:120" life="1200"
	 * xp="800" skills="bdefeu:focus:double:gromst:esquiv" nomove="1". `gromst` es la resistencia de los
	 * Gromsters: aquí, como en ellos, `resilience` 40.
	 */
	[Boss.RHUBARBAPAPA]: {
		id: Boss.RHUBARBAPAPA,
		boss: true,
		name: 'rhubar',
		level: 75,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 100,
		bonus_defense: 120,
		resilience: 40,
		hp: 1200,
		xp: 800,
		odds: 100,
		noMove: true,
		skills: [Skill.BOULE_DE_FEU, Skill.CONCENTRATION, Skill.COUP_DOUBLE, Skill.ESQUIVE],
		zones: [],
		canBeCaptured: false
	},
	/**
	 * Biosha, el jefe del evento «Bioshas Atack». Su vida es una sola para todo el servidor:
	 * cada ataque empieza con la que le queda (`hp`) sobre la total (`maxHp`). Las demás estadísticas son las
	 * del Venerable, con algo más de defensa, y su Ráfaga binaria pega como el ataque de este.
	 */
	[Boss.BIOSHA]: {
		id: Boss.BIOSHA,
		boss: true,
		name: 'biosha',
		level: 50,
		elements: {
			fire: 0,
			wood: 0,
			water: 0,
			lightning: 0,
			air: 0
		},
		bonus_attack: 0,
		// The Venerable has 60: with it, the strongest groups ended with him too soon.
		bonus_defense: 80,
		resilience: 0,
		hp: BIOSHA_MAX_HP,
		maxHp: BIOSHA_MAX_HP,
		// The XP of about an ordinary fight, before BIOSHA_XP_MULTIPLIER, and 15 % more gold than one.
		xp: 20,
		gold: 1.15,
		odds: 0,
		skills: [Skill.M_BIOSHA_BINARY],
		zones: [],
		canBeCaptured: false,
		noMove: true,
		entrance: EntranceEffect.FALL
	}
};
