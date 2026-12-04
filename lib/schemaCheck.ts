// Custom JSON-LD saved per page in the dashboard's SEO screen (data/seo-overrides.json "schema"). Shared by the
// dashboard (live check while typing), its save (lib/admin/site.ts) and the site (lib/schema.tsx JsonLd merges it).

type Json = Record<string, unknown>;

export const SCHEMA_MAX = 20_000;
const MAX_DEPTH = 32;

const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
const depth = (v: unknown): number => (v && typeof v === "object" ? 1 + Math.max(0, ...Object.values(v as object).map(depth)) : 0);
const contextOk = (c: unknown) => typeof c === "string" && /^https?:\/\/schema\.org\/?$/.test(c);

/** The nodes in the text: one object, an array of objects, or an object with an @graph list. */
function nodesOf(data: unknown): { nodes: Json[]; context: unknown } {
  if (Array.isArray(data)) {
    const nodes = data.filter(isObject);
    return { nodes, context: nodes[0]?.["@context"] };
  }
  if (isObject(data) && Array.isArray(data["@graph"])) return { nodes: (data["@graph"] as unknown[]).filter(isObject), context: data["@context"] };
  return { nodes: isObject(data) ? [data] : [], context: isObject(data) ? data["@context"] : undefined };
}

/** Why the text can't be used, or null when it's fine. Empty text is fine: the page uses its generated schema. */
export function schemaError(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if (t.length > SCHEMA_MAX) return `The schema is too long (${t.length.toLocaleString("en-US")} characters, the limit is ${SCHEMA_MAX.toLocaleString("en-US")}).`;
  if (/<\/?script/i.test(t)) return "Leave out the <script> tags: paste only the JSON.";
  let data: unknown;
  try { data = JSON.parse(t); } catch (e) { return `This is not valid JSON: ${e instanceof Error ? e.message : "check commas, quotes and brackets"}.`; }
  if (Array.isArray(data) ? data.some((d) => !isObject(d)) : !isObject(data)) return "The schema must be a JSON object, or a list of objects.";
  if (depth(data) > MAX_DEPTH) return `The schema is nested too deeply (more than ${MAX_DEPTH} levels).`;
  const { nodes } = nodesOf(data);
  if (!nodes.length) return "The schema has no items.";
  const withContext = Array.isArray(data) ? nodes : [data as Json];
  if (withContext.some((n) => !contextOk(n["@context"]))) return "Set \"@context\" to \"https://schema.org\".";
  const untyped = nodes.findIndex((n) => !n["@type"]);
  if (untyped >= 0) return nodes.length === 1 ? "Add an \"@type\", e.g. \"Product\" or \"FAQPage\"." : `Item ${untyped + 1} has no "@type".`;
  return null;
}

/** The saved schema as separate nodes, each with its own @context. Broken text gives none, so a page never breaks. */
export function schemaNodes(text: string | undefined): Json[] {
  if (!text || schemaError(text)) return [];
  const { nodes, context } = nodesOf(JSON.parse(text));
  return nodes.map((n) => ({ "@context": n["@context"] ?? context ?? "https://schema.org", ...n }));
}

// A saved node of one of these types replaces the page's generated node of the same type; other types are added.
const MAIN_TYPES = new Set(["Product", "WebPage", "AboutPage", "ContactPage", "CollectionPage", "FAQPage", "Organization", "LocalBusiness", "WebSite", "BreadcrumbList", "Article", "BlogPosting", "NewsArticle", "AggregateRating", "Service", "HowTo"]);
const typesOf = (n: Json) => [n["@type"]].flat().filter((t): t is string => typeof t === "string");
const mainType = (n: Json) => typesOf(n).find((t) => MAIN_TYPES.has(t));

/**
 * The generated schema with the saved nodes merged in: a saved node with the same @id, or the same main type, updates
 * that generated node (its fields win); any other saved node is added.
 */
export function mergeSchema(generated: Json[], saved: Json[]): Json[] {
  const out = generated.map((n) => ({ ...n }));
  for (const node of saved) {
    const id = node["@id"], type = mainType(node);
    const i = out.findIndex((g) => (id ? g["@id"] === id : !!type && mainType(g) === type));
    if (i >= 0) out[i] = { ...out[i], ...node };
    else out.push(node);
  }
  return out;
}
