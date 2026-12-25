import { type GameConfig, INITIAL_GOLD } from '@dinorpg/core/models/game/gameConfig.js';
import { GameEvent, GameEventSchedule, GameTheme } from '@dinorpg/core/models/game/gameEvents.js';

import { GLOBAL } from '../context.js';

type GameEnv = 'development' | 'production';

const events = [
	{
		event: GameEvent.BIRTHDAY,
		start: {
			month: 6,
			day: 1
		},
		end: {
			month: 6,
			day: 30
		},
		theme: GameTheme.BIRTHDAY
	},
	{
		event: GameEvent.CHRISTMAS,
		start: {
			month: 12,
			day: 1
		},
		end: {
			month: 12,
			day: 25
		},
		theme: GameTheme.CHRISTMAS
	},
	{
		event: GameEvent.EASTER,
		schedule: GameEventSchedule.EASTER,
		theme: GameTheme.EASTER
	},
	{
		event: GameEvent.VALENTINE,
		start: {
			month: 2,
			day: 11
		},
		end: {
			month: 2,
			day: 17
		},
		theme: GameTheme.VALENTINE
	}
] satisfies GameConfig['events'];

const gameConfig: Record<GameEnv, GameConfig> = {
	development: {
		dinoz: {
			maxLevel: 80,
			maxQuantity: 18,
			initialMaxLevel: 50
		},
		shop: {
			dinozNumber: 30
			//buyableQuetzu: 6
		},
		world: {
			disableSwampMovementBlock: true,
			disableSwampFightRules: false,
			allowNewInterdojoEditions: false,
			activeFeatures: [
				'starquest',
				'dojo',
				'intro',
				'cavmagnet',
				'kabuki',
				'clinik',
				'katatombs',
				'nimbao',
				'nimba2',
				'caush',
				'invoc',
				'gulom',
				'roi',
				'mine',
				'alzaim',
				'fmedal',
				// Cine Paradino: el único camino al Puesto de Guardia y al Castillo de Dinovilla.
				'cinema',
				// Isla de Jazz: solo en desarrollo hasta que su búsqueda esté lista.
				'jazz'
			]
		},
		general: {
			initialMoney: INITIAL_GOLD,
			initialTreasureTicket: 500,
			starterPack: [
				{ itemId: 1, quantity: 999 }, // potion irma
				{ itemId: 2, quantity: 10 }, // potion d'ange
				{ itemId: 3, quantity: 10 }, // nuage burger
				{ itemId: 4, quantity: 10 }, // pain chaud
				{ itemId: 5, quantity: 10 }, // tarte
				{ itemId: 997, quantity: 25 } // daily ticket
			],
			gameTimeZone: 'UTC'
		},
		events
	},
	production: {
		dinoz: {
			maxLevel: 80,
			maxQuantity: 18,
			initialMaxLevel: 50
		},
		shop: {
			dinozNumber: 30
			//buyableQuetzu: 6
		},
		world: {
			disableSwampMovementBlock: false,
			disableSwampFightRules: true,
			allowNewInterdojoEditions: false,
			activeFeatures: [
				'starquest',
				'dojo',
				'intro',
				'cavmagnet',
				'kabuki',
				'clinik',
				'nimbao',
				'nimba2',
				'caush',
				'invoc',
				'gulom',
				'roi',
				'mine',
				'alzaim',
				'fmedal',
				// Cine Paradino: el único camino al Puesto de Guardia y al Castillo de Dinovilla.
				'cinema'
			]
		},
		general: {
			initialMoney: INITIAL_GOLD,
			initialTreasureTicket: 30,
			starterPack: [
				{ itemId: 1, quantity: 20 }, // potion irma
				{ itemId: 2, quantity: 5 }, // potion d'ange
				{ itemId: 3, quantity: 5 }, // nuage burger
				{ itemId: 4, quantity: 1 }, // pain chaud
				{ itemId: 5, quantity: 2 }, // tarte
				{ itemId: 997, quantity: 25 } // daily ticket
			],
			gameTimeZone: 'UTC'
		},
		events
	}
};

const isPublicBeta = process.env.DINOLEGADO_PUBLIC_BETA === '1';
const env: GameEnv = GLOBAL.config.isProduction || isPublicBeta ? 'production' : 'development';
const selectedConfig = gameConfig[env];

// Enable MONISL in official production without changing any existing feature or the public beta.
if (env === 'production' && !isPublicBeta && !selectedConfig.world.activeFeatures.includes('monisl')) {
	selectedConfig.world.activeFeatures.push('monisl');
}

export default selectedConfig;
