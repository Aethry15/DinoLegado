import { PlaceEnum } from '@dinorpg/core/models/enums/PlaceEnum.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { enterCaushDoor } from '../Controller/caushUnion.controller.js';
import { enterDarkPortal, stopDinozConcentration } from '../Controller/concentrationDinoz.controller.js';

type Params = {
	id: string;
};

export async function stopDinozConcentrationHandler(req: FastifyRequest<{ Params: Params }>, reply: FastifyReply) {
	const dinozId = Number(req.params.id);
	const userId = req.user.id;
	await stopDinozConcentration(userId, dinozId);
	return reply.send({
		ok: true
	});
}

export async function enterDarkPortalHandler(req: FastifyRequest<{ Params: Params }>, reply: FastifyReply) {
	const dinozId = Number(req.params.id);
	const userId = req.user.id;
	await enterDarkPortal(userId, dinozId);
	return reply.send({
		ok: true,
		placeId: PlaceEnum.PORTAIL
	});
}

/** Puerta de Caushemesh: «Salir de las filas» usa /stop-concentration; esta ruta es «Atravesar la puerta». */
export async function enterCaushDoorHandler(req: FastifyRequest<{ Params: Params }>, reply: FastifyReply) {
	const dinozId = Number(req.params.id);
	const userId = req.user.id;
	await enterCaushDoor(userId, dinozId);
	return reply.send({
		ok: true,
		placeId: PlaceEnum.CPORTE
	});
}
