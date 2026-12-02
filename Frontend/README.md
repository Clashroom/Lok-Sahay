# Lok Sahay — Frontend

**Lok Sahay (लोक सहाय)** is a multilingual civic grievance redressal portal designed for municipal and district administration, enabling citizens to file issues, track resolution progress, and confirm closures transparently across **English**, **हिन्दी**, and **मराठी**.

---

## Tech Stack

| Layer | Technology | Version / Notes |
|---|---|---|
| **UI Framework** | React + TypeScript | `react` `^19.3.1`, `typescript` `~7.0.2` |
| **Build Tool** | Vite | `vite` `^8.3.6` with `@vitejs/plugin-react` |
| **Styling** | Tailwind CSS v4 | `tailwindcss` `^4.3.5` (`@tailwindcss/vite`, `postcss`, `autoprefixer`) |
| **Routing** | React Router DOM | `react-router-dom` `^7.18.6` |
| **Animations** | Motion | `motion` `^14.14.0` (respects `prefers-reduced-motion`) |
| **Icons** | Heroicons + Custom SVGs | `@heroicons/react` `^2.2.0` & `src/components/icons/GovIcons.tsx` |
| **Utilities** | `clsx` + `tailwind-merge` | Conditional class merging (`src/lib/utils.ts`) |
| **Linting** | Oxlint | `oxlint` `^1.90.0` (`.oxlintrc.json`) |

---

## Key Application Routes

- **`/`** — Civic landing portal (`HeroSection`, `KeyFeaturesSection`, `CivicMetricsAndFlowSection`, `FaqSection`, `ContactSection`, `BottomFooterStrip`)
- **`/intake`** — Guided Chat Assistant, Voice Note preview, and 3-Step Grievance Intake Wizard with automatic coordinate detection (`navigator.geolocation`) and protected anonymous filing
- **`/tracker`** — Two-column live Grievance Tracker (`TrackerSidebar`, `TrackerStatusPanel`, `TrackerFeedbackCard` 1–10 slider, and `TrackerTimeline` lifecycle view)
- **`/about`** — Portal workflow and SLA transparency overview
- **`/officer/*`** — Officer dashboard, review queue, SLA alerts, incident clusters, and case detail management
- **`/admin/*`** — Policy configuration, audit logs, and trace inspection

---

## Directory Structure

```text
Frontend/
├── public/
│   └── _redirects               # SPA fallback rules (Netlify / Cloudflare Pages)
├── scripts/
│   └── build-seed.mjs           # Seed dataset generator
├── src/
│   ├── assets/                  # Brand logos, icons, and civic photography
│   ├── components/
│   │   ├── common/              # TopGovBar, MainNavbar, GlobalModals, BottomFooterStrip
│   │   ├── hero/                # LandingPreloader, HeroSection, KeyFeaturesSection, etc.
│   │   ├── icons/               # GovIcons custom accessible SVG library
│   │   ├── layout/              # OfficerLayout
│   │   ├── shared/              # StatusBadge, SlaProgress, StarBorder, Skeleton, etc.
│   │   └── tracker/             # TrackerSidebar, TrackerStatusPanel, TrackerFeedbackCard, TrackerTimeline
│   ├── config/                  # Localized copy and route configuration
│   ├── context/                 # AppContext (language, font scale, session state)
│   ├── data/seed/               # Local synthetic seed datasets
│   ├── hooks/                   # Intake draft & state hooks
│   ├── lib/                     # Motion presets and class utilities
│   ├── pages/                   # Citizen, Officer, and Admin route pages
│   ├── services/                # Local data repository, clock simulation, auth session
│   └── types/                   # Domain TypeScript definitions
├── vercel.json                  # SPA rewrite rules (Vercel)
├── vite.config.ts               # Vite + React + Tailwind configuration
└── package.json
```

---

## Local Development

```bash
npm install
npm run dev
```

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite development server with HMR |
| `npm run build` | Type-check (`tsc -b`) and build production bundle into `dist/` |
| `npm run lint` | Run `oxlint` across `src/` |
| `npm run preview` | Preview the production `dist/` build locally |
| `npm run seed` | Regenerate local seed data (`scripts/build-seed.mjs`) |

---

## Frontend Hosting Configuration

The project includes SPA rewrite configurations for static hosts (`vercel.json` and `public/_redirects`) so client-side routes resolve cleanly on refresh:

- **Root Directory**: `Frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
