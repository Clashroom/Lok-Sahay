# Lok Sahay — Frontend Architecture & Feature Summary

**Lok Sahay** (`लोक सहाय` / Intelligent Municipal & District Grievance Redressal Portal) is a multilingual, accessible React + TypeScript + Vite single-page web application for filing, tracking, and citizen-confirming civic grievances across districts and municipal wards.

---

## 1. Tech Stack, Architecture & Modular Config System

### Core Stack (`package.json`)
- **Framework & Routing:** React `19.3.1`, React DOM `19.3.1`, `react-router-dom` `7.18.6` (`BrowserRouter`, `Routes`, `Route` in `src/App.tsx`).
- **Build & Tooling:** Vite `8.3.6` (`@vitejs/plugin-react`), TypeScript `~7.0.2` (strict `tsc -b` with `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`), Tailwind CSS `4.3.5` (`@tailwindcss/vite`), `oxlint` `1.90.0`, `clsx`, `tailwind-merge`.
- **Iconography:** Zero `lucide-react` imports across `src/`. Icons are rendered via `@heroicons/react/24/outline` (`2.2.0`) and custom civic SVG components in `src/components/icons/GovIcons.tsx` (24 icons including `HandshakeGovIcon`, `DocumentGovIcon`, `SearchGovIcon`, `PencilEditGovIcon`, `GlobeGovIcon`, `UserGovIcon`, `ChevronRightGovIcon`, `ArrowLeftGovIcon`, `MicrophoneGovIcon`, `PaperAirplaneGovIcon`, `SparklesGovIcon`, `CheckCircleGovIcon`, `ShieldGovIcon`, `ClockGovIcon`, `MapPinGovIcon`, `TagGovIcon`, `PlayGovIcon`, `PauseGovIcon`, `AttachmentGovIcon`, `AlertTriangleGovIcon`, `RefreshGovIcon`, `ArrowRightGovIcon`, `PhoneCallGovIcon`, `HelpCircleGovIcon`).

### Typography, Theme & Root Styling (`index.html`, `src/index.css`)
- **Font Pairing (`index.html`):** Google Fonts `Plus Jakarta Sans` (400–800), `Noto Sans Devanagari` (400–800 for Hindi & Marathi script rendering), and `JetBrains Mono` (400–600 for Ticket IDs, timestamps, and numeric counters).
- **CSS Design Tokens (`src/index.css` `@theme`):**
  - `--font-sans` (`Plus Jakarta Sans` + `Noto Sans Devanagari` + system fallback) and `--font-mono` (`JetBrains Mono`).
  - Color palette: `--color-navy-950` (`#0B2545`), `--color-navy-900` (`#102E54`), `--color-navy-800` (`#16284F`), `--color-saffron-700` (`#9A3412`), `--color-saffron-600` (`#C2410C`), `--color-saffron-500` (`#EA580C`), `--color-canvas` (`#F7F9FC`), plus `--color-municipal-*`, `--color-civic-*`, and `--color-institutional-*` tokens.
  - Base enhancements: `html { scroll-behavior: smooth; }`, custom saffron text `::selection` (`#ffedd5` / `#7c2d12`), `:focus-visible` `2px solid #C2410C` outline (`outline-offset: 2px`), and styled subtle scrollbars.

### Modular Per-Page Config Architecture (`src/config/`)
All portal literals, routes, validation messages, limits, dropdown datasets, and seeded records are centralized in modular TypeScript config files and re-exported via `src/config/index.ts`:
- `src/config/siteConfig.ts`: `FONT_SCALE_PX` (`sm: '14px'`, `md: '16px'`, `lg: '20px'`), `LANGUAGE_OPTIONS` (`en`, `hi`, `mr`), `CONTACT_CHANNELS` (`tel:18002330244`, `https://wa.me/919152289244`, `mailto:support@loksahay.gov.in`, `tel:112`), `SITE_SETTINGS`, and `siteTranslations` (`common`, `topBar`, `nav`, `footer`, `modals`).
- `src/config/landingConfig.ts`: `LANDING_ROUTES` (`/intake`, `/tracker`, `#faqs`) and `landingTranslations` (`hero` headline, subtitle, CTAs, and 3 feature cards).
- `src/config/intakeConfig.ts`: `INTAKE_LIMITS` (`maxAttachmentBytes: 5 * 1024 * 1024`, `maxDescriptionChars: 1000`), `CATEGORY_KEYS` (8 municipal categories), `URGENCY_KEYS` (`Low`, `Medium`, `High`, `Critical`), `DISTRICTS` (10 Maharashtra districts with En/Hi/Mr labels), `SAMPLE_VOICE_TRANSCRIPTS`, `QUICK_DEMO_SCENARIOS` (Water main burst & Road pothole samples), and `intakeTranslations`.
- `src/config/trackerConfig.ts`: `TRACKER_SETTINGS` (`defaultShowcaseId: 'LOK-2026-98124'`, `maxRecentChips: 3`), `DEPARTMENT_LOCALIZATIONS` (9 department keys across `en`/`hi`/`mr`), `SEEDED_GRIEVANCES` (`LOK-2026-98124` and `LOK-2026-40192`), and `trackerTranslations`.
- `src/config/notFoundConfig.ts`: `NOT_FOUND_ROUTES` (`/`, `/intake`, `/tracker`) and `notFoundTranslations`.
- `src/config/index.ts`: Barrel re-exporting all 5 config modules.

