import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { defineDialog } from '../defineDialog.js';

/**
 * Broc en su taller. Motion Twin, xml/es/dialogs/broc.xml: solo la parte de misiones.
 * Los viajes a Nimbao en el Flying Broky se añadirán con el escenario de Nimbao.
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
	cond: { type: 'true' },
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
