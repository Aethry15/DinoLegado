import { NotificationType } from '@dinorpg/core/models/notif/notifType.js';

import { api } from '../utils/http';

export interface NotificationItem {
	id: string;
	userId: string;
	type: NotificationType;
	content?: any;
}

export interface NotificationCounters {
	notifications: number;
	unreadThreads: number;
}

export const NotificationService = {
	getCounters(): Promise<NotificationCounters> {
		return api.get<NotificationCounters>('/notifications/counters', {
			silent: true
		});
	},
	getNotifications(): Promise<NotificationItem[]> {
		return api.get<NotificationItem[]>('/notifications/', {
			silent: true
		});
	},
	deleteNotification(id: string): Promise<{ message: string }> {
		return api.delete<{ message: string }>(`/notifications/${id}`);
	},
	deleteAllNotifications(): Promise<{ message: string }> {
		return api.delete<{ message: string }>('/notifications/');
	}
};
