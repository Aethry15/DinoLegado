<!--
  This file contains code derived from or adapted from:
  Eternaltwin DinoRPG
  Upstream file: https://gitlab.com/eternaltwin/dinorpg/dinorpg/-/blob/3a73bbc6d751e4916cc5fd2e5f23bc2cfd42fc6d/ed-ui/src/components/clans/ClanMembers.vue
  
  Copyright in the original contributions remains with the respective
  authors and contributors.
  
  Modified by DinoRPG Remastered contributors from 2026-06-13 through 2026-06-29.
  See NOTICE.md and the Git history for provenance and modification details.
  
  SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div class="wrapper">
		<div class="requests-container" v-if="joinRequestsList && joinRequestsList.length > 0 && selfMember">
			<table class="request-table">
				<colgroup>
					<col style="width: 20%" />
					<col style="width: 20%" />
					<col style="width: 30%" />
					<col style="width: 30%" />
				</colgroup>
				<tbody>
					<tr>
						<th colspan="4">
							<span>{{ $t('clan.members.request.title') }}</span>
						</th>
					</tr>
					<tr>
						<td colspan="4" v-if="clanMembersList.length >= maxMembers">
							{{ $t('clan.members.request.maximum') }}
						</td>
					</tr>
					<tr v-for="request in joinRequestsList" :key="request.id" :class="(request.id + 1) % 2 === 0 ? 'even' : ''">
						<td>
							{{ new Date(request.date).toLocaleString('fr-FR', { timeZone: 'GMT' }) }}
						</td>
						<td>
							<DZUser :user="request.user" />
						</td>
						<td>
							<DZButton
								class="accept"
								size="small"
								@click="acceptRequest(request.id)"
								v-if="hasAcceptAndDenyRequestsRight && clanMembersList.length < maxMembers"
							>
								<img :src="getImgURL('icons', 'small_follow')" alt="accept_icon" />
								{{ $t('clan.members.request.accept') }}
							</DZButton>
						</td>
						<td>
							<DZButton class="deny" @click="denyRequest(request.id)" v-if="hasAcceptAndDenyRequestsRight">
								<img :src="getImgURL('icons', 'small_delete')" alt="deny_icon" />
								{{ $t('clan.members.request.deny') }}
							</DZButton>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
		<table class="members">
			<tbody>
				<tr>
					<th class="name">{{ $t('common.name') }}</th>
					<th class="donations">{{ $t('clan.members.th.donation') }}</th>
					<th class="piglous" v-if="hasActiveEvent">{{ $t('clan.members.th.piglous') }}</th>
					<th class="championship" v-if="hasChampionship">{{ $t('clan.members.th.championship') }}</th>
					<th class="stats" v-if="selfMember">{{ $t('clan.members.th.stats') }}</th>
					<th class="actions" v-if="selfMember">{{ $t('common.actions') }}</th>
				</tr>
				<tr v-for="member in clanMembersList" :key="member.id" :class="(member.id + 1) % 2 === 0 ? 'even' : ''">
					<td class="name-column">
						<div class="name-container">
							<span
								v-if="selfMember"
								:class="['presence', { online: member.online }]"
								:aria-label="$t(member.online ? 'clan.members.presence.online' : 'clan.members.presence.offline')"
								v-tippy="{
									content: $t(member.online ? 'clan.members.presence.online' : 'clan.members.presence.offline'),
									theme: 'small'
								}"
							></span>
							<div class="name">
								<DZUser :user="member.user" :leader="isMemberLeader(member)" :officer="member.officer" />
							</div>
							<div class="rank" v-if="isMemberLeader(member)">{{ $t('clan.members.rank.leader') }}</div>
							<div class="rank officer" v-else-if="member.officer">{{ $t('clan.members.rank.officer') }}</div>
							<div class="nickname">{{ member.nickname }}</div>
						</div>
					</td>
					<td class="donations other">
						{{ moneyLint(member.donation) }}
						<img
							:src="getImgURL('icons', 'small_gold')"
							alt="gold"
							v-tippy="{
								content: formatContent($t('common.treasureValue')),
								theme: 'small'
							}"
						/>
					</td>
					<td class="piglous other" v-if="hasActiveEvent">
						<span v-if="member.user?.userEventTrackings?.[0]">
							{{ member.user.userEventTrackings[0].total }}
							<span style="font-size: 0.8em; opacity: 0.8" v-tippy="{ content: 'Aujourd\'hui', theme: 'small' }"
								>(+{{ member.user.userEventTrackings[0].daily }})</span
							>
						</span>
						<span v-else>0</span>
					</td>
					<td class="championship other" v-if="hasChampionship">
						<span v-tippy="{ content: $t('clan.members.championship.dealt'), theme: 'small' }">
							{{ moneyLint(member.championship?.dealt ?? 0) }}
							<img :src="getImgURL('icons', 'small_attack')" :alt="$t('clan.members.championship.dealt')" />
						</span>
						<span v-tippy="{ content: $t('clan.members.championship.lost'), theme: 'small' }">
							{{ moneyLint(member.championship?.lost ?? 0) }}
							<img :src="getImgURL('icons', 'small_pv')" :alt="$t('clan.members.championship.lost')" />
						</span>
					</td>
					<td class="stats other" v-if="selfMember">
						<img
							:src="getImgURL('icons', 'small_hourglass')"
							alt="lastLogin"
							v-tippy="{
								content: getLastLoginTooltip(member.user?.lastLogin),
								theme: 'small'
							}"
						/>
					</td>
					<td class="actions other" v-if="selfMember">
						<div class="buttons">
							<img
								:src="getImgURL('icons', 'edit')"
								alt="edit"
								v-if="hasEditRight && canManage(member)"
								@click="goToMemberEdit(member.id)"
								v-tippy="{
									content: $t('clan.members.action.edit'),
									theme: 'small'
								}"
							/>
							<img
								:src="getImgURL('icons', 'small_delete')"
								alt="exclude"
								v-if="hasExcludeRight && canManage(member)"
								@click="excludeMember(member.id)"
								v-tippy="{
									content: $t('clan.members.action.exclude'),
									theme: 'small'
								}"
							/>
							<img
								:src="getImgURL('icons', 'small_mode')"
								:class="['officer-toggle', { 'not-officer': !member.officer }]"
								:alt="member.officer ? $t('clan.members.action.removeOfficer') : $t('clan.members.action.makeOfficer')"
								v-if="viewerIsLeader && !isMemberLeader(member)"
								@click="toggleOfficer(member)"
								v-tippy="{
									content: member.officer
										? $t('clan.members.action.removeOfficer')
										: $t('clan.members.action.makeOfficer'),
									theme: 'small'
								}"
							/>
						</div>
					</td>
				</tr>
			</tbody>
		</table>
		<a class="button" @click="leaveClan()" v-if="selfMember && !selfMember?.user?.leaderOf?.id">
			{{ $t('clan.members.action.leave') }}
		</a>
	</div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';

