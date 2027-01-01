import type { ThreadsBasic } from '@dinorpg/core/models/messaging/threadBasic.js';
import { defineStore } from 'pinia';

/** The unread badge. Its number comes with the notifications' (`refreshCounters`) or from the list, when it is open. */
export const messagingStore = defineStore('messagingStore', {
	state: () => ({
		unreadThreadsCount: 0
	}),
	getters: {
		hasUnreadMessages: state => state.unreadThreadsCount > 0,
		unreadBadgeLabel: state => {
			if (state.unreadThreadsCount > 9) {
				return '9+';
			}
			return String(state.unreadThreadsCount);
		}
	},
	actions: {
		setUnreadThreadsFromThreads(threads: ThreadsBasic[]) {
			this.unreadThreadsCount = threads.filter(thread => thread.hasUnread).length;
		},
		clearUnreadThreads() {
			this.unreadThreadsCount = 0;
		}
	}
});
