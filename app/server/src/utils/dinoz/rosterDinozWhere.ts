import { DinozState, type Prisma } from '../../../../prisma/index.js';

// Frozen Dinoz are still listed in the roster, while sacrifices are listed only in the Demon Shop.
export const rosterDinozWhere = {
	OR: [{ state: null }, { state: { not: DinozState.sacrificed } }]
} satisfies Prisma.DinozWhereInput;
