import { isMonislWarDialog } from '@dinorpg/core/models/dialogs/data/monislWar.dialog.js';
import { RuntimeDialog, RuntimeDialogPhase } from '@dinorpg/core/models/dialogs/dialogRuntime.js';
import { dinozStatusIdByKey } from '@dinorpg/core/models/dinoz/statusKeyMap.js';
import { StatTracking } from '@dinorpg/core/models/enums/StatsTracking.js';
import { FighterType } from '@dinorpg/core/models/fight/fighterType.js';
import { FightOutcome } from '@dinorpg/core/models/fight/fightResult.js';
import { MonsterFiche } from '@dinorpg/core/models/monster/monsterFiche.js';
import { monsterByKey } from '@dinorpg/core/models/monster/monsterKeyMap.js';
import { ExpectedError } from '@dinorpg/core/models/utils/expectedError.js';
import { FastifyReply, FastifyRequest } from 'fastify';

import { buildDialogContext, isMorgAftermath } from '../../Dialog/Controller/dialog.context.js';
import { applyDialogPhaseEffects } from '../../Dialog/Controller/dialog.effects.js';
import { getDialogById } from '../../Dialog/Controller/dialog.registry.js';
import {
	getDialogFightLockStatusKey,
	getDialogReturnStatusKeys,
	resolveDialogReturnPhase
} from '../../Dialog/Controller/dialogReturnPhase.controller.js';
import { assertDialogProof, createDialogProof } from '../../Dialog/Service/dialogProof.js';
import { addStatusToDinoz } from '../../Dinoz/Controller/dinozStatus.controller.js';
import { getDinozFightDataRequest } from '../../Dinoz/Controller/getDinozFight.controller.js';
import { updateDinoz } from '../../Dinoz/Controller/updateDinoz.controller.js';
import { assertNoActiveMtDungeon } from '../../Dungeon/mtDungeonMembership.js';
import { prisma } from '../../prisma.js';
import { processMagnetiteFinalAssault } from '../../Scenario/Controller/magnetiteScenario.controller.js';
import { incrementUserStat } from '../../Stats/stats.service.js';
import { checkDialogCondition } from '../../utils/conditions/checkDialogCondition.js';
import { withUserGameplayLock } from '../../utils/database/userGameplayLock.js';
import { isAlive } from '../../utils/dinoz/dinozFiche.mapper.js';
import type { ScriptedEncounter } from '../../utils/fight/fight.mapper.js';
import { ProcessDialogFightInput } from '../Schema/fightDialog.schema.js';
import { calculateFightVsMonsters, rewardFightVsMonsters } from './fight.service.js';
import { processMonislWarFight } from './monislWarFight.service.js';

const MAGNETITE_FINAL_ASSAULT_DIALOG_ID = 'magnetite_citadel_guard_assault';

const INTRO_FIGHT_DIALOG_IDS = new Set(['intro_port', 'intro_waikiki', 'intro_swamp', 'intro_falls_taurus']);

/**
 * Combates guionizados de Nimbao: en el original la historia sigue aunque se pierdan
 * (Lucette no se puede vencer; Morg deja al Venerable envenenado; Grizorg expulsa al Dino de la isla).
 * Siguen a fight_win con cualquier resultado, no dan experiencia y el Dinoz no muere (queda con 1 PV).
 * Caushemesh: el Coloso del Pozo (serpe2, skills="grizou:nodead" en MT) no se puede matar, solo repeler.
 */
const SCRIPTED_OUTCOME_FIGHTS = new Set([
	'nimbao_villa_man:fight',
	'nimbao_vener_morg:fight',
	'nimba2_grizorg:fight',
	'caush_agathe_found:fight',
	// Caushemesh paso 22: Sofía echa al Merodeador; la búsqueda sigue gane quien gane.
	'caush_sofia:fight',
	// Caushemesh paso 27: el Behemotin (behem2, «nodead») aplasta al maestro y a su máquina y se va.
	'caush_fallen_master:fight'
]);

// Winnable Nimbao encounters. Lucette, the Venerable's ambush and the expulsion
// are scripted losses. Infiltrations have their own individual participation rules.
const NIMBAO_PARTY_FIGHTS = new Set([
	'nimbao_summit_morg:fight',
	'nimba2_fuego_meet:fight',
	'nimba2_fuego_caught:fight',
	'nimba2_nox:fight',
	'nimba2_morg_summit:fight',
	'nimba2_grizorg_final:fight',
	'nimba2_grizorg_final:combat',
	'nimba2_grizorg_hurt:fight'
]);

