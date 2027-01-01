import { LifeEffect, StatusEffect } from '@dinorpg/core/models/fight/transpiler.js';
import {
	isWand,
	KORGON_RAY,
	korgonType,
	PISTACHE_LOOK,
	type Wand,
	WANDS,
	wandType
} from '@dinorpg/core/models/wandDuel/wandDuel.js';

import { type Animator, feetOf, type Fighter, groundOf, type Layers, onFrame, type Timer, waitFor } from './fighter';
import { between, ease, type Point, sway } from './magic/brush';
import { enchantment } from './magic/enchantment';
import { MagicSheets, makePicture, type Pane, type SheetTools, type Texture } from './magic/sheets';
import { type Ball, BALL_RADIUS, BALL_SIDE, paintBall, paintFlow, shatter, tremble } from './magic/shield';
import { gather, LIGHTS, release, type Spell, SPELLS, travel } from './spells';
import { DINOZ_HOLD, giveWand, type Hold, MONSTER_HOLD, type Shapes } from './wandHold';

/**
 * The duel of the wands in a fight: everyone comes in with the wand he has, the Dinoz cast the element of theirs,
 * the Korgons answer with green rays from inside their magic shields, and whoever is changed into Pistache goes on
 * as Pistache. The package is not changed: one fight is taught to do it.
 */

/** Layers of the package: under and over the fighters of the scene, and in front of the body of one of them. */
const SCENE_UNDER = 3;
const SCENE_OVER = 6;
const FIGHTER_FRONT = 3;
/** From the grip to the ball of the wand, in the units of the drawings. */
const TIP = -21;
/** Pistache is small: how big he is next to the Dinoz he was. */
const PISTACHE_SIZE = 0.62;

/** Frame, lean to the front, turn of the wand and how much who casts shrinks. */
const GESTURE = [
	[0, 0, 0, 0],
	[10, -0.1, 0.5, 0.055],
	[14, -0.11, 0.56, 0.06],
	[17, 0.14, -0.8, -0.05],
	[22, 0.09, -0.5, -0.015],
	[34, 0, 0, 0]
] as const;
const GESTURE_END = 34;
const LAUNCH = 16;
/** Pistache raises the wand and casts with his own movements. */
const PISTACHE_RELEASE = 22;
const PISTACHE_LAUNCH = 27;
/** Frames before the spell gets there in which it is avoided. */
const DODGE = 7;
/** Frames the fight waits after a spell: the rest of it goes out while the next one starts. */
const AFTER = 9;
const AFTER_RAY = 18;
const AFTER_CHANGE = 34;

interface Infos {
	dino?: boolean;
	gfx?: string;
	wand?: unknown;
	look?: string;
}
interface Details {
	fx?: string;
	speed?: number;
	textColor?: number;
	textScaleFactor?: number;
	pistache?: number[];
}
interface Volley {
	_caster: Fighter;
	_targets: { fighter: Fighter; life?: number | null }[];
	update(timer: Timer): void;
	end(): void;
}
interface SkillState {
	getSkill?(): Volley | undefined;
}
interface FightScene {
	dm: Layers;
	getFighter(id: number): Fighter | undefined;
}
interface PlayedFight {
	_history?: {
		addFighter?(action: { fighter: Infos }): { _fighter?: Fighter };
		skill?(action: { details?: Details }): SkillState;
	};
	_scene?: FightScene;
	_renderer?: { destroy(...options: unknown[]): void };
}
export interface DuelTools extends SheetTools {
	Container: new () => Pane;
	Matrix: new (...values: number[]) => unknown;
	smonster: new (data: object) => unknown;
}

const RACES = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const holdOf = ({ dino, gfx = '', look }: Infos): Hold | readonly Hold[] | undefined =>
	look ? MONSTER_HOLD[look] : dino ? DINOZ_HOLD[RACES.indexOf(gfx[0])] : MONSTER_HOLD[gfx.split('_')[0]];

/** All there is of the duel in one fight. */
class Duel {
	private readonly sheets: MagicSheets;
	private readonly armed = new WeakMap<Fighter, { wand: Wand; grip?: Pane }>();
	private readonly shields = new WeakMap<Fighter, () => Ball>();
	private readonly pistaches = new WeakSet<Fighter>();
	/** The Korgons of a band wear the same shield. */
	private readonly painted = new Map<string, HTMLCanvasElement>();
	private readonly textures = new Set<Texture>();

