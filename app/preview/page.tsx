'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import SlidePreview from '@/components/SlidePreview';
import { GENERATED_STORAGE_KEY, type StoredGenerated } from '@/lib/session';

export default function PreviewPage(): JSX.Element {
  const router = useRouter();
  const [generated, setGenerated] = useState<StoredGenerated | null>(null);

  useEffect((): void => {
    const rawGenerated = sessionStorage.getItem(GENERATED_STORAGE_KEY);
    if (!rawGenerated) {
      router.replace('/pages');
      return;
    }

    try {
      const parsed = JSON.parse(rawGenerated) as StoredGenerated;
      if (!parsed.html || !parsed.pageTitle) {
        sessionStorage.removeItem(GENERATED_STORAGE_KEY);
        router.replace('/pages');
        return;
      }

      setGenerated(parsed);
    } catch {
      sessionStorage.removeItem(GENERATED_STORAGE_KEY);
      router.replace('/pages');
    }
  }, [router]);

  if (!generated) {
    return <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8" />;
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <SlidePreview
        html={generated.html}
        pageTitle={generated.pageTitle}
        slideCount={generated.slideCount}
        onBack={(): void => router.push('/pages')}
      />
    </main>
  );
}