/**
 * Combates de conversación en los que el Dino pelea con su grupo (los Dinos que lo siguen,
 * vivos, libres y en el mismo lugar), como en el Kabuki.
 * Caushemesh: el Merodeador con dos Darkis, el Rokky oscuro, Mandrágora y Belius superan con
 * creces a un Dino solo de ese nivel. Los combates guionizados de la búsqueda quedan fuera:
 * la historia sigue igual y los acompañantes solo saldrían heridos.
 */
const GROUP_DIALOG_FIGHTS = new Set([
	...NIMBAO_PARTY_FIGHTS,
	'caush_prowler_fight:fight',
	'caush_king_recharge:fight',
	'caush_mandra_villa:fight',
	'caush_belius:fight',
	'caush_belius_taurus:fight',
	// Búsqueda del Rey: «fightgroup» del original contra el Venerable (inyectado en su conversación).
	'venerable:king_vener_fight',
	// Búsqueda del Mahamuti: «fightgroup» del original contra el Rapacarapace del Pantano Pegajoso.
	'alzaim_fight:fight',
	// Templo Celeste: «fightgroup» del original contra el espíritu de Rhubarbapapa.
	'fmedal_awaken:fight'
]);

export function dialogFightAllowsGroup(dialogId: string, phaseId: string): boolean {
	return (
		dialogId === 'yakuzi_forges' ||
		dialogId === 'yakuzi_gorges' ||
		dialogId.startsWith('igor_kabuki') ||
		GROUP_DIALOG_FIGHTS.has(`${dialogId}:${phaseId}`)
	);
}

function getDialogFightPhase(dialog: RuntimeDialog, phaseId: string): RuntimeDialogPhase {
	const phase = dialog.phases[phaseId];
	if (!phase) {
		throw new ExpectedError(`Unknown phase "${phaseId}" in dialog "${dialog.id}"`);
	}
	return phase;
}

function resolveDialogMonster(key: string): MonsterFiche {
	const monster = (monsterByKey as Readonly<Record<string, MonsterFiche>>)[key];
	if (!monster) {
		throw new ExpectedError(`Unknown dialog monster key "${key}"`);
	}
	return monster;
}

function extractDialogFightData(phase: RuntimeDialogPhase): {
	monsters: MonsterFiche[];
	allies: MonsterFiche[];
	rewardStatusKey?: string;
} {
	let monsters: MonsterFiche[] | null = null;
	let allies: MonsterFiche[] = [];
	let rewardStatusKey: string | undefined;
	for (const special of phase.special) {
		if (special.type === 'startFight') {
			monsters = special.fightId;
			allies = [];
		}
		if (special.type === 'fightGroup' || special.type === 'fight') {
			monsters = special.monsters.map(resolveDialogMonster);
			allies = special.friends.map(resolveDialogMonster);
		}
		if (special.type === 'status') {
			rewardStatusKey = special.status;
		}
	}
	if (!monsters || monsters.length === 0) {
		throw new ExpectedError(`Phase "${phase.id}" does not define a dialog fight`);
	}
	return {
		monsters,
		allies,
		rewardStatusKey
	};
}

