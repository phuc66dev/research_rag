import { useEffect, useRef, useState } from 'react';
import { findCitationRanges } from './pdfCitation';

interface Props {
  url: string;
  pageNumber: number;
  snippet: string;
}

export function CitationPdfPage({ url, pageNumber, snippet }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'loading' | 'highlighted' | 'plain' | 'failed'>('loading');

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    let cancelRender: (() => void) | undefined;
    let cancelText: (() => void) | undefined;

    async function renderPage(container: HTMLDivElement) {
      const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      if (disposed) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const loading = pdfjs.getDocument({ url, enableXfa: false });
      destroy = () => { void loading.destroy().catch(() => {}); };
      const pdf = await loading.promise;
      const page = await pdf.getPage(pageNumber);
      if (disposed) return;
      const viewport = page.getViewport({ scale: 1 });
      const canvas = document.createElement('canvas');
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 1800 / Math.max(viewport.width, viewport.height));
      canvas.width = Math.ceil(viewport.width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      canvas.setAttribute('aria-label', `Trang ${pageNumber} của tài liệu PDF`);
      const textHost = document.createElement('div');
      textHost.className = 'study-pdf-text';
      textHost.setAttribute('aria-hidden', 'true');
      textHost.style.setProperty('--total-scale-factor', String(page.userUnit));
      container.replaceChildren(canvas, textHost);

      const render = page.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      cancelRender = () => render.cancel();
      const layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: textHost, viewport });
      cancelText = () => layer.cancel();
      await Promise.all([render.promise, layer.render()]);
      await document.fonts.ready;
      if (disposed || !marks.current) return;

      const origin = textHost.getBoundingClientRect();
      const textRanges = findCitationRanges(layer.textContentItemsStr, snippet);
      const highlights: HTMLElement[] = [];
      for (const { item, start, end } of textRanges) {
        const node = layer.textDivs[item]?.firstChild;
        if (!(node instanceof Text) || end > node.length) continue;
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        for (const box of range.getClientRects()) {
          if (box.width <= 0 || box.height <= 0) continue;
          const marker = document.createElement('span');
          Object.assign(marker.style, {
            left: `${100 * (box.left - origin.left) / origin.width}%`,
            top: `${100 * (box.top - origin.top) / origin.height}%`,
            width: `${100 * box.width / origin.width}%`,
            height: `${100 * box.height / origin.height}%`,
          });
          highlights.push(marker);
        }
      }
      marks.current.replaceChildren(...highlights);
      setView(highlights.length ? 'highlighted' : 'plain');
      if (highlights.length) highlights[0].scrollIntoView({ block: 'nearest' });
    }

    void renderPage(container).catch(() => { if (!disposed) setView('failed'); });
    return () => {
      disposed = true;
      cancelText?.();
      cancelRender?.();
      destroy?.();
      container.replaceChildren();
    };
  }, [url, pageNumber, snippet]);

  const pageUrl = `${url}#page=${pageNumber}`;
  return <>
    <div className="study-pdf-toolbar">
      <span>Trang {pageNumber}{view === 'highlighted' ? ' · Đoạn trích được tô vàng' : ''}</span>
      <a href={pageUrl} target="_blank" rel="noopener noreferrer">Mở PDF đầy đủ</a>
    </div>
    {view === 'loading' && <p role="status">Đang mở tài liệu…</p>}
    {view === 'plain' && <p>Không tìm được vị trí chính xác của đoạn trích trên trang này.</p>}
    {view === 'failed' && <p>Không thể tô sáng trên trang này. Bạn vẫn có thể mở PDF đầy đủ.</p>}
    <div className="study-pdf-scroll" hidden={view === 'failed'}>
      <div className="study-pdf-page">
        <div ref={host} />
        <div ref={marks} className="study-pdf-marks" aria-hidden="true" />
      </div>
    </div>
  </>;
}
