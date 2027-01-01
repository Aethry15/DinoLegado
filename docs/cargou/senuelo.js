'use strict';

// Pasiva racial del taller. Cada combate crea su propio selector de objetivos.
window.CaparazonSenuelo = (() => {
	const skill = Object.freeze({
		name: 'Caparazón Señuelo',
		race: 'cargou',
		type: 'P',
		element: 'VOID',
		isBaseSkill: true,
		activatable: false,
		energy: 0
	});
	const activeDino = f => f.type === 'DINOZ' && f.hp > 0 && !f.escaped && f.clanShieldOf === undefined;

	// Llamar en el orden real de los asaltos, con los objetivos alcanzables de ese turno.
	// El primer asalto fija ambos identificadores aunque ya apuntara al Cargou.
	function createSelector() {
		const locks = new Map();
		return function select(actor, candidates, normalTarget, action) {
			if (action !== 'assault' || !activeDino(actor)) return normalTarget;
			const side = actor.attacker;
			const lock = locks.get(side);
			if (lock && lock.actor !== actor.id) return normalTarget;
			const owner = candidates.find(
				f => activeDino(f) && f.attacker !== side && f.race === skill.race && (!lock || lock.owner === f.id)
			);
			// Un solo rival afectado por bando. No se transfiere al caer o huir ninguno de los dos.
			if (!lock) locks.set(side, { actor: actor.id, owner: owner?.id });
			return owner ?? normalTarget;
		};
	}

	// El orden elegido para el ejemplo solo cambia quién abre el combate.
	// En los tres asaltos el objetivo ordinario sería Rokky.
	const rokky = 1,
		sirain = 3,
		wanwan = 4,
		cargou = 5;
	const roundTime = 2.6,
		contact = 1.25;
	function example(first) {
		const select = createSelector();
		const dino = (id, attacker, race) => ({ id, attacker, type: 'DINOZ', hp: 100, race });
		const ally = dino(rokky, true, 'rocky');
		const targets = [ally, dino(cargou, true, skill.race)];
		const a = dino(sirain, false, 'sirain'),
			b = dino(wanwan, false, 'wanwan');
		return (first === wanwan ? [b, a, b] : [a, b, a]).map(actor => ({
			actor: actor.id,
			target: select(actor, targets, ally, 'assault').id
		}));
	}
	const sequences = { [sirain]: example(sirain), [wanwan]: example(wanwan) };
	const duration = Number((roundTime * sequences[sirain].length).toFixed(2));
	function sample(t, first, hp, woodHit) {
		const sequence = sequences[first] ?? sequences[sirain];
		const index = Math.min(sequence.length - 1, Math.floor(Math.max(0, t) / roundTime));
		const elapsed = t - roundTime * index;
		const { actor, target } = sequence[index];
		const baseDamage = Math.round(0.13 * hp);
		const hits = woodHit && sequence.map(({ target }, i) => woodHit(i, baseDamage, target === cargou));
		const losses = {};
		for (let i = 0; i <= index; i++) {
			if (t + 1e-7 < roundTime * i + contact) break;
			const { target: id, actor: attacker } = sequence[i];
			losses[id] = (losses[id] ?? 0) + (hits?.[i].damage ?? baseDamage);
			if (hits?.[i].returned) losses[attacker] = (losses[attacker] ?? 0) + hits[i].returned;
		}
		return {
			actor,
			target,
			index,
			elapsed,
			age: elapsed - contact,
			damage: baseDamage,
			losses,
			focused: target === cargou,
			...hits?.[index]
		};
	}
	return { skill, createSelector, duration, sample };
})();
