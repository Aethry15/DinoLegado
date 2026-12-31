import type { ClanBattleFightSummary } from '@dinorpg/core/models/clan/clanBattle.js';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import ClanBattleFights from '../../src/components/clan/ClanBattleFights.vue';
import es from '../../src/i18n/locales/ES.json';

const getFights = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/clanBattle.service.js', () => ({ ClanBattleService: { getFights } }));

const START = Date.parse('2027-02-15T20:00:00Z');
/** One fight every ten minutes from 20:00: 45 of them last seven hours and a half. */
const fight = (id: number): ClanBattleFightSummary => ({
	id,
	archiveId: `archivo-${id}`,
	at: new Date(START + (id - 1) * 600_000).toISOString(),
	x: 1,
	y: 1,
	attackerSide: 'left',
	attackerWon: id % 2 === 0,
	attacker: id === 3 ? 'Pequeño' : `Atacante ${id}`,
	defender: `Defensor ${id}`,
	fighters: 2
});
const fights = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => fight(from - i));

const show = async (latest: ClanBattleFightSummary[]) => {
	const i18n = createI18n({ legacy: false, locale: 'es', messages: { es }, warnHtmlMessage: false });
	const wrapper = mount(ClanBattleFights, { props: { battleId: 7, latest }, global: { plugins: [i18n] } });
	await flushPromises();
	return wrapper;
};
const counts = (wrapper: Awaited<ReturnType<typeof show>>) =>
	wrapper.findAll('.hour b').reduce((sum, count) => sum + Number(count.text()), 0);

beforeEach(() => {
	getFights.mockReset();
});

it('lists every fight of the battle by the hour, the latest first, and not only the last twenty', async () => {
	getFights.mockResolvedValue({ fights: fights(45, 1) });
	const wrapper = await show(fights(45, 26));
	expect(getFights).toHaveBeenCalledWith(7);
	expect(counts(wrapper)).toBe(45);
	const hours = wrapper.findAll('.hour time').map(hour => hour.text());
	expect(hours).toHaveLength(8);
	// The night goes past midnight: the next day comes first.
	expect(hours[0]).toContain('16 feb · 03:00');
	expect(hours[7]).toContain('15 feb · 20:00');
	// Only the last hour is open; another one opens when pressed.
	expect(wrapper.findAll('li time').map(time => time.text())).toEqual(['03:20', '03:10', '03:00']);
	await wrapper.findAll('.hour')[7].trigger('click');
	expect(wrapper.findAll('li')).toHaveLength(9);
	await wrapper.findAll('li .watch').at(-1)!.trigger('click');
	expect(wrapper.emitted('watch')).toEqual([['archivo-1']]);
	wrapper.unmount();
});

it('finds a Dinoz with or without accents, in any hour', async () => {
	getFights.mockResolvedValue({ fights: fights(45, 1) });
	const wrapper = await show(fights(45, 26));
	await wrapper.find('.search').setValue('pequeno');
	expect(wrapper.findAll('li')).toHaveLength(1);
	expect(wrapper.find('li').text()).toContain('Pequeño');
	await wrapper.find('.search').setValue('nadie');
	expect(wrapper.text()).toContain(es.clanBattle.noFightFound);
	wrapper.unmount();
});

it('adds the new fights as they come, without asking for the whole list again', async () => {
	getFights.mockResolvedValue({ fights: fights(30, 1) });
	const wrapper = await show(fights(30, 11));
	await wrapper.setProps({ latest: fights(32, 13) });
	await wrapper.setProps({ latest: fights(50, 31) });
	await flushPromises();
	expect(counts(wrapper)).toBe(50);
	expect(getFights).toHaveBeenCalledTimes(1);
	// More than the board brings at once: the list is asked for again, so none is missing.
	getFights.mockResolvedValue({ fights: fights(90, 1) });
	await wrapper.setProps({ latest: fights(90, 71) });
	await flushPromises();
	expect(counts(wrapper)).toBe(90);
	expect(getFights).toHaveBeenCalledTimes(2);
	wrapper.unmount();
});

it('keeps the latest fights on screen when the list cannot be loaded', async () => {
	getFights.mockRejectedValue(new Error('sin red'));
	const wrapper = await show(fights(5, 1));
	expect(counts(wrapper)).toBe(5);
	wrapper.unmount();
});
