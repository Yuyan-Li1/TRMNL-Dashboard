/** One entry of a Friend's Letterboxd diary, as the Collector publishes it. */
export interface FriendEntry {
	/** The feed's guid, e.g. `letterboxd-review-123` */
	id: string;
	/** The Friend's name as Letterboxd shows it */
	friend: string;
	tmdbId: string;
	/** The movie's title as Letterboxd has it */
	title: string;
	/** The release year as Letterboxd has it */
	year?: number;
	/** The day the Friend watched it, `YYYY-MM-DD`; the diary records no time */
	watchedOn: string;
	/** The Friend's rating out of five, in half-star steps */
	stars?: number;
	/** The Friend's review as plain text */
	review?: string;
	/** Set when the review is marked as containing spoilers */
	spoilers?: true;
	/** The feed's own poster */
	imageUrl?: string;
}

/** The value of `home:friends`. */
export interface HomeFriends {
	/** Most recently watched first */
	entries: FriendEntry[];
	/** When the Collector last read Letterboxd */
	readAt: string;
}
