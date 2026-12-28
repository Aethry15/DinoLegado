import { readFileSync } from 'node:fs';

import { ItemType } from '@dinorpg/core/models/enums/ItemType.js';
import { Item, itemList } from '@dinorpg/core/models/items/itemList.js';
import { mount } from '@vue/test-utils';
import { compileString } from 'sass';
import { expect, it, vi } from 'vitest';

import DinozEquip from '../../src/components/dinoz/DinozEquip.vue';

vi.mock('../../src/store/dinozStore.js', () => ({ dinozStore: () => ({}) }));
vi.mock('../../src/services/inventory.service.js', () => ({ InventoryService: {} }));
vi.mock('../../src/utils/errorHandler.js', () => ({ errorHandler: {} }));

const magic = Object.values(itemList).filter(item => item?.itemType === ItemType.MAGICAL && item.canBeEquipped);

it.each(magic)('keeps the original colors and lock notice for $name', ({ itemId, name }) => {
	const equippedAt = new Date(Date.now() - 118 * 3600000).toISOString();
	const wrapper = mount(DinozEquip, {
		props: {
			dinozData: { items: [itemId], maxItems: 1, lockedMagicItems: [{ itemId, equippedAt }] } as any
		},
		global: {
			stubs: { Tippy: { template: '<div><slot name="content" /></div>' } },
			mocks: {
				getImgURL: (_: string, file: string) => file,
				formatContent: (text: string) => text,
				$t: (key: string, params?: { time: string }) => params?.time ?? key
			}
		}
	});
	expect(wrapper.get('.locked').attributes('src')).toBe('item_' + name);
	expect(wrapper.get('.locked-text').text()).toBe('1h');
	expect(wrapper.find('.discharged-text').exists()).toBe(itemId === Item.SCALE_DISCHARGED);
	wrapper.unmount();
});

it('keeps the locked cursor without desaturating equipment', () => {
	const source = readFileSync('src/components/dinoz/DinozEquip.vue', 'utf8');
	const css = compileString(source.split('<style lang="scss" scoped>')[1].split('</style>')[0]).css;
	expect(css).not.toContain('grayscale');
	expect(css).toContain('cursor: not-allowed');
});
