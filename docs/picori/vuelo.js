'use strict';

// Rama normal de Aire del taller. Es Skill.ENVOL del Teroz, distinta de M_FLIGHT.
window.PicoriVuelo = (() => {
	const skill = Object.freeze({
		id: 51105,
		name: 'Vuelo',
		tree: 'VANILLA',
		element: 'AIR',
		level: 1,
		type: 'A',
		isBaseSkill: false,
		activatable: true,
		energy: 20,
		probability: 30
	});
	const knows = dino => dino.race === 'picori' && dino.skills.includes(skill.id);
	function available(dino) {
		return dino.race === 'picori' && dino.tree === skill.tree && dino.pending === skill.element && !knows(dino);
	}
	function learn(dino) {
		if (!available(dino)) return dino;
		return { ...dino, pending: null, air: dino.air + 1, skills: [...dino.skills, skill.id] };
	}

	// La tirada se expresa entre 0 y 99. El asalto puede provocar daño de respuesta.
	function activate(fighter, roll, assault) {
		if (
			!knows(fighter) ||
			fighter.hp <= 0 ||
			fighter.escaped ||
			fighter.disabled ||
			fighter.energy < skill.energy ||
			!(roll >= 0 && roll < skill.probability)
		)
			return null;
		const after = assault(fighter);
		return { ...after, energy: after.energy - skill.energy, flying: after.hp > 0 && !after.escaped };
	}

	// El mismo golpe y la misma carrera de Ataque. Solo se eleva al volver a su posición.
	const takeoff = 2.4;
	function pose(t, hp, bill, result) {
		const p = actionPose('attack', t, hp, bill);
		if (result.flying && t > takeoff) {
			const airTime = t - takeoff;
			const height = E(airTime, 0, 0.85);
			p.y -= height * (64 + 3 * sin(tau * airTime));
			p.shadow -= 0.52 * height;
			p.wing = flapAt((t * 5) / 3 + 0.4 + Math.min(airTime, 1));
			p.tilt += 0.18 * height;
		}
		return p;
	}
	return { skill, knows, available, learn, activate, pose, takeoff, duration: 4.8 };
})();
