import { decodeEntities } from "@/lib/html";

/** Someone the owner follows on Letterboxd. */
export interface Followed {
	/** The name in the member's addresses: `letterboxd.com/<username>/` */
	username: string;
	/** The name Letterboxd shows */
	name: string;
}

/**
 * The people on a member's public following page, in the page's order. The
 * page shows 25; the ones after it are not served without a browser.
 */
export function parseFollowing(html: string): Followed[] {
	// A bot challenge or an error page is not a following page
	if (
		!/<body[^>]*\sclass="[^"]*\bfollowing\b[^"]*"[^>]*\sdata-owner=/.test(html)
	) {
		throw new Error(
			"Letterboxd answered with a page that is not a following page",
		);
	}
	const people = new Map<string, Followed>();
	for (const [, username, name] of html.matchAll(
		/<a\s+href="\/([^"/]+)\/"\s+class="name"[^>]*>([\s\S]*?)<\/a>/g,
	)) {
		people.set(username, {
			username,
			name: decodeEntities(name).replace(/\s+/g, " ").trim() || username,
		});
	}
	return [...people.values()];
}
