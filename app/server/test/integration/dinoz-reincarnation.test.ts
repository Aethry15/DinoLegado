import { readFileSync } from 'node:fs';

import { clanEggRaces } from '@dinorpg/core/models/clan/clanEgg.js';
import { raceList } from '@dinorpg/core/models/dinoz/raceList.js';
import { DinozStatusId } from '@dinorpg/core/models/dinoz/statusList.js';
import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { RaceEnum } from '@dinorpg/core/models/enums/Race.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { Skill } from '@dinorpg/core/models/skills/skillList.js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ACCESS_TOKEN_COOKIE } from '../../src/config/cookie.js';
import { prisma } from '../../src/prisma.js';
import buildServer from '../../src/server.js';
import { createAccountSessionTx } from '../../src/User/Service/accountSession.service.js';
import { initializeDinoz } from '../../src/utils/dinoz/initializeDinoz.js';
import { cleanDatabase } from '../helpers/database.js';
import { createTestDinoz } from '../helpers/factories/dinoz.factory.js';
import { createTestUser } from '../helpers/factories/user.factory.js';

let server: FastifyInstance;

const EQUIPPED_ITEM_ID = itemList[Item.POTION_IRMA].itemId;

beforeAll(async () => {
	server = await buildServer({
		startBackgroundJobs: false
	});
	await server.ready();
});

beforeEach(async () => {
	await cleanDatabase();
});

afterAll(async () => {
	await server.close();
});

async function createPlayerSessionCookie(userId: string): Promise<string> {
	const token = await prisma.$transaction(tx => createAccountSessionTx(tx, userId));
	return `${ACCESS_TOKEN_COOKIE}=${token}`;
}

async function prepareRanking(userId: string, level: number): Promise<void> {
	await prisma.ranking.update({
		where: {
			userId
		},
		data: {
			dinozCount: 1,
			points: level,
			average: level
		}
	});
}

async function addReincarnationSkill(dinozId: number): Promise<void> {
	await prisma.dinozSkills.create({
		data: {
			dinozId,
			skillId: Skill.REINCARNATION
		}
	});
}

async function equipTestItem(dinozId: number): Promise<void> {
	await prisma.dinozItems.create({
		data: {
			dinozId,
			itemId: EQUIPPED_ITEM_ID
		}
	});
}

async function getGold(userId: string): Promise<number> {
	const wallet = await prisma.userWallet.findUniqueOrThrow({
		where: {
			userId_type: {
				userId,
				type: 'GOLD'
			}
		}
	});
	return wallet.amount;
}

async function getInventoryQuantity(userId: string): Promise<number> {
	const item = await prisma.userItems.findUnique({
		where: {
			itemId_userId: {
				userId,
				itemId: EQUIPPED_ITEM_ID
			}
		}
	});
	return item?.quantity ?? 0;
}

