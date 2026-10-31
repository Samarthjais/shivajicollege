/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuditActionType, AuditFieldDiff, AuditLogEntry, UserRole } from '../types/erp';

/**
 * Deterministic synchronous SHA-256-like 256-bit hex digest (8 x 32-bit lanes)
 * Works identically in browser (React) and Node.js (server / test runner)
 * to produce a tamper-evident 64-character hex signature for every AuditLogEntry.
 */
export function computeDeterministicHashHex(input: string): string {
  const lanes = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    const laneIdx = i & 7;
    const prevLane = lanes[(laneIdx + 7) & 7];
    let mixed = Math.imul(lanes[laneIdx] ^ code, 0x9e3779b1);
    mixed = ((mixed << 13) | (mixed >>> 19)) ^ Math.imul(prevLane, 0x85ebca6b);
    lanes[laneIdx] = (mixed + (i + 1) * 0x27d4eb2d) | 0;
  }

  // Final avalanche pass across all 8 lanes
  for (let round = 0; round < 16; round++) {
    const idx = round & 7;
    const neighbor = lanes[(idx + 1) & 7];
    let v = lanes[idx] ^ ((neighbor << 7) | (neighbor >>> 25));
    v = Math.imul(v ^ (v >>> 16), 0x85ebca6b);
    v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35);
    lanes[idx] = (v ^ (v >>> 16)) | 0;
  }

  return lanes.map((lane) => (lane >>> 0).toString(16).padStart(8, '0')).join('');
}

export function inferAuditActionType(action: string, moduleName: string): AuditActionType {
  const upper = (action || '').toUpperCase();
  const modUpper = (moduleName || '').toUpperCase();

  if (
    upper.includes('FEE') ||
    upper.includes('PAYMENT') ||
    upper.includes('INVOICE') ||
    upper.includes('RECEIPT') ||
    upper.includes('REFUND') ||
    modUpper.includes('FEE')
  ) {
    return 'FEE_PAYMENT';
  }

  if (
    upper.includes('GRADE') ||
    upper.includes('MARK') ||
    upper.includes('EXAM') ||
    upper.includes('RESULT') ||
    upper.includes('CGPA') ||
    upper.includes('SGPA') ||
    modUpper.includes('EXAM')
  ) {
    return 'GRADE_MODIFICATION';
  }

  if (upper.includes('BULK') || upper.includes('IMPORT')) {
    return 'BULK_IMPORT';
  }

  if (upper.includes('DELETE') || upper.includes('REMOVED') || upper.includes('REVOKED')) {
    return 'DELETE';
  }

  if (
    upper.includes('CREATE') ||
    upper.includes('ENROLLED') ||
    upper.includes('PROVISIONED') ||
    upper.includes('ISSUED') ||
    upper.includes('ASSIGNED') ||
    upper.includes('PUBLISHED') ||
    upper.includes('BROADCAST') ||
    upper.includes('SUBMITTED')
  ) {
    return 'CREATE';
  }

  if (
    upper.includes('LOGIN') ||
    upper.includes('AUTH') ||
    upper.includes('ROLE') ||
    upper.includes('LOCK') ||
    upper.includes('UNLOCK') ||
    upper.includes('FEATURE_CONTROL')
  ) {
    return 'ACCESS_CONTROL';
  }

  return 'UPDATE';
}

export function inferTargetCollection(action: string, moduleName: string, targetId: string): string {
  const upper = (action || '').toUpperCase();
  const modUpper = (moduleName || '').toUpperCase();
  const tid = (targetId || '').toUpperCase();

  if (tid.startsWith('STU-') || upper.includes('STUDENT_PROFILE') || upper.includes('STUDENT_ENROLLED') || upper.includes('STUDENT_PHOTO')) {
    return 'students';
  }
  if (tid.startsWith('IMP-') || upper.includes('BULK_STUDENT_IMPORT') || upper.includes('BULK_IMPORT')) {
    return 'student_import_jobs';
  }
  if (tid.startsWith('INV-') || tid.startsWith('SHIVAJI-INV') || tid.startsWith('SHIVAJI-REC') || upper.includes('FEE') || modUpper.includes('FEE')) {
    return 'fee_invoices';
  }
  if (tid.startsWith('GRD-') || upper.includes('GRADE') || upper.includes('EXAM') || modUpper.includes('EXAM')) {
    return 'exam_grades';
  }
  if (tid.startsWith('ATT-') || upper.includes('ATTENDANCE')) {
    return 'attendance_records';
  }
  if (tid.startsWith('ALLOC-') || upper.includes('ALLOCATION')) {
    return 'class_allocations';
  }
  if (upper.includes('FEATURE_')) {
    return 'feature_control_config';
  }
  if (upper.includes('LIBRARY') || tid.startsWith('LIB-')) {
    return 'book_loans';
  }
  if (upper.includes('HOSTEL')) {
    return 'hostel_rooms';
  }
  if (upper.includes('TRANSPORT')) {
    return 'transport_routes';
  }
  if (upper.includes('PLACEMENT')) {
    return 'placement_drives';
  }
  if (upper.includes('PAYROLL')) {
    return 'payroll_records';
  }
  if (upper.includes('LEAVE')) {
    return 'leave_requests';
  }
  return 'erp_records';
}

