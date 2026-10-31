# Implementation Plan: Transactional AI 'Batch Remediate' in Codebase Health & Bug Scanner

## 1. Overview & Objectives
We will implement a transactional **Batch Remediate** workflow inside the Governance Module's **Codebase Health & Bug Scanner** (`src/components/governance/CodebaseHealthScanner.tsx`). This feature uses the server-side Gemini API (`@google/genai` with `gemini-3.8-flash`) to automatically synthesize, preview, verify, and atomically apply fixes for all identified non-critical (`high`, `medium`, and `low` severity) open bugs in a single transactional step—complete with automatic probe verification, rollback-on-failure protection, SHA-256 cryptographic transaction logging, Security Audit Timeline synchronization, and one-click post-commit rollback.

---

## 2. Core Capabilities & User Decisions Incorporated

1. **Non-Critical Scope (`high`, `medium`, `low` Severity)**:
   - Targets all open findings (`status === 'OPEN_DETECTED'`) whose severity is non-critical (`high`, `medium`, or `low`), while explicitly isolating `critical` findings for manual/elevated review.
   - Users can also quickly stage or simulate multiple non-critical open bugs in the scanner if all current non-critical items are already resolved, ensuring the Batch Remediate workflow can be tested live at any time.

2. **Server-Side AI Patch Synthesis (`/api/governance/batch-remediate`)**:
   - Adds a dedicated Express route in `server.ts` using `@google/genai` (`gemini-3.8-flash`) with structured JSON output (`responseMimeType: "application/json"` and `responseSchema`).
   - Accepts the batch of open non-critical `CodebaseBugFinding` records and generates a cohesive transactional remediation plan containing:
     - Synthesized `fixedCodeSnippet` and `remediationSummary` for each finding.
     - Root-cause analysis and verification assertion details.
     - Overall batch risk assessment and atomic transaction manifest.
   - Includes a deterministic, high-precision fallback synthesizer when running in offline/automated test environments where `GEMINI_API_KEY` is not set.

3. **Transactional Execution & Pre-Commit Review Modal**:
   - Clicking **Batch Remediate (N Non-Critical)** opens a clean, high-density **Transactional Batch Remediation Drawer/Modal** that:
     - Requests AI patch generation from `/api/governance/batch-remediate`.
     - Displays the synthesized unified diff (`vulnerableCodeSnippet` vs. AI-generated `fixedCodeSnippet`) and verification probe for each non-critical finding in the transaction.
     - Allows the operator to inspect every patch before clicking **Execute Atomic Commit & Verify**.

4. **Transactional Safeguards, Audit Trail & Rollback**:
   - **Pre-Commit Snapshot**: Captures a deep snapshot of all findings and Security Audit Timeline incidents prior to applying the batch.
   - **Verification Probes & Automatic Rollback on Failure**: Executes the live runtime verification probe for every finding in the batch (`runAllCodebaseHealthProbes` / finding-level probes). If any probe fails (or if a failure simulation toggle is enabled for testing rollback resilience), the entire transaction automatically aborts and restores the pre-commit snapshot without partial mutations.
   - **Cryptographic SHA-256 Transaction Log**: Computes a deterministic SHA-256 digest over the transaction ID, actor metadata, timestamp, and all remediated finding IDs + code diffs, recording both a batch ledger record and a Governance Audit Trail log entry (`BATCH_REMEDIATE_NON_CRITICAL_COMMIT`).
   - **Security Audit Timeline Synchronization**: Automatically upserts or updates every remediated finding in the Security Audit Timeline (`SecurityAuditIncident[]`) with resolution timestamps, actor attribution, AI patch diffs, and SHA-256 verification hashes.
   - **One-Click Transactional Rollback After Commit**: Stores the committed `BatchRemediationTransaction` snapshot so operators can click **Rollback Last Batch Transaction** at any time to atomically revert the batch findings back to `OPEN_DETECTED`, restore the Security Audit Timeline state, and log a `BATCH_REMEDIATE_TRANSACTION_ROLLBACK` audit event.

---

## 3. Architecture & File Changes

### A. `metadata.json`
- Verify/ensure `"majorCapabilities"` includes `"MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"`.

