# Lok Sahay (लोक सहाय)
### *Aapli Samasya • Aamcha Prayas (आपली समस्या • आमचा प्रयास)*
**Intelligent Grievance Redressal System (District / Municipal Edition)**  
*Built for HackFusion 4.0 Hackathon*

---

![React](https://img.shields.io/badge/React-19.3.1-blue?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-blue?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.3-38B2AC?logo=tailwind-css&logoColor=white)
![Heroicons](https://img.shields.io/badge/Icons-Heroicons_v2-0F172A)
![WCAG](https://img.shields.io/badge/Accessibility-WCAG_AA%2FAAA-059669)

---

## 📌 Project Overview

**Lok Sahay (लोक सहाय)** is an Agentic AI-powered Grievance Redressal System engineered specifically for Indian municipal corporations and district offices. Traditional grievance portals suffer from complex forms, English-only barriers, duplicate ticket flooding, missed SLAs, and lack of transparency. 

Lok Sahay transforms civic problem resolution through:
1. **Multilingual Voice & Text Intake**: Citizens can speak or type their concerns in **Marathi (मराठी)**, **Hindi (हिंदी)**, or **English**, with automated language detection and voice-note transcription.
2. **Category Master Enforcement**: Strict, deterministic rule matching (15 municipal categories) defining department jurisdictions, SLA time limits, and sensitivity flags.
3. **SLA Countdown & Incident Clustering**: Groups semantic duplicates into unified incidents (e.g., Ward 12 Water Pipeline Burst linked to 38 complainants without dropping a single citizen).
4. **Whistleblower & Sensitive Case Protection**: Complete PII masking (names, phone numbers, Aadhaar numbers) and confidential filing mode for corruption and harassment reports.
5. **Citizen Closure Confirmation Gate**: Prevents false department mark-as-resolved cases by asking the citizen: *"Was your issue resolved?"* with automated reopen capability.

---

## 🏛️ Application Modules & Screens

### 1. Official Civic Landing Page (`/`)
- **1:1 Alignment with Indian Government Civic Design**: Official header bar, dual civic orange accent framing (`border-y-4 border-[#EA580C]`), State Emblem & Lok Sahay brand lockup.
- **Hero Landscape**: Majestic Sansad Bhavan (Parliament) panoramic background with fluttering Tricolour and flowing ribbon wave.
- **Elevated Key Feature Pills**: Quick navigation cards for *File Your Grievance*, *Track Your Complaint*, and *Be a Part of a Responsive India*.
- **Config-Driven**: All headlines, subtitles, links, and literals can be edited in [`src/config/heroConfig.ts`](./src/config/heroConfig.ts).

### 2. Citizen Grievance Intake Experience (`/intake`)
Structured per a 15-item civic intake skeleton:
- **Language Switcher**: Instant localization toggle between **English**, **हिन्दी**, and **मराठी**.
- **Input Mode Selector**:
  - `[Type Your Complaint]`: Text input with live character counter (`0 / 1000`).
  - `[Record a Voice Note]`: Microphone input simulation with audio waveform playback preview.
- **Location Hierarchy**: District dropdown, Ward/Area input, and Landmark specification.
- **Category & Urgency Classification**: 15 Category Master options with dynamic SLA resolution targets (Low 7d, Medium 48h, High 24h, Critical 12h).
- **Sensitive Issue Sidebar**: Whistleblower anonymous grievance filing with automated identity encryption.
- **Review & Confirmation Modal**: Inspect all fields before municipal dispatch.
- **Citizen Support & Helpdesk**: Direct access to 24x7 toll-free helpline (`1800-233-0244`), WhatsApp bot, and email desk.

### 3. Grievance Status Tracker (`/tracker`)
- **Live Ticket Lookup**: Instant lookup by reference code (e.g. `LOK-2026-98124`).
- **Milestone Resolution Timeline**:
  1. *Grievance Filed & Verified* (via Multilingual Voice Intake).
  2. *Auto-Triaged & Classified* (under Category Master policy).
  3. *Field Repair Crew Dispatched* (assigned to on-duty Junior Engineer).
  4. *Closure & Citizen Confirmation* (active SLA countdown meter).
- **Citizen Closure Confirmation**: Prompts citizen for satisfaction; one-click reopen if issue persists.

---

## 🛠️ Tech Stack & Constraints

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | **React 19 + TypeScript** | Component architecture and type-safety |
| **Build Tool** | **Vite 8** | Lightning-fast HMR and production bundle optimization |
| **Styling** | **Tailwind CSS v4** | Modern GovTech utility-first styling (`@tailwindcss/vite`) |
| **Routing** | **React Router DOM v7** | Client-side declarative routing (`/`, `/intake`, `/tracker`) |
| **Iconography** | **@heroicons/react + Custom SVGs** | **Strict Constraint**: Zero `lucide-react` icons used |
| **Utilities** | **clsx + tailwind-merge** | Safe conditional class composition (`cn`) |

---

## 📂 Project Structure

```
Frontend/
├── public/
│   ├── favicon.ico              # Multi-resolution ICO (16, 32, 48, 64px)
│   ├── favicon.png              # 64x64 crisp PNG favicon
│   └── lok-sahay-icon.png       # High-res Apple touch icon
├── src/
│   ├── assets/
│   │   ├── lok-sahay-icon.png   # Circular Lok Sahay logo (citizens, chakra, wave)
│   │   ├── lok-sahay-wordmark.png # Official wordmark ("लोक Sahay • Aapli Samasya")
│   │   ├── hero-bg-full.jpg     # 1024x342 panoramic Parliament landscape
│   │   ├── emblem-india.svg     # State Emblem of India (Lion Capital)
│   │   └── flag-india.svg       # National Flag of India
│   ├── components/
│   │   ├── common/
│   │   │   ├── TopGovBar.tsx    # Official top utility header & accessibility
│   │   │   ├── MainNavbar.tsx   # Brand navbar with dual orange borders
│   │   │   └── BottomFooterStrip.tsx # Patriotic footer strip
│   │   ├── hero/
│   │   │   ├── HeroSection.tsx  # Hero banner & action buttons
│   │   │   └── KeyFeaturesSection.tsx # 3 Elevated key feature pills
│   │   └── icons/
│   │       └── GovIcons.tsx     # Custom accessible SVG iconography
│   ├── config/
│   │   └── heroConfig.ts        # Centralized literal & brand configuration
│   ├── data/
│   │   └── mockData.ts          # Category Master, demo scenarios & mock tickets
│   ├── lib/
│   │   └── utils.ts             # Centralized cn() utility
│   ├── pages/
│   │   ├── LandingPage.tsx      # Main portal landing page
│   │   ├── IntakePage.tsx       # 15-item multilingual grievance intake form
│   │   └── TrackerPage.tsx      # Real-time grievance tracking timeline
│   ├── App.tsx                  # BrowserRouter & Route configuration
│   ├── main.tsx                 # Application entry point
│   └── index.css                # Tailwind CSS v4 entrypoint
├── Progress.md                  # Comprehensive iteration tracker & roadmap
├── package.json                 # Dependencies & project scripts
├── tsconfig.json                # TypeScript project configuration
├── vite.config.ts               # Vite configuration with Tailwind CSS plugin
└── README.md                    # Project documentation
```

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.x or higher (v20+ recommended)
- **npm**: v9.x or higher

### Installation & Local Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/<your-username>/lok-sahay.git
   cd lok-sahay/Code/Frontend
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open your browser at **`http://localhost:5173`**.

4. **Build for production**:
   ```bash
   npm run build
   ```
   Generates a production-ready, minified bundle in the `dist/` folder in ~180ms.

5. **Preview production build**:
   ```bash
   npm run preview
   ```

---

## 🎯 HackFusion 4.0 Pitch Deck Alignment

| Pitch Deck Slide | Screen / Feature | Location in Codebase |
|---|---|---|
| **Slide 6** | Plain-language timeline & citizen closure confirmation | [`src/pages/TrackerPage.tsx`](./src/pages/TrackerPage.tsx) |
| **Slide 7** | Incident clustering, duplicate grouping & hotspot alert | [`src/data/mockData.ts`](./src/data/mockData.ts) (`INC-892`) |
| **Slide 8** | Sensitive issue flagging, PII masking & review queue | [`src/pages/IntakePage.tsx`](./src/pages/IntakePage.tsx) (Anonymous Mode) |
| **Slide 9** | Multilingual Marathi voice/text intake & structured draft | [`src/pages/IntakePage.tsx`](./src/pages/IntakePage.tsx) (Marathi Scenario) |
| **Slide 10** | Explainability panel, Category Master rule lookup | [`src/data/mockData.ts`](./src/data/mockData.ts) (`CATEGORY_MASTER`) |

---

## 📜 License

Developed for **HackFusion 4.0**. Distributed under the **MIT License**.
