import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Item } from '../../items/itemList.js';
import { GULOM_GROUP } from '../../missions/data/gulom.missions.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { defineDialog } from '../defineDialog.js';
import type { DialogPnj } from '../dialog.js';

/**
 * Gulom, el discípulo perdido del Mundo Sombra.
 *
 * - En las Caídas Mutantes: con la Llave de Sylvanegra y un Elixir de Vida, lleva al grupo
 *   al Remolino de almas perdidas. Con el Orbe Oscuro ya no hace falta (el mapa abre el paso).
 * - En el Remolino: da sus 5 misiones y, al terminar la última, el Trozo de Orbe Oscuro.
 *
 * Todo depende de la función `gulom` del juego (`active(gulom)`).
 */
const GULOM_PNJ: DialogPnj = { image: true, gfx: 'gulom', frame: 'speak', background: '1' };
const c = (value: string) => parseCondition(value);

const T = 'npc.gulom.dialog';
const L = 'npc.gulom.choice';

export const gulomChutesDialog = defineDialog({
	id: 'gulom_chutes',
	place: PlaceEnum.CHUTES_MUTANTES,
	name: 'npc.gulom.name',
	cond: c('active(gulom)+pos(chutes)+!fx(morsso)'),
	pnj: GULOM_PNJ,
	first: 'begin',
	phases: {
		begin: { id: 'begin', text: `${T}.chutes.begin`, next: ['hello', 'again'] },
		hello: { id: 'hello', text: `${T}.chutes.hello`, next: ['where'] },
		where: { id: 'where', text: `${T}.chutes.where`, next: ['help'] },
		help: { id: 'help', text: `${T}.chutes.help`, next: ['bye', 'dark'] },
		bye: { id: 'bye', text: `${T}.chutes.bye`, fast: true },
		dark: { id: 'dark', text: `${T}.chutes.dark`, next: ['dreadful'] },
		dreadful: { id: 'dreadful', text: `${T}.chutes.dreadful`, next: ['noElixir', 'travel'] },
		noElixir: { id: 'noElixir', text: `${T}.chutes.noElixir`, fast: true },
		travel: {
			id: 'travel',
			text: `${T}.chutes.travel`,
			// Sin escenario que vigilar: el viaje mueve al grupo fuera de las Caídas en la misma
			// transacción que gasta el Elixir, así que la fase no se puede repetir sin otro Elixir.
			needCheck: false,
			special: [{ type: 'useItem', itemId: Item.ELIXIR_OF_LIFE, count: 1 }],
			effects: [{ type: 'moveRandom', places: [PlaceEnum.GOUFFRE], all: true }]
		}
	},
	links: {
		hello: { id: 'hello', text: `${L}.hello` },
		again: { id: 'again', text: `${L}.again`, target: 'dreadful', cond: c('fx(sylkey)') },
		where: { id: 'where', text: `${L}.where` },
		help: { id: 'help', text: `${L}.help` },
		bye: { id: 'bye', text: `${L}.bye`, cond: c('!fx(sylkey)') },
		dark: { id: 'dark', text: `${L}.dark`, cond: c('fx(sylkey)') },
		dreadful: { id: 'dreadful', text: `${L}.dreadful` },
		noElixir: { id: 'noElixir', text: `${L}.noElixir`, cond: c('!hasobject(elixir_of_life)') },
		travel: { id: 'travel', text: `${L}.travel`, cond: c('fx(sylkey)+hasobject(elixir_of_life)'), confirm: true }
	}
});

export const gulomDarkWorldDialog = defineDialog({
	id: 'gulom_dkchut',
	place: PlaceEnum.GOUFFRE,
	name: 'npc.gulom.name',
	cond: c('active(gulom)+pos(dkchut)'),
	pnj: GULOM_PNJ,
	first: 'begin',
	phases: {
		begin: { id: 'begin', text: `${T}.dark.begin`, next: ['missions', 'orb', 'leave'] },
		missions: { id: 'missions', text: '', special: [{ type: 'missions', group: GULOM_GROUP }] },
		orb: {
			id: 'orb',
			text: `${T}.dark.orb`,
			effects: [{ type: 'effect', effect: 'morsso' }]
		},
		leave: { id: 'leave', text: `${T}.dark.leave`, fast: true }
	},
	links: {
		missions: { id: 'missions', text: `${L}.missions` },
		orb: { id: 'orb', text: `${L}.orb`, cond: c('mission(lumi)+!fx(morsso)') },
		leave: { id: 'leave', text: `${L}.leave` }
	}
});

export const gulomDialogs = [gulomChutesDialog, gulomDarkWorldDialog];
