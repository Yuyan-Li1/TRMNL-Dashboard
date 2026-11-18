import { FRIEND_ENTRY_DAYS, isRecentEntry } from "@/lib/friends/entries";
import { HOME_KEYS } from "@/lib/home/status";
import { parseDiaryFeed } from "@/lib/letterboxd/feed";
import { DAY_MS } from "@/lib/time";
import type { FriendEntry, HomeFriends } from "@/types/friends";
import type { DiaryEntry } from "@/types/movies";
import { type Database, getMeta, setMeta, transaction } from "../db";
import { everyHours, type Job } from "../jobs";
import type { HomeRedis } from "../redis";
import { parseFollowing } from "./following";

const LETTERBOXD = "https://letterboxd.com";
const FETCH_TIMEOUT_MS = 20_000;
/** Up to 25 feeds are read in a row: one at a time, with a breath between. */
const PAUSE_BETWEEN_FEEDS_MS = 1000;

const READ_AT_KEY = "friends:read-at";

export interface FriendsOptions {
	db: Database;
	/** The owner's Letterboxd profile name, `LETTERBOXD_USERNAME` */
	username: string | undefined;
	/** The body of a page, rejecting when the request fails */
	fetchText?(url: string): Promise<string>;
	pause?(ms: number): Promise<void>;
}

async function fetchText(url: string): Promise<string> {
	const response = await fetch(url, {
		headers: { "User-Agent": "Mozilla/5.0 (compatible; trmnl-collector)" },
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
	});
	if (response.status !== 200) {
		throw new Error(
			`Letterboxd answered ${response.status} for ${new URL(url).pathname}`,
		);
	}
	return response.text();
}

/** A diary entry that is Friend activity: a movie, rated or reviewed. */
interface KeptEntry extends DiaryEntry {
	tmdbId: string;
	loggedAt: string;
}

function isKept(entry: DiaryEntry, now: Date): entry is KeptEntry {
	return (
		entry.tmdbId !== undefined &&
		entry.loggedAt !== undefined &&
		(entry.stars !== undefined || entry.review !== undefined) &&
		isRecentEntry({ loggedAt: entry.loggedAt }, now)
	);
}

/**
 * Read the Friends, who are the people on the owner's public following
 * page, and each Friend's public diary feed, into the record. An entry is
 * kept when it is a movie the Friend rated or reviewed, logged in the last
 * 14 days, whether or not the owner has logged that movie.
 *
 * The read fails, changing nothing, when the following page errors, is not
 * a following page, or had Friends and now has none. When a Friend's feed
 * cannot be read the read fails too, but only that Friend's entries stay as
 * they were: the other Friends' are brought up to date.
 */
