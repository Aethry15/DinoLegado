import { BANK_EXCHANGE_RATE_JOB_KEY } from '@dinorpg/core/models/bank/constants.js';
import {
	GAME_LOG_MAINTENANCE_INTERVAL_MS,
	GAME_LOG_MAINTENANCE_JOB_KEY
} from '@dinorpg/core/models/gamelog/constants.js';
import { MARKET_EXPIRATION_INTERVAL_MS, MARKET_EXPIRATION_JOB_KEY } from '@dinorpg/core/models/market/constants.js';
import { WAND_DUEL_DURATION_MS } from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { BIOSHA_EVENT_JOB_KEY } from '../Biosha/Service/bioshaEvent.service.js';
import { CLAN_BATTLE_JOB_KEY } from '../Clan/Service/clanBattle.service.js';
import { CLAN_WAR_JOB_KEY } from '../Clan/Service/clanWar.service.js';
import { SPECIAL_REINCARNATION_YEAR_JOB_KEY } from '../Dinoz/Service/specialReincarnationYear.service.js';
import { getNextMarketOfferExpirationDate } from '../Market/Service/expireMarketOffers.service.js';
import {
	MONSTER_HUNT_LIFECYCLE_JOB_KEY,
	MonsterHuntManager
} from '../MonsterHunt/Controller/monsterHuntManager.controller.js';
import { prisma } from '../prisma.js';
import { DEMON_CEMETERY_JOB_INTERVAL_MS, DEMON_CEMETERY_JOB_KEY } from '../Shop/Service/demonCemetery.service.js';
import {
	TOURNAMENT_FINALS_R0_JOB_KEY,
	TOURNAMENT_FINALS_R1_JOB_KEY,
	TOURNAMENT_FINALS_R2_JOB_KEY,
	TOURNAMENT_FINALS_R3_JOB_KEY,
	TOURNAMENT_FINALS_R4_JOB_KEY,
	TOURNAMENT_INIT_JOB_KEY,
	TOURNAMENT_POOLS_R0_JOB_KEY,
	TOURNAMENT_POOLS_R1_JOB_KEY,
	TOURNAMENT_POOLS_R2_JOB_KEY,
	TOURNAMENT_POOLS_START_JOB_KEY
} from '../utils/tournamentManager.js';
import { WAND_DUEL_JOB_KEY } from '../WandDuel/Service/wandDuelEvent.service.js';
import { nextDailyAtUtc, nextWeeklyAtUtc } from './helpers/time.js';

