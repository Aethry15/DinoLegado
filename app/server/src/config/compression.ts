import { constants as zlibConstants } from 'node:zlib';

import type { FastifyCompressOptions } from '@fastify/compress';

/**
 * Compression of the API answers. Big JSON answers (fights, maps, rankings) shrink to a fraction of their size,
 * which matters most on mobile. Brotli runs at quality 4 instead of its default 11: nearly as small, for a small
 * part of the CPU, so the server does not slow down to save bandwidth.
 */
export const compressionOptions: FastifyCompressOptions = {
	globalCompression: true,
	globalDecompression: false,
	threshold: 1024,
	encodings: ['br', 'gzip'],
	brotliOptions: { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } }
};
