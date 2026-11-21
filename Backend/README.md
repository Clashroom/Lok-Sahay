# Lok Sahay - Backend Redressal Engine ⚙️

> **Intelligent Grievance Redressal System — Core Processing & Automation Backend**  
> *Developed for HackFusion 4.0*

---

## 🏛️ Architecture Overview

The Lok Sahay Backend is designed as an event-driven AI microservice architecture powering civic grievance triage for District and Municipal Administrative Offices.

### Core Modules Planned:
1. **Multi-Channel Ingestion Gateway**:
   - Web Intake REST API (`/api/v1/grievance/intake`).
   - Voice note transcription pipeline using Whisper/Faster-Whisper (`/api/v1/voice/transcribe`).
   - Citizen WhatsApp bot integration via Twilio/Meta Business API.
2. **Indic Multilingual NLP Pipeline**:
   - Marathi (मराठी) and Hindi (हिन्दी) translation and dialect normalisation to standard administrative English.
   - Text summarisation and automated sentiment/urgency classification.
3. **Automated Redressal & Department Routing Engine**:
   - Semantic embedding matching against Municipal Category Master using ChromaDB / pgvector.
   - Confidence scoring thresholding (Cases with confidence $< 0.75$ routed to Human Review Queue).
4. **Duplicate Detection & Incident Clustering**:
   - Geo-spatial bounding box clustering (Ward + Landmark) combined with semantic cosine similarity.
   - Parent-child incident grouping (e.g., aggregating 40 water pipe leak calls into a single high-priority municipal work order).
5. **SLA Monitoring & Escalation Dispatcher**:
   - Automated timers based on grievance urgency tiers:
     - 🔴 **Critical**: 12 Hours
     - 🟠 **High**: 24 Hours
     - 🟡 **Medium**: 48 Hours
     - 🟢 **Low**: 7 Days
   - Automated escalation alerts to District Magistrate / Ward Officer upon SLA breach.

---

## 🛠️ Planned Tech Stack

- **Runtime**: Python 3.11+ / FastAPI (Asynchronous REST API)
- **Task Queue**: Celery + Redis (Asynchronous AI inference and cluster re-computation)
- **Database**: PostgreSQL 16 with `pgvector` extension
- **AI / LLM Framework**: LangChain / LangGraph + Google Gemini API (1.5 Flash / Pro)
- **Audio Processing**: OpenAI Whisper / Faster-Whisper
- **Containerization**: Docker & Docker Compose
