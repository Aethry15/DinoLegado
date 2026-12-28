import { expect, it, vi } from 'vitest';

import router from '../../src/router/index.js';

vi.mock('../../src/pages/HomePage.vue', () => ({ default: {} }));

it('opens a shared training replay without mounting the viewer’s personal Dojo', () => {
	const archive = '13e6bbc0-0f8e-45ec-8ec6-ee5f3ae536b0';
	const link = '/dojo/share/' + archive;
	const replay = router.resolve(link);
	expect(replay.name).toBe('ShareFight');
	expect(replay.params.archive).toBe(archive);
	expect(replay.meta.auth).toBe(true);
	expect(replay.matched.map(record => record.name)).not.toContain('DojoPage');
	expect(router.resolve({ name: 'ShareFight', params: { archive } }).href).toBe(link);
});

it.each(['/dojo/test', '/dojo/history', '/dojo/challenge'])('keeps %s in the personal Dojo', path => {
	const route = router.resolve(path);
	expect(route.meta.auth).toBe(true);
	expect(route.matched.map(record => record.name)).toContain('DojoPage');
});