### Shared State & Persistence
- **`src/context/AppContext.tsx` (`AppProvider`, `useApp`):**
  - Persisted `language` (`'en' | 'hi' | 'mr'`) in `localStorage` (`loksahay_language`) with automatic `document.documentElement.lang` updates.
  - Persisted `fontSize` (`'sm' | 'md' | 'lg'`) in `localStorage` (`loksahay_font_size`), dynamically updating `document.documentElement.style.fontSize` (`14px` / `16px` / `20px`) using `FONT_SCALE_PX`.
  - Global modal state (`activeModal: 'none' | 'faqs' | 'contact' | 'login'`, `openModal`, `closeModal`).
  - Unified `t: Translations` composed from `siteTranslations`, `landingTranslations`, `intakeTranslations`, `trackerTranslations`, and `notFoundTranslations`.
- **`src/services/grievanceStore.ts`:**
  - `localStorage`-backed grievance store (`loksahay_grievances_v1`) seeded with `SEEDED_GRIEVANCES` and draft store (`loksahay_intake_draft_v1`).
  - Exports `getAllGrievances()`, `getGrievanceById(id)` (case-insensitive trimmed lookup), `submitGrievance(data)` (generates unique `LOK-2026-XXXXX`, maps department/officer & SLA target, starts at `'Assigned'` with 4-step timeline), `updateGrievanceClosure(id, resolved, comment?)` (transitions `'Closed'` or `'Reopened'` with Executive Engineer escalation & chronological timeline append), `saveDraft(draftData)`, `loadDraft()`, and `clearDraft()`.
  - Localization helpers: `getLocalizedDept(deptOrKey, lang)`, `getLocalizedTime(ts, lang)`, and `getLocalizedSlaText(slaText, lang)`.

### Branding & Public Assets
- `public/`: `favicon.ico`, `favicon.png`, `favicon.svg`, `icons.svg`, and `lok-sahay-icon.png` (referenced in `index.html`).
- `src/assets/`: Official Lok Sahay branding (`lok-sahay-icon.png`, `lok-sahay-wordmark.png`, `lok-sahay-full.png`), national identity (`flag-india.svg`, `emblem-india.svg`), hero background (`hero-bg-full.jpg`), and footer graphics (`monuments-footer-silhouette.png`, `tricolor-footer-wave-clean.png`).

---

## 2. Global Chrome, Accessibility & Utility Controls

### Official Top Utility Bar (`src/components/common/TopGovBar.tsx`)
- **Skip Link:** `Skip to Main Content` (`#main-content`) rendered via `sr-only focus:not-sr-only` so keyboard users at every breakpoint (`390px` mobile and `1280px` desktop) reach main content on the first `Tab`.
- **Portal Identity:** Indian flag (`flag-india.svg`) alongside localized `t.topBar.brandTitle` (`Lok Sahay • Civic Redressal Portal`).
- **Global Language Switcher (`English | हिन्दी | मराठी`):** Accessible dropdown (`aria-haspopup="menu"`, `role="menu"`, `role="menuitemradio"`, `aria-checked`) positioned left of the font controls (`z-50`) so it never overlaps the Login button below, with outside-click and `Escape` dismissal. Synced globally across all pages via `AppContext`.
- **Root Font Scaling (`A-` / `A` / `A+`):** `min-h-[44px] min-w-[44px]` toggle buttons with `aria-pressed` active state scaling root `html` font size between `14px`, `16px`, and `20px` (125%).

