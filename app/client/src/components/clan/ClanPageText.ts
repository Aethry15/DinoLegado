import { defineComponent, h, type VNodeChild } from 'vue';
import { useI18n } from 'vue-i18n';
import { clanLink, readClanContent, type ClanBlock } from '@dinorpg/core/models/clan/pageDocument.js';

import { richTextEditorEmoteButtons as groups } from '../richTextEditor/RichTextEditorConfig';

export function guideMedia(photo?: string, icon?: string) {
	if (photo)
		return h('img', {
			src: photo,
			alt: '',
			draggable: false,
			'data-clan-photo': '',
			style: { display: 'block', maxWidth: '100%', height: 'auto', margin: '8px auto' }
		});
	const [group, key] = icon?.split(':') ?? [];
	const icons = groups[Number(group)]?.iconEnum;
	if (!key || !icons || !Object.hasOwn(icons, key)) return null;
	return h('img', {
		src: icons[key],
		alt: key,
		title: key,
		draggable: false,
		'data-clan-icon': icon,
		style: { verticalAlign: 'middle', maxWidth: '24px', maxHeight: '24px' }
	});
}

export function renderBlocks(blocks: ClanBlock[], open?: (url: string) => void) {
	return blocks.map(block =>
		h(
			'div',
			{ style: { textAlign: block.center ? 'center' : 'start' } },
			block.runs.length
				? block.runs.map(run => {
						if (run.photo || run.icon) return guideMedia(run.photo, run.icon);
						let node: VNodeChild = run.text;
						if (run.b) node = h('strong', [node]);
						if (run.i) node = h('em', [node]);
						if (run.u) node = h('u', [node]);
						if (run.color) node = h('span', { style: { color: run.color } }, [node]);
						const url = clanLink(run.href);
						if (url) {
							if (!open) return h('a', { href: url, draggable: false }, [node]);
							const host = new URL(url).host;
							return h(
								'button',
								{
									type: 'button',
									title: host,
									style: {
										cursor: 'pointer',
										font: 'inherit',
										padding: '0',
										background: 'none',
										border: 'none',
										color: '#73340c',
										textDecoration: 'underline',
										whiteSpace: 'inherit',
										overflowWrap: 'anywhere',
										maxWidth: '100%'
									},
									onClick: () => open(url)
								},
								[node, ' ↗']
							);
						}
						return node;
					})
				: [h('br')]
		)
	);
}
export default defineComponent({
	name: 'ClanPageText',
	props: { content: { type: String, default: '' } },
	setup(props) {
		const { t } = useI18n();
		function open(url: string) {
			if (window.confirm(t('clan.clanPages.format.confirm', { domain: new URL(url).host })))
				window.open(url, '_blank', 'noopener,noreferrer');
		}
		return () =>
			h(
				'div',
				{ style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', minWidth: '0' } },
				renderBlocks(readClanContent(props.content), open)
			);
	}
});
