import type { DinozFiche } from '@dinorpg/core/models/dinoz/dinozFiche.js';
import { PlaceEnum as P } from '@dinorpg/core/models/enums/PlaceEnum.js';
import { shallowMount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import WorldMap from '../../src/components/common/WorldMap.vue';
import { placeList } from '../../src/constants/place.js';
import eventBus from '../../src/events';
import { DinozService } from '../../src/services/dinoz.service.js';

const rock = P.CGRAV;
const destinations = [P.CPUITS, P.CTECNO, P.CACROP, P.CPYRA1];
const button = 'button.rock-destination';
function fiche(changes: Partial<DinozFiche> = {}) {
	return {
		id: 42,
		life: 200,
		state: null,
		fight: true,
		leaderId: null,
		placeId: rock,
		borderPlace: [P.CPUITS],
		...changes
	} as DinozFiche;
}
function render(changes: Partial<DinozFiche> = {}) {
	return shallowMount(WorldMap, {
		props: { dinozData: fiche(changes) },
		global: {
			plugins: [createPinia()],
			directives: { tippy: () => {} },
			mocks: { $toast: { open: vi.fn() }, $t: (key: string) => key, formatContent: (s: string) => s, getImgURL: () => '' }
		}
	});
}
describe('World map rotating destinations', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-24T04:14:59Z'));
		localStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});
	it.each(destinations)('moves through the original point %i without a floating button', async target => {
		const w = render({ borderPlace: [target] });
		const move = vi.spyOn(DinozService, 'move').mockImplementation(() => new Promise<never>(() => {}));
		await w.setData({ mapReady: true, placeMap: placeList.filter(p => p.placeId === target) });
		expect(w.find(button).exists()).toBe(false);
		await w.get('img.icon.canGo').trigger('click');
		await w.vm.moveTo(target);
		expect(move).toHaveBeenCalledTimes(1);
		expect(move).toHaveBeenCalledWith(42, target, false);
		w.unmount();
	});
	it.each(destinations)('shows access to the rock from %i only when open', async placeId => {
		const w = render({ placeId, borderPlace: [P.CGRAV] });
		expect(w.find(button).exists()).toBe(false);
		expect(w.vm.canGo(rock)).toBe(true);
		await w.setProps({ dinozData: fiche({ placeId, borderPlace: [] }) });
		expect(w.vm.canGo(rock)).toBe(false);
		expect(w.find(button).exists()).toBe(false);
		w.unmount();
	});
	it.each([
		{ fight: false },
		{ leaderId: 7 },
		{ championshipOccupied: true },
		{ life: 0 },
		{ borderPlace: [] },
		{ placeId: P.DINOVILLE }
	])('does not add unavailable actions %j', changes => {
		const w = render(changes);
		expect(w.find(button).exists()).toBe(false);
		w.unmount();
	});
	it('refreshes exactly once at the boundary, takes the next server response and stops after unmount', async () => {
		const refresh = vi.spyOn(eventBus, 'emit');
		const w = render();
		expect(w.vm.canGo(P.CPUITS)).toBe(true);
		vi.advanceTimersByTime(2000);
		expect(refresh).toHaveBeenCalledWith('refreshDinoz', true);
		await w.setProps({ dinozData: fiche({ borderPlace: [P.CTECNO] }) });
		expect(w.vm.canGo(P.CPUITS)).toBe(false);
		expect(w.vm.canGo(P.CTECNO)).toBe(true);
		w.unmount();
		vi.advanceTimersByTime(900000);
		expect(refresh).toHaveBeenCalledTimes(1);
	});
	it('refreshes on return from a hidden tab instead of moving automatically', async () => {
		const refresh = vi.spyOn(eventBus, 'emit');
		const move = vi.spyOn(DinozService, 'move');
		const h = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
		const w = render();
		vi.advanceTimersByTime(2000);
		expect(refresh).not.toHaveBeenCalled();
		h.mockReturnValue(false);
		document.dispatchEvent(new Event('visibilitychange'));
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(move).not.toHaveBeenCalled();
		w.unmount();
	});
});