	constructor(
		private readonly tools: DuelTools,
		private readonly scene: FightScene,
		renderer: PlayedFight['_renderer']
	) {
		this.sheets = new MagicSheets(tools);
		scene.dm.addSprite(this.sheets, SCENE_OVER);
		scene.dm.addContainer(this.sheets.ground, SCENE_UNDER);
		if (!renderer) return;
		// What was painted for this fight goes with it, after it is seen for the last time.
		const destroy = renderer.destroy;
		renderer.destroy = (...options) => {
			destroy.apply(renderer, options);
			this.sheets.release();
			for (const texture of this.textures) texture.destroy(true);
			this.textures.clear();
		};
	}

	private picture(name: string, paint: () => HTMLCanvasElement) {
		let canvas = this.painted.get(name);
		if (!canvas) this.painted.set(name, (canvas = paint()));
		const { picture, texture } = makePicture(this.tools, canvas);
		this.textures.add(texture);
		return picture;
	}

	arm(fighter: Fighter, wand: Wand, infos: Infos) {
		const holds = holdOf(infos);
		if (!holds) {
			this.armed.set(fighter, { wand });
			return;
		}
		const body = fighter._animator;
		const scale = body._body._scale;
		const { smonster } = this.tools;
		const drawn = new smonster({ type: wandType(wand), autoUpdate: false, shadow: false, scale }) as Animator;
		waitFor(fighter, drawn);
		const held = giveWand(body, drawn, holds, this.tools as unknown as Shapes);
		this.armed.set(fighter, { wand, grip: held?.grip as unknown as Pane | undefined });
		if (!held?.steady) return;
		// When he falls, his hand lets the wand fall with him.
		let strength = 1;
		onFrame(fighter, frames => {
			if (fighter._animator !== body) return false;
			const falls = fighter._currentAnim === 'dead';
			strength = Math.min(1, Math.max(0, strength + (falls ? -frames : frames) / 10));
			held.steady?.(strength);
		});
	}

	/** He keeps his life, his name and his portrait: only who is seen in the scene changes. */
	becomePistache(fighter: Fighter) {
		this.pistaches.add(fighter);
		const before = fighter._animator;
		const scale = fighter._size * PISTACHE_SIZE;
		const { smonster } = this.tools;
		const pistache = new smonster({
			type: PISTACHE_LOOK,
			autoUpdate: false,
			pflag: true,
			scale,
			shadow: false
		}) as Animator;
		pistache.flip(fighter._side);
		for (const name of ['fxShake', 'fxAttach', 'fxAttachScene']) pistache._callbacks[name] = before._callbacks[name];
		pistache.filters = [];
		fighter._skin.removeChild(before);
		fighter._skin.addChild(pistache);
		fighter._animator = pistache;
		fighter._height = 50 * scale;
		waitFor(fighter, pistache);
		// His spells end on their own: then he stands again.
		onFrame(fighter, () => {
			if (fighter._currentAnim === 'release' && pistache.hasAnimEnded) fighter.backToDefault();
		});
	}

	/** Green light closes over him, and he comes out of it as Pistache, with the same wand. */
	private enchant(fighter: Fighter) {
		const size = 20 + 0.3 * fighter._height;
		this.sheets.add(
			enchantment(
				() => feetOf(fighter),
				size,
				Math.max(56, fighter._height * 1.15),
				() => {
					if (this.pistaches.has(fighter)) return;
					const wand = this.armed.get(fighter)?.wand;
					this.becomePistache(fighter);
					if (wand) this.arm(fighter, wand, { look: PISTACHE_LOOK });
					fighter.playAnim('hit');
				}
			)
		);
	}

