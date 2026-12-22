// Cuzcús spans three maps with 1, 9 and 2 floors. Movement and saves use local, zero-based levels.
export function mtDungeonDisplayLevel(mapId: string, localLevel: number): number {
	if (mapId === 'mcuzco_1') return 2 + localLevel;
	if (mapId === 'mcuzco_2') return 11 + localLevel;
	return 1 + localLevel;
}
