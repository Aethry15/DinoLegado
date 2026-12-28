import { PlaceEnum } from '../../enums/PlaceEnum.js';
import { Item } from '../../items/itemList.js';
import { parseCondition } from '../../utils/conditions/parseConditions.js';
import type { DialogDefinition, DialogPhaseDefinition } from '../dialog.js';
import type { DialogEffect } from '../dialogEffect.js';

/** Objetos perdidos. Adaptado de Motion Twin, WebGamesArchives 8b8e2f20, dialogs/papy.xml (CC BY-NC-SA 4.0).
 * Cada enlace inyectado vuelve a comprobar el paso de la cuenta, incluso al responder con otro Dino.
 * Los enlaces de despedida que siguen a una entrega ya corresponden al paso nuevo.
 */
const step = (n: number) => 'scenario(joujou,' + n + ')';
const start = 'scenario(alzaim,19)+mission(magne)+(active(jouetperdu)|admin())';
const afterDay = '(admin()|swait(joujou,24))';
const retry = step(22) + '+(admin()|swait(joujou,20))';
const waiting = step(22) + '+!admin()+!swait(joujou,20)';
type Line = [id: string, next: string[], options?: Partial<DialogPhaseDefinition>];
type Choice = [id: string, target?: string, condition?: string];
function advance(phase: number, tickets = 0): DialogEffect[] {
	const effects: DialogEffect[] = [{ type: 'scenario', scenario: 'joujou', phase }];
	if (tickets) effects.push({ type: 'giveItem', itemId: Item.TICTAC_TICKET, count: tickets, ignoreLimit: true });
	return effects;
}
function scene(
	n: number,
	place: PlaceEnum,
	gfx: string,
	lines: Line[],
	choices: Choice[],
	host?: string,
	entry: string[] = [],
	extra?: string
): DialogDefinition {
	const key = 'npc.joujou.s' + n;
	const gate = extra ? step(n) + '+' + extra : step(n);
	const guard = n === 21 ? '(' + step(21) + '|' + step(22) + ')' : gate;
	return {
		id: 'joujou_' + n,
		place,
		name: 'npc.joujou.names.' + gfx,
		cond: parseCondition(guard),
		pnj: { image: false, gfx, frame: 'speak', background: gfx === 'al_zaimeur' ? '2' : '1' },
		phases: Object.fromEntries(
			lines.map(([id, next, options]) => [id, { id, next, text: key + '.dialog.' + id, ...options }])
		),
		links: Object.fromEntries(
			choices.map(([id, target, condition]) => [
				id,
				{ id, target: target ?? id, text: key + '.choice.' + id, cond: parseCondition(condition ?? gate) }
			])
		),
		...(host
			? { inject: [{ dialogId: host, phaseId: host === 'professor_eugene' ? 'talk' : 'begin', linkIds: entry }] }
			: { first: 'begin' })
	};
}
export const joujouDialogs: DialogDefinition[] = [
	scene(
		0,
		PlaceEnum.PAPY_JOE,
		'papy',
		[
			['jouetPerdu', ['questionok', 'questionko']],
			['questionok', ['gameboy', 'feminin']],
			['questionko', [], { fast: true }],
			['feminin', ['mouais']],
			['mouais', ['gameboy']],
			['gameboy', [], { effects: advance(1) }]
		],
		[['jouetPerdu'], ['questionko'], ['questionok'], ['gameboy'], ['feminin'], ['mouais']],
		'papy_joe',
		['jouetPerdu'],
		start
	),
	scene(1, PlaceEnum.BAO_BOB, 'baofan', [['gameboy1', [], { effects: advance(2) }]], [['gameboy1']], 'bao_fan', [
		'gameboy1'
	]),
	scene(
		2,
		PlaceEnum.BAO_BOB,
		'baobob',
		[
			['gameboy', ['ahbon']],
			['ahbon', [], { effects: advance(3) }]
		],
		[['gameboy'], ['ahbon']],
		'bao_bob',
		['gameboy']
	),
	scene(
		3,
		PlaceEnum.BAO_BOB,
		'baofan',
		[
			['gameboy2', ['gameboy2_1', 'gameboy2_2']],
			['end_rien', [], { fast: true }],
			['gameboy2_2', ['gameboy2_3']],
			['gameboy2_3', ['gameboy2_4']],
			['gameboy2_4', ['gameboy2_5']],
			['gameboy2_5', [], { fast: true, effects: advance(4) }]
		],
		[['gameboy2'], ['gameboy2_1', 'end_rien'], ['gameboy2_2'], ['gameboy2_3'], ['gameboy2_4'], ['gameboy2_5']],
		'bao_fan',
		['gameboy2']
	),
	scene(
		4,
		PlaceEnum.REPAIRE_DU_VENERABLE,
		'baobabe',
		[
			['begin', ['fanbao']],
			['fanbao', ['mince', 'photo']],
			['mince', [], { fast: true }],
			['photo', ['fan', 'belle']],
			['fan', []],
			['belle', ['allons']],
			[
				'allons',
				['demande'],
				{ name: 'npc.joujou.names.tourist_grill', pnj: { gfx: 'tourist_grill', background: '1', frame: 'speak' } }
			],
			['demande', ['demande2']],
			[
				'demande2',
				['ramasser'],
				{ name: 'npc.joujou.names.tourist_grill', pnj: { gfx: 'tourist_grill', background: '1', frame: 'speak' } }
			],
			['ramasser', ['merci'], { special: [{ type: 'popup' }] }],
			['merci', [], { fast: true, effects: advance(5) }]
		],
		[
			['fanbao'],
			['mince'],
			['photo'],
			['belle'],
			['fan'],
			['allons'],
			['demande'],
			['demande2'],
			['ramasser'],
			['merci']
		]
	),
	scene(
		5,
		PlaceEnum.BAO_BOB,
		'baofan',
		[
			['gameboy3', ['gameboy3_1']],
			['gameboy3_1', ['gameboy3_2'], { effects: advance(6) }],
			['gameboy3_2', [], { special: [{ type: 'popup' }] }]
		],
		[['gameboy3'], ['gameboy3_1'], ['gameboy3_2', undefined, step(6)]],
		'bao_fan',
		['gameboy3']
	),
	scene(
		6,
		PlaceEnum.PAPY_JOE,
		'papy',
		[
			['merci', ['tickets']],
			['tickets', ['cadeau', 'jouer'], { effects: advance(7, 3) }],
			['cadeau', [], { special: [{ type: 'popup' }] }]
		],
		[['merci'], ['tickets'], ['cadeau', undefined, step(7)], ['jouer', 'cadeau', step(7)]],
		'papy_joe',
		['merci']
	),
	scene(
		7,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['hochet', ['hochet_1', 'hochet_2']],
			['bye', [], { fast: true, pnj: { frame: 'stop' } }],
			[
				'hochet_1',
				['hochet_3'],
				{ name: 'npc.joujou.names.papy', pnj: { gfx: 'papy', background: '1', frame: 'speak' } }
			],
			['hochet_3', [], { effects: advance(8) }]
		],
		[['hochet'], ['hochet_1'], ['hochet_2', 'bye'], ['hochet_3']],
		'al_zaimeur_missions',
		['hochet'],
		afterDay
	),
	scene(
		8,
		PlaceEnum.CAMP_KORGON,
		'dian',
		[
			['hochet_4', ['hochet_5']],
			['hochet_5', ['hochet_6']],
			['hochet_6', ['hochet_7'], { effects: advance(9) }],
			['hochet_7', [], { special: [{ type: 'popup' }] }]
		],
		[['hochet_4'], ['hochet_5'], ['hochet_6'], ['hochet_7', undefined, step(9)]],
		'dian_korgsey',
		['hochet_4']
	),
	scene(
		9,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['hochet_9', ['hochet_10']],
			[
				'hochet_10',
				['hochet_11'],
				{
					name: 'npc.joujou.names.papy',
					pnj: { gfx: 'papy', background: '1', frame: 'speak' },
					effects: advance(10, 1)
				}
			],
			['hochet_11', [], { special: [{ type: 'popup' }] }]
		],
		[['hochet_9'], ['hochet_10'], ['hochet_11', undefined, step(10)]],
		'al_zaimeur_missions',
		['hochet_9']
	),
	scene(
		10,
		PlaceEnum.PAPY_JOE,
		'papy',
		[
			['robot', ['anorak']],
			[
				'anorak',
				['go'],
				{ name: 'npc.joujou.names.al_zaimeur', pnj: { gfx: 'al_zaimeur', background: '2', frame: 'speak' } }
			],
			[
				'go',
				[],
				{
					fast: true,
					name: 'npc.joujou.names.al_zaimeur',
					pnj: { gfx: 'al_zaimeur', background: '2', frame: 'stop' },
					effects: advance(11)
				}
			]
		],
		[['robot'], ['anorak'], ['go']],
		'papy_joe',
		['robot'],
		afterDay
	),
	scene(
		12,
		PlaceEnum.PAPY_JOE,
		'papy',
		[
			['trouve', ['youpi']],
			['youpi', ['end'], { effects: advance(13, 2) }],
			['end', [], { special: [{ type: 'popup' }] }]
		],
		[['trouve'], ['youpi'], ['end', undefined, step(13)]],
		'papy_joe',
		['trouve']
	),
	scene(
		13,
		PlaceEnum.PAPY_JOE,
		'papy',
		[
			['walk', ['end']],
			['end', [], { fast: true, effects: advance(15) }]
		],
		[['walk'], ['end']],
		'papy_joe',
		['walk'],
		afterDay
	),
	scene(
		15,
		PlaceEnum.CONFINS_DES_STEPPES,
		'trader',
		[
			['begin', ['affaire']],
			['affaire', ['troc']],
			['troc', ['use1', 'use2', 'use3']],
			['use1', []],
			['use2', ['end']],
			['use3', []],
			['end', [], { special: [{ type: 'useGold', amount: 1000 }, { type: 'popup' }], effects: advance(16) }]
		],
		[['affaire'], ['troc'], ['use1'], ['use2'], ['use3'], ['end']]
	),
	scene(
		16,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['hi', ['walk']],
			['walk', ['joie']],
			['joie', ['bof']],
			['bof', ['end'], { effects: advance(17, 1) }],
			['end', [], { special: [{ type: 'popup' }] }]
		],
		[['hi'], ['walk'], ['joie'], ['bof'], ['end', undefined, step(17)]],
		'al_zaimeur_missions',
		['hi']
	),
	scene(
		17,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['pink', ['honte']],
			['honte', ['end']],
			['end', [], { fast: true, pnj: { frame: 'stop' }, effects: advance(18) }]
		],
		[['pink'], ['honte'], ['end']],
		'al_zaimeur_missions',
		['pink'],
		afterDay
	),
	scene(
		18,
		PlaceEnum.AVANT_POSTE_ROCKY,
		'hogan',
		[
			['rose', ['grill']],
			['grill', ['vu']],
			['vu', ['end'], { effects: advance(19) }],
			['end', [], { special: [{ type: 'popup' }] }]
		],
		[['rose'], ['grill'], ['vu'], ['end', undefined, step(19)]],
		'request_office',
		['rose']
	),
	scene(
		19,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['ours', ['tx']],
			['tx', ['suite']],
			[
				'suite',
				['end'],
				{
					name: 'npc.joujou.names.papy',
					pnj: { gfx: 'papy', background: '1', frame: 'speak' },
					effects: advance(20, 2)
				}
			],
			['end', [], { special: [{ type: 'popup' }] }]
		],
		[['ours'], ['tx'], ['suite'], ['end', undefined, step(20)]],
		'al_zaimeur_missions',
		['ours']
	),
	scene(
		20,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['diplome', ['diplome_1', 'diplome_2']],
			['diplome_1', [], { fast: true }],
			['diplome_2', [], { fast: true, pnj: { frame: 'stop' }, effects: advance(21) }]
		],
		[['diplome'], ['diplome_1'], ['diplome_2']],
		'al_zaimeur_missions',
		['diplome'],
		afterDay
	),
	scene(
		21,
		PlaceEnum.UNIVERSITE,
		'eugene',
		[
			['diplome1', ['diplome_10'], { effects: advance(21) }],
			['diplome2', []],
			['diplome', ['diplome_1']],
			['diplome_1', ['diplome_3']],
			['diplome_3', ['diplome_4']],
			['diplome_4', ['diplome_5']],
			['diplome_5', ['diplome_6']],
			['diplome_6', ['diplome_7', 'diplome_8', 'diplome_9']],
			['diplome_7', ['diplome_7', 'diplome_9']],
			['diplome_8', ['diplome_7', 'diplome_9']],
			['diplome_10', ['diplome_10_suite']],
			[
				'diplome_10_suite',
				[
					'diplome_11',
					'diplome_12',
					'diplome_13',
					'diplome_14',
					'diplome_15',
					'diplome_16',
					'diplome_17',
					'diplome_18',
					'diplome_19',
					'diplome_20',
					'diplome_21',
					'diplome_22',
					'diplome_23',
					'diplome_24'
				]
			],
			['youfail', [], { effects: advance(22) }],
			['success', ['success2'], { effects: advance(23) }],
			['success2', [], { special: [{ type: 'popup' }] }]
		],
		[
			['diplome'],
			['diplome1', undefined, retry],
			['diplome2', undefined, waiting],
			['diplome_1'],
			['diplome_3'],
			['diplome_4'],
			['diplome_5'],
			['diplome_6'],
			['diplome_7'],
			['diplome_8'],
			['diplome_9', 'diplome_10'],
			['diplome_10', undefined, step(21)],
			['diplome_10_suite'],
			['diplome_11', 'youfail'],
			['diplome_12', 'diplome_10'],
			['diplome_13', 'youfail'],
			['diplome_14', 'youfail'],
			['diplome_15', 'youfail'],
			['diplome_16', 'youfail'],
			['diplome_17', 'youfail'],
			['diplome_18', 'success'],
			['diplome_19', 'youfail'],
			['diplome_20', 'youfail'],
			['diplome_21', 'youfail'],
			['diplome_22', 'youfail'],
			['diplome_23', 'youfail'],
			['diplome_24', 'youfail'],
			['success2', undefined, step(23)]
		],
		'professor_eugene',
		['diplome', 'diplome1', 'diplome2']
	),
	scene(
		23,
		PlaceEnum.PAPY_JOE,
		'al_zaimeur',
		[
			['diplome', ['diplome_2']],
			[
				'diplome_2',
				['diplome_3'],
				{
					name: 'npc.joujou.names.papy',
					pnj: { gfx: 'papy', background: '1', frame: 'speak' },
					effects: advance(24, 3)
				}
			],
			['diplome_3', ['end'], { pnj: { frame: 'stop' } }],
			['end', [], { name: 'npc.joujou.names.papy', pnj: { gfx: 'papy', background: '1', frame: 'speak' } }]
		],
		[['diplome'], ['diplome_2'], ['diplome_3', undefined, step(24)], ['end', undefined, step(24)]],
		'al_zaimeur_missions',
		['diplome']
	)
];
