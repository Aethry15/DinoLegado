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
	attackClanCastle,
	bringClanWarOffering,
	buildClanCastle,
	castClanSpell,
	declareClanWar,
	getClanWar,
	hastenClanCastle,
	orderCastleGuards,
	removeCastleGuard,
	startClanCastleWork
} from '../Service/clanWar.service.js';

export async function clanWarRoutes(app: FastifyInstance) {
	const tags = ['ClanWar'];
	const preHandler = app.authenticate;

	app.get('/clan/:clanId', { preHandler, schema: { tags, params: clanIdParamSchema } }, getClanWar);
	app.post('/castle', { preHandler, schema: { tags } }, buildClanCastle);
	app.post('/castle/hasten', { preHandler, schema: { tags } }, hastenClanCastle);
	app.post('/works', { preHandler, schema: { tags, body: clanCastleWorkSchema } }, startClanCastleWork);
	app.post('/spells', { preHandler, schema: { tags, body: clanSpellSchema } }, castClanSpell);
	app.post('/offering', { preHandler, schema: { tags } }, bringClanWarOffering);
	app.post('/declare', { preHandler, schema: { tags, body: clanWarRivalSchema } }, declareClanWar);
	app.post('/guards', { preHandler, schema: { tags, body: clanWarDinozSchema } }, addCastleGuard);
	app.post('/guards/leave', { preHandler, schema: { tags, body: clanWarDinozSchema } }, removeCastleGuard);
	app.post('/guards/order', { preHandler, schema: { tags, body: clanWarGuardOrderSchema } }, orderCastleGuards);
	app.post('/attack', { preHandler, schema: { tags, body: clanWarAttackSchema } }, attackClanCastle);
}
