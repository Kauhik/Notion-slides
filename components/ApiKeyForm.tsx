'use client';

import type { ClipboardEvent, FormEvent, JSX } from 'react';

export interface CredentialState {
  notionToken: string;
  claudeApiKey: string;
}

interface ApiKeyFormProps {
  credentials: CredentialState;
  loading: boolean;
  error: string | null;
  submitLabel: string;
  loadingLabel: string;
  onChange: (next: CredentialState) => void;
  onSubmit: () => Promise<void>;
}

type CredentialField = keyof CredentialState;

function Spinner(): JSX.Element {
  return (
    <span
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
      aria-hidden="true"
    />
  );
}

export default function ApiKeyForm({
  credentials,
  loading,
  error,
  submitLabel,
  loadingLabel,
  onChange,
  onSubmit
}: ApiKeyFormProps): JSX.Element {
  const updateField = (field: CredentialField, value: string): void => {
    onChange({
      ...credentials,
      [field]: value
    });
  };

  const handlePaste = (field: CredentialField, event: ClipboardEvent<HTMLInputElement>): void => {
    const pastedText = event.clipboardData.getData('text');
    if (pastedText.length === 0) {
      return;
    }

    event.preventDefault();
    updateField(field, pastedText);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    await onSubmit();
  };

  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-3xl font-semibold text-slate-900">Notion to Slides</h1>
      <p className="mt-2 text-sm text-slate-600">Validate credentials, pick a page, and generate slides in one click.</p>

      <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label htmlFor="notion-token" className="block text-sm font-medium text-slate-800">
            Notion Integration Token
          </label>
          <input
            id="notion-token"
            name="notion-token"
            type="password"
            autoComplete="new-password"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            data-1p-ignore="true"
            data-lpignore="true"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none transition focus:border-tinkerTeal focus:ring-2 focus:ring-tinkerTeal/20"
            value={credentials.notionToken}
            onChange={(event): void => updateField('notionToken', event.target.value)}
            onPaste={(event): void => handlePaste('notionToken', event)}
            placeholder="ntn_..."
            required
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="claude-key" className="block text-sm font-medium text-slate-800">
            Claude API Key
          </label>
          <input
            id="claude-key"
            name="claude-api-key"
            type="password"
            autoComplete="new-password"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            data-1p-ignore="true"
            data-lpignore="true"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none transition focus:border-tinkerTeal focus:ring-2 focus:ring-tinkerTeal/20"
            value={credentials.claudeApiKey}
            onChange={(event): void => updateField('claudeApiKey', event.target.value)}
            onPaste={(event): void => handlePaste('claudeApiKey', event)}
            placeholder="sk-ant-..."
            required
          />
        </div>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-tinkerTeal px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-75"
        >
          {loading ? <Spinner /> : null}
          {loading ? loadingLabel : submitLabel}
        </button>
      </form>

      <details className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <summary className="cursor-pointer font-medium text-slate-800">How to set up your Notion integration</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>Create an internal integration at notion.so/my-integrations.</li>
          <li>Copy the integration token into the field above.</li>
          <li>Open your page in Notion and click Share.</li>
          <li>Invite the integration to that page.</li>
        </ol>
      </details>
    </section>
  );
}
