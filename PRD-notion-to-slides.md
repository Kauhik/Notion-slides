# PRD: Notion → Slides (On-Demand Web App)

**Version:** 1.0  
**Target deploy:** Vercel (Next.js)  
**Author:** TKrobot / Tinkertanker  
**Status:** Ready for implementation

---

## 1. Overview

A lightweight web app where a user pastes a Notion page URL and receives a fully-rendered, interactive HTML slide deck — generated on-demand using the Notion REST API and Claude API. The slide conversion logic lives in a `SKILL.md` file inside the repo, which can be updated independently to change how slides are generated without touching application code.

---

## 2. Problem Statement

Tinkertanker maintains curriculum and training content in Notion. Converting those pages into slide decks for classes requires manually recreating content. There is no automated way to go from a Notion page URL → presentation-ready slides that reflects the latest version of the content.

---

## 3. Goals

- User pastes a Notion page URL → receives a polished HTML slide deck within seconds
- No manual copy-paste of content required
- Slides always reflect the latest version of the Notion page (on-demand fetch)
- Slide generation style can be updated by editing `SKILL.md` — no code changes needed
- Deployable to Vercel with zero infrastructure management

---

## 4. Non-Goals

- No user accounts or authentication system
- No persistent storage of generated slides
- No real-time sync / webhook-based updates (on-demand only)
- No Notion write-back (read-only integration)
- No multi-page / database support in v1

---

## 5. User Flow

```
1. User opens the web app
2. User enters their Notion Integration Token (API key)
3. User enters their Claude API key
4. User pastes a Notion page URL
5. User clicks "Generate Slides"
6. App fetches Notion page content via Notion REST API
7. App reads SKILL.md from the repo (server-side)
8. App sends [SKILL.md + Notion content] to Claude API
9. Claude returns a complete HTML slide deck
10. App displays the slides in an iframe OR triggers a download
11. User can also copy the raw HTML
```

---

## 6. Architecture

### 6.1 Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14+ (App Router) |
| Backend | Next.js API Routes (serverless functions) |
| Hosting | Vercel (free hobby tier) |
| Notion integration | Notion REST API v1 (official SDK: `@notionhq/client`) |
| Slide generation | Anthropic Claude API (`claude-sonnet-4-5` or latest) |
| Slide style rules | `skills/SKILL.md` (file in repo, read server-side) |

### 6.2 Directory Structure

```
notion-to-slides/
├── app/
│   ├── page.tsx                  # Main UI — form + preview
│   ├── api/
│   │   └── generate/
│   │       └── route.ts          # POST endpoint: fetch Notion + call Claude
│   └── layout.tsx
├── skills/
│   └── SKILL.md                  # Slide generation rules (editable independently)
├── lib/
│   ├── notion.ts                 # Notion API helpers (fetch page + blocks)
│   ├── claude.ts                 # Claude API helper (send prompt, return HTML)
│   └── blocks-to-text.ts         # Convert Notion block objects → clean text
├── public/
├── package.json
├── .env.local                    # For local dev: NOTION_TOKEN, ANTHROPIC_API_KEY
└── vercel.json
```

### 6.3 Data Flow

```
POST /api/generate
  Body: { notionUrl, notionToken, claudeApiKey }
        ↓
  1. Extract page ID from notionUrl
  2. Fetch page metadata: GET /v1/pages/{pageId}
  3. Fetch blocks recursively: GET /v1/blocks/{pageId}/children (paginated)
  4. Convert blocks → structured plain text (blocks-to-text.ts)
  5. Read skills/SKILL.md from filesystem (fs.readFileSync)
  6. Build Claude prompt: SKILL.md instructions + Notion content
  7. POST to Anthropic /v1/messages, model: claude-sonnet-4-5
  8. Extract HTML from response
  9. Return { html } to frontend
        ↓
  Frontend renders HTML in iframe or triggers download
```

---

## 7. Notion API Integration

### 7.1 Authentication

The user provides their own **Notion Internal Integration Token** (format: `ntn_...` or `secret_...`). This is passed client-side to the API route and used as a Bearer token for that request only. It is **never stored** server-side.

```
Authorization: Bearer {notionToken}
Notion-Version: 2022-06-28
```

### 7.2 Page Setup Requirement (User Responsibility)

