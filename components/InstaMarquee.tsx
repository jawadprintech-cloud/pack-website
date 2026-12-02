// Instagram photo strip used on the homepage and Custom Boxes page.
// Photos are sharp and scroll slowly from right to left. Hovering pauses the strip and shows a soft blur,
// a green tint and the Instagram logo with "View on Instagram" over that photo.
// The list is drawn twice so the loop is seamless; the copy is hidden from screen readers and keyboard.
// Styles: styles/insta-marquee.css (loaded in app/layout.tsx).
import { photoAlt } from "@/lib/imageAlt";
const INSTAGRAM = "https://www.instagram.com/pack_legacy/";

export default function InstaMarquee({ images }: { images: string[] }) {
  // Repeat short lists so one copy is always wider than the screen.
  const set = images.length < 8 ? [...images, ...images] : images;
  return (
    <div className="insta-marquee" style={{ "--insta-count": set.length } as React.CSSProperties}>
      <div className="insta-track">
        {[0, 1].map((copy) => (
          <ul className="insta-set" key={copy} aria-hidden={copy === 1 || undefined}>
            {set.map((src, i) => (
              <li key={`${src}-${i}`}>
                <a href={INSTAGRAM} rel="nofollow" aria-label="View on Instagram" tabIndex={copy === 1 ? -1 : undefined}>
                  <img src={src} alt={copy === 1 ? "" : photoAlt(src, "Custom packaging by Pack Legacy")} width={400} height={400} loading="lazy" />
                  <span className="insta-hover" aria-hidden="true">
                    <span className="insta-logo" />
                    <span className="insta-label">View on Instagram</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
