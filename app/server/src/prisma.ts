import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../prisma/client.js';
import { DATABASE_POOL_SIZE } from './config/database.js';
import { withTransactionSlot } from './utils/database/connectionSlots.js';

const connectionString = `${process.env.DATABASE_URL}`;

const adapter = new PrismaPg({ connectionString, max: DATABASE_POOL_SIZE });
const prisma = new PrismaClient({ adapter });

// Interactive transactions keep a connection until they end: they take turns so they never use them all up.
const openTransaction = prisma.$transaction.bind(prisma) as (...args: unknown[]) => Promise<unknown>;
prisma.$transaction = ((...args: unknown[]) =>
	typeof args[0] === 'function'
		? withTransactionSlot(() => openTransaction(...args))
		: openTransaction(...args)) as typeof prisma.$transaction;

export { prisma };
