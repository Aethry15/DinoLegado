import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import type { DialogDefinition } from '../dialog.js';

const cost = 100;

export const forgeSmithDialog: DialogDefinition = {
	id: 'forge_smith',
	place: PlaceEnum.FORGES_DU_GTC,
	cond: parseCondition('fx(brkpel)|fx(brkpe2)'),
	name: 'npc.forgeSmith.name',
	pnj: { image: false, gfx: 'forgeron', frame: 'speak', background: '1' },
	phases: {
		begin: { id: 'begin', text: 'npc.forgeSmith.begin', next: ['repair', 'repair2'] },
		repair: {
			id: 'repair',
			text: 'npc.forgeSmith.done',
			next: [],
			special: [{ type: 'useGold', amount: cost }],
			effects: [
				{ type: 'noEffect', effect: 'brkpel' },
				{ type: 'effect', effect: 'pelle' }
			]
		},
		repair2: {
			id: 'repair2',
			text: 'npc.forgeSmith.done',
			next: [],
			special: [{ type: 'useGold', amount: cost }],
			effects: [
				{ type: 'noEffect', effect: 'brkpe2' },
				{ type: 'effect', effect: 'pelle2' }
			]
		}
	},
	links: {
		repair: { id: 'repair', text: 'npc.forgeSmith.repair', cond: parseCondition('fx(brkpel)'), confirm: true },
		repair2: { id: 'repair2', text: 'npc.forgeSmith.repair2', cond: parseCondition('fx(brkpe2)'), confirm: true }
	}
};