### Main Navigation Bar (`src/components/common/MainNavbar.tsx`)
- **Civic Header & Lockup:** Sticky white header with dual `#C2410C` top/bottom border (`border-y-4`), linking `lok-sahay-icon.png` + `lok-sahay-wordmark.png` back to `/`.
- **Dynamic Active Route Indicator:** Uses `useLocation()` and `aria-current="page"` to underline active desktop links (`/`, `/intake`, `/tracker`) with a `#2563EB` bar and highlight active mobile links with a clean `bg-blue-50 text-[#0B2545]` pill.
- **Context-Aware FAQs Navigation:** Clicking `FAQs` on `/` smoothly scrolls to `#faqs`; clicking `FAQs` on subpages (`/intake`, `/tracker`, `*`) opens the `FAQs` modal without discarding page state.
- **Mobile Drawer:** `min-h-[44px]` Login button and hamburger toggle (`aria-expanded`, localized open/close labels) expanding a full-width mobile navigation menu.
- **Global Modals Mount:** Renders `<GlobalModals />` globally across every page using `MainNavbar`.

### Global Modals (`src/components/common/GlobalModals.tsx`)
- **Dialog Accessibility:** Full `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, automatic focus on open, `Tab`/`Shift+Tab` focus trapping, backdrop-click and `Escape` dismissal, and focus restoration on close.
- **FAQs Modal:** Expandable accordion (`aria-expanded`) covering SLA timelines, Marathi/Hindi/voice filing, Anonymous Mode encryption, and the Citizen Closure Confirmation Gate.
- **Contact Us / Citizen Helpdesk Modal:** Clickable `min-h-[44px]` channels wired to `CONTACT_CHANNELS`:
  - Toll-Free Helpline (`tel:18002330244` — `1800-233-0244`, 24×7)
  - WhatsApp Grievance Bot (`https://wa.me/919152289244` — `+91 91522-89244`)
  - Email Support (`mailto:support@loksahay.gov.in`)
  - Emergency Civic Control Room (`tel:112` — `1916 / 112`)
- **Portal Login Modal:**
  - `role="tablist"` with `ArrowLeft`/`ArrowRight` keyboard switching between **Citizen Login** (10-digit mobile number or `LOK-` Ticket ID + Request OTP flow) and **Municipal Officer** (Officer Portal ID + password).
  - Includes a Local Preview Mode banner (`t.modals.login.offlineNoticeTitle`) and inline `role="alert"` validation (`emptyCitizenError`, `invalidMobileError`, `emptyOfficerError`) preventing empty or malformed submissions.

### Official Footer (`src/components/common/BottomFooterStrip.tsx`)
- Deep navy (`#102E54`) civic footer with softly blended `monuments-footer-silhouette.png` (left) and `tricolor-footer-wave-clean.png` (right, gradient-masked into `#102E54` with zero rectangular edge seam).
- Three-column layout featuring Lok Sahay branding & accessibility note, `min-h-[44px]` quick navigation links (`Home`, `File a Grievance`, `Track Status`, `FAQs`, `Contact Us`), clickable `tel:18002330244` helpline link, national slogan (`Satyameva Jayate...`), and copyright notice.

---

## 3. Landing Page (`/`, `src/pages/LandingPage.tsx`)

- **Dynamic Title & Hash Scrolling:** Updates `document.title` by language and smoothly scrolls to `#faqs` when visiting `/#faqs`.
- **Hero Section (`src/components/hero/HeroSection.tsx`):**
  - Displays Parliament/civic background (`hero-bg-full.jpg`) behind a responsive soft white gradient scrim (`from-white/95 via-white/90` on mobile, `lg:from-white/95 lg:via-white/85 lg:to-transparent` on desktop) for crisp headline contrast.
  - Localized headline (`Your Voice, Our Priority` with `#C2410C` highlight), subtitle, and `min-h-[44px]` CTAs linking to `/intake` (`File a Grievance`) and `/tracker` (`Track Your Grievance`).
- **Key Features Grid (`src/components/hero/KeyFeaturesSection.tsx`):**
  - Centered divider heading (`Key Features`) and 3 responsive action cards (`File Your Grievance` -> `/intake`, `Track Your Complaint` -> `/tracker`, `Be a Part of a Responsive India` -> scrolls to `#faqs` or opens FAQs modal).
- **Dedicated FAQs Section (`src/components/hero/FaqSection.tsx`):**
  - Anchored at `id="faqs"` with `scroll-mt-24`, first FAQ expanded by default, `aria-expanded` / `aria-controls` / `role="region"` accordion cards, `#C2410C` active state accent, and bottom CTAs (`File a Grievance` link + `Contact Us` modal trigger).

