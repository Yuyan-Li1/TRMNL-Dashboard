import { CACHE_KEYS, CACHE_TTL, cacheGet, cacheSet } from "@/lib/cache/redis";
import { trackRead } from "@/lib/health/reads";
import { parseDiaryFeed } from "@/lib/letterboxd/feed";
import type { DiaryEntry } from "@/types/movies";

/**
 * Letterboxd, the Source for movies, read from the owner's public diary
 * feed. Letterboxd's official API is not used.
 */
const FETCH_TIMEOUT_MS = 10_000;
/**
 * The owner's latest diary entries, most recently watched first. Cached for
 * an hour.
 */
export async function getDiaryEntries(): Promise<DiaryEntry[]> {
	const cached = await cacheGet<DiaryEntry[]>(CACHE_KEYS.MOVIES_LETTERBOXD);
	if (cached) {
		return cached;
	}

	return trackRead("letterboxd", async () => {
		const username = process.env.LETTERBOXD_USERNAME;
		if (!username) {
			throw new Error("LETTERBOXD_USERNAME not configured");
		}

		const response = await fetch(
			`https://letterboxd.com/${encodeURIComponent(username)}/rss/`,
			{
				headers: { Accept: "application/rss+xml, application/xml" },
				signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
			},
		);
		if (!response.ok) {
			throw new Error(`Letterboxd feed request failed: ${response.status}`);
		}
		const entries = parseDiaryFeed(await response.text());

		await cacheSet(CACHE_KEYS.MOVIES_LETTERBOXD, entries, CACHE_TTL.MOVIES);
		return entries;
	});
}