export function computeRecordFieldDiffs<T extends Record<string, any>>(
  beforeRecord: Partial<T> | null | undefined,
  afterRecord: Partial<T> | null | undefined,
  fieldsToCompare: (keyof T & string)[]
): AuditFieldDiff[] {
  if (!afterRecord) return [];
  const diffs: AuditFieldDiff[] = [];

  for (const field of fieldsToCompare) {
    const rawOld = beforeRecord ? beforeRecord[field] : undefined;
    const rawNew = afterRecord[field];
    if (rawNew === undefined) continue;

    const formatVal = (val: any): string => {
      if (val === null || val === undefined || val === '') return '—';
      if (typeof val === 'object') return JSON.stringify(val);
      return String(val);
    };

    const oldStr = formatVal(rawOld);
    const newStr = formatVal(rawNew);

    if (oldStr !== newStr) {
      diffs.push({
        field,
        old_value: oldStr,
        new_value: newStr,
      });
    }
  }

  return diffs;
}

export function computeAuditEntrySignature(entry: {
  id: string;
  timestamp: string;
  actor_id: string;
  actor_role: string;
  action_type?: string;
  action: string;
  target_reference?: string;
  target_id: string;
  details?: string;
  old_value?: string;
  new_value?: string;
  field_diffs?: AuditFieldDiff[];
}): string {
  const diffsCanonical = (entry.field_diffs || [])
    .map((d) => `${d.field}:${d.old_value}->${d.new_value}`)
    .join('|');
  const canonicalPayload = [
    entry.id,
    entry.timestamp,
    entry.actor_id,
    entry.actor_role,
    entry.action_type || '',
    entry.action,
    entry.target_reference || entry.target_id,
    entry.details || '',
    entry.old_value || '',
    entry.new_value || '',
    diffsCanonical,
  ].join('::');

  return computeDeterministicHashHex(canonicalPayload);
}

export function verifyAuditIntegrityHash(entry: AuditLogEntry): boolean {
  if (!entry.integrity_hash) return false;
  const expected = computeAuditEntrySignature(entry);
  return entry.integrity_hash === expected;
}

export function buildSignedAuditLogEntry(params: {
  id?: string;
  timestamp?: string;
  actor_name: string;
  actor_role: UserRole;
  actor_id: string;
  action_type?: AuditActionType;
  action: string;
  module: string;
  target_collection?: string;
  target_id: string;
  target_reference?: string;
  details: string;
  severity?: 'info' | 'warning' | 'critical';
  reason?: string;
  old_value?: string;
  new_value?: string;
  field_diffs?: AuditFieldDiff[];
}): AuditLogEntry {
  const id = params.id || `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const timestamp = params.timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19);
  const actionType = params.action_type || inferAuditActionType(params.action, params.module);
  const targetCollection =
    params.target_collection || inferTargetCollection(params.action, params.module, params.target_id);
  const targetReference =
    params.target_reference ||
    (params.target_id.includes('/') ? params.target_id : `${targetCollection}/${params.target_id}`);

  let oldVal = params.old_value;
  let newVal = params.new_value;
  if ((!oldVal || !newVal) && params.field_diffs && params.field_diffs.length > 0) {
    oldVal = oldVal || params.field_diffs.map((d) => `${d.field}: ${d.old_value}`).join(', ');
    newVal = newVal || params.field_diffs.map((d) => `${d.field}: ${d.new_value}`).join(', ');
  }

  const baseEntry: AuditLogEntry = {
    id,
    timestamp,
    actor_name: params.actor_name,
    actor_role: params.actor_role,
    actor_id: params.actor_id,
    action_type: actionType,
    action: params.action,
    module: params.module,
    target_collection: targetCollection,
    target_id: params.target_id,
    target_reference: targetReference,
    details: params.details,
    severity: params.severity || 'info',
    ...(params.reason !== undefined ? { reason: params.reason } : {}),
    ...(oldVal !== undefined ? { old_value: oldVal } : {}),
    ...(newVal !== undefined ? { new_value: newVal } : {}),
    ...(params.field_diffs && params.field_diffs.length > 0 ? { field_diffs: params.field_diffs } : {}),
  };

  const integrityHash = computeAuditEntrySignature(baseEntry);
  return {
    ...baseEntry,
    integrity_hash: integrityHash,
  };
}
