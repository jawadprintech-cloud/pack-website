// Inline formatting used in article, category and extra-block text. Shared by the site and the dashboard editor.
// **bold**, __italic__, [link text](/path/), [link text](https://… "nofollow") for a rel="nofollow" link, a line break is "\n". A backslash shows the next symbol as it is: \* \_ \[ \] \\

export type Inline = string | { t: "strong" | "em"; c: Inline[] } | { t: "a"; href: string; nofollow?: boolean; c: Inline[] } | { t: "br" };

const TOKEN = /\\([\\*_[\]])|\*\*((?:\\[\s\S]|[^\\])+?)\*\*|__((?:\\[\s\S]|[^\\])+?)__|\[((?:\\[\s\S]|[^\]\\])+)\]\(([^)\s]+)( "nofollow")?\)|\n/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const add = (s: string) => {
    if (!s) return;
    if (typeof out[out.length - 1] === "string") out[out.length - 1] += s;
    else out.push(s);
  };
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    add(text.slice(last, m.index));
    if (m[1] !== undefined) add(m[1]);
    else if (m[2] !== undefined) out.push({ t: "strong", c: parseInline(m[2]) });
    else if (m[3] !== undefined) out.push({ t: "em", c: parseInline(m[3]) });
    else if (m[4] !== undefined) out.push({ t: "a", href: m[5], ...(m[6] ? { nofollow: true } : {}), c: parseInline(m[4]) });
    else out.push({ t: "br" });
    last = m.index + m[0].length;
  }
  add(text.slice(last));
  return out;
}

const plain = (nodes: Inline[]): string => nodes.map((n) => (typeof n === "string" ? n : n.t === "br" ? " " : plain(n.c))).join("");
/** The text without its formatting marks. */
export const plainText = (text: string) => plain(parseInline(text));

/** Addresses that are safe to link to. */
export const safeHref = (href: string) => /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)[^\s"<>]*$/i.test(href);

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ /g, "&nbsp;");
const unescapeHtml = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

const toHtml = (nodes: Inline[]): string =>
  nodes
    .map((n) => {
      if (typeof n === "string") return escapeHtml(n);
      if (n.t === "br") return "<br>";
      if (n.t === "a") return `<a href="${escapeHtml(n.href).replace(/"/g, "&quot;")}"${n.nofollow ? ' rel="nofollow"' : ""}>${toHtml(n.c)}</a>`;
      return `<${n.t}>${toHtml(n.c)}</${n.t}>`;
    })
    .join("");
export const mdToHtml = (text: string) => toHtml(parseInline(text));

/** Turns the editor's HTML (only strong, em, a and br) back into the marks above. */
export function htmlToMd(html: string) {
  let h = html;
  for (let before = ""; before !== h; ) {
    before = h;
    h = h.replace(/<(strong|em)><\/\1>|<\/(strong|em)><\2>|<a [^>]*><\/a>/g, "");
  }
  const hrefs: string[] = [];
  return h
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (/^<\/?strong>$/.test(part)) return "**";
      if (/^<\/?em>$/.test(part)) return "__";
      if (/^<br\s*\/?>$/.test(part)) return "\n";
      const a = /^<a href="([^"]*)"/.exec(part);
      if (a) {
        const nofollow = /\srel="[^"]*\bnofollow\b/.test(part) ? ' "nofollow"' : "";
        hrefs.push(unescapeHtml(a[1]).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20") + nofollow);
        return "[";
      }
      if (part === "</a>") return `](${hrefs.pop()})`;
      return unescapeHtml(part).replace(/[\\*_[\]]/g, "\\$&");
    })
    .join("");
}