---

## 4. Citizen Grievance Intake (`/intake`, `src/pages/IntakePage.tsx`)

- **Interactive 3-Step Guided Wizard:**
  - Clickable step indicator bar (`Step 1 of 3` / `Step 2 of 3` / `Step 3 of 3`) showing full labels (`Complaint details`, `Location & category`, `Review & submit`) on `sm+` and compact labels (`Details`, `Location`, `Review`) on mobile (`< sm`) so nothing truncates at `390px`. Completed steps display emerald checkmarks and screen-reader `(Done)` text.
  - Wizard footer controls (`min-h-[44px]`): `Previous Step` (`Back`), `Save Draft` (`whitespace-nowrap` so Hindi `ड्राफ्ट सहेजें` stays single-line), `Next Step`, and `Confirm & Submit to Municipal Office`.
- **Step 1 — Identity & Complaint Details:**
  - **Top Identity & Privacy Selector (`role="radiogroup"`):** Prominently positioned at the top of Step 1 (`Standard Citizen Filing` vs `Anonymous / Protected Filing` styled in `#0B2545` navy + `#C2410C` saffron shield). Enabling Anonymous Mode also displays a dismissible dark-navy confidentiality banner across steps.
  - **Type vs. Record Voice Note Tabs (`role="tablist"`):** Consistent `#0B2545` active styling, `role="tabpanel"`, `aria-controls`, and `ArrowLeft`/`ArrowRight` keyboard switching.
  - **Honest Voice Recording & Audio Playback:** Checks `navigator.mediaDevices?.getUserMedia` and `MediaRecorder` before starting any timer. Captures real audio `Blob` URLs when a microphone is available, or—when mic access is denied/unavailable—honestly displays `micUnavailableTitle` / `micUnavailableDesc` with an explicit `Insert Sample Voice Transcript` button generating a playable PCM WAV `Blob` (`createSimulatedWavBlob`) and `<audio controls />` playback bar labeled as simulated demo transcription.
  - **Description & Live Counter:** `textarea` enforced to `1000` characters (`INTAKE_LIMITS.maxDescriptionChars`) with `tabular-nums` live counter and inline `role="alert"` validation (minimum 10 characters).
  - **File Attachments:** Multi-file picker (`image/*,.pdf,.doc,.docx`) enforcing a 5 MB per-file limit (`INTAKE_LIMITS.maxAttachmentBytes`), displaying `fileTooLargeError` alerts for oversized files, and listing attached filenames with individual remove buttons.
- **Step 2 — Location & Classification:**
  - **Districts & Location:** Localized dropdown of 10 districts (`DISTRICTS`), required `Ward / Area` input (`role="alert"` validation), and optional `Nearest Landmark`.
  - **Categories & Urgency SLA:** Dropdown of 8 categories (`CATEGORY_KEYS`) and `Urgency & Target SLA` selector (`Low — 7 days`, `Medium — 48 hrs`, `High — 24 hrs`, `Critical — 12 hrs`) with properly associated `<label htmlFor="urgency-select">`.
  - **Vigilance Auto-Prompt:** Selecting `Vigilance & Harassment` while not in Anonymous Mode displays an inline `vigilanceAnonHint` banner with a one-click `File Anonymous Grievance` button.
- **Step 3 — Inline Review, Declaration & Submit:**
  - Structured inline review summary with Step 1 & Step 2 `Edit Form` jump links, attachment list, and filing identity badge.
  - Accessible `min-h-[44px]` accuracy declaration checkbox (`role="alert"` validation if unchecked on submit).
- **Draft Persistence & Full Reset:**
  - `Save Draft` writes form state to `localStorage` (`saveDraft`), triggers a `role="status"` toast, and auto-restores saved drafts on reload with an amber `Draft restored` banner and `Discard Draft` button (`clearDraft`).
- **Submission Success Modal:**
  - Focus-trapped, `Escape`-dismissible dialog displaying the generated `LOK-2026-XXXXX` ticket ID, localized SLA target, one-click `Copy Ticket ID` (`Copied!` feedback), `Track Status` link (`/tracker?id=...`), and `File Another` button that cleanly resets every field (including `category = ""` and `currentStep = 1`).
- **Assistance Sidebar & Hidden Demo Scenarios:**
  - Contains the Anonymous Mode quick card, 24×7 Helpdesk card (wired to `openModal('contact')`), privacy note, and unobtrusive `Load sample grievance` link (or `?demo=1` query param) revealing `Water main burst` and `Road pothole` sample autofills without mutating global language.

