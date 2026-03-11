---
name: notion-to-slides
description: >
  Convert any Notion page into a beautiful HTML slide deck.
  Triggers when the user asks to turn Notion content into slides,
  presentations, or slideshows. Works in Claude Code with Notion MCP.
allowed-tools: [Read, Write, Bash, mcp__notion__notion-fetch, mcp__notion__notion-search]
---

# Notion → HTML Slides Skill

This skill reads a Notion page and converts it into a polished, self-contained HTML slide deck.

---

## When This Skill Activates

Activate when the user says things like:
- "Turn my Notion page into slides"
- "Convert this Notion URL to a presentation"
- "Make slides from my Notion notes"
- "Create a slideshow from [Notion URL]"

---

## Step-by-Step Workflow

### Step 1 — Fetch the Notion Page

Use the `notion-fetch` tool with the page URL or ID provided by the user.

```
notion-fetch({ id: "<notion_url_or_id>" })
```

If the user hasn't given a URL, use `notion-search` to find the right page:
```
notion-search({ query: "<topic user mentioned>" })
```

---

### Step 2 — Analyse the Content

Read through the fetched content and identify:
- **Page title** → becomes the cover slide title
- **H1 headings** → each becomes a new slide title
- **H2/H3 headings** → become slide sub-sections
- **Bullet points / numbered lists** → become slide content bullets
- **Paragraphs** → become slide body text (keep to 3-4 lines max per slide)
- **Tables** → become visual table slides
- **Bold text** → highlight as key points
- **Code blocks** → become code slides with syntax highlighting

**Slide splitting rule**: Create a new slide for every H1 heading. If there are no H1s, split by logical topic every ~150 words.

---

### Step 3 — Choose a Theme

Ask the user which theme they want, OR default to `educational` for educational content:

| Theme | Description |
|-------|-------------|
| `educational` | Clean teal/white, good for teaching |
| `corporate` | Navy/grey, professional |
| `bold` | Dark background, high contrast |
| `minimal` | Pure white, typography-focused |

---

### Step 4 — Generate the HTML File

Create a single self-contained `.html` file with:
- Embedded CSS (no external dependencies)
- Slide navigation (arrow keys + click)
- Slide counter (e.g. "3 / 12")
- Cover slide with title + subtitle
- Content slides with consistent layout
- Final "Thank You" or summary slide

**File naming**: `<page-title-slug>-slides.html`

Use this template structure:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>{PAGE_TITLE} — Slides</title>
  <style>
    /* Theme CSS variables go here */
    /* Slide layout CSS goes here */
  </style>
</head>
<body>
  <div class="slideshow">
    <!-- Cover slide -->
    <div class="slide cover active">
      <h1>{PAGE_TITLE}</h1>
      <p class="subtitle">{SUBTITLE_OR_DATE}</p>
    </div>

    <!-- Content slides — one per H1/topic -->
    <div class="slide">
      <h2>{SLIDE_TITLE}</h2>
      <ul>
        <li>{BULLET_1}</li>
        <li>{BULLET_2}</li>
      </ul>
    </div>

    <!-- More slides... -->

  </div>

  <!-- Navigation -->
  <div class="controls">
    <button id="prev">←</button>
    <span id="counter">1 / {TOTAL}</span>
    <button id="next">→</button>
  </div>

  <script>
    // Keyboard + click navigation
    let current = 0;
    const slides = document.querySelectorAll('.slide');
    const counter = document.getElementById('counter');

    function show(n) {
      slides[current].classList.remove('active');
      current = (n + slides.length) % slides.length;
      slides[current].classList.add('active');
      counter.textContent = `${current + 1} / ${slides.length}`;
    }

    document.getElementById('next').onclick = () => show(current + 1);
    document.getElementById('prev').onclick = () => show(current - 1);
    document.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') show(current + 1);
      if (e.key === 'ArrowLeft') show(current - 1);
    });
  </script>
</body>
</html>
```

---

### Step 5 — Output

Save the file and tell the user:
- The filename and location
- How to open it (double-click or `open <filename>.html`)
- Keyboard controls (← → arrow keys)
- How to export to PDF (File > Print > Save as PDF in browser)

---

## Quality Rules

- Maximum **6 bullet points** per slide
- Maximum **25 words** per bullet point
- Never put raw paragraphs of text on slides — always break into bullets
- Every slide must have a title
- Keep the cover slide clean — title + subtitle only
- Use the Notion page's own headings as slide titles wherever possible

---

## Example Invocation

User: "Turn my Notion page https://notion.so/abc123 into slides"

Claude:
1. Fetches the page via notion-fetch
2. Analyses structure
3. Generates `my-page-title-slides.html`
4. Tells user the file is ready and how to use it

---

## Dependencies

No external libraries needed. Pure HTML/CSS/JS only.

Optional enhancement: If the user wants PDF output, instruct them to:
```
Open the HTML file in Chrome → File → Print → Save as PDF → Layout: Landscape
```
