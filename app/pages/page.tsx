'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AUTH_STORAGE_KEY, GENERATED_STORAGE_KEY, type StoredAuth, type StoredGenerated } from '@/lib/session';

interface AccessiblePageItem {
  id: string;
  title: string;
  lastEdited: string;
  url: string;
  parentType: string;
  icon?: string;
}

interface ListPagesSuccessResponse {
  items: AccessiblePageItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface ListPagesErrorResponse {
  error: string;
  code: string;
}

interface GenerateSuccessResponse {
  html: string;
  pageTitle: string;
  slideCount?: number;
}

interface GenerateErrorResponse {
  error: string;
  code: string;
}

const GENERATE_TIMEOUT_MS = 120_000;

function formatLastEdited(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown';
  }

  return date.toLocaleString();
}

export default function PagesPicker(): JSX.Element {
  const router = useRouter();

  const [auth, setAuth] = useState<StoredAuth | null>(null);
  const [query, setQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [items, setItems] = useState<AccessiblePageItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingPages, setLoadingPages] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [generatingPageId, setGeneratingPageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect((): void => {
    const rawAuth = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!rawAuth) {
      router.replace('/');
      return;
    }

    try {
      const parsed = JSON.parse(rawAuth) as StoredAuth;
      if (!parsed.notionToken || !parsed.claudeApiKey) {
        sessionStorage.removeItem(AUTH_STORAGE_KEY);
        router.replace('/');
        return;
      }

      setAuth(parsed);
    } catch {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      router.replace('/');
    }
  }, [router]);

  useEffect((): (() => void) => {
    const timer = window.setTimeout((): void => {
      setDebouncedQuery(query.trim());
    }, 300);

    return (): void => {
      window.clearTimeout(timer);
    };
  }, [query]);

  const isBusy = useMemo((): boolean => {
    return loadingPages || loadingMore || generatingPageId !== null;
  }, [loadingPages, loadingMore, generatingPageId]);

  const loadPages = useCallback(
    async (options: { reset: boolean; cursor?: string | null }): Promise<void> => {
      if (!auth) {
        return;
      }

      if (options.reset) {
        setLoadingPages(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const response = await fetch('/api/notion/pages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            notionToken: auth.notionToken,
            query: debouncedQuery || undefined,
            cursor: options.cursor || undefined,
            pageSize: 20
          })
        });

        if (!response.ok) {
          const payload = (await response.json()) as ListPagesErrorResponse;
          throw new Error(payload.error || 'Unable to load pages from Notion.');
        }

        const payload = (await response.json()) as ListPagesSuccessResponse;

        setItems((previous): AccessiblePageItem[] => {
          if (options.reset) {
            return payload.items;
          }

          return [...previous, ...payload.items];
        });
        setNextCursor(payload.nextCursor);
        setHasMore(payload.hasMore);
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : 'Unable to load pages from Notion.';
        setError(message);
      } finally {
        if (options.reset) {
          setLoadingPages(false);
        } else {
          setLoadingMore(false);
        }
      }
    },
    [auth, debouncedQuery]
  );

  useEffect((): void => {
    if (!auth) {
      return;
    }

    void loadPages({ reset: true, cursor: undefined });
  }, [auth, debouncedQuery, loadPages]);

  const onLoadMore = async (): Promise<void> => {
    if (!hasMore || !nextCursor || isBusy) {
      return;
    }

    await loadPages({ reset: false, cursor: nextCursor });
  };

  const onChangeCredentials = (): void => {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(GENERATED_STORAGE_KEY);
    router.push('/');
  };

  const onGenerate = async (page: AccessiblePageItem): Promise<void> => {
    if (!auth || isBusy) {
      return;
    }

    setGeneratingPageId(page.id);
    setError(null);
    const abortController = new AbortController();
    const abortTimer = window.setTimeout((): void => {
      abortController.abort();
    }, GENERATE_TIMEOUT_MS);

    try {
      const response = await fetch('/api/generate/from-page', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        signal: abortController.signal,
        body: JSON.stringify({
          notionToken: auth.notionToken,
          claudeApiKey: auth.claudeApiKey,
          pageId: page.id
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as GenerateErrorResponse;
        throw new Error(payload.error || 'Slide generation failed.');
      }

      const payload = (await response.json()) as GenerateSuccessResponse;

      const generated: StoredGenerated = {
        html: payload.html,
        pageTitle: payload.pageTitle,
        slideCount: payload.slideCount,
        sourcePageId: page.id,
        generatedAt: new Date().toISOString()
      };

      sessionStorage.setItem(GENERATED_STORAGE_KEY, JSON.stringify(generated));
      router.push('/preview');
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === 'AbortError') {
        setError('Generation timed out after 120 seconds. Please retry or use a smaller page.');
        return;
      }

      const message = requestError instanceof Error ? requestError.message : 'Slide generation failed.';
      setError(message);
    } finally {
      window.clearTimeout(abortTimer);
      setGeneratingPageId(null);
    }
  };

  if (!auth) {
    return <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8" />;
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Pick a Notion page</h1>
            <p className="mt-1 text-sm text-slate-600">Workspace: {auth.workspaceName}</p>
            <p className="text-sm text-slate-600">Integration: {auth.botName}</p>
          </div>
          <button
            type="button"
            onClick={onChangeCredentials}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400"
            disabled={isBusy}
          >
            Change credentials
          </button>
        </div>

        <div className="mt-6">
          <label htmlFor="page-search" className="block text-sm font-medium text-slate-800">
            Search pages
          </label>
          <input
            id="page-search"
            type="search"
            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none transition focus:border-tinkerTeal focus:ring-2 focus:ring-tinkerTeal/20"
            placeholder="Search by title"
            value={query}
            onChange={(event): void => setQuery(event.target.value)}
            disabled={isBusy}
          />
        </div>

        {error ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        ) : null}

        <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
          {loadingPages ? (
            <p className="p-4 text-sm text-slate-600">Loading pages...</p>
          ) : items.length === 0 ? (
            <p className="p-4 text-sm text-slate-600">
              No pages found. Share pages with this integration in Notion and refresh.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {items.map((item): JSX.Element => {
                const isGeneratingThis = generatingPageId === item.id;
                const displayIcon = item.icon && item.icon.startsWith('http') ? '📝' : item.icon || '📝';

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70"
                      disabled={isBusy}
                      onClick={(): void => {
                        void onGenerate(item);
                      }}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          <span className="mr-2" aria-hidden="true">
                            {displayIcon}
                          </span>
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {item.parentType} • Last edited {formatLastEdited(item.lastEdited)}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-medium text-tinkerTeal">
                        {isGeneratingThis ? 'Generating...' : 'Generate'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {hasMore ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isBusy}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loadingMore ? 'Loading more...' : 'Load more'}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
