import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { bossList } from '@dinorpg/core/models/monster/bossList.js';
import { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { placeListv2 } from '@dinorpg/core/models/place/placeListv2.js';
import {
	CAUSH_COLOSSUS_ODDS,
	CAUSH_COLOSSUS_VICTORIES,
	CaushColossus,
	caushColossusTag,
	countCaushColossusVictories,
	getCaushColossusByPlace,
	isCaushColossusHunt
} from '@dinorpg/core/models/scenarios/data/caushColossus.js';
import { CAUSH_SCENARIO_KEY } from '@dinorpg/core/models/scenarios/data/caushScenario.js';

import { Prisma, Role } from '../../../../prisma/index.js';
import gameConfig from '../../config/game.config.js';
import {
	getUserScenarioProgression,
	incrementUserScenarioProgression
} from '../Controller/scenarioProgress.controller.js';

type Db = Prisma.TransactionClient;

export type CaushColossusEncounter = {
	colossus: CaushColossus;
	monster: MonsterFiche;
	/** Victorias que la cuenta ya tenía contra este Coloso antes del combate. */
	victories: number;
};

/**
 * Caza de los Colosos (caush 28 a 30): decide si el combate que empieza en `placeId` es contra el
 * Coloso de esa zona. Ver caushColossus.ts del núcleo para la regla original.
 */
export async function rollCaushColossus(
	db: Db,
	userId: string,
	placeId: PlaceEnum,
	random: () => number = Math.random
): Promise<CaushColossusEncounter | null> {
	if (!gameConfig.world.activeFeatures.includes(CAUSH_SCENARIO_KEY)) return null;
	const colossus = getCaushColossusByPlace(placeListv2[placeId]);
	if (!colossus) return null;
	const { progression } = await getUserScenarioProgression(db, userId, CAUSH_SCENARIO_KEY);
	if (!isCaushColossusHunt(progression)) return null;
	const tags = await db.userTag.findMany({
		where: { userId, tag: { startsWith: `caush_${colossus.key}_` } },
		select: { tag: true }
	});
	const victories = countCaushColossusVictories(
		tags.map(entry => entry.tag),
		colossus.key
	);
	if (victories >= CAUSH_COLOSSUS_VICTORIES) return null;
	const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
	const isAdmin = user?.role === Role.ADMIN || user?.role === Role.SUPER_ADMIN;
	if (!isAdmin && Math.floor(random() * CAUSH_COLOSSUS_ODDS) !== 0) return null;
	return { colossus, monster: bossList[colossus.boss], victories };
}

/** Apunta una victoria. Devuelve true si era la tercera: el Coloso cae y la búsqueda sube un paso. */
export async function recordCaushColossusVictory(
	tx: Db,
	userId: string,
	encounter: CaushColossusEncounter
): Promise<boolean> {
	const victory = encounter.victories + 1;
	const saved = await tx.userTag.createMany({
		data: [{ userId, tag: caushColossusTag(encounter.colossus.key, victory) }],
		skipDuplicates: true
	});
	const eradicated = victory >= CAUSH_COLOSSUS_VICTORIES;
	if (eradicated && saved.count === 1) {
		await incrementUserScenarioProgression(tx, { userId, scenarioKey: CAUSH_SCENARIO_KEY, delta: 1 });
	}
	return eradicated;
}