### B. `server.ts`
- Import `GoogleGenAI` and `Type` from `@google/genai`.
- Add `POST /api/governance/batch-remediate`:
  - Validates the incoming `findings` array (filtering/confirming non-critical severities: `high`, `medium`, `low`) and `actor` context.
  - Invokes `ai.models.generateContent` with `model: 'gemini-3.8-flash'` and a strict `responseSchema` returning an array of synthesized patches (`findingId`, `remediationSummary`, `fixedCodeSnippet`, `verificationAssertion`, `estimatedImpact`) plus a `transactionSummary`.
  - Computes a server-side SHA-256 manifest hash over the generated patch bundle and returns the structured JSON payload.

### C. `src/services/codebaseHealthScannerService.ts`
- Define types for the transactional batch engine:
  - `BatchRemediationPatchItem`
  - `BatchRemediationTransaction` (includes `transactionId`, `createdAt`, `actorId`, `actorName`, `status: 'COMMITTED' | 'ROLLED_BACK' | 'ABORTED_ON_PROBE_FAILURE'`, `sha256ManifestHash`, `patches`, `preCommitFindingsSnapshot`, `preCommitTimelineSnapshot`)
- Implement helper functions:
  - `getEligibleNonCriticalFindings(findings: CodebaseBugFinding[]): CodebaseBugFinding[]` (filters `status === 'OPEN_DETECTED'` and `severity !== 'critical'`).
  - `generateBatchRemediationPlan(findings: CodebaseBugFinding[], actorName: string): Promise<{ transactionSummary: string; patches: BatchRemediationPatchItem[]; aiModelUsed: string }>` (calls `/api/governance/batch-remediate` with deterministic fallback).
  - `executeTransactionalBatchRemediation(...)`: Runs atomic commit + verification probes for each patched finding, automatically rolls back to `preCommitFindingsSnapshot` if any probe fails, syncs resolved incidents to `SecurityAuditIncident[]`, and returns the finalized `BatchRemediationTransaction` with its SHA-256 hash.
  - `rollbackBatchRemediationTransaction(...)`: Atomically restores `preCommitFindingsSnapshot` and `preCommitTimelineSnapshot` and marks the transaction as `'ROLLED_BACK'`.
  - `stageSampleNonCriticalOpenBugs(findings: CodebaseBugFinding[]): CodebaseBugFinding[]`: Helper to reopen/stage 3 non-critical findings (`high`, `medium`, `low`) when 0 open non-critical bugs exist, enabling immediate live demonstration of the batch transaction.

### D. `src/components/governance/CodebaseHealthScanner.tsx`
- Add the **Batch Remediate** action button in the top scanner command bar:
  - Displays count of open non-critical findings (e.g., `Batch Remediate (3 Non-Critical)`), or a quick `Stage Non-Critical Bugs` action when all non-critical findings are currently resolved.
- Add the **Transactional Batch Remediation Modal** with:
  - AI synthesis state indicator (`gemini-3.8-flash` patch generation).
  - Side-by-side / unified diff inspection for every non-critical bug in the batch.
  - Optional "Simulate Probe Failure (Test Auto-Rollback)" toggle to verify transactional atomicity.
  - **Commit Atomic Batch** button that runs all verification probes, updates findings, syncs the Security Audit Timeline, and records the SHA-256 transaction receipt.
- Add a **Recent Batch Transactions & Rollback Banner** showing the latest committed transaction ID, SHA-256 digest, number of remediated findings, and a **One-Click Transactional Rollback** button.

### E. `tests/studentPortalAcceptance.test.ts`
- Add Suite 8 to verify:
  - `getEligibleNonCriticalFindings` strictly includes `high`, `medium`, and `low` open findings and excludes `critical` findings.
  - `executeTransactionalBatchRemediation` atomically remediates all eligible findings, runs verification probes, generates a valid 64-char SHA-256 transaction hash, and syncs to the Security Audit Timeline.
  - Simulated probe failure triggers automatic transactional rollback with zero partial state mutation.
  - `rollbackBatchRemediationTransaction` cleanly restores pre-commit findings and timeline state.
