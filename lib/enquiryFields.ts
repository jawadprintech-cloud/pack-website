// Every field on the site's forms, in the order customers see them. Forms only send the fields that were filled in
// (and browsers leave out unselected choices), so this is how the dashboard knows which ones were left blank.
// When a field is added to a form, add it here too.

/** Field names as they are worded on the forms. */
export const FIELD_LABELS: Record<string, string> = {
  name: "Full name", email: "Email address", phone: "Phone number", company: "Company", address: "Shipping address",
  design: "Design option", material: "Material options", quantity: "Quantity", finish: "Special finishes",
  length: "Length", width: "Width", height: "Height", unit: "Unit", notes: "Project details / special instructions",
  artwork: "Artwork", dieline: "Dieline", message: "Message", rating: "Overall rating", review: "Review",
  sample_type: "Sample kit", source: "How they found us", referral: "How they found us",
};
export const fieldLabel = (key: string) => FIELD_LABELS[key] || key.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const SPECS = ["material", "quantity", "finish", "length", "width", "height", "unit", "notes"];
const FORMS: Record<string, string[]> = {
  contact: ["name", "email", "phone", "company", "message"],
  dieline: ["email", "dieline", "message"],
  review: ["rating", "review", "name", "email"],
  "sample-kit": ["sample_type", "name", "email", "phone", "address", "message"],
};
/** These pages' quote form (QuoteBox) has no design or artwork choice; every other full quote form does. */
const NO_ARTWORK = ["/", "/about-us/"];
/** QuoteBox with the artwork upload, but still no design choice. */
const ARTWORK_ONLY = ["/get-a-quote/"];

/** The saved fields by name. Two forms call the project details "details" and the others call them "notes". */
export function fieldValues(fields: [string, string][]) {
  const values = new Map(fields.filter(([k]) => k !== "page" && k !== "form"));
  const details = values.get("details");
  if (details !== undefined) {
    values.delete("details");
    const notes = values.get("notes");
    values.set("notes", notes && notes !== details ? `${notes}\n\n${details}` : details);
  }
  // Some forms send "in" and others "inches".
  if (values.get("unit") === "in") values.set("unit", "inches");
  return values;
}

/** All the fields of the form this came from, including blank ones (""), then anything extra that was sent. */
export function allFields(e: { form: string; page: string; fields: [string, string][]; file: unknown }) {
  const values = fieldValues(e.fields);
  let keys = FORMS[e.form] || [];
  if (e.form === "quote") {
    keys = ["name", "email", "phone"];
    // Short quote forms only ask for contact details. Full ones always send at least the unit.
    if (SPECS.some((k) => values.has(k)) || values.has("design")) {
      keys = [...keys, ...SPECS];
      if (ARTWORK_ONLY.includes(e.page)) keys = [...keys, "artwork"];
      else if (!NO_ARTWORK.includes(e.page)) keys = ["design", ...keys, "artwork"];
    }
  }
  if (e.file && !keys.includes("artwork")) keys = [...keys, "artwork"];
  return [...keys, ...[...values.keys()].filter((k) => !keys.includes(k))].map((key) => ({ key, label: fieldLabel(key), value: values.get(key) ?? "" }));
}

/** Spreadsheet columns that are always there, after the contact details. */
export const COLUMNS = ["company", "address", "design", ...SPECS, "dieline", "sample_type", "message", "rating", "review"];