export async function processDialogFightUnlocked(
	req: FastifyRequest<{ Body: ProcessDialogFightInput }>,
	reply: FastifyReply
) {
	const { dinozId, dialogId, phaseId, autoReequip = false } = req.body;
	const authed = req.user;
	await assertNoActiveMtDungeon(authed.id, [dinozId]);
	const dialog = getDialogById(dialogId);
	const phase = getDialogFightPhase(dialog, phaseId);
	const context = await prisma.$transaction(tx =>
		buildDialogContext(tx, {
			userId: authed.id,
			dinozId,
			dialog
		})
	);
	if (context.dinoz.placeId !== dialog.place) {
		throw new ExpectedError(`Dialog "${dialog.id}" is not available at this place`);
	}
	if (isMorgAftermath(context) || (dialog.cond && !checkDialogCondition(dialog.cond, context))) {
		throw new ExpectedError(`Dialog "${dialog.id}" is not available`);
	}
	const { monsters, allies, rewardStatusKey } = extractDialogFightData(phase);
	const isIntroFight = INTRO_FIGHT_DIALOG_IDS.has(dialogId);
	const isScriptedOutcome = SCRIPTED_OUTCOME_FIGHTS.has(`${dialogId}:${phaseId}`);
	const isMagnetiteFinalAssault = dialogId === MAGNETITE_FINAL_ASSAULT_DIALOG_ID && phaseId === 'fight';
	/**
	 * Le combat final Magnétite ne possède volontairement
	 * aucune phase fight_win.
	 *
	 * En cas de victoire, le scénario passe à magnet = 11,
	 * puis le joueur doit parler manuellement au Capitaine.
	 */
	const returnPhaseId = isMagnetiteFinalAssault ? undefined : resolveDialogReturnPhase(phaseId, true);
	const returnPhase = returnPhaseId ? getDialogFightPhase(dialog, returnPhaseId) : undefined;
	const returnStatusKeys = getDialogReturnStatusKeys(returnPhase);
	const lockStatusKey = isMagnetiteFinalAssault ? undefined : getDialogFightLockStatusKey(phase, returnPhase);
	if (lockStatusKey) {
		const lockStatusId = dinozStatusIdByKey[lockStatusKey];
		if (lockStatusId == null) {
			throw new ExpectedError(`Unknown dialog fight lock status "${lockStatusKey}"`);
		}
		if (context.dinoz.statusIds.has(lockStatusId)) {
			throw new ExpectedError(`Dialog fight "${dialogId}:${phaseId}" has already been completed.`);
		}
	}
	// A follower can speak to the NPC. Load the party from its leader but keep
	// the selected Dino as the owner of the dialogue, return phase and rewards.
	const nimbaoParty = NIMBAO_PARTY_FIGHTS.has(`${dialogId}:${phaseId}`);
	const source = nimbaoParty
		? await prisma.dinoz.findFirst({ where: { id: dinozId, userId: authed.id }, select: { leaderId: true } })
		: null;
	const partyId = source?.leaderId ?? dinozId;
	const user = await getDinozFightDataRequest(partyId, authed.id);
	if (!user) throw new ExpectedError('userNotFound', { params: { id: authed.id } });
	const dinozData = user.dinoz.find(d => d.id === dinozId);
	if (!dinozData) throw new ExpectedError('dinozNotFound', { params: { id: dinozId } });
	if (dinozData.canRename) {
		throw new ExpectedError('Dinoz has to be named.');
	}
	if (dinozData.state !== null) {
		throw new ExpectedError('Dinoz is not able to fight.');
	}
	if (!isAlive(dinozData)) {
		throw new ExpectedError('dead');
	}
	/**
	 * Traitement particulier du combat final Magnétite.
	 *
	 * Contrairement aux combats de dialogue classiques,
	 * ce combat utilise le meneur et ses suiveurs.
	 */
	if (isMagnetiteFinalAssault) {
		const followers = user.dinoz.filter(dinoz => dinoz.id !== dinozId);
		/**
		 * Les suiveurs morts ou indisponibles
		 * sont retirés du groupe.
		 */
		const unavailableFollowers = followers.filter(dinoz => dinoz.life <= 0 || dinoz.state !== null);
		for (const follower of unavailableFollowers) {
			await updateDinoz(follower.id, {
				leader: {
					disconnect: true
				}
			});
		}
		const availableFollowers = followers.filter(dinoz => dinoz.life > 0 && dinoz.state === null);
		const team = [dinozData, ...availableFollowers];
		const result = await processMagnetiteFinalAssault({
			user,
			team,
			dinozId,
			/**
			 * Le combat se déroule sur place :
			 * aucun déplacement du groupe.
			 */
			fromPlace: dinozData.placeId,
			triggerPlace: dinozData.placeId,
			toPlace: dinozData.placeId,
			autoReequip: autoReequip
		});
		if (result.result && (result.monsterKillCount ?? 0) > 0) {
			await incrementUserStat(StatTracking.KILL_M, user.id, result.monsterKillCount ?? 0);
		}
		/**
		 * Aucun dialogReturn.
		 *
		 * Après une victoire, le scénario passe à magnet = 11.
		 * Le joueur devra ensuite parler manuellement au Capitaine.
		 */
		req.log.info(
			{
				category: 'fight',
				action: 'fight_completed',
				source: 'dialog',
				userId: authed.id,
				dinozId,
				dialogId,
				phaseId,
				teamSize: team.length,
				won: result.result,
				requestId: req.id
			},
			'Dialog fight completed'
		);
		return reply.send(result);
	}
	/**
	 * Traitement générique des autres combats de dialogue.
	 */
	const companions = dialogFightAllowsGroup(dialogId, phaseId)
		? user.dinoz.filter(
				dinoz =>
					dinoz.id !== dinozId &&
					(dinoz.id === partyId || dinoz.leaderId === partyId) &&
					dinoz.life > 0 &&
					dinoz.state === null &&
					dinoz.placeId === dinozData.placeId &&
					(!nimbaoParty || (!dinoz.canRename && !dinoz.concentration))
			)
		: [];
	const team = [dinozData, ...companions];
	if (nimbaoParty) {
		if (dinozData.concentration || !team.some(member => member.id === partyId && member.leaderId === null)) {
			throw new ExpectedError('unavailableDinoz', { statusCode: 409 });
		}
		if (companions.length) {
			await assertNoActiveMtDungeon(
				authed.id,
				companions.map(member => member.id)
			);
		}
	}
	const scriptedEncounter: ScriptedEncounter | undefined =
		dialogId === 'yakuzi_forges' && phaseId === 'ready'
			? 'kabuki_yakuzi_forges'
			: dialogId === 'yakuzi_gorges' && phaseId === 'combat'
				? 'kabuki_yakuzi_gorges'
				: dialogId === 'igor_kabuki_betrayal' && phaseId === 'attack'
					? 'kabuki_igor_corail'
					: dialogId === 'nimbao_vener_morg' && phaseId === 'fight'
						? 'nimbao_morg_ambush'
						: undefined;
	const fightResult = calculateFightVsMonsters(team, user, dinozData.placeId, monsters, undefined, allies, {
		scriptedEncounter
	});
	for (const attacker of fightResult.attackers) {
		const fighter = fightResult.fighters.find(f => f.id === attacker.dinozId);
		req.log.info(
			{
				category: 'fight',
				action: 'kabuki_fight_debug',
				dialogId,
				phaseId,
				dinozId: attacker.dinozId,
				hpLost: attacker.hpLost,
				startingHp: fighter?.startingHp,
				hpLostIsFinite: Number.isFinite(attacker.hpLost)
			},
			'Kabuki fight HP diagnostics'
		);
	}
	const result = await rewardFightVsMonsters(team, monsters, fightResult, dinozData.placeId, user, {
		xpMultiplier: isIntroFight || isScriptedOutcome ? 0 : 1,
		// La XP de Nimbao y Caushemesh no se dobla, aunque su historia pelee en otros mapas.
		ignoreZoneXp: /^(nimbao|caush)_/.test(dialogId),
		autoReequip: autoReequip
	});
	const activeDinozResult = fightResult.attackers.find(attacker => attacker.dinozId === dinozId);
	const dinozDied = activeDinozResult ? activeDinozResult.hpLost >= dinozData.life : false;
	if (isIntroFight && dinozDied) {
		await updateDinoz(dinozId, {
			life: dinozData.maxLife
		});
	}
	if (isScriptedOutcome && dinozDied) {
		await updateDinoz(dinozId, {
			life: 1
		});
	}
	const winner = fightResult.outcome === FightOutcome.AttackerWin;
	const continues = winner || isScriptedOutcome;
	if (continues && returnPhase) {
		await prisma.$transaction(async tx => {
			const rewardContext = await buildDialogContext(tx, {
				userId: authed.id,
				dinozId,
				dialog
			});
			await applyDialogPhaseEffects(tx, {
				context: rewardContext,
				dialog,
				phase: returnPhase,
				applySpecials: false,
				applyEffects: true
			});
		});
	}
	if (winner && rewardStatusKey && !returnStatusKeys.includes(rewardStatusKey)) {
		const rewardStatusId = dinozStatusIdByKey[rewardStatusKey];
		if (rewardStatusId == null) {
			throw new ExpectedError(`Unknown dialog reward status "${rewardStatusKey}"`);
		}
		const alreadyHasStatus = dinozData.status.some(status => status.statusId === rewardStatusId);
		if (!alreadyHasStatus) {
			await addStatusToDinoz(dinozId, rewardStatusId);
		}
	}
	await incrementUserStat(
		StatTracking.KILL_M,
		user.id,
		fightResult.fighters.filter(f => !f.attacker && f.type === FighterType.MONSTER).length
	);
	req.log.info(
		{
			category: 'fight',
			action: 'fight_completed',
			source: 'dialog',
			userId: authed.id,
			dinozId,
			dialogId,
			phaseId,
			teamSize: team.length,
			won: result.result,
			requestId: req.id
		},
		'Dialog fight completed'
	);
	return reply.send({
		...result,
		dialogReturn:
			continues && returnPhaseId
				? {
						dialogId,
						phaseId: returnPhaseId,
						proof: createDialogProof({
							kind: 'afterFight',
							userId: authed.id,
							dinozId,
							dialogId,
							phaseId: returnPhaseId
						})
					}
				: undefined
	});
}

export async function processDialogFight(
	req: FastifyRequest<{
		Body: ProcessDialogFightInput;
	}>,
	reply: FastifyReply
) {
	if (isMonislWarDialog(req.body.dialogId)) return reply.send(await processMonislWarFight(req.user.id, req.body));
	const { dinozId, dialogId, phaseId, fightProof } = req.body;
	assertDialogProof({ kind: 'fight', userId: req.user.id, dinozId, dialogId, phaseId }, fightProof);
	return withUserGameplayLock(req.user.id, () => processDialogFightUnlocked(req, reply));
}
