import type { BendPart, PutPart } from '../cocodrino/body.ts';
import type { PixiRope, PixiRopeClass, Strip } from '../cocodrino/rope.ts';
import { BentDrawing } from '../cocodrino/rope.ts';
import { MosquitoBody, PARTS } from './body.ts';
import type { Move, MoveName } from './moves.ts';
import { MOVES } from './moves.ts';

/** Drawing of a part as the animation package keeps it: compressed SVG and where its origin is. */
export type PieceReference = { svg: string; offset: { x: number; y: number } };

interface MonsterInfos {
	name: string;
	width: number;
	height: number;
	transforms: object[];
	parts: Record<string, object[]>;
	animations: Record<string, object>;
	glow?: unknown;
	shadow?: unknown;
}

interface Node {
	visible: boolean;
	texture?: unknown;
	children?: Node[];
}

interface Part extends Node {
	alpha: number;
	rotation: number;
	position: { set(x: number, y: number): void };
	scale: { set(x: number, y: number): void };
	addChild(child: PixiRope): unknown;
}

/** What the mosquito needs from the package's `smonster`. */
interface MonsterSprite {
	playing: boolean;
	_monsterInfos: MonsterInfos;
	_currentAnim: string;
	_time: number;
	_tickRate: number;
	_body: {
		_parts: Record<string, Part>;
		_scale: number;
		_playing: boolean;
		_currentIdx: number;
		getCurrentIdx(): number;
	};
	playAnim(name: string, restart?: boolean): void;
	update(elapsed: number, root?: boolean): void;
}

const NAME = 'mosquito';
const SIZE = 0.9;
const DETAIL = 4;
const PIECE_OF = new Map(PARTS);

/** The package only counts the frames of a move and fires its callbacks; `MosquitoBody` makes each drawing. */
function clip(name: MoveName) {
	const { frames, hit, crash, loops }: Move = MOVES[name];
	const callbacks: Record<number, unknown[][]> = {};
	const shake = ['fxShake', 3, 0.8, 0.5];
	if (hit) callbacks[hit.frame] = [['hit', ...hit.args], ...(hit.shake ? [shake] : [])];
	if (crash) callbacks[crash] = [shake, ['fxAttach', 'smoke', -14, 5]];
	if (!loops) (callbacks[frames - 1] ??= []).push(['stop']);
	return { id: `${NAME}_${name}`, frames: Array.from({ length: frames }, () => ({})), callbacks };
}

/** @param borrowed Monster whose glow and shadow it uses. */
export function describeMosquito(
	pieces: Record<string, PieceReference>,
	borrowed: Pick<MonsterInfos, 'glow' | 'shadow'>
): MonsterInfos {
	const jump = clip('jump');
	return {
		name: NAME,
		width: 1.5,
		height: 1.3,
		transforms: [{ tx: 0, ty: 0, a: SIZE, d: SIZE }],
		glow: borrowed.glow,
		shadow: borrowed.shadow,
		parts: Object.fromEntries(PARTS.map(([part, piece]) => [part, [{ ref: pieces[piece], resolution: DETAIL }]])),
		animations: {
			stand: clip('stand'),
			walk: clip('walk'),
			run: clip('run'),
			hit: clip('hit'),
			attack: clip('attack'),
			big: clip('big'),
			land: clip('land'),
			dead: clip('dead'),
			sleep: clip('sleep'),
			jump,
			jumpDown: jump,
			fall: jump,
			fly: jump,
			dodge: jump
		}
	};
}

function spriteIn(node: Node): Node | undefined {
	if (node.texture) return node;
	for (const child of node.children ?? []) {
		const sprite = spriteIn(child);
		if (sprite) return sprite;
	}
	return undefined;
}

/** Adds the mosquito to the monsters of the animation package. Called by the build (`jazzMonsters.ts`). */
export function installMosquito(
	smonster: { prototype: object },
	monsters: Record<string, MonsterInfos>,
	pieces: Record<string, PieceReference>,
	strips: Record<string, Strip>,
	Rope: PixiRopeClass
): void {
	const infos = (monsters[NAME] = describeMosquito(pieces, monsters.singmu!));
	const sprite = smonster.prototype as MonsterSprite;
	const { playAnim, update } = sprite;
	const bodies = new WeakMap<MonsterSprite, MosquitoBody>();
	const bent = new WeakMap<Part, BentDrawing>();

	/** The flat drawing of the package gives its texture to the one that bends. */
	function bentDrawing(part: Part, name: string, knots: number) {
		let drawing = bent.get(part);
		if (!drawing) {
			const flat = spriteIn(part)!;
			drawing = new BentDrawing(Rope, flat.texture, knots, strips[PIECE_OF.get(name)!]!);
			flat.visible = false;
			part.addChild(drawing.rope);
			bent.set(part, drawing);
		}
		return drawing;
	}

	function draw(monster: MonsterSprite, body: MosquitoBody) {
		const { _parts: parts, _scale: size } = monster._body;
		const put: PutPart = (name, x, y, rotation, scaleX, scaleY, alpha) => {
			const part = parts[name]!;
			part.visible = true;
			part.alpha = alpha;
			part.position.set(x * size, y * size);
			part.rotation = rotation;
			part.scale.set(scaleX, scaleY);
		};
		const bend: BendPart = (name, line, thickness) => {
			const part = parts[name]!;
			part.visible = true;
			bentDrawing(part, name, line.length).follow(line, thickness, size);
		};
		body.draw(put, bend, name => {
			parts[name]!.visible = false;
		});
	}

	sprite.playAnim = function (name, restart) {
		if (this._monsterInfos !== infos) return playAnim.call(this, name, restart);
		let body = bodies.get(this);
		if (!body) bodies.set(this, (body = new MosquitoBody()));
		playAnim.call(this, name, restart);
		body.change(this._currentAnim.slice(NAME.length + 1) as MoveName);
		if (this._body._currentIdx === 0) body.frame = 0;
		draw(this, body);
	};

	sprite.update = function (elapsed, root) {
		update.call(this, elapsed, root);
		const body = bodies.get(this);
		if (!body || !this.playing) return;
		const between = this._body._playing ? this._time / this._tickRate : 0;
		body.advance(this._body.getCurrentIdx() + between, elapsed / 1000);
		draw(this, body);
	};
}
