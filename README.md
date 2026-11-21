# 🇮🇳 Lok Sahay (लोक सहाय)

### *Aapli Samasya • Aamcha Prayas (आपली समस्या • आमचा प्रयास)*

[![HackFusion 4.0](https://img.shields.io/badge/Hackathon-HackFusion%204.0-FF9933?style=for-the-badge&logo=shield)](https://hackfusion.in)
[![Civic Tech](https://img.shields.io/badge/Domain-Civic%20Tech%20%7C%20GovTech-138808?style=for-the-badge)](https://india.gov.in)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-000080?style=for-the-badge&logo=react)](Frontend/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python-009688?style=for-the-badge&logo=fastapi)](Backend/)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

An **Intelligent, Transparent, and Accountable Civic Grievance Redressal Ecosystem** built specifically for District Administrative Offices and Municipal Corporations.

---

## 🌟 Vision & Impact

Public grievance redressal mechanisms frequently suffer from multi-day triage delays, manual categorization bottlenecks, lost duplicate complaints, and a total lack of transparent status tracking for citizens.

**Lok Sahay** re-architects public grievance handling through:
1. **Zero-Friction Multilingual Intake**: Supports typing or recording voice notes in Marathi (मराठी), Hindi (हिन्दी), and English with automatic dialect recognition and summarization.
2. **AI-Powered Incident Clustering**: Automatically detects duplicates and clusters localized issues (e.g., 40 calls regarding a single water main burst aggregated into one high-priority municipal work order).
3. **Automated Department Routing & SLA Tracking**: Real-time assignment to responsible municipal ward officers with strict countdown timers and automatic escalation matrices.
4. **Transparent Citizen Closure Gate**: Prevents premature case closures by requiring citizen verification and satisfaction sign-off before resolution confirmation.
5. **Official Civic Aesthetics**: Compliant with National Informatics Centre (NIC) and Government of India civic design guidelines, featuring official Lok Sahay brand lockups, national color palettes, and full WCAG accessibility.

---

## 📁 Repository Layout

```text
Code/
├── Frontend/                 # React 19 + TypeScript + Tailwind CSS v4 Single Page App
│   ├── src/
│   │   ├── assets/           # Official Lok Sahay brand lockup, icons, and hero visuals
│   │   ├── components/       # Civic UI components (Navbar, Banners, Cards, Modals)
│   │   ├── pages/
│   │   │   ├── LandingPage.tsx   # Indian Government Civic Portal Home
│   │   │   ├── IntakePage.tsx    # 15-Item Structured Grievance Filing (Text & Voice)
│   │   │   └── TrackerPage.tsx   # Milestone Resolution Tracker & Citizen Closure Gate
│   │   └── ...
│   ├── public/               # Favicons, high-res web icons, and static assets
│   ├── package.json          # Frontend dependencies & scripts
│   └── vite.config.ts        # Vite 8 build & bundler configuration
│
├── Backend/                  # Python / FastAPI Redressal & AI Microservice Engine
│   ├── README.md             # Architecture specifications, API endpoints, and schema
│   └── ...                   # (Backend implementation underway)
│
├── .gitignore                # Global git exclusion rules (Node, Python, build, screenshots)
├── .gitattributes            # Cross-platform line normalization
└── README.md                 # Primary project overview
```

---

## 🚀 Quickstart Guide

### Running the Frontend Locally

```bash
# 1. Navigate to the Frontend directory
cd Frontend

# 2. Install dependencies
npm install

# 3. Start local development server
npm run dev
```

The application will launch at `http://localhost:5173`.

### Verifying Production Build

```bash
cd Frontend
npm run build
```

---

## 🎨 Branding & Identity

- **Name**: Lok Sahay (लोक सहाय)
- **Tagline**: Aapli Samasya • Aamcha Prayas (आपली समस्या • आमचा प्रयास)
- **Visual Identity**: Official Ashoka Chakra three-citizen emblem resting in a supportive civic hand with tricolor aura.
- **Color Palette**:
  - 🟠 **Saffron / Orange**: `#EA580C` / `#C2410C`
  - 🔵 **Deep Navy**: `#0F172A` / `#1E293B`
  - ⚪ **Civic Crisp White / Slate**: `#F8FAFC`
  - 🟢 **Redressal Green**: `#15803D`

---

## 👥 Team & Submission

- **Hackathon**: HackFusion 4.0
- **Organization**: Clashroom
- **Repository**: [https://github.com/Clashroom/Lok-Sahay](https://github.com/Clashroom/Lok-Sahay)

---

*Dedicated to accessible, transparent, and responsive public governance.*
