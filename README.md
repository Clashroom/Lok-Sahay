# Lok Sahay (लोक सहाय)

### *Aapli Samasya • Aamcha Prayas (आपली समस्या • आमचा प्रयास)*

**Agentic AI for Intelligent Grievance Redressal — District & Municipal Office Edition**

[![Domain](https://img.shields.io/badge/Theme-Agentic_AI_for_Public_Governance-138808?style=for-the-badge)](https://github.com/Clashroom/Lok-Sahay)
[![Team](https://img.shields.io/badge/Team-Clashroom-0B2545?style=for-the-badge)](https://github.com/Clashroom/Lok-Sahay)
[![Links](https://img.shields.io/badge/Prototype_%26_Docs-linktr.ee%2Floksahay-C2410C?style=for-the-badge)](https://linktr.ee/loksahay)

> **One-Line Problem Statement:** Citizens cannot reliably get grievances heard, routed, and resolved in their own language because conventional portals force them to submit and wait, while overloaded officers cannot catch duplicates, delays, or sensitive cases early enough.

Lok Sahay transforms a traditional submit-and-wait grievance portal into an inspectable, multilingual, human-in-the-loop **Agentic AI Redressal Ecosystem**. It behaves like an expert grievance officer—understanding text and voice complaints in **Marathi, Hindi, and English**, consulting similar past cases, clustering duplicates into unified incidents, enforcing deterministic policy rules, predicting SLA delays, routing cases autonomously, and keeping humans in full control of risk.

---

## Core Design Principles

1. **Rules Decide Safety; AI Helps with Language** — Department routing, SLAs, and sensitivity flags come strictly from a data-driven **Category Master** table, never from the language model's opinion.
2. **Humans Stay in Control of Risk** — Low-confidence classifications and sensitive categories (such as harassment or corruption) are always routed to a human review queue with reasoning attached and are never auto-closed.
3. **Everything Is Inspectable** — Every decision step is traced in **Langfuse** (with masked data) and every access or action is recorded in an append-only audit log.

---

## Problems Identified & Stakeholders Served

### Conventional Portal Failure Modes
- **Language Barriers**: Forms assume formal English or Hindi; citizens speaking Marathi or preferring voice abandon complaints or submit vague text.
- **Mis-routing**: Free-text complaints are tagged incorrectly and bounce between departments.
- **Duplicate Flooding**: Multiple residents reporting the same issue create separate tickets or get silently closed without updates.
- **No Institutional Memory**: Recurring faults in a ward go unnoticed because past resolutions are never consulted.
- **Late SLA Detection**: Deadlines are noticed only after a breach occurs.
- **Sensitive Cases at Risk & Silent Closures**: Harassment or corruption reports risk mishandling, while premature closures leave citizens with no way to contest unresolved work.

### Who Benefits

| Stakeholder | Core Need Addressed |
|---|---|
| **Citizen** | File easily in Marathi, Hindi, or English (text or voice), track plain-language status, and confirm or reopen closures |
| **Sensitive-Issue Complainant** | Privacy, PII masking, anonymous filing option, and guaranteed human review |
| **Grievance Officer** | Structured pre-filled tickets, similar past cases as evidence, confidence scores, and one-click approve or override |
| **Department Head** | Early SLA delay warnings (50%, 80%, breach) and ward-level hotspot alerts |
| **District Administration & Auditors** | Full append-only audit trail, explainable routing traces, and consistent policy enforcement |

---

## End-to-End Agentic Architecture

```text
1. Citizen (Voice or Text) ──► 2. Speech-to-Text & Language Detection (Marathi / Hindi / English)
                                        │
                                        ▼
3. Safety Pre-Check (Mask PII with Presidio, Prompt-Injection Screening)
                                        │
                                        ▼
4. Intake Agent (Follow-up questions → Structured draft: category, location, urgency)
                                        │
                                        ▼
5. Policy Agent (Category Master → Department, SLA days, Sensitivity flag)
                                        │
                                        ▼
6. Memory Agent (RAG over past cases & resolutions)
                                        │
                                        ▼
7. Duplicate Agent (Semantic, ward & time-window clustering into incidents)
                                        │
                                        ▼
8. Prediction Engine (SLA breach & recurrence risk estimation)
                                        │
                                        ▼
                          9. Decision Gate: Sensitive or Unsure?
                            ├── Yes ──► 10. Human Review (Never auto-closed) ──► 11. Officer Decision
                            └── No  ──► Auto-Route (High confidence) ─────────────┤
                                                                                  ▼
                                                               12. Action Tools (DB, assign, webhooks)
                                                                                  │
                                                                                  ▼
                                                               13. Notify Citizens (All linked complainants)
                                                                                  │
                                                                                  ▼
                                                                  Citizen Confirms Fix?
                                                                    ├── Yes ──► Ticket Closed
                                                                    └── No  ──► 14. Reopen & Escalate
```

### Proposed Solution Modules

| Module | Components | Responsibility |
|---|---|---|
| **A. Conversational Intake** | ASR, Intake Agent, PII Masking, Injection Guard | Converts multilingual text/voice into a structured draft while masking personal details and treating text as untrusted input |
| **B. Policy & Case Memory** | Policy Agent (Category Master), Memory Agent (RAG) | Enforces deterministic department, SLA, and sensitivity rules and retrieves similar past resolutions as supporting evidence |
| **C. Duplicates & Prediction** | Duplicate Agent, Prediction Engine | Groups duplicates by meaning, ward, and time window; predicts SLA breach risk and detects ward/category hotspots |
| **D. Actions & Human Review** | Decision Gate, Action Tools | Escalates risky/uncertain cases to officers, executes DB updates and webhook notifications, and gates closure on citizen confirmation |

---

## Lok Sahay vs. Conventional Portals

| Dimension | Lok Sahay | Typical Conventional Portals |
|---|---|---|
| **Intake** | Conversational voice or text with follow-up questions | Static forms |
| **Languages** | Marathi, Hindi, and English with mixed-speech support | Mostly English or basic translation |
| **Duplicates** | Grouped into incidents; every linked complainant stays notified | Separate tickets handled independently |
| **Deadlines** | Predicts breach and escalates at **50%**, **80%**, and breach | Breach noticed after the fact |
| **Sensitive Cases** | Never auto-closed; human review with masked identity | Routed in the same queue as routine cases |
| **Transparency** | Live timeline, proactive updates, citizen closure confirmation, and Langfuse traces | Submit-and-wait with limited traceability |

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React + TailwindCSS (Vite) — Citizen intake/tracker, Officer dashboard & Explainability panel |
| **Backend & API** | Next.js (TypeScript route handlers) / FastAPI REST APIs |
| **Database & Audit Log** | PostgreSQL + Prisma ORM (plus SQLite prototyping option) |
| **Local AI** | Ollama open-source models (with Claude API option for multilingual reasoning) |
| **RAG / Policy Grounding** | PostgreSQL (`pgvector`) + `nomic-embed-text` / Chroma local vector store |
| **Security & Access Control** | Better Auth, Zod schema validation, rate limiting |
| **Automation & Webhooks** | n8n (notifications and status update workflows) |
| **PII & Identity Masking** | Microsoft Presidio (names, phone numbers, Aadhaar masked before model calls) |
| **Abuse & Toxicity Guard** | Llama Guard 3 (`llama-guard3:1b`) & prompt-injection defense |
| **Speech-to-Text & TTS** | AI4Bharat IndicASR & IndicTTS / Whisper |
| **Agent Orchestration** | LangChain (`LangChain.js`) / LangGraph multi-step checkpoints |
| **Live Trace & Observability** | Langfuse |

---

## Data-Driven Foundation & Evaluation

- **Synthetic Prototyping Datasets**: Built around a data-driven **Grievance Category Master (30 categories)**, **Department Directory (20 departments)**, and **Mock Grievance History (800 cases)** so rules can be updated without code changes.
- **Feasibility & Compliance**: Built on **DPDP Act 2023** principles, **OWASP Top 10 for LLM Applications**, and interoperable REST/webhook integration alongside existing national portals (**CPGRAMS**).
- **Evaluation Metrics**: Evaluated on a labeled multilingual test set (30–50 complaints including adversarial inputs) across **category accuracy**, **duplicate precision**, **sensitive-case recall** (targeting ~100%), and **prompt-injection resilience**.

---

## Links & Team

- **Team**: **Clashroom**
- **Portal Hub (Prototype, Architecture, Demo & Traces)**: [https://linktr.ee/loksahay](https://linktr.ee/loksahay)
- **GitHub Repository**: [https://github.com/Clashroom/Lok-Sahay](https://github.com/Clashroom/Lok-Sahay)

---

## References

- **Multilingual Intake**: Javed et al., *Towards Building ASR Systems for the Next Billion Users* (AAAI 2022, IndicWav2Vec); Kumar et al., *Towards Building Text-to-Speech Systems for the Next Billion Users* (ICASSP 2023).
- **Case Memory**: Lewis et al., *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks* (2020); Nussbaum et al., *Nomic Embed* (2024) & `pgvector` documentation.
- **Duplicates & Prediction**: Reimers & Gurevych, *Sentence-BERT* (2019).
- **Actions, Guardrails & Traceability**: Inan et al., *Llama Guard* (Meta, 2023) & Llama Guard 3 model card; Greshake et al., *Not What You've Signed Up For* (2023); Langfuse, LangChain.js, and Microsoft Presidio documentation.
- **Governance & Compliance**: Digital Personal Data Protection Act (DPDP Act, 2023); CPGRAMS; OWASP Top 10 for LLM Applications.
