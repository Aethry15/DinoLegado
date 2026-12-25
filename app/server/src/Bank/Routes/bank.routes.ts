import type { FastifyInstance } from 'fastify';

import { betDojo, claimDojo, dojoBoard } from '../Controller/dojoBet.controller.js';
import { claimPrediction, predictionBoard, submitPrediction } from '../Controller/prediction.controller.js';
import {
	claimBankSavingParamsSchema,
	convertTreasureTicketsBodySchema,
	dojoBetBody,
	predictionBody,
	predictionClaimBody
} from '../Schema/bank.schema.js';
import {
	buyTreasureTicketsController,
	convertTreasureTicketsController,
	getBankExchangeRateController
} from '../Service/bank.service.js';
import {
	claimBankSavingController,
	createBankSavingController,
	getBankSavingsController
} from '../Service/bankSaving.service.js';

export async function bankRoutes(app: FastifyInstance) {
	app.get('/dojo-bets', { preHandler: app.authenticate, schema: { tags: ['Bank'] } }, async (req, reply) => {
		return reply.header('Cache-Control', 'private, no-store').send(await dojoBoard(req.user.id));
	});
	app.post(
		'/dojo-bets',
		{ preHandler: app.authenticate, schema: { tags: ['Bank'], body: dojoBetBody } },
		async (req, reply) => {
			await betDojo(req.user.id, dojoBetBody.parse(req.body));
			return reply.header('Cache-Control', 'private, no-store').send(await dojoBoard(req.user.id));
		}
	);
	app.post(
		'/dojo-bets/claim',
		{ preHandler: app.authenticate, schema: { tags: ['Bank'], body: predictionClaimBody } },
		async (req, reply) => {
			await claimDojo(req.user.id, predictionClaimBody.parse(req.body).matchId);
			return reply.header('Cache-Control', 'private, no-store').send(await dojoBoard(req.user.id));
		}
	);
	app.get('/predictions', { preHandler: app.authenticate, schema: { tags: ['Bank'] } }, async (req, reply) => {
		return reply.header('Cache-Control', 'private, no-store').send(await predictionBoard(req.user.id));
	});
	app.post(
		'/predictions',
		{ preHandler: app.authenticate, schema: { tags: ['Bank'], body: predictionBody } },
		async (req, reply) => {
			await submitPrediction(req.user.id, predictionBody.parse(req.body));
			return reply.header('Cache-Control', 'private, no-store').send(await predictionBoard(req.user.id));
		}
	);
	app.post(
		'/predictions/claim',
		{ preHandler: app.authenticate, schema: { tags: ['Bank'], body: predictionClaimBody } },
		async (req, reply) => {
			await claimPrediction(req.user.id, predictionClaimBody.parse(req.body).matchId);
			return reply.header('Cache-Control', 'private, no-store').send(await predictionBoard(req.user.id));
		}
	);
	app.get(
		'/rate',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Bank']
			}
		},
		getBankExchangeRateController
	);
	app.post(
		'/treasure-tickets/convert',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Bank'],
				body: convertTreasureTicketsBodySchema
			}
		},
		convertTreasureTicketsController
	);
	app.post(
		'/treasure-tickets/buy',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Bank'],
				body: convertTreasureTicketsBodySchema
			}
		},
		buyTreasureTicketsController
	);
	app.get(
		'/savings',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Bank']
			}
		},
		getBankSavingsController
	);
	app.post(
		'/savings',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Bank']
			}
		},
		createBankSavingController
	);
	app.post(
		'/savings/:id/claim',
		{
			preHandler: app.authenticate,
			schema: {
				tags: ['Bank'],
				params: claimBankSavingParamsSchema
			}
		},
		claimBankSavingController
	);
}
