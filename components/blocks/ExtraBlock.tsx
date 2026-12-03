// Inline text and the extra blocks (quote, gallery, button…) used in posts, pages, products and categories.
import { Fragment, type ReactNode } from "react";
import type { Extra } from "@/lib/blocks";
import { parseInline, plainText, type Inline } from "@/lib/richText";
import "@/styles/blocks.css";

/** Turns the marks in lib/richText.ts into elements. */
export function inline(text: string, linkClass?: string): ReactNode[] {
  const draw = (nodes: Inline[]): ReactNode[] =>
    nodes.map((n, i) => {
      if (typeof n === "string") return <Fragment key={i}>{n}</Fragment>;
      if (n.t === "br") return <br key={i} />;
      if (n.t === "a") return <a key={i} href={n.href} className={linkClass} rel={n.nofollow ? "nofollow" : undefined}>{draw(n.c)}</a>;
      return n.t === "strong" ? <strong key={i}>{draw(n.c)}</strong> : <em key={i}>{draw(n.c)}</em>;
    });
  return draw(parseInline(text));
}

/** The player address for a YouTube or Vimeo link, or null for a video file. */
export function videoEmbed(url: string) {
  const yt = /^https?:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : null;
}

export default function ExtraBlock({ block: b }: { block: Extra }) {
  switch (b.x) {
    case "tip": return <p className="xb-tip">{inline(b.text)}</p>;
    case "quote": return <blockquote className="xb-quote"><p>{inline(b.text)}</p>{b.cite && <cite>{b.cite}</cite>}</blockquote>;
    case "details": return <details className="xb-details"><summary>{b.summary}</summary><div>{inline(b.text)}</div></details>;
    case "gallery":
      return (
        <div className="xb-gallery" style={{ "--cols": b.columns } as React.CSSProperties}>
          {b.images.map((i, n) => <img key={n} src={i.src} alt={i.alt} loading="lazy" />)}
        </div>
      );
    case "media":
      return (
        <div className={b.right ? "xb-media xb-media-right" : "xb-media"}>
          <img src={b.src} alt={b.alt} loading="lazy" />
          <div>{inline(b.text)}</div>
        </div>
      );
    case "video": {
      const embed = videoEmbed(b.url);
      return (
        <figure className="xb-video">
          {embed ? <iframe src={embed} title={b.caption || "Video"} loading="lazy" allow="fullscreen; picture-in-picture" allowFullScreen /> : <video src={b.url} controls preload="metadata" />}
          {b.caption && <figcaption>{b.caption}</figcaption>}
        </figure>
      );
    }
    case "button":
      return (
        <div className="xb-button" style={{ textAlign: b.align }}>
          <a className={b.outline ? "xb-btn xb-btn-outline" : "xb-btn"} href={b.href} {...(b.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{plainText(b.text)}</a>
        </div>
      );
    case "separator": return <hr className="xb-separator" />;
    case "spacer": return <div aria-hidden="true" style={{ height: b.size }} />;
    case "html": return <div className="xb-html" dangerouslySetInnerHTML={{ __html: b.code }} />;
  }
}
