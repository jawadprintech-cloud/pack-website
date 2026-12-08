// A blog post's short summary for cards, meta descriptions and llms.txt.
// New posts made in the admin start with the placeholder excerpt "Write a short summary here." (lib/admin/site.ts);
// until it is replaced, the article's own Overview text (data/blog-overviews.ts) is used instead.
import { blogOverviews } from "@/data/blog-overviews";
import type { BlogPost } from "@/data/blog-posts";

const PLACEHOLDER = /^\s*write a short summary here\.?\s*$/i;

export function postSummary(p: Pick<BlogPost, "slug" | "excerpt">): string {
  const excerpt = (p.excerpt || "").trim();
  if (excerpt && !PLACEHOLDER.test(excerpt)) return excerpt;
  return (blogOverviews[p.slug] || "").trim() || excerpt;
}

/** The preview text on every blog card (blog list, featured, related, homepage): the article's Overview
 *  (data/blog-overviews.ts), so editing an Overview updates its cards. Cards clamp it to 3 lines in CSS. */
export function postPreview(p: Pick<BlogPost, "slug" | "excerpt">): string {
  return (blogOverviews[p.slug] || "").trim() || postSummary(p);
}
