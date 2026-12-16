import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';

import { DinozConcentrationState, Prisma } from '../../../../prisma/index.js';
import { assertFreeForWorld } from '../../Clan/Service/championshipOccupation.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { prisma } from '../../prisma.js';
import { lockUserGameplayTransaction } from '../../utils/database/userGameplayLock.js';
import { lockConcentrationScope } from './concentrationDinoz.controller.js';

/**
 * Puerta de Caushemesh (escenario caush, paso 16).
 *
 * Motion Twin (actions.xml, status.xml, scenarios.xml): el diálogo enlazaba a la acción oculta «union»;
 * el Dino quedaba en formación («Votre Dinoz attend du renfort...») hasta reunir 14 Dinos («14 dinoz se
 * sont réunis pour enfoncer la porte menant à Caushemesh !»); entonces cada uno podía «Franchir la porte»
 * o, antes, «Quitter la formation».
 *
 * Usa las mismas tablas que la concentración de Bao Bob, con una única formación para todo el
 * servidor: cualquier jugador en el paso 16 puede sumar sus Dinos («¡Convoca a tus amigos y compañeros
 * de clan!»). Mientras espera, el Dino está bloqueado igual que durante una concentración.
 * Atravesar la puerta lleva al Dino a la Puerta de la ciudad; el paso 17 lo da después Gégé Lechton.
 */
export const CAUSH_UNION_SCOPE = 'caush:door';
export const CAUSH_UNION_REQUIRED_DINOZ = 14;
/** Formación privada de una cuenta de prueba: `caush:door:prueba:<userId>`. */
const CAUSH_TEST_SCOPE_PREFIX = `${CAUSH_UNION_SCOPE}:prueba:`;

/**
 * Cuentas de prueba (variable de entorno CAUSH_DOOR_TEST_USER_IDS, IDs separados por comas).
 * Sus Dinos forman aparte y la puerta se les abre desde el primero, para probar Caushemesh sin
 * reunir a 14 Dinos. Para todos los demás la puerta sigue pidiendo los 14.
 */
export function isCaushDoorTestUser(userId: string): boolean {
	return (process.env.CAUSH_DOOR_TEST_USER_IDS ?? '')
		.split(',')
		.map(id => id.trim().toLowerCase())
		.some(id => id !== '' && id === userId.toLowerCase());
}

type Transaction = Prisma.TransactionClient;

export function isCaushUnionScope(scopeKey: string): boolean {
	return scopeKey === CAUSH_UNION_SCOPE || scopeKey.startsWith(CAUSH_TEST_SCOPE_PREFIX);
}

export type StartCaushUnionResult = {
	sessionId: number;
	participantCount: number;
	doorOpened: boolean;
};

