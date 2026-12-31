import type { FastifyInstance } from 'fastify';

import { clanIdParamSchema } from '../Schema/clan.schema.js';
import {
	clanCastleWorkSchema,
	clanSpellSchema,
	clanWarAttackSchema,
	clanWarDinozSchema,
	clanWarGuardOrderSchema,
	clanWarRivalSchema
} from '../Schema/clanWar.schema.js';
import {
	addCastleGuard,
	askClanAlliance,
	attackClanCastle,
	buildClanCastle,
	castClanSpell,
	convertClanWarRecipe,
	declareClanWar,
	dropClanAllianceRequest,
	getClanWar,
	orderCastleGuards,
	removeCastleGuard,
	repairAllyCastle,
	startClanCastleWork
} from '../Service/clanWar.service.js';

export async function clanWarRoutes(app: FastifyInstance) {
	const tags = ['ClanWar'];
	const preHandler = app.authenticate;

	app.get('/clan/:clanId', { preHandler, schema: { tags, params: clanIdParamSchema } }, getClanWar);
	app.post('/castle', { preHandler, schema: { tags } }, buildClanCastle);
	app.post('/works', { preHandler, schema: { tags, body: clanCastleWorkSchema } }, startClanCastleWork);
	app.post('/spells', { preHandler, schema: { tags, body: clanSpellSchema } }, castClanSpell);
	app.post('/recipe', { preHandler, schema: { tags } }, convertClanWarRecipe);
	app.post('/declare', { preHandler, schema: { tags, body: clanWarRivalSchema } }, declareClanWar);
	app.post('/allies', { preHandler, schema: { tags, body: clanWarRivalSchema } }, askClanAlliance);
	app.post('/allies/drop', { preHandler, schema: { tags, body: clanWarRivalSchema } }, dropClanAllianceRequest);
	app.post('/allies/repair', { preHandler, schema: { tags, body: clanWarAttackSchema } }, repairAllyCastle);
	app.post('/guards', { preHandler, schema: { tags, body: clanWarDinozSchema } }, addCastleGuard);
	app.post('/guards/leave', { preHandler, schema: { tags, body: clanWarDinozSchema } }, removeCastleGuard);
	app.post('/guards/order', { preHandler, schema: { tags, body: clanWarGuardOrderSchema } }, orderCastleGuards);
	app.post('/attack', { preHandler, schema: { tags, body: clanWarAttackSchema } }, attackClanCastle);
}
