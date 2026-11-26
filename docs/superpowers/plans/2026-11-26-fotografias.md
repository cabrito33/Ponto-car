# Fase 4 Implementation Plan

> For agentic workers: use superpowers:subagent-driven-development. User approved design and autonomous execution; no further plan approval is needed.

**Goal:** Secure photo lifecycle and accessible administrative/public galleries.
**Architecture:** Private staging, restricted Auth processor, transactional operation RPCs, immutable validated variants; current actor revalidation and monotonic revisions.
**Tech Stack:** Next 15, React 19, Supabase PostgreSQL/Auth/Storage, Sharp, Node24.
**Spec:** docs/fase-4-fotografias.md (approved e0362a9).

## Global Constraints
No remote infrastructure or production mutation, no service_role app use, no merge, no paid services. Preserve demo and premium design. Original migrations immutable. Technical identity never has catalog admin rights. Human actor is captured by DB when requesting operations. 12 MiB originals go directly to staging, not Vercel functions. 30 photos, 40MP/12000px input, 1920/640px WebP quality82/80. MFA AAL2 required before commercial launch.

## Review Focus
- Storage direct API cannot replace final bytes or create signed read URLs.
- Revocation during processing and expired worker cannot finalize.
- Unknown commit outcome cannot trigger deletion of valid objects.
- Photo operations cannot discard unsaved vehicle form edits.
- Technical identity cannot read/write staff, vehicles or arbitrary objects.

## Task 1: Database lifecycle
- [ ] Inspect migrations/tests. Write integration assertions for human/admin/worker negative rights, operation generation and replay, concurrent photo ordering.
- [ ] Create incremental migration with Supabase CLI: private processor membership, public photo operations with restricted grants/RLS, lifecycle RPCs and Storage policies. Preserve existing images privately until reprocessed. Add image audit/revision triggers. Finalization records original requester and technical executor separately.
- [ ] Establish and document precise RPC interfaces for reserve, claim, finalize, publication, gallery metadata, removal and cleanup. Worker only operates authorized bounded paths, no overwrite. Revalidate human active inside every worker-sensitive transition.
- [ ] Validate migration in disposable stack when available; never hosted. Report unexecuted tests. Commit and review.

## Task 2: Processing and HTTP lifecycle
- [ ] Write failing tests for true formats, corruption, animations, size, orientation, metadata, output proportions and byte limits.
- [ ] Implement src/lib/photos processing/client/lifecycle modules and authenticated routes. SSR human session reserves operations; dedicated worker login is server-only; no body accepts originals. Idempotent recoverable storage actions, hash confirmation and bounded leases.
- [ ] Implement controlled dry-run reconciliation using Storage API with transactional cleanup claims; no cron. Test failures and retries.
- [ ] Typegen and tests; commit and review.

## Task 3: Interfaces
- [ ] Implement photo manager integrated into existing editor: real progress, retry/cancel, accessible reorder, primary/alt, publish/remove, pending/error states. Preserve unsaved editor state.
- [ ] Implement public Gallery with thumbnails, dialog keyboard/focus/swipe, placeholders, consistent primary across cards/home/selection, no shared media cache.
- [ ] Playwright all four widths and screenshots, integration tests for uploads and lifecycle; commit and review.

## Task 4: Verification and delivery
- [ ] Run npm ci, lint, Next typegen, TypeScript, units, build, smoke, audits; disposable migrations, advisors and generated types; integration and browser suites.
- [ ] Security review with Codex Security; whole-branch review and fixes.
- [ ] Document credentials provisioning/rotation/revocation, lifecycle, RLS, processing measurements, storage estimates and actual results. Update README/manual/schema/setup.
- [ ] Open PR4, observe CI, record real limitations; no merge.
