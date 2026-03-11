import Anthropic, { APIError, AuthenticationError } from '@anthropic-ai/sdk';

const MODEL = 'claude-sonnet-4-5';
const MAX_TOKENS = 8000;

const SYSTEM_PROMPT =
  'You are a slide deck generator. Follow the SKILL.md instructions exactly and return ONLY a complete, self-contained HTML file. Do not include markdown fences or any additional explanation.';

function stripMarkdownFences(text: string): string {
  return text
    .replace(/^```html\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function isHtmlDocument(text: string): boolean {
  const normalized = text.toLowerCase();
  return normalized.includes('<!doctype html') || normalized.includes('<html');
}

export async function validateClaudeKey(apiKey: string): Promise<void> {
  const anthropic = new Anthropic({ apiKey });
  await anthropic.models.list({ limit: 1 });
}

export function isClaudeUnauthorizedError(error: unknown): boolean {
  if (error instanceof AuthenticationError) {
    return true;
  }

  return error instanceof APIError && error.status === 401;
}

export async function generateSlides(
  skill: string,
  title: string,
  lastEdited: string,
  content: string,
  apiKey: string
): Promise<string> {
  const anthropic = new Anthropic({ apiKey });

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: `## SKILL.md (Slide Generation Rules)\n${skill}\n\n---\n\n## Notion Page Content\nTitle: ${title}\nLast edited: ${lastEdited}\n\n${content}\n\n---\n\nGenerate the slides HTML now.`
      }
    ]
  });

  const text = response.content
    .filter((block): block is { type: 'text'; text: string } => block.type === 'text')
    .map((block): string => block.text)
    .join('\n')
    .trim();

  const html = stripMarkdownFences(text);

  if (!isHtmlDocument(html)) {
    throw new Error('INVALID_HTML');
  }

  return html;
}
