import type { ScenarioWait } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import {
	ALZAIM_ARCHIVES_WAIT_HOURS,
	ALZAIM_SCENARIO_STEPS
} from '@dinorpg/core/models/scenarios/data/alzaimScenario.js';
import {
	FMEDAL_SCENARIO_STEPS,
	FMEDAL_TRANSLATION_WAIT_HOURS,
	FMEDAL_FORGE_WAIT_HOURS
} from '@dinorpg/core/models/scenarios/data/fmedalScenario.js';
import { KABUKI_WAITS_HOURS } from '@dinorpg/core/models/scenarios/data/kabukiScenario.js';
import { MBEGIN_STAGE } from '@dinorpg/core/models/scenarios/data/mbeginScenario.js';
import type { Prisma, Role } from '../../../../prisma/index.js';
import { readMonislScenarioState, MonislScenarioStateError } from './monislScenarioState.service.js';
import { getMonislTimerStatus, type MonislTimerId } from './monislTimer.service.js';

type Step = { scenarioKey: string; progression: number; updatedAt: Date };
type Account = { id: string; role: Role; scenarios: Step[] };
type Key = ScenarioWait['key'];

// Only mandatory swait gates. At caush 38 the throne room is already open.
// Random encounters, night-time windows and the clinic cooldown are not quest waits.
const hours: Partial<Record<Key, Record<number, number>>> = {
	alzaim: { [ALZAIM_SCENARIO_STEPS.ARCHIVES_WAIT]: ALZAIM_ARCHIVES_WAIT_HOURS },
	fmedal: {
		[FMEDAL_SCENARIO_STEPS.TRANSLATION]: FMEDAL_TRANSLATION_WAIT_HOURS,
		[FMEDAL_SCENARIO_STEPS.FORGING]: FMEDAL_FORGE_WAIT_HOURS
	},
	kabuki: {
		2: KABUKI_WAITS_HOURS.YAKUZI_SECOND_BET,
		10: KABUKI_WAITS_HOURS.IGOR_SCROLL,
		17: KABUKI_WAITS_HOURS.IGOR_AURA
	},
	caush: { 8: 1, 13: 24, 37: 24 },
	nimba2: { 15: 5, 21: 1, 22: 1, 23: 5 }
};

function islandTimer({ scenarioKey, progression }: Step): MonislTimerId | undefined {
	if (scenarioKey === 'mbegin') {
		if (progression === MBEGIN_STAGE.REQUEST_FIRST_WAIT) return 'mbeginFirstWait';
		if (progression === MBEGIN_STAGE.REQUEST_SECOND_WAIT) return 'mbeginSecondWait';
	}
	if (scenarioKey === 'monisl') {
		if (progression === 2) return 'mayinca';
		if (progression === 6) return 'frutox';
		if (progression === 11) return 'vegetox';
	}
}

export async function getScenarioWaits(
	tx: Prisma.TransactionClient,
	player: Account,
	now = new Date()
): Promise<ScenarioWait[]> {
	const serverNowMs = now.getTime();
	const waits: ScenarioWait[] = [];
	const admin = player.role === 'ADMIN' || player.role === 'SUPER_ADMIN';
	const timers: MonislTimerId[] = [];
	function add(key: Key, waitUntilMs: number) {
		if (waitUntilMs > serverNowMs) waits.push({ key, waitUntilMs, serverNowMs });
	}
	for (const step of player.scenarios) {
		const timer = islandTimer(step);
		if (timer) timers.push(timer);
		const key = step.scenarioKey as Key;
		if (admin && key !== 'nimba2') continue;
		const duration = hours[key]?.[step.progression];
		if (duration) add(key, step.updatedAt.getTime() + duration * 3600000);
	}
	if (timers.length) {
		try {
			const snapshot = await readMonislScenarioState(tx, player.id);
			if (snapshot.kind === 'v2') {
				for (const timer of timers) {
					const status = getMonislTimerStatus(snapshot, timer, now);
					// The island checks now > expiry, whereas swait uses >=.
					if (status.expiresAt && !status.satisfied)
						add(
							timer === 'mbeginFirstWait' || timer === 'mbeginSecondWait' ? 'mbegin' : timer,
							Date.parse(status.expiresAt) + 1
						);
				}
			}
		} catch (error) {
			// An invalid legacy quest must not prevent loading the Dino's fiche.
			if (!(error instanceof MonislScenarioStateError)) throw error;
		}
	}
	return waits.sort((a, b) => a.waitUntilMs - b.waitUntilMs);
}