Before using the app, the user must:
1. Go to [notion.so/my-integrations](https://notion.so/my-integrations)
2. Create a new integration → copy the token
3. On each Notion page they want to convert: click **Share → Invite** → select their integration

This is a one-time setup per page. The app should clearly explain this in the UI.

### 7.3 API Calls Made

**Step 1 — Get page title and metadata**
```
GET https://api.notion.com/v1/pages/{page_id}
```
Returns: `properties.title`, `last_edited_time`

**Step 2 — Get page content blocks (recursive)**
```
GET https://api.notion.com/v1/blocks/{page_id}/children?page_size=100
```
Returns: array of block objects. If `has_children: true`, recursively fetch that block's children.

### 7.4 Block Types to Handle

| Notion Block Type | Conversion |
|---|---|
| `heading_1` | → `# Heading` |
| `heading_2` | → `## Heading` |
| `heading_3` | → `### Heading` |
| `paragraph` | → plain text paragraph |
| `bulleted_list_item` | → `- bullet` |
| `numbered_list_item` | → `1. item` |
| `toggle` | → heading + indented children |
| `callout` | → `> callout text` |
| `code` | → ` ```code block``` ` |
| `divider` | → `---` |
| `child_page` | → skip (don't recurse into sub-pages) |
| `image` | → `[Image: caption]` (skip actual image in v1) |
| `table` | → markdown table |

### 7.5 Rate Limits

Notion API allows an average of 3 requests/second. For pages with deeply nested content, add a small delay between recursive block fetches (100ms). For v1, assume pages are not extremely deep.

---

## 8. Claude API Integration

### 8.1 Authentication

User provides their own **Anthropic API key**. Passed to the API route and used for that request only. Never stored.

### 8.2 Model

Use `claude-sonnet-4-5` (or the latest Sonnet model available). Do not use Opus for cost reasons; Sonnet is sufficient for HTML generation.

### 8.3 Prompt Construction

```
System:
  You are a slide deck generator. Read the SKILL.md instructions carefully and follow them exactly.
  Return ONLY a complete, self-contained HTML file. No explanation, no markdown fences, no preamble.

User:
  ## SKILL.md (Slide Generation Rules)
  {contents of skills/SKILL.md}

  ---

  ## Notion Page Content
  Title: {page title}
  Last edited: {last_edited_time}

  {converted block text}

  ---

  Generate the slides HTML now.
```

### 8.4 Response Handling

Claude returns raw HTML. Extract it as a string and return to the frontend. If the response is wrapped in markdown fences (` ```html `), strip them before returning.

### 8.5 Max Tokens

Set `max_tokens: 8000` to allow for a full HTML file with many slides.

---

## 9. SKILL.md — The Slide Generation Rules File

### 9.1 Location

```
skills/SKILL.md
```

### 9.2 Role

This file contains all the instructions Claude uses to convert Notion content into slides. It defines:
- Slide structure rules (how to split content into slides)
- Design style (colours, fonts, layout)
- Quality rules (max bullets per slide, max words per bullet)
- HTML template structure

### 9.3 How It's Used

The API route reads it at request time using `fs.readFileSync('skills/SKILL.md', 'utf8')`. This means updates to the file take effect on the next deploy without touching any application logic.

### 9.4 Updating the Skill

To change how slides look or behave:
1. Edit `skills/SKILL.md` in the repo
2. Push to GitHub
3. Vercel auto-deploys
4. Next generation uses the new rules

The SKILL.md bundled with this repo is the one built for Tinkertanker's educational style (teal/orange, DM Sans + DM Serif Display).

---

## 10. Frontend UI

### 10.1 Page Layout

Single-page app. Two states: **Input Form** and **Slide Preview**.

**Input Form (default state):**
```
┌─────────────────────────────────────┐
│  🎓 Notion → Slides                 │
│                                     │
│  Notion Integration Token           │
│  [________________________]         │
│                                     │
│  Claude API Key                     │
│  [________________________]         │
│                                     │
│  Notion Page URL                    │
│  [________________________]         │
│                                     │
│  [ Generate Slides ]                │
│                                     │
│  ℹ️ How to set up your integration  │
└─────────────────────────────────────┘
```

**Slide Preview state (after generation):**
```
┌─────────────────────────────────────┐
│  ← Back   "Page Title" — 12 slides  │
│                                     │
│  ┌───────────────────────────────┐  │
│  │                               │  │
│  │   [SLIDE CONTENT IFRAME]      │  │
│  │                               │  │
│  └───────────────────────────────┘  │
│                                     │
│  [ ⬇ Download HTML ]  [ 📋 Copy ]  │
└─────────────────────────────────────┘
```

### 10.2 UX Details

- API keys shown as password fields (masked)
- Keys are stored in `sessionStorage` only — cleared when tab closes, never sent to any server except as headers in the generation request
- Loading state: spinner + "Fetching Notion content..." → "Generating slides..." messages
- Error states: invalid URL, 401 (token wrong / page not shared), API errors — all shown clearly
- "How to set up" expander explains the Notion integration setup steps

### 10.3 Slide Preview

Render the returned HTML inside a sandboxed `<iframe>` with `srcdoc` attribute. The iframe should be 16:9 ratio, matching the slide dimensions.

### 10.4 Download

Trigger a browser download of the HTML file using:
```js
const blob = new Blob([html], { type: 'text/html' });
const url = URL.createObjectURL(blob);
// trigger download link
```

---

## 11. Environment Variables

For local development (`.env.local`), users can pre-fill their keys so they don't enter them in the form every time:

```
NOTION_TOKEN=ntn_...           # optional: pre-fills Notion token field
ANTHROPIC_API_KEY=sk-ant-...   # optional: pre-fills Claude key field
```

On Vercel, these can be set in the Vercel dashboard under Project Settings → Environment Variables. If set, the form fields are pre-filled and masked.

---

## 12. Security Considerations

- API keys are **never logged** server-side
- API keys are **never stored** in any database or file
- API keys live in `sessionStorage` client-side only
- The `/api/generate` route accepts keys as request headers, not query params (no URL logging)
- Rate-limit the API route to 10 requests/minute per IP using Vercel's edge middleware

---

## 13. Error Handling

| Error | User-facing message |
|---|---|
| Invalid Notion URL format | "Please paste a valid Notion page URL (e.g. notion.so/...)" |
| Notion 401 | "Notion token is invalid, or this page hasn't been shared with your integration. See setup guide." |
| Notion 404 | "Page not found. Check the URL and that the integration has access." |
| Empty page | "This page has no content to convert." |
| Claude API error | "Slide generation failed. Check your Claude API key and try again." |
| Response not HTML | "Claude returned an unexpected response. Try again." |

---

## 14. v1 Scope / v2 Ideas

### v1 (ship this)
- Single page URL → HTML slides
- User-provided API keys (session only)
- Download + copy HTML output
- SKILL.md-driven generation

### v2 (future)
- URL shortener / shareable slide links (requires storage)
- Multiple SKILL.md themes selectable in UI
- Batch: convert all pages under a Notion parent
- Cached output with "Regenerate" button showing last-edited timestamp
- OAuth-based Notion auth (no token copy-paste)

---

## 15. Acceptance Criteria

- [ ] User can enter Notion token + Claude key + URL and receive HTML slides
- [ ] Slides render correctly in the iframe preview
- [ ] HTML can be downloaded and opened standalone in a browser
- [ ] Updating `skills/SKILL.md` and redeploying changes slide output without code changes
- [ ] Invalid/missing token shows a clear error
- [ ] Page that is not shared with integration shows a clear error
- [ ] App works on mobile (responsive form layout)
- [ ] No API keys are logged or stored beyond the request lifetime

---

## 16. Implementation Notes for Codex

- Use **Next.js 14 App Router** with TypeScript
- Use **`@notionhq/client`** (official Notion JS SDK) for API calls — do not hand-roll fetch calls
- Use **`@anthropic-ai/sdk`** for Claude API calls
- Read `skills/SKILL.md` using `fs.readFileSync` inside the API route — this works on Vercel serverless
- The `skills/` directory must be included in the Vercel build output — add it to `vercel.json` if needed
- Use **Tailwind CSS** for styling the frontend
- The iframe `srcdoc` approach for previewing HTML is preferred over `blob:` URLs for security
- Keep the API route simple — no streaming needed; wait for full response before returning
- Add a `vercel.json` with `{ "functions": { "app/api/**": { "maxDuration": 30 } } }` to allow enough time for Claude to respond
