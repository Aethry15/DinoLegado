import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ElementType } from '@dinorpg/core/models/enums/ElementType.js';
import { SkillTreeType } from '@dinorpg/core/models/enums/SkillTreeType.js';
import { skillList } from '@dinorpg/core/models/skills/skillList.js';
import SkillTree from '../../src/components/dinoz/SkillTree.vue';

const account = vi.hoisted(() => ({ discoveredSkills: [] as number[] }));
vi.mock('../../src/store/userStore', () => ({ userStore: () => account }));
vi.mock('../../src/utils/getImgURL', () => ({ getImgURL: () => '' }));
vi.mock('../../src/components/dinoz/SkillTooltip.vue', () => ({ default: { template: '<span><slot /></span>' } }));

const global = { mocks: { $t: (s: string) => s }, stubs: { Tippy: { template: '<span><slot /></span>' } } };
const all = Object.values(skillList);

describe('level-up skill tree', () => {
	it('shows the offered lightning skill before discovery without revealing descendants', async () => {
		account.discoveredSkills = [];
		const skill = all.find(s => s.name === 'SoutienMoral')!;
		const wrapper = mount(SkillTree, {
			global,
			props: { type: ElementType.LIGHTNING, treeType: SkillTreeType.ETHER, offeredSkills: [{ skillId: skill.id }] }
		});
		expect(wrapper.text()).toContain('SoutienMoral');
		expect(wrapper.text()).not.toContain('Intelligence');
		expect(wrapper.findAll('td.learned')).toHaveLength(0);
		expect(wrapper.text()).toContain('???');
		await wrapper.setProps({ offeredSkills: [], dinozSkills: [{ skillId: skill.id }] });
		expect(wrapper.find('td.learned').text()).toContain('SoutienMoral');
	});
	it.each([ElementType.FIRE, ElementType.WOOD, ElementType.WATER, ElementType.LIGHTNING, ElementType.AIR])(
		'keeps element %s on the selected tree when switching Dinos',
		async type => {
			account.discoveredSkills = all.map(s => s.id);
			const wrapper = mount(SkillTree, { global, props: { type } });
			for (const treeType of [SkillTreeType.VANILLA, SkillTreeType.ETHER, SkillTreeType.VANILLA]) {
				await wrapper.setProps({ treeType });
				const roots = all.filter(s => s.element.includes(type) && !s.unlockedFrom?.length && !s.isSphereSkill);
				const shown = wrapper.findAll('td.base').map(cell => cell.text());
				expect(shown).toEqual(roots.filter(s => s.tree === treeType).map(s => 'skill.name.' + s.name));
				expect(shown.length).toBeGreaterThan(0);
			}
		}
	);
});
