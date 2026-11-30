// Content blocks for blog posts (app/blog/[slug]/page.tsx), pages made in the dashboard and edited category pages.
// Text is based on the matching posts on https://packlegacy.com/blog/, mostly rewritten. Inline images (img) live in public/pages/blog/.
// Inline markup in any string: see lib/richText.ts (**bold**, __italic__ and [link text](/path/)).
import type { Align, Extra } from "@/lib/blocks";

type Content =
  | { h2: string; align?: Align }
  | { h3: string; align?: Align }
  | { h4: string; align?: Align }
  | { p: string; align?: Align }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { head: string[]; rows: string[][] } }
  | { tip: string }
  | { calc: "gsm" }
  | { img: { src: string; alt: string; width: number; height: number; caption?: string } }
  | { extra: Extra };

/** `start` is only used on category pages: it begins a new section without a heading. */
export type ArticleBlock = Content & { start?: boolean };

export type Article = ArticleBlock[];
