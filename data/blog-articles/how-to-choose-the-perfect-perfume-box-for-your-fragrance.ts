import type { Article } from "./types";

const article: Article = [
  { p: "Write your introduction here." },
  { h2: "First heading" },
  { p: "Write a paragraph here." },
  { ul: ["First point", "Second point"] },
  { img: { src: "/images/feature-blog.webp", alt: "Describe the image", width: 780, height: 520 } },
  { tip: "Write a tip here." },
];

export default article;