/** Pone al Dino en formación frente a la puerta (efecto de diálogo `caushUnion`). */
export async function startCaushUnion(
	tx: Transaction,
	userId: string,
	dinozId: number
): Promise<StartCaushUnionResult> {
	await lockUserGameplayTransaction(tx, userId);
	await assertNoActiveMtDungeon(userId, [dinozId], tx);
	await assertFreeForWorld({ id: dinozId, userId }, tx);
	await lockConcentrationScope(tx, CAUSH_UNION_SCOPE);
	const dinoz = await tx.dinoz.findUnique({
		where: { id: dinozId },
		select: {
			id: true,
			userId: true,
			placeId: true,
			life: true,
			state: true,
			leaderId: true,
			followers: { select: { id: true } },
			concentration: { select: { dinozId: true } }
		}
	});
	if (!dinoz) {
		throw new ExpectedError('dinozNotFound', { params: { dinozId } });
	}
	if (dinoz.userId !== userId) {
		throw new ExpectedError('dinozDoesNotBelongToUser', { params: { dinozId, userId } });
	}
	if (dinoz.placeId !== PlaceEnum.PORTES_DE_CAUSHEMESH) {
		throw new ExpectedError('concentrationInvalidPlace', {
			params: { dinozId, expectedPlaceId: PlaceEnum.PORTES_DE_CAUSHEMESH }
		});
	}
	if (dinoz.life <= 0) {
		throw new ExpectedError('concentrationDeadDinoz', { params: { dinozId } });
	}
	if (dinoz.state !== null) {
		throw new ExpectedError('concentrationUnavailableDinoz', { params: { dinozId } });
	}
	if (dinoz.concentration) {
		throw new ExpectedError('dinozAlreadyConcentrating', { params: { dinozId } });
	}
	// Como en la concentración: el Dino deja su grupo para ponerse en formación.
	if (dinoz.leaderId !== null || dinoz.followers.length > 0) {
		await tx.dinoz.updateMany({
			where: { OR: [{ id: dinozId }, { leaderId: dinozId }] },
			data: { leaderId: null }
		});
	}
	if (isCaushDoorTestUser(userId)) {
		const scopeKey = `${CAUSH_TEST_SCOPE_PREFIX}${userId}`;
		const testSession =
			(await tx.dinozConcentrationSession.findFirst({ where: { scopeKey }, select: { id: true } })) ??
			(await tx.dinozConcentrationSession.create({
				data: { scopeKey, state: DinozConcentrationState.OPEN, openedAt: new Date() },
				select: { id: true }
			}));
		await tx.dinozConcentration.create({ data: { dinozId, sessionId: testSession.id } });
		const participantCount = await tx.dinozConcentration.count({ where: { sessionId: testSession.id } });
		return { sessionId: testSession.id, participantCount, doorOpened: true };
	}
	let session = await tx.dinozConcentrationSession.findFirst({
		where: { scopeKey: CAUSH_UNION_SCOPE, state: DinozConcentrationState.GATHERING },
		orderBy: { createdAt: 'desc' },
		select: { id: true }
	});
	if (!session) {
		session = await tx.dinozConcentrationSession.create({
			data: { scopeKey: CAUSH_UNION_SCOPE },
			select: { id: true }
		});
	}
	const currentParticipantCount = await tx.dinozConcentration.count({ where: { sessionId: session.id } });
	if (currentParticipantCount >= CAUSH_UNION_REQUIRED_DINOZ) {
		throw new ExpectedError('concentrationFull', {
			params: { dinozId, required: CAUSH_UNION_REQUIRED_DINOZ }
		});
	}
	await tx.dinozConcentration.create({ data: { dinozId, sessionId: session.id } });
	const participantCount = currentParticipantCount + 1;
	const doorOpened = participantCount === CAUSH_UNION_REQUIRED_DINOZ;
	if (doorOpened) {
		await tx.dinozConcentrationSession.update({
			where: { id: session.id },
			data: { state: DinozConcentrationState.OPEN, openedAt: new Date() }
		});
	}
	return { sessionId: session.id, participantCount, doorOpened };
}

/** «Atravesar la puerta»: solo cuando la formación reunió a los 14 Dinos. */
export async function enterCaushDoor(userId: string, dinozId: number): Promise<void> {
	await prisma.$transaction(async tx => {
		await lockUserGameplayTransaction(tx, userId);
		await assertNoActiveMtDungeon(userId, [dinozId], tx);
		await assertFreeForWorld({ id: dinozId, userId }, tx);
		await lockConcentrationScope(tx, CAUSH_UNION_SCOPE);
		const participation = await tx.dinozConcentration.findUnique({
			where: { dinozId },
			select: {
				sessionId: true,
				session: { select: { scopeKey: true, state: true } },
				dinoz: { select: { userId: true, placeId: true, life: true } }
			}
		});
		if (!participation || !isCaushUnionScope(participation.session.scopeKey)) {
			throw new ExpectedError('dinozNotConcentrating', { params: { dinozId } });
		}
		if (participation.dinoz.userId !== userId) {
			throw new ExpectedError('dinozDoesNotBelongToUser', { params: { dinozId, userId } });
		}
		if (participation.session.state !== DinozConcentrationState.OPEN) {
			throw new ExpectedError('concentrationNotCompleted', {
				params: { dinozId, required: CAUSH_UNION_REQUIRED_DINOZ }
			});
		}
		if (participation.dinoz.placeId !== PlaceEnum.PORTES_DE_CAUSHEMESH) {
			throw new ExpectedError('concentrationInvalidPlace', {
				params: { dinozId, expectedPlaceId: PlaceEnum.PORTES_DE_CAUSHEMESH }
			});
		}
		if (participation.dinoz.life <= 0) {
			throw new ExpectedError('concentrationDeadDinoz', { params: { dinozId } });
		}
		await tx.dinoz.update({ where: { id: dinozId }, data: { placeId: PlaceEnum.CPORTE } });
		await tx.dinozConcentration.delete({ where: { dinozId } });
		const remainingParticipants = await tx.dinozConcentration.count({
			where: { sessionId: participation.sessionId }
		});
		if (remainingParticipants === 0) {
			await tx.dinozConcentrationSession.delete({ where: { id: participation.sessionId } });
		}
	});
}
