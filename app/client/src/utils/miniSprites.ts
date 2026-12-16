import { loadAnimations } from './animations';

export type MiniSpriteOptions = {
	display: string;
	width: number;
	height: number;
	flip: boolean;
	scale: number;
	/** Only the first frame: one drawing instead of one per frame of the animation. */
	still: boolean;
};

const MAX_SPRITES = 400;
const sprites = new Map<string, Promise<string[]>>();

/**
 * The frames of a small Dinoz, as image sources. Drawing them is slow (each frame is rendered and
 * encoded on its own), so they are kept: the same Dinoz shown again, or on another page, is immediate.
 * They are also kept on the device between visits, so reloading a page full of Dinoz (the clan battle
 * board) shows them at once without downloading and starting the animation package again.
 */
export function miniSprite(options: MiniSpriteOptions): Promise<string[]> {
	const { display, width, height, flip, scale, still } = options;
	const key = [display, width, height, flip, scale, still].join('|');
	const known = sprites.get(key);
	if (known) {
		// Last used, last dropped.
		sprites.delete(key);
		sprites.set(key, known);
		return known;
	}
	const sprite = readStored(key).then(stored => stored ?? draw(options).then(frames => store(key, frames)));
	sprites.set(key, sprite);
	// A failed drawing is not kept, so the next one tries again.
	sprite.catch(() => {
		if (sprites.get(key) === sprite) sprites.delete(key);
	});
	if (sprites.size > MAX_SPRITES) sprites.delete(sprites.keys().next().value as string);
	return sprite;
}

function draw({ display, width, height, flip, scale, still }: MiniSpriteOptions): Promise<string[]> {
	return loadAnimations().then(
		animations =>
			new Promise<string[]>(resolve => {
				const dinoz = new animations.sdino({
					data: display,
					flip: flip ? 0 : 1,
					pflag: true,
					...(scale === 1 ? {} : { scale })
				});
				if (still) dinoz.toRawImage((frame: string) => resolve([frame]), width, height);
				else dinoz.toRawAnimation((frames: string[]) => resolve(frames), width, height);
			})
	);
}

/*
 * The drawings kept on the device, in IndexedDB. Any failure (private browsing, storage full, an old
 * browser) only means the Dinoz is drawn again, as before.
 * Raise STORE_VERSION when the drawings change (palettes, framing) so the old ones are not shown.
 */
const STORE_VERSION = 1;
const DB_NAME = 'dinolegado-sprites';
const STORE = 'mini';
/** Drawings kept at most; the ones unused the longest go first. */
const MAX_STORED = 1500;
const PRUNE_EVERY = 100;
type Stored = { frames: string[]; at: number };

let database: Promise<IDBDatabase | null> | undefined;
let writes = 0;

function openDatabase(): Promise<IDBDatabase | null> {
	if (!database) {
		database = new Promise<IDBDatabase | null>(resolve => {
			try {
				const request = indexedDB.open(DB_NAME, STORE_VERSION);
				request.onupgradeneeded = () => {
					const db = request.result;
					if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE);
					db.createObjectStore(STORE).createIndex('at', 'at');
				};
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => resolve(null);
				request.onblocked = () => resolve(null);
			} catch {
				resolve(null);
			}
		});
	}
	return database;
}

async function readStored(key: string): Promise<string[] | null> {
	const db = await openDatabase();
	if (!db) return null;
	return new Promise(resolve => {
		try {
			const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
			request.onsuccess = () => {
				const value = request.result as Stored | undefined;
				resolve(Array.isArray(value?.frames) && value.frames.length > 0 ? value.frames : null);
			};
			request.onerror = () => resolve(null);
		} catch {
			resolve(null);
		}
	});
}

async function store(key: string, frames: string[]): Promise<string[]> {
	const db = await openDatabase();
	if (db && frames.length > 0) {
		try {
			const value: Stored = { frames, at: Date.now() };
			db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, key);
			if (++writes % PRUNE_EVERY === 0) prune(db);
		} catch {
			// Not kept: drawn again next time.
		}
	}
	return frames;
}

function prune(db: IDBDatabase) {
	try {
		const objects = db.transaction(STORE, 'readwrite').objectStore(STORE);
		const count = objects.count();
		count.onsuccess = () => {
			let extra = count.result - MAX_STORED;
			if (extra <= 0) return;
			const cursor = objects.index('at').openCursor();
			cursor.onsuccess = () => {
				const current = cursor.result;
				if (!current || extra-- <= 0) return;
				current.delete();
				current.continue();
			};
		};
	} catch {
		// Pruned next time.
	}
}
