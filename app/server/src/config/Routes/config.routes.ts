import type { PublicBrandConfig, PublicGameConfig } from '@dinorpg/core/models/game/publicGameConfig.js';
import type { FastifyInstance } from 'fastify';

import { nextClanWarStart } from '../../Clan/Service/clanWar.service.js';
import {
	getActiveGameEvents,
	getCurrentGameTheme,
	isEventEndingInDays
} from '../../GameEvent/Service/gameEvent.service.js';
import gameConfig from '../game.config.js';
import { getBrandVariant } from '../Service/brandVariant.service.js';

export async function configRoutes(app: FastifyInstance) {
	app.get('/brand', async (_request, reply): Promise<PublicBrandConfig> => {
		reply.header('Cache-Control', 'no-store');
		return { variant: getBrandVariant() };
	});

	app.get('/config', async (): Promise<PublicGameConfig> => {
		const clanWarEnabled = gameConfig.world.clanWarEnabled === true;
		return {
			appearance: {
				theme: getCurrentGameTheme()
			},
			activeEvents: getActiveGameEvents(),
			isEventLockActive: isEventEndingInDays(10),
			clanChampionshipEnabled: gameConfig.world.clanChampionshipEnabled === true,
			clanWarEnabled,
			clanWarStartAt: clanWarEnabled ? await nextClanWarStart() : null
		};
	});
}