	/** The magic shield of a Korgon: it trembles with every blow, fades with his life and breaks when he falls. */
	protect(fighter: Fighter, mask: Wand) {
		const lights = LIGHTS[mask];
		const [wide, high] = [fighter._height * 0.84, fighter._height * 0.78];
		const middle = -fighter._height * 0.54;
		const ball = new this.tools.Container();
		const edge = this.picture(`ball ${mask}`, () => paintBall(lights));
		const flow = this.picture(`flow ${mask}`, () => paintFlow(lights));
		// A second layer of threads that is only seen with the blows, going the other way.
		const wild = this.picture(`flow ${mask}`, () => paintFlow(lights));
		for (const picture of [flow, wild, edge]) {
			picture.pivot.set(BALL_SIDE / 2, BALL_SIDE / 2);
			ball.addChild(picture);
		}
		ball.y = middle;
		ball.alpha = 0;
		fighter.dm.addContainer(ball, FIGHTER_FRONT);
		const where = (): Ball => {
			const { x, y } = feetOf(fighter);
			return { x, y: y + middle, wide, high };
		};
		this.shields.set(fighter, where);

		let time = between(0, 90);
		let opened = 0;
		let life = 1;
		/** What is left of the last blow: its magic runs wild. */
		let hurt = 0;
		let spun = between(0, 6);
		let broken = false;
		onFrame(fighter, frames => {
			if (broken) return false;
			time += frames;
			opened = Math.min(1, opened + frames / 16);
			life += (fighter._life / fighter._maxLife - life) * Math.min(1, 0.12 * frames);
			const beat = 1 + 0.018 * sway(time * 0.09);
			const open = ease(opened) * beat;
			ball.scale.set((wide / BALL_RADIUS) * open, (high / BALL_RADIUS) * (2 - beat) * ease(opened));
			// It shakes with him.
			ball.x = fighter._animator.x;
			ball.alpha = ease(opened) * (0.62 + 0.38 * life) * (0.93 + 0.07 * sway(time * 0.13));
			hurt = Math.max(0, hurt - frames / 26);
			spun += (0.011 + 0.16 * hurt ** 2) * frames;
			flow.rotation = spun;
			wild.rotation = 1 - spun * 1.4;
			flow.alpha = 0.72 + 0.22 * sway(time * 0.05) + hurt;
			wild.alpha = hurt;
		});
		const { damages, die } = fighter;
		fighter.damages = (...details) => {
			hurt = 1;
			this.sheets.add(tremble(where, fighter.intSide, lights));
			damages.apply(fighter, details);
		};
		fighter.die = () => {
			broken = true;
			fighter.dm.removeContainer(ball, FIGHTER_FRONT);
			this.shields.delete(fighter);
			this.sheets.add(shatter(where(), groundOf(fighter), lights));
			die.call(fighter);
			// They are many: the fallen ones do not pile up.
			let rest = 70;
			onFrame(fighter, frames => {
				rest -= frames;
				const body = fighter._skin;
				if (rest < 0) body.alpha = Math.max(0, body.alpha - 0.05 * frames);
				return body.alpha > 0;
			});
		};
	}

	/** Leans back, cracks the wand to the front and straightens up. */
	private gesture(fighter: Fighter, time: number) {
		const at = GESTURE.findIndex(([frame]) => frame > time);
		const [from, to] = at < 1 ? [GESTURE[5], GESTURE[5]] : [GESTURE[at - 1], GESTURE[at]];
		const part = from === to ? 0 : ease((time - from[0]) / (to[0] - from[0]));
		const [lean, turn, shrink] = [1, 2, 3].map(i => from[i] + (to[i] - from[i]) * part);
		const body = fighter._animator;
		body.rotation = lean * fighter.intSide;
		body.scale.set(1 + shrink * 0.8, 1 - shrink);
		const grip = this.armed.get(fighter)?.grip;
		if (grip) grip.rotation = turn;
	}

	private tipOf(fighter: Fighter): Point {
		const grip = this.armed.get(fighter)?.grip;
		if (grip) return this.sheets.locate({ x: 0, y: TIP * fighter._animator._body._scale }, grip);
		const { x, y } = feetOf(fighter);
		return { x: x + fighter.intSide * 14, y: y - fighter._height * 0.6 };
	}
	/** Where a spell hits him: the side of his shield that looks at it, if he has one. He jumps over the ones that miss. */
	private aimAt(fighter: Fighter, misses: boolean): Point {
		if (misses) return { x: feetOf(fighter).x, y: groundOf(fighter) - fighter._height * 0.2 };
		const shield = this.shields.get(fighter)?.();
		if (shield) return { x: shield.x + fighter.intSide * shield.wide * 0.3, y: shield.y };
		const { x, y } = feetOf(fighter);
		return { x, y: y - fighter._height * 0.5 };
	}

