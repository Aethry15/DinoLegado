import { bioshaNewsFilter } from '../../Biosha/Service/bioshaNews.service.js';
import { clanWarNewsFilter } from '../../Clan/Service/clanWarNews.service.js';
import { prisma } from '../../prisma.js';
import { wandDuelNewsFilter } from '../../WandDuel/Service/wandDuelNews.service.js';
import { clanChampionshipNewsFilter } from './clanChampionshipNews.service.js';
import type { OfficialEventSources } from './officialEventNews.catalog.js';
import { officialEventNewsFilter } from './officialEventNews.service.js';

// Same visibility constraints as listOfficialNews. Acknowledging an alert removes
// the player notification, never the publication receipt. Claim and send atomically.
export function dispatchNewsAlerts(sources: OfficialEventSources) {
	return prisma.$executeRaw`
		WITH sent AS (
			INSERT INTO public.news_alert_delivery (campaign)
			SELECT 'news:' || n.id FROM news n LEFT JOIN "OfficialNews" o ON n.id = o."newsId"
			WHERE n."isPublished" AND n."publishedAt" <= CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
			AND (o."newsId" IS NOT NULL OR ${officialEventNewsFilter(sources)} OR ${clanChampionshipNewsFilter} OR ${bioshaNewsFilter} OR ${wandDuelNewsFilter} OR ${clanWarNewsFilter})
			AND EXISTS (SELECT 1 FROM news_translations t WHERE t."newsId" = n.id)
			AND NOT EXISTS (SELECT 1 FROM public.news_alert_delivery d WHERE d.campaign = 'news:' || n.id)
			ORDER BY n.id
			ON CONFLICT DO NOTHING RETURNING campaign
		)
		INSERT INTO notification (id, "userId", type, content)
		SELECT gen_random_uuid(), u.id, 'newsPublished', jsonb_build_object('campaign', sent.campaign)
		FROM sent CROSS JOIN "User" u`;
}
