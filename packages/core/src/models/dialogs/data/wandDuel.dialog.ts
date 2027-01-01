import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import { type Wand, WANDS } from '../../wandDuel/wandDuel.js';
import { defineDialog } from '../defineDialog.js';
import { elementalMasterDialog } from './elementalMaster.dialog.js';

export const WAND_DUEL_DIALOG_ID = 'wand_duel';

/** What the server tells this conversation: that the duel is on, that the shield has fallen, and the account's wand. */
export const WAND_DUEL_DIALOG_EVENT = 'WAND_DUEL';
export const WAND_DUEL_WON_DIALOG_EVENT = 'WAND_DUEL_WON';
export const WAND_DIALOG_TAG = 'wand';
export const wandDialogTag = (wand: Wand) => `${WAND_DIALOG_TAG}_${wand}`;

const text = (name: string) => `npc.elMaster.wand.${name}`;
const byWand = <T>(entry: (wand: Wand) => T) => Object.fromEntries(WANDS.map(wand => [wand, entry(wand)]));
const asks = (but?: string) => ['plan', 'origin', 'take'].filter(link => link !== but);
const WITHOUT_WAND = `!tag(${WAND_DIALOG_TAG})`;
const WON = `event(${WAND_DUEL_WON_DIALOG_EVENT})`;
const greeting = (condition: string) => ({
	text: 'npc.elMaster.choice.talk',
	cond: parseCondition(`${WITHOUT_WAND}+${condition}`)
});

/**
 * Duel of the wands: while it lasts, the Elemental Master comes down to the University, where any Dinoz can go, with a
 * chest of wands for whoever has none. It is the wand that chooses. Once the shield falls there is something he cannot get
 * out of his head, which is left for a next part. His own conversation in Lavapit stays as it is.
 */
export const wandDuelDialog = defineDialog({
	id: WAND_DUEL_DIALOG_ID,
	place: PlaceEnum.UNIVERSITE,
	name: elementalMasterDialog.name,
	first: 'begin',
	cond: parseCondition(`event(${WAND_DUEL_DIALOG_EVENT})`),
	// The same portrait, with the library of the University behind.
	pnj: { ...elementalMasterDialog.pnj, gfx: 'elmasterUniv' },
	phases: {
		begin: { id: 'begin', text: text('dialog.begin'), next: ['talk', 'calm', 'again', 'doubt'] },
		talk: { id: 'talk', text: text('dialog.talk'), next: asks() },
		calm: { id: 'calm', text: text('dialog.calm'), next: ['take', 'doubt'] },
		plan: { id: 'plan', text: text('dialog.plan'), next: asks('plan') },
		origin: { id: 'origin', text: text('dialog.origin'), next: asks('origin') },
		take: { id: 'take', text: text('dialog.take'), next: [...WANDS], effects: [{ type: 'giveWand' }] },
		again: { id: 'again', text: text('dialog.again'), next: [] },
		doubt: { id: 'doubt', text: text('dialog.doubt'), next: ['take'] },
		...byWand(wand => ({ id: wand, text: text(`dialog.${wand}`), next: [] }))
	},
	links: {
		talk: { id: 'talk', ...greeting(`!${WON}`) },
		calm: { id: 'calm', ...greeting(WON) },
		plan: { id: 'plan', text: text('choice.plan') },
		origin: { id: 'origin', text: text('choice.origin') },
		take: { id: 'take', text: text('choice.take'), cond: parseCondition(WITHOUT_WAND) },
		again: { id: 'again', text: text('choice.again'), cond: parseCondition(`tag(${WAND_DIALOG_TAG})`) },
		doubt: { id: 'doubt', text: text('choice.doubt'), cond: parseCondition(WON) },
		...byWand(wand => ({
			id: wand,
			text: text(`choice.${wand}`),
			cond: parseCondition(`tag(${wandDialogTag(wand)})`)
		}))
	}
});
