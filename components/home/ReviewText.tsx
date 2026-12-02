"use client";
// Review quote for the "What Clients Say About Us" cards. Long reviews show a short excerpt with a "Read more" button
// so every card stays about the same height; the button expands the full text in place.
import { useState } from "react";

const LIMIT = 160; // reviews longer than this are shortened
const EXCERPT = 130; // the excerpt is cut at the last word break before this many characters

export default function ReviewText({ text, inert }: { text: string; inert?: boolean }) {
  const [open, setOpen] = useState(false);
  if (text.length <= LIMIT) return <blockquote>“{text}”</blockquote>;

  const cut = text.lastIndexOf(" ", EXCERPT);
  const excerpt = text.slice(0, cut > 0 ? cut : EXCERPT).replace(/[\s,.;:–—-]+$/, "");

  return (
    <blockquote>
      “{open ? `${text}”` : `${excerpt}…”`}{" "}
      <button
        type="button"
        className="h-review-more"
        aria-expanded={open}
        tabIndex={inert ? -1 : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "Read less" : "Read more"}
      </button>
    </blockquote>
  );
}
