# Surya Vara Prasad N — Portfolio Website

**Full-Stack AI Engineer | Gen & Agentic AI, Python, React.js**  
Bengaluru, India · [LinkedIn](https://www.linkedin.com/in/surya-nesanuru/) · [GitHub](https://github.com/SuryaNesanuru) · [LeetCode](https://leetcode.com/u/SuryaNesanuru/) · [suryavaraprasad.dev@gmail.com](mailto:suryavaraprasad.dev@gmail.com)

Live (once GitHub Pages is enabled): `https://suryanesanuru.github.io/Surya_AI_portfolio_2027/`

A minimal, responsive portfolio showcasing **5.2+ years** of Generative AI, enterprise RAG, agentic workflow, and full-stack engineering work across **HP Inc**, **Caterpillar**, **Bed Bath & Beyond (TCS)**, and **Advanced Infoscan**. Built with plain HTML, CSS, and JavaScript—no build step required—and includes a **browser-native Local AI Resume Agent** and a **printable HTML resume**.

---

## Key Features

- **58 Technical Skills** organized across 6 domains: Generative AI & LLMs, Programming Languages, Frontend Development, Backend & API Development, Vector Databases & Search, and Cloud, DevOps & Tools.
- **Built-in Local AI Resume Agent (`assistant/local-agent.js`)**: Floating **"Ask Surya AI"** widget at the bottom-right of the UI running a 100% client-side **Hybrid RAG pipeline** (zero API keys, works offline / on GitHub Pages):
  - Indexes live `data/*.json` files and all rendered skills from the `#skills` DOM.
  - Combines **BM25-lite** scoring, bigram matching, title/entity boosts, and domain synonym expansion.
  - Supports multi-turn follow-up context (e.g., asking about HP DQ Governance, then *"What metrics did it achieve?"*).
  - Enforces anti-hallucination guardrails (never fabricates private or out-of-scope details).
  - Includes a collapsible **Agent Trace** drawer (intent, retrieved chunks, latency), clickable source-section pills, copy button, and dynamic follow-up chips.
- **Printable Resume (`resume.html`)**: Clean single-page resume linked from **View / Save Resume** with a **Print / Save as PDF** button.
- **Light & Dark Themes**: System-aware theme switcher with liquid-glass navigation pills and mobile floating tab bar.
- **Custom Brand Assets**: Real profile headshot and company logos (HP, Caterpillar, TCS, Infoscan Solutions).

---

## How the Content Works

Editable content lives in `data/` as JSON. `script.js` fetches these files on load and renders each section dynamically:

| File | What it controls |
| --- | --- |
| `data/profile.json` | Name, role, location, experience years, education, About summary, hero typing phrases, profile card skills, contact links |
| `data/experience.json` | Work history with company logos, dates (`periodText` or `start`/`end`), `ongoing` flag, highlights, and tech tags |
| `data/projects.json` | Enterprise and personal AI projects (`featured: true` shows in **Projects**; `visible: false` hides an entry) |
| `data/certifications.json` | All 7 certifications with issuer, exam codes, tags, and themed card styling |
| `data/achievements.json` | Production impact metrics and mentorship highlights |
| `data/building.json` | Optional **Currently Building** cards (section auto-hides when empty) |
| `data/stats.json` | Optional GitHub / LeetCode stats file |

---

## Running Locally

Because the site fetches `data/*.json`, serve it over HTTP rather than opening `index.html` directly:

```bash
python -m http.server 4173
```

Then visit `http://localhost:4173`.

---

## Publishing on GitHub Pages

1. Push the repository to `https://github.com/SuryaNesanuru/Surya_AI_portfolio_2027`.
2. Open **Settings → Pages** in the GitHub repo.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select **`main`** and **`/ (root)`**, and click **Save**.
4. Your site will be live at `https://suryanesanuru.github.io/Surya_AI_portfolio_2027/` in about a minute.

> **Note:** If you plan to use the optional browser CMS (`admin/config.yml`) or the live-stats GitHub Action (`.github/workflows/update-stats.yml`), update `repo`, `site_url`, and handles inside those files to point to `SuryaNesanuru/Surya_AI_portfolio_2027` and `SuryaNesanuru` first.

---

## Repository Structure

```text
Surya_AI_portfolio_2027/
├── index.html                        # Main page, 58 skills, and floating AI agent UI
├── resume.html                       # Standalone printable resume (Save as PDF)
├── style.css                         # Light/dark design system, brand themes, agent widget styles
├── script.js                         # Data loader, dynamic rendering, agent UI wiring, animations
├── assistant/
│   └── local-agent.js                # Browser-native Hybrid RAG AI Resume Agent
├── data/                             # Editable JSON content (profile, experience, projects, certs, etc.)
├── assets/                           # Profile photo, company logos (HP, CAT, TCS, Infoscan), favicon
├── admin/                            # Optional Sveltia CMS config (update repo URL before use)
├── scripts/update-stats.mjs          # Optional LeetCode/GitHub stats updater script
└── .github/workflows/update-stats.yml
```
