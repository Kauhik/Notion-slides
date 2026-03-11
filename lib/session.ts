export const AUTH_STORAGE_KEY = 'notion-slides-auth';
export const GENERATED_STORAGE_KEY = 'notion-slides-generated';

export interface StoredAuth {
  notionToken: string;
  claudeApiKey: string;
  workspaceName: string;
  botName: string;
  validatedAt: string;
}

export interface StoredGenerated {
  html: string;
  pageTitle: string;
  slideCount?: number;
  sourcePageId: string;
  generatedAt: string;
}
