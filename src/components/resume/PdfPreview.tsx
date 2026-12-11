'use client';

import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';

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

type RenderTask = { cancel: () => void; promise: Promise<unknown> };

function PdfFrame({ url, fileName, page }: { url: string; fileName: string; page: number }) {
  return (
    <iframe
      src={`${url}#view=FitH&page=${page}`}
      title={`Preview of ${fileName}`}
      className="h-[600px] w-full rounded-[8px] border-0 bg-white"
    />
  );
}

class PreviewBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function PdfCanvas({ url, fileName, page, zoom, fitWidth, highlight, onPages }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const renderTask = useRef<RenderTask | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [boxes, setBoxes] = useState<Array<{ left: number; top: number; width: number; height: number }>>([]);
  const [boxWidth, setBoxWidth] = useState(0);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    let frame = 0;
    const update = () => {
      const next = Math.round(node.clientWidth);
      setBoxWidth((current) => (next > 0 && Math.abs(current - next) < 2 ? current : next || current));
    };
    update();
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    });
    observer.observe(node);
    const timer = window.setTimeout(update, 80);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [error]);

  useEffect(() => {
    let cancelled = false;
    const width = boxWidth || wrapRef.current?.clientWidth || 0;
    if (fitWidth && width < 40) return;

    async function render() {
      setError(null);
      setRendering(true);
      setBoxes([]);
      const timeout = window.setTimeout(() => {
        if (!cancelled) {
          setRendering(false);
          setError('The document preview could not be rendered.');
        }
      }, 12000);
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const loading = pdfjs.getDocument({ url, withCredentials: false });
        const doc = await loading.promise;
        if (cancelled) {
          await loading.destroy();
          return;
        }
        onPages(doc.numPages);
        const pageNumber = Math.min(Math.max(page, 1), doc.numPages);
        const pdfPage = await doc.getPage(pageNumber);
        const base = pdfPage.getViewport({ scale: 1 });
        const measured = Math.max(wrapRef.current?.clientWidth || 0, boxWidth, 280);
        const scale = fitWidth ? Math.max(0.35, (measured - 4) / base.width) : zoom;
        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas is unavailable.');
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.round(viewport.width)}px`;
        canvas.style.height = `${Math.round(viewport.height)}px`;
        canvas.style.maxWidth = '100%';
        renderTask.current?.cancel();
        const task = pdfPage.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        });
        renderTask.current = task;
        await task.promise;
        if (!cancelled) setRendering(false);
        if (cancelled || !highlight?.trim()) return;
        try {
          const content = await pdfPage.getTextContent();
          const needle = highlight.trim().toLowerCase().slice(0, 48);
          const next: Array<{ left: number; top: number; width: number; height: number }> = [];
          for (const item of content.items) {
            if (!('str' in item) || !item.str.trim()) continue;
            const text = item.str.toLowerCase();
            if (!text.includes(needle) && !(text.length > 2 && needle.includes(text.trim()))) continue;
            const tx = pdfjs.Util.transform(viewport.transform, item.transform);
            const height = Math.hypot(tx[2], tx[3]) || 12;
            next.push({
              left: tx[4],
              top: tx[5] - height,
              width: Math.max(12, (item.width || item.str.length * 6) * scale),
              height: height + 2,
            });
          }
          if (!cancelled) setBoxes(next.slice(0, 40));
        } catch {
          if (!cancelled) setBoxes([]);
        }
      } catch (cause) {
        const cancelledRender = cause instanceof Error && /cancel/i.test(cause.message);
        if (!cancelled && !cancelledRender) {
          setRendering(false);
          setError('The document preview could not be rendered.');
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void render();
    return () => {
      cancelled = true;
      renderTask.current?.cancel();
      renderTask.current = null;
    };
  }, [url, page, zoom, fitWidth, highlight, onPages, boxWidth]);

  if (error) return <PdfFrame url={url} fileName={fileName} page={page} />;

  return (
    <div ref={wrapRef} className="relative min-h-full">
      {rendering ? (
        <div className="mb-3 space-y-2 rounded-[12px] bg-white p-4" aria-busy="true" aria-label="Rendering preview">
          <InlineLoader label="Rendering preview" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : null}
      <canvas
        ref={canvasRef}
        aria-label={`Preview of ${fileName}`}
        className={`mx-auto block max-w-full bg-white shadow-sm ${rendering ? 'invisible absolute h-0 w-0' : ''}`}
      />
      {boxes.map((box, index) => (
        <span
          key={`${box.left}-${box.top}-${index}`}
          className="pointer-events-none absolute rounded-[3px] bg-[#F4C430]/45 ring-1 ring-[#E0A100]"
          style={{ left: box.left + (canvasRef.current?.offsetLeft ?? 0), top: box.top, width: box.width, height: box.height }}
        />
      ))}
    </div>
  );
}

export function PdfPreview(props: PdfPreviewProps) {
  return (
    <PreviewBoundary fallback={<PdfFrame url={props.url} fileName={props.fileName} page={props.page} />}>
      <PdfCanvas {...props} />
    </PreviewBoundary>
  );
}
