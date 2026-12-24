import { describe, expect, it } from 'vitest';

import { forumTopicPath, parseOfficialNewsContent } from '../../src/utils/officialNewsContent.js';

describe('Official news forum links', () => {
	it('opens the standalone topic URL on the current site', () => {
		const blocks = parseOfficialNewsContent('## Foro\n\nhttps://www.dinolegado.com/forum/topic/20\n\n- Nivel 50');
		const topic = blocks[1];
		expect(topic.kind === 'paragraph' && forumTopicPath(topic.text)).toBe('/forum/topic/20');
		expect(blocks[2]).toEqual({ kind: 'list', items: ['Nivel 50'] });
	});

	it.each([
		'https://dinolegado.com.ejemplo.org/forum/topic/20',
		'https://www.dinolegado.com/forum/topic/20?redirect=other',
		'https://www.dinolegado.com/forum/topic/0',
		'https://www.dinolegado.com/forum/topic/20/../admin',
		'Texto https://www.dinolegado.com/forum/topic/20',
		'javascript:alert(1)'
	])('leaves %s as plain text', text => {
		expect(forumTopicPath(text)).toBeUndefined();
	});
});
