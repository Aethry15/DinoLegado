import type { Prisma } from '../../../../prisma/index.js';
import {
	type MonislScenarioSnapshot,
	readMonislScenarioState
} from '../../Scenario/Service/monislScenarioState.service.js';
import type { DialogContext } from '../Controller/dialog.context.js';

/**
 * What the dialogs of Monster Island look up to know whether they are open. Listing the dialogs of a whole
 * account brings it already read (`context.monisl`); without it, each dialog reads it for itself.
 */
export type MonislDialogReads = {
	/** The Dinoz is neither resting, frozen, mining... nor concentrating. */
	isDinozFree: boolean;
	/** The Dinoz already has its name. */
	isDinozNamed: boolean;
	scenario(): Promise<MonislScenarioSnapshot>;
	finalMapId(dungeonId: string): Promise<string | null>;
};

/** Only a Dinoz with nothing else to do talks here, and everyone but the guards wants it to have its name. */
export async function canDinozTalk(
	tx: Prisma.TransactionClient,
	context: DialogContext,
	{ named }: { named: boolean }
): Promise<boolean> {
	if (context.monisl) return context.monisl.isDinozFree && (!named || context.monisl.isDinozNamed);
	const dinoz = await tx.dinoz.findFirst({
		where: {
			id: context.dinoz.id,
			userId: context.user.id,
			state: null,
			concentration: null,
			...(named && { canRename: false })
		},
		select: { id: true }
	});
	return dinoz !== null;
}

/** The account's progress in Monster Island. */
export function readMonislProgress(tx: Prisma.TransactionClient, context: DialogContext) {
	return context.monisl?.scenario() ?? readMonislScenarioState(tx, context.user.id);
}

/** The map where the account finished this dungeon, or null if it has not. */
export async function readMonislFinalMapId(
	tx: Prisma.TransactionClient,
	{ user, monisl }: Pick<DialogContext, 'monisl'> & { user: Pick<DialogContext['user'], 'id'> },
	dungeonId: string
): Promise<string | null> {
	if (monisl) return monisl.finalMapId(dungeonId);
	const completion = await tx.monislDungeonCompletion.findUnique({
		where: { userId_dungeonId: { userId: user.id, dungeonId } },
		select: { finalMapId: true }
	});
	return completion?.finalMapId ?? null;
}
