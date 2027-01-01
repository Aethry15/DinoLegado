import { CLAN_HOME_IMAGE_MAX_BYTES, CLAN_HOME_IMAGE_MAX_WIDTH } from '@dinorpg/core/models/clan/constants.js';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { detectClanImageType, normalizeClanHomeImage } from '../../src/Clan/Service/clanHomeImage.service.js';

const picture = (format: 'png' | 'jpeg' | 'webp' | 'gif', width = 64, height = 48) =>
	sharp({ create: { width, height, channels: 3, background: '#c97d49' } })
		.toFormat(format)
		.toBuffer();

/** An animation whose frames alternate between two colours, or black and white noise, which weighs far more as a WebP. */
function animation(format: 'gif' | 'webp', width: number, height: number, frames: number, noise = false) {
	const size = width * height * 3;
	const data = Buffer.alloc(size * frames);
	for (let frame = 1; frame < frames; frame += 2) data.fill(255, size * frame, size * (frame + 1));
	let seed = 1;
	for (let i = 0; noise && i < data.length; i += 3) {
		seed = (seed * 48271) % 2147483647;
		data[i] = data[i + 1] = data[i + 2] = seed & 64 ? 255 : 0;
	}
	const image = sharp(data, { raw: { width, height: height * frames, channels: 3, pageHeight: height } });
	const options = { loop: 0, delay: Array.from({ length: frames }, (_, i) => (i % 2 ? 90 : 70)) };
	return (format === 'gif' ? image.gif({ ...options, colours: 2 }) : image.webp(options)).toBuffer();
}

// Encoding whole animations takes a few seconds on a busy machine.
describe('normalizeClanHomeImage with an animation', { timeout: 30_000 }, () => {
	it.each(['gif', 'webp'] as const)('keeps the frames, timing and loop of a %s', async format => {
		const output = await normalizeClanHomeImage(await animation(format, 64, 48, 3));
		const image = sharp(output!, { animated: true });
		expect(await image.metadata()).toMatchObject({
			format: 'webp',
			pages: 3,
			loop: 0,
			delay: [70, 90, 70],
			width: 64,
			pageHeight: 48
		});
		const pixels = await image.removeAlpha().raw().toBuffer();
		const frame = 64 * 48 * 3;
		expect(pixels[0]).toBeLessThan(10);
		expect(pixels[frame]).toBeGreaterThan(245);
		expect(pixels[frame * 2]).toBeLessThan(10);
	});

	it('scales a large animation down to fit the page', async () => {
		const output = await normalizeClanHomeImage(await animation('gif', 1800, 600, 3));
		expect(await sharp(output!, { animated: true }).metadata()).toMatchObject({
			pages: 3,
			width: CLAN_HOME_IMAGE_MAX_WIDTH,
			pageHeight: 300
		});
	});

	it('lowers the quality until the animation fits in the size limit', async () => {
		const input = await animation('gif', 300, 200, 28, true);
		const first = await sharp(input, { animated: true }).webp({ quality: 75, effort: 3 }).toBuffer();
		expect(first.length).toBeGreaterThan(CLAN_HOME_IMAGE_MAX_BYTES);

		const output = await normalizeClanHomeImage(input);
		expect(output!.length).toBeLessThanOrEqual(CLAN_HOME_IMAGE_MAX_BYTES);
		expect((await sharp(output!).metadata()).pages).toBe(28);
	});

	it.each([
		['too many frames', 8, 8, 121, false],
		['too many pixels in all its frames', 1000, 1000, 21, false],
		['too much weight even at the lowest quality', 300, 200, 60, true]
	] as const)('explains that it has %s', async (_reason, width, height, frames, noise) => {
		const input = await animation('gif', width, height, frames, noise);
		expect(input.length).toBeLessThanOrEqual(CLAN_HOME_IMAGE_MAX_BYTES);
		await expect(normalizeClanHomeImage(input)).rejects.toThrow('clan.homeImage.animationTooBig');
	});
});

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
