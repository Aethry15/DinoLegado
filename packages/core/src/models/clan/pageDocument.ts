// The shared package targets ES without DOM types. Both hosts provide WHATWG URL.
declare const URL: new (value: string) => {
	protocol: string;
	username: string;
	password: string;
	hostname: string;
	href: string;
};
export type ClanRun = {
	text: string;
	photo?: string;
	icon?: string;
	b?: true;
	i?: true;
	u?: true;
	color?: string;
	href?: string;
};
export type ClanBlock = { center?: true; runs: ClanRun[] };
export const clanPrefix = 'DLCLAN:1:';
export const clanPhotoLimit = 10;
export const clanPhotoSize = 80000;
export const clanMaxSize = 64000 + clanPhotoLimit * clanPhotoSize;

export function isClanPhoto(photo: unknown): photo is string {
	return (
		typeof photo === 'string' &&
		photo.length <= clanPhotoSize &&
		/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)
	);
}

export function clanLink(value: unknown): string | null {
	if (
		typeof value !== 'string' ||
		value.length > 2048 ||
		!/^https:\/\/[^/\\?#]/i.test(value) ||
		/[\s\\\p{Cc}\p{Cf}]/u.test(value) ||
		value.split('/')[2].includes('@')
	)
		return null;
	try {
		const url = new URL(value);
		if (url.protocol !== 'https:' || url.username || url.password || !url.hostname || url.href.length > 2048)
			return null;
		return url.href;
	} catch {
		return null;
	}
}
function record(value: unknown, keys: string[]): value is Record<string, unknown> {
	return (
		!!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => keys.includes(k))
	);
}
export function clanText(blocks: ClanBlock[]) {
	return blocks.map(block => block.runs.map(r => (r.icon ? '\uFFFC' : r.text)).join('')).join('\n');
}
export function parseClanDocument(value: string): ClanBlock[] | null {
	if (!value.startsWith(clanPrefix) || value.length > clanMaxSize) return null;
	try {
		const blocks: unknown = JSON.parse(value.slice(clanPrefix.length));
		if (!Array.isArray(blocks) || blocks.length === 0 || blocks.length > 5001) return null;
		let length = blocks.length - 1,
			photos = 0,
			markup = value.length;
		for (const block of blocks) {
			if (
				!record(block, ['center', 'runs']) ||
				('center' in block && block.center !== true) ||
				!Array.isArray(block.runs)
			)
				return null;
			for (const run of block.runs) {
				if (record(run, ['text', 'photo']) && run.text === '' && isClanPhoto(run.photo)) {
					if (++photos > clanPhotoLimit) return null;
					markup -= run.photo.length;
					continue;
				}
				if (
					record(run, ['text', 'icon']) &&
					run.text === '' &&
					typeof run.icon === 'string' &&
					/^[0-6]:[a-zA-Z0-9_-]{1,100}$/.test(run.icon)
				) {
					if (++length > 5000) return null;
					continue;
				}
				if (
					!record(run, ['text', 'b', 'i', 'u', 'color', 'href']) ||
					typeof run.text !== 'string' ||
					!run.text ||
					/[\r\n]/.test(run.text)
				)
					return null;
				if (['b', 'i', 'u'].some(k => k in run && run[k] !== true)) return null;
				if ('color' in run && (typeof run.color !== 'string' || !/^#[a-f\d]{6}$/i.test(run.color))) return null;
				if ('href' in run && !clanLink(run.href)) return null;
				length += run.text.length;
				if (length > 5000) return null;
			}
		}
		return markup <= 64000 ? (blocks as ClanBlock[]) : null;
	} catch {
		return null;
	}
}
export function validClanContent(value: string) {
	return value.startsWith(clanPrefix) ? !!parseClanDocument(value) : value.length <= 5000;
}
export function readClanContent(value: string): ClanBlock[] {
	return parseClanDocument(value) ?? value.split(/\r\n?|\n/).map(text => ({ runs: text ? [{ text }] : [] }));
}
export function encodeClanContent(blocks: ClanBlock[]) {
	const plain = clanText(blocks);
	return !plain.startsWith(clanPrefix) && blocks.every(b => !b.center && b.runs.every(r => Object.keys(r).length === 1))
		? plain
		: clanPrefix + JSON.stringify(blocks);
}
