/**
 * Letterboxd's markup, rebuilt for tests from a following page and a diary
 * feed fetched on 2026-11-19: the member table and the feed's items keep
 * the shape of the real ones.
 */

export interface MarkupPerson {
	username: string;
	name: string;
}

export interface MarkupEntry {
	/** The number at the end of the guid */
	id: number;
	title: string;
	/** When the entry was logged, as an ISO time */
	loggedAt: string;
	stars?: number;
	/** The review's HTML */
	review?: string;
	spoilers?: boolean;
	/** `null` for a film TMDB does not have; a default when left out */
	tmdbId?: string | null;
	/** A series logged in the diary */
	tmdbShowId?: string;
}

function escapeText(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/'/g, "&#039;");
}

/** The answer of `/<owner>/following/`. */
export function followingPage(owner: string, people: MarkupPerson[]): string {
	const rows = people
		.map(
			({ username, name }) => `<tr>
	<td class="col-member table-person"><div class="person-summary"> <a class="avatar -a40" href="/${username}/" > <img src="https://a.ltrbxd.com/resized/avatar/upload/1/2/3/shard/avtr-0-80-0-80-crop.jpg?v=ab5bb1b41a" alt="${escapeText(name)}" width="40" height="40" /> </a> <h3 class="title-3"> <a href="/${username}/" class="name"> ${escapeText(name)} </a> </h3> <small class="metadata"> <a href="/${username}/followers/" class="_nobr">446&nbsp;followers</a>, <a href="/${username}/following/" class="_nobr">following 224</a> </small> </div></td>
	<td class="col-watched -padding-inline-large table-stats"><a class="has-icon icon-16 icon-watched" href="/${username}/films/">2,205</a></td>
</tr>`,
		)
		.join("\n");
	return `<!DOCTYPE html>
<html lang="en">
<head><title>&lrm;Owner’s friends &bull; Letterboxd</title></head>
<body class="screen-member-child-page following" data-owner="${owner}">
	<h1 class="title-3"><a href="/${owner}/">Owner</a></h1>
	${people.length > 0 ? `<table class="table-base member-table">\n<tbody>\n${rows}\n</tbody>\n</table>` : ""}
</body>
</html>`;
}

function item(creator: string, entry: MarkupEntry): string {
	const kind = entry.review ? "review" : "watch";
	const watchedOn = entry.loggedAt.slice(0, 10);
	const catalog =
		entry.tmdbShowId !== undefined
			? `<tmdb:tvId>${entry.tmdbShowId}</tmdb:tvId>`
			: entry.tmdbId === null
				? ""
				: `<tmdb:movieId>${entry.tmdbId ?? 1000 + entry.id}</tmdb:movieId>`;
	const rating =
		entry.stars === undefined
			? ""
			: `<letterboxd:memberRating>${entry.stars.toFixed(1)}</letterboxd:memberRating>`;
	const body = entry.review
		? `${entry.spoilers ? "<p><em>This review may contain spoilers.</em></p> " : ""}${entry.review}`
		: `<p>Watched on ${watchedOn}.</p>`;
	const pubDate = new Date(entry.loggedAt)
		.toUTCString()
		.replace("GMT", "+0000");
	return `<item> <title>${escapeText(entry.title)}, 2024</title> <link>https://letterboxd.com/member/film/film-${entry.id}/</link> <guid isPermaLink="false">letterboxd-${kind}-${entry.id}</guid> <pubDate>${pubDate}</pubDate> <letterboxd:watchedDate>${watchedOn}</letterboxd:watchedDate> <letterboxd:rewatch>No</letterboxd:rewatch> <letterboxd:filmTitle>${escapeText(entry.title)}</letterboxd:filmTitle> <letterboxd:filmYear>2024</letterboxd:filmYear> ${rating} <letterboxd:memberLike>No</letterboxd:memberLike> ${catalog} <description><![CDATA[ <p><img src="https://a.ltrbxd.com/resized/film-poster/film-${entry.id}-0-600-0-900-crop.jpg?v=27bf7ba446"/></p> ${body} ]]></description> <dc:creator>${escapeText(creator)}</dc:creator> </item>`;
}

/** The answer of `/<member>/rss/`. */
export function diaryFeed(creator: string, entries: MarkupEntry[]): string {
	return `<?xml version='1.0' encoding='utf-8'?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:letterboxd="https://letterboxd.com" xmlns:tmdb="https://themoviedb.org">
	<channel>
		<title>Letterboxd - ${escapeText(creator)}</title>
		<description>Letterboxd - ${escapeText(creator)}</description>
		${entries.map((entry) => item(creator, entry)).join("\n\t\t")}
	</channel>
</rss>`;
}
