# Move from editor.packlegacy.com to packlegacy.com/design-packaging-online/

## What went where

| Before (separate project) | Now (website) |
| --- | --- |
| `src`, `shared`, `server`, `tests`, `docs`, `public` | `editor/` (same folders, same library versions) |
| `server/vercel.ts` | `app/design-packaging-online/api/[[...path]]/route.ts` |
| `scripts/build-vercel.mjs` (build, routes, headers) | `scripts/editor.mjs` and `next.config.mjs` |
| `/`, `/?project=…`, `/?quote=…` | `/design-packaging-online/` with the same parameters |
| `/admin` | `/design-packaging-online/admin/` |
| `/api/…` | `/design-packaging-online/api/…/` |
| `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `ADMIN_PASSWORD` | `EDITOR_DATABASE_URL`, `EDITOR_BLOB_READ_WRITE_TOKEN`, `EDITOR_ADMIN_PASSWORD` |
| Same database and file store | Unchanged: nothing is copied |

Designs that exist only in a visitor's browser are handed over on the first visit (`src/lib/handoff.ts`).

## Checked before going live (2026-12-30, original and new version side by side)

- [x] Source equals the live editor: all 26 built files identical
- [x] 288 unit and API tests; type checks of editor and website
- [x] 65 API checks: catalog, uploads, limits, saved designs, quotes, admin, templates, rate limit
- [x] Styles, search, filters, sizes, units, materials, contact
- [x] Upload of PNG, JPEG, WebP, TIFF and PDF; other files refused; drag and drop
- [x] Text, fonts, shapes, icons, QR codes, colours, finishes, layers, inspector, undo/redo, shortcuts
- [x] Inside and outside faces, guides, layouts, resizing
- [x] 3D views, folding, zoom, rotation, backgrounds, own photos, mockup images
- [x] SVG, PDF and design file downloads; opening a design file; private links; local drafts; bad links
- [x] Quote form, validation, review and submission with all production files
- [x] Admin: sign-in, quotes, files, status, notes, open in builder, styles, templates, materials, settings
- [x] Screenshots at desktop, laptop, tablet and phone size: 0.000% of pixels differ
- [x] Accessibility check gives the same result as before

## Live since 2026-12-30

- [x] Database and Blob store connected to the website's Vercel project
- [x] On packlegacy.com: catalog, upload, save, private link, tablet and phone sizes, 235 sitemap pages
- [x] 301 redirects from editor.packlegacy.com, and hand-over of a design saved in the browser

- [x] Admin sign-in at `/design-packaging-online/admin/`

## The old address

The separate Vercel project was removed on 2026-12-30. editor.packlegacy.com is now a second domain of the website's project:
`next.config.mjs` redirects it (301), including `/admin` and file links, and `public/storage-handoff.html` hands over designs saved in
visitors' browsers. Keep the domain connected, and keep the Neon database and the Blob store.
