import type { PutPart } from './body.ts';
import { LivingBody, PARTS } from './body.ts';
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

interface Part {
	visible: boolean;
	alpha: number;
	rotation: number;
	position: { set(x: number, y: number): void };
	scale: { set(x: number, y: number): void };
}

/** What the Wistiti needs from the package's `smonster`. */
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

const NAME = 'wistiti';
/** An attack this many seconds after a blow is a counter-attack. */
const COUNTER_WINDOW = 0.9;
/** Segments are stretched versions of a few simple drawings: they need less detail than the rest. */
const isSegment = (piece: string) => /^c[bpcvtu]_/u.test(piece);
const DETAIL = 4;

/** The package only counts the frames of a move and fires its hits; the drawing of each frame is made by `LivingBody`. */
function clip(name: MoveName) {
	const { frames, hit, loops }: Move = MOVES[name];
	const callbacks: Record<number, unknown[][]> = {};
	if (hit) {
		callbacks[hit.frame] = [['hit', ...hit.args]];
		if (hit.shake) callbacks[hit.frame]!.push(['fxShake', 3, 0.8, 0.5]);
	}
	if (!loops) (callbacks[frames - 1] ??= []).push(['stop']);
	return { id: `${NAME}_${name}`, frames: Array.from({ length: frames }, () => ({})), callbacks };
}

/** @param borrowed Monster of a similar size, for its glow and its shadow. */
export function describeWistiti(
	pieces: Record<string, PieceReference>,
	borrowed: Pick<MonsterInfos, 'glow' | 'shadow'>
): MonsterInfos {
	const jump = clip('jump');
	return {
		name: NAME,
		width: 1.05,
		height: 1,
		transforms: [{ tx: 0, ty: 0, a: 1, d: 1 }],
		glow: borrowed.glow,
		shadow: borrowed.shadow,
		parts: Object.fromEntries(
			PARTS.map(([part, piece]) => [part, [{ ref: pieces[piece], resolution: isSegment(piece) ? 1 : DETAIL }]])
		),
		animations: {
			stand: clip('stand'),
			walk: clip('walk'),
			run: clip('run'),
			hit: clip('hit'),
			attack: clip('attack'),
			counter: clip('counter'),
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

/** Adds the Wistiti to the monsters of the animation package. Called by the build (`wistitiMonster.ts`). */
export function installWistiti(
	smonster: { prototype: object },
	monsters: Record<string, MonsterInfos>,
	pieces: Record<string, PieceReference>
): void {
	const infos = (monsters[NAME] = describeWistiti(pieces, monsters.singmu!));
	const sprite = smonster.prototype as MonsterSprite;
	const { playAnim, update } = sprite;
	const bodies = new WeakMap<MonsterSprite, LivingBody>();

	function draw(monster: MonsterSprite, body: LivingBody) {
		const { _parts: parts, _scale: size } = monster._body;
		const put: PutPart = (name, x, y, rotation, scaleX, scaleY, alpha) => {
			const part = parts[name]!;
			part.visible = true;
			part.alpha = alpha;
			part.position.set(x * size, y * size);
			part.rotation = rotation;
			part.scale.set(scaleX, scaleY);
		};
		body.draw(put, name => {
			parts[name]!.visible = false;
		});
	}

	sprite.playAnim = function (name, restart) {
		if (this._monsterInfos !== infos) return playAnim.call(this, name, restart);
		let body = bodies.get(this);
		if (!body) bodies.set(this, (body = new LivingBody()));
		playAnim.call(this, name === 'attack' && body.sinceHit < COUNTER_WINDOW ? 'counter' : name, restart);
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
