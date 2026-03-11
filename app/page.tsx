'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ApiKeyForm, { type CredentialState } from '@/components/ApiKeyForm';
import { AUTH_STORAGE_KEY, type StoredAuth } from '@/lib/session';

interface ValidateAuthSuccessResponse {
  notion: {
    workspaceName: string;
    botId: string;
    botName: string;
  };
  claude: {
    ok: true;
  };
}

interface ValidateAuthErrorResponse {
  error: string;
  code: string;
}

const defaultCredentials: CredentialState = {
  notionToken: process.env.NOTION_TOKEN ?? '',
  claudeApiKey: process.env.ANTHROPIC_API_KEY ?? ''
};

export default function Home(): JSX.Element {
  const router = useRouter();
  const [credentials, setCredentials] = useState<CredentialState>(defaultCredentials);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect((): void => {
    const rawAuth = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!rawAuth) {
      return;
    }

    try {
      const parsed = JSON.parse(rawAuth) as Partial<StoredAuth>;
      setCredentials((previous): CredentialState => ({
        notionToken: parsed.notionToken ?? previous.notionToken,
        claudeApiKey: parsed.claudeApiKey ?? previous.claudeApiKey
      }));
    } catch {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, []);

  const loadingLabel = useMemo((): string => {
    return 'Validating credentials...';
  }, []);

  const onCredentialsChange = (next: CredentialState): void => {
    setCredentials(next);
  };

  const onValidate = async (): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(credentials)
      });

      if (!response.ok) {
        const payload = (await response.json()) as ValidateAuthErrorResponse;
        throw new Error(payload.error || 'Unable to validate credentials.');
      }

      const payload = (await response.json()) as ValidateAuthSuccessResponse;

      const authPayload: StoredAuth = {
        notionToken: credentials.notionToken,
        claudeApiKey: credentials.claudeApiKey,
        workspaceName: payload.notion.workspaceName,
        botName: payload.notion.botName,
        validatedAt: new Date().toISOString()
      };

      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authPayload));
      router.push('/pages');
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Unable to validate credentials.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <ApiKeyForm
        credentials={credentials}
        loading={loading}
        error={error}
        submitLabel="Validate & Continue"
        loadingLabel={loadingLabel}
        onChange={onCredentialsChange}
        onSubmit={onValidate}
      />
    </main>
  );
}
