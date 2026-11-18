import { getRedis } from "@/lib/cache/redis";
import { type ConsumedSet, consumedKey } from "@/lib/consumed/set";
import { isRecentEntry, withSpoilerRule } from "@/lib/friends/entries";
import { HOME_KEYS } from "@/lib/home/status";
import type { FriendActivity, FriendsData, HomeFriends } from "@/types/friends";
import type { DiaryEntry } from "@/types/movies";
import { prepareForScreen } from "./movies";

/**
 * At most this many entries, the most recently watched, get Catalog data
 * and posters, so a first refresh stays inside the function timeout. The
 * rest are left out: without artwork they could not be the Spotlight.
 */
const MAX_PREPARED = 20;

/**
 * Read the Friends' entries the Collector published and prepare those the
 * screen can show. Letterboxd is read by the home server, never from here:
 * this applies the spoiler rule and adds TMDB's year, director, overview
 * and poster by id. Before the Collector has published anything there are
 * no entries.
 *
 * A movie counts as Consumed for the spoiler rule when it is in the
 * published consumed set or in the diary entries this refresh read, so a
 * movie the owner logged today is not held back until the set catches up.
 * With no consumed set published, only the diary speaks for the owner.
 */
export async function getFriendsData(
	ownerDiary: DiaryEntry[],
): Promise<FriendsData> {
	const errors: string[] = [];
	const now = new Date();
	const redis = getRedis();
	const [published, consumedSet] = await Promise.all([
		redis.get<HomeFriends>(HOME_KEYS.FRIENDS),
		redis.get<ConsumedSet>(consumedKey("movie")),
	]);
	const consumed = new Set([
		...(consumedSet?.ids ?? []),
		...ownerDiary.flatMap((entry) => entry.tmdbId ?? []),
	]);

	const entries: FriendActivity[] = [];
	for (const entry of (published?.entries ?? [])
		.filter((each) => isRecentEntry(each, now))
		.slice(0, MAX_PREPARED)) {
		// The text of a spoiler review the owner may not see is dropped here,
		// before anything is stored for the page
		entries.push(
			await prepareForScreen(withSpoilerRule(entry, consumed), false, errors),
		);
	}
	return { entries, errors, fetchedAt: now.toISOString() };
}
