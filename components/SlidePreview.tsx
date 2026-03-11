'use client';

import { useMemo, useState } from 'react';

interface SlidePreviewProps {
  html: string;
  pageTitle: string;
  slideCount?: number;
  onBack: () => void;
}

function toSafeFilename(input: string): string {
  const normalized = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized.length > 0 ? normalized : 'slides';
}

export default function SlidePreview({ html, pageTitle, slideCount, onBack }: SlidePreviewProps): JSX.Element {
  const [copyLabel, setCopyLabel] = useState<string>('Copy HTML');

  const filename = useMemo((): string => {
    return `${toSafeFilename(pageTitle)}-slides.html`;
  }, [pageTitle]);

  const onDownload = (): void => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const onCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(html);
      setCopyLabel('Copied');
      window.setTimeout((): void => setCopyLabel('Copy HTML'), 1800);
    } catch {
      setCopyLabel('Copy failed');
      window.setTimeout((): void => setCopyLabel('Copy HTML'), 1800);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400"
        >
          Back
        </button>
        <h2 className="text-lg font-semibold text-slate-900">{pageTitle}</h2>
        {slideCount ? <p className="text-sm text-slate-600">{slideCount} slides</p> : null}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="aspect-video w-full">
          <iframe
            title="Generated slides"
            srcDoc={html}
            sandbox="allow-scripts allow-same-origin"
            className="h-full w-full border-0"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onDownload}
          className="rounded-md bg-tinkerOrange px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
        >
          Download HTML
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-400"
        >
          {copyLabel}
        </button>
      </div>
    </section>
  );
}
