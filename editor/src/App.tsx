import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { effectiveTemplate, resolveStyles, type ResolvedCatalog } from "../shared/catalog";
import { buildDieline, mirrorDieline, type Dieline } from "../shared/dieline";
import { applySurfaceView, relativeTo, surfaceView, uid, type Design, type DesignElement, type Side } from "../shared/design";
import { validateDims } from "../shared/validate";
import { DielineEditor, type Guides, type Tool } from "./editor/DielineEditor";
import { adminApi, api, DEMO } from "./lib/api";
import { importOldDrafts } from "./lib/handoff";
import { ensureFont, registerFonts } from "./lib/fonts";
import { ImageCache } from "./lib/images";
import { StudioContext, type Studio } from "./panels/context";
import { SizePanel, StylePanel } from "./panels/BoxPanels";
import { ReviewPanel } from "./panels/ReviewPanel";
import { ArtworkPanel, ColorsPanel, FinishesPanel, QrPanel, TextPanel } from "./panels/DesignPanels";
import { ElementsPanel, LayersPanel } from "./panels/ToolPanels";
import { Inspector } from "./panels/Inspector";
import type { BoxPreviewHandle } from "./preview/BoxPreview";
import { dielineSvg, saveDesignPdf } from "./render/exports";
import type { RenderSources } from "./render/renderDesign";
import { defaultPanel, makeImage, newDesign } from "./state/factory";
import { namedFile, uploadArtwork } from "./lib/uploadArtwork";
import { useHistory } from "./state/history";
import { QuoteDialog } from "./quote/QuoteDialog";
import { OpenDialog } from "./components/OpenDialog";
import { HelpDialog } from "./components/HelpDialog";
import { ContactDialog } from "./components/ContactDialog";

const BoxPreview = lazy(() => import("./preview/BoxPreview").then((m) => ({ default: m.BoxPreview })));

type Tab = "style" | "size" | "artwork" | "text" | "elements" | "qr" | "colors" | "finishes" | "layers" | "review" | "item";
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "style", label: "Style", icon: "M4 8l8-4 8 4-8 4-8-4zm0 0v8l8 4 8-4V8M12 12v8" },
  { id: "size", label: "Size & Material", icon: "M4 20L20 4M4 20h6M4 20v-6M20 4h-6M20 4v6" },
  { id: "artwork", label: "Upload", icon: "M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" },
  { id: "text", label: "Text", icon: "M5 6V4h14v2M12 4v16m-3 0h6" },
  { id: "elements", label: "Elements", icon: "M3 3h8v8H3zM17 3l4 7h-8zM7 21a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM14 14h7v7h-7z" },
  { id: "qr", label: "QR", icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" },
  { id: "colors", label: "Colors", icon: "M12 3a9 9 0 100 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 1.8-1.5H17a4 4 0 004-4c0-4.4-4-8.5-9-8.5zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01" },
  { id: "finishes", label: "Finishes", icon: "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z" },
  { id: "layers", label: "Layers", icon: "M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" },
  { id: "review", label: "Review", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 14l2 2 4-4" },
];

const DRAFT_KEY = "bb-draft-v1";
const LAYOUT_KEY = "bb-layout";
const RIGHT_W_KEY = "bb-right-width";
type Layout = "dieline" | "split" | "3d";
const readPref = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const writePref = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

interface Toast {
  id: number;
  msg: string;
  kind: "info" | "error" | "success";
}

export function App() {
  const [catalog, setCatalog] = useState<ResolvedCatalog | null>(null);
  const [boot, setBoot] = useState<{ design: Design; projectId: string | null; readOnly: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [cat] = await Promise.all([api.catalog(), importOldDrafts()]);
        registerFonts(cat.fonts);
        const params = new URLSearchParams(location.search);
        const pid = params.get("project");
        const qid = params.get("quote");
        let design: Design | null = null;
        let projectId: string | null = null;
        let readOnly: string | null = null;
        if (qid) {
          const q = await adminApi.quote(qid);
          design = q.design;
          readOnly = q.reference;
        } else if (pid) {
          const p = await api.loadProject(pid);
          design = p.design;
          projectId = p.id;
        } else {
          try {
            const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
            if (draft?.design?.version === 1) {
              design = draft.design;
              projectId = draft.projectId ?? null;
            }
          } catch {
            /* ignore */
          }
        }
        if (design && !cat.templates.some((t) => t.id === design!.styleId)) design = null;
        setCatalog(cat);
        setBoot({ design: design ?? newDesign(cat), projectId, readOnly });
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="boot">
        <h1>We couldn't open Pack Legacy</h1>
        <p>{error}</p>
        <button className="btn primary" onClick={() => location.assign(location.pathname)}>Start a new design</button>
      </div>
    );
  }
  if (!catalog || !boot) {
    return (
      <div className="boot">
        <span className="spinner big" />
        <p>Loading Pack Legacy…</p>
      </div>
    );
  }
  return <Studio catalog={catalog} initial={boot.design} initialProjectId={boot.projectId} readOnlyRef={boot.readOnly} />;
}

