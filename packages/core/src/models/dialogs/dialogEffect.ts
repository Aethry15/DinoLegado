import { PlaceEnum } from '../enums/PlaceEnum.js';
import { TutorialEvent } from '../tutorial/tutorial.js';

export type DialogMoneyType = 'GOLD' | 'TREASURE_TICKET';

export type DialogEffect =
	| { type: 'effect'; effect: string }
	| { type: 'noEffect'; effect: string }
	| { type: 'collection'; collection: string }
	| { type: 'removeCollection'; collection: string }
	| { type: 'skill'; skillid: number }
	| { type: 'url'; url: string }
	| { type: 'scenario'; scenario: string; phase: number }
	| { type: 'scenarioDelta'; scenario: string; delta: number }
	| { type: 'tutorialEvent'; event: TutorialEvent }
	| { type: 'tutorialRefresh' }
	/** `ignoreLimit`: premio único que se entrega entero aunque supere el límite de la mochila. */
	| { type: 'giveItem'; itemId: number; count: number; ignoreLimit?: boolean }
	| { type: 'giveRandomItem'; itemIds: number[] }
	| { type: 'unlockMission'; mission: string }
	| { type: 'friend'; monster: string | null }
	| { type: 'moveRandom'; places: PlaceEnum[]; all: boolean }
	| { type: 'heal'; amount: number }
	| { type: 'dialect'; dialect: string }
	| { type: 'tag'; name: string }
	| { type: 'removeTag'; name: string }
	| { type: 'gameVar'; variable: string; qty: number }
	| { type: 'userVar'; variable: string; qty: number }
	| { type: 'giveIngredient'; ingredientId: number; count: number }
	| { type: 'giveMoney'; moneyType: DialogMoneyType; amount: number }
	| { type: 'startConcentration' }
	/** Caushemesh paso 16 (`/act/union`): el Dino se pone en formación frente a la puerta (14 Dinos). */
	| { type: 'caushUnion' }
	| { type: 'clinicTreatment' }
	| { type: 'clinicSurgery' }
	/** Duel of the wands: the Elemental Master gives the account its wand. */
	| { type: 'giveWand' }
	/** Despegue del Flying Broky 5 (broc.xml: drand(6) entre depart_1..depart_5). */
	| { type: 'brocFlight' }
	| { type: 'jovebozeIslandAccess'; action: 'check' | 'request' | 'grant' };