describe('Dinoz reincarnation', () => {
	it.each([
		[RaceEnum.WINKS_DEMON, false, [Skill.DUR_A_CUIRE, Skill.COQUE]],
		[RaceEnum.PIGMOU_DEMON, true, [Skill.CHARGE_PIGMOU, Skill.CHARGE_CORNUE]],
		[RaceEnum.KABUKI_DEMON, false, [Skill.INSAISISSABLE, Skill.ORIGINE_CAUSHEMESHENNE]],
		[RaceEnum.MOUEFFE_DEMON, false, [Skill.FORCE_DE_LUMIERE]],
		[RaceEnum.PLANAILLE_DEMON, false, [Skill.FORCE_DES_TENEBRES]],
		[RaceEnum.GORILLOZ_DEMON, false, [Skill.GROS_COSTAUD]],
		[RaceEnum.WANWAN_DEMON, false, [Skill.FRENESIE_COLLECTIVE]]
	] as const)('restores unranked demon race %i, keepSeed=%s', async (raceId, keepSeed, innate) => {
		const user = await createTestUser({ withTutorial: false });
		await prepareRanking(user.id, 40);
		const race = raceList[raceId];
		const display = race.swfLetter + '12345678901000';
		const { id, status } = await prisma.dinoz.create({
			data: {
				...initializeDinoz(race, user.id, display),
				level: 40,
				skills: { create: [...innate, Skill.REINCARNATION, Skill.FOCUS].map(skillId => ({ skillId })) }
			},
			include: { status: { select: { statusId: true } } }
		});
		expect(status).toEqual([{ statusId: DinozStatusId.DEMON }]);
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${id}`,
			headers: { cookie: await createPlayerSessionCookie(user.id) },
			payload: keepSeed ? { keepSeed, expectedPrice: 100_000 } : { keepSeed }
		});
		expect(response.statusCode).toBe(200);
		const dino = await prisma.dinoz.findUniqueOrThrow({ where: { id }, include: { skills: true, status: true } });
		expect(dino.skills.map(s => s.skillId).sort()).toEqual([...innate].sort());
		expect(dino.skills.every(s => s.state)).toBe(true);
		const marker = keepSeed ? DinozStatusId.SPECIAL_REINCARNATION : DinozStatusId.REINCARNATION;
		expect(dino.status.map(s => s.statusId).sort()).toEqual([DinozStatusId.DEMON, marker].sort());
		expect(dino).toMatchObject({ raceId, display, level: 1, clanEggRank: null, maxLife: 100 });
		expect(dino.nbrUpFire + dino.nbrUpWood + dino.nbrUpWater + dino.nbrUpLightning + dino.nbrUpAir).toBe(
			race.nbrFire + race.nbrWood + race.nbrWater + race.nbrLightning + race.nbrAir + 5
		);
	});

	it.each([
		['S', Item.CLAN_EGG_S, RaceEnum.WINKS_DEMON],
		['SS', Item.CLAN_EGG_SS, RaceEnum.WINKS_DEMON],
		['SSS', Item.CLAN_EGG_SSS, RaceEnum.WINKS_DEMON],
		['S', Item.CLAN_EGG_S, RaceEnum.PIGMOU_DEMON],
		['SS', Item.CLAN_EGG_SS, RaceEnum.PIGMOU_DEMON],
		['SSS', Item.CLAN_EGG_SSS, RaceEnum.PIGMOU_DEMON]
	] as const)(
		'keeps both Void skills and the demon status from %s egg %i through reincarnation (race %i)',
		async (rank, itemId, raceId) => {
			const user = await createTestUser({ withTutorial: false });
			const owner = await createTestDinoz({ userId: user.id });
			await prisma.userItems.create({ data: { userId: user.id, itemId, quantity: 1 } });
			const cookie = await createPlayerSessionCookie(user.id);
			const races = clanEggRaces(rank);
			const roll = vi.spyOn(Math, 'random').mockReturnValue((races.indexOf(raceId) + 0.5) / races.length);
			const response = await server.inject({
				method: 'GET',
				url: `/api/inventory/${owner.id}/${itemId}`,
				headers: { cookie }
			});
			roll.mockRestore();
			expect(response.statusCode).toBe(200);
			const { createdDinoz } = response.json();
			const id = createdDinoz.id;
			const readDino = () => prisma.dinoz.findUniqueOrThrow({ where: { id }, include: { status: true, skills: true } });
			const born = await readDino();
			const innate =
				raceId === RaceEnum.WINKS_DEMON ? [Skill.COQUE, Skill.DUR_A_CUIRE] : [Skill.CHARGE_CORNUE, Skill.CHARGE_PIGMOU];
			expect(born).toMatchObject({ raceId, clanEggRank: rank, maxLife: 150 });
			expect(born.status.map(s => s.statusId)).toEqual([DinozStatusId.DEMON]);
			expect(createdDinoz.status).toEqual([{ statusId: DinozStatusId.DEMON }]);
			expect(born.skills.map(s => s.skillId).sort()).toEqual(innate);
			expect(createdDinoz.skills.map((s: { skillId: number }) => s.skillId).sort()).toEqual(innate);
			await prisma.dinoz.update({ where: { id }, data: { level: rank === 'SS' ? 50 : 40 } });
			await prepareRanking(user.id, 40);
			await addReincarnationSkill(id);
			const keepSeed = rank === 'SS';
			const result = await server.inject({
				method: 'PUT',
				url: `/api/dinoz/reincarnate/${id}`,
				headers: { cookie },
				payload: keepSeed ? { keepSeed, expectedPrice: 100_000 } : { keepSeed }
			});
			expect(result.statusCode).toBe(200);
			const reborn = await readDino();
			expect(reborn).toMatchObject({ raceId, clanEggRank: rank, level: 1, maxLife: 150, display: born.display });
			expect(reborn.skills.map(s => s.skillId).sort()).toEqual(innate);
			const marker = keepSeed ? DinozStatusId.SPECIAL_REINCARNATION : DinozStatusId.REINCARNATION;
			expect(reborn.status.map(s => s.statusId).sort()).toEqual([DinozStatusId.DEMON, marker].sort());
		}
	);

	it('repairs old demons once without changing progression, ordinary races or disabled skills', async () => {
		const user = await createTestUser({ withTutorial: false });
		const userId = user.id;
		const winks = await createTestDinoz({
			userId,
			raceId: RaceEnum.WINKS_DEMON,
			display: '2912345678901000',
			level: 29,
			experience: 43
		});
		const pigmou = await createTestDinoz({ userId, raceId: RaceEnum.PIGMOU_DEMON, display: '1012345678901000' });
		const egg = await createTestDinoz({ userId, raceId: RaceEnum.WINKS_DEMON, display: '2A12345678901G00' });
		const normal = await createTestDinoz({ userId, raceId: RaceEnum.WINKS });
		await prisma.dinoz.update({ where: { id: egg.id }, data: { clanEggRank: 'SSS' } });
		await prisma.dinozStatus.createMany({
			data: [
				{ dinozId: winks.id, statusId: DinozStatusId.REINCARNATION },
				{ dinozId: pigmou.id, statusId: DinozStatusId.SPECIAL_REINCARNATION },
				{ dinozId: egg.id, statusId: DinozStatusId.DEMON },
				{ dinozId: normal.id, statusId: DinozStatusId.REINCARNATION }
			]
		});
		await prisma.dinozSkills.createMany({
			data: [
				{ dinozId: winks.id, skillId: Skill.DUR_A_CUIRE },
				{ dinozId: winks.id, skillId: Skill.FOCUS },
				{ dinozId: pigmou.id, skillId: Skill.CHARGE_PIGMOU, state: false },
				{ dinozId: egg.id, skillId: Skill.COQUE }
			]
		});
		const migration = readFileSync(
			new URL('../../prisma/migrations/20261223160000_demon_reincarnation/migration.sql', import.meta.url),
			'utf8'
		);
		const read = (id: number) =>
			prisma.dinoz.findUniqueOrThrow({
				where: { id },
				include: { status: { orderBy: { id: 'asc' } }, skills: { orderBy: { id: 'asc' } } }
			});
		const before = await read(normal.id);
		const snapshot = () => Promise.all([winks.id, pigmou.id, egg.id, normal.id].map(read));
		await prisma.$executeRawUnsafe(migration);
		const first = await snapshot();
		expect(first[0]).toMatchObject({ ...winks, display: '2A12345678901000' });
		expect(first[0].skills.map(s => s.skillId).sort()).toEqual([Skill.DUR_A_CUIRE, Skill.COQUE, Skill.FOCUS].sort());
		expect(first[1]).toMatchObject({ ...pigmou, display: '1A12345678901000' });
		expect(first[1].skills).toMatchObject([
			{ skillId: Skill.CHARGE_PIGMOU, state: false },
			{ skillId: Skill.CHARGE_CORNUE, state: true }
		]);
		expect(first[2].display).toBe(egg.display);
		expect(first[2].skills.map(s => s.skillId).sort()).toEqual([Skill.COQUE, Skill.DUR_A_CUIRE]);
		for (const dino of first.slice(0, 3))
			expect(dino.status.filter(s => s.statusId === DinozStatusId.DEMON)).toHaveLength(1);
		expect(first[3]).toEqual(before);
		await prisma.$executeRawUnsafe(migration);
		expect(await snapshot()).toEqual(first);
	});

	it('does not turn an ordinary hatchling into a demon', async () => {
		const user = await createTestUser({ withTutorial: false });
		const owner = await createTestDinoz({ userId: user.id });
		await prisma.userItems.create({ data: { userId: user.id, itemId: Item.CLAN_EGG_F, quantity: 1 } });
		const cookie = await createPlayerSessionCookie(user.id);
		const roll = vi.spyOn(Math, 'random').mockReturnValue(0);
		const response = await server.inject({
			method: 'GET',
			url: `/api/inventory/${owner.id}/${Item.CLAN_EGG_F}`,
			headers: { cookie }
		});
		roll.mockRestore();
		expect(response.statusCode).toBe(200);
		expect(response.json().createdDinoz).toMatchObject({ clanEggRank: 'F', status: [], skills: [] });
	});

	it('fully resets an eligible Dinoz and cleans progression state', async () => {
		const user = await createTestUser({
			name: 'ReincarnationOwner',
			withTutorial: false
		});
		await prepareRanking(user.id, 40);
		const originalSeed = '11111111-1111-4111-8111-111111111111';
		const dinoz = await createTestDinoz({
			userId: user.id,
			name: 'ReincarnatingPigmou',
			canRename: false,
			raceId: RaceEnum.PIGMOU,
			display: '1912345678901234',
			level: 40,
			experience: 1234,
			life: 77,
			maxLife: 150,
			placeId: PlaceEnum.PAPY_JOE,
			seed: originalSeed,
			nbrUpFire: 50,
			nbrUpWood: 40,
			nbrUpWater: 30,
			nbrUpLightning: 20,
			nbrUpAir: 10
		});
		await prisma.dinoz.update({
			where: {
				id: dinoz.id
			},
			data: {
				FBTournamentStep: 4
			}
		});
		await prisma.dinozSkills.createMany({
			data: [
				{
					dinozId: dinoz.id,
					skillId: Skill.REINCARNATION
				},
				{
					dinozId: dinoz.id,
					skillId: Skill.FOCUS
				}
			]
		});
		await prisma.dinozSkillsUnlockable.create({
			data: {
				dinozId: dinoz.id,
				skillId: Skill.CELERITE
			}
		});
		await prisma.dinozStatus.createMany({
			data: [
				{
					dinozId: dinoz.id,
					statusId: DinozStatusId.FSPELE
				},
				{
					dinozId: dinoz.id,
					statusId: DinozStatusId.SHOVEL
				}
			]
		});
		await prisma.dinozMissions.create({
			data: {
				dinozId: dinoz.id,
				missionKey: 'reincarnation_test',
				progression: 3,
				tracking: 2
			}
		});
		await equipTestItem(dinoz.id);
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {
				keepSeed: false
			}
		});
		expect(response.statusCode).toBe(200);
		const reincarnated = await prisma.dinoz.findUniqueOrThrow({
			where: {
				id: dinoz.id
			}
		});
		expect(reincarnated.level).toBe(1);
		expect(reincarnated.experience).toBe(0);
		expect(reincarnated.life).toBe(1);
		expect(reincarnated.maxLife).toBe(100);
		expect(reincarnated.placeId).toBe(PlaceEnum.DINOVILLE);
		expect(reincarnated.FBTournamentStep).toBe(0);
		/*
		 * Sans keepSeed, une nouvelle destinée
		 * doit être générée.
		 */
		expect(reincarnated.seed).not.toBe(originalSeed);
		/*
		 * La deuxième position du display
		 * est remise à zéro.
		 */
		expect(reincarnated.display).toBe('1012345678901234');
		/*
		 * Une réincarnation distribue cinq
		 * nouveaux points élémentaires en plus
		 * des valeurs natives de la race.
		 */
		const race = raceList[RaceEnum.PIGMOU];
		expect(
			reincarnated.nbrUpFire +
				reincarnated.nbrUpWood +
				reincarnated.nbrUpWater +
				reincarnated.nbrUpLightning +
				reincarnated.nbrUpAir
		).toBe(race.nbrFire + race.nbrWood + race.nbrWater + race.nbrLightning + race.nbrAir + 5);
		/*
		 * Toutes les anciennes compétences
		 * disparaissent et seule la compétence
		 * native du Pigmou est restaurée.
		 */
		const skills = await prisma.dinozSkills.findMany({
			where: {
				dinozId: dinoz.id
			}
		});
		expect(skills.map(skill => skill.skillId)).toEqual([Skill.CHARGE_CORNUE]);
		expect(
			await prisma.dinozSkillsUnlockable.count({
				where: {
					dinozId: dinoz.id
				}
			})
		).toBe(0);
		expect(
			await prisma.dinozMissions.count({
				where: {
					dinozId: dinoz.id
				}
			})
		).toBe(0);
		/*
		 * Tous les anciens statuts disparaissent
		 * et sont remplacés par REINCARNATION.
		 */
		const statuses = await prisma.dinozStatus.findMany({
			where: {
				dinozId: dinoz.id
			}
		});
		expect(statuses.map(status => status.statusId)).toEqual([DinozStatusId.REINCARNATION]);
		/*
		 * Les objets équipés reviennent dans
		 * l'inventaire du joueur.
		 */
		expect(
			await prisma.dinozItems.count({
				where: {
					dinozId: dinoz.id
				}
			})
		).toBe(0);
		expect(await getInventoryQuantity(user.id)).toBe(1);
		/*
		 * Les points du ranking correspondant
		 * aux anciens niveaux sont retirés.
		 */
		const ranking = await prisma.ranking.findUniqueOrThrow({
			where: {
				userId: user.id
			}
		});
		expect(ranking.points).toBe(0);
		expect(ranking.average).toBe(0);
	});

	it('prevents a player from reincarnating another player Dinoz', async () => {
		const owner = await createTestUser({
			name: 'ReincarnationRealOwner',
			withTutorial: false
		});
		const attacker = await createTestUser({
			name: 'ReincarnationAttacker',
			withTutorial: false
		});
		await prepareRanking(owner.id, 40);
		await prepareRanking(attacker.id, 40);
		const dinoz = await createTestDinoz({
			userId: owner.id,
			canRename: false,
			level: 40,
			experience: 500
		});
		await addReincarnationSkill(dinoz.id);
		const originalSeed = dinoz.seed;
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(attacker.id)
			},
			payload: {
				keepSeed: false
			}
		});
		expect(response.statusCode).toBe(400);
		expect(response.json()).toMatchObject({
			code: 'dinozDoesNotBelongToUser'
		});
		const unchanged = await prisma.dinoz.findUniqueOrThrow({
			where: {
				id: dinoz.id
			}
		});
		expect(unchanged.level).toBe(40);
		expect(unchanged.experience).toBe(500);
		expect(unchanged.seed).toBe(originalSeed);
		expect(
			await prisma.dinozSkills.count({
				where: {
					dinozId: dinoz.id
				}
			})
		).toBe(1);
	});

	it('requires the Reincarnation skill', async () => {
		const user = await createTestUser({
			name: 'MissingReincarnationSkill',
			withTutorial: false
		});
		await prepareRanking(user.id, 40);
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			level: 40
		});
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {}
		});
		expect(response.statusCode).toBe(400);
		expect(response.json()).toMatchObject({
			code: 'reincarnationNotPossible'
		});
		expect(
			(
				await prisma.dinoz.findUniqueOrThrow({
					where: {
						id: dinoz.id
					}
				})
			).level
		).toBe(40);
	});

	it('requires level 40', async () => {
		const user = await createTestUser({
			name: 'LowLevelReincarnation',
			withTutorial: false
		});
		await prepareRanking(user.id, 39);
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			level: 39
		});
		await addReincarnationSkill(dinoz.id);
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {}
		});
		expect(response.statusCode).toBe(400);
		expect(response.json()).toMatchObject({
			code: 'reincarnationNotPossible'
		});
		expect(
			(
				await prisma.dinoz.findUniqueOrThrow({
					where: {
						id: dinoz.id
					}
				})
			).level
		).toBe(39);
	});

	it('prevents reincarnating again while the Reincarnation status is present', async () => {
		const user = await createTestUser({
			name: 'DoubleReincarnationOwner',
			withTutorial: false
		});
		await prepareRanking(user.id, 40);
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			level: 40
		});
		await addReincarnationSkill(dinoz.id);
		await prisma.dinozStatus.create({
			data: {
				dinozId: dinoz.id,
				statusId: DinozStatusId.REINCARNATION
			}
		});
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {}
		});
		expect(response.statusCode).toBe(400);
		expect(response.json()).toMatchObject({
			code: 'reincarnationNotPossible'
		});
		expect(
			(
				await prisma.dinoz.findUniqueOrThrow({
					where: {
						id: dinoz.id
					}
				})
			).level
		).toBe(40);
	});

	it.each([
		['special', 39, []],
		['special', 51, []],
		['special', 50, [DinozStatusId.ETHER_DROP]],
		['reincarnation', 50, [DinozStatusId.ETHER_DROP]],
		['special', 80, []],
		['reincarnation', 81, []],
		['reincarnation', 80, [DinozStatusId.ETHER_DROP]],
		['reincarnation', 51, [DinozStatusId.ETHER_DROP]],
		['reincarnation', 39, []],
		['special', 50, [DinozStatusId.REINCARNATION]],
		['reincarnation', 80, [DinozStatusId.SPECIAL_REINCARNATION]],
		['special', 50, [DinozStatusId.SPECIAL_REINCARNATION]],
		['special', 50, [DinozStatusId.SPECIAL_REINCARNATION, DinozStatusId.REINCARNATION]],
		['reincarnation', 80, [DinozStatusId.SPECIAL_REINCARNATION, DinozStatusId.REINCARNATION]]
	])('refuses a %s at level %i with the marks %j', async (kind, level, marks) => {
		const user = await createTestUser({ name: 'NoMoreLives', withTutorial: false });
		await prepareRanking(user.id, level);
		const dinoz = await createTestDinoz({ userId: user.id, canRename: false, level });
		await addReincarnationSkill(dinoz.id);
		await prisma.dinozStatus.createMany({ data: marks.map(statusId => ({ dinozId: dinoz.id, statusId })) });
		const gold = await getGold(user.id);
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: { cookie: await createPlayerSessionCookie(user.id) },
			payload: kind === 'special' ? { keepSeed: true, expectedPrice: 100_000 } : { keepSeed: false }
		});
		expect(response.statusCode).toBe(400);
		expect(response.json()).toMatchObject({ code: 'reincarnationNotPossible' });
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: dinoz.id } })).level).toBe(level);
		expect(await getGold(user.id)).toBe(gold);
	});

	it.each([
		['special then reincarnation', [true, false]],
		['reincarnation then special', [false, true]]
	])('rejects a second choice after reaching level 40 again: %s', async (_order, lives) => {
		const user = await createTestUser({ name: 'BothLives', withTutorial: false });
		const race = raceList[RaceEnum.WINKS];
		const { id } = await prisma.dinoz.create({
			data: initializeDinoz(race, user.id, race.swfLetter + '12345678901000')
		});
		const cookie = await createPlayerSessionCookie(user.id);
		const base = race.nbrFire + race.nbrWood + race.nbrWater + race.nbrLightning + race.nbrAir;
		const live = async (keepSeed: boolean) => {
			const level = 40;
			await prisma.dinoz.update({ where: { id }, data: { level } });
			await prepareRanking(user.id, level);
			await addReincarnationSkill(id);
			return server.inject({
				method: 'PUT',
				url: `/api/dinoz/reincarnate/${id}`,
				headers: { cookie },
				payload: keepSeed ? { keepSeed, expectedPrice: 100_000 } : { keepSeed }
			});
		};
		const [first, second] = lives;
		expect((await live(first)).statusCode).toBe(200);
		const readDino = () => prisma.dinoz.findUniqueOrThrow({ where: { id }, include: { status: true } });
		const dino = await readDino();
		expect(dino.level).toBe(1);
		expect(dino.status.map(s => s.statusId)).toEqual([
			first ? DinozStatusId.SPECIAL_REINCARNATION : DinozStatusId.REINCARNATION
		]);
		expect(dino.nbrUpFire + dino.nbrUpWood + dino.nbrUpWater + dino.nbrUpLightning + dino.nbrUpAir).toBe(base + 5);
		const gold = await getGold(user.id);
		expect((await live(second)).statusCode).toBe(400);
		expect(await readDino()).toMatchObject({ level: 40, seed: dino.seed, status: dino.status });
		expect(await getGold(user.id)).toBe(gold);
	});

	it('keeps the destiny seed when keepSeed is purchased', async () => {
		const user = await createTestUser({
			name: 'KeepSeedOwner',
			withTutorial: false
		});
		await prepareRanking(user.id, 80);
		const originalSeed = '22222222-2222-4222-8222-222222222222';
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			raceId: RaceEnum.PIGMOU,
			level: 50,
			seed: originalSeed
		});
		await addReincarnationSkill(dinoz.id);
		const initialGold = await getGold(user.id);
		const price = 100_000;
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {
				keepSeed: true,
				expectedPrice: price
			}
		});
		expect(response.statusCode).toBe(200);
		const reincarnated = await prisma.dinoz.findUniqueOrThrow({
			where: {
				id: dinoz.id
			}
		});
		expect(reincarnated.seed).toBe(originalSeed);
		expect(await getGold(user.id)).toBe(initialGold - price);
		const updatedUser = await prisma.user.findUniqueOrThrow({
			where: {
				id: user.id
			}
		});
		expect(updatedUser.keepSeedReincarnationCount).toBe(1);
		const statuses = await prisma.dinozStatus.findMany({
			where: {
				dinozId: dinoz.id
			}
		});
		expect(statuses.map(status => status.statusId)).toEqual([DinozStatusId.SPECIAL_REINCARNATION]);
	});

	it('allows a sixth special reincarnation for a regular player', async () => {
		const user = await createTestUser({
			name: 'SixthKeepSeedOwner',
			withTutorial: false
		});
		await prepareRanking(user.id, 80);
		await prisma.user.update({
			where: {
				id: user.id
			},
			data: {
				keepSeedReincarnationCount: 5
			}
		});
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			raceId: RaceEnum.PIGMOU,
			level: 50,
			experience: 500
		});
		await addReincarnationSkill(dinoz.id);
		await equipTestItem(dinoz.id);
		const initialGold = await getGold(user.id);
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {
				keepSeed: true,
				expectedPrice: 300_000
			}
		});
		expect(response.statusCode).toBe(200);
		const reincarnated = await prisma.dinoz.findUniqueOrThrow({
			where: { id: dinoz.id },
			include: { items: true, status: true }
		});
		expect(reincarnated.level).toBe(1);
		expect(reincarnated.seed).toBe(dinoz.seed);
		expect(reincarnated.items).toHaveLength(0);
		expect(reincarnated.status.map(status => status.statusId)).toEqual([DinozStatusId.SPECIAL_REINCARNATION]);
		expect(await getInventoryQuantity(user.id)).toBe(1);
		expect(await getGold(user.id)).toBe(initialGold - 300_000);
		const updatedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
		expect(updatedUser.keepSeedReincarnationCount).toBe(6);
	});

	it('charges ten specials and refuses the next one without consuming gold or blocking normal reincarnation', async () => {
		const player = await createTestUser({ name: 'RenacerLadder', withTutorial: false });
		const cookie = await createPlayerSessionCookie(player.id);
		const prices = [100_000, 100_000, 200_000, 200_000, 300_000, 300_000, 400_000, 400_000, 500_000, 500_000];
		await prisma.userWallet.update({
			where: { userId_type: { userId: player.id, type: 'GOLD' } },
			data: { amount: 4_000_000 }
		});
		let expectedGold = await getGold(player.id);
		for (const [index, expectedPrice] of prices.entries()) {
			await prepareRanking(player.id, 40);
			const dinoz = await createTestDinoz({ userId: player.id, level: 50 });
			await addReincarnationSkill(dinoz.id);
			const response = await server.inject({
				method: 'PUT',
				url: '/api/dinoz/reincarnate/' + dinoz.id,
				headers: { cookie },
				payload: { keepSeed: true, expectedPrice }
			});
			expect(response.statusCode, response.body).toBe(200);
			expectedGold -= expectedPrice;
			expect(await getGold(player.id)).toBe(expectedGold);
			const updated = await prisma.user.findUniqueOrThrow({ where: { id: player.id } });
			expect(updated.keepSeedReincarnationCount).toBe(index + 1);
		}
		const other = await createTestDinoz({ userId: player.id, level: 50 });
		await addReincarnationSkill(other.id);
		const request = (keepSeed: boolean) =>
			server.inject({
				method: 'PUT',
				url: '/api/dinoz/reincarnate/' + other.id,
				headers: { cookie },
				payload: keepSeed ? { keepSeed, expectedPrice: 500_000 } : { keepSeed }
			});
		const denied = await request(true);
		expect(denied.statusCode).toBe(409);
		expect(denied.json()).toMatchObject({ code: 'specialReincarnationLimit' });
		expect(await getGold(player.id)).toBe(expectedGold);
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: other.id } })).level).toBe(50);
		await prisma.dinoz.update({ where: { id: other.id }, data: { level: 80 } });
		await prepareRanking(player.id, 80);
		expect((await request(false)).statusCode).toBe(200);
		expect((await prisma.user.findUniqueOrThrow({ where: { id: player.id } })).keepSeedReincarnationCount).toBe(10);
	});

	it('reserves the last special only once when two Dinoz request it concurrently', async () => {
		const player = await createTestUser({ name: 'LastSpecial', withTutorial: false });
		await prepareRanking(player.id, 100);
		await prisma.user.update({ where: { id: player.id }, data: { keepSeedReincarnationCount: 9 } });
		const cookie = await createPlayerSessionCookie(player.id);
		const ids: number[] = [];
		for (let i = 0; i < 2; i++) {
			const dinoz = await createTestDinoz({ userId: player.id, level: 50 });
			await addReincarnationSkill(dinoz.id);
			ids.push(dinoz.id);
		}
		const gold = await getGold(player.id);
		const responses = await Promise.all(
			ids.map(id =>
				server.inject({
					method: 'PUT',
					url: '/api/dinoz/reincarnate/' + id,
					headers: { cookie },
					payload: { keepSeed: true, expectedPrice: 500_000 }
				})
			)
		);
		expect(responses.map(r => r.statusCode).sort()).toEqual([200, 409]);
		expect(await getGold(player.id)).toBe(gold - 500_000);
		expect((await prisma.user.findUniqueOrThrow({ where: { id: player.id } })).keepSeedReincarnationCount).toBe(10);
	});

	it('rejects a stale price sent concurrently before changing the second Dinoz', async () => {
		const player = await createTestUser({ name: 'RenacerConcurrent', withTutorial: false });
		await prepareRanking(player.id, 100);
		await prisma.user.update({ where: { id: player.id }, data: { keepSeedReincarnationCount: 1 } });
		const cookie = await createPlayerSessionCookie(player.id);
		const first = await createTestDinoz({ userId: player.id, level: 50 });
		const second = await createTestDinoz({ userId: player.id, level: 50 });
		await addReincarnationSkill(first.id);
		await addReincarnationSkill(second.id);
		const initialGold = await getGold(player.id);
		const request = (dinozId: number, expectedPrice: number) =>
			server.inject({
				method: 'PUT',
				url: '/api/dinoz/reincarnate/' + dinozId,
				headers: { cookie },
				payload: { keepSeed: true, expectedPrice }
			});
		const responses = await Promise.all([request(first.id, 100_000), request(second.id, 100_000)]);
		expect(responses.map(response => response.statusCode).sort()).toEqual([200, 409]);
		const rejectedIndex = responses.findIndex(response => response.statusCode === 409);
		const pending = [first, second][rejectedIndex];
		expect(responses[rejectedIndex].json()).toMatchObject({ code: 'renacerPriceChanged' });
		expect((await prisma.dinoz.findUniqueOrThrow({ where: { id: pending.id } })).level).toBe(50);
		expect(await getGold(player.id)).toBe(initialGold - 100_000);
		expect((await request(pending.id, 200_000)).statusCode).toBe(200);
		expect((await request(pending.id, 200_000)).statusCode).toBe(400);
		expect(await getGold(player.id)).toBe(initialGold - 300_000);
		const updated = await prisma.user.findUniqueOrThrow({ where: { id: player.id } });
		expect(updated.keepSeedReincarnationCount).toBe(3);
	});

	it('does not mutate equipment or the counter when keepSeed cannot be afforded', async () => {
		const user = await createTestUser({
			name: 'PoorKeepSeedOwner',
			withTutorial: false
		});
		await prepareRanking(user.id, 80);
		await prisma.userWallet.update({
			where: {
				userId_type: {
					userId: user.id,
					type: 'GOLD'
				}
			},
			data: {
				amount: 0
			}
		});
		const dinoz = await createTestDinoz({
			userId: user.id,
			canRename: false,
			raceId: RaceEnum.PIGMOU,
			level: 50,
			experience: 999
		});
		await addReincarnationSkill(dinoz.id);
		await equipTestItem(dinoz.id);
		const response = await server.inject({
			method: 'PUT',
			url: `/api/dinoz/reincarnate/${dinoz.id}`,
			headers: {
				cookie: await createPlayerSessionCookie(user.id)
			},
			payload: {
				keepSeed: true,
				expectedPrice: 100_000
			}
		});
		expect(response.statusCode).toBe(400);
		expect(response.json()).toMatchObject({
			code: 'notEnoughMoney'
		});
		const unchanged = await prisma.dinoz.findUniqueOrThrow({
			where: {
				id: dinoz.id
			}
		});
		expect(unchanged.level).toBe(50);
		expect(unchanged.experience).toBe(999);
		expect(
			await prisma.dinozItems.count({
				where: {
					dinozId: dinoz.id
				}
			})
		).toBe(1);
		expect(await getInventoryQuantity(user.id)).toBe(0);
		const updatedUser = await prisma.user.findUniqueOrThrow({
			where: {
				id: user.id
			}
		});
		expect(updatedUser.keepSeedReincarnationCount).toBe(0);
	});
});
