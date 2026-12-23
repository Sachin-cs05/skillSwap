# SkillSwap Project Overview

## 1. Problem Statement & Solution

University and self-directed students often struggle to find compatible study partners who share complementary skills, compatible schedules, and focused collaboration tools. **SkillSwap** solves this by combining skill-and-availability-based partner matching with structured skill exchanges, scheduled study sessions, real-time messaging, WebRTC audio/video calling, Yjs collaborative code editing, and persistent whiteboards in one unified web application.

## 2. Technical Architecture

- **Monorepo**: npm workspaces (`apps/web`, `apps/api`, `packages/shared`, `prisma`).
- **Frontend (`apps/web`)**: React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Monaco Editor, Yjs (`y-monaco`), Socket.IO Client, Lucide icons, and a modular domain API client (`apps/web/src/services/api/*`) with single-flight 401 refresh.
- **Backend (`apps/api`)**: Node.js 22, Express.js, TypeScript, Zod validation, Prisma ORM, Argon2id + HttpOnly JWT cookies, modular Socket.IO handlers (`state.ts`, `auth.ts`, `chat`, `calls`, `code`, `studyRoom`), Yjs/Whiteboard sync services, Nodemailer/Resend email, and R2/local storage with lease-fenced reconciliation.
- **Database (`prisma/schema.prisma`)**: PostgreSQL schema with 22+ models covering users, profiles, skills, availability slots, connections, skill exchanges, conversations, messages, calls, study sessions, outcomes, feedback, milestones, code workspaces, study rooms, whiteboards, reports, and reconciliation tasks.

## 3. Core Algorithms & Real-Time Systems

- **Compatibility & Availability Matching**: Ranks candidates using weighted skill complementarity (`teachToLearn` 50%, `reciprocal` 25%, `sharedGoals` 15%, `language` 10%) combined with batched timezone-aware weekly availability overlap (`computeBatchAvailabilityOverlaps`) and batched connection/block status (`getBatchConnectionStatuses`).
- **Real-Time Messaging**: Idempotent `clientTempId` deduplication, `(createdAt, id)` cursor pagination, `groupBy` unread counts, and multi-tab Socket.IO presence tracking.
- **Collaborative Code & Whiteboards**: Yjs CRDT binary delta synchronization (`code:doc-update`) with debounced autosave and revision checkpoints; versioned whiteboard step sync (`whiteboard:draw-step`) with undo/redo and server-side state snapshots.
- **WebRTC Calling**: Server-authoritative 1:1 call lifecycle and bounded mesh study-room calling (`maxParticipants = 4`) with ICE candidate buffering.

## 4. Known Limitations & Trade-Offs

- Group calling uses a bounded peer-to-peer WebRTC mesh (default max 4 media participants) rather than an SFU.
- Arbitrary code execution inside the code editor is intentionally disabled for security.
- Cross-network WebRTC calling requires a production `TURN_SERVER` (not verified across separate NATs in local testing).
- Live Cloudflare R2 object operations and Docker container builds were not executed in this local Windows environment (environment-gated / Docker CLI unavailable).

## 5. Interview-Ready Summary

> "SkillSwap is a full-stack peer-to-peer academic collaboration platform built with React, TypeScript, Express, PostgreSQL/Prisma, Socket.IO, Yjs, and WebRTC. I architected deny-by-default RBAC across REST and Socket.IO handlers, eliminated N+1 discovery and messaging queries using batched `findMany` and `groupBy` aggregations, modularized the frontend API client and Socket.IO handlers, and verified multi-user CRDT convergence, idempotent chat, and security invariants with 386 automated tests."
