"use client";

// Interactive parts of /mcp-server/ (app/mcp-server/page.tsx). Styles: styles/mcp-server.css (.plmcp).
import { useMemo, useState } from "react";
import { CopyButton } from "@/components/info/AiAgentsParts";
import { Icons } from "@/components/info/InfoParts";

/** A dark box with code in it and a button that copies exactly what is shown. */
export function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="mcp-code">
      <div className="mcp-code-head">
        <span>{title}</span>
        <CopyButton text={code} label={title} icon />
      </div>
      <pre tabIndex={0} aria-label={title}><code>{code}</code></pre>
    </div>
  );
}

export type DirectoryTool = { name: string; category: string; inputs: string; what: string };

/** The tools, with a search box and a category filter. */
export function ToolDirectory({ tools }: { tools: DirectoryTool[] }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const categories = useMemo(() => [...new Set(tools.map((t) => t.category))], [tools]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return tools.filter((t) => (!category || t.category === category) && (!s || `${t.name} ${t.category} ${t.what} ${t.inputs}`.toLowerCase().includes(s)));
  }, [q, category, tools]);

  return (
    <div className="mcp-dir">
      <div className="mcp-filter">
        <label className="mcp-search">
          <Icons.search size={17} />
          <span className="ip-sr">Search tools</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools…" />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Tool category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <p className="mcp-count" aria-live="polite">{shown.length} {shown.length === 1 ? "tool" : "tools"}</p>
      <div className="mcp-table-wrap">
        <table className="mcp-table">
          <thead>
            <tr><th scope="col">Tool</th><th scope="col">What it does and returns</th></tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.name}>
                <th scope="row">
                  <span className="mcp-tool-name">{t.name}</span>
                  <small>{t.category}</small>
                </th>
                <td>
                  <p>{t.what}</p>
                  <details>
                    <summary>Required inputs</summary>
                    <p>{t.inputs}</p>
                  </details>
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={2} className="mcp-empty">No tools match your search.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
