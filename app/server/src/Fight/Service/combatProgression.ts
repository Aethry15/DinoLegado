/** Keep the original gold curve separate from the gentler XP penalty. */
export function combatXpFactor(level: number, enemyLevel: number): number {
	return 8 / (8 + Math.max(0, level - enemyLevel));
}

/** Map PvE only. Input already includes each monster's share and minimum zone multiplier. */
export function progressiveCombatXp(pve: number, level: number, zone: number, hasShadow: boolean): number {
	if (level < 1 || level > 70) return pve * zone;
	const boosted = pve * zone * (1 + 0.05 * Math.ceil(level / 10));
	// Diminishing returns for the entire encounter, including regular monsters filling the roster.
	// The first 240 XP are untouched. Each extra 80 XP halves the remaining gap at the first step.
	if (!hasShadow || boosted <= 240) return Math.round(boosted);
	const extra = boosted - 240;
	return Math.round(240 + (160 * extra) / (80 + extra));
}
