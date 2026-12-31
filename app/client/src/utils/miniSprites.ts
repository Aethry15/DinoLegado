import { loadSmallDinoz, type SmallDinoz } from './animations';

export type MiniSpriteOptions = {
	display: string;
	width: number;
	height: number;
	flip: boolean;
	scale: number;
	/** Only the first frame: one drawing instead of one per frame of the animation. */
	still: boolean;
};

type DrawnDinoz = {
	toRawImage(callback: (frame: string) => void, width: number, height: number, x: number, y: number): void;
	toRawAnimation(callback: (frames: string[]) => void, width: number, height: number, x: number, y: number): void;
	destroy(options: { children: boolean }): void;
	onExtractError?: (error: unknown) => void;
};

const MAX_SPRITES = 400;
const sprites = new Map<string, Promise<string[]>>();

/**
 * The frames of a small Dinoz, as image sources. Drawing them takes time (each frame is rendered and
 * encoded on its own), so they are kept: the same Dinoz shown again, or on another page, is immediate.
 * They are also kept on the device between visits, so reloading a page full of Dinoz (the clan battle
 * board) shows them at once without downloading and starting the animation package again.
 */
export function miniSprite(options: MiniSpriteOptions, preview = false): Promise<string[]> {
	const key = spriteKey(options);
	const known = sprites.get(key);
	if (known) {
		// Last used, last dropped.
		sprites.delete(key);
		sprites.set(key, known);
		return known;
	}
	const sprite = readStored(key).then(stored => stored ?? enqueue(options, preview).then(frames => store(key, frames)));
	sprites.set(key, sprite);
	// A failed drawing is not kept, so the next one tries again.
	sprite.catch(() => {
		if (sprites.get(key) === sprite) sprites.delete(key);
	});
	if (sprites.size > MAX_SPRITES) sprites.delete(sprites.keys().next().value as string);
	return sprite;
}

// Capture the entire idle cycle. Tall Quetzus need room above the crest,
// even when the destination is a 50px tournament tile. Keep the CDC's tall
// frame unchanged because the board uses the feet to anchor its pieces.
export function miniFrame({ display, width, height, scale }: MiniSpriteOptions) {
	if (!display.startsWith('I')) return { width, height, y: 0 };
	const h = height / scale;
	return {
		width: Math.max(width, Math.ceil(55 * scale)),
		height: Math.max(height, Math.ceil(59 * scale)),
		y: -Math.round((h >= 80 ? 5 : h >= 69 ? 12 : 16) * scale)
	};
}

function spriteKey({ display, width, height, flip, scale, still }: MiniSpriteOptions): string {
	const key = [display, width, height, flip, scale, still].join('|');
	return display.startsWith('I') ? key + '|quetzu-full-1' : key;
}

/**
 * A still picture to show while an animation is being drawn, which takes dozens of drawings.
 * Undefined when the animation is already at hand.
 */
export async function miniSpritePreview(options: MiniSpriteOptions): Promise<string[] | undefined> {
	if (options.still || (await readStored(spriteKey(options)))) return undefined;
	return miniSprite({ ...options, still: true }, true);
}

/*
 * The drawings waiting. A few at a time: starting the hundred Dinoz of a battle and its menu together
 * decoded thousands of parts at once and froze the page for seconds before the first one appeared.
 * The stills go first, the newest ahead (the board, before the list beside it), then the previews of the
 * animations (the menu, often closed on a phone). A single animation at a time leaves room for later stills.
 */
const MAX_DRAWING = 3;
/** A drawing that takes longer than this gives its place to the next one, and fails. */
const DRAWING_TIMEOUT_MS = 30_000;
const stills: (() => void)[] = [];
const previews: (() => void)[] = [];
const animated: (() => void)[] = [];
let drawing = 0;
let animating = 0;

async function enqueue(options: MiniSpriteOptions, preview: boolean): Promise<string[]> {
	// Waited for out of the queue: on a slow connection the download alone may outlast the limit above.
	const { sdino } = await loadSmallDinoz();
	return new Promise((resolve, reject) => {
		(preview ? previews : options.still ? stills : animated).push(() => {
			drawing++;
			if (!options.still) animating++;
			const timeout = window.setTimeout(
				() => finish(() => reject(new Error('Dinoz drawing timed out'))),
				DRAWING_TIMEOUT_MS
			);
			let finished = false;
			const finish = (settle: () => void) => {
				if (finished) return;
				finished = true;
				window.clearTimeout(timeout);
				drawing--;
				if (!options.still) animating--;
				settle();
				drawNext();
			};
			draw(sdino, options).then(
				frames => finish(() => resolve(frames)),
				(error: unknown) => finish(() => reject(error))
			);
		});
		drawNext();
	});
}

function drawNext() {
	while (drawing < MAX_DRAWING) {
		const start = stills.pop() ?? previews.shift() ?? (animating === 0 ? animated.shift() : undefined);
		if (!start) return;
		start();
	}
}

function draw(
	sdino: SmallDinoz['sdino'],
	options: MiniSpriteOptions
): Promise<string[]> {
	const { display, flip, scale, still } = options;
	const { width, height, y } = miniFrame(options);
	return new Promise<string[]>((resolve, reject) => {
		const dinoz = new sdino({
			data: display,
			flip: flip ? 0 : 1,
			pflag: true,
			// Otherwise it goes on moving, unseen, on every frame of the page for as long as it is open.
			autoUpdate: false,
			...(scale === 1 ? {} : { scale })
		}) as unknown as DrawnDinoz;
		const receive = (frames: string[]) => {
			dinoz.destroy({ children: true });
			if (frames.length > 0 && frames.every(frame => frame.startsWith('data:image/'))) resolve(frames);
			else reject(new Error('Empty Dinoz drawing'));
		};
		// Called by the package (see patches/) when it could not draw it.
		dinoz.onExtractError = reject;
		if (still) dinoz.toRawImage(frame => receive([frame]), width, height, 0, y);
		else dinoz.toRawAnimation(receive, width, height, 0, y);
	});
}

/*
 * The drawings kept on the device, in IndexedDB. Any failure (private browsing, storage full, an old
 * browser) only means the Dinoz is drawn again, as before.
 * Raise STORE_VERSION when the drawings change (palettes, framing) so the old ones are not shown.
 */
// 2: version 1 may hold blank drawings, made after the browser took the WebGL context away.
const STORE_VERSION = 2;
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
