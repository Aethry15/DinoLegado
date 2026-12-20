import { RuntimeDialog, RuntimeDialogPhase } from '@dinorpg/core/models/dialogs/dialogRuntime.js';

const RETURN_PHASES: Readonly<Record<string, string>> = {
	water_fight: 'water_win',
	fire_fight: 'fire_win',
	attack: 'attack_win',
	show: 'show_win',
	fight: 'fight_win',
	ready: 'ready_win',
	combat: 'combat_win'
};

/**
 * Fase a la que vuelve la conversación tras ganar el combate de `phaseId`.
 * Una conversación inyectada en otra (`inject`) lleva sus fases con el prefijo `<diálogo>_`:
 * `king_vener_fight` vuelve a `king_vener_fight_win`.
 */
export function resolveDialogReturnPhase(phaseId: string, won: boolean): string | undefined {
	if (!won) return undefined;
	const direct = resolveUnprefixedReturnPhase(phaseId);
	if (direct) return direct;
	for (const [fightPhase, returnPhase] of Object.entries(RETURN_PHASES)) {
		const suffix = `_${fightPhase}`;
		if (phaseId.length > suffix.length && phaseId.endsWith(suffix)) {
			return `${phaseId.slice(0, -suffix.length)}_${returnPhase}`;
		}
	}
	return undefined;
}

function resolveUnprefixedReturnPhase(phaseId: string): string | undefined {
	switch (phaseId) {
		case 'water_fight':
			return 'water_win';
		case 'fire_fight':
			return 'fire_win';
		case 'attack':
			return 'attack_win';
		case 'show':
			return 'show_win';
		case 'fight':
			return 'fight_win';
		case 'ready':
			return 'ready_win';
		case 'combat':
			return 'combat_win';
		default:
			return undefined;
	}
}

export function getDialogFightSpecialStatusKey(phase: RuntimeDialogPhase): string | undefined {
	const statusSpecial = phase.special.find(special => special.type === 'status');
	return statusSpecial?.type === 'status' ? statusSpecial.status : undefined;
}

export function getDialogReturnStatusKeys(phase?: RuntimeDialogPhase): string[] {
	return phase?.effects.flatMap(effect => (effect.type === 'effect' ? [effect.effect] : [])) ?? [];
}

export function getDialogFightLockStatusKey(
	fightPhase: RuntimeDialogPhase,
	returnPhase?: RuntimeDialogPhase
): string | undefined {
	return getDialogFightSpecialStatusKey(fightPhase) ?? getDialogReturnStatusKeys(returnPhase)[0];
}

export function findDialogFightPhaseByReturnPhase(
	dialog: RuntimeDialog,
	returnPhaseId: string
): RuntimeDialogPhase | undefined {
	return Object.values(dialog.phases).find(phase => {
		const isFightPhase = phase.special.some(
			special => special.type === 'startFight' || special.type === 'fight' || special.type === 'fightGroup'
		);
		return isFightPhase && resolveDialogReturnPhase(phase.id, true) === returnPhaseId;
	});
}
