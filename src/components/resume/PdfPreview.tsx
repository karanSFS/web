'use client';

import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import { useEffect, useRef, useState } from 'react';

type PdfPreviewProps = {
  url: string;
  fileName: string;
  page: number;
  zoom: number;
  fitWidth: boolean;
  highlight: string | null;
  onPages: (count: number) => void;
  onHighlightMiss?: () => void;
};

export function PdfPreview({ url, fileName, page, zoom, fitWidth, highlight, onPages }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [boxes, setBoxes] = useState<Array<{ left: number; top: number; width: number; height: number }>>([]);
  const [boxWidth, setBoxWidth] = useState(0);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const update = () => setBoxWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [error]);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      setError(null);
      setRendering(true);
      setBoxes([]);
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        const task = pdfjs.getDocument({ url, withCredentials: false });
        const doc = await task.promise;
        if (cancelled) return;
        onPages(doc.numPages);
        const pageNumber = Math.min(Math.max(page, 1), doc.numPages);
        const pdfPage = await doc.getPage(pageNumber);
        const base = pdfPage.getViewport({ scale: 1 });
        const width = Math.max(wrapRef.current?.clientWidth || 0, boxWidth, 280);
        const scale = fitWidth ? Math.max(0.35, (width - 4) / base.width) : zoom;
        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        if (!context) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${Math.round(viewport.width)}px`;
        canvas.style.height = `${Math.round(viewport.height)}px`;
        canvas.style.maxWidth = '100%';
        await pdfPage.render({ canvasContext: context, viewport, canvas }).promise;
        if (!cancelled) setRendering(false);
        if (cancelled || !highlight?.trim()) return;
        const content = await pdfPage.getTextContent();
        const needle = highlight.trim().toLowerCase().slice(0, 48);
        const next: Array<{ left: number; top: number; width: number; height: number }> = [];
        for (const item of content.items) {
          if (!('str' in item) || !item.str) continue;
          if (!item.str.toLowerCase().includes(needle) && !needle.includes(item.str.toLowerCase().trim())) continue;
          const tx = pdfjs.Util.transform(viewport.transform, item.transform);
          const height = Math.hypot(tx[2], tx[3]) || 12;
          next.push({
            left: tx[4],
            top: tx[5] - height,
            width: Math.max(12, (item.width || item.str.length * 6) * scale),
            height: height + 2,
          });
        }
        if (!cancelled) setBoxes(next);
      } catch {
        if (!cancelled) {
          setRendering(false);
          setError('The document preview could not be rendered.');
        }
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [url, page, zoom, fitWidth, highlight, onPages, boxWidth]);

  if (error) {
    return (
      <iframe src={`${url}#view=FitH&page=${page}`} title={`Preview of ${fileName}`} className="h-full w-full border-0 bg-white" />
    );
  }

  return (
    <div ref={wrapRef} className="relative min-h-full">
      {rendering ? (
        <div className="mb-3 space-y-2 rounded-[12px] bg-white p-4" aria-busy="true" aria-label="Rendering preview">
          <InlineLoader label="Rendering preview" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : null}
      <canvas ref={canvasRef} aria-label={`Preview of ${fileName}`} className={`mx-auto block max-w-full bg-white shadow-sm ${rendering ? 'invisible h-0' : ''}`} />
      {boxes.map((box, index) => (
        <span
          key={`${box.left}-${box.top}-${index}`}
          className="pointer-events-none absolute rounded-[3px] bg-[#F4C430]/45 ring-1 ring-[#E0A100]"
          style={{ left: box.left + (canvasRef.current?.offsetLeft ?? 0), top: box.top, width: box.width, height: box.height }}
        />
      ))}
      <iframe src={url} title={`Preview of ${fileName}`} className="sr-only" tabIndex={-1} aria-hidden="true" />
    </div>
  );
}
