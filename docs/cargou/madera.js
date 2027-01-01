'use strict';

// Extensión del árbol normal del taller. Caparazón (21101) ya existe en el juego.
window.CargouMadera = (() => {
	const carapace = 21101;
	const wood = { race: 'cargou', element: 'WOOD', tree: 'VANILLA', isBaseSkill: false, activatable: false, energy: 0 };
	const moss = {
		...wood,
		id: 'moss',
		name: 'Coraza de Musgo',
		type: 'P',
		level: 2,
		requires: carapace,
		woodDefense: 15
	};
	const thorns = { ...wood, id: 'thorns', name: 'Espinas', type: 'S', level: 3, requires: moss.id };
	const branch = [moss, thorns];
	const owns = (dino, skill) => dino.race === skill.race && dino.skills.includes(skill.id);

	function available(dino, element, tree) {
		return branch.find(
			skill =>
				dino.race === skill.race &&
				element === skill.element &&
				tree === skill.tree &&
				dino.skills.includes(skill.requires) &&
				!owns(dino, skill)
		);
	}

	// Cada elección representa una caída de Madera. No concede una competencia al aprender la anterior.
	function learn(dino, id, element, tree) {
		const skill = available(dino, element, tree);
		if (!skill || skill.id !== id) return dino;
		return { ...dino, skills: [...dino.skills, id] };
	}

	function defense(dino, element, base) {
		return base + (element === 'WOOD' && owns(dino, moss) ? moss.woodDefense : 0);
	}
	// Como Sangre Ácida, el efecto nace del golpe recibido. No añade un estado ni otro asalto.
	function retaliation(dino, attacker, { melee, damage, reflected = false }) {
		if (
			!owns(dino, thorns) ||
			!melee ||
			!(damage > 0) ||
			reflected ||
			dino.attacker === attacker.attacker ||
			dino.hp <= 0 ||
			dino.escaped ||
			attacker.hp <= 0 ||
			attacker.escaped
		)
			return 0;
		const base = Math.ceil(dino.wood / 2);
		// applyResilienceToDamage de getDamage.ts, aplicada a quien golpea.
		const exponent = Math.min(1.1, Math.max(0.5, 1 - (attacker.resilience ?? 0) * 0.01));
		return Math.min(attacker.hp, Math.round(base ** exponent));
	}

	// Se reconstruye la formación al mover el tiempo. Cada paso equivale a elegir una competencia.
	function example(level, wood, hp) {
		let dino = { race: 'cargou', attacker: true, wood, hp, skills: [carapace], positive: ['protección'] };
		for (const skill of branch) {
			if (skill.level <= level) dino = learn(dino, skill.id, 'WOOD', 'VANILLA');
		}
		const rival = { attacker: false, hp, resilience: 0 };
		// Escenario de comparación con potencia fija de 60 y sin resiliencia.
		const normal = wood + 10;
		// El último impacto se resuelve después de que Estado Primario limpie los estados positivos.
		return (index, baseDamage, focused) => {
			if (!focused) return { damage: baseDamage, returned: 0 };
			const target = index === 2 ? { ...dino, positive: [] } : dino;
			const total = defense(target, 'WOOD', normal);
			const damage = Math.max(0, 60 - total);
			const returned = retaliation(target, rival, { melee: true, damage });
			return { damage, returned, defense: total, cleansed: index === 2 };
		};
	}
	return { carapace, moss, thorns, available, learn, defense, retaliation, example };
})();
