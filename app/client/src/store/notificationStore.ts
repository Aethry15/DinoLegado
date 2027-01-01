import { defineStore } from 'pinia';

import { type NotificationItem, NotificationService } from '../services/notification.service';
import { messagingStore } from './messagingStore';

export const notificationStore = defineStore('notificationStore', {
	state: () => ({
		/** Only loaded for the open menu. The badge goes by their number, which is asked for on its own. */
		notifications: [] as NotificationItem[],
		notificationCount: 0,
		pollingId: undefined as ReturnType<typeof window.setInterval> | undefined
	}),
	getters: {
		hasNotifications: state => state.notificationCount > 0,
		badgeLabel: state => {
			const count = state.notificationCount;
			if (count > 9) {
				return '9+';
			}
			return String(count);
		}
	},
	actions: {
		setNotifications(notifications: NotificationItem[]): void {
			this.notifications = notifications;
			this.notificationCount = notifications.length;
		},
		async refreshNotifications(): Promise<void> {
			try {
				this.setNotifications(await NotificationService.getNotifications());
			} catch {
				/*
				 * Une erreur réseau temporaire ne doit pas
				 * faire disparaître une pastille existante.
				 */
			}
		},
		/** The numbers of both badges, notifications and messages. Nobody is looking at them in a hidden tab. */
		async refreshCounters(): Promise<void> {
			if (document.hidden) {
				return;
			}
			try {
				const { notifications, unreadThreads } = await NotificationService.getCounters();
				this.notificationCount = notifications;
				messagingStore().unreadThreadsCount = unreadThreads;
			} catch {
				// As above: the badges stay as they were.
			}
		},
		async deleteNotification(id: string): Promise<void> {
			await NotificationService.deleteNotification(id);
			this.setNotifications(this.notifications.filter(notification => notification.id !== id));
		},
		async deleteAllNotifications(): Promise<void> {
			await NotificationService.deleteAllNotifications();
			this.setNotifications([]);
		},
		/** Asks now and every minute. Coming back to the tab starts it again, so it asks once and counts from there. */
		startPolling(): void {
			this.stopPolling();
			void this.refreshCounters();
			this.pollingId = window.setInterval(this.refreshCounters, 60_000);
			document.addEventListener('visibilitychange', this.startPolling);
		},
		stopPolling(): void {
			window.clearInterval(this.pollingId);
			document.removeEventListener('visibilitychange', this.startPolling);
		},
		clear(): void {
			this.setNotifications([]);
			messagingStore().clearUnreadThreads();
		}
	}
});