import { CLAN_MAX_MEMBERS_AMOUNT } from '@dinorpg/core/models/clan/constants.js';
import type { JoinRequestListResponse } from '@dinorpg/core/models/clan/clanJoinRequest.js';
import type { ClanMember } from '@dinorpg/core/models/clan/clanMember.js';
import { ClanMemberRight } from '@dinorpg/core/models/enums/ClanMemberRight.js';
import { ClanService } from '../../services/clan.service.js';
import { userStore } from '../../store/userStore.js';
import { errorHandler } from '../../utils/errorHandler.js';
import { beautifulNumber } from '../../utils/beautifulNumber.js';
import { gameConfigStore } from '../../store/gameConfigStore.js';
import DZButton from '../utils/DZButton.vue';
import DZUser from '../utils/DZUser.vue';

export default defineComponent({
	name: 'ClanMembers',
	components: { DZUser, DZButton },
	data() {
		return {
			clanMembersList: [] as ClanMember[],
			joinRequestsList: [] as JoinRequestListResponse,
			userStore: userStore(),
			hasEditRight: false as boolean,
			hasExcludeRight: false as boolean,
			hasAcceptAndDenyRequestsRight: false as boolean,
			selfMember: undefined as ClanMember | undefined,
			maxMembers: CLAN_MAX_MEMBERS_AMOUNT,
			excludingMember: null as number | null
		};
	},
	computed: {
		hasActiveEvent(): boolean {
			return gameConfigStore().activeEvents.length > 0;
		},
		/** The server only sends these totals during a championship the clan takes part in. */
		hasChampionship(): boolean {
			return this.clanMembersList.some(member => member.championship);
		},
		viewerIsLeader(): boolean {
			return !!this.selfMember && this.isMemberLeader(this.selfMember);
		}
	},
	methods: {
		isMemberLeader(member: ClanMember): boolean {
			return member.user?.leaderOf?.id === +this.$route.params.id;
		},
		/** Nobody manages themselves or the leader, and only the leader manages an officer. */
		canManage(member: ClanMember): boolean {
			if (member.user.id === this.userStore.id || this.isMemberLeader(member)) return false;
			return !member.officer || this.viewerIsLeader;
		},
		async toggleOfficer(member: ClanMember): Promise<void> {
			const res: boolean = await this.$confirm({
				message: this.$t(member.officer ? 'clan.members.officer.confirmRemove' : 'clan.members.officer.confirmMake', {
					name: member.user.name
				}),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-exclamation-triangle'
			});
			if (!res) return;
			try {
				const { officer } = await ClanService.setClanMemberOfficer(
					Number(this.$route.params.id),
					member.id,
					!member.officer
				);
				member.officer = officer;
				this.$toast.open({
					message: this.$t(officer ? 'clan.members.officer.made' : 'clan.members.officer.removed', {
						name: member.user.name
					}),
					type: 'success'
				});
			} catch (err) {
				errorHandler.handle(err, this.$toast);
			}
		},
		moneyLint(quantity: number): string {
			return beautifulNumber(quantity);
		},
		goToMemberEdit(_id: number): void {
			this.$router.push({ name: 'ClanMemberEdit', params: { memberId: _id } });
		},
		getHasRight(right: ClanMemberRight) {
			const member = this.clanMembersList.find(m => m.user.id === this.userStore.id);
			if (!member) {
				return false;
			}
			return (
				member.clan.id === +this.$route.params.id &&
				(member.officer ||
					member.rights.includes(ClanMemberRight[right]) ||
					member.user.leaderOf?.id === +this.$route.params.id)
			);
		},
		dateToString(date: Date | string) {
			return new Date(date).toLocaleString('fr-FR', { timeZone: 'GMT' });
		},
		getLastLoginTooltip(lastLogin: Date | string | null | undefined): string {
			if (!lastLogin) {
				return this.$t('clan.members.stat.last_login_never');
			}
			const loginDate = new Date(lastLogin);
			if (isNaN(loginDate.getTime())) {
				return this.$t('clan.members.stat.last_login_never');
			}
			const now = new Date();
			const msPerDay = 1000 * 60 * 60 * 24;
			const utcNow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
			const utcLogin = Date.UTC(loginDate.getUTCFullYear(), loginDate.getUTCMonth(), loginDate.getUTCDate());
			const diffDays = Math.max(0, Math.floor((utcNow - utcLogin) / msPerDay));

			if (diffDays === 0) {
				return this.$t('clan.members.stat.last_login_today');
			}
			if (diffDays === 1) {
				return this.$t('clan.members.stat.last_login_one_day');
			}
			return this.$t('clan.members.stat.last_login_days', { count: diffDays });
		},
		async getClanMembersList(): Promise<void> {
			try {
				this.clanMembersList = await ClanService.getClanMembersList(Number(this.$route.params.id));
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		async getJoinRequestsList(): Promise<void> {
			try {
				this.joinRequestsList = await ClanService.getJoinRequestslist(Number(this.$route.params.id));
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		async acceptRequest(id: number): Promise<void> {
			if (gameConfigStore().isEventLockActive) {
				this.$toast.open({ message: this.$t('toast.eventLock'), type: 'error' });
				return;
			}
			try {
				const newMember = await ClanService.acceptJoinClanRequest(id);
				this.addClanMember(newMember);
				this.removeRequest(id);
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		async denyRequest(id: number): Promise<void> {
			try {
				await ClanService.denyJoinClanRequest(id);
				this.removeRequest(id);
			} catch (err) {
				errorHandler.handle(err, this.$toast);
				return;
			}
		},
		async excludeMember(id: number): Promise<void> {
			const res: boolean = await this.$confirm({
				message: this.$t('popup.confirm'),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-trash'
			});
			if (res && this.excludingMember !== id) {
				this.excludingMember = id;
				try {
					await ClanService.excludeClanMember(Number(this.$route.params.id), id);
					this.removeMemberFromClan(id);
					// There's a spot available, refresh the join list.
					await this.getJoinRequestsList();
				} catch (err) {
					errorHandler.handle(err, this.$toast);
				} finally {
					this.excludingMember = null;
				}
			}
		},
		async leaveClan() {
			const res: boolean = await this.$confirm({
				message: this.$t('popup.confirm'),
				header: this.$t('popup.attention'),
				acceptLabel: this.$t('popup.accept'),
				rejectLabel: this.$t('popup.reject'),
				icon: 'pi pi-trash'
			});
			if (res) {
				try {
					await ClanService.leaveClanSelf();
					this.userStore.setClanId(null);

					this.$router.push({ name: 'Clan', params: { id: Number(this.$route.params.id) } });
				} catch (err) {
					errorHandler.handle(err, this.$toast);
					return;
				}
			}
		},
		removeMemberFromClan(memberId: number) {
			this.clanMembersList = this.clanMembersList.filter(member => member.id !== memberId);
		},
		removeRequest(requestId: number) {
			this.joinRequestsList = this.joinRequestsList.filter(request => request.id !== requestId);
		},
		addClanMember(member: ClanMember) {
			this.clanMembersList.push(member);
		}
	},
	async mounted(): Promise<void> {
		await this.getClanMembersList();
		this.hasEditRight = this.getHasRight(ClanMemberRight.MEMBER_EDIT);
		this.hasExcludeRight = this.getHasRight(ClanMemberRight.MEMBER_EXCLUDE);
		this.hasAcceptAndDenyRequestsRight = this.getHasRight(ClanMemberRight.MEMBER_ACCEPT_AND_DENY_REQUESTS);
		this.selfMember = this.clanMembersList.find(member => member.user.id === this.userStore.id);
		await this.getJoinRequestsList();
	}
});
</script>

<style lang="scss" scoped>
.wrapper {
	margin: 5px;
	width: auto;
	@media (max-width: 600px) {
		overflow-x: auto;
	}
	.members {
		table-layout: auto;
		th:not(.name) {
			text-align: center;
			letter-spacing: 0;
			padding-inline: 6px;
		}
		td.other {
			padding-inline: 6px;
			white-space: nowrap;
		}
		td.stats {
			text-align: center;
		}
		td.championship span + span {
			margin-left: 8px;
		}
		@media (max-width: 600px) {
			td.championship span {
				display: block;
				& + span {
					margin-left: 0;
				}
			}
		}
		.buttons {
			justify-content: center;
			min-width: 56px;
		}
	}
	table {
		width: 100%;
		table-layout: fixed;
		margin-top: 10px;
		margin-bottom: 5px;
		margin-bottom: 10px;
		border: 2px solid #f3d6b1;
		background-color: #ecbd84;
		border-collapse: separate;
		border-spacing: 1px;
		tr {
			display: table-row;
			th {
				font-size: 8pt;
				letter-spacing: 0pt;
				text-shadow: 1px 1px 0px #356847;
				padding-left: 4px;
				padding-right: 4px;
				height: 41px;
				vertical-align: middle;
				color: #fffdba;
				text-transform: uppercase;
				font-weight: bold;
				letter-spacing: 1pt;
				text-align: left;
				white-space: nowrap;
				border: 1px solid #356847;
				background-color: #c64e36;
				background-image: url('../../assets/background/table_header.webp');
				background-position: left bottom;
				&.name {
					width: 37%;
					min-width: 180px;
				}
			}
			td {
				font-size: 9pt;
				padding-right: 5px;
				padding-top: 1px;
				padding-bottom: 1px;
				color: #710;
				background-color: #f3ca92;
				border: 1px solid #c88f44;
				&.name-column {
					background-image: url('../../assets/background/table_cell.webp');
					background-position: 0px 0px;
					padding-left: 1.2em;
					&:hover {
						color: white;
						border-color: #9a4029;
						cursor: pointer;
					}
					.name-container {
						display: flex;
						align-items: center;
						flex-wrap: wrap;
						gap: 2px 6px;
						overflow-wrap: anywhere;
						.presence {
							flex: none;
							align-self: center;
							width: 8px;
							height: 8px;
							border-radius: 50%;
							background-color: #b9a58a;
							border: 1px solid #8a6f4e;
							&.online {
								background-color: #4fc24a;
								border-color: #2e7d2a;
								box-shadow: 0 0 3px #4fc24a;
							}
						}
						.nickname {
							font-style: italic;
							color: #a07031;
							font-size: 10px;
						}
						.rank {
							font-size: 8pt;
							font-weight: bold;
							font-variant: small-caps;
							color: #9a4029;
							&.officer {
								color: #4a7a2c;
							}
						}
					}
				}
				&.other {
					padding-left: 1em;
					background-image: url('../../assets/background/table_cell.webp');
					background-position: -10px 0px;
					text-align: right;
				}
				&.actions {
					.buttons {
						display: flex;
						flex-wrap: wrap;
						align-items: center;
						gap: 4px;

						img {
							cursor: pointer;
						}
						.officer-toggle.not-officer {
							filter: grayscale(1) opacity(0.6);
							&:hover {
								filter: none;
							}
						}
					}
				}
			}
			&.even {
				td.name {
					background-image: url('../../assets/background/table_cell_even.webp');
					background-position: 0px 0px;
				}
				td.other {
					background-image: url('../../assets/background/table_cell_even.webp');
					background-position: -10px 0px;
				}
			}
		}
	}
}

.requests-container {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: 4px;

	.request-table {
		tr {
			td {
				padding: 4px 8px;
				text-align: center;
				background-image: url('../../assets/background/table_cell_even.webp');
				background-position: -10px 0px;

				&:first-child {
					background-position: 0px 0px;
				}
			}
		}
	}
}
</style>
