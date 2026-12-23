'use strict';

// Pasiva racial de Vacío del taller. La tasa base ya incluye las demás competencias.
window.PlumajeLigero = (() => {
	const skill = Object.freeze({
		name: 'Plumaje Ligero',
		race: 'picori',
		type: 'P',
		element: 'VOID',
		isBaseSkill: true,
		activatable: false,
		energy: 0,
		energyRecovery: 1.15
	});

	// Mismas unidades, redondeo por intervalo y límite que fightMethods.ts.
	const baseFactor = 0.5;
	function recover(fighter, deltaTime, { currentId, lastId } = {}) {
		const { id, energy, maxEnergy, energyRecovery } = fighter;
		if (fighter.hp <= 0 || fighter.escaped || (lastId !== undefined && lastId === currentId && id === currentId))
			return energy;
		const bonus = fighter.race === skill.race && fighter.type === 'DINOZ' ? skill.energyRecovery : 1;
		return Math.min(maxEnergy, Math.max(0, Math.round(energy + energyRecovery * bonus * deltaTime * baseFactor)));
	}

	// Dos recorridos del mismo intervalo de combate. El reloj del visor solo controla la reproducción.
	const interval = 1.4;
	const frames = [];
	const picori = { id: 1, type: 'DINOZ', race: 'picori', hp: 150, energy: 8, maxEnergy: 100, energyRecovery: 1 };
	const reference = { ...picori, race: 'referencia' };
	for (let i = 0; i <= 4; i++) {
		frames.push({ step: i, normal: reference.energy, boosted: picori.energy, max: picori.maxEnergy });
		reference.energy = recover(reference, 40);
		picori.energy = recover(picori, 40);
	}
	function sample(t) {
		return frames[Math.min(frames.length - 1, Math.max(0, Math.floor(t / interval + 1e-7)))];
	}
	return { skill, recover, sample, duration: frames.length * interval };
})();
