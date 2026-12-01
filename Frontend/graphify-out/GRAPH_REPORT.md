# Graph Report - Frontend  (2026-12-01)

## Corpus Check
- 104 files · ~119,488 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 1, .ico 1, .eps 1)

## Summary
- 547 nodes · 1555 edges · 26 communities (22 shown, 4 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 41 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Officer & Admin Data Repo
- React Router & Visual Chrome
- Intake Wizard & Chat Flow
- Project Package Dependencies
- Officer Layout & Route Guards
- Shared UI Table & Timeline
- Status Badges & GovIcons
- TypeScript App Config
- CSV Seed Build Pipeline
- TypeScript Node Config
- Landing Page & WCAG Polish
- Brand Lockup & National Emblems
- Parliament Hero Visual Iterations
- Global i18n & AppContext
- Modular Config & Progress Log
- Site Config & Global Modals
- Footer Silhouettes & Tricolor Wave
- Core Routes & Closure Gate
- Project Docs & Redressal Specs
- Legacy Mock Data Structures
- Oxlint Rules Configuration
- HTML Entrypoint & Feature Summary
- Root TypeScript Project References
- Custom Civic SVG Iconography
- Monorepo Scaffolding Milestone
- Unused Isometric Hero Graphic

## God Nodes (most connected - your core abstractions)
1. `IntakePage()` - 31 edges
2. `TrackerContent()` - 31 edges
3. `react` - 28 edges
4. `useApp()` - 27 edges
5. `react-router-dom` - 25 edges
6. `OfficerLayout()` - 25 edges
7. `CaseDetailPage()` - 25 edges
8. `RequireRole()` - 23 edges
9. `@heroicons/react` - 22 edges
10. `MainNavbar()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `Default Vite Favicon SVG (Lightning Bolt)` --semantically_similar_to--> `Vite Logo SVG with Dark-Mode Parentheses`  [INFERRED] [semantically similar]
  public/favicon.svg → src/assets/vite.svg
- `Lok Sahay Source Standalone Icon PNG` --semantically_similar_to--> `Lok Sahay Public Standalone Icon PNG`  [INFERRED] [semantically similar]
  src/assets/lok-sahay-icon.png → public/lok-sahay-icon.png
- `P1: WCAG AA Contrast Failures & Undersized Touch Targets` --references--> `TopGovBar (src/components/common/TopGovBar.tsx)`  [EXTRACTED]
  .impeccable/critique/2026-11-30T19-49-56Z__src.md → FRONTEND_SUMMARY.md
- `P0: Simulated Voice Deception & Buried Anonymous Mode` --references--> `IntakePage (src/pages/IntakePage.tsx)`  [EXTRACTED]
  .impeccable/critique/2026-11-30T19-49-56Z__src.md → FRONTEND_SUMMARY.md
- `P0: Premature & Always-Active Closure Gate` --references--> `TrackerPage (src/pages/TrackerPage.tsx)`  [EXTRACTED]
  .impeccable/critique/2026-11-30T19-49-56Z__src.md → FRONTEND_SUMMARY.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Citizen Grievance Intake, Persistence & Tracking Flow** — frontend_summary_intakepage, src_config_intakeconfig, frontend_summary_appcontext, frontend_summary_grievancestore, frontend_summary_trackerpage [EXTRACTED 1.00]
- **Global Civic Chrome & Accessibility Shell** — frontend_summary_topgovbar, frontend_summary_mainnavbar, frontend_summary_globalmodals, frontend_summary_bottomfooterstrip, frontend_summary_wcag_aa_accessibility [EXTRACTED 1.00]
- **UI/UX Audit-to-Polish Evolution (22/40 to 36/40)** — impeccable_critique_2026_11_30t19_49_56z_src_doc, impeccable_critique_2026_11_30t20_13_26z_src_doc, frontend_summary_theme_tokens, frontend_summary_closure_gate, frontend_summary_wcag_aa_accessibility [INFERRED 0.95]
- **Lok Sahay Brand Lockup & Favicon Asset Family** — src_assets_lok_sahay_full_lockup, src_assets_lok_sahay_icon_emblem, src_assets_lok_sahay_wordmark_lockup, public_lok_sahay_icon_emblem, public_favicon_lok_sahay_icon [INFERRED 0.95]
- **Indian National & Civic Emblem Motifs** — src_assets_flag_india_national_flag, src_assets_emblem_india_state_emblem, src_assets_emblem_crop_state_emblem, src_assets_lok_sahay_icon_emblem [INFERRED 0.85]
- **Vite + React Starter Scaffold Icon Assets** — public_favicon_vite_bolt_svg, public_icons_svg_sprite_sheet, src_assets_react_logo, src_assets_vite_logo [INFERRED 0.85]
- **Parliament Hero Backdrop Iteration Series** — src_assets_hero_banner_full_hero_mockup, src_assets_parliament_hero_raw_crop, src_assets_parliament_crop_tight_crop, src_assets_parliament_clean_cropped_banner, src_assets_parliament_full_height_faded_crop, src_assets_parliament_hero_faded_left_fade, src_assets_parliament_expanded_clean_crop, src_assets_parliament_clean_faded_clean_fade, src_assets_hero_bg_parliament_parliament_photo_fade, src_assets_hero_bg_full_parliament_backdrop [INFERRED 0.85]
- **Indian Monuments Skyline Asset Variants** — src_assets_monuments_strip_monuments_raw_strip, src_assets_monuments_footer_silhouette_monuments_footer_silhouette, src_assets_monuments_hero_silhouette_monuments_hero_silhouette, src_assets_monuments_silhouette_navy_monuments_silhouette_navy, src_assets_monuments_silhouette_white_monuments_silhouette_white [INFERRED 0.95]
- **BottomFooterStrip Visual Asset Composition** — src_components_common_bottomfooterstrip, src_assets_monuments_footer_silhouette_monuments_footer_silhouette, src_assets_tricolor_footer_wave_clean_tricolor_wave_clean, src_assets_footer_reference_footer_reference_banner [INFERRED 0.95]

## Communities (26 total, 4 thin omitted)

### Community 0 - "Officer & Admin Data Repo"
Cohesion: 0.06
Nodes (68): MaskedField(), CaseDetailPage(), appendAuditLog(), approveCase(), buildUnifiedCases(), CATEGORIES, CATEGORY_BY_ID, confirmIncidentGroup() (+60 more)

### Community 1 - "React Router & Visual Chrome"
Cohesion: 0.10
Nodes (46): react, react-router-dom, BottomFooterStrip(), getFocusableElements(), GlobalModalContent(), GlobalModals(), isValidCitizenInput(), MainNavbar() (+38 more)

### Community 2 - "Intake Wizard & Chat Flow"
Cohesion: 0.07
Nodes (61): ArrowRightGovIcon(), MicrophoneGovIcon(), PaperAirplaneGovIcon(), CATEGORY_KEYS, DISTRICTS, INTAKE_FEATURE_FLAGS, INTAKE_LIMITS, IntakePhase2Copy (+53 more)

### Community 3 - "Project Package Dependencies"
Cohesion: 0.06
Nodes (44): dependencies, clsx@^2.1.1, @heroicons/react@^2.2.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.6, tailwind-merge@^3.7.0, description (+36 more)

### Community 4 - "Officer Layout & Route Guards"
Cohesion: 0.18
Nodes (35): @heroicons/react, App(), OfficerLayout(), AccessibleDataTable(), ColumnDef, AiSuggestionLabel(), EmptyState(), PolicyBadge() (+27 more)

### Community 5 - "Shared UI Table & Timeline"
Cohesion: 0.12
Nodes (22): ClockGovIcon(), SparklesGovIcon(), AccessibleDataTableProps, AgentTimeline(), AgentTimelineProps, AgentTimelineStep, AiSuggestionLabelProps, ConfidenceMeter() (+14 more)

### Community 6 - "Status Badges & GovIcons"
Cohesion: 0.18
Nodes (20): AlertTriangleGovIcon(), CheckCircleGovIcon(), MapPinGovIcon(), RefreshGovIcon(), ShieldGovIcon(), TagGovIcon(), ErrorState(), ErrorStateProps (+12 more)

### Community 7 - "TypeScript App Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "CSV Seed Build Pipeline"
Cohesion: 0.16
Nodes (15): assertUniqueIds(), buildAggregates(), __dirname, __filename, FILES, FRONTEND_ROOT, isOpenStatus(), main() (+7 more)

### Community 9 - "TypeScript Node Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 10 - "Landing Page & WCAG Polish"
Cohesion: 0.18
Nodes (11): BottomFooterStrip (src/components/common/BottomFooterStrip.tsx), FaqSection (src/components/hero/FaqSection.tsx), HeroSection (src/components/hero/HeroSection.tsx), KeyFeaturesSection (src/components/hero/KeyFeaturesSection.tsx), LandingPage (src/pages/LandingPage.tsx), Tailwind @theme Design Tokens (src/index.css), WCAG AA Contrast, rem Scaling & 44px Touch Targets, Pre-Polish UI/UX Critique (22/40 Acceptable) (+3 more)

### Community 11 - "Brand Lockup & National Emblems"
Cohesion: 0.18
Nodes (13): Lok Sahay Public Favicon PNG (Standalone Icon Mark), Default Vite Favicon SVG (Lightning Bolt), Starter SVG Icon Sprite Sheet (6 Symbols), Lok Sahay Public Standalone Icon PNG, State Emblem of India Cropped PNG (Satyameva Jayate), Emblem of India Vector SVG (Lion Capital), Flag of India Vector SVG (Tricolor & Ashoka Chakra), Lok Sahay Civic Brand Identity (Bilingual Lockup & Citizen-Support Motif) (+5 more)

### Community 12 - "Parliament Hero Visual Iterations"
Cohesion: 0.19
Nodes (12): Hero Banner UI Mockup (hero-banner-full.jpg), Your Voice, Our Priority Hero Copy & CTAs, Active Hero Backdrop (hero-bg-full.jpg), Sansad Bhavan & Tricolor Ribbon Visual Motif, Parliament Photo Backdrop (hero-bg-parliament.jpg), Parliament Crop with Bottom Features Artifact (parliament-clean.jpg), Clean Left-Faded Parliament Asset (parliament-clean-faded.png), Tight Parliament Crop with Left/Bottom Text Artifacts (parliament-crop.png) (+4 more)

### Community 13 - "Global i18n & AppContext"
Cohesion: 0.20
Nodes (11): intakeTranslations, landingTranslations, AppContext, AppContextValue, AppProvider(), FaqItem, FontSize, getInitialFontSize() (+3 more)

### Community 14 - "Modular Config & Progress Log"
Cohesion: 0.18
Nodes (8): AppContext (src/context/AppContext.tsx), Modular Per-Page Config Architecture (src/config/), TopGovBar (src/components/common/TopGovBar.tsx), src/config/heroConfig.ts (Initial Centralized Config), NOT_FOUND_ROUTES, NotFoundTranslation, notFoundTranslations, SiteLanguage

### Community 15 - "Site Config & Global Modals"
Cohesion: 0.18
Nodes (9): GlobalModals (src/components/common/GlobalModals.tsx), CONTACT_CHANNELS, FaqConfigItem, FONT_SCALE_PX, LANGUAGE_OPTIONS, SITE_SETTINGS, SiteFontSize, siteTranslations (+1 more)

### Community 16 - "Footer Silhouettes & Tricolor Wave"
Cohesion: 0.24
Nodes (11): Government Footer Reference Banner (PNG), Sabka Saath, Sabka Vikas, Sabka Vishwas Motif, Government Footer Reference Strip (JPG), Monuments Footer Silhouette (Sky Blue PNG), Monuments Hero Silhouette (Pale Grey-Blue PNG), Monuments Silhouette (Dark Navy PNG), Monuments Silhouette (White-Filled PNG), Indian Monuments Architectural Skyline Motif (+3 more)

### Community 17 - "Core Routes & Closure Gate"
Cohesion: 0.27
Nodes (8): src/App.tsx Router Configuration, Citizen Closure Confirmation Gate, grievanceStore (src/services/grievanceStore.ts), IntakePage (src/pages/IntakePage.tsx), MainNavbar (src/components/common/MainNavbar.tsx), NotFoundPage (src/pages/NotFoundPage.tsx), TrackerPage (src/pages/TrackerPage.tsx), Iterations 1-13: Landing Alignment, Branding & 15-Item Intake Skeleton

### Community 18 - "Project Docs & Redressal Specs"
Cohesion: 0.29
Nodes (7): Planned Officer Command, Duplicate Matrix & Explainability Modules, Category Master Enforcement (15 Municipal Categories), Incident Clustering & Duplicate Grouping (#INC-892), Lok Sahay (HackFusion 4.0 District/Municipal Grievance Portal), src/data/mockData.ts (Category Master & Demo Scenarios), src/lib/utils.ts (cn Class Utility), Whistleblower PII Masking & Confidential Filing

### Community 19 - "Legacy Mock Data Structures"
Cohesion: 0.29
Nodes (6): CATEGORY_MASTER, INTAKE_SCENARIOS, IntakeChatMessage, IntakeScenario, MunicipalCategory, StructuredGrievanceDraft

### Community 20 - "Oxlint Rules Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 21 - "HTML Entrypoint & Feature Summary"
Cohesion: 0.50
Nodes (3): Lok Sahay Favicon & Apple Touch Icon, src/main.tsx Application Entry, index.html Entrypoint

## Knowledge Gaps
- **22 isolated node(s):** `Lok Sahay Favicon & Apple Touch Icon`, `src/main.tsx Application Entry`, `src/components/icons/GovIcons.tsx`, `BottomFooterStrip (src/components/common/BottomFooterStrip.tsx)`, `Planned Officer Command, Duplicate Matrix & Explainability Modules` (+17 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 158 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `React Router & Visual Chrome` to `Officer & Admin Data Repo`, `Intake Wizard & Chat Flow`, `Project Package Dependencies`, `Officer Layout & Route Guards`, `Shared UI Table & Timeline`, `Status Badges & GovIcons`, `Global i18n & AppContext`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **What connects `Lok Sahay Favicon & Apple Touch Icon`, `src/main.tsx Application Entry`, `src/components/icons/GovIcons.tsx` to the rest of the system?**
  _22 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Officer & Admin Data Repo` be split into smaller, more focused modules?**
  _Cohesion score 0.06394027913015254 - nodes in this community are weakly interconnected._
- **Why does `react-router-dom` connect `React Router & Visual Chrome` to `Officer & Admin Data Repo`, `Intake Wizard & Chat Flow`, `Project Package Dependencies`, `Officer Layout & Route Guards`, `Shared UI Table & Timeline`, `Status Badges & GovIcons`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `React Router & Visual Chrome` be split into smaller, more focused modules?**
  _Cohesion score 0.09617706237424548 - nodes in this community are weakly interconnected._
- **Why does `IntakePage (src/pages/IntakePage.tsx)` connect `Core Routes & Closure Gate` to `Intake Wizard & Chat Flow`, `Project Docs & Redressal Specs`, `Modular Config & Progress Log`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `Intake Wizard & Chat Flow` be split into smaller, more focused modules?**
  _Cohesion score 0.06558118498417007 - nodes in this community are weakly interconnected._