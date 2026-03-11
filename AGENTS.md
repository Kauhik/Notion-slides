# AGENTS.md — Notion → Slides

This file defines the rules, architecture, and conventions for AI agents (Codex, Claude Code, etc.) working on this codebase. Read this before making any changes.

---

## Project Purpose

A Next.js web app deployed on Vercel. Users paste a Notion page URL + their API keys → the app fetches the Notion content, reads `skills/SKILL.md`, sends both to Claude, and returns a complete HTML slide deck.

---

## Repository Structure

```
notion-to-slides/
├── app/
│   ├── page.tsx                  # Main UI page (input form + slide preview)
│   ├── layout.tsx                # Root layout with metadata
│   └── api/
│       └── generate/
│           └── route.ts          # POST /api/generate — core backend logic
├── skills/
│   └── SKILL.md                  # Slide generation rules (DO NOT hardcode these in code)
├── lib/
│   ├── notion.ts                 # Notion API: fetchPage(), fetchBlocks()
│   ├── claude.ts                 # Claude API: generateSlides(skill, content)
│   └── blocks-to-text.ts         # Convert Notion block objects → plain text
├── components/
│   ├── ApiKeyForm.tsx            # Input form component
│   └── SlidePreview.tsx          # Iframe preview + download controls
├── public/
├── .env.local                    # Local dev env vars (never commit)
├── vercel.json                   # Vercel config (function timeout)
├── AGENTS.md                     # ← you are here
└── package.json
```

---

## Critical Architecture Rules

### 1. SKILL.md is the source of truth for slide design

The file `skills/SKILL.md` contains all slide generation instructions. **Never hardcode slide design logic, prompts about layout, colour, or structure into TypeScript files.**

The API route reads it at runtime:
```ts
import fs from 'fs';
import path from 'path';

const skillPath = path.join(process.cwd(), 'skills', 'SKILL.md');
const skill = fs.readFileSync(skillPath, 'utf8');
```

This allows the slide style to be updated by editing `SKILL.md` without touching application code.

### 2. API keys are never stored

- Notion token and Claude API key come from the request body
- They are used immediately and discarded after the request
- They must never be logged (`console.log`, error messages, etc.)
- They must never be written to any file, database, or external service

### 3. The Notion SDK must be used — no raw fetch

Use `@notionhq/client` for all Notion API calls. Do not hand-roll `fetch` calls to `api.notion.com`.

```ts
import { Client } from '@notionhq/client';

const notion = new Client({ auth: notionToken });
const page = await notion.pages.retrieve({ page_id: pageId });
const blocks = await notion.blocks.children.list({ block_id: pageId });
```

### 4. Blocks must be fetched recursively

Notion pages can have nested blocks (e.g. toggle lists with children). The block fetch must recurse into any block where `has_children === true`, unless it is a `child_page` block (skip those).

```ts
async function fetchBlocksRecursively(notion: Client, blockId: string): Promise<BlockObjectResponse[]> {
  const response = await notion.blocks.children.list({ block_id: blockId, page_size: 100 });
  const blocks: BlockObjectResponse[] = [];
  for (const block of response.results) {
    blocks.push(block as BlockObjectResponse);
    if ((block as BlockObjectResponse).has_children && block.type !== 'child_page') {
      const children = await fetchBlocksRecursively(notion, block.id);
      blocks.push(...children);
    }
  }
  return blocks;
}
```

### 5. Claude must return raw HTML only

The Claude prompt must instruct the model to return ONLY a complete HTML file — no markdown fences, no explanation text. Strip any accidental fences from the response before returning to the frontend:

