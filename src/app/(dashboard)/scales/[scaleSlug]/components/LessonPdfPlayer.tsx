"use client";

import { useEffect, useRef, useState } from "react";
import { ChapterList } from "./ChapterList";
import { usePosition, type LessonMedia } from "./usePosition";
import { PageLoader } from "@/components/ui/PageLoader";
import { Document, Page, pdfjs } from "react-pdf";
import { ChevronLeft, ChevronRight, Maximize, Minimize, ZoomIn, ZoomOut } from "@/components/ui/appIcons";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { buttonVariants } from "@/components/ui/button";

// Vendored into public/ (verbatim copy of
// node_modules/pdfjs-dist/build/pdf.worker.min.mjs for the pinned react-pdf
// version below) rather than bundled via webpack's `new URL(...,
// import.meta.url)` or pulled from a CDN:
//  - webpack bundling it: Next's production build runs the whole bundle
//    through Terser, which can't minify a file with top-level ESM
//    import/export ("'import' and 'export' cannot be used outside of
//    module code"), confirmed by hitting exactly that build failure
//    before switching to this approach.
//  - a CDN (cdnjs etc.): this app's CSP is script-src 'self' (worker-src
//    falls back to it), so a cross-origin worker would be silently
//    blocked in production regardless.
// A plain public/ file sidesteps both: Next serves it unprocessed, so
// Terser never touches it, and it's same-origin so CSP allows it.
// react-pdf/pdfjs-dist version: 9.2.1 / 4.8.69 (package.json), re-copy
// this file from node_modules if that version ever changes.
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

/** Selection is explicit. A saved page has no effect on class credit or completion. */
export function LessonPdfPlayer({ src, title, position, save, chapters, onLocation }: LessonMedia) {
  const surface = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [page, setPage] = useState(Math.max(1, position ?? 1));
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const bookmark = usePosition(save);
  useEffect(() => {
    onLocation?.(count && !failed ? page : null);
  }, [count, page, failed, onLocation]);

  useEffect(() => {
    if (expanded) {
      if (dialog.current && !dialog.current.open) dialog.current.showModal();
    } else if (dialog.current?.open) {
      dialog.current.close();
      opener.current?.focus({ preventScroll: true });
    }
    const node = surface.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width > 0) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [expanded, failed]);

  function changePage(value: number) {
    if (!count || value < 1 || value > count) return;
    if (page === value) {
      surface.current?.scrollTo({ left: 0, top: 0, behavior: "instant" });
      return;
    }
    setPage(value);
    surface.current?.scrollTo({ left: 0, top: 0, behavior: "instant" });
    void bookmark.record(value);
  }

  const base = Math.min(width, expanded ? 1024 : 900);
  const pixels = Math.floor(base * zoom);
  const reader = (
    <div className="score-reader" data-expanded={expanded} aria-label={title} role="region">
      {expanded && <div className="score-reader-title">{title}</div>}
      <div className="score-controls">
        <div>
          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => changePage(page - 1)}>
            <ChevronLeft size={17} aria-hidden />
          </button>
          <label className="score-page">
            <span aria-live="polite">{page} / {count ?? "…"}</span>
            <select data-bare aria-label="Go to page" disabled={!count || count < 2} value={page} onChange={(e) => changePage(Number(e.target.value))}>
              {Array.from({ length: count ?? 0 }, (_, i) => <option key={i} value={i + 1}>Page {i + 1}</option>)}
            </select>
          </label>
          <button type="button" aria-label="Next page" disabled={!count || page >= count} onClick={() => changePage(page + 1)}>
            <ChevronRight size={17} aria-hidden />
          </button>
        </div>
        <div>
          <button type="button" aria-label="Zoom out" disabled={zoom <= .5} onClick={() => setZoom(Math.max(.5, zoom - .25))}>
            <ZoomOut size={17} aria-hidden />
          </button>
          <button type="button" className="score-percent" aria-label={`${Math.round(zoom * 100)}%, fit page width`} title="Fit page width" onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom + .25))}>
            <ZoomIn size={17} aria-hidden />
          </button>
        </div>
        <button ref={expanded ? undefined : opener} type="button" onClick={() => setExpanded(!expanded)} aria-label={expanded ? "Close reader" : "Expand worksheet"}>
          {expanded ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
        </button>
      </div>
      {!failed && <ChapterList type="PDF" chapters={chapters} current={page} limit={count ?? 0} jump={changePage} />}
      {failed ? (
        <div className="score-error">
          <p>We couldn’t load this worksheet.</p>
          <button type="button" className={buttonVariants({ variant: "secondary", size: "sm" })} onClick={() => setFailed(false)}>Try again</button>
          <a className="underline" href={src} target="_blank" rel="noreferrer">Open the PDF</a>
        </div>
      ) : (
        <div className="score-paper" tabIndex={0} aria-label="Worksheet" role="region" ref={surface}>
          <Document file={src} onLoadError={() => setFailed(true)}
            onLoadSuccess={({ numPages }) => { setCount(numPages); setPage((current) => Math.max(1, Math.min(numPages, current))); }}
            loading={<PageLoader label="Loading PDF" className="h-[48vh] w-full" />}>
            {pixels > 0 && count && (
              <Page pageNumber={page} width={pixels}
                devicePixelRatio={Math.min(window.devicePixelRatio || 1, 2.5, 3072 / pixels)}
                onRenderError={() => setFailed(true)} onLoadError={() => setFailed(true)}
                renderTextLayer renderAnnotationLayer
                loading={<PageLoader label="Loading page" className="h-[48vh] w-full" />} />
            )}
          </Document>
        </div>
      )}
      {bookmark.error && <p role="alert" className="score-warning">{bookmark.error} <button type="button" onClick={bookmark.retry}>Retry</button></p>}
      <span className="sr-only" role="status">{bookmark.saving ? "Saving page" : ""}</span>
    </div>
  );
  return (
    <>
      {!expanded && reader}
      <dialog ref={dialog} aria-label={title} className="score-dialog"
        onCancel={(e) => { e.preventDefault(); setExpanded(false); }}>
        {expanded && reader}
      </dialog>
    </>
  );
}