function Studio({ catalog, initial, initialProjectId, readOnlyRef }: { catalog: ResolvedCatalog; initial: Design; initialProjectId: string | null; readOnlyRef: string | null }) {
  const h = useHistory<Design>(initial);
  const full = h.value;
  /** Which face of the board is being designed. */
  const [side, setSideState] = useState<Side>("outside");
  const design = useMemo(() => surfaceView(full, side), [full, side]);
  const clipboard = useRef<DesignElement[] | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const readOnly = !!readOnlyRef;
  const [tab, setTab] = useState<Tab>("style");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"design" | "3d">("design");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** All selected ids when several items are selected (the first is `selectedId`); empty otherwise. */
  const [multi, setMulti] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>("hand");
  const [cleanPreview, setCleanPreview] = useState(false);
  const [activePanelId, setActivePanelId] = useState<string | null>(null);
  const [guides, setGuides] = useState<Guides>({ cut: true, fold: true, bleed: true, safe: true, labels: true });
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [projectId, setProjectId] = useState<string | null>(initialProjectId);
  const [savedDesign, setSavedDesign] = useState<Design | null>(initialProjectId ? initial : null);
  const setSide = useCallback((s: Side) => {
    setSideState(s);
    setSelectedId(null);
  }, []);
  const [saving, setSaving] = useState(false);
  /** Desktop workspace: dieline only, dieline + 3D side by side, or 3D only. */
  const [layout, setLayoutState] = useState<Layout>(() => {
    const v = readPref(LAYOUT_KEY);
    return v === "dieline" || v === "3d" ? v : "split";
  });
  const setLayout = (l: Layout) => {
    setLayoutState(l);
    writePref(LAYOUT_KEY, l);
  };
  /** Width of the 3D column in split view (px), set by dragging the divider. */
  const [rightW, setRightW] = useState<number | null>(() => Number(readPref(RIGHT_W_KEY)) || null);
  const [draftState, setDraftState] = useState<"saved" | "pending" | "error">("saved");
  const [openDialog, setOpenDialog] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const previewRef = useRef<BoxPreviewHandle>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const images = useMemo(() => new ImageCache(), []);
  useEffect(() => images.subscribe(() => setVersion((v) => v + 1)), [images]);
  const sources: RenderSources = useMemo(() => ({ image: (el) => images.get(el.assetId) }), [images]);

  const toast = useCallback((msg: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3200);
  }, []);

  // ------------------------------------------------------------- derived
  const styles = useMemo(() => resolveStyles(catalog, true).filter((st) => st.config.enabled || st.template.id === design.styleId), [catalog, design.styleId]);
  const style = styles.find((st) => st.template.id === design.styleId) ?? styles[0];
  const lastGood = useRef<Dieline | null>(null);
  const dieline = useMemo(() => {
    const v = validateDims(effectiveTemplate(style), design.dims, catalog.settings);
    if (v.ok && v.dieline) return (lastGood.current = v.dieline);
    if (lastGood.current?.templateId === style.template.id) return lastGood.current;
    const t = style.template;
    return (lastGood.current = buildDieline(t, Object.fromEntries(t.dimensions.map((d) => [d.key, d.default])), { bleed: catalog.settings.bleedMm, safe: catalog.settings.safeMm }));
  }, [style, design.dims, catalog.settings]);

  /** The dieline as seen from the face being edited (the interior is the mirror image). */
  const viewDieline = useMemo(() => (side === "inside" ? mirrorDieline(dieline) : dieline), [dieline, side]);
  const activePanel = (activePanelId && viewDieline.byId[activePanelId]) || defaultPanel(viewDieline);
  const selected = design.elements.find((e) => e.id === selectedId) ?? null;
  /** Every selected item on this face: one, several, or none. */
  const selIds = useMemo(() => {
    const ids = multi.length > 1 && selectedId && multi.includes(selectedId) ? multi : selectedId ? [selectedId] : [];
    return ids.filter((id) => design.elements.some((e) => e.id === id));
  }, [multi, selectedId, design.elements]);
  // Any single-item selection change (click, delete, undo, face switch…) ends a multi-selection.
  useEffect(() => {
    if (multi.length && (!selectedId || !multi.includes(selectedId))) setMulti([]);
  }, [selectedId, multi]);

  // Fonts: make sure every face in use is loaded, then repaint.
  useEffect(() => {
    for (const el of [...full.elements, ...(full.inside?.elements ?? [])]) {
      if (el.type === "text") ensureFont(el.fontFamily, el.bold, el.italic, () => setVersion((v) => v + 1));
    }
  }, [full.elements, full.inside]);

  /**
   * Every tool edits the active face through this: it receives the face's view of the design
   * and its result is written back to the right place in the full design.
   */
  const update = useCallback(
    (fn: (d: Design) => Design, mergeKey?: string) => {
      if (readOnly) return;
      h.update((d) => {
        const view = surfaceView(d, side);
        const next = applySurfaceView(d, side, fn(view));
        if (next.styleId === d.styleId) return next;
        // Style changed: move the other face's items off panels the new style doesn't have.
        const tpl = catalog.templates.find((t) => t.id === next.styleId);
        if (!tpl) return next;
        const ids = new Set(tpl.panels.map((p) => p.id));
        const fallback = tpl.panels.find((p) => p.face === "front")?.id ?? tpl.panels[0].id;
        const fix = (els: DesignElement[]) => els.map((e) => (ids.has(e.panelId) ? e : { ...e, panelId: fallback, x: 0, y: 0 }));
        if (side === "outside" && next.inside) return { ...next, inside: { ...next.inside, elements: fix(next.inside.elements) } };
        if (side === "inside") return { ...next, elements: fix(next.elements) };
        return next;
      }, mergeKey);
    },
    [h, readOnly, side, catalog.templates],
  );

  // Local draft so a refresh never loses work.
  useEffect(() => {
    if (readOnly) return;
    setDraftState("pending");
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ design: full, projectId }));
        setDraftState("saved");
      } catch {
        /* storage full or blocked */
        setDraftState("error");
      }
    }, 600);
    return () => clearTimeout(t);
  }, [full, projectId, readOnly]);

  const dirty = savedDesign !== full;
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty && projectId) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, projectId]);

  // ------------------------------------------------------------- save
  const saveProject = useCallback(async (): Promise<string | undefined> => {
    if (readOnly) return undefined;
    setSaving(true);
    try {
      const snapshot = full;
      let id = projectId;
      if (id) await api.saveProject(id, snapshot);
      else {
        id = (await api.createProject(snapshot)).id;
        setProjectId(id);
        const url = new URL(location.href);
        url.searchParams.set("project", id);
        history.replaceState(null, "", url);
      }
      setSavedDesign(snapshot);
      return id;
    } finally {
      setSaving(false);
    }
  }, [full, projectId, readOnly]);

  const onSave = async () => {
    try {
      const first = !projectId;
      await saveProject();
      if (first) setShareOpen(true);
      else toast("Design saved", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const newProject = () => {
    // Browser dialogs are unavailable in the embedded demo.
    if (!DEMO && !confirm("Start a new design? Your current design stays available from its saved link.")) return;
    const url = new URL(location.href);
    url.searchParams.delete("project");
    history.replaceState(null, "", url);
    setProjectId(null);
    setSavedDesign(null);
    h.reset(newDesign(catalog, design.styleId));
    setSelectedId(null);
    setSideState("outside");
    setTab("style");
  };

  const saveFile = (blob: Blob, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    // The embedded online preview blocks downloads; the full version saves normally.
    if (DEMO) toast("If no file appears, this preview window blocks downloads. Downloads work in the full version.", "info");
  };

  const downloadDieline = () => {
    const svg = dielineSvg(dieline, full, catalog);
    saveFile(new Blob([svg], { type: "image/svg+xml" }), `${style.template.id}-dieline.svg`);
  };

  const downloadPdf = async () => {
    if (import.meta.env.VITE_SHARE) {
      toast("Save to PDF works when the builder runs on your own website.", "info");
      return;
    }
    setPdfBusy(true);
    try {
      const shots = previewRef.current?.capture(["hero", "heroBack"], 1200, 900) ?? [];
      const blob = await saveDesignPdf({ dieline, design: full, catalog, sources, styleName: style.name, mockups: shots });
      const slug = (full.name || "box-design").replace(/[^\w-]+/g, "-").slice(0, 40);
      saveFile(blob, `${slug}.pdf`);
      toast("PDF created", "success");
    } catch (e) {
      toast(`Could not create the PDF: ${(e as Error).message}`, "error");
    } finally {
      setPdfBusy(false);
    }
  };

  // ------------------------------------------------------------- element ops
  const changeElement = useCallback(
    (id: string, patch: Partial<DesignElement>, mergeKey: string) =>
      update((d) => ({ ...d, elements: d.elements.map((e) => (e.id === id ? ({ ...e, ...patch } as DesignElement) : e)) }), mergeKey),
    [update],
  );

  const selectElement = useCallback(
    (id: string | null) => {
      setMulti([]);
      setSelectedId(id);
      const el = id ? design.elements.find((e) => e.id === id) : null;
      if (el) {
        setActivePanelId(el.panelId);
        if (el.type === "text" && tab !== "finishes") setTab("text");
        else if (el.type === "qr" && tab !== "finishes") setTab("qr");
      }
    },
    [design.elements, tab],
  );

  /** Select several items (the first is the one the inspector edits). */
  const selectMany = useCallback(
    (ids: string[]) => {
      if (ids.length <= 1) {
        selectElement(ids[0] ?? null);
        return;
      }
      setSelectedId(ids[0]);
      setMulti(ids);
      const el = design.elements.find((e) => e.id === ids[0]);
      if (el) setActivePanelId(el.panelId);
    },
    [design.elements, selectElement],
  );

  const changeElements = useCallback(
    (patches: { id: string; patch: Partial<DesignElement> }[], mergeKey: string) => {
      if (!patches.length) return;
      const byId = new Map(patches.map((p) => [p.id, p.patch]));
      update((d) => ({ ...d, elements: d.elements.map((e) => (byId.has(e.id) ? ({ ...e, ...byId.get(e.id) } as DesignElement) : e)) }), mergeKey);
    },
    [update],
  );

  const deleteSelection = () => {
    const ids = new Set(selIds);
    update((d) => ({ ...d, elements: d.elements.filter((x) => !ids.has(x.id)) }));
    selectElement(null);
  };

  const duplicateSelection = () => {
    const copies = design.elements.filter((x) => selIds.includes(x.id)).map((x) => ({ ...x, id: uid(), x: x.x + 0.05, y: x.y + 0.05 }) as DesignElement);
    if (!copies.length) return;
    update((d) => ({ ...d, elements: [...d.elements, ...copies] }));
    selectMany(copies.map((c) => c.id));
  };

  /** Rotate every selected (unlocked) item a quarter turn clockwise. */
  const rotateSelection = () => {
    const patches = design.elements
      .filter((x) => selIds.includes(x.id) && !x.locked)
      .map((x) => ({ id: x.id, patch: { rotation: (((Math.round(x.rotation) + 90) % 360) + 360) % 360 } }));
    changeElements(patches, `rot90:${selIds.join(",")}`);
  };

  const pasteFallback = useRef(0);
  /** Paste the items copied with Ctrl+C (onto the same panel when this face has it). */
  const pasteItems = () => {
    const src = clipboard.current;
    if (!src?.length || readOnly) return;
    const copies = src.map(
      (el) => ({ ...el, id: uid(), panelId: viewDieline.byId[el.panelId] ? el.panelId : activePanel.id, x: el.x + 0.04, y: el.y + 0.04 }) as DesignElement,
    );
    clipboard.current = copies;
    update((d) => ({ ...d, elements: [...d.elements, ...copies] }));
    selectMany(copies.map((c) => c.id));
  };

  /** Upload artwork files (paste, drop on the sheet) onto a panel, optionally centred on a sheet point. */
  const addArtworkFiles = async (files: File[], panelId: string | null, at?: [number, number]) => {
    if (readOnly) return;
    const panel = (panelId && viewDieline.byId[panelId]?.printable ? viewDieline.byId[panelId] : null) ?? activePanel;
    for (const [i, file] of files.entries()) {
      try {
        toast(`Uploading ${file.name}…`, "info");
        const el = makeImage(panel, await uploadArtwork(file, catalog.settings.maxUploadMb, images));
        const placed = at ? { ...el, ...relativeTo(panel, [at[0] + i * 4, at[1] + i * 4]) } : el;
        update((d) => ({ ...d, elements: [...d.elements, placed] }));
        selectElement(placed.id);
        setActivePanelId(panel.id);
        toast(`Added ${file.name} to ${panel.label}`, "success");
      } catch (err) {
        toast((err as Error).message, "error");
      }
    }
  };

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) h.redo();
        else h.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        h.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void onSave();
        return;
      }
      if (mod && e.key.toLowerCase() === "v" && !readOnly) {
        // Let the browser fire its paste event first: an image or PDF on the system clipboard
        // is uploaded (see onPaste); otherwise the copied items are pasted shortly after.
        pasteFallback.current = window.setTimeout(() => {
          pasteFallback.current = 0;
          pasteItems();
        }, 80);
        return;
      }
      if (mod && e.key.toLowerCase() === "a" && !readOnly) {
        e.preventDefault();
        selectMany(design.elements.filter((x) => !x.hidden).map((x) => x.id).reverse());
        return;
      }
      if (!selected || readOnly) {
        if (e.key === "Escape") selectElement(null);
        return;
      }
      const items = design.elements.filter((x) => selIds.includes(x.id));
      if (mod && e.key.toLowerCase() === "c") {
        clipboard.current = items;
        toast(`Copied${items.length > 1 ? ` ${items.length} items` : ""} — paste with Ctrl+V (works across Outside and Inside)`, "info");
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === "Escape") selectElement(null);
      else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelection();
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const patches = items.flatMap((x) => {
          const p = viewDieline.byId[x.panelId];
          return p && !x.locked ? [{ id: x.id, patch: { x: x.x + dx / p.bbox.w, y: x.y + dy / p.bbox.h } }] : [];
        });
        changeElements(patches, `nudge:${selIds.join(",")}`);
      }
    };
    // Paste from the system clipboard: images (screenshots, copied logos) and PDFs become artwork.
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]") || readOnly) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => /^image\/|^application\/pdf$/.test(f.type));
      if (!files.length) return;
      e.preventDefault();
      clearTimeout(pasteFallback.current);
      pasteFallback.current = 0;
      void addArtworkFiles(files.map(namedFile), activePanel.id);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  });

  const studio: Studio = {
    catalog,
    styles,
    style,
    design,
    dieline: viewDieline,
    update,
    selected,
    select: selectElement,
    activePanel,
    setActivePanel: setActivePanelId,
    images,
    toast,
    readOnly,
  };

  const panelFor = (t: Tab) =>
    ({ style: <StylePanel />, size: <SizePanel />, artwork: <ArtworkPanel />, text: <TextPanel />, qr: <QrPanel />, colors: <ColorsPanel />, finishes: <FinishesPanel />, elements: <ElementsPanel />, layers: <LayersPanel />,
      review: (
        <ReviewPanel
          onEdit={(t) => setTab(t)}
          onFocusElement={(id) => {
            selectElement(id);
            setMobileView("design");
          }}
          onDownloadSvg={downloadDieline}
          onDownloadPdf={downloadPdf}
          pdfBusy={pdfBusy}
          onSubmit={() => {
            setSide("outside");
            setQuoteOpen(true);
          }}
        />
      ),
      item: <Inspector /> })[t];

  const guideToggles: [keyof Guides, string, string][] = [
    ["cut", "Cut", "lg-cut"],
    ["fold", "Fold", "lg-fold"],
    ["bleed", "Bleed", "lg-bleed"],
    ["safe", "Safe area", "lg-safe"],
    ["labels", "Labels", "lg-label"],
  ];

  return (
    <StudioContext.Provider value={studio}>
      <div className={`app view-${mobileView} layout-${layout} ${sheetOpen ? "sheet-open" : ""}`}>
        <header className="topbar">
          <div className="brand">
            <a href="https://packlegacy.com/" target="_blank" rel="noopener">
              <picture>
                <source media="(max-width: 900px)" srcSet={`${import.meta.env.BASE_URL}logo-icon.png`} />
                <img className="logo-img" src={`${import.meta.env.BASE_URL}logo.webp`} alt={catalog.settings.companyName} />
              </picture>
            </a>
          </div>
          <input
            className="project-name"
            value={design.name}
            onChange={(e) => update((d) => ({ ...d, name: e.target.value.slice(0, 120) }), "name")}
            aria-label="Design name"
            disabled={readOnly}
          />
          {!readOnly && (
            <span className={`draft-state hide-sm ${draftState}`} aria-live="polite" title="Your work is kept in this browser automatically">
              {draftState === "error" ? "! Not saved on this device" : draftState === "pending" ? "Saving…" : "✓ Saved on this device"}
            </span>
          )}
          <div className="seg view-switch hide-md" role="group" aria-label="Workspace view">
            {(
              [
                ["dieline", "Dieline", "Flat dieline only"],
                ["split", "Split", "Dieline and 3D side by side"],
                ["3d", "3D", "Full 3D box"],
              ] as [Layout, string, string][]
            ).map(([v, label, title]) => (
              <button key={v} className={layout === v ? "on" : ""} aria-pressed={layout === v} title={title} onClick={() => setLayout(v)}>
                {label}
              </button>
            ))}
          </div>
          <div className="top-actions">
            <button className="icon-btn" onClick={h.undo} disabled={!h.canUndo || readOnly} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
            <button className="icon-btn" onClick={h.redo} disabled={!h.canRedo || readOnly} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>
            {!readOnly && (
              <>
                <button className="btn ghost hide-sm" onClick={newProject}>New</button>
                <button className="btn ghost hide-sm" onClick={() => setOpenDialog(true)} title="Open a design file, or download this design as one">Open</button>
                <button className="btn" onClick={onSave} disabled={saving}>
                  {saving ? "Saving…" : projectId && !dirty ? "✓ Saved" : "Save"}
                </button>
                <button className="icon-btn help-btn" onClick={() => setHelpOpen(true)} title="Help and keyboard shortcuts" aria-label="Help">?</button>
                <button
                  className="btn primary"
                  onClick={() => {
                    // The quote covers both faces; the dialog works on the full design.
                    setSide("outside");
                    setQuoteOpen(true);
                  }}
                >
                  Submit for Quote
                </button>
              </>
            )}
            {readOnly && <button className="icon-btn help-btn" onClick={() => setHelpOpen(true)} title="Help and keyboard shortcuts" aria-label="Help">?</button>}
          </div>
        </header>
        {DEMO && (
          <div className="banner">
            Demo version: designs and uploads are saved in this browser only, and quote requests are simulated (all production files are still generated).
          </div>
        )}
        {readOnly && <div className="banner">Viewing quote {readOnlyRef} – read-only snapshot of the submitted design.</div>}
        <div className="mobile-switch">
          <button className={mobileView === "design" ? "on" : ""} onClick={() => setMobileView("design")}>Dieline</button>
          <button className={mobileView === "3d" ? "on" : ""} onClick={() => setMobileView("3d")}>3D preview</button>
        </div>

        <div className="workspace" ref={workspaceRef} style={layout === "split" && rightW ? ({ "--right": `${rightW}px` } as React.CSSProperties) : undefined}>
          <nav className="rail" aria-label="Tools">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={tab === t.id ? "on" : ""}
                onClick={() => {
                  if (tab === t.id) setSheetOpen((o) => !o);
                  else setSheetOpen(true);
                  setTab(t.id);
                }}
                aria-current={tab === t.id}
              >
                <Icon d={t.icon} />
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
          <aside className="toolpanel" aria-label={TABS.find((t) => t.id === tab)?.label}>
            <button className="sheet-close" onClick={() => setSheetOpen(false)} aria-label="Close panel">
              ✕
            </button>
            {panelFor(tab)}
          </aside>
          <main className="center">
            <div className="editor-bar">
              <div className="seg side-switch" role="tablist" aria-label="Box face">
                <button role="tab" aria-selected={side === "outside"} className={side === "outside" ? "on" : ""} onClick={() => setSide("outside")}>
                  Outside
                </button>
                <button role="tab" aria-selected={side === "inside"} className={side === "inside" ? "on" : ""} onClick={() => setSide("inside")}>
                  Inside
                </button>
              </div>
              {!readOnly && (
                <div className="quick-colors" role="group" aria-label={`${side === "inside" ? "Inside" : "Box"} colour`}>
                  <span className="qc-label">{side === "inside" ? "Inside colour" : "Box colour"}</span>
                  <button
                    className={`swatch none ${design.colors.base === null ? "on" : ""}`}
                    title="No ink (raw board)"
                    aria-label="No ink (raw board)"
                    onClick={() => update((d) => ({ ...d, colors: { ...d.colors, base: null } }))}
                  />
                  {catalog.colors.slice(0, 6).map((c) => (
                    <button
                      key={c.name + c.hex}
                      className={`swatch ${design.colors.base?.hex === c.hex ? "on" : ""}`}
                      style={{ background: c.hex }}
                      title={c.name}
                      aria-label={c.name}
                      onClick={() => update((d) => ({ ...d, colors: { ...d.colors, base: { hex: c.hex, cmyk: c.cmyk, pantone: c.pantone } } }))}
                    />
                  ))}
                  <label className="swatch custom" title="Custom colour">
                    <input
                      type="color"
                      value={design.colors.base?.hex ?? "#ffffff"}
                      onChange={(e) => update((d) => ({ ...d, colors: { ...d.colors, base: { hex: e.target.value } } }), "quick-color")}
                      aria-label="Custom colour"
                    />
                  </label>
                  <button className="btn link qc-more" onClick={() => { setTab("colors"); setSheetOpen(true); }}>More</button>
                </div>
              )}
              <div className="guides" role="group" aria-label="Guides">
                {guideToggles.map(([k, label, cls]) => (
                  <button key={k} className={`guide-toggle ${guides[k] ? "on" : ""}`} onClick={() => setGuides((g) => ({ ...g, [k]: !g[k] }))} aria-pressed={guides[k]}>
                    <i className={cls} /> {label}
                  </button>
                ))}
              </div>
              <div className="file-actions">
                <button className="btn small" onClick={downloadDieline} title="Download the flat dieline (cut and fold lines) as an SVG file">
                  ⤓ Download Dieline SVG
                </button>
                <button className="btn small" onClick={downloadPdf} disabled={pdfBusy} title="Save the design, 3D mockups and dielines as a PDF">
                  {pdfBusy ? "Creating PDF…" : "⤓ Save to PDF"}
                </button>
              </div>
            </div>
            {side === "inside" && (
              <div className="side-note">
                <strong>Inside</strong> — you are designing the inside of the box, shown as seen from inside (the mirror image of the outside layout).
              </div>
            )}
            <div className="editor-wrap">
            <DielineEditor
              dieline={viewDieline}
              design={design}
              catalog={catalog}
              sources={sources}
              version={version}
              guides={guides}
              selectedId={selectedId}
              activePanelId={activePanel.id}
              onSelectElement={selectElement}
              onSelectPanel={setActivePanelId}
              onChangeElement={changeElement}
              selectedIds={selIds}
              onSelectMany={readOnly ? undefined : selectMany}
              onChangeElements={changeElements}
              tool={tool}
              onToolChange={setTool}
              clean={cleanPreview}
              onCleanChange={setCleanPreview}
              onRotate90={readOnly ? undefined : rotateSelection}
              onDropFiles={readOnly ? undefined : (files, panelId, at) => void addArtworkFiles(files, panelId, at)}
              selectionActions={selected && !readOnly ? (
              <div className="sel-bar" role="toolbar" aria-label="Selected item">
                {selIds.length > 1 && <span className="sel-count">{selIds.length} selected</span>}
                <button
                  className="phone-only"
                  onClick={() => {
                    setTab("item");
                    setSheetOpen(true);
                  }}
                >
                  Edit
                </button>
                <button onClick={duplicateSelection}>Duplicate</button>
                <button className="danger" onClick={deleteSelection}>
                  Delete
                </button>
              </div>
              ) : null}
              panelActions={!readOnly && activePanelId && activePanel.printable ? (
              // Phones: the side panel is hidden, so offer the tapped panel's colour picker here.
              <div className="sel-bar panel-bar" role="toolbar" aria-label="Selected panel">
                <button
                  onClick={() => {
                    setTab("item");
                    setSheetOpen(true);
                  }}
                >
                  {activePanel.label} Color
                </button>
              </div>
              ) : null}
            />
            </div>
          </main>
          <section className="right">
            {layout === "split" && (
              <div
                className="split-handle"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize dieline and 3D panes (double-click to reset)"
                title="Drag to resize · double-click to reset"
                onPointerDown={(e) => {
                  const ws = workspaceRef.current;
                  if (!ws) return;
                  e.preventDefault();
                  (e.target as HTMLElement).setPointerCapture(e.pointerId);
                  const move = (ev: PointerEvent) => {
                    const r = ws.getBoundingClientRect();
                    // Leave the dieline at least 360 px; keep the 3D column at least 300 px.
                    const centerLeft = ws.querySelector(".center")?.getBoundingClientRect().left ?? r.left;
                    const w = Math.round(Math.max(300, Math.min(r.right - centerLeft - 360, r.right - ev.clientX)));
                    setRightW(w);
                  };
                  const up = (ev: PointerEvent) => {
                    (e.target as HTMLElement).releasePointerCapture?.(ev.pointerId);
                    window.removeEventListener("pointermove", move);
                    window.removeEventListener("pointerup", up);
                    setRightW((w) => {
                      if (w) writePref(RIGHT_W_KEY, String(w));
                      return w;
                    });
                  };
                  window.addEventListener("pointermove", move);
                  window.addEventListener("pointerup", up);
                }}
                onDoubleClick={() => {
                  setRightW(null);
                  writePref(RIGHT_W_KEY, "");
                }}
              />
            )}
            <Suspense fallback={<div className="preview loading"><span className="spinner" /></div>}>
              <BoxPreview
                ref={previewRef}
                dieline={dieline}
                design={full}
                side={side}
                catalog={catalog}
                sources={sources}
                version={version}
                onPickPanel={(id) => {
                  setActivePanelId(id);
                  setSelectedId(null);
                }}
              />
            </Suspense>
            <Inspector />
          </section>
        </div>

        <div className="toasts" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind}`}>
              {t.msg}
            </div>
          ))}
        </div>

        {shareOpen && projectId && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal">
              <header className="modal-head">
                <h2>Design saved</h2>
                <button className="icon-btn" onClick={() => setShareOpen(false)} aria-label="Close">✕</button>
              </header>
              <div className="modal-body">
                {DEMO ? (
                  <p>Your design is saved in this browser. Open this page again on the same device to continue editing — it reopens automatically.</p>
                ) : (
                <p>Your design is saved. Bookmark or copy this private link to continue editing later on any device:</p>
                )}
                {!DEMO && (
                <div className="row">
                  <input className="input mono" readOnly value={location.href} onFocus={(e) => e.target.select()} />
                  <button
                    className="btn"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(location.href)
                        .then(() => toast("Link copied", "success"))
                        .catch(() => toast("Select the link and copy it manually.", "info"));
                    }}
                  >
                    Copy
                  </button>
                </div>
                )}
                {!DEMO && <p className="hint">Anyone with this link can open and edit the design. Save again at any time with Ctrl+S.</p>}
                <footer className="modal-foot">
                  <button className="btn primary" onClick={() => setShareOpen(false)}>Continue designing</button>
                </footer>
              </div>
            </div>
          </div>
        )}
        {openDialog && (
          <OpenDialog
            design={full}
            catalog={catalog}
            images={images}
            readOnly={readOnly}
            saveFile={saveFile}
            toast={toast}
            onClose={() => setOpenDialog(false)}
            onOpen={(d) => {
              // One undo step back to what was on screen; a new design has no saved link yet.
              h.update(() => d);
              const url = new URL(location.href);
              url.searchParams.delete("project");
              history.replaceState(null, "", url);
              setProjectId(null);
              setSavedDesign(null);
              selectElement(null);
              setSideState("outside");
              setActivePanelId(null);
            }}
          />
        )}
        {helpOpen && (
          <HelpDialog
            onClose={() => setHelpOpen(false)}
            onContact={() => {
              setHelpOpen(false);
              setContactOpen(true);
            }}
          />
        )}
        {contactOpen && <ContactDialog settings={catalog.settings} onClose={() => setContactOpen(false)} toast={toast} />}
        {quoteOpen && (
          <QuoteDialog
            preview={previewRef}
            sources={sources}
            saveProject={saveProject}
            onClose={() => setQuoteOpen(false)}
            onFocusElement={(id) => {
              selectElement(id);
              setMobileView("design");
            }}
          />
        )}
      </div>
    </StudioContext.Provider>
  );
}