```ts
let html = response.content[0].text;
html = html.replace(/^```html\n?/, '').replace(/\n?```$/, '').trim();
```

### 6. Vercel function timeout

The `/api/generate` route can take 15–30 seconds (Notion fetch + Claude generation). Set a sufficient timeout in `vercel.json`:

```json
{
  "functions": {
    "app/api/generate/route.ts": {
      "maxDuration": 60
    }
  }
}
```

---

## Key Files — What Each Does

### `app/api/generate/route.ts`
The only backend endpoint. Accepts `POST` with body:
```ts
{
  notionUrl: string;     // full Notion page URL
  notionToken: string;   // user's Notion integration token
  claudeApiKey: string;  // user's Anthropic API key
}
```

Returns:
```ts
{
  html: string;          // complete self-contained HTML slide deck
  pageTitle: string;     // page title for display
  slideCount: number;    // estimated slide count (optional)
}
```

Steps inside the route:
1. Parse `notionUrl` → extract `pageId`
2. Call `lib/notion.ts → fetchPage(pageId, notionToken)` → get title + last edited
3. Call `lib/notion.ts → fetchBlocks(pageId, notionToken)` → get all blocks recursively
4. Call `lib/blocks-to-text.ts → blocksToText(blocks)` → convert to plain text
5. Read `skills/SKILL.md` from filesystem
6. Call `lib/claude.ts → generateSlides(skill, title, content, claudeApiKey)` → get HTML
7. Return `{ html, pageTitle }`

### `lib/notion.ts`
Exports:
- `fetchPage(pageId, token)` → returns `{ title, lastEdited }`
- `fetchBlocks(pageId, token)` → returns `BlockObjectResponse[]` (recursive)
- `extractPageId(url)` → parses a Notion URL to extract the page ID UUID

### `lib/blocks-to-text.ts`
Exports:
- `blocksToText(blocks)` → returns a plain text string with markdown-like formatting

Block type mapping:
```
heading_1       → # text
heading_2       → ## text
heading_3       → ### text
paragraph       → text\n
bulleted_list_item → - text
numbered_list_item → 1. text
toggle          → ## text (children indented)
callout         → > text
code            → ```lang\ncode\n```
divider         → ---
table_row       → | cell | cell |
image           → [Image: caption]
child_page      → (skip)
```

### `lib/claude.ts`
Exports:
- `generateSlides(skill, title, lastEdited, content, apiKey)` → returns HTML string

Uses `@anthropic-ai/sdk`. Model: `claude-sonnet-4-5`. Max tokens: `8000`.

System prompt: instructs Claude to return only a raw HTML file.
User message: SKILL.md content + page content.

### `skills/SKILL.md`
Read-only from code perspective. Contains slide design instructions. Only humans edit this file.

### `app/page.tsx`
Client component. Two UI states managed with `useState`:
- `'form'` — show ApiKeyForm
- `'preview'` — show SlidePreview with the returned HTML

Stores keys in `sessionStorage` for convenience (cleared on tab close).

### `components/ApiKeyForm.tsx`
Form with three inputs: Notion token (password), Claude key (password), Notion URL (text). Submit triggers `POST /api/generate`. Shows loading states and errors.

### `components/SlidePreview.tsx`
Renders the HTML in a sandboxed `<iframe srcdoc={html}>`. Shows page title, download button, copy button, and back button.

---

## Conventions

### TypeScript
- Strict mode enabled (`tsconfig.json`: `"strict": true`)
- All functions must have explicit return types
- No `any` types — use proper Notion SDK types (`BlockObjectResponse`, `PageObjectResponse`, etc.)

### Error Handling
- API route must catch all errors and return structured JSON: `{ error: string, code: string }`
- Frontend must display error messages clearly — never swallow errors silently
- Specific error codes:
  - `INVALID_URL` — cannot parse Notion URL
  - `NOTION_UNAUTHORIZED` — 401 from Notion (bad token or page not shared)
  - `NOTION_NOT_FOUND` — 404 from Notion
  - `EMPTY_PAGE` — page has no blocks
  - `CLAUDE_ERROR` — Claude API call failed
  - `INVALID_HTML` — Claude response did not contain HTML

### Styling
- Use Tailwind CSS utility classes only
- No inline styles in JSX except for dynamic values (e.g. iframe dimensions)
- Tinkertanker brand: teal `#1A9E8F`, orange `#F4784A`

### No External State Management
- `useState` and `sessionStorage` only — no Redux, Zustand, Context for v1

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `NOTION_TOKEN` | Optional | Pre-fills Notion token in form (local dev) |
| `ANTHROPIC_API_KEY` | Optional | Pre-fills Claude key in form (local dev) |

Neither is required for production — users provide their own keys in the form.

---

## What NOT to Do

- ❌ Do not store API keys anywhere (logs, DB, files, env vars in production)
- ❌ Do not hardcode slide design instructions in TypeScript — they belong in `SKILL.md`
- ❌ Do not use raw `fetch` for Notion API — use `@notionhq/client`
- ❌ Do not use `dangerouslySetInnerHTML` for the slide preview — use `<iframe srcdoc>`
- ❌ Do not recurse into `child_page` blocks (would fetch unrelated sub-pages)
- ❌ Do not add new npm dependencies without checking if the existing SDK already covers the need
- ❌ Do not modify `skills/SKILL.md` from application code — it is a human-editable config file

---

## Local Development

```bash
npm install
cp .env.local.example .env.local   # fill in optional keys
npm run dev
# open http://localhost:3000
```

## Deploy to Vercel

```bash
npm install -g vercel
vercel --prod
```

Or connect the GitHub repo to Vercel for automatic deploys on push.
