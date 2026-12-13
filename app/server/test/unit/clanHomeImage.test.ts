import { CLAN_HOME_IMAGE_MAX_BYTES, CLAN_HOME_IMAGE_MAX_WIDTH } from '@dinorpg/core/models/clan/constants.js';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { detectClanImageType, normalizeClanHomeImage } from '../../src/Clan/Service/clanHomeImage.service.js';

const picture = (format: 'png' | 'jpeg' | 'webp' | 'gif', width = 64, height = 48) =>
	sharp({ create: { width, height, channels: 3, background: '#c97d49' } })
		.toFormat(format)
		.toBuffer();

describe('normalizeClanHomeImage', () => {
	it.each(['png', 'jpeg', 'webp', 'gif'] as const)('turns a %s into a webp', async format => {
		const input = await picture(format);
		expect(detectClanImageType(input)).toBe(format);

		const output = await normalizeClanHomeImage(input);
		expect(output).not.toBeNull();
		expect(detectClanImageType(output!)).toBe('webp');
		const metadata = await sharp(output!).metadata();
		expect(metadata.format).toBe('webp');
		expect([metadata.width, metadata.height]).toEqual([64, 48]);
	});

	it('scales a large picture down to fit the page', async () => {
		const output = await normalizeClanHomeImage(await picture('png', 2000, 500));
		const metadata = await sharp(output!).metadata();
		expect(metadata.width).toBe(CLAN_HOME_IMAGE_MAX_WIDTH);
		expect(metadata.height).toBe(225);
	});

	it('refuses files that are not pictures', async () => {
		expect(await normalizeClanHomeImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
		expect(await normalizeClanHomeImage(Buffer.from('<?php echo 1; ?>'))).toBeNull();
		expect(await normalizeClanHomeImage(Buffer.alloc(0))).toBeNull();
	});

	it('refuses a file that only starts like a picture', async () => {
		const fake = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('<script>alert(1)</script>')]);
		expect(await normalizeClanHomeImage(fake)).toBeNull();
	});

	it('refuses a picture whose signature does not match its content', async () => {
		const png = await picture('png');
		const disguised = Buffer.concat([Buffer.from('GIF89a'), png.subarray(6)]);
		expect(await normalizeClanHomeImage(disguised)).toBeNull();
	});

	it('refuses files over the size limit', async () => {
		const png = await picture('png');
		const padded = Buffer.concat([png, Buffer.alloc(CLAN_HOME_IMAGE_MAX_BYTES)]);
		expect(await normalizeClanHomeImage(padded)).toBeNull();
	});
});
