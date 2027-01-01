import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';

/**
 * Broc en su taller. Motion Twin, xml/es/dialogs/broc.xml: misiones.
 * Los viajes a Nimbao en el Flying Broky se inyectan desde nimbao.dialog.ts.
 * El taller queda vacío durante sus salidas horarias o tras un accidente.
 * Retrato: animación original `public/swf/broc.swf` (dinorpg-extra, «PNJ (SWF)»).
 */
export const brocDialog = defineDialog({
	id: 'broc',
	place: PlaceEnum.ATELIER_BROC,
	name: 'npc.broc.name',
	pnj: {
		image: false,
		gfx: 'broc',
		frame: 'speak',
		background: '1'
	},
	cond: parseCondition('hourrand(24,4+)+!(tag(brocport)|tag(brocbslt)|tag(brocilewkk))'),
	first: 'begin',
	phases: {
		begin: {
			id: 'begin',
			text: 'npc.broc.dialog.begin',
			next: ['missions']
		},
		missions: {
			id: 'missions',
			text: '',
			special: [
				{
					type: 'missions',
					group: 'broc'
				}
			]
		}
	},
	links: {
		missions: {
			id: 'missions',
			text: 'npc.broc.choice.missions'
		}
	}
});