	/** One spell, from the moment the wand is raised until its target has received it, or has avoided it. */
	cast(volley: Volley, spell: Spell, { speed = 1, textColor, textScaleFactor, pistache = [] }: Details) {
		const caster = volley._caster;
		const [{ fighter: target, life }] = volley._targets;
		const misses = life === null || life === undefined;
		// The package has already told him to avoid it, and it is not time yet.
		if (misses) target.backToDefault();
		const isPistache = this.pistaches.has(caster);
		// His movements go at their own pace.
		const pace = isPistache ? 1 : speed;
		const launch = isPistache ? PISTACHE_LAUNCH : LAUNCH;
		const size = 0.7 + 0.25 * caster._size;
		const tip = () => this.tipOf(caster);
		if (isPistache) caster.playAnim('cast');
		this.sheets.add(gather(spell, tip, launch, size), pace);

		let time = 0;
		let released = false;
		let launched = false;
		let avoided = false;
		let aim: Point | undefined;
		let lasts = 0;
		let ends = Infinity;
		const prepare = () => {
			aim ??= this.aimAt(target, misses);
			const from = tip();
			lasts = travel(spell, Math.hypot(aim.x - from.x, aim.y - from.y));
			return aim;
		};
		const shoot = () => {
			launched = true;
			const to = prepare();
			const floors = [groundOf(caster), groundOf(target)] as const;
			this.sheets.add(release(spell, tip(), size), pace);
			const onHit = () => {
				target.hit(caster, life ?? 0, { fx: LifeEffect.Normal }, textColor, textScaleFactor);
				for (const id of pistache) {
					const changed = this.scene.getFighter(id);
					if (changed) this.enchant(changed);
				}
				ends = time + (pistache.length ? AFTER_CHANGE : spell === 'korgon' ? AFTER_RAY : AFTER);
			};
			this.sheets.add(SPELLS[spell]({ from: tip, to, floors, lasts, size, miss: misses, onHit }), pace);
			if (misses) ends = launch + lasts + AFTER_RAY;
		};
		const avoid = () => {
			avoided = true;
			if (target.haveStatus(StatusEffect.Fly)) target._vx -= target.intSide * 5;
			else target.dodge(caster);
		};

		volley.update = ({ tmod }) => {
			if (time >= Math.max(ends, isPistache ? 0 : GESTURE_END)) return;
			time += tmod * pace;
			if (!isPistache) this.gesture(caster, time);
			else if (!released && time >= PISTACHE_RELEASE) {
				released = true;
				caster.playAnim('release');
			}
			if (misses && !avoided && time >= launch - DODGE) {
				prepare();
				if (time >= launch + lasts - DODGE) avoid();
			}
			if (!launched && time >= launch) shoot();
			if (time < Math.max(ends, isPistache ? 0 : GESTURE_END)) return;
			if (!isPistache) {
				this.gesture(caster, GESTURE_END);
				caster.backToDefault();
			}
			volley.end();
		};
	}
}

const NEEDED = ['Container', 'Graphics', 'Matrix', 'Texture', 'smonster'] as const;

/** Teaches one fight the duel of the wands. A fight without it, or a stand-in of the tests, is left as it is. */
export function drawWandDuel(fight: object, tools: Partial<DuelTools>): void {
	const { _history: history, _scene: scene, _renderer: renderer } = fight as PlayedFight;
	if (!history || !scene || NEEDED.some(tool => !tools[tool])) return;
	// Most of the fights have nothing of it.
	let made: Duel | undefined;
	const duel = () => (made ??= new Duel(tools as DuelTools, scene, renderer));

	const addFighter = history.addFighter;
	if (addFighter)
		history.addFighter = function (action) {
			const state = addFighter.call(this, action);
			const fighter = state?._fighter;
			const infos = action.fighter;
			if (!fighter || !infos) return state;
			if (infos.look === PISTACHE_LOOK && infos.dino) duel().becomePistache(fighter);
			const korgon = WANDS.find(wand => korgonType(wand) === infos.gfx);
			const wand = korgon ?? infos.wand;
			if (isWand(wand)) duel().arm(fighter, wand, infos);
			if (korgon) duel().protect(fighter, korgon);
			return state;
		};

	const skill = history.skill;
	if (!skill) return;
	history.skill = function (action) {
		const state = skill.call(this, action);
		const details = action.details ?? {};
		const spell: Spell | undefined =
			details.fx === KORGON_RAY ? 'korgon' : WANDS.find(wand => wandType(wand) === details.fx);
		const getSkill = state?.getSkill;
		if (!spell || !getSkill) return state;
		state.getSkill = function () {
			const volley = getSkill.call(this);
			if (volley?._caster && volley._targets.length) duel().cast(volley, spell, details);
			return volley;
		};
		return state;
	};
}