export async function readFriends(
	options: FriendsOptions,
	now: Date,
): Promise<void> {
	const { db, username } = options;
	if (!username) {
		throw new Error("LETTERBOXD_USERNAME is not set");
	}
	const get = options.fetchText ?? fetchText;
	const pause =
		options.pause ??
		((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));

	const friends = parseFollowing(
		await get(`${LETTERBOXD}/${encodeURIComponent(username)}/following/`),
	);
	const { known } = db
		.prepare("SELECT COUNT(*) AS known FROM friends")
		.get() as { known: number };
	if (friends.length === 0 && known > 0) {
		throw new Error("Letterboxd following page had Friends and now has none");
	}

	const read = new Map<string, KeptEntry[]>();
	const failed: string[] = [];
	for (const [index, friend] of friends.entries()) {
		if (index > 0) {
			await pause(PAUSE_BETWEEN_FEEDS_MS);
		}
		try {
			const feed = await get(`${LETTERBOXD}/${friend.username}/rss/`);
			read.set(
				friend.username,
				parseDiaryFeed(feed).filter((entry) => isKept(entry, now)),
			);
		} catch (error) {
			console.warn(`Letterboxd feed of ${friend.username} failed:`, error);
			failed.push(`${friend.username} (${error})`);
		}
	}

	transaction(db, () => {
		// Whoever is no longer followed goes, entries and all
		db.exec("DELETE FROM friends");
		const addFriend = db.prepare(
			"INSERT INTO friends (username, name, position) VALUES (?, ?, ?)",
		);
		for (const [position, friend] of friends.entries()) {
			addFriend.run(friend.username, friend.name, position);
		}
		db.exec(
			"DELETE FROM friend_entries WHERE username NOT IN (SELECT username FROM friends)",
		);
		// Housekeeping, a day wide of the window: what is published is
		// judged by the owner's calendar, in homeFriends()
		db.prepare("DELETE FROM friend_entries WHERE logged_at < ?").run(
			new Date(now.getTime() - (FRIEND_ENTRY_DAYS + 1) * DAY_MS).toISOString(),
		);
		// A feed that was read replaces what was kept of it, so an entry the
		// Friend edited or deleted follows
		const addEntry = db.prepare(
			`INSERT OR REPLACE INTO friend_entries (id, username, tmdb_id, title,
			 year, logged_at, stars, review, spoilers, image_url, position)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		);
		const clearEntries = db.prepare(
			"DELETE FROM friend_entries WHERE username = ?",
		);
		for (const [friend, entries] of read) {
			clearEntries.run(friend);
			for (const [position, entry] of entries.entries()) {
				addEntry.run(
					entry.id,
					friend,
					entry.tmdbId,
					entry.title,
					entry.year ?? null,
					entry.loggedAt,
					entry.stars ?? null,
					entry.review ?? null,
					entry.spoilers ? 1 : 0,
					entry.imageUrl ?? null,
					position,
				);
			}
		}
		setMeta(db, READ_AT_KEY, now.toISOString());
	});

	if (failed.length > 0) {
		throw new Error(`Letterboxd feeds not read: ${failed.join("; ")}`);
	}
}

interface EntryRow {
	id: string;
	name: string;
	tmdb_id: string;
	title: string;
	year: number | null;
	logged_at: string;
	stars: number | null;
	review: string | null;
	spoilers: number;
	image_url: string | null;
}

function toFriendEntry(row: EntryRow): FriendEntry {
	const entry: FriendEntry = {
		id: row.id,
		friend: row.name,
		tmdbId: row.tmdb_id,
		title: row.title,
		loggedAt: row.logged_at,
	};
	if (row.year !== null) entry.year = row.year;
	if (row.stars !== null) entry.stars = row.stars;
	if (row.review) entry.review = row.review;
	if (row.spoilers) entry.spoilers = true;
	if (row.image_url) entry.imageUrl = row.image_url;
	return entry;
}

/**
 * What the Collector publishes of the Friends: their entries of the last 14
 * days, most recently logged first. Null until Letterboxd has been read
 * once.
 */
export function homeFriends(db: Database, now: Date): HomeFriends | null {
	const readAt = getMeta(db, READ_AT_KEY);
	if (!readAt) {
		return null;
	}
	const rows = db
		.prepare(
			`SELECT friend_entries.*, friends.name FROM friend_entries
			 JOIN friends USING (username)
			 ORDER BY logged_at DESC, friends.position, friend_entries.position`,
		)
		.all() as unknown as EntryRow[];
	return {
		entries: rows
			.map(toFriendEntry)
			.filter((entry) => isRecentEntry(entry, now)),
		readAt,
	};
}

/** Rewrite `home:friends` from the record. */
export async function publishFriends(
	db: Database,
	redis: HomeRedis,
	now: Date,
): Promise<void> {
	const friends = homeFriends(db, now);
	if (friends) {
		await redis.set(HOME_KEYS.FRIENDS, friends);
	}
}

/** The read of the Friends' diaries, every 6 hours from the home connection. */
export function friendsJob(options: FriendsOptions): Job {
	return {
		name: "friends",
		isDue: everyHours(6),
		run: (now) => readFriends(options, now),
	};
}
