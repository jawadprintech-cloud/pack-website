// FAQs typed as plain text in the dashboard editor (components/admin/editor/FaqText.tsx):
//   Question on one line, its answer below, an empty line between pairs.
// Also accepted: "Q:" / "A:" labels, numbered or bulleted questions, and answers over several lines.

export type Faq = { q: string; a: string };

export const FAQ_LIMITS = { count: 100, question: 500, answer: 8000 };

/** The FAQs as the text the editor shows. Stray line breaks inside a question or answer become spaces. */
export const faqsToText = (faqs: Faq[]) => faqs.map((f) => `${clean(f.q)}\n${clean(f.a)}`).join("\n\n");

// "Q:" / "Q3:" labels, "1." / "1)" numbers and bullets are dropped. "Q1." stays: some questions on the site start with it.
const QUESTION_MARK = /^\s*(?:q(?:uestion)?\s*\d*\s*:|\d+\s*[.)]|[-*•▪◦·])\s*/i;
const ANSWER_MARK = /^\s*a(?:nswer)?\s*:\s*/i;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Reads the text back into FAQs, with a message for each problem (empty when everything is fine). */
export function textToFaqs(text: string): { faqs: Faq[]; errors: string[] } {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const groups: string[][] = [];
  if (lines.some((l) => /^\s*q(?:uestion)?\s*\d*\s*:/i.test(l))) {
    // Labelled: every "Q:" line starts a new FAQ, empty lines don't matter.
    for (const l of lines) {
      if (/^\s*q(?:uestion)?\s*\d*\s*:/i.test(l) || !groups.length) groups.push([]);
      if (l.trim()) groups[groups.length - 1].push(l);
    }
  } else {
    let open: string[] = [];
    for (const l of lines) {
      if (l.trim()) open.push(l);
      else if (open.length) { groups.push(open); open = []; }
    }
    if (open.length) groups.push(open);
  }

  const faqs: Faq[] = [];
  const errors: string[] = [];
  const seen = new Map<string, number>();
  groups.filter((g) => g.length).forEach((g, i) => {
    const n = i + 1;
    const q = clean(g[0].replace(QUESTION_MARK, ""));
    const a = clean(g.slice(1).map((l) => l.replace(ANSWER_MARK, "")).join(" "));
    if (!q) errors.push(`Question ${n} is empty.`);
    if (!a) errors.push(`Add an answer for question ${n}${q ? ` (“${q.slice(0, 60)}”)` : ""}.`);
    if (q.length > FAQ_LIMITS.question) errors.push(`Question ${n} is longer than ${FAQ_LIMITS.question} characters.`);
    if (a.length > FAQ_LIMITS.answer) errors.push(`The answer to question ${n} is longer than ${FAQ_LIMITS.answer.toLocaleString("en-US")} characters.`);
    const key = q.toLowerCase();
    if (q && seen.has(key)) errors.push(`Question ${n} repeats question ${seen.get(key)}.`);
    else seen.set(key, n);
    faqs.push({ q, a });
  });
  if (faqs.length > FAQ_LIMITS.count) errors.push(`There are ${faqs.length} FAQs; the limit is ${FAQ_LIMITS.count}.`);
  return { faqs, errors };
}
