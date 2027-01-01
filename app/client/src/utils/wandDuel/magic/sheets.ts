import type { Brush, Point } from './brush';
import type { Magic } from './magic';

/** What is used of the package that draws the fights. */
export interface Pane {
	x: number;
	y: number;
	alpha: number;
	rotation: number;
	zIndex: number;
	visible: boolean;
	eventMode: string;
	parent?: Pane | null;
	scale: { set(x: number, y?: number): void };
	pivot: { set(x: number, y: number): void };
	addChild(child: Pane): Pane;
	removeChild(child: Pane): Pane;
	toLocal(point: Point, from?: unknown): Point;
}
export interface Picture extends Pane {
	beginTextureFill(fill: { texture: Texture }): Picture;
	drawRect(x: number, y: number, width: number, height: number): Picture;
	endFill(): Picture;
}
export interface Texture {
	update(): void;
	destroy(base?: boolean): void;
}
export interface SheetTools {
	Graphics: new () => Picture;
	Texture: { from(canvas: HTMLCanvasElement): Texture };
}

/** A picture of the fight that is painted here. Nobody can click on it. */
export function makePicture({ Graphics, Texture }: SheetTools, canvas: HTMLCanvasElement) {
	const texture = Texture.from(canvas);
	const picture = new Graphics();
	picture.beginTextureFill({ texture }).drawRect(0, 0, canvas.width, canvas.height).endFill();
	picture.eventMode = 'none';
	return { picture, texture };
}
/** Null where nothing can be painted, as in the tests: the fight goes on without being seen. */
export function makeCanvas(width: number, height: number) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	// Painted by the processor, as it changes every frame: the graphics card only receives it once it is finished.
	return { canvas, brush: canvas.getContext('2d', { willReadFrequently: true }) as Brush | null };
}

/** The screen of a fight. */
const [WIDTH, HEIGHT] = [488, 300];

class Sheet {
	readonly picture: Picture;
	readonly brush: Brush | null;
	private readonly texture: Texture;

	constructor(tools: SheetTools) {
		const { canvas, brush } = makeCanvas(WIDTH, HEIGHT);
		this.brush = brush;
		const { picture, texture } = makePicture(tools, canvas);
		this.picture = picture;
		this.texture = texture;
		picture.visible = false;
	}

	/** The scene starts at the right of its column, and the sheet at the edge of the screen. */
	wipe() {
		const column = this.picture.parent?.x ?? 0;
		this.picture.x = -column;
		this.brush?.setTransform(1, 0, 0, 1, 0, 0);
		this.brush?.clearRect(0, 0, WIDTH, HEIGHT);
		this.brush?.translate(column, 0);
	}

	show(seen: boolean) {
		this.texture.update();
		this.picture.visible = seen;
	}

	release() {
		this.picture.visible = false;
		this.texture.destroy(true);
	}
}

/**
 * Two see-through sheets as big as the scene, one over the fighters and one under them, where all the magic of a
 * fight is painted. What is added goes on by itself: the fight does not wait for the last ember to go out.
 */
export class MagicSheets {
	isDeleted = false;
	private readonly front: Sheet;
	private readonly back: Sheet;
	private alive: { magic: Magic; pace: number }[] = [];
	private painted = false;

	constructor(tools: SheetTools) {
		this.front = new Sheet(tools);
		this.back = new Sheet(tools);
	}

	/** The sheet over the fighters is the one the scene knows. */
	getRootContainer() {
		return this.front.picture;
	}
	get ground() {
		return this.back.picture;
	}

	/** Where a point of something of the fight is in the scene. */
	locate(point: Point, of: unknown): Point {
		const { x, y } = this.front.picture.parent?.toLocal(point, of) ?? point;
		return { x, y };
	}

	add(magic: Magic, pace = 1) {
		this.alive.push({ magic, pace });
	}

	update({ tmod }: { tmod: number }) {
		if (this.isDeleted) return;
		// A spell that hits brings more magic while it moves.
		const before = this.alive;
		this.alive = [];
		this.alive.unshift(...before.filter(({ magic, pace }) => magic.move(tmod * pace)));
		const any = this.alive.length > 0;
		if (!any && !this.painted) return;
		const { front, back } = this;
		front.wipe();
		back.wipe();
		if (front.brush && back.brush) for (const { magic } of this.alive) magic.paint(front.brush, back.brush);
		front.show(any);
		back.show(any);
		this.painted = any;
	}

	release() {
		if (this.isDeleted) return;
		this.isDeleted = true;
		this.alive = [];
		this.front.release();
		this.back.release();
	}
}
