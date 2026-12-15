import { describe, expect, it } from 'vitest';

import { caushDialogs } from '../../src/models/dialogs/data/caush.dialog.js';
import { Ingredient, ingredientList } from '../../src/models/ingredients/ingredientList.js';
import { Boss, bossList } from '../../src/models/monster/bossList.js';
import { monsterByKey } from '../../src/models/monster/monsterKeyMap.js';

describe('Caushemesh parte 4: Mandrágora y Sofía', () => {
	const byId = new Map(caushDialogs.map(dialog => [dialog.id, dialog]));
	const scenarioOf = (dialogId: string, phaseId: string) =>
		byId.get(dialogId)!.phases[phaseId].effects?.find(effect => effect.type === 'scenario');

	it('Mandrágora de combate tiene la ficha de mandr3 (monsters.xml)', () => {
		const fiche = bossList[Boss.MANDRAGORE_CAUSH];
		expect(monsterByKey.mandr3).toBe(fiche);
		// DinoLegado: bajada para pelearla en grupo (MT: nivel 80, +80 ataque, +140 defensa, 2000 PV).
		expect([fiche.level, fiche.bonus_attack, fiche.bonus_defense, fiche.hp, fiche.xp, fiche.gold]).toEqual([
			60, 70, 120, 1500, 0, 0
		]);
		expect(fiche.display).toBe('mandragore');
	});

	it('en la villa se pelea contra mandr3 y la búsqueda pasa al paso 33', () => {
		const villa = byId.get('caush_mandra_villa')!;
		expect(villa.phases.fight.special).toEqual([{ type: 'fightGroup', monsters: ['mandr3'], friends: [] }]);
		expect(villa.phases.fight_win.next).toEqual(['fond']);
		expect(scenarioOf('caush_mandra_villa', 'fight_win')).toEqual({ type: 'scenario', scenario: 'caush', phase: 33 });
	});

	it('la flaureola se entrega una vez y abre el reencuentro', () => {
		const flower = byId.get('caush_mandra_flower')!;
		// Entrega y avance van juntos en la última fase: la condición del diálogo (paso 35) se vuelve a
		// comprobar en cada respuesta.
		expect(flower.phases.motiv.special).toEqual([
			{ type: 'useIngredient', ingredientId: ingredientList[Ingredient.FLAUREOLE].ingredientId, count: 1 }
		]);
		expect(scenarioOf('caush_mandra_flower', 'motiv')?.phase).toBe(36);
		expect(flower.phases.found.effects ?? []).toEqual([]);
	});

	it('los avances de la parte 4 solo están en fases finales o en la vuelta del combate', () => {
		const ids = [
			'caush_mandra_villa',
			'caush_mandra_gate',
			'caush_mandra_gift',
			'caush_mandra_flower',
			'caush_sofia_reunion'
		];
		for (const id of ids) {
			for (const phase of Object.values(byId.get(id)!.phases)) {
				const advances = (phase.effects ?? []).some(effect => effect.type === 'scenario');
				if (advances && phase.id !== 'fight_win') expect(phase.next ?? [], `${id}:${phase.id}`).toEqual([]);
			}
		}
	});

	it('cada conversación deja la búsqueda en el paso siguiente (33 a 37)', () => {
		expect(scenarioOf('caush_mandra_gate', 'paf')?.phase).toBe(34);
		expect(scenarioOf('caush_mandra_gift', 'idee')?.phase).toBe(35);
		expect(scenarioOf('caush_sofia_reunion', 'good')?.phase).toBe(37);
	});
});
