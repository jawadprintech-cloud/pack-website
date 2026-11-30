// Renders article blocks (data/blog-articles/types.ts): blog posts and pages made in the dashboard.
// Styles come from .ip-prose in styles/info-pages.css.
import ExtraBlock, { inline } from "@/components/blocks/ExtraBlock";
import { plainText } from "@/lib/richText";
import type { Article } from "@/data/blog-articles/types";
import GsmCalculator from "./GsmCalculator";

const slug = (s: string) => s.toLowerCase().replace(/<[^>]+>|\*\*/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Articles with few main headings (h2) also list their subheadings (h3) in the table of contents. */
const tocHasH3 = (article: Article) => article.filter((b) => "h2" in b).length <= 3;

/** Id and title per block (undefined if not in the table of contents). Repeated headings get -2, -3… */
function headings(article: Article) {
  const withH3 = tocHasH3(article);
  const seen = new Map<string, number>();
  return article.map((b) => {
    const title = "h2" in b ? b.h2 : withH3 && "h3" in b ? b.h3 : undefined;
    if (title === undefined) return undefined;
    const base = slug(title);
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return { id: n > 1 ? `${base}-${n}` : base, title: plainText(title) };
  });
}

/** Section headings, for the table of contents. */
export function articleToc(article: Article) {
  return headings(article).filter((h) => h !== undefined);
}

const align = (b: { align?: "center" | "right" }) => (b.align ? { textAlign: b.align } : undefined);

export default function ArticleBody({ article }: { article: Article }) {
  const heads = headings(article);
  return (
    <>
      {article.map((b, i) => {
        if ("h2" in b) return <h2 key={i} id={heads[i]?.id} style={align(b)}>{inline(b.h2)}</h2>;
        if ("h3" in b) return <h3 key={i} id={heads[i]?.id} style={align(b)}>{inline(b.h3)}</h3>;
        if ("h4" in b) return <h4 key={i} style={align(b)}>{inline(b.h4)}</h4>;
        if ("p" in b) return <p key={i} style={align(b)}>{inline(b.p)}</p>;
        if ("ul" in b) return <ul key={i}>{b.ul.map((li, j) => <li key={j}>{inline(li)}</li>)}</ul>;
        if ("ol" in b) return <ol key={i}>{b.ol.map((li, j) => <li key={j}>{inline(li)}</li>)}</ol>;
        if ("tip" in b) return <p key={i} className="ip-note">{inline(b.tip)}</p>;
        if ("calc" in b) return <GsmCalculator key={i} />;
        if ("extra" in b) return <ExtraBlock key={i} block={b.extra} />;
        if ("img" in b) {
          const { caption, ...img } = b.img;
          return <figure key={i} className="ba-img"><img {...img} loading="lazy" />{caption && <figcaption className="xb-caption">{caption}</figcaption>}</figure>;
        }
        return (
          <div key={i} className="ip-table-wrap">
            <table className="ip-table">
              <thead>
                <tr>{b.table.head.map((h, j) => <th key={j} scope="col">{inline(h)}</th>)}</tr>
              </thead>
              <tbody>
                {b.table.rows.map((r, j) => (
                  <tr key={j}>{r.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}
