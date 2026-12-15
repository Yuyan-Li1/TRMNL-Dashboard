/** One logged watch of a movie in a Letterboxd diary: the owner's, or a Friend's. */
export interface DiaryEntry {
	/** The feed's guid, e.g. `letterboxd-watch-123` or `letterboxd-review-123` */
	id: string;
	title: string;
	/** The release year as Letterboxd has it */
	year?: number;
	/** The day it was watched, `YYYY-MM-DD`; the diary records no time */
	watchedOn: string;
	/** When the entry was logged, where the feed says: an ISO time */
	loggedAt?: string;
	rewatch: boolean;
	/** The diarist's rating out of five, in half-star steps */
	stars?: number;
	/** The review as plain text */
	review?: string;
	/** Set when the review is marked as containing spoilers */
	spoilers?: true;
	/** Absent when the entry is not a movie on TMDB */
	tmdbId?: string;
	/** TMDB's id for a series logged in the diary, which is not a movie */
	tmdbShowId?: string;
	/** The feed's own poster */
	imageUrl?: string;
}

/** A diary entry with what the Catalog and the poster pipeline added. */
export interface Movie extends DiaryEntry {
	/** The Catalog's release year */
	releaseYear?: number;
	director?: string;
	/** The Catalog description (TMDB overview) */
	overview?: string;
	/** The Catalog's public rating, converted to five stars */
	publicRating?: number;
	/** Source URL of the artwork with a stored Spotlight poster */
	posterUrl?: string;
	/** Source URL of the artwork with a stored thumbnail */
	thumbnailUrl?: string;
}

export interface MoviesData {
	/** Most recently watched first */
	movies: Movie[];
	errors: string[];
	fetchedAt: string;
}