---

## 5. Grievance Status Tracker (`/tracker`, `src/pages/TrackerPage.tsx`)

- **Unified Page Shell & URL Lookup:** Uses `TopGovBar`, `MainNavbar`, and `BottomFooterStrip` plus a clean breadcrumb bar. Reads `?id=...` via `useSearchParams()` and defaults to `TRACKER_SETTINGS.defaultShowcaseId` (`LOK-2026-98124`) when no `?id=` param is present.
- **Ticket Search & Recovery States:**
  - Live uppercase-normalized search bar with `tabular-nums` formatting.
  - Empty submissions trigger an accessible `role="alert"` validation banner (`emptySearchError`) and hide stale ticket cards; unknown IDs render a `Grievance Ticket Not Found` card with `Show Sample Ticket` and `File a Grievance` actions.
  - Displays up to `3` clickable recent/saved ticket chips (`TRACKER_SETTINGS.maxRecentChips`) showing ticket ID and localized status badge.
- **Dynamic Localized Ticket Details & 4-Stage Timeline:**
  - Renders Ticket ID, Anonymous badge (if applicable), localized category, filed timestamp (`getLocalizedTime`), status badge, urgency badge, localized SLA (`getLocalizedSlaText`), district/ward/landmark, localized assigned department (`getLocalizedDept`) & officer name, complaint description, and attachment badges.
  - Milestone timeline renders emerald checkmarks for `completed` steps, pulsing amber clock icons for `active` steps, and neutral circular dot indicators for `pending` steps, with localized step titles/details/timestamps across `en`, `hi`, and `mr`.
- **State-Gated Citizen Closure Confirmation Gate:**
  - **Pending (`Received` / `Assigned` / `In Progress`):** Displays a calm awaiting-resolution notice (`closurePendingTitle` / `closurePendingDesc`) with **no** premature Yes/No closure buttons.
  - **Resolved (`Resolved`, e.g., seeded `LOK-2026-40192`):** Unlocks optional citizen feedback input and two `min-h-[44px]` actions:
    - `Yes, Issue Resolved (Confirm Closure)` -> sets status to `'Closed'`, updates timeline, persists to `localStorage`, and shows a read-only confirmation banner.
    - `No, Reopen Grievance` -> sets status to `'Reopened'`, escalates officer assignment to `Executive Engineer (Escalated Review)`, appends a chronological reopen milestone, persists to `localStorage`, and shows an escalation banner.
  - **Closed / Reopened:** Displays read-only `role="status"` outcome banners with localized timestamp and any recorded citizen comment.

---

## 6. Fallback Error Handling (`*` / 404, `src/pages/NotFoundPage.tsx`)

- Wildcard route (`<Route path="*" element={<NotFoundPage />} />` in `src/App.tsx`) renders a localized civic 404 recovery page wrapped in `TopGovBar`, `MainNavbar`, and `BottomFooterStrip`.
- Provides `min-h-[44px]` recovery links using `NOT_FOUND_ROUTES` back to Home (`/`), File a Grievance (`/intake`), and Track Grievance (`/tracker`).

---

## 7. Quality, Accessibility & Verification Highlights

- **WCAG AA Contrast & Typography:** Saffron action buttons and highlighted text upgraded from `#EA580C` (`3.56:1`) to `#C2410C` / `#9A3412` (`>= 5.1:1`), placeholder contrast set to `slate-500`, muted labels at `slate-600`+, and all `text-[10px]` / `text-[11px]` micro-sizes eliminated in favor of `rem`-based `text-xs`+ classes that scale cleanly up to `20px` (`A+`).
- **Mobile & Keyboard Accessibility:** All interactive controls across desktop (`1280x800`) and mobile (`390x844`) meet `>= 44px` touch target sizing (`0` controls `< 24x24px`, `0` mobile controls `< 44px` height), zero horizontal overflow, zero CLS, focus-trapped modals, `role="tablist"` arrow-key navigation, and an always-reachable `Skip to Main Content` link.
- **Clean Static & Automated E2E Verification:**
  - `npm run build` (`tsc -b && vite build`): 0 TypeScript or build errors.
  - `npm run lint` (`oxlint`): 0 errors across `src/`.
  - Zero `lucide-react` imports across `src/`.
  - Impeccable static audit (`impeccable detect --json src`): 0 findings (`[]`), with Design Health Score raised from `22/40` to `36/40` and `60/60` + `10/10` Playwright E2E checks passing across desktop and mobile with 0 console or network errors.