export async function ensureJobsExist(
	clanChampionshipEnabled = false,
	bioshaStart: Date | null = null,
	wandDuelStart: Date | null = null,
	clanWarEnabled = false
) {
	// Bioshas Atack: with a start date, or until the last one is closed and its prizes are given.
	if (bioshaStart || (await prisma.bioshaEvent.count({ where: { rewardedAt: null } }))) {
		await prisma.jobDefinition.upsert({
			where: { key: BIOSHA_EVENT_JOB_KEY },
			create: {
				key: BIOSHA_EVENT_JOB_KEY,
				name: 'Bioshas Atack: start, news, ending and prizes',
				type: 'INTERVAL',
				timezone: 'UTC',
				intervalMs: 60_000,
				nextRunAt: new Date(),
				lockTimeoutS: 120,
				enabled: true
			},
			update: { enabled: true }
		});
	} else {
		await prisma.jobDefinition.updateMany({
			where: { key: BIOSHA_EVENT_JOB_KEY, enabled: true },
			data: { enabled: false }
		});
	}
	// Duel of the wands: until its two days go by, or the last one is closed and its prizes are given.
	const wandDuelAhead = wandDuelStart && Date.now() < wandDuelStart.getTime() + WAND_DUEL_DURATION_MS;
	if (wandDuelAhead || (await prisma.wandDuelEvent.count({ where: { rewardedAt: null } }))) {
		await prisma.jobDefinition.upsert({
			where: { key: WAND_DUEL_JOB_KEY },
			create: {
				key: WAND_DUEL_JOB_KEY,
				name: 'Duel of the wands: start, news, ending and prizes',
				type: 'INTERVAL',
				timezone: 'UTC',
				intervalMs: 60_000,
				nextRunAt: new Date(),
				lockTimeoutS: 120,
				enabled: true
			},
			update: { enabled: true }
		});
	} else {
		await prisma.jobDefinition.updateMany({
			where: { key: WAND_DUEL_JOB_KEY, enabled: true },
			data: { enabled: false }
		});
	}
	if (clanChampionshipEnabled) {
		await prisma.jobDefinition.upsert({
			where: { key: CLAN_BATTLE_JOB_KEY },
			create: {
				key: CLAN_BATTLE_JOB_KEY,
				name: 'Clan battles: score counts and endings',
				type: 'INTERVAL',
				timezone: 'UTC',
				intervalMs: 60_000,
				nextRunAt: new Date(),
				lockTimeoutS: 120,
				enabled: true
			},
			update: { enabled: true }
		});
	} else {
		await prisma.jobDefinition.updateMany({
			where: { key: CLAN_BATTLE_JOB_KEY, enabled: true },
			data: { enabled: false }
		});
	}
	if (clanWarEnabled) {
		await prisma.jobDefinition.upsert({
			where: { key: CLAN_WAR_JOB_KEY },
			create: {
				key: CLAN_WAR_JOB_KEY,
				name: 'Clan war: castles rebuilt, wars over and seasons',
				type: 'INTERVAL',
				timezone: 'UTC',
				intervalMs: 60_000,
				nextRunAt: new Date(),
				lockTimeoutS: 120,
				enabled: true
			},
			update: { enabled: true }
		});
	} else {
		await prisma.jobDefinition.updateMany({
			where: { key: CLAN_WAR_JOB_KEY, enabled: true },
			data: { enabled: false }
		});
	}
	// Dinoz shop
	await prisma.jobDefinition.upsert({
		where: { key: 'reset-dinoz-shop' },
		create: {
			key: 'reset-dinoz-shop',
			name: 'Reset Dinoz Shop',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 0,
			nextRunAt: nextDailyAtUtc(0, 0),
			enabled: true
		},
		update: {}
	});
	// Devourer Midnight Reset
	await prisma.jobDefinition.upsert({
		where: { key: 'devourer-midnight-reset' },
		create: {
			key: 'devourer-midnight-reset',
			name: 'Reset Devourer attacks and reward controllers',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 0,
			nextRunAt: nextDailyAtUtc(0, 0),
			enabled: true
		},
		update: {}
	});
	// Stop legacy scheduling without replacing its history.
	await prisma.jobDefinition.updateMany({
		where: { key: BANK_EXCHANGE_RATE_JOB_KEY, enabled: true },
		data: { enabled: false }
	});
	// Itinerant Merchant
	await prisma.jobDefinition.upsert({
		where: { key: 'itinerant-merchant-move' },
		create: {
			key: 'itinerant-merchant-move',
			name: 'Move itinerant merchant (weekly)',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 0,
			nextRunAt: nextDailyAtUtc(0, 0),
			enabled: true
		},
		update: {}
	});
	// Heal fountain
	await prisma.jobDefinition.upsert({
		where: { key: 'heal-fountain-pearl-dinoz' },
		create: {
			key: 'heal-fountain-pearl-dinoz',
			name: 'Heal Fountain of Youth Dinoz for Pearl owners',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 0,
			nextRunAt: nextDailyAtUtc(0, 0),
			enabled: true
		},
		update: {}
	});
	// Recharge magic scales
	await prisma.jobDefinition.upsert({
		where: { key: 'recharge-magic-scales' },
		create: {
			key: 'recharge-magic-scales',
			name: 'Recharge discharged magic scales',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 0,
			nextRunAt: nextDailyAtUtc(0, 0),
			enabled: true
		},
		update: {}
	});
	// Offers Market
	const nextMarketExpiration = await getNextMarketOfferExpirationDate();
	await prisma.jobDefinition.upsert({
		where: {
			key: MARKET_EXPIRATION_JOB_KEY
		},
		create: {
			key: MARKET_EXPIRATION_JOB_KEY,
			name: 'Expire market offers',
			type: 'INTERVAL',
			timezone: 'UTC',
			intervalMs: null,
			nextRunAt: nextMarketExpiration,
			lockTimeoutS: 30,
			enabled: true
		},
		update: {
			type: 'INTERVAL',
			intervalMs: null,
			nextRunAt: nextMarketExpiration,
			lockTimeoutS: 30,
			enabled: true
		}
	});
	// Gamelog
	await prisma.jobDefinition.upsert({
		where: {
			key: GAME_LOG_MAINTENANCE_JOB_KEY
		},
		create: {
			key: GAME_LOG_MAINTENANCE_JOB_KEY,
			name: 'Aggregate and purge game logs',
			type: 'INTERVAL',
			timezone: 'UTC',
			intervalMs: GAME_LOG_MAINTENANCE_INTERVAL_MS,
			nextRunAt: new Date(Date.now() + GAME_LOG_MAINTENANCE_INTERVAL_MS),
			lockTimeoutS: 300,
			enabled: true
		},
		update: {
			type: 'INTERVAL',
			intervalMs: GAME_LOG_MAINTENANCE_INTERVAL_MS,
			lockTimeoutS: 300,
			enabled: true
		}
	});
	// Special reincarnations given back each January 1st
	await prisma.jobDefinition.upsert({
		where: { key: SPECIAL_REINCARNATION_YEAR_JOB_KEY },
		create: {
			key: SPECIAL_REINCARNATION_YEAR_JOB_KEY,
			name: 'Give special reincarnations back each January 1st',
			type: 'INTERVAL',
			timezone: 'UTC',
			intervalMs: 60_000,
			nextRunAt: new Date(),
			lockTimeoutS: 300,
			enabled: true
		},
		update: {}
	});
	// Demon shop cemetery
	await prisma.jobDefinition.upsert({
		where: { key: DEMON_CEMETERY_JOB_KEY },
		create: {
			key: DEMON_CEMETERY_JOB_KEY,
			name: 'Delete the Dinoz sacrificed more than 30 days ago',
			type: 'INTERVAL',
			timezone: 'UTC',
			intervalMs: DEMON_CEMETERY_JOB_INTERVAL_MS,
			nextRunAt: new Date(Date.now() + DEMON_CEMETERY_JOB_INTERVAL_MS),
			lockTimeoutS: 300,
			enabled: true
		},
		update: {}
	});
	//TID
	await prisma.jobDefinition.upsert({
		where: { key: 'reset-dojo-challenge' },
		create: {
			key: 'reset-dojo-challenge',
			name: 'Reset Dojo Challenge',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 0,
			nextRunAt: nextDailyAtUtc(0, 0),
			enabled: true
		},
		update: {}
	});
	// Xmas Events News
	await prisma.jobDefinition.upsert({
		where: { key: 'check-event-news' },
		create: {
			key: 'check-event-news',
			name: 'Check Event News',
			type: 'DAILY_AT',
			timezone: 'UTC',
			dailyHour: 0,
			dailyMinute: 1,
			nextRunAt: nextDailyAtUtc(0, 1),
			enabled: true
		},
		update: {
			dailyMinute: 1,
			nextRunAt: nextDailyAtUtc(0, 1)
		}
	});
	// Monster Hunt
	const nextMonsterHuntLifecycle = await MonsterHuntManager.getNextLifecycleDate();

	await prisma.jobDefinition.upsert({
		where: {
			key: MONSTER_HUNT_LIFECYCLE_JOB_KEY
		},

		create: {
			key: MONSTER_HUNT_LIFECYCLE_JOB_KEY,
			name: 'Monster Hunt — lifecycle',

			type: 'INTERVAL',
			timezone: 'UTC',

			/*
			 * The handler explicitly returns the next transition date.
			 */
			intervalMs: null,

			nextRunAt: nextMonsterHuntLifecycle ?? new Date(Date.now() + 24 * 60 * 60 * 1000),

			lockTimeoutS: 60,
			enabled: true
		},

		update: {
			type: 'INTERVAL',
			intervalMs: null,
			nextRunAt: nextMonsterHuntLifecycle ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
			lockTimeoutS: 60,
			enabled: true
		}
	});
	// TID
	const tournamentJobs = [
		{ key: TOURNAMENT_INIT_JOB_KEY, name: 'Tournament — init qualifications', dayOfWeek: 1, hour: 0, minute: 0 },
		{
			key: TOURNAMENT_POOLS_START_JOB_KEY,
			name: 'Tournament — draw',
			dayOfWeek: 1,
			hour: 0,
			minute: 0
		},
		{ key: TOURNAMENT_POOLS_R0_JOB_KEY, name: 'Tournament — pool round 0', dayOfWeek: 1, hour: 6, minute: 0 },
		{ key: TOURNAMENT_POOLS_R1_JOB_KEY, name: 'Tournament — pool round 1', dayOfWeek: 1, hour: 12, minute: 0 },
		{
			key: TOURNAMENT_POOLS_R2_JOB_KEY,
			name: 'Tournament — pool round 2 + bracket',
			dayOfWeek: 2,
			hour: 12,
			minute: 0
		},
		{ key: TOURNAMENT_FINALS_R0_JOB_KEY, name: 'Tournament — finals 1/16', dayOfWeek: 3, hour: 12, minute: 0 },
		{ key: TOURNAMENT_FINALS_R1_JOB_KEY, name: 'Tournament — finals 1/8', dayOfWeek: 4, hour: 12, minute: 0 },
		{ key: TOURNAMENT_FINALS_R2_JOB_KEY, name: 'Tournament — finals QF', dayOfWeek: 5, hour: 12, minute: 0 },
		{ key: TOURNAMENT_FINALS_R3_JOB_KEY, name: 'Tournament — finals SF', dayOfWeek: 6, hour: 12, minute: 0 },
		{ key: TOURNAMENT_FINALS_R4_JOB_KEY, name: 'Tournament — finals Final', dayOfWeek: 0, hour: 12, minute: 0 }
	];
	for (const job of tournamentJobs) {
		await prisma.jobDefinition.upsert({
			where: { key: job.key },
			create: {
				key: job.key,
				name: job.name,
				type: 'DAILY_AT',
				timezone: 'UTC',
				dailyHour: job.hour,
				dailyMinute: job.minute,
				nextRunAt: nextWeeklyAtUtc(job.dayOfWeek, job.hour, job.minute),
				lockTimeoutS: 300,
				enabled: false
			},
			update: job.key === TOURNAMENT_INIT_JOB_KEY ? { enabled: false } : {}
		});
	}
}
