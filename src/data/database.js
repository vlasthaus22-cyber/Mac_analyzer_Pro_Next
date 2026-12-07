import { firstMac, hasKnownRoom, isFloorOnlyAddress, keyText, locationKey, macHex, MAX_DEVICE_ALTERNATIVES, normalizeDate, normalizeIp, normalizeMac, physicalLocationKey, text } from "../core/normalize.js";
import { createDashboardDeviceMatcher, normalizeDashboardFilters } from "../core/dashboard-filter.js";
import { normalizeMacPrefix } from "../core/model-knowledge.js";
import { historyConfidenceFromOccurrences } from "../core/history-confidence.js";
import { exactMacSearchQuery, matchesDeviceSearch } from "../core/search.js";
import { applyIpMapping, createIpMappingAccumulator, isObservedSwitchAddress, normalizeIpEnrichmentSettings, normalizeIpMappings } from "../core/ip-mapping.js";
import { isCriticalHistoryChange, normalizeChangeType } from "../core/change-categories.js";
import { MAX_PORTABLE_ARCHIVE_BYTES } from "./data-directory.js";
import { createBase64FileView } from "./base64-file.js";
import { PerformanceStatisticsAccumulator, normalizePerformanceMetric, PERFORMANCE_METRIC_LIMIT } from "../core/performance-statistics.js";
import { appendApplicationLog, normalizeApplicationLogEntry } from "../core/application-log.js";
import { normalizeOuiPrefix } from "../core/ieee-registry.js";
import { FINAL_SNAPSHOT_TYPE, isFinalSnapshot, resolveSnapshotType } from "../core/snapshot-kind.js";
import { createPositionedIdentityIndex, identityTokens, visitDeviceAlternateMacs, visitDeviceMacAddresses } from "../core/identity.js";
import { compactFinalDevice, compactPreviousFinalDevice, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, finalAnalyticsIndexSignature } from "../core/compact-final-analytics.js";
import { defaultInventoryColumnConfig } from "../core/inventory-columns.js";
import { DEFAULT_HISTORY_ENRICHMENT_SETTINGS, normalizeHistoryEnrichmentSettings, normalizeLegacyWorkspaceFiles } from "../core/history-enrichment-settings.js";
import { EXTERNAL_ARCHIVE_MARKER_COLLECTION, PORTABLE_ARCHIVE_RECORD_COLLECTIONS } from "../core/portable-archive.js";
import { observeMainMacs } from "../core/main-mac-absence.js";
import { createWorkspaceSourceHandleRecord, WORKSPACE_SOURCE_ROLES, workspaceSourceHandleKey } from "../core/workspace-source-handles.js";
import { BATCH_DIRECTORY_ROLES, batchDirectoryHandleKey, createBatchDirectoryHandleRecord } from "../core/batch-directory-handles.js";
import { mergeInventoryObservations } from "../core/inventory-merge.js";
import { compareSnapshotHistoryMetadata, SnapshotHistorySignatureAccumulator, snapshotCreatedAtSortKey } from "../core/snapshot-history-signature.js";
import { roomHistoryFallbackKey } from "../core/room-history.js";
import { createUniqueAnalyticsDeviceFilter, topCountRows } from "../core/analytics.js";

const TEST_DB_NAME_PATTERN = /^mac-analyzer-pro-next-test-[a-z0-9-]{8,80}$/i;
const PROFILE_DB_NAME_PATTERN = /^mac-analyzer-pro-next-profile-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function databaseNameFromSearch(search = "") {
  const requestedDatabaseName = new globalThis.URLSearchParams(search).get("db") || "";
  return TEST_DB_NAME_PATTERN.test(requestedDatabaseName) || PROFILE_DB_NAME_PATTERN.test(requestedDatabaseName)
    ? requestedDatabaseName
    : "mac-analyzer-pro-next";
}
const DB_NAME = databaseNameFromSearch(globalThis.location?.search || "");
const DB_VERSION = 34;
const TEMPORAL_ANALYTICS_STORE = "temporalAnalyticsScratch";
const PERFORMANCE_METRICS_SETTING = "performanceMetrics:v1";
const PERFORMANCE_METRIC_PREFIX = "performanceMetric:";
const LEGACY_PERFORMANCE_METRIC_PREFIX = "legacyPerformanceMetric:";
const APPLICATION_LOG_SETTING = "applicationLog:v1";
const SNAPSHOT_HISTORY_CACHE_SCHEMA = 5;
function snapshotHistoryCacheKey(filters = {}) {
  const normalized = normalizeDashboardFilters(filters);
  const scope = { query: normalized.query, manufacturer: normalized.manufacturer, room: normalized.room };
  return Object.values(scope).some(Boolean) ? `snapshot-history:${JSON.stringify(scope)}` : "snapshot-history";
}
const CHUNK_SIZE = 500;
const SNAPSHOT_ROOM_INDEX_PAGE_SIZE = 100;
const MAX_INDEXED_SMARTROOM_EVIDENCE_LOCATIONS = 32;
const SNAPSHOT_ROOM_INDEX_VERSION = 2;
const SNAPSHOT_CATALOG_FIELDS = Object.freeze([
  "id", "snapshotType", "name", "createdAt", "processingTimeMs", "sourceKey",
  "deviceCount", "mainUniqueMacs", "chunkCount", "dataRevision",
]);
const COMPARISON_BACKFILL_INDEX_PREFIX = "__mac_analyzer_comparison_backfill__:";
const FINAL_ANALYTICS_IDENTITY_POSITION_WIDTH = 12;
const INDEXED_DB_KEY_READ_BATCH_SIZE = 250;
const SNAPSHOT_TIME_LOOKUP_MAX_IDS = 500;
const ARCHIVE_PAGE_SIZE = 128;
const MAIN_MAC_BUCKET_PREFIX = "mainMacLedger:bucket:";
const SMARTROOM_MAC_BUCKET_PREFIX = "smartroomMacLedger:bucket:";
const MAIN_MAC_TOTAL_KEY = "mainMacLedger:total";
const MAIN_MAC_COMMENT_PREFIX = "mainMacComment:";

function collectMainMacBucket(buckets, mac, prefix = MAIN_MAC_BUCKET_PREFIX) {
  const key = prefix + mac.slice(-2);
  if (!buckets.has(key)) buckets.set(key, new Set());
  buckets.get(key).add(mac);
}

function mainMacLedgerMarker(snapshot) {
  return `mainMacLedger:final:${snapshot.id}:${Number(snapshot.dataRevision || 0)}`;
}

async function mergeMainMacBuckets(store, buckets, totalKey = MAIN_MAC_TOTAL_KEY) {
  const changes = await Promise.all([...buckets].map(async ([key, additions]) => {
    const saved = await requestResult(store.get(key));
    const existing = new Set(saved?.value || []);
    const before = existing.size;
    for (const mac of additions) existing.add(mac);
    if (existing.size > before) store.put({ key, value: [...existing] });
    return existing.size - before;
  }));
  const added = changes.reduce((total, count) => total + count, 0);
  if (!added || !totalKey) return;
  const total = await requestResult(store.get(totalKey));
  store.put({ key: totalKey, value: Number(total?.value || 0) + added });
}

function archivedMainMacBuckets(records, prefix = MAIN_MAC_BUCKET_PREFIX) {
  const buckets = new Map();
  for (const item of records) {
    if (!item?.key?.startsWith(prefix) || !Array.isArray(item.value)) continue;
    for (const value of item.value) {
      const mac = normalizeMac(value);
      if (mac) collectMainMacBucket(buckets, mac, prefix);
    }
  }
  return buckets;
}

const ARCHIVE_STREAM_BUFFER_CHARS = 64 * 1024;
const ARCHIVE_RECORD_STAGE_BATCH_SIZE = 5_000;
const ARCHIVE_RECORD_STAGE_MAX_BATCH_SIZE = 10_000;
const ARCHIVE_RESTORE_LEGACY_OBSERVATION_BATCH_SIZE = 20_000;
const ARCHIVE_RESTORE_LEGACY_OBSERVATION_PROGRESS_INTERVAL = 1_000;
const ARCHIVE_RESTORE_INVENTORY_BATCH_SIZE = 5_000;
const ARCHIVE_RESTORE_OUI_BATCH_SIZE = 1_000;
const ARCHIVE_RESTORE_HISTORY_BATCH_SIZE = 2_000;
const ARCHIVE_RESTORE_SNAPSHOT_CHUNK_BATCH_SIZE = 16;
const ARCHIVE_STAGE_CHUNK_BATCH_SIZE = 8;
const LEGACY_PREFIX_RESTORE_SEEN_KEY_LIMIT = 32_768;
const LEGACY_OBSERVATION_SUMMARY_CACHE_MAX_ENTRIES = 8_192;
const LEGACY_OBSERVATION_SUMMARY_CACHE_MAX_CHARS = 1_000_000;
const SOURCE_FILE_ARCHIVE_CHUNK_BYTES = 192 * 1024;
const MAX_SOURCE_FILE_BYTES = 64 * 1024 * 1024;

export function boundedArchiveBatchSize(requested, maximum) {
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError("Archive batch maximum must be a positive safe integer");
  return Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, maximum) : maximum;
}

function importedOuiRulePriority(rule) {
  const source = text(rule?.source).toLocaleLowerCase("ru");
  if (source.includes("истор") || source.includes("history")) return 0;
  if (source.includes("пользователь") || source.includes("custom")) return 3;
  return 2;
}

function mergeImportedOuiRules(existing, incoming) {
  const existingPriority = importedOuiRulePriority(existing);
  const incomingPriority = importedOuiRulePriority(incoming);
  const existingUpdatedAt = text(existing?.updatedAt);
  const incomingUpdatedAt = text(incoming?.updatedAt);
  const winner = incomingPriority > existingPriority
    || (incomingPriority === existingPriority && incomingUpdatedAt > existingUpdatedAt) ? incoming : existing;
  const matchingHistory = [existing, incoming].filter((rule) => rule?.vendor === winner?.vendor
    && importedOuiRulePriority(rule) === 0 && Number.isFinite(Number(rule.occurrences)));
  if (!matchingHistory.length) return winner;
  const merged = { ...winner };
  merged.occurrences = Math.max(...matchingHistory.map((rule) => Math.max(0, Number(rule.occurrences) || 0)));
  const firstSeen = matchingHistory.map((rule) => text(rule.firstSeen)).filter(Boolean).sort();
  const lastSeen = matchingHistory.map((rule) => text(rule.lastSeen)).filter(Boolean).sort();
  if (firstSeen.length) merged.firstSeen = firstSeen[0];
  if (lastSeen.length) merged.lastSeen = lastSeen.at(-1);
  return merged;
}

function mergeDdIoEvidenceEntry(existing, incoming) {
  const target = existing ? globalThis.structuredClone(existing) : {
    ips: [], evidence: [], ipOverflow: false, evidenceTruncated: false,
    customFields: {}, customFieldConflicts: {}, customFieldConflictsTruncated: {},
  };
  for (const ip of incoming.ips || []) {
    if (target.ips.includes(ip)) continue;
    if (target.ips.length < MAX_DEVICE_ALTERNATIVES) target.ips.push(ip);
    else target.ipOverflow = true;
  }
  target.ipOverflow ||= Boolean(incoming.ipOverflow);
  for (const item of incoming.evidence || []) {
    if (target.evidence.length < MAX_DEVICE_ALTERNATIVES) target.evidence.push(item);
    else target.evidenceTruncated = true;
  }
  target.evidenceTruncated ||= Boolean(incoming.evidenceTruncated);
  const addConflictValues = (key, values, truncated = false) => {
    const conflicts = target.customFieldConflicts[key] || [];
    const current = target.customFields[key];
    if (current && !conflicts.includes(current)) conflicts.push(current);
    for (const value of values) {
      if (conflicts.includes(value)) continue;
      if (conflicts.length < MAX_DEVICE_ALTERNATIVES) conflicts.push(value);
      else target.customFieldConflictsTruncated[key] = true;
    }
    delete target.customFields[key];
    target.customFieldConflicts[key] = conflicts;
    target.customFieldConflictsTruncated[key] ||= Boolean(truncated);
  };
  for (const [key, value] of Object.entries(incoming.customFields || {})) {
    const current = target.customFields[key];
    if (target.customFieldConflicts[key]) addConflictValues(key, [value]);
    else if (current === undefined) target.customFields[key] = value;
    else if (keyText(current) !== keyText(value)) addConflictValues(key, [value]);
  }
  for (const [key, values] of Object.entries(incoming.customFieldConflicts || {})) {
    addConflictValues(key, values, incoming.customFieldConflictsTruncated?.[key]);
  }
  return target;
}

function setInventoryAlternateMacKeys(record = {}) {
  const keys = [];
  let truncated = false;
  visitDeviceAlternateMacs(record, (mac) => {
    if (keys.length >= MAX_DEVICE_ALTERNATIVES) {
      truncated = true;
      return false;
    }
    keys.push(mac);
    return true;
  });
  record.alternateMacKeys = keys;
  if (truncated) record.alternateMacsTruncated = true;
  return record;
}
const MAX_SMARTROOM_ALTERNATIVES = 100;
const MAX_ARCHIVE_RECORDS = 2_000_000;
const INDEXEDDB_LOOKUP_BATCH_SIZE = 1_000;
const FINAL_ANALYTICS_IDENTITY_CHUNK_READ_BATCH_SIZE = 16;
function finalAnalyticsIdentityPrefix(snapshotId, generation, tokenKey) {
  return JSON.stringify([String(snapshotId), String(generation), String(tokenKey)]);
}

function finalAnalyticsIdentityLookupKeys(snapshotId, generation, index, devices) {
  const keys = [];
  for (let localPosition = 0; localPosition < devices.length; localPosition += 1) {
    const position = index * CHUNK_SIZE + localPosition;
    const positionKey = String(position).padStart(FINAL_ANALYTICS_IDENTITY_POSITION_WIDTH, "0");
    for (const token of identityTokens(devices[localPosition])) {
      keys.push(`${finalAnalyticsIdentityPrefix(snapshotId, generation, token.key)}\u0001${positionKey}`);
    }
  }
  return keys;
}
function utf8ByteLength(value, limit = Number.MAX_SAFE_INTEGER) {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < value.length
      && value.charCodeAt(index + 1) >= 0xdc00 && value.charCodeAt(index + 1) <= 0xdfff) {
      bytes += 4;
      index += 1;
    } else bytes += 3;
    if (bytes > limit) return limit + 1;
  }
  return bytes;
}
const LEGACY_OBSERVATION_KINDS = Object.freeze([
  "mac_history", "resolved_device_history", "vendor_model_history", "app_logs", "scheduled_tasks", "task_file_queue",
  "history_loads", "analysis_history", "performance_metrics", "daily_stats", "exports",
]);
const ARCHIVE_STORES = Object.freeze([
  "snapshots", "snapshotChunks", "inventory", "history", "settings", "knownModels",
  "oui", "switchAddressEvidence", "mac5Models", "smartroomRoomMappings", "originalFiles",
  "singleAnalyses", "singleAnalysisChunks", "legacyObservations", "dataQualityReports", "legacySmartroomRoomMappings",
]);
function archivePageSize(collection) {
  if (collection === "snapshotChunks" || collection === "singleAnalysisChunks") return 8;
  if (collection === "originalFiles") return 4;
  return ARCHIVE_PAGE_SIZE;
}

function archiveFingerprint() {
  let hash = 2166136261;
  const addString = (value) => {
    for (let index = 0; index < value.length; index += 1) {
      hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
    }
    hash = Math.imul(hash ^ 0xff, 16777619);
  };
  return {
    addCollection: addString,
    async addPage(collection, rows) {
      for (const { key, value } of rows) {
        addString(JSON.stringify(key));
        if (collection !== "originalFiles") {
          addString(JSON.stringify(value));
          continue;
        }
        const { blob, ...metadata } = value || {};
        addString(JSON.stringify(metadata));
        for (let offset = 0; blob instanceof globalThis.Blob && offset < blob.size; offset += SOURCE_FILE_ARCHIVE_CHUNK_BYTES) {
          const bytes = new Uint8Array(await blob.slice(offset, offset + SOURCE_FILE_ARCHIVE_CHUNK_BYTES).arrayBuffer());
          for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
          hash = Math.imul(hash ^ 0xfe, 16777619);
        }
      }
    },
    digest: () => hash >>> 0,
  };
}

function snapshotCatalogRecord(metadata) {
  const summary = {};
  for (const field of SNAPSHOT_CATALOG_FIELDS) if (Object.hasOwn(metadata, field)) summary[field] = metadata[field];
  if (Array.isArray(metadata.sourceFiles)) {
    summary.sourceFiles = metadata.sourceFiles.map((source) => {
      if (typeof source === "string") return source;
      return String(source?.name || source?.fileName || source?.filename || "");
    }).filter(Boolean);
  }
  return summary;
}

function snapshotChunkLayout(metadata) {
  const deviceCount = Number(metadata.deviceCount || 0);
  const chunkCount = Number(metadata.chunkCount ?? Math.ceil(deviceCount / CHUNK_SIZE));
  if (!Number.isInteger(deviceCount) || deviceCount < 0 || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) {
    throw snapshotIntegrityError("Final-снимок повреждён: метаданные блоков некорректны");
  }
  return { deviceCount, chunkCount };
}

function checkedSnapshotChunk(chunk, index, deviceCount) {
  const expectedLength = Math.min(CHUNK_SIZE, deviceCount - index * CHUNK_SIZE);
  if (!Array.isArray(chunk?.devices) || chunk.devices.length !== expectedLength) {
    throw snapshotIntegrityError(`Final-снимок повреждён: отсутствует или неполон блок ${index + 1}`);
  }
  return chunk.devices;
}
const INVENTORY_SORT_FIELDS = Object.freeze([
  "mac", "ip", "switchIp", "switchPort", "manufacturer", "model", "deviceType",
  "hostname", "serial", "smartroomId", "room", "address", "authenticationTime",
]);
function snapshotIntegrityError(message) {
  const error = new Error(message);
  error.code = "SNAPSHOT_INTEGRITY";
  return error;
}
function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Ошибка IndexedDB"));
  });
}

function deleteCursorRows(store, indexName, range) {
  return new Promise((resolve, reject) => {
    const request = (indexName ? store.index(indexName) : store).openCursor(range);
    request.onerror = () => reject(request.error || new Error("Не удалось очистить старые данные Final"));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve(); return; }
      cursor.delete();
      cursor.continue();
    };
  });
}

function snapshotRoomIndexKeys(device = {}) {
  const keys = new Set();
  const roomKey = locationKey(device);
  if (roomKey) keys.add(`room:${roomKey}`);
  const physicalRoomKey = physicalLocationKey(device);
  if (text(device.smartroomId) && physicalRoomKey) keys.add(`room:${physicalRoomKey}`);
  if (!text(device.smartroomId)) {
    const fallbackKey = roomHistoryFallbackKey(device);
    if (fallbackKey) keys.add(fallbackKey);
  }
  return [...keys];
}

function snapshotRoomIndexQueryKeys(roomKey, room = {}) {
  const keys = [`room:${String(roomKey || "")}`];
  if (String(roomKey || "").startsWith("sr:")) {
    const fallbackKey = roomHistoryFallbackKey(room);
    if (fallbackKey) keys.push(fallbackKey);
  }
  return [...new Set(keys)];
}

function deleteComparisonBackfillIndexes(transaction) {
  const keyRange = globalThis.IDBKeyRange.bound(COMPARISON_BACKFILL_INDEX_PREFIX, `${COMPARISON_BACKFILL_INDEX_PREFIX}\uffff`);
  const chunksRange = globalThis.IDBKeyRange.bound([COMPARISON_BACKFILL_INDEX_PREFIX, ""], [`${COMPARISON_BACKFILL_INDEX_PREFIX}\uffff`, "\uffff"]);
  void deleteCursorRows(transaction.objectStore("finalAnalyticsMetadata"), "", keyRange).catch(() => {});
  void deleteCursorRows(transaction.objectStore("finalAnalytics"), "by_snapshot", chunksRange).catch(() => {});
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Транзакция IndexedDB завершилась ошибкой"));
    transaction.onabort = () => reject(transaction.error || new Error("Транзакция IndexedDB отменена"));
  });
}

function readObjectStoreKeysInBatches(store, values, keyForValue, consumeRecord, batchSize = INDEXEDDB_LOOKUP_BATCH_SIZE) {
  return new Promise((resolve, reject) => {
    let offset = 0;
    let failed = false;
    const fail = (error) => {
      if (failed) return;
      failed = true;
      reject(error);
    };
    const readNextBatch = () => {
      if (failed) return;
      if (offset >= values.length) {
        resolve();
        return;
      }
      const end = Math.min(offset + batchSize, values.length);
      let pending = end - offset;
      for (let index = offset; index < end; index += 1) {
        const value = values[index];
        let request;
        try {
          request = store.get(keyForValue(value));
        } catch (error) {
          fail(error);
          return;
        }
        request.onsuccess = () => {
          if (failed) return;
          try {
            consumeRecord(value, request.result);
          } catch (error) {
            fail(error);
            return;
          }
          pending -= 1;
          if (pending === 0) {
            offset = end;
            readNextBatch();
          }
        };
        request.onerror = () => fail(request.error || new Error("Не удалось прочитать пакет IndexedDB"));
      }
    };
    readNextBatch();
  });
}

function historyTimestampBounds(filters = {}) {
  const dateValue = (value) => {
    const raw = String(value || "");
    if (!raw) return "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error("Дата фильтра должна быть в формате ГГГГ-ММ-ДД");
    const date = new Date(`${raw}T00:00:00`);
    if (date.getFullYear() !== Number(raw.slice(0, 4)) || date.getMonth() + 1 !== Number(raw.slice(5, 7)) || date.getDate() !== Number(raw.slice(8, 10))) {
      throw new Error("Дата фильтра не существует");
    }
    return raw;
  };
  const timeValue = (value) => {
    const raw = String(value || "");
    if (!raw) return "";
    if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(raw)) throw new Error("Время фильтра должно быть в формате ЧЧ:ММ:СС");
    return raw;
  };
  const fromDate = dateValue(filters.from);
  const toDate = dateValue(filters.to);
  const fromTime = timeValue(filters.fromTime);
  const toTime = timeValue(filters.toTime);
  if (fromTime && !fromDate) throw new Error("Для времени начала выберите дату начала");
  if (toTime && !toDate) throw new Error("Для времени окончания выберите дату окончания");
  const localMillis = (date, time, end) => {
    if (!date) return null;
    let value = time || (end ? "23:59:59" : "00:00:00");
    if (value.length === 5) value += ":00";
    const timestamp = new Date(`${date}T${value}`).getTime();
    if (!Number.isFinite(timestamp)) throw new Error("Дата или время фильтра не распознаны");
    return timestamp + (end ? (time?.length === 5 ? 59_999 : 999) : 0);
  };
  const fromTimeMs = localMillis(fromDate, fromTime, false);
  const toTimeMs = localMillis(toDate, toTime, true);
  if (fromDate && toDate && fromDate > toDate) throw new Error("Начальная дата позже конечной");
  if (fromTimeMs !== null && toTimeMs !== null && fromTimeMs > toTimeMs) throw new Error("Начальное время позже конечного");
  const shiftDate = (value, days) => {
    if (!value) return "";
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + days));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  };
  return {
    from: fromDate ? `${shiftDate(fromDate, -1)}T00:00:00` : "",
    to: toDate ? `${shiftDate(toDate, 1)}T00:00:00` : "",
    fromTimeMs,
    toTimeMs,
  };
}

function historyTimestampMatches(timestamp, { fromTimeMs = null, toTimeMs = null } = {}) {
  if (fromTimeMs === null && toTimeMs === null) return true;
  const value = Date.parse(String(timestamp || ""));
  if (!Number.isFinite(value)) return false;
  return (fromTimeMs === null || value >= fromTimeMs) && (toTimeMs === null || value <= toTimeMs);
}

function historySearchCriteria(filters = {}) {
  const macQuery = String(filters.mac || "").replace(/[^0-9a-f]/gi, "").toUpperCase();
  const fieldQuery = String(filters.field || "").trim().toLocaleLowerCase("ru-RU");
  const sourceQuery = String(filters.source || "").trim().toLocaleLowerCase("ru-RU");
  const typeQuery = filters.type ? normalizeChangeType(filters.type) : "";
  const severityQuery = String(filters.severity || "").trim();
  const manufacturerQuery = String(filters.manufacturer || "").trim().toLocaleLowerCase("ru-RU");
  const modelQuery = String(filters.model || "").trim().toLocaleLowerCase("ru-RU");
  const roomQuery = String(filters.room || "").trim().toLocaleLowerCase("ru-RU");
  const dashboardQuery = String(filters.query || "").trim();
  const matchesDashboardQuery = dashboardQuery ? createDashboardDeviceMatcher({ query: dashboardQuery }) : null;
  const { from, to, fromTimeMs, toTimeMs } = historyTimestampBounds(filters);
  const range = from && to ? globalThis.IDBKeyRange.bound(from, to)
    : from ? globalThis.IDBKeyRange.lowerBound(from)
      : to ? globalThis.IDBKeyRange.upperBound(to) : null;
  const matchesBase = (event) => {
    if (!historyTimestampMatches(event.timestamp || event.createdAt, { fromTimeMs, toTimeMs })) return false;
    const eventType = normalizeChangeType(event.type);
    if (typeQuery && eventType !== typeQuery) return false;
    if (severityQuery === "critical" && !isCriticalHistoryChange(eventType, event.field || event.label || event.fieldLabel, event.oldValue ?? event.before, event.newValue ?? event.after)) return false;
    if (fieldQuery && !String(event.label || event.field || "").toLocaleLowerCase("ru-RU").includes(fieldQuery)) return false;
    if (sourceQuery && !String(event.source || "").toLocaleLowerCase("ru-RU").includes(sourceQuery)) return false;
    return true;
  };
  const matches = (event, device = null) => {
    if (!matchesBase(event)) return false;
    if (macQuery) {
      const eventMac = String(event.mac || "").replace(/[^0-9a-f]/gi, "").toUpperCase();
      const matchesPrimary = eventMac.includes(macQuery);
      let matchesAlternate = false;
      if (!matchesPrimary) visitDeviceMacAddresses(device || {}, (mac) => {
        matchesAlternate = mac.replaceAll(":", "").includes(macQuery);
        return !matchesAlternate;
      });
      if (!matchesPrimary && !matchesAlternate) return false;
    }
    if (manufacturerQuery && !String(device?.manufacturer || device?.vendor || "").toLocaleLowerCase("ru-RU").includes(manufacturerQuery)) return false;
    if (modelQuery && !String(device?.model || "").toLocaleLowerCase("ru-RU").includes(modelQuery)) return false;
    if (roomQuery && !String(device?.room || "").toLocaleLowerCase("ru-RU").includes(roomQuery)) return false;
    if (matchesDashboardQuery && !matchesDashboardQuery(device || event)
      && !matchesDashboardQuery(event)) return false;
    return true;
  };
  const needsDevice = (event) => {
    const eventMac = String(event.mac || "").replace(/[^0-9a-f]/gi, "").toUpperCase();
    return dashboardQuery || manufacturerQuery || modelQuery || roomQuery || (macQuery && !eventMac.includes(macQuery));
  };
  return { range, matchesBase, matches, needsDevice };
}

async function visitSettingPrefix(db, prefix, visit) {
  const tx = db.transaction("settings", "readonly");
  const done = transactionDone(tx);
  const range = globalThis.IDBKeyRange.bound(prefix, `${prefix}\uffff`);
  const request = tx.objectStore("settings").openCursor(range);
  await new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error || new Error("Не удалось прочитать метрики производительности"));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve(); return; }
      try {
        visit(cursor.key, cursor.value);
        cursor.continue();
      } catch (error) {
        try { tx.abort(); } catch {}
        reject(error);
      }
    };
  });
  await done;
}

async function getByKeysInBatches(db, storeName, keys) {
  const records = [];
  for (let offset = 0; offset < keys.length; offset += INDEXED_DB_KEY_READ_BATCH_SIZE) {
    const batch = keys.slice(offset, offset + INDEXED_DB_KEY_READ_BATCH_SIZE);
    const tx = db.transaction(storeName, "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore(storeName);
    try {
      records.push(...await Promise.all(batch.map((key) => requestResult(store.get(key)))));
      await done;
    } catch (error) {
      await done.catch(() => {});
      throw error;
    }
  }
  return records;
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return globalThis.btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== "string" || value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Некорректный блок исходного файла в архиве");
  }
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function sourceFileArchiveSize(base64) {
  if (typeof base64 !== "string" || base64.length % 4 !== 0
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
    throw new Error("Некорректный блок исходного файла в архиве");
  }
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return base64.length / 4 * 3 - padding;
}

const EMBEDDED_SNAPSHOT_KEYS = new Set(["devices", "allDevices", "fullDevices", "snapshotDevices", "previousFinalDevices", "currentFinalDevices"]);
const MAX_SERIALIZED_RECORD_BYTES = 64 * 1024 * 1024;
const MAX_SERIALIZED_RECORD_NODES = 1_500_000;

function databaseSanitizer({
  dropEmbeddedSnapshotRows = false,
  maxBytes = MAX_SERIALIZED_RECORD_BYTES,
  maxNodes = MAX_SERIALIZED_RECORD_NODES,
} = {}) {
  const ancestors = new WeakSet();
  let estimatedBytes = 0;
  let nodeCount = 0;
  const charge = (bytes = 8) => {
    estimatedBytes += bytes;
    nodeCount += 1;
    if (estimatedBytes > maxBytes || nodeCount > maxNodes) {
      const error = new RangeError(`Запись IndexedDB превышает предел подготовки (${maxBytes.toLocaleString("ru-RU")} байт, ${maxNodes.toLocaleString("ru-RU")} значений)`);
      error.code = "DATABASE_RECORD_LIMIT";
      error.estimatedBytes = estimatedBytes;
      error.nodeCount = nodeCount;
      throw error;
    }
  };
  const clean = (item, key = "") => {
    if (item === null || typeof item === "boolean") { charge(); return item; }
    if (typeof item === "string") { charge(item.length * 2 + 8); return item; }
    if (typeof item === "number") { charge(); return Number.isFinite(item) ? item : null; }
    if (typeof item === "undefined" || typeof item === "function" || typeof item === "symbol" || typeof item === "bigint") return undefined;
    if (item instanceof Date) { charge(32); return Number.isFinite(item.getTime()) ? item.toISOString() : null; }
    if (typeof item !== "object") return undefined;
    if (dropEmbeddedSnapshotRows && EMBEDDED_SNAPSHOT_KEYS.has(key) && Array.isArray(item)
      && item.length > 0 && item.every((row) => row && typeof row === "object" && (row.id || row.mac || row.deviceId || row.serial))) return undefined;
    if (ancestors.has(item)) return undefined;
    ancestors.add(item);
    let result;
    if (Array.isArray(item)) {
      charge(item.length * 8 + 16);
      result = item.map((entry, index) => {
        const cleaned = clean(entry, String(index));
        return cleaned === undefined ? null : cleaned;
      });
    } else {
      result = {};
      let keys = [];
      try { keys = Object.keys(item); } catch { ancestors.delete(item); return result; }
      charge(keys.length * 8 + 32);
      for (const property of keys) {
        let entry;
        try { entry = item[property]; } catch { continue; }
        charge(property.length * 2 + 8);
        const cleaned = clean(entry, property);
        if (cleaned !== undefined) result[property] = cleaned;
      }
    }
    ancestors.delete(item);
    return result;
  };
  return { clean, charge };
}

export function sanitizeForDatabase(value, options = {}) {
  const { clean } = databaseSanitizer(options);
  const cleaned = clean(value);
  return cleaned === undefined ? null : cleaned;
}

export function sanitizeArrayRangeForDatabase(values, start, end, options = {}) {
  if (!Array.isArray(values) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)
    || start < 0 || end < start || end > values.length) throw new RangeError("Некорректный диапазон устройств для подготовки IndexedDB");
  const length = end - start;
  const { clean, charge } = databaseSanitizer(options);
  charge(length * 8 + 16);
  const result = [];
  for (let index = start; index < end; index += 1) {
    const cleaned = clean(values[index], String(index - start));
    result.push(cleaned === undefined ? null : cleaned);
  }
  return result;
}

function serializable(value, options) {
  return sanitizeForDatabase(value, options);
}

function finalWriteError(error) {
  const name = String(error?.name || "");
  const detail = name === "DataCloneError"
    ? `Браузер отклонил формат клонирования записи (DataCloneError): ${error.message}`
    : name === "QuotaExceededError"
      ? `Недостаточно места в IndexedDB (QuotaExceededError): ${error.message}`
      : /out of memory|allocation failed/i.test(String(error?.message || ""))
        ? `Браузеру не хватило памяти для записи Final: ${error.message}`
        : error?.message || String(error);
  return new Error(`Final не сохранён, предыдущий снимок не изменён. ${detail}`, { cause: error });
}

function hasKnownValue(value) {
  if (typeof value === "string") return Boolean(text(value));
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") return Object.keys(value).length > 0;
  return value !== null && value !== undefined;
}

function mergeKnownRecord(previous = {}, incoming = {}) {
  const merged = { ...previous };
  for (const [key, value] of Object.entries(incoming)) if (hasKnownValue(value)) merged[key] = value;
  return merged;
}

const LEGACY_VENDOR_EMPTY_VALUES = new Set(["unknown", "not found", "n/a", "none", "null", "не определено", "неизвестно", "не указано"]);

function knownLegacyVendorValue(value) {
  const result = text(value);
  return result && !LEGACY_VENDOR_EMPTY_VALUES.has(result.toLocaleLowerCase("ru-RU")) ? result : "";
}

function legacyObservationIsNewer(candidate, current) {
  if (!current) return true;
  const timestampOrder = String(candidate.observedAt || "").localeCompare(String(current.observedAt || ""));
  if (timestampOrder) return timestampOrder > 0;
  const leftId = Number(candidate.sourceId);
  const rightId = Number(current.sourceId);
  if (Number.isFinite(leftId) && Number.isFinite(rightId)) return leftId > rightId;
  return String(candidate.sourceId || "").localeCompare(String(current.sourceId || "")) > 0;
}

function legacyVendorModelCandidateIsBetter(candidate, current) {
  if (!current) return true;
  const legacyTable = candidate.sourceTable;
  if (legacyTable && legacyTable === current.sourceTable
    && ["mac_vendor_history", "mac_model_history"].includes(legacyTable)) {
    if (candidate.timesSeen !== current.timesSeen) return candidate.timesSeen > current.timesSeen;
    if (candidate.confidence !== current.confidence) return candidate.confidence > current.confidence;
  }
  return legacyObservationIsNewer(candidate, current);
}

function legacyVendorModelConfidence(value, fallback = 0.93) {
  if (value === null || value === undefined || value === "") return fallback;
  const confidence = Number(value);
  return Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : fallback;
}

function legacyVendorPrefixRows(observation) {
  if (observation?.kind !== "vendor_model_history") return [];
  const mac = macHex(observation.mac);
  if (!mac) return [];
  const payload = observation.payload && typeof observation.payload === "object" ? observation.payload : {};
  const rawCount = payload.times_seen ?? payload.occurrences;
  const weight = rawCount === undefined || rawCount === null || rawCount === "" ? 1 : Math.max(0, Number(rawCount) || 0);
  const rows = [];
  for (const prefixLength of [10, 8, 6]) {
    const prefix = mac.slice(0, prefixLength);
    if (prefix.length !== prefixLength) continue;
    for (const [field, value] of [["vendor", knownLegacyVendorValue(payload.vendor)], ["model", knownLegacyVendorValue(payload.model)]]) {
      const rawConfidence = field === "vendor" ? payload.vendorConfidence : payload.modelConfidence;
      if (value) rows.push({ prefixLength, prefix, field, value, weight, confidence: legacyVendorModelConfidence(rawConfidence, historyConfidenceFromOccurrences(weight)) });
    }
  }
  return rows;
}

function ignoreDuplicateLegacyObservation(event) {
  if (event?.target?.error?.name !== "ConstraintError") return;
  event.preventDefault();
  event.stopPropagation();
}

function legacyObservationFilterSpec(filters = {}) {
  const fromValue = String(filters.from || filters.dateFrom || "");
  const toValue = String(filters.to || filters.dateTo || "");
  const validateDateOnly = (value) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !normalizeDate(value)) throw new Error("Дата фильтра не существует");
  };
  validateDateOnly(fromValue);
  validateDateOnly(toValue);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(fromValue) ? `${fromValue}T00:00:00` : fromValue;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(toValue) ? `${toValue}\uffff` : toValue;
  if (from && to && from > to) throw new Error("Начальная дата позже конечной");
  return {
    kind: String(filters.kind || ""),
    mac: String(filters.mac || "").replace(/[^0-9a-f]/gi, "").toUpperCase(),
    source: String(filters.source || "").trim().toLocaleLowerCase("ru-RU"),
    vendor: String(filters.vendor || "").trim().toLocaleLowerCase("ru-RU"),
    model: String(filters.model || "").trim().toLocaleLowerCase("ru-RU"),
    room: String(filters.room || "").trim().toLocaleLowerCase("ru-RU"),
    from,
    to,
  };
}

function legacyObservationFilterValue(observation, names) {
  const payload = observation?.payload && typeof observation.payload === "object" ? observation.payload : {};
  const sources = [payload, payload.decodedPayload, payload.device, payload.current_state].filter((value) => value && typeof value === "object");
  for (const source of sources) for (const name of names) {
    const value = source[name];
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return "";
}

function matchesLegacyObservation(observation, filters) {
  const observedAt = String(observation.observedAt || "");
  return (!filters.kind || observation.kind === filters.kind)
    && (!filters.mac || String(observation.mac || "").replace(/[^0-9a-f]/gi, "").toUpperCase().includes(filters.mac))
    && (!filters.source || `${String(observation.source || "")} ${legacyObservationFilterValue(observation, ["source", "source_file", "filename"])}`.toLocaleLowerCase("ru-RU").includes(filters.source))
    && (!filters.vendor || legacyObservationFilterValue(observation, ["vendor", "manufacturer"]).toLocaleLowerCase("ru-RU").includes(filters.vendor))
    && (!filters.model || legacyObservationFilterValue(observation, ["model", "device_model"]).toLocaleLowerCase("ru-RU").includes(filters.model))
    && (!filters.room || legacyObservationFilterValue(observation, ["room", "room_name"]).toLocaleLowerCase("ru-RU").includes(filters.room))
    && (!filters.from || observedAt >= filters.from)
    && (!filters.to || observedAt <= filters.to);
}

function legacyObservationDistinctValues(observation) {
  const mac = observation.mac === null || observation.mac === undefined ? null : String(observation.mac);
  return [
    ["mac", mac],
    ["vendor", legacyObservationFilterValue(observation, ["vendor", "manufacturer"])],
    ["model", legacyObservationFilterValue(observation, ["model", "device_model"])],
    ["room", legacyObservationFilterValue(observation, ["room", "room_name"])],
    ["source", String(legacyObservationFilterValue(observation, ["source", "source_file", "filename"]) || observation.source || "")],
  ].filter(([, value]) => value !== null && value !== "");
}

function legacyObservationPageRecord(observation) {
  if (observation?.kind !== "task_file_queue") return observation;
  const payload = { ...observation.payload };
  delete payload.contentBase64;
  delete payload.localBlobKey;
  return { ...observation, payload };
}

function legacyObservationArchiveRecord(observation) {
  const hasRetainedContent = observation?.kind === "task_file_queue"
    && (observation.payload?.localBlobKey || typeof observation.payload?.contentBase64 === "string");
  if (!hasRetainedContent) return observation;
  const payload = { ...observation.payload };
  delete payload.contentBase64;
  delete payload.localBlobKey;
  delete payload.contentRetainedLocally;
  delete payload.contentRetainedInSourceDatabase;
  payload.contentAvailable = false;
  return { ...observation, payload };
}

function referenceArchiveDevice(device = {}) {
  const alternateMacs = [];
  let alternateMacsTruncated = false;
  visitDeviceAlternateMacs(device, (mac) => {
    if (alternateMacs.length >= MAX_DEVICE_ALTERNATIVES) {
      alternateMacsTruncated = true;
      return false;
    }
    alternateMacs.push(mac);
    return true;
  });
  return {
    ...device,
    internalDeviceId: String(device.id || device.internalDeviceId || ""),
    vendor: String(device.manufacturer || device.vendor || ""),
    ip: String(device.ip || device.deviceIp || ""),
    mac2: String(alternateMacs[0] || device.mac2 || ""),
    alternateMacs,
    alternateMacsTruncated: Boolean(device.alternateMacsTruncated || alternateMacsTruncated),
    type: String(device.deviceType || device.type || ""),
  };
}

function referenceArchiveColumnLayout(value) {
  const columns = Array.isArray(value?.columns) ? value.columns : defaultInventoryColumnConfig().columns;
  const aliases = new Map([
    ["mac", "macFormatted"], ["manufacturer", "vendor"], ["serial", "serialNumber"], ["physicalAddress", "address"],
    ["oui3", "oui"], ["oui4", "oui"], ["oui5", "oui"], ["oui6", "oui"],
  ]);
  const supported = new Set([
    "macFormatted", "oui", "vendor", "model", "deviceType", "ip", "address", "room", "smartroomId",
    "switchIp", "switchPort", "authenticationTime", "hostname", "serialNumber", "deviceId", "deviceName", "source",
  ]);
  const order = [];
  const visible = [];
  const ouiLengths = [];
  for (const column of columns) {
    const key = String(column?.key || "");
    const ouiLength = /^oui([3-6])$/.exec(key)?.[1];
    const legacyKey = aliases.get(key) || key;
    if (ouiLength) ouiLengths.push({ key: legacyKey, length: Number(ouiLength), visible: Boolean(column.visible) });
    if (!supported.has(legacyKey)) continue;
    if (!order.includes(legacyKey)) order.push(legacyKey);
    if (column.visible && !visible.includes(legacyKey)) visible.push(legacyKey);
  }
  const oui = ouiLengths.find((item) => item.visible) || ouiLengths[0];
  return { visibleColumns: visible, columnOrder: order, ouiLength: oui?.length || 3 };
}

function legacyObservationImportRecord(observation) {
  if (observation?.kind !== "task_file_queue") return observation;
  const payload = { ...observation.payload };
  delete payload.localBlobKey;
  delete payload.contentRetainedLocally;
  if (typeof payload.contentBase64 !== "string" || !payload.contentBase64) payload.contentAvailable = false;
  return { ...observation, payload };
}

function deleteLegacyTaskQueueRecords(store, taskIds, fileHandles, onDone) {
  const targets = new Set(taskIds);
  if (!targets.size) { onDone(0); return; }
  const index = store.index("by_kind_observed");
  const range = IDBKeyRange.bound(["task_file_queue", "", ""], ["task_file_queue", "\uffff", "\uffff"]);
  let deleted = 0;
  const request = index.openCursor(range, "next");
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) { onDone(deleted); return; }
    if (targets.has(String(cursor.value.payload?.taskId || ""))) {
      if (cursor.value.payload?.localBlobKey) fileHandles.delete(cursor.value.payload.localBlobKey);
      cursor.delete();
      deleted += 1;
    }
    cursor.continue();
  };
}

function decodeLocalArchiveRecord(record) {
  if (record?.valueEncoding !== "json") return record;
  if (typeof record.valueJson !== "string") throw new Error("Локальный архив содержит некорректную сериализованную запись");
  let value;
  try {
    value = JSON.parse(record.valueJson);
  } catch {
    throw new Error("Локальный архив содержит повреждённую сериализованную запись");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Локальный архив содержит некорректную сериализованную запись");
  const { valueEncoding: _encoding, valueJson: _json, ...metadata } = record;
  return { ...metadata, value };
}

function addLegacyApplicationLog(store, observation) {
  const request = store.add(observation);
  request.onerror = (event) => {
    if (request.error?.name !== "ConstraintError") return;
    // Re-importing the same SQLite source is additive and idempotent.
    // Suppress only a duplicate primary key; all other storage errors abort.
    event.preventDefault();
    event.stopPropagation();
  };
  return request;
}

async function restoreLegacyObservationPageFast(db, page, {
  onProgress, recordsProcessed, totalRecords, restoredPrefixCounts, rememberPrefixCount,
}) {
  const tx = db.transaction(["legacyObservations", "legacyVendorModelPrefixCounts"], "readwrite");
  const done = transactionDone(tx);
  const observations = tx.objectStore("legacyObservations");
  const prefixCounts = tx.objectStore("legacyVendorModelPrefixCounts");
  const seenIds = new Set();
  const prefixDeltas = [];
  const prefixDeltasByLength = new Map();
  let queued = 0;
  try {
    for (const item of page) {
      if (!item?.id || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      observations.add(item);
      queued += 1;
      if (queued % ARCHIVE_RESTORE_LEGACY_OBSERVATION_PROGRESS_INTERVAL === 0) {
        onProgress({
          stage: "restoring",
          collection: "legacyObservations",
          recordsProcessed: recordsProcessed + queued,
          ...(totalRecords > 0 ? { totalRecords } : {}),
          transactionPending: true,
        });
      }
      for (const row of legacyVendorPrefixRows(item)) {
        let byPrefix = prefixDeltasByLength.get(row.prefixLength);
        if (!byPrefix) {
          byPrefix = new Map();
          prefixDeltasByLength.set(row.prefixLength, byPrefix);
        }
        let byField = byPrefix.get(row.prefix);
        if (!byField) {
          byField = new Map();
          byPrefix.set(row.prefix, byField);
        }
        let byValue = byField.get(row.field);
        if (!byValue) {
          byValue = new Map();
          byField.set(row.field, byValue);
        }
        const current = byValue.get(row.value);
        if (current) {
          current.row = row;
          current.weight += row.weight;
        } else {
          const key = [row.prefixLength, row.prefix, row.field, row.value];
          const delta = { key, row, weight: row.weight, serializedKey: JSON.stringify(key) };
          byValue.set(row.value, delta);
          prefixDeltas.push(delta);
        }
      }
    }
    for (const { key, row, weight, serializedKey } of prefixDeltas) {
      if (restoredPrefixCounts.has(serializedKey)) {
        const count = restoredPrefixCounts.get(serializedKey) + weight;
        prefixCounts.put({ ...row, count });
        rememberPrefixCount(serializedKey, count);
        continue;
      }
      const request = prefixCounts.add({ ...row, count: weight });
      request.onsuccess = () => rememberPrefixCount(serializedKey, weight);
      request.onerror = (event) => {
        if (request.error?.name !== "ConstraintError") return;
        event.preventDefault();
        event.stopPropagation();
        const existingRequest = prefixCounts.get(key);
        existingRequest.onsuccess = () => {
          const count = Number(existingRequest.result?.count || 0) + weight;
          prefixCounts.put({ ...row, count });
          rememberPrefixCount(serializedKey, count);
        };
      };
    }
    await done;
    return true;
  } catch (error) {
    try { tx.abort(); } catch {}
    await done.catch(() => {});
    if (error?.name === "ConstraintError" || tx.error?.name === "ConstraintError") return false;
    throw error;
  }
}

async function incrementLegacyVendorPrefixCounts(store, observation) {
  for (const row of legacyVendorPrefixRows(observation)) {
    const key = [row.prefixLength, row.prefix, row.field, row.value];
    const existing = await requestResult(store.get(key));
    store.put({ ...row, count: Number(existing?.count || 0) + row.weight });
  }
}

async function decrementLegacyVendorPrefixCount(store, row) {
  const key = [row.prefixLength, row.prefix, row.field, row.value];
  const existing = await requestResult(store.get(key));
  if (!existing) return;
  const weight = Number(row.weight);
  const decrement = Number.isFinite(weight) ? Math.max(0, weight) : 0;
  const count = Number(existing.count) || 0;
  if (count <= decrement) store.delete(key);
  else if (decrement) store.put({ ...existing, count: count - decrement });
}

function validOptionalTimestamp(value) {
  return value === undefined || value === null || value === ""
    || (typeof value === "string" && Boolean(normalizeDate(value)));
}

function validArchiveHistoryId(value) {
  return (typeof value === "string" && value.length > 0) || (typeof value === "number" && Number.isSafeInteger(value));
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function assertUniqueArchiveKey(seen, key, message) {
  if (key === undefined || key === null || key === "") return;
  const encoded = stableJson(key);
  if (seen.has(encoded)) throw new Error(message);
  seen.add(encoded);
}

function historyEventFingerprint(event) {
  const normalized = {
    ...event,
    macKey: normalizeMac(event.mac),
    timestamp: String(event.timestamp || event.createdAt || ""),
  };
  delete normalized.id;
  return stableJson(normalized);
}

function hasHistoryEvent(store, event) {
  const fingerprint = historyEventFingerprint(event);
  const snapshotIndex = event.snapshotId && store.indexNames.contains("by_snapshot")
    ? store.index("by_snapshot")
    : null;
  return new Promise((resolve, reject) => {
    const request = snapshotIndex
      ? snapshotIndex.openCursor(globalThis.IDBKeyRange.only(event.snapshotId))
      : store.openCursor();
    request.onerror = () => reject(request.error || new Error("Не удалось проверить историю архива"));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve(false); return; }
      if (historyEventFingerprint(cursor.value) === fingerprint) { resolve(true); return; }
      cursor.continue();
    };
  });
}

function validateArchive(archive) {
  if (archive?.format !== "MAC_ANALYZER_NEXT_ARCHIVE" || archive.version !== 1) throw new Error("Неподдерживаемый формат архива");
  const collections = ["snapshots", "inventory", "history", "settings", "knownModels", "oui", "switchAddressEvidence", "mac5Models", "smartroomRoomMappings", "originalFiles", "singleAnalyses", "singleAnalysisChunks", "legacyObservations", "legacyTaskQueueFiles", "dataQualityReports", "legacySmartroomRoomMappings"];
  let records = 0;
  for (const key of collections) {
    if (archive[key] !== undefined && !Array.isArray(archive[key])) throw new Error(`Некорректная структура архива: ${key}`);
    records += archive[key]?.length || 0;
  }
  if (records > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
  const ids = new Set();
  let devices = 0;
  for (const snapshot of archive.snapshots || []) {
    if (!snapshot || typeof snapshot.id !== "string" || !snapshot.id || !Array.isArray(snapshot.devices)
      || !validOptionalTimestamp(snapshot.createdAt)) throw new Error("Некорректная структура Final в архиве");
    if (ids.has(snapshot.id)) throw new Error("Архив содержит повторяющийся ID Final");
    ids.add(snapshot.id);
    devices += snapshot.devices.length;
    if (devices > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей устройств");
  }
  for (const evidence of archive.switchAddressEvidence || []) {
    if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)
      || typeof evidence.switchIp !== "string" || !evidence.switchIp.trim()
      || typeof evidence.address !== "string" || !evidence.address.trim()
      || typeof evidence.snapshotId !== "string" || !ids.has(evidence.snapshotId)
      || (evidence.createdAt !== undefined && !validOptionalTimestamp(evidence.createdAt))
      || (evidence.deviceCount !== undefined && (!Number.isSafeInteger(evidence.deviceCount) || evidence.deviceCount < 0))
      || (evidence.sampleMacs !== undefined && (!Array.isArray(evidence.sampleMacs) || evidence.sampleMacs.length > 5
        || evidence.sampleMacs.some((mac) => typeof mac !== "string")))) {
      throw new Error("Некорректное свидетельство switch IP → адрес в архиве");
    }
  }
  for (const event of archive.history || []) {
    if (!event || typeof event !== "object" || Array.isArray(event)
      || !validOptionalTimestamp(event.timestamp) || !validOptionalTimestamp(event.createdAt)
      || (event.snapshotId !== undefined && event.snapshotId !== null && event.snapshotId !== ""
        && typeof event.snapshotId !== "string")) {
      throw new Error("Некорректная запись History в архиве");
    }
    if (event?.snapshotId !== undefined && event.snapshotId !== null && event.snapshotId !== ""
      && !ids.has(event.snapshotId)) {
      throw new Error("Запись History ссылается на отсутствующий Final в архиве");
    }
  }
  for (const item of archive.knownModels || []) {
    if (!item || typeof item.mac !== "string" || normalizeMac(item.mac) !== item.mac
      || typeof item.model !== "string" || !text(item.model)) throw new Error("Некорректная запись известной модели в архиве");
  }
  const archiveUniqueKeys = [
    ["settings", (item) => item?.key, "Архив содержит повторный ключ настроек"],
    ["knownModels", (item) => item?.mac, "Архив содержит повторный ключ knownModels"],
    ["switchAddressEvidence", (item) => item?.switchIp && item?.address && item?.snapshotId ? [item.switchIp, item.address, item.snapshotId] : null, "Архив содержит повторное свидетельство switch IP → адрес"],
  ];
  for (const [collection, keyFor, message] of archiveUniqueKeys) {
    const seen = new Set();
    for (const item of archive[collection] || []) assertUniqueArchiveKey(seen, keyFor(item), message);
  }
  const analyses = new Map();
  for (const analysis of archive.singleAnalyses || []) {
    if (!analysis || typeof analysis.id !== "string" || !analysis.id || typeof analysis.filename !== "string"
      || !analysis.filename || analysis.filename.length > 1024 || typeof analysis.processedAt !== "string"
      || !normalizeDate(analysis.processedAt) || !Number.isSafeInteger(analysis.deviceCount) || analysis.deviceCount < 0
      || !Number.isSafeInteger(analysis.chunkCount) || analysis.chunkCount < 0
      || !analysis.storedRecordCounts || !Number.isSafeInteger(analysis.storedRecordCounts.invalid)
      || !Number.isSafeInteger(analysis.storedRecordCounts.invalidMacs) || !Number.isSafeInteger(analysis.storedRecordCounts.ambiguous)
      || !Number.isSafeInteger(analysis.storedRecordCounts.identityConflicts)) throw new Error("Некорректные метаданные анализа одного файла в архиве");
    if (analyses.has(analysis.id)) throw new Error("Архив содержит повторный анализ одного файла");
    const expectedCount = Math.ceil(Math.max(analysis.deviceCount, ...Object.values(analysis.storedRecordCounts), 0) / CHUNK_SIZE);
    if (analysis.chunkCount !== expectedCount) throw new Error("Число блоков анализа в архиве не совпадает с метаданными");
    analyses.set(analysis.id, analysis);
  }
  const analysisChunks = new Map();
  let analysisRowCount = 0;
  for (const chunk of archive.singleAnalysisChunks || []) {
    if (!chunk || typeof chunk.analysisId !== "string" || !analyses.has(chunk.analysisId)
      || !Number.isSafeInteger(chunk.index) || chunk.index < 0 || chunk.index >= analyses.get(chunk.analysisId).chunkCount
      || !["devices", "invalid", "invalidMacs", "ambiguous", "identityConflicts"].every((field) => Array.isArray(chunk[field]) && chunk[field].length <= CHUNK_SIZE)) {
      throw new Error("Некорректный блок анализа одного файла в архиве");
    }
    analysisRowCount += chunk.devices.length + chunk.invalid.length + chunk.invalidMacs.length + chunk.ambiguous.length + chunk.identityConflicts.length;
    if (analysisRowCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число строк анализов");
    const key = `${chunk.analysisId}\u0000${chunk.index}`;
    if (analysisChunks.has(key)) throw new Error("Архив содержит повторный блок анализа одного файла");
    analysisChunks.set(key, chunk);
  }
  const legacyObservationIds = new Set();
  const legacyTaskQueueObservations = new Map();
  for (const observation of archive.legacyObservations || []) {
    if (!observation || typeof observation.id !== "string" || !observation.id
      || !LEGACY_OBSERVATION_KINDS.includes(observation.kind)
      || observation.sourceTable !== observation.kind || typeof observation.observedAt !== "string" || !normalizeDate(observation.observedAt)
      || !observation.payload || typeof observation.payload !== "object" || Array.isArray(observation.payload)) {
      throw new Error("Некорректная запись legacy-наблюдения в архиве");
    }
    if (legacyObservationIds.has(observation.id)) throw new Error("Архив содержит повторное legacy-наблюдение");
    legacyObservationIds.add(observation.id);
    if (observation.kind === "task_file_queue") legacyTaskQueueObservations.set(observation.id, observation);
  }
  const legacyTaskQueueFileIds = new Set();
  for (const file of archive.legacyTaskQueueFiles || []) {
    const observation = legacyTaskQueueObservations.get(file?.id);
    if (typeof file?.id !== "string" || !file.id || file.id.length > 512
      || typeof file.taskId !== "string" || !file.taskId || file.taskId.length > 512
      || typeof file.filename !== "string" || !file.filename || file.filename.length > 1024
      || (file.type !== undefined && (typeof file.type !== "string" || file.type.length > 256))
      || !Number.isSafeInteger(file.size) || file.size < 1 || !Array.isArray(file.chunks)
      || file.chunks.length < 1 || file.chunks.length > MAX_ARCHIVE_RECORDS
      || observation?.payload?.taskId !== file.taskId || observation.payload.filename !== file.filename) {
      throw new Error("Некорректный файл очереди расписания в архиве");
    }
    if (legacyTaskQueueFileIds.has(file.id)) throw new Error("Архив содержит повторный файл очереди расписания");
    legacyTaskQueueFileIds.add(file.id);
    let size = 0;
    for (let index = 0; index < file.chunks.length; index += 1) {
      const chunkSize = sourceFileArchiveSize(file.chunks[index]);
      const finalChunk = index === file.chunks.length - 1;
      if (chunkSize < 1 || chunkSize > SOURCE_FILE_ARCHIVE_CHUNK_BYTES
        || (!finalChunk && chunkSize !== SOURCE_FILE_ARCHIVE_CHUNK_BYTES)) {
        throw new Error("Некорректный размер блока файла очереди в архиве");
      }
      size += chunkSize;
      if (!Number.isSafeInteger(size)) throw new Error("Размер файла очереди превышает безопасный предел");
    }
    if (size !== file.size) throw new Error("Размер файла очереди в архиве не совпадает");
  }
  const qualityReportIds = new Set();
  for (const report of archive.dataQualityReports || []) {
    if (!report || typeof report.id !== "string" || !report.id || typeof report.snapshotId !== "string" || !report.snapshotId
      || typeof report.createdAt !== "string" || !normalizeDate(report.createdAt) || !Number.isFinite(report.score) || report.score < 0 || report.score > 100
      || !["A", "B", "C", "D"].includes(report.grade) || !report.report || typeof report.report !== "object" || Array.isArray(report.report)) {
      throw new Error("Некорректный отчёт качества данных в архиве");
    }
    if (!ids.has(report.snapshotId)) throw new Error("Отчёт качества данных не связан с Final архива");
    if (qualityReportIds.has(report.id)) throw new Error("Архив содержит повторный отчёт качества данных");
    qualityReportIds.add(report.id);
  }
  const legacySmartroomMappingIds = new Set();
  for (const mapping of archive.legacySmartroomRoomMappings || []) {
    const key = keyText(mapping?.smartroomId);
    const mappingId = `${key}\u0000${text(mapping?.smartroomId)}`;
    if (!mapping || !key || mapping.smartroomIdKey !== key || mapping.id !== mappingId || !text(mapping.room)
      || typeof mapping.source !== "string" || typeof mapping.updatedAt !== "string" || !normalizeDate(mapping.updatedAt)) {
      throw new Error("Некорректная legacy Smartroom-маппинг-запись в архиве");
    }
    if (legacySmartroomMappingIds.has(mapping.id)) throw new Error("Архив содержит повторную legacy Smartroom-маппинг-запись");
    legacySmartroomMappingIds.add(mapping.id);
  }
  for (const [id, analysis] of analyses) {
    const counts = { devices: analysis.deviceCount, ...analysis.storedRecordCounts };
    for (let index = 0; index < analysis.chunkCount; index += 1) {
      const chunk = analysisChunks.get(`${id}\u0000${index}`);
      if (!chunk) throw new Error("В архиве отсутствует блок анализа одного файла");
      for (const [field, count] of Object.entries(counts)) {
        if (chunk[field].length !== Math.min(CHUNK_SIZE, Math.max(0, count - index * CHUNK_SIZE))) throw new Error("Размер блока анализа одного файла не совпадает с метаданными");
      }
    }
  }
  const originalFileKeys = new Set();
  for (const file of archive.originalFiles || []) {
    const key = `${file?.snapshotId || ""}\u0000${file?.role || ""}`;
    if (!ids.has(file?.snapshotId) || !["main", "smartroom", "ddio"].includes(file.role)
      || typeof file.name !== "string" || file.name.length > 1024
      || (file.type !== undefined && typeof file.type !== "string")
      || (file.lastModified !== undefined && (!Number.isSafeInteger(file.lastModified) || file.lastModified < 0))
      || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > MAX_SOURCE_FILE_BYTES
      || !Array.isArray(file.chunks)) throw new Error("Некорректный оригинал исходного файла в архиве");
    if (originalFileKeys.has(key)) throw new Error("Архив содержит повторный оригинал исходного файла");
    originalFileKeys.add(key);
    let size = 0;
    for (let index = 0; index < file.chunks.length; index += 1) {
      const chunk = file.chunks[index];
      const chunkSize = sourceFileArchiveSize(chunk);
      const finalChunk = index === file.chunks.length - 1;
      if (chunkSize === 0 || chunkSize > SOURCE_FILE_ARCHIVE_CHUNK_BYTES
        || (!finalChunk && chunkSize !== SOURCE_FILE_ARCHIVE_CHUNK_BYTES)) {
        throw new Error("Некорректный размер блока исходного файла в архиве");
      }
      size += chunkSize;
    }
    if (size !== file.size) throw new Error("Размер оригинала исходного файла в архиве не совпадает");
  }
  const inventoryIds = new Set();
  for (const item of archive.inventory || []) {
    if (!item || typeof item.id !== "string" || !item.id
      || !validOptionalTimestamp(item.lastSeen) || !validOptionalTimestamp(item.updatedAt)) throw new Error("Некорректная запись Inventory в архиве");
    if (inventoryIds.has(item.id)) throw new Error("Архив содержит повторный ID Inventory");
    inventoryIds.add(item.id);
  }
  const historyIds = new Set();
  for (const item of archive.history || []) {
    if (!item || typeof item !== "object" || Array.isArray(item)
      || (item.id !== undefined && item.id !== null && !validArchiveHistoryId(item.id))
      || !validOptionalTimestamp(item.timestamp) || !validOptionalTimestamp(item.createdAt)) throw new Error("Некорректная запись History в архиве");
    if (item.id !== undefined && item.id !== null) {
      const key = stableJson(item.id);
      if (historyIds.has(key)) throw new Error("Архив содержит повторный ID History");
      historyIds.add(key);
    }
  }
  for (const item of archive.settings || []) if (!item || typeof item.key !== "string" || !item.key) throw new Error("Некорректная настройка в архиве");
  const smartroomKeys = new Set();
  for (const item of archive.smartroomRoomMappings || []) {
    const key = keyText(item?.smartroomId);
    if (!key || item.smartroomIdKey !== key || !ids.has(item.sourceFinalId) || !normalizeDate(item.createdAt)
      || !["confirmed", "review"].includes(item.status) || !Array.isArray(item.alternatives) || !Array.isArray(item.sampleMacs)) {
      throw new Error("Некорректное свидетельство Smartroom ID → помещение в архиве");
    }
    if (smartroomKeys.has(key)) throw new Error("Архив содержит повторяющиеся Smartroom ID → помещение");
    smartroomKeys.add(key);
  }
  const mac5Prefixes = new Set();
  for (const item of archive.mac5Models || []) {
    const prefix = normalizeMacPrefix(item?.prefix);
    if (!prefix || prefix !== item.prefix || typeof item.model !== "string" || !text(item.model)) throw new Error("Некорректное правило MAC5 в архиве");
    if (mac5Prefixes.has(prefix)) throw new Error("Архив содержит повторяющийся префикс MAC5");
    mac5Prefixes.add(prefix);
  }
  const ouiPrefixes = new Set();
  for (const item of archive.oui || []) {
    const prefix = normalizeOuiPrefix(item?.prefix);
    if (!prefix || prefix !== item.prefix || typeof item.vendor !== "string" || !text(item.vendor)) throw new Error("Некорректное OUI-правило в архиве");
    if (ouiPrefixes.has(prefix)) throw new Error("Архив содержит повторный префикс OUI");
    ouiPrefixes.add(prefix);
  }
}

export class Database {
  #analyticsArchiveSources = new Map();

  constructor(name = DB_NAME) {
    this.name = name;
    this.connection = null;
    this.finalAnalyticsIndexWrites = new Map();
    this.finalSnapshotIntegrityCache = new Map();
    this.snapshotRoomIndexBuilds = new Map();
  }

  async #withFinalAnalyticsIndexWrite(snapshotId, operation) {
    const key = String(snapshotId);
    const previous = this.finalAnalyticsIndexWrites.get(key) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const tail = previous.catch(() => {}).then(() => gate);
    this.finalAnalyticsIndexWrites.set(key, tail);
    await previous.catch(() => {});
    try {
      return await operation();
    } finally {
      release();
      if (this.finalAnalyticsIndexWrites.get(key) === tail) this.finalAnalyticsIndexWrites.delete(key);
    }
  }

  async open() {
    if (this.connection) return this.connection;
    const request = indexedDB.open(this.name, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      let legacyInventoryBackfillDone = event.oldVersion >= 4;
      let startObservationCountMigration = null;
      if (!db.objectStoreNames.contains("snapshots")) {
        const store = db.createObjectStore("snapshots", { keyPath: "id" });
        store.createIndex("by_created", "createdAt");
      }
      const snapshotStore = request.transaction.objectStore("snapshots");
      if (!snapshotStore.indexNames.contains("by_source_key")) snapshotStore.createIndex("by_source_key", "sourceKey");
      if (!snapshotStore.indexNames.contains("by_created_id")) snapshotStore.createIndex("by_created_id", ["createdAt", "id"]);
      if (!db.objectStoreNames.contains("snapshotChunks")) db.createObjectStore("snapshotChunks", { keyPath: ["snapshotId", "index"] });
      if (!db.objectStoreNames.contains("snapshotRoomIndex")) {
        db.createObjectStore("snapshotRoomIndex", { keyPath: ["snapshotId", "roomKey", "chunkIndex"] });
      }
      if (!db.objectStoreNames.contains("snapshotRoomIndexMetadata")) db.createObjectStore("snapshotRoomIndexMetadata", { keyPath: "snapshotId" });
      if (!db.objectStoreNames.contains("inventory")) {
        const store = db.createObjectStore("inventory", { keyPath: "id" });
        store.createIndex("by_mac", "mac", { unique: false });
        store.createIndex("by_smartroom", "smartroomId", { unique: false });
      }
      const inventoryStore = request.transaction.objectStore("inventory");
      if (!inventoryStore.indexNames.contains("by_switch")) inventoryStore.createIndex("by_switch", "switchIp", { unique: false });
      if (!inventoryStore.indexNames.contains("by_alternate_mac")) inventoryStore.createIndex("by_alternate_mac", "alternateMacs", { unique: false, multiEntry: true });
      if (!inventoryStore.indexNames.contains("by_alternate_mac_normalized")) inventoryStore.createIndex("by_alternate_mac_normalized", "alternateMacKeys", { unique: false, multiEntry: true });
      if (!inventoryStore.indexNames.contains("by_device_id")) inventoryStore.createIndex("by_device_id", "deviceId", { unique: false });
      if (!inventoryStore.indexNames.contains("by_serial_identity")) inventoryStore.createIndex("by_serial_identity", "serial", { unique: false });
      if (!inventoryStore.indexNames.contains("by_device_id_normalized")) inventoryStore.createIndex("by_device_id_normalized", "deviceIdKey", { unique: false });
      if (!inventoryStore.indexNames.contains("by_serial_normalized")) inventoryStore.createIndex("by_serial_normalized", "serialKey", { unique: false });
      if (event.oldVersion < 29) {
        const cursorRequest = inventoryStore.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) {
            if (event.oldVersion < 4) {
              legacyInventoryBackfillDone = true;
              startObservationCountMigration?.();
            }
            return;
          }
          const record = cursor.value || {};
          const updated = setInventoryAlternateMacKeys({
            ...record,
            deviceIdKey: keyText(record.deviceId),
            serialKey: keyText(record.serial),
          });
          if (event.oldVersion < 4) {
            for (const field of INVENTORY_SORT_FIELDS) if (updated[field] === null || updated[field] === undefined) updated[field] = "";
          }
          cursor.update(updated);
          cursor.continue();
        };
      }
      for (const field of INVENTORY_SORT_FIELDS) {
        const indexName = `by_sort_${field}`;
        if (!inventoryStore.indexNames.contains(indexName)) inventoryStore.createIndex(indexName, [field, "id"], { unique: false });
      }
      if (!db.objectStoreNames.contains("history")) {
        const store = db.createObjectStore("history", { keyPath: "id", autoIncrement: true });
        store.createIndex("by_snapshot", "snapshotId");
        store.createIndex("by_device", "deviceId");
        store.createIndex("by_timestamp", "timestamp");
      }
      const historyStore = request.transaction.objectStore("history");
      if (!historyStore.indexNames.contains("by_device_timestamp")) {
        historyStore.createIndex("by_device_timestamp", ["deviceId", "timestamp"], { unique: false });
      }
      if (!historyStore.indexNames.contains("by_device_type")) {
        historyStore.createIndex("by_device_type", ["deviceId", "type"], { unique: false });
      }
      if (!historyStore.indexNames.contains("by_mac_timestamp")) {
        historyStore.createIndex("by_mac_timestamp", ["macKey", "timestamp"], { unique: false });
      }
      if (event.oldVersion < 22) {
        const historyCursor = historyStore.openCursor();
        historyCursor.onsuccess = () => {
          const cursor = historyCursor.result;
          if (!cursor) return;
          const eventRecord = cursor.value || {};
          const macKey = normalizeMac(eventRecord.mac);
          if (eventRecord.macKey !== macKey) cursor.update({ ...eventRecord, macKey });
          cursor.continue();
        };
      }
      if (event.oldVersion < 10) {
        const snapshotStoreForHistory = request.transaction.objectStore("snapshots");
        const cursorRequest = historyStore.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const record = cursor.value || {};
          if (typeof record.timestamp === "string") {
            cursor.continue();
            return;
          }
          const snapshotRequest = record.snapshotId ? snapshotStoreForHistory.get(record.snapshotId) : null;
          if (!snapshotRequest) {
            cursor.update({ ...record, timestamp: String(record.createdAt || "") });
            cursor.continue();
            return;
          }
          snapshotRequest.onsuccess = () => {
            const timestamp = record.timestamp || record.createdAt || snapshotRequest.result?.createdAt || "";
            cursor.update({ ...record, timestamp: String(timestamp) });
            cursor.continue();
          };
        };
      }
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "key" });
      if (!db.objectStoreNames.contains("fileHandles")) db.createObjectStore("fileHandles", { keyPath: "key" });
      if (!db.objectStoreNames.contains("originalFiles")) db.createObjectStore("originalFiles", { keyPath: ["snapshotId", "role"] });
      if (!db.objectStoreNames.contains("knownModels")) db.createObjectStore("knownModels", { keyPath: "mac" });
      if (!db.objectStoreNames.contains("mac5Models")) db.createObjectStore("mac5Models", { keyPath: "prefix" });
      if (!db.objectStoreNames.contains("oui")) db.createObjectStore("oui", { keyPath: "prefix" });
      if (!db.objectStoreNames.contains("archives")) {
        const archives = db.createObjectStore("archives", { keyPath: "id" });
        archives.createIndex("by_created_id", ["createdAt", "id"]);
      }
      const archiveStore = request.transaction.objectStore("archives");
      if (!archiveStore.indexNames.contains("by_created_id")) archiveStore.createIndex("by_created_id", ["createdAt", "id"]);
      if (event.oldVersion < 32) {
        const archiveCursor = archiveStore.openCursor();
        archiveCursor.onsuccess = () => {
          const cursor = archiveCursor.result;
          if (!cursor) return;
          const record = cursor.value || {};
          if (!record.createdAt) cursor.update({ ...record, createdAt: "1970-01-01T00:00:00.000Z" });
          cursor.continue();
        };
      }
      if (!db.objectStoreNames.contains("archiveRecords")) {
        const records = db.createObjectStore("archiveRecords", { keyPath: ["archiveId", "collection", "recordKey"] });
        records.createIndex("by_archive", "archiveId");
        records.createIndex("by_archive_collection", ["archiveId", "collection", "recordKey"]);
      }
      if (!db.objectStoreNames.contains("legacyObservationImportIds")) db.createObjectStore("legacyObservationImportIds");
      if (!db.objectStoreNames.contains("analyticsCache")) db.createObjectStore("analyticsCache", { keyPath: "key" });
      if (!db.objectStoreNames.contains("finalAnalytics")) {
        const finalAnalytics = db.createObjectStore("finalAnalytics", { keyPath: ["snapshotId", "generation", "index"] });
        finalAnalytics.createIndex("by_snapshot", ["snapshotId", "generation"], { unique: false });
      }
      const finalAnalyticsStore = request.transaction.objectStore("finalAnalytics");
      if (!finalAnalyticsStore.indexNames.contains("by_identity_lookup")) {
        finalAnalyticsStore.createIndex("by_identity_lookup", "identityLookupKeys", { unique: false, multiEntry: true });
      }
      if (!db.objectStoreNames.contains("finalAnalyticsMetadata")) db.createObjectStore("finalAnalyticsMetadata", { keyPath: "snapshotId" });
      if (!db.objectStoreNames.contains("smartroomRoomMappings")) {
        const mappings = db.createObjectStore("smartroomRoomMappings", { keyPath: "smartroomIdKey" });
        mappings.createIndex("by_snapshot", "sourceFinalId");
      }
      if (!db.objectStoreNames.contains("legacySmartroomRoomMappings")) {
        const mappings = db.createObjectStore("legacySmartroomRoomMappings", { keyPath: "id" });
        mappings.createIndex("by_updated_at", "updatedAt", { unique: false });
        mappings.createIndex("by_smartroom_id", ["smartroomIdKey", "id"], { unique: false });
      }
      if (event.oldVersion < 21) {
        const settings = request.transaction.objectStore("settings");
        const mappings = request.transaction.objectStore("legacySmartroomRoomMappings");
        const cursorRequest = settings.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const setting = cursor.value || {};
          const key = String(setting.key || "");
          if (key.startsWith("legacySmartroomRoom:")) {
            const smartroomId = text(key.slice("legacySmartroomRoom:".length));
            const smartroomIdKey = keyText(smartroomId);
            const value = setting.value && typeof setting.value === "object" ? setting.value : {};
            const room = text(value.room);
            if (smartroomIdKey && room) {
              const updatedAt = normalizeDate(value.updatedAt) ? String(value.updatedAt) : "1970-01-01T00:00:00.000Z";
              mappings.put({
                id: `${smartroomIdKey}\u0000${smartroomId}`, smartroomIdKey, smartroomId, room,
                source: text(value.source) || "Импорт SQLite",
                updatedAt,
              });
            }
          }
          cursor.continue();
        };
      }
      if (!db.objectStoreNames.contains("switchAddressEvidence")) {
        const evidence = db.createObjectStore("switchAddressEvidence", { keyPath: ["switchIp", "address", "snapshotId"] });
        evidence.createIndex("by_switch", "switchIp");
        evidence.createIndex("by_snapshot", "snapshotId");
      }
      if (!db.objectStoreNames.contains("singleAnalyses")) {
        const analyses = db.createObjectStore("singleAnalyses", { keyPath: "id" });
        analyses.createIndex("by_processed_at", "processedAt");
        analyses.createIndex("by_filename", "filename");
      }
      if (!db.objectStoreNames.contains("singleAnalysisChunks")) {
        db.createObjectStore("singleAnalysisChunks", { keyPath: ["analysisId", "index"] });
      }
      if (!db.objectStoreNames.contains("legacyObservations")) {
        const observations = db.createObjectStore("legacyObservations", { keyPath: "id" });
        observations.createIndex("by_kind_observed", ["kind", "observedAt", "id"]);
        observations.createIndex("by_mac_observed", ["mac", "observedAt", "id"]);
      }
      const legacyObservations = request.transaction.objectStore("legacyObservations");
      if (!legacyObservations.indexNames.contains("by_observed_id")) legacyObservations.createIndex("by_observed_id", ["observedAt", "id"], { unique: false });
      if (!db.objectStoreNames.contains("legacyObservationQueryScratch")) {
        db.createObjectStore("legacyObservationQueryScratch", { keyPath: ["queryId", "metric", "value"] });
      }
      const legacyObservationScratch = request.transaction.objectStore("legacyObservationQueryScratch");
      if (!legacyObservationScratch.indexNames.contains("by_query_metric_count")) {
        legacyObservationScratch.createIndex("by_query_metric_count", ["queryId", "metric", "count", "value"], { unique: false });
      }
      if (!legacyObservationScratch.indexNames.contains("by_query_metric_rank")) {
        legacyObservationScratch.createIndex("by_query_metric_rank", ["queryId", "metric", "rankCount", "value"], { unique: false });
      }
      if (!db.objectStoreNames.contains(TEMPORAL_ANALYTICS_STORE)) {
        const temporalScratch = db.createObjectStore(TEMPORAL_ANALYTICS_STORE, { keyPath: ["queryId", "metric", "value"] });
        temporalScratch.createIndex("by_query_metric_count", ["queryId", "metric", "count", "value"], { unique: false });
      }
      if (!db.objectStoreNames.contains("legacyVendorModelPrefixCounts")) {
        const counts = db.createObjectStore("legacyVendorModelPrefixCounts", { keyPath: ["prefixLength", "prefix", "field", "value"] });
        counts.createIndex("by_prefix", ["prefixLength", "prefix"], { unique: false });
      }
      if (!db.objectStoreNames.contains("dataQualityReports")) {
        const reports = db.createObjectStore("dataQualityReports", { keyPath: "id" });
        reports.createIndex("by_created", "createdAt", { unique: false });
        reports.createIndex("by_snapshot_created", ["snapshotId", "createdAt"], { unique: false });
      }
      if (event.oldVersion < 17) {
        const observations = request.transaction.objectStore("legacyObservations");
        const counts = request.transaction.objectStore("legacyVendorModelPrefixCounts");
        const cursorRequest = observations.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const rows = legacyVendorPrefixRows(cursor.value);
          let position = 0;
          const countNext = () => {
            if (position >= rows.length) {
              cursor.continue();
              return;
            }
            const row = rows[position++];
            const key = [row.prefixLength, row.prefix, row.field, row.value];
            const getRequest = counts.get(key);
            getRequest.onsuccess = () => {
              counts.put({ ...row, count: Number(getRequest.result?.count || 0) + row.weight });
              countNext();
            };
          };
          countNext();
        };
      }
      if (event.oldVersion < 11) {
        const chunks = request.transaction.objectStore("snapshotChunks");
        const inventory = request.transaction.objectStore("inventory");
        startObservationCountMigration = () => {
          const initializeInventory = inventory.openCursor();
          initializeInventory.onsuccess = () => {
            const cursor = initializeInventory.result;
            if (!cursor) return countSnapshotChunks();
            cursor.update({ ...cursor.value, observationCount: 0 });
            cursor.continue();
          };
        };
        const countSnapshotChunks = () => {
          const chunkCursor = chunks.openCursor();
          chunkCursor.onsuccess = () => {
            const cursor = chunkCursor.result;
            if (!cursor) return;
            const devices = Array.isArray(cursor.value?.devices) ? cursor.value.devices : [];
            let position = 0;
            const countNext = () => {
              if (position >= devices.length) {
                cursor.continue();
                return;
              }
              const device = devices[position++];
              if (!device?.id) {
                countNext();
                return;
              }
              const recordRequest = inventory.get(String(device.id));
              recordRequest.onsuccess = () => {
                const record = recordRequest.result;
                if (record) {
                  record.observationCount += 1;
                  inventory.put(setInventoryAlternateMacKeys(record));
                }
                countNext();
              };
            };
            countNext();
          };
        };
        if (legacyInventoryBackfillDone) startObservationCountMigration();
      }
    };
    this.connection = await requestResult(request);
    this.connection.onversionchange = () => {
      this.connection.close();
      this.connection = null;
    };
    return this.connection;
  }

  async listSnapshots({ includeDiagnostics = true, finalOnly = false, catalogOnly = false, verifyFinalIntegrity = false, skipArchivedIntegrity = false } = {}) {
    const db = await this.open();
    const tx = db.transaction("snapshots", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("snapshots");
    const chronologyIndex = store.indexNames.contains("by_created_id") ? store.index("by_created_id") : null;
    const projectRecord = (metadata) => {
      if (catalogOnly) return snapshotCatalogRecord(metadata);
      if (!includeDiagnostics && metadata.diagnostics) {
        const { diagnostics: _diagnostics, ...summary } = metadata;
        return summary;
      }
      return metadata;
    };
    const countPromise = requestResult(store.count());
    const recordsPromise = new Promise((resolve, reject) => {
      const items = [];
      let hasNonStringDate = false;
      let visitedCount = 0;
      const request = (chronologyIndex || store).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve({ items, hasNonStringDate, visitedCount });
          return;
        }
        visitedCount += 1;
        const metadata = cursor.value;
        if (metadata.createdAt != null && typeof metadata.createdAt !== "string") hasNonStringDate = true;
        if (finalOnly && !isFinalSnapshot(metadata)) {
          cursor.continue();
          return;
        }
        items.push(projectRecord(metadata));
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error("Не удалось перечислить снимки"));
    });
    const [records, totalCount] = await Promise.all([recordsPromise, countPromise, done]);
    let snapshots;
    if (!chronologyIndex) snapshots = records.items.sort(compareSnapshotHistoryMetadata);
    else if (records.visitedCount !== totalCount || records.hasNonStringDate) {
      const fallbackTx = db.transaction("snapshots", "readonly");
      const fallbackDone = transactionDone(fallbackTx);
      const fallbackStore = fallbackTx.objectStore("snapshots");
      const fallbackRecordsPromise = new Promise((resolve, reject) => {
        const items = [];
        const request = fallbackStore.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { resolve(items); return; }
          const metadata = cursor.value;
          if (!finalOnly || isFinalSnapshot(metadata)) {
            items.push(projectRecord(metadata));
          }
          cursor.continue();
        };
        request.onerror = () => reject(request.error || new Error("Не удалось перечислить снимки"));
      });
      const [fallbackRecords] = await Promise.all([fallbackRecordsPromise, fallbackDone]);
      snapshots = fallbackRecords.sort(compareSnapshotHistoryMetadata);
    } else {
      snapshots = records.items;
    }
    if (!finalOnly) return snapshots;
    if (verifyFinalIntegrity === "keys") {
      for (let offset = 0; offset < snapshots.length; offset += 100) {
        const check = db.transaction("snapshotChunks", "readonly");
        const complete = transactionDone(check);
        const store = check.objectStore("snapshotChunks");
        await Promise.all(snapshots.slice(offset, offset + 100).map(async (metadata) => {
          if (this.finalSnapshotIntegrityCache.has(metadata.id)) return;
          let layout;
          try { layout = snapshotChunkLayout(metadata); }
          catch { this.finalSnapshotIntegrityCache.set(metadata.id, false); return; }
          if (!layout.chunkCount) return;
          const count = await requestResult(store.count(IDBKeyRange.bound([metadata.id, 0], [metadata.id, layout.chunkCount - 1])));
          if (count !== layout.chunkCount) this.finalSnapshotIntegrityCache.set(metadata.id, false);
        }));
        await complete;
      }
    } else if (verifyFinalIntegrity) {
      const hidden = skipArchivedIntegrity ? (await this.analyticsSnapshotCatalog([])).hidden : null;
      for (const metadata of snapshots) {
        const id = String(metadata?.id || "");
        if (!id || hidden?.has(id) || this.finalSnapshotIntegrityCache.has(id)) continue;
        try {
          await this.forEachSnapshotChunk(id, () => {});
          this.finalSnapshotIntegrityCache.set(id, true);
        } catch (error) {
          if (error?.code !== "SNAPSHOT_INTEGRITY") throw error;
          this.finalSnapshotIntegrityCache.set(id, false);
        }
      }
    }
    return snapshots.filter(({ id }) => this.finalSnapshotIntegrityCache.get(String(id)) !== false);
  }

  async snapshotMetadataPage({ afterId = "", limit = 100, includeDiagnostics = false } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const db = await this.open();
    const tx = db.transaction("snapshots", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("snapshots");
    const countPromise = requestResult(store.count());
    const rows = [];
    let hasMore = false;
    const range = afterId ? IDBKeyRange.lowerBound(String(afterId), true) : null;
    const request = store.openCursor(range, "next");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (rows.length >= pageSize) { hasMore = true; return; }
      const metadata = cursor.value;
      if (!includeDiagnostics && metadata.diagnostics) {
        const { diagnostics: _diagnostics, ...summary } = metadata;
        rows.push(summary);
      } else rows.push(metadata);
      cursor.continue();
    };
    await done;
    const total = Number(await countPromise || 0);
    return { rows, total, hasMore, nextCursor: hasMore ? String(rows.at(-1)?.id || "") : "" };
  }

  async snapshotCreatedAtByIds(ids = []) {
    const snapshotIds = [...new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || "")).filter(Boolean))];
    if (snapshotIds.length > SNAPSHOT_TIME_LOOKUP_MAX_IDS) {
      throw new RangeError(`За один запрос можно прочитать даты не более чем для ${SNAPSHOT_TIME_LOOKUP_MAX_IDS} Final`);
    }
    if (!snapshotIds.length) return new Map();
    const db = await this.open();
    const tx = db.transaction("snapshots", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("snapshots");
    const entries = await Promise.all(snapshotIds.map(async (id) => {
      const metadata = await requestResult(store.get(id));
      return [id, String(metadata?.createdAt || "")];
    }));
    await done;
    return new Map(entries);
  }

  async deleteSnapshots(ids = [], { finalOnly = false, onProgress = () => {} } = {}) {
    const selectedIds = new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || "")).filter(Boolean));
    if (!selectedIds.size && !finalOnly) return { deleted: 0, activeSnapshotId: await this.getSetting("activeSnapshotId", "") };
    const db = await this.open();
    const storeNames = ["snapshots", "snapshotChunks", "snapshotRoomIndex", "snapshotRoomIndexMetadata", "history", "settings", "originalFiles", "finalAnalytics", "finalAnalyticsMetadata", "analyticsCache", "smartroomRoomMappings", "switchAddressEvidence", "dataQualityReports", "legacyObservationQueryScratch"];
    const tx = db.transaction(storeNames, "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const snapshots = tx.objectStore("snapshots");
    const settings = tx.objectStore("settings");
    let deleted = 0;
    let activeSnapshotId = "";
    let replaceActive = false;
    const failTransaction = (request) => {
      request.onerror = () => { try { tx.abort(); } catch {} };
    };
    const report = (phase) => { try { onProgress({ phase, deleted }); } catch {} };
    const deleteByCursor = (store, range, indexName = "") => {
      if (!indexName) {
        failTransaction(store.delete(range));
        return;
      }
      const request = store.index(indexName).getAllKeys(range, CHUNK_SIZE);
      request.onsuccess = () => {
        const keys = request.result;
        for (const key of keys) failTransaction(store.delete(key));
        if (keys.length === CHUNK_SIZE) deleteByCursor(store, range, indexName);
      };
      failTransaction(request);
    };
    const activeRequest = settings.get("activeSnapshotId");
    activeRequest.onsuccess = () => {
      const oldActiveId = String(activeRequest.result?.value || "");
      replaceActive = selectedIds.has(oldActiveId);
      let latestRemaining = null;
      const snapshotRequest = snapshots.openCursor();
      snapshotRequest.onsuccess = () => {
        const cursor = snapshotRequest.result;
        if (!cursor) {
          activeSnapshotId = replaceActive ? (latestRemaining?.id || "") : oldActiveId;
          if (replaceActive) settings.put({ key: "activeSnapshotId", value: activeSnapshotId });
          if (deleted) {
            tx.objectStore("analyticsCache").clear();
            deleteComparisonBackfillIndexes(tx);
          }
          report("committing");
          return;
        }
        const record = cursor.value;
        const id = String(record.id);
        const selected = selectedIds.has(id) || (finalOnly && isFinalSnapshot(record));
        if (selected) {
          if (id === oldActiveId) replaceActive = true;
          deleted += 1;
          if (deleted === 1 || deleted % 5 === 0) report("deleting");
          failTransaction(cursor.delete());
          deleteByCursor(tx.objectStore("snapshotChunks"), IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]));
          deleteByCursor(tx.objectStore("snapshotRoomIndex"), IDBKeyRange.bound([id, "", 0], [id, "\uffff", Number.MAX_SAFE_INTEGER]));
          failTransaction(tx.objectStore("snapshotRoomIndexMetadata").delete(id));
          deleteByCursor(tx.objectStore("history"), IDBKeyRange.only(id), "by_snapshot");
          deleteByCursor(tx.objectStore("originalFiles"), IDBKeyRange.bound([id, ""], [id, "\uffff"]));
          deleteByCursor(tx.objectStore("finalAnalytics"), IDBKeyRange.bound([id, ""], [id, "\uffff"]), "by_snapshot");
          deleteByCursor(tx.objectStore("finalAnalyticsMetadata"), IDBKeyRange.only(id));
          deleteByCursor(tx.objectStore("smartroomRoomMappings"), IDBKeyRange.only(id), "by_snapshot");
          deleteByCursor(tx.objectStore("switchAddressEvidence"), IDBKeyRange.only(id), "by_snapshot");
          deleteByCursor(tx.objectStore("dataQualityReports"), IDBKeyRange.bound([id, ""], [id, "\uffff"]), "by_snapshot_created");
          const maxIndexKey = String.fromCharCode(65535);
          deleteByCursor(tx.objectStore("legacyObservationQueryScratch"), IDBKeyRange.bound([`analytics-final-v2:${id}`, "", ""], [`analytics-final-v2:${id}`, maxIndexKey, maxIndexKey]));
        } else if (isFinalSnapshot(record)) {
          const candidate = { id: record.id, createdAt: String(record.createdAt || "") };
          if (!latestRemaining
            || candidate.createdAt.localeCompare(latestRemaining.createdAt) > 0
            || (candidate.createdAt === latestRemaining.createdAt && String(candidate.id).localeCompare(String(latestRemaining.id)) > 0)) {
            latestRemaining = candidate;
          }
        }
        cursor.continue();
      };
      failTransaction(snapshotRequest);
    };
    failTransaction(activeRequest);
    report("started");
    await done;
    if (finalOnly) this.finalSnapshotIntegrityCache.clear();
    else for (const id of selectedIds) this.finalSnapshotIntegrityCache.delete(id);
    return { deleted, activeSnapshotId };
  }

  async deleteFinalSnapshots(options = {}) {
    return this.deleteSnapshots([], { ...options, finalOnly: true });
  }

  async clearSnapshots() {
    const db = await this.open();
    const storeNames = ["snapshots", "snapshotChunks", "snapshotRoomIndex", "snapshotRoomIndexMetadata", "history", "settings", "originalFiles", "finalAnalytics", "finalAnalyticsMetadata", "analyticsCache", "smartroomRoomMappings", "switchAddressEvidence", "legacyObservationQueryScratch", TEMPORAL_ANALYTICS_STORE];
    const tx = db.transaction(storeNames, "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    try {
      const count = await requestResult(tx.objectStore("snapshots").count());
      for (const name of ["snapshots", "snapshotChunks", "snapshotRoomIndex", "snapshotRoomIndexMetadata", "history", "originalFiles", "finalAnalytics", "finalAnalyticsMetadata", "analyticsCache", "smartroomRoomMappings", "switchAddressEvidence", "legacyObservationQueryScratch", TEMPORAL_ANALYTICS_STORE]) {
        tx.objectStore(name).clear();
      }
      tx.objectStore("settings").put({ key: "activeSnapshotId", value: "" });
      await done;
      return { deleted: Number(count || 0), activeSnapshotId: "" };
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async loadSnapshotHistoryCache(signature, filters = {}) {
    return this.loadAnalyticsCache(snapshotHistoryCacheKey(filters), signature, SNAPSHOT_HISTORY_CACHE_SCHEMA);
  }

  async loadAnalyticsCache(key, signature, schemaVersion = 1) {
    const db = await this.open();
    const tx = db.transaction("analyticsCache", "readonly");
    const record = await requestResult(tx.objectStore("analyticsCache").get(key));
    await transactionDone(tx);
    return record?.schemaVersion === schemaVersion && record.signature === signature ? record.value : null;
  }

  async saveSnapshotHistoryCache(signature, value, filters = {}, options) {
    return this.saveAnalyticsCache(snapshotHistoryCacheKey(filters), signature, value, SNAPSHOT_HISTORY_CACHE_SCHEMA, options);
  }

  async #saveScopedAnalyticsCache(key, signature, value, schemaVersion, scope, onProgress) {
    const db = await this.open();
    const tx = db.transaction(["snapshots", "archives", "archiveRecords", "analyticsCache"], "readwrite");
    const done = transactionDone(tx);
    void done.catch(() => {});
    try {
      onProgress?.({ phase: "started" });
      const archiveIds = [...new Set(scope.map(({ archiveId }) => archiveId).filter(Boolean))];
      const archives = await Promise.all(archiveIds.map((id) => requestResult(tx.objectStore("archives").get(id))));
      if (archives.some((archive) => archive?.status !== "ready")) {
        await done;
        return false;
      }
      const snapshots = await Promise.all(scope.map(async ({ id, archiveId }) => archiveId
        ? decodeLocalArchiveRecord(await requestResult(tx.objectStore("archiveRecords").get([archiveId, "snapshots", JSON.stringify(id)])))?.value
        : requestResult(tx.objectStore("snapshots").get(id))));
      if (snapshots.some((snapshot, index) => !snapshot || finalAnalyticsIndexSignature(snapshot) !== scope[index].signature)) {
        await done;
        return false;
      }
      onProgress?.({ phase: "serialize-start" });
      const cleanValue = serializable(value);
      onProgress?.({ phase: "serialize-complete" });
      await requestResult(tx.objectStore("analyticsCache").put({ key, schemaVersion, signature, value: cleanValue, updatedAt: new Date().toISOString() }));
      onProgress?.({ phase: "put-complete" });
      await done;
      onProgress?.({ phase: "complete" });
      return true;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async saveAnalyticsCache(key, signature, value, schemaVersion = 1, { onProgress = null, scope = null } = {}) {
    if (scope) return this.#saveScopedAnalyticsCache(key, signature, value, schemaVersion, scope, onProgress);
    const db = await this.open();
    const tx = db.transaction(["snapshots", "analyticsCache"], "readwrite");
    const done = transactionDone(tx);
    let preparationError = null;
    let currentSignature = "";
    const signatureAccumulator = new SnapshotHistorySignatureAccumulator();
    const report = (phase, details = {}) => {
      if (typeof onProgress === "function") onProgress({ phase, ...details });
    };
    tx.addEventListener("complete", () => report("transaction-complete"));
    const snapshots = tx.objectStore("snapshots");
    const finishSignature = () => {
      currentSignature = signatureAccumulator.digest();
      if (currentSignature !== signature) return;
      try {
        report("serialize-start");
        const cleanValue = serializable(value);
        report("serialize-complete");
        const put = tx.objectStore("analyticsCache").put({ key, schemaVersion, signature, value: cleanValue, updatedAt: new Date().toISOString() });
        put.addEventListener("success", () => report("put-complete"));
      } catch (error) {
        preparationError = error;
        try { tx.abort(); } catch {}
      }
    };
    const scanDatedSnapshots = () => {
      const cursorRequest = snapshots.index("by_created").openCursor();
      cursorRequest.onerror = () => { try { tx.abort(); } catch {} };
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) {
          finishSignature();
          return;
        }
        const row = cursor.value;
        if (snapshotCreatedAtSortKey(row) && isFinalSnapshot(row)) signatureAccumulator.add(row);
        cursor.continue();
      };
    };
    const cursorRequest = snapshots.openCursor();
    cursorRequest.onerror = () => { try { tx.abort(); } catch {} };
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (cursor) {
        const row = cursor.value;
        if (!snapshotCreatedAtSortKey(row) && isFinalSnapshot(row)) signatureAccumulator.add(row);
        cursor.continue();
        return;
      }
      scanDatedSnapshots();
    };
    report("started");
    await done.catch((error) => { throw preparationError || error; });
    report("complete");
    return currentSignature === signature;
  }

  async clearAnalyticsAggregateQuery(queryId, metric = "", { onProgress = null } = {}) {
    if (!queryId) throw new TypeError("Для очистки агрегатов нужен ID запроса");
    if (onProgress !== null && typeof onProgress !== "function") throw new TypeError("Для очистки агрегатов нужен обработчик прогресса");
    const db = await this.open();
    const storeName = String(queryId).startsWith("temporal:") ? TEMPORAL_ANALYTICS_STORE : "legacyObservationQueryScratch";
    const tx = db.transaction(storeName, "readwrite");
    const done = transactionDone(tx);
    void done.catch(() => {});
    const range = IDBKeyRange.bound([queryId, metric, ""], [queryId, metric || "\uffff", "\uffff"]);
    const store = tx.objectStore(storeName);
    onProgress?.({ phase: "start", removed: 0, page: 0 });
    const countRequest = requestResult(store.count(range));
    const deleteRequest = requestResult(store.delete(range));
    const [removed] = await Promise.all([countRequest, deleteRequest]);
    onProgress?.({ phase: "complete", removed, page: removed });
    return removed;
  }

  async appendMacTimelinePage(queryId, rows = [], { snapshots = [], lookups = [], candidates = [] } = {}) {
    const id = String(queryId || "");
    if (!id.startsWith("mac-timeline:") || !Array.isArray(rows) || rows.length > 500
      || !Array.isArray(snapshots) || snapshots.length > 500 || !Array.isArray(lookups) || lookups.length > 500
      || !Array.isArray(candidates) || candidates.length > 500) {
      throw new TypeError("Некорректная страница временной хронологии MAC");
    }
    if (rows.some((row) => !row || !/^\d{17}:\d{16}$/.test(String(row.key || ""))
      || !row.event || typeof row.event !== "object" || Array.isArray(row.event))) {
      throw new TypeError("Некорректное событие временной хронологии MAC");
    }
    if (snapshots.some((snapshot) => !snapshot || !String(snapshot.id || "") || !snapshot.data || typeof snapshot.data !== "object" || Array.isArray(snapshot.data))) {
      throw new TypeError("Некорректные метаданные снимка временной хронологии MAC");
    }
    const allowedLookupMetrics = new Set(["snapshot-event", "snapshot-status", "change"]);
    if (lookups.some((lookup) => !lookup || !allowedLookupMetrics.has(String(lookup.metric || ""))
      || !String(lookup.value || "") || !lookup.data || typeof lookup.data !== "object" || Array.isArray(lookup.data))) {
      throw new TypeError("Некорректный индекс временной хронологии MAC");
    }
    if (candidates.some((candidate) => !candidate || !String(candidate.snapshotId || "")
      || !Number.isInteger(candidate.index) || candidate.index < 0
      || !candidate.data || typeof candidate.data !== "object" || Array.isArray(candidate.data))) {
      throw new TypeError("Некорректный кандидат временной хронологии MAC");
    }
    if (!rows.length && !snapshots.length && !lookups.length && !candidates.length) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    store.put({ queryId: id, metric: "", value: "lease", count: 1, rankCount: -1, updatedAt });
    for (const { key, event } of rows) {
      store.put({ queryId: id, metric: "event", value: key, count: 1, rankCount: -1, data: event, updatedAt });
      if (!event.historyOnly && ["first", "present", "changed", "observation", "ambiguous"].includes(event.status)) {
        store.put({ queryId: id, metric: "appearance", value: key, count: 1, rankCount: -1, data: key, updatedAt });
      }
      if (event.status !== "absent") {
        const source = String(event.source || event.snapshotName || "").trim();
        if (source) store.put({ queryId: id, metric: "source", value: source, count: 1, rankCount: -1, updatedAt });
      }
    }
    for (const snapshot of snapshots) {
      const value = String(snapshot.id);
      store.put({ queryId: id, metric: "snapshot-meta", value, count: 1, rankCount: -1, data: snapshot.data, updatedAt });
    }
    for (const lookup of lookups) {
      store.put({ queryId: id, metric: String(lookup.metric), value: String(lookup.value), count: 1, rankCount: -1, data: lookup.data, updatedAt });
    }
    for (const candidate of candidates) {
      const prefix = `${JSON.stringify(String(candidate.snapshotId))}:`;
      const value = `${prefix}${String(candidate.index).padStart(16, "0")}`;
      store.put({ queryId: id, metric: "candidate", value, count: 1, rankCount: -1, data: candidate.data, updatedAt });
      if (candidate.data.id) {
        const identityPrefix = `${JSON.stringify([String(candidate.snapshotId), String(candidate.data.id)])}:`;
        const identityValue = `${identityPrefix}${String(candidate.index).padStart(16, "0")}`;
        store.put({ queryId: id, metric: "candidate-id", value: identityValue, count: 1, rankCount: -1, data: { candidateValue: value }, updatedAt });
      }
    }
    await done;
    return rows.length;
  }

  async macTimelineAttachHistoryEvent(queryId, lookupKey, historyEventId) {
    const id = String(queryId || "");
    const key = String(lookupKey || "");
    const eventId = String(historyEventId ?? "");
    if (!id.startsWith("mac-timeline:")) throw new TypeError("Некорректная ссылка на событие временной хронологии MAC");
    if (!key || !eventId) return false;
    const db = await this.open();
    const readTx = db.transaction("legacyObservationQueryScratch", "readonly");
    const readDone = transactionDone(readTx);
    const lookup = await requestResult(readTx.objectStore("legacyObservationQueryScratch").get([id, "change", key]));
    await readDone;
    if (!lookup?.data?.eventKey || !Number.isInteger(lookup.data.changeIndex)) return false;
    return this.patchMacTimelineEvent(id, { eventKey: lookup.data.eventKey, changeIndex: lookup.data.changeIndex, historyEventIds: [eventId] });
  }

  async macTimelineSnapshotContext(queryId, snapshotId, { deviceId = "" } = {}) {
    const id = String(queryId || "");
    const snapshotKey = String(snapshotId || "");
    if (!id.startsWith("mac-timeline:") || !snapshotKey) throw new TypeError("Некорректный снимок временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const [snapshotRow, eventLookup] = await Promise.all([
      requestResult(store.get([id, "snapshot-meta", snapshotKey])),
      requestResult(store.get([id, "snapshot-event", snapshotKey])),
    ]);
    await done;
    let event = null;
    if (eventLookup?.data?.eventKey) {
      const eventTx = db.transaction("legacyObservationQueryScratch", "readonly");
      const eventDone = transactionDone(eventTx);
      const eventRow = await requestResult(eventTx.objectStore("legacyObservationQueryScratch").get([id, "event", eventLookup.data.eventKey]));
      await eventDone;
      event = eventRow?.data || null;
    }
    let candidate = null;
    const identity = String(deviceId || "");
    if (identity && eventLookup?.data?.status === "ambiguous") {
      const prefix = `${JSON.stringify([snapshotKey, identity])}:`;
      const candidateTx = db.transaction("legacyObservationQueryScratch", "readonly");
      const candidateDone = transactionDone(candidateTx);
      let candidateValue = "";
      let matchCount = 0;
      const request = candidateTx.objectStore("legacyObservationQueryScratch").openCursor(
        IDBKeyRange.bound([id, "candidate-id", prefix], [id, "candidate-id", `${prefix}\uffff`]),
      );
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || matchCount >= 2) return;
        matchCount += 1;
        candidateValue = cursor.value.data?.candidateValue || "";
        cursor.continue();
      };
      await candidateDone;
      if (matchCount === 1 && candidateValue) {
        const candidateReadTx = db.transaction("legacyObservationQueryScratch", "readonly");
        const candidateReadDone = transactionDone(candidateReadTx);
        const candidateRow = await requestResult(candidateReadTx.objectStore("legacyObservationQueryScratch").get([id, "candidate", candidateValue]));
        await candidateReadDone;
        candidate = candidateRow?.data || null;
      }
    }
    return { snapshot: snapshotRow?.data || null, eventLookup: eventLookup?.data || null, event, candidate };
  }

  async macTimelineHasSnapshotStatus(queryId, snapshotId, status) {
    const id = String(queryId || "");
    const snapshotKey = String(snapshotId || "");
    if (!id.startsWith("mac-timeline:") || !snapshotKey || !["first", "absent"].includes(status)) throw new TypeError("Некорректный статус снимка временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const row = await requestResult(tx.objectStore("legacyObservationQueryScratch").get([id, "snapshot-status", JSON.stringify([snapshotKey, status])]));
    await done;
    return Boolean(row);
  }

  async macTimelineAddSnapshotStatus(queryId, snapshotId, status) {
    const id = String(queryId || "");
    const snapshotKey = String(snapshotId || "");
    if (!id.startsWith("mac-timeline:") || !snapshotKey || !["first", "absent"].includes(status)) throw new TypeError("Некорректный статус снимка временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    tx.objectStore("legacyObservationQueryScratch").put({ queryId: id, metric: "snapshot-status", value: JSON.stringify([snapshotKey, status]), count: 1, rankCount: -1, data: {}, updatedAt: Date.now() });
    await done;
  }

  async patchMacTimelineEvent(queryId, { eventKey, changeIndex, historyEventIds = [] } = {}) {
    return (await this.patchMacTimelineEvents(queryId, [{ eventKey, changeIndex, historyEventIds }])) > 0;
  }

  async patchMacTimelineEvents(queryId, patches = []) {
    const id = String(queryId || "");
    if (!id.startsWith("mac-timeline:") || !Array.isArray(patches) || patches.length > 500 || patches.some(({ eventKey, changeIndex, historyEventIds }) => (
      !/^\d{17}:\d{16}$/.test(String(eventKey || ""))
      || !Number.isInteger(Math.floor(Number(changeIndex))) || Number(changeIndex) < 0 || !Array.isArray(historyEventIds)
    ))) {
      throw new TypeError("Некорректное обновление события временной хронологии MAC");
    }
    if (!patches.length) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    let updated = 0;
    for (const { eventKey, changeIndex, historyEventIds } of patches) {
      const key = String(eventKey);
      const index = Math.floor(Number(changeIndex));
      const ids = [...new Set(historyEventIds.map(String))];
      const request = store.get([id, "event", key]);
      request.onsuccess = () => {
        const row = request.result;
        const changes = Array.isArray(row?.data?.changes) ? row.data.changes : [];
        if (!changes[index]) return;
        const currentIds = Array.isArray(changes[index].historyEventIds) ? changes[index].historyEventIds.map(String) : [];
        changes[index] = { ...changes[index], historyEventIds: [...new Set([...currentIds, ...ids])] };
        store.put({ ...row, data: { ...row.data, changes }, updatedAt: Date.now() });
        updated += 1;
      };
    }
    await done;
    return updated;
  }

  async finalizeMacTimelineQuery(queryId, { anchorSize = 100 } = {}) {
    const id = String(queryId || "");
    const size = Math.max(25, Math.min(500, Math.floor(Number(anchorSize) || 100)));
    if (!id.startsWith("mac-timeline:")) throw new TypeError("Некорректный ID временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    for (const metric of ["event", "appearance"]) {
      let rowIndex = 0;
      const range = IDBKeyRange.bound([id, metric, ""], [id, metric, "\uffff"]);
      const request = store.openKeyCursor(range, metric === "appearance" ? "prev" : "next");
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (rowIndex % size === 0) {
          const anchorMetric = `${metric}-anchor`;
          const anchor = String(Math.floor(rowIndex / size)).padStart(12, "0");
          store.put({ queryId: id, metric: anchorMetric, value: anchor, count: 1, rankCount: -1, data: { value: cursor.key[2] }, updatedAt: Date.now() });
        }
        rowIndex += 1;
        cursor.continue();
      };
    }
    await done;
    return true;
  }

  async macTimelinePage(queryId, { page = 1, limit = 100, appearances = false } = {}) {
    const id = String(queryId || "");
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 100)));
    const currentPage = Math.max(1, Math.floor(Number(page) || 1));
    if (!id.startsWith("mac-timeline:")) throw new TypeError("Некорректный ID временной хронологии MAC");
    const metric = appearances ? "appearance" : "event";
    const db = await this.open();
    const countTx = db.transaction("legacyObservationQueryScratch", "readonly");
    const countDone = transactionDone(countTx);
    const store = countTx.objectStore("legacyObservationQueryScratch");
    const range = IDBKeyRange.bound([id, metric, ""], [id, metric, "\uffff"]);
    const countRequest = store.count(range);
    const offset = (currentPage - 1) * pageSize;
    const anchorSize = 100;
    const anchorOffset = Math.floor(offset / anchorSize) * anchorSize;
    const anchorPage = Math.floor(anchorOffset / anchorSize);
    const anchorRequest = store.get([id, `${metric}-anchor`, String(anchorPage).padStart(12, "0")]);
    const [count, anchor] = await Promise.all([requestResult(countRequest), requestResult(anchorRequest)]);
    const total = Number(count || 0);
    await countDone;
    const rowTx = db.transaction("legacyObservationQueryScratch", "readonly");
    const rowDone = transactionDone(rowTx);
    const rowStore = rowTx.objectStore("legacyObservationQueryScratch");
    const anchorValue = anchor?.data?.value;
    const startRange = anchorValue
      ? (appearances
        ? IDBKeyRange.bound([id, metric, ""], [id, metric, anchorValue])
        : IDBKeyRange.bound([id, metric, anchorValue], [id, metric, "\uffff"]))
      : range;
    const rows = [];
    const skip = offset - anchorOffset;
    let skipped = 0;
    let selected = 0;
    const direction = appearances ? "prev" : "next";
    const request = rowStore.openCursor(startRange, direction);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (selected >= pageSize) return;
      if (skipped < skip) {
        skipped += 1;
        cursor.continue();
        return;
      }
      if (appearances) {
        const eventKey = cursor.value.data;
        const index = selected;
        selected += 1;
        rows.length = selected;
        const eventRequest = rowStore.get([id, "event", eventKey]);
        eventRequest.onsuccess = () => { if (eventRequest.result) rows[index] = { key: eventKey, event: eventRequest.result.data }; };
      } else {
        rows.push({ key: cursor.value.value, event: cursor.value.data });
        selected += 1;
      }
      cursor.continue();
    };
    await rowDone;
    const pageEntries = rows.filter(Boolean);
    const pageRows = pageEntries.map(({ event }) => event);
    let previous = null;
    if (!appearances && offset > 0 && pageEntries.length) {
      const previousTx = db.transaction("legacyObservationQueryScratch", "readonly");
      const previousDone = transactionDone(previousTx);
      const previousRequest = previousTx.objectStore("legacyObservationQueryScratch").openCursor(
        IDBKeyRange.upperBound([id, metric, pageEntries[0].key], true), "prev",
      );
      previousRequest.onsuccess = () => { if (previousRequest.result) previous = previousRequest.result.value.data; };
      await previousDone;
    }
    return {
      rows: pageRows,
      total,
      page: currentPage,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
      previous,
      hasMore: offset + pageRows.length < total,
    };
  }

  async macTimelineCandidatePage(queryId, snapshotId, { offset = 0, limit = 100 } = {}) {
    const id = String(queryId || "");
    const snapshotKey = String(snapshotId || "");
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 100)));
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    if (!id.startsWith("mac-timeline:") || !snapshotKey) throw new TypeError("Некорректный запрос кандидатов MAC");
    const prefix = `${JSON.stringify(snapshotKey)}:`;
    const metric = "candidate";
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const range = IDBKeyRange.bound([id, metric, prefix], [id, metric, `${prefix}\uffff`]);
    const totalRequest = store.count(range);
    const rows = [];
    const lower = `${prefix}${String(start).padStart(16, "0")}`;
    const cursorRequest = store.openCursor(IDBKeyRange.bound([id, metric, lower], [id, metric, `${prefix}\uffff`]));
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor || rows.length >= pageSize) return;
      rows.push(cursor.value.data);
      cursor.continue();
    };
    const [total] = await Promise.all([requestResult(totalRequest), done]);
    return { rows, total: Number(total || 0), offset: start, hasMore: start + rows.length < Number(total || 0) };
  }

  async macTimelineSummary(queryId, stats = {}) {
    const id = String(queryId || "");
    if (!id.startsWith("mac-timeline:")) throw new TypeError("Некорректный ID временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const sourceCount = await requestResult(store.count(IDBKeyRange.bound([id, "source", ""], [id, "source", "\uffff"])));
    await done;
    return { ...stats, sourceCount: Number(sourceCount || 0) };
  }

  async clearMacTimelineQuery(queryId) {
    const id = String(queryId || "");
    if (!id.startsWith("mac-timeline:")) throw new TypeError("Некорректный ID временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const request = tx.objectStore("legacyObservationQueryScratch").openCursor(
      IDBKeyRange.bound([id, "", ""], [id, "\uffff", "\uffff"]),
    );
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    await done;
  }

  async clearExpiredMacTimelineQueries(olderThan = Date.now() - 86_400_000) {
    const cutoff = Number(olderThan);
    if (!Number.isFinite(cutoff)) throw new TypeError("Некорректный срок хранения временной хронологии MAC");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const request = tx.objectStore("legacyObservationQueryScratch").openCursor(
      IDBKeyRange.bound(["mac-timeline:", "", ""], ["mac-timeline:\uffff", "\uffff", "\uffff"]),
    );
    let currentQueryId = "";
    let stale = false;
    let removed = 0;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const row = cursor.value;
      if (row.queryId !== currentQueryId) {
        currentQueryId = row.queryId;
        stale = row.metric === "" && row.value === "lease" && Number(row.updatedAt) < cutoff;
      }
      if (stale) {
        cursor.delete();
        removed += 1;
      }
      cursor.continue();
    };
    await done;
    return removed;
  }

  async appendSwitchIpReportChanges(queryId, changes = [], { offset = 0 } = {}) {
    const id = String(queryId || "");
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    if (!id.startsWith("switch-ip-report:") || !Array.isArray(changes) || changes.length > 500) {
      throw new TypeError("Некорректный пакет временного отчёта IP коммутаторов");
    }
    if (changes.some((change) => !change || typeof change !== "object" || Array.isArray(change))) {
      throw new TypeError("Некорректная строка временного отчёта IP коммутаторов");
    }
    if (!changes.length) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    store.put({ queryId: id, metric: "", value: "lease", count: 1, rankCount: -1, updatedAt });
    for (let index = 0; index < changes.length; index += 1) {
      const change = changes[index];
      store.put({
        queryId: id,
        metric: "switch-ip-change",
        value: String(start + index).padStart(12, "0"),
        count: 0,
        rankCount: 0,
        updatedAt,
        change,
      });
    }
    await done;
    return changes.length;
  }

  async appendFinalHistoryPlanEvents(queryId, events = [], { offset = 0 } = {}) {
    const id = String(queryId || "");
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    if (!id.startsWith("history-plan:") || !Array.isArray(events) || events.length > CHUNK_SIZE) {
      throw new TypeError("Некорректный пакет временного плана History");
    }
    if (events.some((event) => !event || typeof event !== "object" || Array.isArray(event)
      || !["added", "absent", "modified"].includes(event.type))) {
      throw new TypeError("Некорректное событие временного плана History");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    store.put({ queryId: id, metric: "", value: "lease", count: 1, rankCount: -1, updatedAt });
    for (let index = 0; index < events.length; index += 1) {
      store.put({
        queryId: id,
        metric: "history-plan",
        value: String(start + index).padStart(16, "0"),
        count: 0,
        rankCount: 0,
        updatedAt,
        event: events[index],
      });
    }
    await done;
    return events.length;
  }

  async appendFinalDeviceStageChunk(queryId, devices = [], { offset = 0, total = null, identityEntries = new Map() } = {}) {
    const id = String(queryId || "");
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    const declaredTotal = total == null ? -1 : Number(total);
    const identities = identityEntries instanceof Map ? [...identityEntries] : Array.isArray(identityEntries) ? identityEntries : null;
    if (!id.startsWith("final-device-stage:") || !Array.isArray(devices) || !devices.length || devices.length > CHUNK_SIZE
      || !Number.isSafeInteger(declaredTotal) || declaredTotal < -1 || (declaredTotal >= 0 && start + devices.length > declaredTotal)
      || !identities || identities.some((entry) => {
        if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string" || !entry[0]) return true;
        const value = entry[1];
        const count = typeof value === "number" ? 1 : Array.isArray(value) ? Number(value[0]) : 0;
        const first = typeof value === "number" ? value : value?.[1];
        const second = typeof value === "number" ? value : value?.[2];
        return !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(first) || first < 0
          || first >= start + devices.length || (count > 1 && (!Number.isSafeInteger(second) || second < 0 || second >= start + devices.length));
      })
      || devices.some((device) => !device || typeof device !== "object" || Array.isArray(device))) {
      throw new TypeError("Некорректный пакет временного Final");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const leaseRequest = store.get([id, "", "lease"]);
    leaseRequest.onsuccess = () => {
      const lease = leaseRequest.result;
      const expectedOffset = Number(lease?.stagedCount || 0);
      if ((lease && Number(lease.count) !== declaredTotal) || expectedOffset !== start) {
        try { tx.abort(); } catch {}
        return;
      }
      const updatedAt = Date.now();
      store.put({ queryId: id, metric: "", value: "lease", count: declaredTotal, stagedCount: start + devices.length, rankCount: -1, updatedAt });
      for (let index = 0; index < devices.length; index += 1) {
        store.put({
          queryId: id,
          metric: "final-device-stage",
          value: String(start + index).padStart(16, "0"),
          count: 0,
          rankCount: 0,
          updatedAt,
          device: devices[index],
        });
      }
      for (const [key, value] of identities) {
        const count = typeof value === "number" ? 1 : Number(value[0]);
        const first = typeof value === "number" ? value : value[1];
        const second = typeof value === "number" ? value : value[2];
        store.put({
          queryId: id,
          metric: "final-device-identity",
          value: key,
          count,
          rankCount: 0,
          positions: [first, count > 1 ? second : first],
          updatedAt,
        });
      }
    };
    await done;
    return devices.length;
  }

  async finalizeFinalDeviceStage(queryId, total) {
    const id = String(queryId || "");
    const declaredTotal = Number(total);
    if (!id.startsWith("final-device-stage:") || !Number.isSafeInteger(declaredTotal) || declaredTotal < 0) {
      throw new TypeError("Некорректное общее число устройств временного Final");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const request = store.get([id, "", "lease"]);
    request.onsuccess = () => {
      const lease = request.result;
      if (!lease || Number(lease.rankCount) !== -1 || Number(lease.stagedCount) !== declaredTotal
        || (Number(lease.count) !== -1 && Number(lease.count) !== declaredTotal)) {
        try { tx.abort(); } catch {}
        return;
      }
      store.put({ ...lease, count: declaredTotal, stagedCount: declaredTotal, updatedAt: Date.now() });
    };
    await done;
    return declaredTotal;
  }

  async finalDeviceStagePage(queryId, { offset = 0, limit = CHUNK_SIZE } = {}) {
    const id = String(queryId || "");
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    const pageLimit = Math.max(1, Math.min(CHUNK_SIZE, Math.floor(Number(limit) || CHUNK_SIZE)));
    if (!id.startsWith("final-device-stage:")) throw new TypeError("Некорректный ID временного Final");
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const range = IDBKeyRange.bound(
      [id, "final-device-stage", String(start).padStart(16, "0")],
      [id, "final-device-stage", String(start + pageLimit).padStart(16, "0")],
      false,
      true,
    );
    const rows = [];
    const request = store.openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (cursor.value.value !== String(start + rows.length).padStart(16, "0") || !cursor.value.device) {
        try { tx.abort(); } catch {}
        return;
      }
      rows.push(cursor.value.device);
      cursor.continue();
    };
    await done;
    return rows;
  }

  async finalDeviceStageDevicesAtPositions(queryId, positions = []) {
    const id = String(queryId || "");
    if (!Array.isArray(positions) || positions.length > 10_000) {
      throw new TypeError("Некорректный список позиций временного Final");
    }
    const uniquePositions = [...new Set(positions)];
    if (!id.startsWith("final-device-stage:") || uniquePositions.length > 10_000
      || uniquePositions.some((position) => !Number.isSafeInteger(position) || position < 0)) {
      throw new TypeError("Некорректный список позиций временного Final");
    }
    if (!uniquePositions.length) return new Map();
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const rows = new Map();
    const reads = readObjectStoreKeysInBatches(
      store,
      uniquePositions,
      (position) => [id, "final-device-stage", String(position).padStart(16, "0")],
      (position, record) => {
      if (!record || record.value !== String(position).padStart(16, "0") || !record.device || typeof record.device !== "object") {
        throw new Error(`Хранилище Final вернуло неполную запись устройства ${position + 1}`);
      }
        rows.set(position, record.device);
      },
    );
    try {
      await reads;
      await done;
    } catch (error) {
      await done.catch(() => {});
      throw error;
    }
    return rows;
  }

  async finalDeviceStageIdentityEntries(queryId, keys = []) {
    const id = String(queryId || "");
    if (!Array.isArray(keys) || keys.length > 20_000) {
      throw new TypeError("Некорректные ключи идентичности временного Final");
    }
    const uniqueKeys = [...new Set(keys)];
    if (!id.startsWith("final-device-stage:") || uniqueKeys.some((key) => typeof key !== "string" || !key)) {
      throw new TypeError("Некорректные ключи идентичности временного Final");
    }
    if (!uniqueKeys.length) return new Map();
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const rows = new Map();
    const reads = readObjectStoreKeysInBatches(
      store,
      uniqueKeys,
      (key) => [id, "final-device-identity", key],
      (key, record) => {
        if (!record) return;
      const count = Number(record.count);
      const positions = record.positions;
      if (!Number.isSafeInteger(count) || count < 1 || !Array.isArray(positions) || positions.length !== 2
        || positions.some((position) => !Number.isSafeInteger(position) || position < 0)
        || (count === 1 && !Number.isSafeInteger(positions[0]))) {
        throw new Error("Повреждён временный индекс идентичности Final");
      }
        rows.set(key, count === 1 ? positions[0] : [count, positions[0], positions[1]]);
      },
    );
    try {
      await reads;
      await done;
    } catch (error) {
      await done.catch(() => {});
      throw error;
    }
    return rows;
  }

  async appendFinalCurrentRoomEvidencePage(queryId, devices = []) {
    const id = String(queryId || "");
    if (!id.startsWith("final-device-stage:") || !Array.isArray(devices) || devices.length > CHUNK_SIZE) {
      throw new TypeError("Некорректная страница current Smartroom room evidence");
    }
    const page = new Map();
    for (const device of devices) {
      const smartroomId = text(device?.smartroomId);
      const idKey = keyText(smartroomId);
      const room = text(device?.room);
      if (!idKey || !room) continue;
      let entry = page.get(idKey);
      if (!entry) {
        entry = { smartroomId, room, ambiguous: false, deviceCount: 0, sampleMacs: [] };
        page.set(idKey, entry);
      } else if (entry.room !== room) entry.ambiguous = true;
      entry.deviceCount += 1;
      const mac = normalizeMac(device?.mac);
      if (mac && !entry.sampleMacs.includes(mac) && entry.sampleMacs.length < 5) entry.sampleMacs.push(mac);
    }
    if (!page.size) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    for (const [key, incoming] of page) {
      const request = store.get([id, "final-current-room", key]);
      request.onsuccess = () => {
        const previous = request.result?.entry;
        const ambiguous = Boolean(previous?.ambiguous || incoming.ambiguous
          || (previous?.room && incoming.room && previous.room !== incoming.room));
        const sampleMacs = [...(previous?.sampleMacs || [])];
        for (const mac of incoming.sampleMacs) {
          if (sampleMacs.length >= 5) break;
          if (!sampleMacs.includes(mac)) sampleMacs.push(mac);
        }
        store.put({
          queryId: id,
          metric: "final-current-room",
          value: key,
          count: 0,
          rankCount: 0,
          updatedAt,
          entry: {
            smartroomId: previous?.smartroomId || incoming.smartroomId,
            room: ambiguous ? "" : previous?.room || incoming.room,
            ambiguous,
            deviceCount: Number(previous?.deviceCount || 0) + incoming.deviceCount,
            sampleMacs,
          },
        });
      };
    }
    await done;
    return page.size;
  }

  async finalCurrentRoomEvidenceForIds(queryId, keys = []) {
    const id = String(queryId || "");
    const uniqueKeys = [...new Set(keys)];
    if (!id.startsWith("final-device-stage:") || uniqueKeys.length > CHUNK_SIZE
      || uniqueKeys.some((key) => typeof key !== "string" || !key)) {
      throw new TypeError("Некорректные ключи current Smartroom room evidence");
    }
    if (!uniqueKeys.length) return new Map();
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const rows = await Promise.all(uniqueKeys.map(async (key) => {
      const record = await requestResult(store.get([id, "final-current-room", key]));
      const evidence = record?.entry;
      if (!evidence) return null;
      return [key, {
        smartroomId: evidence.smartroomId,
        room: evidence.ambiguous ? "" : evidence.room,
        status: evidence.ambiguous ? "review" : "confirmed",
        deviceCount: evidence.deviceCount,
        sampleMacs: evidence.sampleMacs,
      }];
    }));
    await done;
    return new Map(rows.filter(Boolean));
  }

  async appendFinalDdIoEvidencePage(queryId, index) {
    const id = String(queryId || "");
    const macEntries = index instanceof Map ? [...index] : null;
    const deviceEntries = index?.byDeviceId instanceof Map ? [...index.byDeviceId] : null;
    if (!id.startsWith("final-device-stage:") || !macEntries || !deviceEntries
      || macEntries.length > CHUNK_SIZE * 2 || deviceEntries.length > CHUNK_SIZE
      || macEntries.some(([mac, entry]) => normalizeMac(mac) !== mac || !entry || typeof entry !== "object" || Array.isArray(entry))
      || deviceEntries.some(([key, entry]) => typeof key !== "string" || !key || !entry || typeof entry !== "object" || Array.isArray(entry))) {
      throw new TypeError("Некорректная страница временного DDIO evidence index");
    }
    if (!macEntries.length && !deviceEntries.length) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    for (const [metric, entries] of [["final-ddio-mac", macEntries], ["final-ddio-device", deviceEntries]]) {
      for (const [key, entry] of entries) {
        const request = store.get([id, metric, key]);
        request.onsuccess = () => {
          const merged = mergeDdIoEvidenceEntry(request.result?.entry, entry);
          store.put({ queryId: id, metric, value: key, count: 0, rankCount: 0, updatedAt, entry: merged });
        };
      }
    }
    await done;
    return macEntries.length + deviceEntries.length;
  }

  async finalDdIoEvidenceForKeys(queryId, macKeys = [], deviceKeys = []) {
    const id = String(queryId || "");
    const macs = [...new Set(macKeys)];
    const deviceIds = [...new Set(deviceKeys)];
    if (!id.startsWith("final-device-stage:") || macs.length + deviceIds.length > 20_000
      || macs.some((mac) => typeof mac !== "string" || normalizeMac(mac) !== mac)
      || deviceIds.some((key) => typeof key !== "string" || !key)) {
      throw new TypeError("Некорректные ключи временного DDIO evidence index");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const macEntries = new Map();
    const deviceEntries = new Map();
    const groups = [
      { metric: "final-ddio-mac", keys: macs, result: macEntries },
      { metric: "final-ddio-device", keys: deviceIds, result: deviceEntries },
    ];
    let groupIndex = 0;
    let offset = 0;
    const readDone = new Promise((resolve, reject) => {
      const readNextPage = () => {
        while (groupIndex < groups.length && offset >= groups[groupIndex].keys.length) {
          groupIndex += 1;
          offset = 0;
        }
        if (groupIndex >= groups.length) {
          resolve();
          return;
        }
        const group = groups[groupIndex];
        const end = Math.min(offset + INDEXEDDB_LOOKUP_BATCH_SIZE, group.keys.length);
        let pending = end - offset;
        for (let index = offset; index < end; index += 1) {
          const key = group.keys[index];
          const request = store.get([id, group.metric, key]);
          request.onsuccess = () => {
            const entry = request.result?.entry;
            if (entry && typeof entry === "object" && !Array.isArray(entry)) group.result.set(key, entry);
            pending -= 1;
            if (pending === 0) {
              offset = end;
              readNextPage();
            }
          };
          request.onerror = () => reject(request.error || new Error("Не удалось прочитать временные DDIO evidence"));
        }
      };
      readNextPage();
    });
    try {
      await readDone;
      await done;
    } catch (error) {
      await done.catch(() => {});
      throw error;
    }
    Object.defineProperty(macEntries, "byDeviceId", { value: deviceEntries });
    return macEntries;
  }

  async writeFinalDeviceStageIdentityEntries(queryId, entries = new Map(), { maxPositionExclusive = Number.MAX_SAFE_INTEGER } = {}) {
    const id = String(queryId || "");
    const rows = entries instanceof Map ? [...entries] : Array.isArray(entries) ? entries : null;
    if (!id.startsWith("final-device-stage:") || !rows
      || !Number.isSafeInteger(maxPositionExclusive) || maxPositionExclusive < 0
      || rows.some((entry) => {
        if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string" || !entry[0]) return true;
        const value = entry[1];
        const count = typeof value === "number" ? 1 : Array.isArray(value) ? Number(value[0]) : 0;
        const first = typeof value === "number" ? value : value?.[1];
        const second = typeof value === "number" ? value : value?.[2];
        return !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(first) || first < 0
          || first >= maxPositionExclusive || (count > 1 && (!Number.isSafeInteger(second) || second < 0 || second >= maxPositionExclusive));
      })) {
      throw new TypeError("Некорректные записи индекса идентичности временного Final");
    }
    if (!rows.length) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const leaseRequest = store.get([id, "", "lease"]);
    leaseRequest.onsuccess = () => {
      const lease = leaseRequest.result;
      const stagedCount = Number(lease?.stagedCount);
      if (Number(lease?.rankCount) !== -1 || !Number.isSafeInteger(stagedCount)
        || maxPositionExclusive > stagedCount + CHUNK_SIZE) {
        try { tx.abort(); } catch {}
        return;
      }
      const updatedAt = Date.now();
      for (const [key, value] of rows) {
        const count = typeof value === "number" ? 1 : Number(value[0]);
        const first = typeof value === "number" ? value : value[1];
        const second = typeof value === "number" ? value : value[2];
        store.put({
          queryId: id,
          metric: "final-device-identity",
          value: key,
          count,
          rankCount: 0,
          positions: [first, count > 1 ? second : first],
          updatedAt,
        });
      }
    };
    await done;
    return rows.length;
  }

  async replaceFinalDeviceStageDevicesAtPositions(queryId, updates = new Map()) {
    const id = String(queryId || "");
    const entries = updates instanceof Map ? [...updates] : Array.isArray(updates) ? updates : null;
    if (!id.startsWith("final-device-stage:") || !entries || entries.length > CHUNK_SIZE
      || entries.some((entry) => !Array.isArray(entry) || entry.length !== 2
        || !Number.isSafeInteger(entry[0]) || entry[0] < 0
        || !entry[1] || typeof entry[1] !== "object" || Array.isArray(entry[1]))) {
      throw new TypeError("Некорректные изменения устройств временного Final");
    }
    if (!entries.length) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const leaseRequest = store.get([id, "", "lease"]);
    leaseRequest.onsuccess = () => {
      const lease = leaseRequest.result;
      const stagedCount = Number(lease?.stagedCount);
      const total = Number(lease?.count);
      if (Number(lease?.rankCount) !== -1 || !Number.isSafeInteger(stagedCount)
        || (total !== -1 && (!Number.isSafeInteger(total) || total < stagedCount))
        || entries.some(([position]) => position >= stagedCount)) {
        try { tx.abort(); } catch {}
        return;
      }
      const updatedAt = Date.now();
      for (const [position, device] of entries) {
        store.put({
          queryId: id,
          metric: "final-device-stage",
          value: String(position).padStart(16, "0"),
          count: 0,
          rankCount: 0,
          updatedAt,
          device,
        });
      }
    };
    await done;
    return entries.length;
  }

  async replaceFinalDeviceStagePage(queryId, { offset = 0, devices = [] } = {}) {
    const id = String(queryId || "");
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    if (!id.startsWith("final-device-stage:") || !Array.isArray(devices) || !devices.length || devices.length > CHUNK_SIZE
      || devices.some((device) => !device || typeof device !== "object" || Array.isArray(device))) {
      throw new TypeError("Некорректная страница временного Final");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const leaseRequest = store.get([id, "", "lease"]);
    leaseRequest.onsuccess = () => {
      const lease = leaseRequest.result;
      const stagedCount = Number(lease?.stagedCount);
      const declaredTotal = Number(lease?.count);
      if (Number(lease?.rankCount) !== -1 || !Number.isSafeInteger(stagedCount) || stagedCount < start + devices.length
        || !Number.isSafeInteger(declaredTotal) || (declaredTotal !== -1 && declaredTotal < stagedCount)) {
        try { tx.abort(); } catch {}
        return;
      }
      // Callers read and validate this complete page before mutating it. Write
      // its stable compound keys directly instead of rescanning the same
      // cursor range on every enrichment pass.
      const updatedAt = Date.now();
      for (let index = 0; index < devices.length; index += 1) {
        store.put({
          queryId: id,
          metric: "final-device-stage",
          value: String(start + index).padStart(16, "0"),
          count: 0,
          rankCount: 0,
          updatedAt,
          device: devices[index],
        });
      }
    };
    await done;
    return devices.length;
  }

  async switchIpReportChangesPage(queryId, { offset = 0, limit = 100 } = {}) {
    const id = String(queryId || "");
    if (!id.startsWith("switch-ip-report:")) throw new TypeError("Некорректный ID временного отчёта IP коммутаторов");
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const db = await this.open();
    const range = IDBKeyRange.bound([id, "switch-ip-change", ""], [id, "switch-ip-change", "\uffff"]);
    const countTx = db.transaction("legacyObservationQueryScratch", "readonly");
    const countDone = transactionDone(countTx);
    const total = Number(await requestResult(countTx.objectStore("legacyObservationQueryScratch").count(range)) || 0);
    await countDone;
    const lastOffset = Math.max(0, Math.floor((Math.max(total, 1) - 1) / pageSize) * pageSize);
    const requestedOffset = Math.max(0, Math.floor(Number(offset) || 0));
    const pageOffset = Math.min(lastOffset, Math.floor(requestedOffset / pageSize) * pageSize);
    const rows = [];
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    await new Promise((resolve, reject) => {
      let skipped = 0;
      const request = tx.objectStore("legacyObservationQueryScratch").openCursor(range);
      request.onerror = () => reject(request.error || new Error("Не удалось прочитать страницу отчёта IP коммутаторов"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(); return; }
        if (skipped < pageOffset) {
          skipped += 1;
          cursor.continue();
          return;
        }
        rows.push(cursor.value.change);
        if (rows.length < pageSize) cursor.continue();
        else resolve();
      };
    });
    await done;
    return {
      rows,
      total,
      offset: pageOffset,
      limit: pageSize,
      hasPrevious: pageOffset > 0,
      hasNext: pageOffset + rows.length < total,
    };
  }

  async addAnalyticsDistinctBatch(queryId, metric, values = [], alsoMetric = "", onProgress = null) {
    if (!queryId || !metric || !Array.isArray(values)) throw new TypeError("Для временного множества нужны ID запроса, тип и значения");
    const unique = [...new Set(values.map((value) => String(value || "")).filter(Boolean))];
    const temporalQuery = String(queryId).startsWith("temporal:");
    const secondaryMetric = String(alsoMetric || "");
    if (secondaryMetric && (!temporalQuery || secondaryMetric === metric)) throw new TypeError("Дополнительный тип допустим только для двух разных временных множеств");
    if (!unique.length && !temporalQuery) return 0;
    if (typeof onProgress === "function") onProgress("opening", unique.length);
    const db = await this.open();
    if (typeof onProgress === "function") onProgress("transaction", unique.length);
    const storeName = temporalQuery ? TEMPORAL_ANALYTICS_STORE : "legacyObservationQueryScratch";
    const tx = db.transaction(storeName, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(storeName);
    const updatedAt = Date.now();
    if (temporalQuery) store.put({ queryId, metric: "", value: "lease", count: 1, rankCount: -1, updatedAt });
    const writeSetEntry = (record) => {
      // Temporal MAC records are set members with a fixed count of one. put()
      // makes repeated MACs idempotent without queuing a ConstraintError for
      // every duplicate from overlapping Final snapshots.
      store.put(record);
    };
    for (const value of unique) {
      writeSetEntry({ queryId, metric, value, count: 1, rankCount: -1, updatedAt });
      if (secondaryMetric) writeSetEntry({ queryId, metric: secondaryMetric, value, count: 1, rankCount: -1, updatedAt });
    }
    if (typeof onProgress === "function") onProgress("queued", unique.length);
    await done;
    if (typeof onProgress === "function") onProgress("committed", unique.length);
    return unique.length;
  }

  async clearExpiredAnalyticsAggregateQueries(queryIdPrefix, olderThan = Date.now() - 86_400_000) {
    const prefix = String(queryIdPrefix || "");
    const cutoff = Number(olderThan);
    if (!prefix || !Number.isFinite(cutoff)) throw new TypeError("Для очистки устаревших агрегатов нужны префикс и дата");
    const db = await this.open();
    const storeName = prefix.startsWith("temporal:") ? TEMPORAL_ANALYTICS_STORE : "legacyObservationQueryScratch";
    const tx = db.transaction(storeName, "readwrite");
    const done = transactionDone(tx);
    const range = IDBKeyRange.bound([prefix, "", ""], [`${prefix}\uffff`, "\uffff", "\uffff"]);
    const request = tx.objectStore(storeName).openCursor(range);
    let removed = 0;
    let currentQueryId = "";
    let currentQueryIsActive = false;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const record = cursor.value;
      if (record.queryId !== currentQueryId) {
        currentQueryId = record.queryId;
        currentQueryIsActive = record.metric === "" && record.value === "lease" && Number(record.updatedAt || 0) >= cutoff;
      }
      if (!currentQueryIsActive) {
        cursor.delete();
        removed += 1;
      }
      cursor.continue();
    };
    await done;
    return removed;
  }

  async compareAnalyticsDistinctMetrics(queryId, previousMetric, currentMetric) {
    if (!queryId || !previousMetric || !currentMetric) throw new TypeError("Для сравнения нужны два временных множества");
    const db = await this.open();
    const storeName = String(queryId).startsWith("temporal:") ? TEMPORAL_ANALYTICS_STORE : "legacyObservationQueryScratch";
    const tx = db.transaction(storeName, "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore(storeName);
    const pageSize = 500;
    const upperFor = (metric) => [queryId, metric, "\uffff"];
    const stats = { previousCount: 0, currentCount: 0, added: 0, removed: 0 };
    const previous = { metric: previousMetric, countField: "previousCount", differenceField: "removed", keys: [], index: 0, lastKey: null, pending: false, done: false };
    const current = { metric: currentMetric, countField: "currentCount", differenceField: "added", keys: [], index: 0, lastKey: null, pending: false, done: false };
    const countRemaining = (state) => {
      const startKey = state.keys[state.index];
      const request = store.count(globalThis.IDBKeyRange.bound(startKey, upperFor(state.metric)));
      request.onsuccess = () => {
        const remaining = Number(request.result || 0);
        stats[state.countField] += remaining;
        stats[state.differenceField] += remaining;
      };
    };
    const requestNextPage = (state) => {
      state.pending = true;
      const upper = upperFor(state.metric);
      const range = state.lastKey
        ? globalThis.IDBKeyRange.bound(state.lastKey, upper, true, false)
        : globalThis.IDBKeyRange.bound([queryId, state.metric, ""], upper);
      const request = store.getAllKeys(range, pageSize);
      request.onsuccess = () => {
        state.keys = request.result || [];
        state.index = 0;
        state.pending = false;
        if (!state.keys.length) state.done = true;
        else state.lastKey = state.keys[state.keys.length - 1];
        compare();
      };
    };
    const advance = (state) => { state.index += 1; };
    const compare = () => {
      if (previous.pending || current.pending) return;
      while (true) {
        const previousHasKey = previous.index < previous.keys.length;
        const currentHasKey = current.index < current.keys.length;
        if (previous.done && current.done) return;
        if (previous.done && !currentHasKey) {
          if (!current.done) requestNextPage(current);
          return;
        }
        if (current.done && !previousHasKey) {
          if (!previous.done) requestNextPage(previous);
          return;
        }
        if (previous.done) {
          countRemaining(current);
          return;
        }
        if (current.done) {
          countRemaining(previous);
          return;
        }
        if (!previousHasKey) {
          requestNextPage(previous);
          return;
        }
        if (!currentHasKey) {
          requestNextPage(current);
          return;
        }
        const previousKey = previous.keys[previous.index];
        const currentKey = current.keys[current.index];
        const previousValue = String(previousKey[2]);
        const currentValue = String(currentKey[2]);
        if (previousValue === currentValue) {
          stats.previousCount += 1;
          stats.currentCount += 1;
          advance(previous);
          advance(current);
        } else if (previousValue < currentValue) {
          stats.previousCount += 1;
          stats.removed += 1;
          advance(previous);
        } else {
          stats.currentCount += 1;
          stats.added += 1;
          advance(current);
        }
      }
    };
    requestNextPage(previous);
    requestNextPage(current);
    await done;
    return stats;
  }

  async mergeAnalyticsAggregateBatch(queryId, metric, rows = []) {
    if (!queryId || !metric || !Array.isArray(rows)) throw new TypeError("Для агрегата нужны ID запроса, тип и строки");
    if (!rows.length) return 0;
    const batch = new Map();
    for (const row of rows) {
      const value = String(row?.value ?? "");
      const count = Number(row?.count ?? 1);
      if (!value || !Number.isSafeInteger(count) || count < 1) continue;
      const previous = batch.get(value);
      batch.set(value, {
        value,
        count: (previous?.count || 0) + count,
        data: row.data === undefined ? previous?.data : serializable(row.data),
      });
    }
    if (!batch.size) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    for (const row of batch.values()) {
      const request = store.get([queryId, metric, row.value]);
      request.onsuccess = () => {
        const previous = request.result;
        store.put({
          queryId,
          metric,
          value: row.value,
          count: Number(previous?.count || 0) + row.count,
          rankCount: -(Number(previous?.count || 0) + row.count),
          data: row.data === undefined ? previous?.data : row.data,
        });
      };
    }
    await done;
    return batch.size;
  }

  async mergeUniqueAnalyticsAggregateBatch(queryId, metric, rows = []) {
    const id = String(queryId || "");
    const metricKey = String(metric || "");
    if (!id || id.length > 256 || !metricKey || metricKey.length > 200 || !Array.isArray(rows) || rows.length > 500) {
      throw new TypeError("Для уникального аналитического агрегата нужны ограниченные ID, тип и страница строк");
    }
    const batch = new Map();
    for (const row of rows) {
      const value = String(row?.value ?? "");
      const data = row?.data;
      if (!value || value.length > 65_536 || !data || typeof data !== "object" || Array.isArray(data)
        || typeof data.changed !== "boolean" || !Number.isSafeInteger(data.rosterCount) || data.rosterCount < 0
        || !Number.isSafeInteger(data.roomOrder) || data.roomOrder < 0
        || !data.descriptor || typeof data.descriptor !== "object" || Array.isArray(data.descriptor)) {
        throw new TypeError("Некорректная уникальная запись агрегата помещения");
      }
      const safeData = serializable(data);
      const previous = batch.get(value);
      batch.set(value, previous ? {
        ...previous,
        data: {
          ...previous.data,
          changed: previous.data.changed || safeData.changed,
          rosterCount: previous.data.rosterCount + safeData.rosterCount,
        },
      } : { value, data: safeData });
    }
    if (!batch.size) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    store.put({ queryId: id, metric: "", value: "lease", count: 1, rankCount: -1, updatedAt });
    for (const row of batch.values()) {
      const request = store.get([id, metricKey, row.value]);
      request.onsuccess = () => {
        const previous = request.result;
        const previousData = previous?.data;
        store.put({
          queryId: id,
          metric: metricKey,
          value: row.value,
          count: 1,
          rankCount: -1,
          data: previousData ? {
            ...previousData,
            changed: Boolean(previousData.changed || row.data.changed),
            rosterCount: Number(previousData.rosterCount || 0) + row.data.rosterCount,
          } : row.data,
          updatedAt,
        });
      };
    }
    await done;
    return batch.size;
  }

  async ensureAnalyticsRoomOrders(queryId, roomKeys = []) {
    const id = String(queryId || "");
    if (!id || id.length > 256 || !Array.isArray(roomKeys) || roomKeys.length > 500) {
      throw new TypeError("Для порядка помещений нужны ограниченные ID запроса и список ключей");
    }
    const keys = [...new Set(roomKeys.map((key) => String(key || "")))];
    if (keys.some((key) => !key || key.length > 65_536)) throw new TypeError("Некорректный ключ помещения для порядка Dashboard");
    if (!keys.length) return new Map();
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    const result = new Map();
    let counter = 0;
    let remaining = keys.length + 1;
    let ready = false;
    const finish = () => {
      remaining -= 1;
      if (remaining || ready) return;
      ready = true;
      for (const key of keys) {
        if (result.has(key)) continue;
        result.set(key, counter);
        store.put({
          queryId: id,
          metric: "room-change-room-order",
          value: key,
          count: 1,
          rankCount: -1,
          data: { roomOrder: counter },
          updatedAt,
        });
        counter += 1;
      }
      store.put({
        queryId: id,
        metric: "",
        value: "dashboard-room-change-order-counter",
        count: counter,
        rankCount: -counter,
        updatedAt,
      });
    };
    const counterRequest = store.get([id, "", "dashboard-room-change-order-counter"]);
    counterRequest.onsuccess = () => {
      const stored = Number(counterRequest.result?.count);
      counter = Number.isSafeInteger(stored) && stored >= 0 ? stored : 0;
      finish();
    };
    for (const key of keys) {
      const request = store.get([id, "room-change-room-order", key]);
      request.onsuccess = () => {
        const stored = Number(request.result?.data?.roomOrder);
        if (Number.isSafeInteger(stored) && stored >= 0) result.set(key, stored);
        finish();
      };
    }
    await done;
    return result;
  }

  async mergeAnalyticsRoomLocationEvidence(queryId, metric, rows = []) {
    const id = String(queryId || "");
    const metricKey = String(metric || "");
    if (!id || id.length > 256 || !metricKey || metricKey.length > 200 || !Array.isArray(rows) || rows.length > 500) {
      throw new TypeError("Для evidence локаций нужны ограниченные ID, тип и batch строк");
    }
    const batch = new Map();
    for (const row of rows) {
      const value = String(row?.value || "");
      const smartroomId = row?.smartroomId;
      if (!value || value.length > 65_536 || !(smartroomId === null || (typeof smartroomId === "string" && smartroomId.length <= 256))) {
        throw new TypeError("Некорректная запись Smartroom evidence локации");
      }
      if (!batch.has(value)) batch.set(value, smartroomId);
      else if (batch.get(value) !== null && batch.get(value) !== smartroomId) batch.set(value, null);
    }
    if (!batch.size) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const updatedAt = Date.now();
    store.put({ queryId: id, metric: "", value: "lease", count: 1, rankCount: -1, updatedAt });
    for (const [value, smartroomId] of batch) {
      const request = store.get([id, metricKey, value]);
      request.onsuccess = () => {
        const previous = request.result?.data?.smartroomId;
        const merged = request.result
          ? (previous === null || smartroomId === null || previous !== smartroomId ? null : previous)
          : smartroomId;
        store.put({
          queryId: id,
          metric: metricKey,
          value,
          count: 1,
          rankCount: -1,
          data: { smartroomId: merged },
          updatedAt,
        });
      };
    }
    await done;
    return batch.size;
  }

  async analyticsRoomLocationEvidence(queryId, metric, locationKeys = []) {
    const id = String(queryId || "");
    const metricKey = String(metric || "");
    if (!id || id.length > 256 || !metricKey || metricKey.length > 200 || !Array.isArray(locationKeys) || locationKeys.length > 500) {
      throw new TypeError("Для room evidence lookup нужны ограниченные ID, тип и batch ключей");
    }
    const keys = [...new Set(locationKeys.map((key) => String(key || "")))];
    if (keys.some((key) => !key || key.length > 65_536)) throw new TypeError("Некорректный ключ локации для evidence lookup");
    const result = new Map();
    if (!keys.length) return result;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    for (const key of keys) {
      const request = store.get([id, metricKey, key]);
      request.onsuccess = () => {
        if (request.result) result.set(key, request.result.data?.smartroomId ?? null);
      };
    }
    await done;
    return result;
  }

  async mergeAnalyticsAggregateBatches(queryId, metrics = {}) {
    if (!queryId || !metrics || typeof metrics !== "object") throw new TypeError("Для агрегатов нужны ID запроса и метрики");
    const batches = new Map();
    for (const [metric, rows] of Object.entries(metrics)) {
      if (!Array.isArray(rows)) throw new TypeError("Строки агрегата должны быть массивом");
      const batch = new Map();
      for (const row of rows) {
        const value = String(row?.value ?? "");
        const count = Number(row?.count ?? 1);
        if (!value || !Number.isSafeInteger(count) || count < 1) continue;
        const previous = batch.get(value);
        batch.set(value, {
          value,
          count: (previous?.count || 0) + count,
          data: row.data === undefined ? previous?.data : serializable(row.data),
        });
      }
      if (batch.size) batches.set(metric, batch);
    }
    if (!batches.size) return 0;
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    let merged = 0;
    for (const [metric, batch] of batches) {
      for (const row of batch.values()) {
        const request = store.get([queryId, metric, row.value]);
        request.onsuccess = () => {
          const previous = request.result;
          store.put({
            queryId,
            metric,
            value: row.value,
            count: Number(previous?.count || 0) + row.count,
            rankCount: -(Number(previous?.count || 0) + row.count),
            data: row.data === undefined ? previous?.data : row.data,
          });
          merged += 1;
        };
      }
    }
    await done;
    return merged;
  }

  async analyticsAggregateCount(queryId, metric) {
    const db = await this.open();
    const storeName = String(queryId).startsWith("temporal:") ? TEMPORAL_ANALYTICS_STORE : "legacyObservationQueryScratch";
    const tx = db.transaction(storeName, "readonly");
    const done = transactionDone(tx);
    const range = IDBKeyRange.bound([queryId, metric, 0, ""], [queryId, metric, Number.MAX_SAFE_INTEGER, "\uffff"]);
    const count = await requestResult(tx.objectStore(storeName).index("by_query_metric_count").count(range));
    await done;
    return Number(count || 0);
  }

  async analyticsAggregateTop(queryId, metric, limit = 50, locale = "ru", { tieBreak = "label" } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const range = IDBKeyRange.bound([queryId, metric, 0, ""], [queryId, metric, Number.MAX_SAFE_INTEGER, "\uffff"]);
    const rows = [];
    const request = tx.objectStore("legacyObservationQueryScratch").index("by_query_metric_count").openCursor(range, "prev");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const record = cursor.value;
      const candidate = { value: record.value, count: Number(record.count || 0), ...(record.data === undefined ? {} : { data: record.data }) };
      const compareTie = (left, right) => tieBreak === "firstObserved"
        ? String(left.data?.firstTimestamp || "").localeCompare(String(right.data?.firstTimestamp || ""))
          || String(left.value).localeCompare(String(right.value), locale)
        : String(left.data?.label || left.value).localeCompare(String(right.data?.label || right.value), locale,
          tieBreak === "numeric" ? { numeric: true } : undefined);
      const position = rows.findIndex((item) => item.count < candidate.count
        || (item.count === candidate.count && compareTie(item, candidate) > 0));
      if (position < 0) rows.push(candidate);
      else rows.splice(position, 0, candidate);
      if (rows.length > pageSize) rows.pop();
      cursor.continue();
    };
    await done;
    return rows;
  }

  async analyticsAggregatePage(queryId, metric, { after = null, limit = 50 } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const lower = [queryId, metric, 0, ""];
    const upper = [queryId, metric, Number.MAX_SAFE_INTEGER, "\uffff"];
    const range = after
      ? IDBKeyRange.bound(lower, after, false, true)
      : IDBKeyRange.bound(lower, upper);
    const rows = [];
    let nextCursor = null;
    let hasMore = false;
    const request = tx.objectStore("legacyObservationQueryScratch").index("by_query_metric_count").openCursor(range, "prev");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (rows.length >= pageSize) {
        hasMore = true;
        return;
      }
      const record = cursor.value;
      rows.push({ value: record.value, count: Number(record.count || 0), ...(record.data === undefined ? {} : { data: record.data }) });
      nextCursor = Array.from(cursor.key);
      cursor.continue();
    };
    await done;
    return { rows, total: await this.analyticsAggregateCount(queryId, metric), hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async analyticsAggregateRankedPage(queryId, metric, { after = null, before = null, limit = 20 } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 20)));
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const lower = [queryId, metric, -Number.MAX_SAFE_INTEGER, ""];
    const upper = [queryId, metric, 0, "\uffff"];
    const backwards = Boolean(before);
    const range = backwards
      ? IDBKeyRange.bound(lower, before, false, true)
      : after ? IDBKeyRange.bound(after, upper, true, false) : IDBKeyRange.bound(lower, upper);
    const rows = [];
    let hasMore = false;
    const request = tx.objectStore("legacyObservationQueryScratch").index("by_query_metric_rank").openCursor(range, backwards ? "prev" : "next");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (rows.length >= pageSize) {
        hasMore = true;
        return;
      }
      const record = cursor.value;
      rows.push({ value: record.value, count: Number(record.count || 0), ...(record.data === undefined ? {} : { data: record.data }) });
      cursor.continue();
    };
    await done;
    if (backwards) rows.reverse();
    return {
      rows,
      total: await this.analyticsAggregateCount(queryId, metric),
      hasMore: backwards ? rows.length > 0 : hasMore,
      firstCursor: rows.length ? [queryId, metric, -rows[0].count, rows[0].value] : null,
      nextCursor: rows.length && (backwards || hasMore) ? [queryId, metric, -rows.at(-1).count, rows.at(-1).value] : null,
    };
  }

  async analyticsAggregateValuePage(queryId, metric, { after = null, before = null, prefix = "", limit = 50, offset = 0 } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const lower = [queryId, metric, String(prefix)];
    const upper = [queryId, metric, prefix ? `${prefix}\uffff` : "\uffff"];
    const backwards = Boolean(before);
    const range = backwards
      ? IDBKeyRange.bound(lower, [queryId, metric, before], false, true)
      : after ? IDBKeyRange.bound([queryId, metric, after], upper, true, false) : IDBKeyRange.bound(lower, upper);
    const store = tx.objectStore("legacyObservationQueryScratch");
    let total = 0;
    const countRequest = store.count(IDBKeyRange.bound(lower, upper));
    countRequest.onsuccess = () => { total = countRequest.result; };
    const rows = [];
    let hasMore = false;
    let remainingOffset = Math.max(0, Math.min(0xffffffff, Math.floor(Number(offset) || 0)));
    const request = store.openCursor(range, backwards ? "prev" : "next");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (remainingOffset) {
        cursor.advance(remainingOffset);
        remainingOffset = 0;
        return;
      }
      if (rows.length >= pageSize) {
        hasMore = true;
        return;
      }
      const record = cursor.value;
      rows.push({ value: record.value, count: Number(record.count || 0), ...(record.data === undefined ? {} : { data: record.data }) });
      cursor.continue();
    };
    await done;
    if (backwards) rows.reverse();
    return {
      rows,
      total,
      hasMore: backwards ? rows.length > 0 : hasMore,
      firstCursor: rows[0]?.value || null,
      nextCursor: rows.length && (backwards || hasMore) ? rows.at(-1).value : null,
    };
  }

  async loadFinalAnalyticsIndex(snapshotId, signature, schemaVersion = 1, projectDevice = null) {
    if (projectDevice !== null && typeof projectDevice !== "function") throw new TypeError("Проекция FinalAnalytics должна быть функцией");
    const db = await this.open();
    const metadataTx = db.transaction("finalAnalyticsMetadata", "readonly");
    const metadata = await requestResult(metadataTx.objectStore("finalAnalyticsMetadata").get(snapshotId));
    await transactionDone(metadataTx);
    if (metadata?.schemaVersion !== schemaVersion || metadata.signature !== signature) return null;
    const deviceCount = Number(metadata.deviceCount);
    const chunkCount = Number(metadata.chunkCount);
    if (!Number.isSafeInteger(deviceCount) || deviceCount < 0
      || !Number.isSafeInteger(chunkCount) || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) return null;
    const devices = [];
    for (let index = 0; index < chunkCount; index += 1) {
      const tx = db.transaction("finalAnalytics", "readonly");
      const chunk = await requestResult(tx.objectStore("finalAnalytics").get([snapshotId, metadata.generation, index]));
      await transactionDone(tx);
      const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, deviceCount - index * CHUNK_SIZE));
      if (!Array.isArray(chunk?.devices) || chunk.devices.length !== expectedLength) return null;
      for (const device of chunk.devices) devices.push(projectDevice ? projectDevice(device) : device);
    }
    return devices.length === deviceCount ? devices : null;
  }

  async forEachFinalAnalyticsIndexChunk(snapshotId, signature, schemaVersion = 1, visit) {
    if (typeof visit !== "function") throw new TypeError("Для чтения FinalAnalytics нужен обработчик чанков");
    const db = await this.open();
    const metadataTx = db.transaction("finalAnalyticsMetadata", "readonly");
    const metadataDone = transactionDone(metadataTx);
    void metadataDone.catch(() => {});
    const metadata = await requestResult(metadataTx.objectStore("finalAnalyticsMetadata").get(snapshotId));
    if (metadata?.schemaVersion !== schemaVersion || metadata.signature !== signature) return null;
    const deviceCount = Number(metadata.deviceCount);
    const chunkCount = Number(metadata.chunkCount);
    if (!Number.isSafeInteger(deviceCount) || deviceCount < 0
      || !Number.isSafeInteger(chunkCount) || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) return null;
    let visitedDevices = 0;
    for (let index = 0; index < chunkCount; index += 1) {
      const tx = db.transaction("finalAnalytics", "readonly");
      const done = transactionDone(tx);
      void done.catch(() => {});
      const chunk = await requestResult(tx.objectStore("finalAnalytics").get([snapshotId, metadata.generation, index]));
      const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, deviceCount - index * CHUNK_SIZE));
      if (!Array.isArray(chunk?.devices) || chunk.devices.length !== expectedLength) {
        throw snapshotIntegrityError(`FinalAnalytics повреждён: отсутствует или неполон блок ${index + 1}`);
      }
      visitedDevices += chunk.devices.length;
      if (await visit(chunk.devices, index, metadata) === false) return metadata;
    }
    if (visitedDevices !== deviceCount) throw snapshotIntegrityError("FinalAnalytics не совпал с метаданными числа устройств");
    return metadata;
  }

  async hasFinalAnalyticsIndex(snapshotId, signature, schemaVersion = 1) {
    const db = await this.open();
    const tx = db.transaction("finalAnalyticsMetadata", "readonly");
    const metadata = await requestResult(tx.objectStore("finalAnalyticsMetadata").get(snapshotId));
    await transactionDone(tx);
    const deviceCount = Number(metadata?.deviceCount);
    const chunkCount = Number(metadata?.chunkCount);
    return metadata?.schemaVersion === schemaVersion && metadata.signature === signature
      && Number.isInteger(deviceCount) && deviceCount >= 0
      && Number.isInteger(chunkCount) && chunkCount === Math.ceil(deviceCount / CHUNK_SIZE);
  }

  async finalAnalyticsIndexMetadata(snapshotId, signature, schemaVersion = 1) {
    const db = await this.open();
    const tx = db.transaction("finalAnalyticsMetadata", "readonly");
    const metadata = await requestResult(tx.objectStore("finalAnalyticsMetadata").get(snapshotId));
    await transactionDone(tx);
    const deviceCount = Number(metadata?.deviceCount);
    const chunkCount = Number(metadata?.chunkCount);
    if (metadata?.schemaVersion !== schemaVersion || metadata.signature !== signature
      || !Number.isInteger(deviceCount) || deviceCount < 0
      || !Number.isInteger(chunkCount) || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) return null;
    return metadata;
  }

  async buildFinalAnalyticsIdentityIndex(snapshotId, signature, schemaVersion = 1, currentDevices = [], lookupCache = null) {
    if (!Array.isArray(currentDevices)) throw new TypeError("Для поиска идентичности нужен массив текущих устройств");
    if (lookupCache !== null && !(lookupCache instanceof Map)) throw new TypeError("Кэш identity lookup должен быть Map");
    const db = await this.open();
    const metadataTx = db.transaction("finalAnalyticsMetadata", "readonly");
    const metadataDone = transactionDone(metadataTx);
    void metadataDone.catch(() => {});
    const metadata = await requestResult(metadataTx.objectStore("finalAnalyticsMetadata").get(snapshotId));
    if (metadata?.schemaVersion !== schemaVersion || metadata.signature !== signature) return null;
    const deviceCount = Number(metadata.deviceCount);
    const chunkCount = Number(metadata.chunkCount);
    if (!Number.isSafeInteger(deviceCount) || deviceCount < 0
      || !Number.isSafeInteger(chunkCount) || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) return null;

    const indexedDb = await this.open();
    const result = createPositionedIdentityIndex(deviceCount);
    const overflowTokenKeys = new Set();
    const lookupCachePrefix = JSON.stringify([snapshotId, signature, schemaVersion]) + "\u0000";
    let corrupted = false;
    let snapshotIdentityLookup = null;
    if (lookupCache && deviceCount <= 20_000) {
      const snapshotIndexCacheKey = lookupCachePrefix + "__snapshot_identity_index__";
      snapshotIdentityLookup = lookupCache.get(snapshotIndexCacheKey);
      if (!(snapshotIdentityLookup instanceof Map)) {
        snapshotIdentityLookup = new Map();
        const indexedMetadata = await this.forEachFinalAnalyticsIndexChunk(snapshotId, signature, schemaVersion, (devices, chunkIndex) => {
          for (let localPosition = 0; localPosition < devices.length; localPosition += 1) {
            const position = chunkIndex * CHUNK_SIZE + localPosition;
            for (const token of identityTokens(devices[localPosition])) {
              const entry = snapshotIdentityLookup.get(token.key) || { positions: [], count: 0, overflow: false };
              entry.count += 1;
              if (entry.positions.length < 3) entry.positions.push(position);
              if (entry.count > 2) entry.overflow = true;
              snapshotIdentityLookup.set(token.key, entry);
            }
          }
        });
        if (!indexedMetadata) return null;
        for (const entry of snapshotIdentityLookup.values()) delete entry.count;
        lookupCache.set(snapshotIndexCacheKey, snapshotIdentityLookup);
      }
    }
    for (let deviceOffset = 0; deviceOffset < currentDevices.length && !corrupted; deviceOffset += CHUNK_SIZE) {
      const strongTokenOwners = new Map();
      const weakTokenOwners = new Map();
      const strongMatchedPositions = new Set();
      for (let devicePosition = deviceOffset; devicePosition < Math.min(currentDevices.length, deviceOffset + CHUNK_SIZE); devicePosition += 1) {
        for (const token of identityTokens(currentDevices[devicePosition])) {
          const owners = token.strong ? strongTokenOwners : weakTokenOwners;
          const keys = [token.key];
          if (token.type === "mac") keys.push(`alternateMac:${token.value}`);
          else if (token.type === "alternateMac") keys.push(`mac:${token.value}`);
          for (const tokenKey of keys) {
            const positions = owners.get(tokenKey) || new Set();
            positions.add(devicePosition);
            owners.set(tokenKey, positions);
          }
        }
      }
      const queryTokenOwners = async (ownersByToken, markStrongMatches = false) => {
        const tokenIterator = ownersByToken.keys();
        let iteratorDone = false;
        while (!corrupted && !iteratorDone) {
          const tokenBatch = [];
          const matchedChunks = new Map();
          let batchSize = 0;
          while (batchSize < INDEXEDDB_LOOKUP_BATCH_SIZE) {
            const next = tokenIterator.next();
            if (next.done) { iteratorDone = true; break; }
            batchSize += 1;
            const tokenKey = next.value;
            const cacheKey = lookupCachePrefix + tokenKey;
            if (snapshotIdentityLookup || lookupCache?.has(cacheKey)) {
              const cached = snapshotIdentityLookup?.get(tokenKey) || lookupCache?.get(cacheKey) || { positions: [], overflow: false };
              if (cached.overflow) overflowTokenKeys.add(tokenKey);
              for (const position of cached.positions) {
                matchedChunks.set(position, Math.floor(position / CHUNK_SIZE));
                if (markStrongMatches) for (const devicePosition of ownersByToken.get(tokenKey) || []) strongMatchedPositions.add(devicePosition);
              }
            } else tokenBatch.push(tokenKey);
          }
          if (tokenBatch.length) {
            const tx = indexedDb.transaction("finalAnalytics", "readonly");
            const done = transactionDone(tx);
            void done.catch(() => {});
            const identityIndex = tx.objectStore("finalAnalytics").index("by_identity_lookup");
            const reads = tokenBatch.map((tokenKey) => new Promise((resolve, reject) => {
              const prefix = finalAnalyticsIdentityPrefix(snapshotId, metadata.generation, tokenKey);
              const range = IDBKeyRange.bound(`${prefix}\u0001`, `${prefix}\u0001\uffff`);
              const request = identityIndex.openKeyCursor(range);
              const positions = [];
              let count = 0;
              request.onerror = () => reject(request.error || new Error("Не удалось прочитать индекс идентичности FinalAnalytics"));
              request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor) {
                  lookupCache?.set(lookupCachePrefix + tokenKey, { positions, overflow: count > 2 });
                  resolve();
                  return;
                }
                count += 1;
                const positionText = String(cursor.key).slice(prefix.length + 1);
                const position = Number(positionText);
                const chunkIndex = Number(cursor.primaryKey?.[2]);
                const localPosition = position - chunkIndex * CHUNK_SIZE;
                if (!Number.isInteger(position) || position < 0 || position >= deviceCount
                  || !Number.isSafeInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= chunkCount
                  || !Number.isInteger(localPosition) || localPosition < 0 || localPosition >= CHUNK_SIZE) {
                  corrupted = true;
                  resolve();
                  return;
                }
                positions.push(position);
                matchedChunks.set(position, chunkIndex);
                if (markStrongMatches) for (const devicePosition of ownersByToken.get(tokenKey) || []) strongMatchedPositions.add(devicePosition);
                if (count > 2) {
                  overflowTokenKeys.add(tokenKey);
                  lookupCache?.set(lookupCachePrefix + tokenKey, { positions, overflow: true });
                  resolve();
                  return;
                }
                cursor.continue();
              };
            }));
            try {
              await Promise.all(reads);
            } catch (error) {
              await done.catch(() => {});
              throw error;
            }
          }
          if (matchedChunks.size) {
            const positionsByChunk = new Map();
            for (const [position, chunkIndex] of matchedChunks) {
              let positions = positionsByChunk.get(chunkIndex);
              if (!positions) positionsByChunk.set(chunkIndex, positions = []);
              positions.push(position);
            }
            const chunkIndexes = [...positionsByChunk.keys()];
            for (let chunkOffset = 0; chunkOffset < chunkIndexes.length && !corrupted; chunkOffset += FINAL_ANALYTICS_IDENTITY_CHUNK_READ_BATCH_SIZE) {
              const page = chunkIndexes.slice(chunkOffset, chunkOffset + FINAL_ANALYTICS_IDENTITY_CHUNK_READ_BATCH_SIZE);
              const chunkTx = indexedDb.transaction("finalAnalytics", "readonly");
              const chunkDone = transactionDone(chunkTx);
              void chunkDone.catch(() => {});
              const chunkStore = chunkTx.objectStore("finalAnalytics");
              let pageChunks;
              try {
                pageChunks = await Promise.all(page.map(async (chunkIndex) => ({
                  chunkIndex,
                  chunk: await requestResult(chunkStore.get([snapshotId, metadata.generation, chunkIndex])),
                })));
              } catch (error) {
                await chunkDone.catch(() => {});
                throw error;
              }
              for (const { chunkIndex, chunk } of pageChunks) {
                const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, deviceCount - chunkIndex * CHUNK_SIZE));
                if (chunk?.snapshotId !== snapshotId || chunk.generation !== metadata.generation
                  || chunk.index !== chunkIndex || !Array.isArray(chunk.devices) || chunk.devices.length !== expectedLength) {
                  corrupted = true;
                  break;
                }
                for (const position of positionsByChunk.get(chunkIndex) || []) {
                  const localPosition = position - chunkIndex * CHUNK_SIZE;
                  const device = chunk.devices[localPosition];
                  if (!Number.isInteger(localPosition) || localPosition < 0 || localPosition >= expectedLength || !device) {
                    corrupted = true;
                    break;
                  }
                  result.addCandidate(position, device);
                }
                if (corrupted) break;
              }
              pageChunks.length = 0;
            }
          }
        }
      };
      await queryTokenOwners(strongTokenOwners, true);
      if (corrupted) break;
      const unresolvedWeakTokenOwners = new Map();
      for (const [tokenKey, positions] of weakTokenOwners) {
        const unresolved = [...positions].filter((position) => !strongMatchedPositions.has(position));
        if (unresolved.length) unresolvedWeakTokenOwners.set(tokenKey, new Set(unresolved));
      }
      await queryTokenOwners(unresolvedWeakTokenOwners);
    }
    if (corrupted) return null;
    result.overflowTokenKeys = overflowTokenKeys;
    return result;
  }

  async findFinalAnalyticsIdentityCandidates(snapshotId, signature, schemaVersion = 1, device = {}) {
    const index = await this.buildFinalAnalyticsIdentityIndex(snapshotId, signature, schemaVersion, [device]);
    if (!index) return null;
    const candidates = [];
    index.forEachCandidate((candidate) => candidates.push(candidate));
    return { candidates, overflowTokenKeys: index.overflowTokenKeys };
  }

  /** Resolve only matching Previous Final rows, preserving merge fields without loading the whole snapshot. */
  async buildPreviousFinalIdentityIndex(snapshotId, currentDevices = [], expectedSignature = "", { readOnly = false } = {}) {
    if (!snapshotId || !Array.isArray(currentDevices)) throw new TypeError("Для Previous Final нужны ID снимка и текущие устройства");
    const db = await this.open();
    const metadataTx = db.transaction("snapshots", "readonly");
    const snapshot = await requestResult(metadataTx.objectStore("snapshots").get(snapshotId));
    await transactionDone(metadataTx);
    if (!snapshot) throw snapshotIntegrityError("Previous Final не найден");
    const deviceCount = Number(snapshot.deviceCount || 0);
    const chunkCount = Number(snapshot.chunkCount ?? Math.ceil(deviceCount / CHUNK_SIZE));
    if (!Number.isSafeInteger(deviceCount) || deviceCount < 0 || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) {
      throw snapshotIntegrityError("Previous Final повреждён: метаданные блоков некорректны");
    }
    const signature = finalAnalyticsIndexSignature(snapshot);
    if (expectedSignature && signature !== expectedSignature) throw snapshotIntegrityError("Previous Final изменился во время обогащения");
    const schemaVersion = FINAL_ANALYTICS_INDEX_SCHEMA_VERSION;
    if (!await this.hasFinalAnalyticsIndex(snapshotId, signature, schemaVersion)) {
      if (readOnly) {
        const keys = new Map();
        for (const device of currentDevices) for (const token of identityTokens(device)) {
          if (!token.strong) continue;
          keys.set(token.key, 0);
          if (token.type === "mac") keys.set(`alternateMac:${token.value}`, 0);
          if (token.type === "alternateMac") keys.set(`mac:${token.value}`, 0);
        }
        const result = createPositionedIdentityIndex(deviceCount);
        result.overflowTokenKeys = new Set();
        let position = 0;
        await this.forEachSnapshotChunk(snapshotId, (rows) => {
          for (const device of rows) {
            let include = false;
            for (const token of identityTokens(device)) {
              if (!keys.has(token.key)) continue;
              const count = keys.get(token.key);
              keys.set(token.key, count + 1);
              if (count < 3) include = true;
              if (count >= 2) result.overflowTokenKeys.add(token.key);
            }
            if (include) result.addCandidate(position, compactPreviousFinalDevice(device));
            position += 1;
          }
        });
        result.snapshotSignature = signature;
        return result;
      }
      await this.saveFinalAnalyticsIndexFromSnapshot(
        snapshotId,
        signature,
        (visit) => this.forEachSnapshotChunk(snapshotId, visit),
        compactFinalDevice,
        schemaVersion,
      );
    }
    const indexed = await this.buildFinalAnalyticsIdentityIndex(snapshotId, signature, schemaVersion, currentDevices);
    if (!indexed) throw snapshotIntegrityError("Индекс Previous Final отсутствует или не совпадает со снимком");
    const positionsByChunk = new Map();
    indexed.forEachCandidate((_device, position) => {
      const chunkIndex = Math.floor(position / CHUNK_SIZE);
      let positions = positionsByChunk.get(chunkIndex);
      if (!positions) positionsByChunk.set(chunkIndex, positions = []);
      positions.push(position);
    });
    const result = createPositionedIdentityIndex(deviceCount);
    for (const [chunkIndex, positions] of positionsByChunk) {
      const tx = db.transaction("snapshotChunks", "readonly");
      const chunk = await requestResult(tx.objectStore("snapshotChunks").get([snapshotId, chunkIndex]));
      await transactionDone(tx);
      const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, deviceCount - chunkIndex * CHUNK_SIZE));
      if (!Array.isArray(chunk?.devices) || chunk.devices.length !== expectedLength) {
        throw snapshotIntegrityError(`Previous Final повреждён: отсутствует или неполон блок ${chunkIndex + 1}`);
      }
      for (const position of positions) {
        const device = chunk.devices[position - chunkIndex * CHUNK_SIZE];
        if (!device || !indexed.devices[position]) throw snapshotIntegrityError("Индекс Previous Final содержит неверную позицию");
        result.addCandidate(position, compactPreviousFinalDevice(device));
      }
    }
    result.overflowTokenKeys = indexed.overflowTokenKeys;
    result.snapshotSignature = signature;
    return result;
  }

  async assertSnapshotSignature(snapshotId, expectedSignature) {
    const db = await this.open();
    const tx = db.transaction("snapshots", "readonly");
    const snapshot = await requestResult(tx.objectStore("snapshots").get(snapshotId));
    await transactionDone(tx);
    if (!snapshot || finalAnalyticsIndexSignature(snapshot) !== expectedSignature) {
      throw snapshotIntegrityError("Previous Final изменился во время подготовки History");
    }
    return true;
  }

  async saveFinalAnalyticsIndex(snapshotId, signature, devices = [], schemaVersion = 1) {
    return this.#withFinalAnalyticsIndexWrite(snapshotId, () => this.#saveFinalAnalyticsIndex(snapshotId, signature, devices, schemaVersion));
  }

  async #saveFinalAnalyticsIndex(snapshotId, signature, devices = [], schemaVersion = 1) {
    if (!snapshotId || !Array.isArray(devices)) throw new TypeError("Нужен снимок Final и массив компактных записей");
    const db = await this.open();
    const generation = crypto.randomUUID();
    let committed = false;
    try {
      for (let offset = 0; offset < devices.length; offset += CHUNK_SIZE) {
        const tx = db.transaction("finalAnalytics", "readwrite");
        const done = transactionDone(tx);
        const index = offset / CHUNK_SIZE;
        const chunkDevices = devices.slice(offset, offset + CHUNK_SIZE);
        tx.objectStore("finalAnalytics").put({
          snapshotId,
          generation,
          index,
          devices: chunkDevices,
          identityLookupKeys: finalAnalyticsIdentityLookupKeys(snapshotId, generation, index, chunkDevices),
        });
        await done;
      }
      const tx = db.transaction("finalAnalyticsMetadata", "readwrite");
      const done = transactionDone(tx);
      tx.objectStore("finalAnalyticsMetadata").put({ snapshotId, generation, signature, schemaVersion, deviceCount: devices.length, chunkCount: Math.ceil(devices.length / CHUNK_SIZE), savedAt: new Date().toISOString() });
      await done;
      committed = true;
      await this.#deleteStaleFinalAnalyticsGenerations(snapshotId, generation);
      return true;
    } catch (error) {
      if (!committed) await this.#deleteFinalAnalyticsGeneration(snapshotId, generation).catch(() => {});
      throw error;
    }
  }

  async saveFinalAnalyticsIndexFromSnapshot(snapshotId, signature, visitSnapshotChunks, projectDevice = null, schemaVersion = 1, metadataProperties = null) {
    return this.#withFinalAnalyticsIndexWrite(snapshotId, () => this.#saveFinalAnalyticsIndexFromSnapshot(
      snapshotId, signature, visitSnapshotChunks, projectDevice, schemaVersion, metadataProperties,
    ));
  }

  async #saveFinalAnalyticsIndexFromSnapshot(snapshotId, signature, visitSnapshotChunks, projectDevice = null, schemaVersion = 1, metadataProperties = null) {
    if (!snapshotId || typeof visitSnapshotChunks !== "function") throw new TypeError("Для потокового индекса нужен ID и обход чанков Final");
    if (projectDevice !== null && typeof projectDevice !== "function") throw new TypeError("Проекция FinalAnalytics должна быть функцией");
    if (metadataProperties !== null && (typeof metadataProperties !== "object" || Array.isArray(metadataProperties))) throw new TypeError("Сводка FinalAnalytics должна быть объектом");
    const db = await this.open();
    const generation = crypto.randomUUID();
    let deviceCount = 0;
    let chunkCount = 0;
    let committed = false;
    try {
      const metadata = await visitSnapshotChunks(async (sourceChunk = []) => {
        const devices = sourceChunk.map((device) => projectDevice ? projectDevice(device) : device);
        const index = chunkCount++;
        const tx = db.transaction("finalAnalytics", "readwrite");
        const done = transactionDone(tx);
        tx.objectStore("finalAnalytics").put({
          snapshotId,
          generation,
          index,
          devices,
          identityLookupKeys: finalAnalyticsIdentityLookupKeys(snapshotId, generation, index, devices),
        });
        await done;
        deviceCount += devices.length;
      });
      if (!metadata || Number(metadata.deviceCount) !== deviceCount
        || Number(metadata.chunkCount ?? Math.ceil(Number(metadata.deviceCount || 0) / CHUNK_SIZE)) !== chunkCount) {
        throw snapshotIntegrityError("FinalAnalytics не совпал с числом устройств и чанков исходного Final");
      }
      const tx = db.transaction("finalAnalyticsMetadata", "readwrite");
      const done = transactionDone(tx);
      tx.objectStore("finalAnalyticsMetadata").put({
        snapshotId,
        generation,
        signature,
        schemaVersion,
        deviceCount,
        chunkCount,
        savedAt: new Date().toISOString(),
        restoredFieldCount: Math.max(0, Math.floor(Number(metadataProperties?.restoredFieldCount) || 0)),
        ambiguousMatchCount: Math.max(0, Math.floor(Number(metadataProperties?.ambiguousMatchCount) || 0)),
      });
      await done;
      committed = true;
      await this.#deleteStaleFinalAnalyticsGenerations(snapshotId, generation);
      return true;
    } catch (error) {
      if (!committed) await this.#deleteFinalAnalyticsGeneration(snapshotId, generation).catch(() => {});
      throw error;
    }
  }

  async invalidateFinalAnalyticsIndex(snapshotId) {
    const db = await this.open();
    const tx = db.transaction("finalAnalyticsMetadata", "readwrite");
    const done = transactionDone(tx);
    tx.objectStore("finalAnalyticsMetadata").delete(snapshotId);
    await done;
    await this.#deleteStaleFinalAnalyticsGenerations(snapshotId, "");
  }

  async #deleteFinalAnalyticsGeneration(snapshotId, generation) {
    const db = await this.open();
    const tx = db.transaction("finalAnalytics", "readwrite");
    const done = transactionDone(tx);
    const range = globalThis.IDBKeyRange.bound([snapshotId, generation, 0], [snapshotId, generation, Number.MAX_SAFE_INTEGER]);
    const request = tx.objectStore("finalAnalytics").openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    await done;
  }

  async #deleteStaleFinalAnalyticsGenerations(snapshotId, keepGeneration) {
    const db = await this.open();
    const tx = db.transaction("finalAnalytics", "readwrite");
    const done = transactionDone(tx);
    const range = globalThis.IDBKeyRange.bound([snapshotId, "", 0], [snapshotId, "\uffff", Number.MAX_SAFE_INTEGER]);
    const request = tx.objectStore("finalAnalytics").openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (cursor.value.generation !== keepGeneration) cursor.delete();
      cursor.continue();
    };
    await done;
  }

  async findSnapshotBySourceKey(sourceKey, { snapshotType = FINAL_SNAPSHOT_TYPE } = {}) {
    if (!sourceKey) return null;
    const db = await this.open();
    const tx = db.transaction("snapshots", "readonly");
    const index = tx.objectStore("snapshots").index("by_source_key");
    const range = globalThis.IDBKeyRange.only(sourceKey);
    let record = null;
    await new Promise((resolve, reject) => {
      const request = index.openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve();
        if (resolveSnapshotType(snapshotType, cursor.value.name) === resolveSnapshotType(cursor.value.snapshotType, cursor.value.name)) {
          record = cursor.value;
          return resolve();
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error("Ошибка чтения индекса снимков"));
    });
    await transactionDone(tx);
    return record || null;
  }

  async hasSnapshotChunkKeys(metadata) {
    const { chunkCount } = snapshotChunkLayout(metadata);
    if (!chunkCount) return true;
    const db = await this.open();
    const tx = db.transaction("snapshotChunks", "readonly");
    const done = transactionDone(tx);
    const range = IDBKeyRange.bound([metadata.id, 0], [metadata.id, chunkCount - 1]);
    const count = await requestResult(tx.objectStore("snapshotChunks").count(range));
    await done;
    return count === chunkCount;
  }

  async forEachSnapshotChunk(id, visit, { onProgress = null } = {}) {
    const archived = this.#analyticsArchiveSources.get(String(id));
    const { metadata, readChunk } = await this.#snapshotChunkReader(id, archived);
    const { deviceCount, chunkCount } = snapshotChunkLayout(metadata);
    let visitedDevices = 0;
    for (let index = 0; index < chunkCount; index += 1) {
      onProgress?.({ phase: "chunk-start", index, chunkCount, visitedDevices, deviceCount });
      const chunk = await readChunk(index);
      onProgress?.({ phase: "chunk-result", index, chunkCount, visitedDevices, deviceCount });
      const devices = checkedSnapshotChunk(chunk, index, deviceCount);
      visitedDevices += devices.length;
      onProgress?.({ phase: "chunk-ready", index, chunkCount, visitedDevices, deviceCount });
      if (await visit(devices, index, metadata) === false) break;
      onProgress?.({ phase: "chunk-complete", index, chunkCount, visitedDevices, deviceCount });
    }
    return metadata;
  }

  async buildMainOnlyExportIndex(queryId, snapshots, sources = new Map(), onProgress = () => {}) {
    const db = await this.open();
    const write = async (rows, excluded) => {
      const tx = db.transaction("legacyObservationQueryScratch", "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore("legacyObservationQueryScratch");
      const updatedAt = Date.now();
      store.put({ queryId, metric: "", value: "lease", updatedAt });
      for (const mac of excluded) {
        store.put({ queryId, metric: "smartroom", value: mac, updatedAt });
        store.delete([queryId, "main", mac]);
        rows.delete(mac);
      }
      for (const [mac, data] of rows) {
        const smartroom = store.getKey([queryId, "smartroom", mac]);
        const main = store.getKey([queryId, "main", mac]);
        main.onsuccess = () => {
          if (smartroom.result === undefined && main.result === undefined) store.put({ queryId, metric: "main", value: mac, count: 1, data, updatedAt });
        };
      }
      await done;
    };
    for (let bucket = 0; bucket < 256; bucket++) {
      const saved = await this.getSetting(SMARTROOM_MAC_BUCKET_PREFIX + bucket.toString(16).padStart(2, "0").toUpperCase(), []);
      for (let start = 0; start < saved.length; start += CHUNK_SIZE) {
        await write(new Map(), new Set(saved.slice(start, start + CHUNK_SIZE)));
      }
    }
    const ordered = [...snapshots].sort(compareSnapshotHistoryMetadata).reverse();
    for (const [position, snapshot] of ordered.entries()) {
      const { metadata, readChunk } = await this.#snapshotChunkReader(snapshot.id, sources.get(snapshot.id) || null);
      const evidence = metadata.smartroomMacEvidence;
      if (typeof evidence === "string") {
        for (let start = 0; start < evidence.length; start += CHUNK_SIZE * 12) {
          const macs = new Set();
          for (let index = start; index < Math.min(evidence.length, start + CHUNK_SIZE * 12); index += 12) {
            const mac = normalizeMac(evidence.slice(index, index + 12));
            if (mac) macs.add(mac);
          }
          await write(new Map(), macs);
        }
      }
      const { deviceCount, chunkCount } = snapshotChunkLayout(metadata);
      for (let index = 0; index < chunkCount; index++) {
        const chunk = checkedSnapshotChunk(await readChunk(index), index, deviceCount);
        const rows = new Map();
        const excluded = new Set();
        for (const device of chunk) {
          if (evidence === undefined && (device.source === "SmartRoom" || device.sources?.includes("SmartRoom"))) {
            const mac = normalizeMac(device.mac);
            if (mac) excluded.add(mac);
          }
          observeMainMacs(device, (mac) => rows.set(mac, {
            ...device, mac, mainSnapshot: metadata.name, mainObservedAt: metadata.createdAt,
          }));
        }
        if (rows.size || excluded.size) await write(rows, excluded);
      }
      onProgress(position + 1, ordered.length);
    }
    const snapshotIds = new Set(ordered.map(({ id }) => id));
    for await (const devices of this.iterateInventoryPages({ pageSize: CHUNK_SIZE })) {
      const rows = new Map();
      const excluded = new Set();
      for (const device of devices) {
        if (snapshotIds.has(device.snapshotId)) continue;
        if (device.source === "SmartRoom" || device.sources?.includes("SmartRoom")) {
          const mac = normalizeMac(device.mac);
          if (mac) excluded.add(mac);
        }
        observeMainMacs(device, (mac) => rows.set(mac, { ...device, mac, mainObservedAt: device.lastSeen }));
      }
      if (rows.size || excluded.size) await write(rows, excluded);
    }
    return this.analyticsAggregateCount(queryId, "main");
  }

  async *iterateMainOnlyExportDevices(queryId) {
    const db = await this.open();
    let after = "";
    while (true) {
      const tx = db.transaction("legacyObservationQueryScratch", "readonly");
      const range = IDBKeyRange.bound([queryId, "main", after], [queryId, "main", "\uffff"], true);
      const page = [];
      const request = tx.objectStore("legacyObservationQueryScratch").openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        page.push(cursor.value);
        if (page.length < CHUNK_SIZE) cursor.continue();
      };
      await transactionDone(tx);
      for (const row of page) yield row.data;
      if (page.length < CHUNK_SIZE) return;
      after = page.at(-1).value;
    }
  }

  async #snapshotChunkReader(id, archived = this.#analyticsArchiveSources.get(String(id))) {
    if (archived) {
      const { archiveId, metadata } = archived;
      const key = metadata.stageKey ?? metadata.id;
      return { metadata, readChunk: (index) => this.#localArchiveRecord(archiveId, "snapshotChunks", [key, index]) };
    }
    const db = await this.open();
    const metadataTx = db.transaction("snapshots", "readonly");
    const metadataDone = transactionDone(metadataTx);
    const [metadata] = await Promise.all([
      requestResult(metadataTx.objectStore("snapshots").get(id)),
      metadataDone,
    ]);
    if (!metadata) throw snapshotIntegrityError("Final-снимок не найден");
    return { metadata, readChunk: (index) => {
      const chunkTx = db.transaction("snapshotChunks", "readonly");
      const chunkDone = transactionDone(chunkTx);
      // A successful readonly get already owns a detached structured clone of the
      // chunk. Do not hold the streaming consumer behind transaction.complete:
      // some browser profiles can leave that event pending even after request success.
      void chunkDone.catch(() => {});
      return requestResult(chunkTx.objectStore("snapshotChunks").get([id, index]));
    } };
  }

  async #ensureSnapshotRoomIndex(id) {
    const snapshotId = String(id || "");
    if (!snapshotId) throw new TypeError("Для индекса хронологии требуется ID Final");
    const existingBuild = this.snapshotRoomIndexBuilds.get(snapshotId);
    if (existingBuild) return existingBuild;
    const build = (async () => {
      const db = await this.open();
      const read = db.transaction(["snapshots", "snapshotRoomIndexMetadata"], "readonly");
      const [snapshot, indexMetadata] = await Promise.all([
        requestResult(read.objectStore("snapshots").get(snapshotId)),
        requestResult(read.objectStore("snapshotRoomIndexMetadata").get(snapshotId)),
      ]);
      await transactionDone(read);
      if (!snapshot) throw snapshotIntegrityError("Final-снимок не найден");
      const expected = {
        snapshotId,
        indexVersion: SNAPSHOT_ROOM_INDEX_VERSION,
        dataRevision: Number(snapshot.dataRevision || 0),
        chunkCount: Number(snapshot.chunkCount || 0),
        deviceCount: Number(snapshot.deviceCount || 0),
      };
      if (indexMetadata && Object.entries(expected).every(([key, value]) => indexMetadata[key] === value)) return expected;

      const clear = db.transaction(["snapshotRoomIndex", "snapshotRoomIndexMetadata"], "readwrite");
      const clearDone = transactionDone(clear);
      await deleteCursorRows(clear.objectStore("snapshotRoomIndex"), "", IDBKeyRange.bound(
        [snapshotId, "", 0], [snapshotId, "\uffff", Number.MAX_SAFE_INTEGER],
      ));
      clear.objectStore("snapshotRoomIndexMetadata").delete(snapshotId);
      await clearDone;

      await this.forEachSnapshotChunk(snapshotId, async (devices, chunkIndex) => {
        const offsetsByKey = new Map();
        for (let offset = 0; offset < devices.length; offset += 1) {
          for (const roomKey of snapshotRoomIndexKeys(devices[offset])) {
            if (!offsetsByKey.has(roomKey)) offsetsByKey.set(roomKey, []);
            offsetsByKey.get(roomKey).push(offset);
          }
        }
        if (!offsetsByKey.size) return true;
        const write = db.transaction("snapshotRoomIndex", "readwrite");
        const writeDone = transactionDone(write);
        const store = write.objectStore("snapshotRoomIndex");
        for (const [roomKey, offsets] of offsetsByKey) store.put({ snapshotId, roomKey, chunkIndex, offsets });
        await writeDone;
        return true;
      });
      const publish = db.transaction("snapshotRoomIndexMetadata", "readwrite");
      const publishDone = transactionDone(publish);
      publish.objectStore("snapshotRoomIndexMetadata").put(expected);
      await publishDone;
      return expected;
    })();
    this.snapshotRoomIndexBuilds.set(snapshotId, build);
    try { return await build; }
    finally { if (this.snapshotRoomIndexBuilds.get(snapshotId) === build) this.snapshotRoomIndexBuilds.delete(snapshotId); }
  }

  async forEachSnapshotRoomChunk(id, roomKey, room, visit) {
    if (typeof visit !== "function") throw new TypeError("Для чтения хронологии нужен обработчик чанка");
    const snapshotId = String(id || "");
    const targetKeys = snapshotRoomIndexQueryKeys(roomKey, room);
    if (!snapshotId || !String(roomKey || "")) return;
    if (this.#analyticsArchiveSources.has(snapshotId)) {
      const targets = new Set(targetKeys);
      let visited = 0;
      let indexedChunks = 0;
      const metadata = await this.forEachSnapshotChunk(snapshotId, (devices, index, source) => {
        const matching = devices.filter((device) => [...snapshotRoomIndexKeys(device)].some((key) => targets.has(key)));
        if (!matching.length) return;
        visited += matching.length;
        indexedChunks += 1;
        return visit(matching, index, source);
      });
      return { visited, indexedChunks, ...snapshotChunkLayout(metadata) };
    }
    const expected = await this.#ensureSnapshotRoomIndex(snapshotId);
    const db = await this.open();
    const readPage = async (key, afterChunkIndex = null) => {
      const tx = db.transaction("snapshotRoomIndex", "readonly");
      const done = transactionDone(tx);
      const lower = [snapshotId, key, afterChunkIndex ?? 0];
      const range = IDBKeyRange.bound(lower, [snapshotId, key, Number.MAX_SAFE_INTEGER], afterChunkIndex !== null, false);
      const page = await new Promise((resolve, reject) => {
        const rows = [];
        const request = tx.objectStore("snapshotRoomIndex").openCursor(range);
        request.onerror = () => reject(request.error || new Error("Не удалось прочитать индекс хронологии помещения"));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { resolve({ rows, hasMore: false }); return; }
          if (rows.length >= SNAPSHOT_ROOM_INDEX_PAGE_SIZE) {
            resolve({ rows, hasMore: true });
            return;
          }
          rows.push(cursor.value);
          cursor.continue();
        };
      });
      await done;
      return page;
    };
    const keyPages = await Promise.all(targetKeys.map(async (key) => ({
      key,
      ...(await readPage(key)),
      position: 0,
      done: false,
    })));
    const advancePage = async (state) => {
      if (state.position < state.rows.length) return;
      if (!state.hasMore) { state.done = true; return; }
      const afterChunkIndex = state.rows.at(-1)?.chunkIndex;
      const page = await readPage(state.key, afterChunkIndex);
      state.rows = page.rows;
      state.hasMore = page.hasMore;
      state.position = 0;
      if (!state.rows.length) state.done = true;
    };
    for (const state of keyPages) await advancePage(state);
    let visited = 0;
    let indexedChunks = 0;
    while (keyPages.some((state) => !state.done)) {
      const nextChunkIndex = keyPages
        .filter((state) => !state.done)
        .reduce((minimum, state) => Math.min(minimum, state.rows[state.position].chunkIndex), Number.MAX_SAFE_INTEGER);
      const offsets = new Set();
      for (const state of keyPages) {
        while (!state.done && state.position < state.rows.length
          && state.rows[state.position].chunkIndex === nextChunkIndex) {
          const record = state.rows[state.position++];
          if (!Array.isArray(record.offsets) || record.offsets.length > CHUNK_SIZE
            || record.offsets.some((offset) => !Number.isInteger(offset) || offset < 0 || offset >= CHUNK_SIZE)) {
            throw snapshotIntegrityError("Индекс хронологии помещения повреждён");
          }
          for (const offset of record.offsets) offsets.add(offset);
        }
        await advancePage(state);
      }
      const tx = db.transaction("snapshotChunks", "readonly");
      const done = transactionDone(tx);
      const stored = await requestResult(tx.objectStore("snapshotChunks").get([snapshotId, nextChunkIndex]));
      await done;
      const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, expected.deviceCount - nextChunkIndex * CHUNK_SIZE));
      if (!Array.isArray(stored?.devices) || stored.devices.length !== expectedLength) {
        throw snapshotIntegrityError(`Final-снимок повреждён: отсутствует или неполон блок ${nextChunkIndex + 1}`);
      }
      if ([...offsets].some((offset) => offset >= expectedLength)) throw snapshotIntegrityError("Индекс хронологии помещения содержит неверное смещение");
      const selected = [...offsets].sort((left, right) => left - right).map((offset) => stored.devices[offset]);
      visited += selected.length;
      indexedChunks += 1;
      if (await visit(selected, nextChunkIndex, { deviceCount: expected.deviceCount, chunkCount: expected.chunkCount }) === false) {
        return { visited, indexedChunks, deviceCount: expected.deviceCount, chunkCount: expected.chunkCount };
      }
    }
    return { visited, indexedChunks, deviceCount: expected.deviceCount, chunkCount: expected.chunkCount };
  }

  async *iterateSnapshotDevices(id, { start = 0, limit = Number.MAX_SAFE_INTEGER } = {}) {
    const safeStart = Math.max(0, Math.floor(Number(start) || 0));
    const safeLimit = Math.max(0, Math.floor(Number(limit) || 0));
    const db = await this.open();
    const metadataTx = db.transaction("snapshots", "readonly");
    const metadata = await requestResult(metadataTx.objectStore("snapshots").get(id));
    await transactionDone(metadataTx);
    if (!metadata) throw snapshotIntegrityError("Final-снимок не найден");
    const deviceCount = Number(metadata.deviceCount || 0);
    const chunkCount = Number(metadata.chunkCount ?? Math.ceil(deviceCount / CHUNK_SIZE));
    if (!Number.isInteger(deviceCount) || deviceCount < 0 || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) {
      throw snapshotIntegrityError("Final-снимок повреждён: метаданные блоков некорректны");
    }
    const end = Math.min(deviceCount, safeStart + safeLimit);
    let yielded = 0;
    for (let index = Math.floor(safeStart / CHUNK_SIZE); index < chunkCount && index * CHUNK_SIZE < end; index += 1) {
      const chunkTx = db.transaction("snapshotChunks", "readonly");
      const chunk = await requestResult(chunkTx.objectStore("snapshotChunks").get([id, index]));
      await transactionDone(chunkTx);
      const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, deviceCount - index * CHUNK_SIZE));
      if (!Array.isArray(chunk?.devices) || chunk.devices.length !== expectedLength) {
        throw snapshotIntegrityError(`Final-снимок повреждён: отсутствует или неполон блок ${index + 1}`);
      }
      const offset = index === Math.floor(safeStart / CHUNK_SIZE) ? safeStart % CHUNK_SIZE : 0;
      const take = Math.min(chunk.devices.length - offset, end - (index * CHUNK_SIZE + offset));
      for (let row = 0; row < take; row += 1) {
        yield chunk.devices[offset + row];
        yielded += 1;
      }
    }
    if (yielded !== end - Math.min(safeStart, deviceCount)) throw snapshotIntegrityError("Final-снимок повреждён: число устройств в диапазоне не совпадает");
  }

  async loadSnapshotPage(id, { page = 1, limit = 100 } = {}) {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const { metadata, readChunk } = await this.#snapshotChunkReader(id);
    const { deviceCount } = snapshotChunkLayout(metadata);
    const pageCount = Math.max(1, Math.ceil(deviceCount / safeLimit));
    const selectedPage = Math.min(pageCount, Math.max(1, Math.floor(Number(page) || 1)));
    const offset = (selectedPage - 1) * safeLimit;
    const end = Math.min(deviceCount, offset + safeLimit);
    const firstChunk = Math.floor(offset / CHUNK_SIZE);
    const lastChunk = end > offset ? Math.floor((end - 1) / CHUNK_SIZE) : firstChunk - 1;
    const devices = [];
    for (let index = firstChunk; index <= lastChunk; index += 1) {
      const chunk = checkedSnapshotChunk(await readChunk(index), index, deviceCount);
      const chunkStart = index * CHUNK_SIZE;
      const from = Math.max(0, offset - chunkStart);
      const to = Math.min(chunk.length, end - chunkStart);
      devices.push(...chunk.slice(from, to));
    }
    return { metadata, devices, total: deviceCount, page: selectedPage, pageCount, hasPrevious: selectedPage > 1, hasNext: selectedPage < pageCount };
  }

  async loadSnapshotDevicePage(id, { switchIp = "", switchPort = "", unassigned = false, page = 1, limit = 50 } = {}) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const selectedPage = Math.max(1, Math.floor(Number(page) || 1));
    const offset = (selectedPage - 1) * pageSize;
    const selected = [];
    let total = 0;
    await this.forEachSnapshotChunk(id, (chunk) => {
      for (const device of chunk) {
        const deviceSwitchIp = text(device.switchIp) || text(device.switch_ip);
        if (unassigned ? Boolean(deviceSwitchIp) : deviceSwitchIp !== switchIp) continue;
        if (!unassigned && (text(device.switchPort) || text(device.switch_port) || "Не указан") !== switchPort) continue;
        total += 1;
        if (total > offset && selected.length < pageSize) selected.push(device);
      }
    });
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const boundedPage = Math.min(selectedPage, pageCount);
    if (boundedPage !== selectedPage) return this.loadSnapshotDevicePage(id, { switchIp, switchPort, unassigned, page: boundedPage, limit: pageSize });
    return {
      devices: selected,
      total,
      page: selectedPage,
      pageCount,
      hasPrevious: selectedPage > 1,
      hasNext: selectedPage < pageCount,
    };
  }

  async loadSnapshotMainMacPage(id, { page = 1, limit = 50, legacy = false, filters = {}, positionMask = null, positionValue = 1 } = {}) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const selectedPage = Math.max(1, Math.floor(Number(page) || 1));
    const offset = (selectedPage - 1) * pageSize;
    const seen = new Set();
    const devices = [];
    const matches = createDashboardDeviceMatcher(filters);
    let position = 0;
    await this.forEachSnapshotChunk(id, (chunk) => {
      for (const device of chunk) {
        const currentPosition = position++;
        if ((positionMask && positionMask[currentPosition] !== positionValue) || !matches(device)) continue;
        if (!legacy && device.source !== "Main" && !device.sources?.includes("Main")) continue;
        for (const value of device.mainMacs || [device.mac]) {
          const mac = normalizeMac(value);
          if (!mac || seen.has(mac)) continue;
          seen.add(mac);
          if (seen.size > offset && devices.length < pageSize) devices.push({ ...device, mac });
        }
      }
    });
    const pageCount = Math.max(1, Math.ceil(seen.size / pageSize));
    if (selectedPage > pageCount) return this.loadSnapshotMainMacPage(id, { page: pageCount, limit: pageSize, legacy, filters, positionMask, positionValue });
    return { devices, total: seen.size, page: selectedPage, pageCount };
  }

  async *iterateSnapshotUnassignedDevices(id, { filters = {}, positionMask = null, positionValue = 1 } = {}) {
    const matchesFilters = createDashboardDeviceMatcher(filters);
    const uniqueDevice = createUniqueAnalyticsDeviceFilter();
    const { metadata, readChunk } = await this.#snapshotChunkReader(id);
    const { deviceCount, chunkCount } = snapshotChunkLayout(metadata);
    let position = 0;
    for (let index = 0; index < chunkCount; index++) {
      for (const device of checkedSnapshotChunk(await readChunk(index), index, deviceCount)) {
        const selected = !positionMask || positionMask[position] === positionValue;
        position++;
        if (selected && matchesFilters(device) && uniqueDevice(device) && !hasKnownRoom(device)) yield device;
      }
    }
  }

  async loadSnapshotUnassignedRoomPage(id, { page = 1, limit = 50, filters = {}, positionMask = null, positionValue = 1 } = {}) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const selectedPage = Math.max(1, Math.floor(Number(page) || 1));
    const offset = (selectedPage - 1) * pageSize;
    const devices = [];
    let total = 0;
    const vendors = new Map();
    const models = new Map();
    for await (const device of this.iterateSnapshotUnassignedDevices(id, { filters, positionMask, positionValue })) {
      const vendor = text(device.manufacturer) || text(device.vendor) || "Unknown";
      const model = text(device.model) || "Unknown";
      vendors.set(vendor, (vendors.get(vendor) || 0) + 1);
      models.set(model, (models.get(model) || 0) + 1);
      total += 1;
      if (total > offset && devices.length < pageSize) devices.push(device);
    }
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const boundedPage = Math.min(selectedPage, pageCount);
    if (boundedPage !== selectedPage) return this.loadSnapshotUnassignedRoomPage(id, { page: boundedPage, limit: pageSize, filters, positionMask, positionValue });
    return {
      devices,
      total,
      vendors: topCountRows(vendors, 50),
      models: topCountRows(models, 50),
      page: boundedPage,
      pageCount,
      hasPrevious: boundedPage > 1,
      hasNext: boundedPage < pageCount,
    };
  }

  async loadSnapshotRoomAnomalyPage(id, { roomKey = "", page = 1, limit = 100, filters = {} } = {}) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 100)));
    const selectedPage = Math.max(1, Math.floor(Number(page) || 1));
    const smartroomId = roomKey.startsWith("sr:") ? roomKey.slice(3) : "";
    if (roomKey && !smartroomId) {
      const offset = (selectedPage - 1) * pageSize;
      const matchesFilters = createDashboardDeviceMatcher(filters);
      const devices = [];
      let total = 0;
      await this.forEachSnapshotRoomChunk(id, roomKey, {}, (chunk) => {
        for (const device of chunk) {
          // The room index narrows the scan; keep the exact key check so a
          // malformed or stale index row cannot leak a neighboring device.
          if (locationKey(device) !== roomKey || !matchesFilters(device)) continue;
          total += 1;
          if (total > offset && devices.length < pageSize) devices.push(device);
        }
      });
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      const boundedPage = Math.min(selectedPage, pageCount);
      if (boundedPage !== selectedPage) return this.loadSnapshotRoomAnomalyPage(id, { roomKey, page: boundedPage, limit: pageSize, filters });
      return { devices, total, page: selectedPage, pageCount, hasPrevious: selectedPage > 1, hasNext: selectedPage < pageCount };
    }
    // Only locations occupied by this requested Smartroom ID can contribute
    // anonymous rows to its roster. Keep common single-room evidence in memory;
    // spill unusually broad evidence into disposable IndexedDB scratch instead
    // of retaining one JS Set entry for every location in a damaged Final.
    let targetLocations = new Set();
    const deviceLocation = physicalLocationKey;
    const roomEvidenceQueryId = `room-anomaly:${crypto.randomUUID()}`;
    const targetLocationMetric = "room-anomaly-target-location";
    const allLocationEvidenceMetric = "room-anomaly-location-evidence";
    let spilledTargetLocations = false;
    let targetLocationBatch = [];
    const flushTargetLocationBatch = async () => {
      if (!targetLocationBatch.length) return;
      const batch = targetLocationBatch;
      targetLocationBatch = [];
      await this.addAnalyticsDistinctBatch(roomEvidenceQueryId, targetLocationMetric, batch);
    };
    try {
      if (smartroomId) {
        await this.forEachSnapshotRoomChunk(id, roomKey, {}, async (chunk) => {
          for (const device of chunk) {
            const deviceId = keyText(device.smartroomId || device.smartroom_id);
            if (deviceId !== smartroomId) continue;
            const location = deviceLocation(device);
            if (!location) continue;
            if (!spilledTargetLocations) {
              targetLocations.add(location);
              if (targetLocations.size <= MAX_INDEXED_SMARTROOM_EVIDENCE_LOCATIONS) continue;
              spilledTargetLocations = true;
              targetLocationBatch.push(...targetLocations);
              targetLocations.clear();
            } else targetLocationBatch.push(location);
            if (targetLocationBatch.length >= CHUNK_SIZE) await flushTargetLocationBatch();
          }
          await flushTargetLocationBatch();
        });
      }

      const ambiguousLocations = new Set();
      if (spilledTargetLocations) {
        // Persist per-location identity evidence with bounded batches. The
        // result pass below looks up only locations in its current device
        // chunk, so neither the target nor ambiguity roster grows in JS heap.
        await this.forEachSnapshotChunk(id, async (chunk) => {
          const evidence = new Map();
          for (const device of chunk) {
            const deviceId = keyText(device.smartroomId || device.smartroom_id);
            const location = deviceId ? deviceLocation(device) : "";
            if (!location) continue;
            const previous = evidence.get(location);
            if (!evidence.has(location)) evidence.set(location, deviceId);
            else if (previous !== null && previous !== deviceId) evidence.set(location, null);
          }
          if (evidence.size) {
            const candidates = await this.analyticsRoomLocationEvidence(
              roomEvidenceQueryId,
              targetLocationMetric,
              [...evidence.keys()],
            );
            if (candidates.size) {
              await this.mergeAnalyticsRoomLocationEvidence(
                roomEvidenceQueryId,
                allLocationEvidenceMetric,
                [...evidence]
                  .filter(([value]) => candidates.has(value))
                  .map(([value, smartroomIdValue]) => ({ value, smartroomId: smartroomIdValue })),
              );
            }
          }
        });
      } else if (targetLocations.size) {
        for (const location of targetLocations) {
          await this.forEachSnapshotRoomChunk(id, location, {}, (chunk) => {
            for (const device of chunk) {
              const deviceId = keyText(device.smartroomId || device.smartroom_id);
              if (!deviceId || deviceId === smartroomId || deviceLocation(device) !== location) continue;
              ambiguousLocations.add(location);
            }
          });
        }
      }

      const offset = (selectedPage - 1) * pageSize;
      const matchesFilters = createDashboardDeviceMatcher(filters);
      const devices = [];
      let total = 0;
      await this.forEachSnapshotChunk(id, async (chunk) => {
        let spilledTargets = new Map();
        let spilledEvidence = new Map();
        if (spilledTargetLocations) {
          const lookupLocationSet = new Set();
          for (const device of chunk) {
            if (keyText(device.smartroomId || device.smartroom_id)) continue;
            const location = deviceLocation(device);
            if (location) lookupLocationSet.add(location);
          }
          const lookupLocations = [...lookupLocationSet];
          [spilledTargets, spilledEvidence] = await Promise.all([
            this.analyticsRoomLocationEvidence(roomEvidenceQueryId, targetLocationMetric, lookupLocations),
            this.analyticsRoomLocationEvidence(roomEvidenceQueryId, allLocationEvidenceMetric, lookupLocations),
          ]);
        }
        for (const device of chunk) {
          const deviceId = keyText(device.smartroomId || device.smartroom_id);
          let matches = smartroomId
            ? deviceId === smartroomId
            : locationKey(device) === roomKey;
          if (smartroomId && !deviceId) {
            const location = deviceLocation(device);
            matches = spilledTargetLocations
              ? Boolean(location && spilledTargets.has(location) && spilledEvidence.get(location) === smartroomId)
              : Boolean(location && targetLocations.has(location) && !ambiguousLocations.has(location));
          }
          if (!matches || !matchesFilters(device)) continue;
          total += 1;
          if (total > offset && devices.length < pageSize) devices.push(device);
        }
      });
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      const boundedPage = Math.min(selectedPage, pageCount);
      if (spilledTargetLocations) {
        await this.clearAnalyticsAggregateQuery(roomEvidenceQueryId, targetLocationMetric);
        await this.clearAnalyticsAggregateQuery(roomEvidenceQueryId, allLocationEvidenceMetric);
      }
      if (boundedPage !== selectedPage) return await this.loadSnapshotRoomAnomalyPage(id, { roomKey, page: boundedPage, limit: pageSize, filters });
      return { devices, total, page: selectedPage, pageCount, hasPrevious: selectedPage > 1, hasNext: selectedPage < pageCount };
    } catch (error) {
      if (spilledTargetLocations) {
        await Promise.all([
          this.clearAnalyticsAggregateQuery(roomEvidenceQueryId, targetLocationMetric),
          this.clearAnalyticsAggregateQuery(roomEvidenceQueryId, allLocationEvidenceMetric),
        ]).catch(() => {});
      }
      throw error;
    }
  }

  async loadSnapshotRoomCoveragePage(id, { queryId, roomKey, page = 1, limit = 100 }) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 100)));
    const currentPage = Math.max(1, Math.floor(Number(page) || 1));
    const records = await this.analyticsAggregateValuePage(queryId, "room-change-roster", {
      prefix: JSON.stringify(roomKey) + ":", offset: (currentPage - 1) * pageSize, limit: pageSize,
    });
    const pageCount = Math.max(1, Math.ceil(records.total / pageSize));
    if (currentPage > pageCount) return this.loadSnapshotRoomCoveragePage(id, { queryId, roomKey, page: pageCount, limit });
    const { metadata, readChunk } = await this.#snapshotChunkReader(id);
    const { deviceCount } = snapshotChunkLayout(metadata);
    let chunkIndex = -1;
    let devices = [];
    const pageDevices = [];
    for (const { data: position } of records.rows) {
      if (!Number.isSafeInteger(position) || position < 0 || position >= deviceCount) throw snapshotIntegrityError("Неверная позиция устройства в составе помещения");
      const index = Math.floor(position / CHUNK_SIZE);
      if (index !== chunkIndex) {
        devices = checkedSnapshotChunk(await readChunk(index), index, deviceCount);
        chunkIndex = index;
      }
      pageDevices.push(devices[position % CHUNK_SIZE]);
    }
    return { devices: pageDevices, total: records.total, page: currentPage, pageCount };
  }

  async loadSnapshot(id) {
    const devices = [];
    const metadata = await this.forEachSnapshotChunk(id, (chunk) => devices.push(...chunk));
    return { ...metadata, devices };
  }

  async saveSingleAnalysis({ id = crypto.randomUUID(), filename, sheetName = "", result, deviceStore = null, processedAt = new Date().toISOString(), finalSnapshotId = "", onProgress = null } = {}) {
    const stagedCount = deviceStore && Number.isSafeInteger(deviceStore.count) && deviceStore.count >= 0
      && typeof deviceStore.readPage === "function" ? deviceStore.count : null;
    if (!id || !filename || !result || (!Array.isArray(result.devices) && stagedCount === null) || !result.diagnostics) {
      throw new Error("Для сохранения анализа нужны имя файла, устройства и диагностика");
    }
    const diagnostics = result.diagnostics;
    const arrays = {
      devices: Array.isArray(result.devices) ? result.devices : [],
      invalid: diagnostics.invalid || [],
      invalidMacs: diagnostics.invalidMacs || [],
      ambiguous: diagnostics.ambiguous || [],
      identityConflicts: diagnostics.identityConflicts || [],
    };
    const deviceCount = stagedCount ?? arrays.devices.length;
    const chunkCount = Math.ceil(Math.max(deviceCount, ...Object.entries(arrays).filter(([field]) => field !== "devices").map(([, rows]) => rows.length), 0) / CHUNK_SIZE);
    const metadata = {
      id,
      filename: String(filename).slice(0, 1024),
      sheetName: String(sheetName).slice(0, 1024),
      finalSnapshotId: String(finalSnapshotId || "").slice(0, 160),
      processedAt: String(processedAt),
      headers: Array.isArray(result.headers) ? result.headers : [],
      mapping: result.mapping && typeof result.mapping === "object" ? result.mapping : {},
      detection: result.detection && typeof result.detection === "object" ? result.detection : {},
      mappingMode: String(result.mappingMode || "auto"),
      summary: result.summary && typeof result.summary === "object" ? result.summary : {},
      diagnosticCounts: {
        invalid: Number(diagnostics.invalidTotal ?? diagnostics.invalid?.length ?? 0),
        invalidMacs: Number(diagnostics.invalidMacsTotal ?? diagnostics.invalidMacs?.length ?? 0),
        ambiguous: Number(diagnostics.ambiguousTotal ?? diagnostics.ambiguous?.length ?? 0),
        identityConflicts: Number(diagnostics.identityConflictCount || diagnostics.identityConflicts?.length || 0),
        duplicateRows: Number(diagnostics.duplicateRows || 0),
      },
      deviceCount,
      storedRecordCounts: {
        invalid: arrays.invalid.length,
        invalidMacs: arrays.invalidMacs.length,
        ambiguous: arrays.ambiguous.length,
        identityConflicts: arrays.identityConflicts.length,
      },
      chunkCount,
    };
    const db = await this.open();
    const reportProgress = (detail) => { try { onProgress?.(detail); } catch {} };
    const existingTx = db.transaction("singleAnalyses", "readonly");
    const existing = await requestResult(existingTx.objectStore("singleAnalyses").get(id));
    await transactionDone(existingTx);
    if (existing) throw new Error("Анализ с таким ID уже сохранён");
    try {
      for (let index = 0; index < chunkCount; index += 1) {
        const start = index * CHUNK_SIZE;
        const stagedDevices = stagedCount === null ? arrays.devices.slice(start, start + CHUNK_SIZE)
          : await deviceStore.readPage(start, Math.max(1, Math.min(CHUNK_SIZE, deviceCount - start)));
        if (!Array.isArray(stagedDevices) || stagedDevices.length !== Math.min(CHUNK_SIZE, Math.max(0, deviceCount - start))) {
          throw new Error("Временный результат анализа неполон; сохранение отменено");
        }
        const tx = db.transaction("singleAnalysisChunks", "readwrite", { durability: "strict" });
        tx.objectStore("singleAnalysisChunks").put({
          analysisId: id,
          index,
          devices: stagedDevices,
          invalid: arrays.invalid.slice(start, start + CHUNK_SIZE),
          invalidMacs: arrays.invalidMacs.slice(start, start + CHUNK_SIZE),
          ambiguous: arrays.ambiguous.slice(start, start + CHUNK_SIZE),
          identityConflicts: arrays.identityConflicts.slice(start, start + CHUNK_SIZE),
        });
        await transactionDone(tx);
        reportProgress({ phase: "chunk", completed: Math.min(deviceCount, start + stagedDevices.length), total: deviceCount, chunkIndex: index + 1, chunkCount });
      }
      const tx = db.transaction("singleAnalyses", "readwrite", { durability: "strict" });
      tx.objectStore("singleAnalyses").add(metadata);
      await transactionDone(tx);
      reportProgress({ phase: "complete", completed: deviceCount, total: deviceCount, chunkIndex: chunkCount, chunkCount });
      return metadata;
    } catch (error) {
      const cleanup = db.transaction("singleAnalysisChunks", "readwrite");
      const cleanupDone = transactionDone(cleanup);
      const range = IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
      const request = cleanup.objectStore("singleAnalysisChunks").openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      await cleanupDone.catch(() => {});
      throw error;
    }
  }

  async attachSingleAnalysisSnapshot(id, finalSnapshotId) {
    const analysisId = String(id || "");
    const snapshotId = String(finalSnapshotId || "");
    if (!analysisId || !snapshotId) throw new TypeError("Для связи анализа со снимком нужны оба ID");
    const db = await this.open();
    const tx = db.transaction("singleAnalyses", "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    try {
      const store = tx.objectStore("singleAnalyses");
      const metadata = await requestResult(store.get(analysisId));
      if (!metadata) throw new Error("Сохранённый анализ не найден");
      store.put({ ...metadata, finalSnapshotId: snapshotId.slice(0, 160) });
      await done;
      return { ...metadata, finalSnapshotId: snapshotId.slice(0, 160) };
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async listSingleAnalyses({ query = "", page = 1, limit = 25 } = {}) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 25)));
    const selectedPage = Math.max(1, Math.floor(Number(page) || 1));
    const needle = keyText(query);
    const db = await this.open();
    const tx = db.transaction("singleAnalyses", "readonly");
    const done = transactionDone(tx);
    const rows = [];
    let total = 0;
    const request = tx.objectStore("singleAnalyses").index("by_processed_at").openCursor(null, "prev");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const item = cursor.value;
      if (!needle || keyText(item.filename).includes(needle)) {
        total += 1;
        const offset = (selectedPage - 1) * pageSize;
        if (total > offset && rows.length < pageSize) rows.push(item);
      }
      cursor.continue();
    };
    await done;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    if (selectedPage > pageCount) return this.listSingleAnalyses({ query, page: pageCount, limit: pageSize });
    return { rows, total, page: selectedPage, pageCount, hasPrevious: selectedPage > 1, hasNext: selectedPage < pageCount };
  }

  async singleAnalysisMetadataPage({ afterId = "", limit = 100 } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const db = await this.open();
    const tx = db.transaction("singleAnalyses", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("singleAnalyses");
    const countPromise = requestResult(store.count());
    const rows = [];
    let hasMore = false;
    const range = afterId ? IDBKeyRange.lowerBound(String(afterId), true) : null;
    const request = store.openCursor(range, "next");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (rows.length >= pageSize) { hasMore = true; return; }
      rows.push(cursor.value);
      cursor.continue();
    };
    await done;
    const total = Number(await countPromise || 0);
    return { rows, total, hasMore, nextCursor: hasMore ? String(rows.at(-1)?.id || "") : "" };
  }

  async forEachSingleAnalysisChunk(id, visit = () => {}) {
    const analysisId = String(id || "");
    if (!analysisId || typeof visit !== "function") throw new TypeError("Для проверки анализа нужны ID и обработчик блока");
    const db = await this.open();
    const metadataTx = db.transaction("singleAnalyses", "readonly");
    const [metadata] = await Promise.all([
      requestResult(metadataTx.objectStore("singleAnalyses").get(analysisId)),
      transactionDone(metadataTx),
    ]);
    if (!metadata) throw new Error("Сохранённый анализ не найден");
    const storedCounts = metadata.storedRecordCounts || {};
    const fields = ["devices", "invalid", "invalidMacs", "ambiguous", "identityConflicts"];
    const counts = {
      devices: Number(metadata.deviceCount),
      invalid: Number(storedCounts.invalid),
      invalidMacs: Number(storedCounts.invalidMacs),
      ambiguous: Number(storedCounts.ambiguous),
      identityConflicts: Number(storedCounts.identityConflicts),
    };
    const countValues = Object.values(counts);
    const chunkCount = Number(metadata.chunkCount);
    const expectedChunkCount = Math.ceil(Math.max(...countValues, 0) / CHUNK_SIZE);
    if (countValues.some((count) => !Number.isSafeInteger(count) || count < 0)
      || !Number.isSafeInteger(chunkCount) || chunkCount !== expectedChunkCount) {
      throw new Error("Сохранённый анализ повреждён: метаданные блоков некорректны");
    }
    for (let index = 0; index < chunkCount; index += 1) {
      const tx = db.transaction("singleAnalysisChunks", "readonly");
      const done = transactionDone(tx);
      void done.catch(() => {});
      const chunk = await requestResult(tx.objectStore("singleAnalysisChunks").get([analysisId, index]));
      if (!chunk || fields.some((field) => !Array.isArray(chunk[field]))) {
        throw new Error("Сохранённый анализ повреждён: отсутствует блок " + (index + 1));
      }
      const invalidFields = fields.filter((field) => {
        const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, counts[field] - index * CHUNK_SIZE));
        return chunk[field].length !== expectedLength;
      });
      if (invalidFields.length) {
        throw new Error("Сохранённый анализ повреждён: блок " + (index + 1) + " не совпадает с метаданными (" + invalidFields.join(", ") + ")");
      }
      await visit(chunk, index, metadata);
    }
    return metadata;
  }

  async *singleAnalysisDeviceChunks(id) {
    const analysisId = String(id || "");
    if (!analysisId) throw new TypeError("Для чтения устройств нужен ID анализа");
    const db = await this.open();
    const tx = db.transaction("singleAnalyses", "readonly");
    const done = transactionDone(tx);
    const metadata = await requestResult(tx.objectStore("singleAnalyses").get(analysisId));
    await done;
    if (!metadata) throw new Error("Сохранённый анализ не найден");
    yield* this.#singleAnalysisFieldChunks(metadata, "devices");
  }

  async singleAnalysisDevicesPage(id, { offset = 0, limit = 100 } = {}) {
    const analysisId = String(id || "");
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    if (!analysisId) throw new TypeError("Для чтения устройств нужен ID анализа");
    const db = await this.open();
    const metadataTx = db.transaction("singleAnalyses", "readonly");
    const metadata = await requestResult(metadataTx.objectStore("singleAnalyses").get(analysisId));
    await transactionDone(metadataTx);
    if (!metadata) throw new Error("Сохранённый анализ не найден");
    const total = Math.max(0, Number(metadata.deviceCount) || 0);
    const pageOffset = Math.min(start, Math.max(0, Math.floor((Math.max(total, 1) - 1) / pageSize) * pageSize));
    const end = Math.min(total, pageOffset + pageSize);
    const rows = [];
    for (let position = pageOffset; position < end;) {
      const chunkIndex = Math.floor(position / CHUNK_SIZE);
      const tx = db.transaction("singleAnalysisChunks", "readonly");
      const chunk = await requestResult(tx.objectStore("singleAnalysisChunks").get([analysisId, chunkIndex]));
      await transactionDone(tx);
      if (!Array.isArray(chunk?.devices)) throw snapshotIntegrityError(`Сохранённый анализ повреждён: отсутствует блок ${chunkIndex + 1}`);
      const inChunk = position % CHUNK_SIZE;
      const take = Math.min(end - position, chunk.devices.length - inChunk);
      if (take <= 0) throw snapshotIntegrityError(`Сохранённый анализ повреждён: неполный блок ${chunkIndex + 1}`);
      rows.push(...chunk.devices.slice(inChunk, inChunk + take));
      position += take;
    }
    return { rows, total, offset: pageOffset, limit: pageSize, page: Math.floor(pageOffset / pageSize) + 1, pageCount: Math.max(1, Math.ceil(total / pageSize)), hasPrevious: pageOffset > 0, hasNext: pageOffset + rows.length < total };
  }

  async *#singleAnalysisFieldChunks(metadata, field) {
    const allowedFields = new Set(["devices", "invalid"]);
    if (!allowedFields.has(field)) throw new TypeError("Неподдерживаемое поле текущего анализа");
    const analysisId = String(metadata?.id || "");
    if (!analysisId) throw new TypeError("Для чтения анализа нужен ID");
    const storedCounts = metadata.storedRecordCounts || {};
    const counts = {
      devices: Number(metadata.deviceCount),
      invalid: Number(storedCounts.invalid),
      invalidMacs: Number(storedCounts.invalidMacs),
      ambiguous: Number(storedCounts.ambiguous),
      identityConflicts: Number(storedCounts.identityConflicts),
    };
    const chunkCount = Number(metadata.chunkCount);
    const expectedChunkCount = Math.ceil(Math.max(...Object.values(counts), 0) / CHUNK_SIZE);
    if (!Object.values(counts).every((count) => Number.isSafeInteger(count) && count >= 0)
      || !Number.isSafeInteger(chunkCount) || chunkCount !== expectedChunkCount) {
      throw new Error("Сохранённый анализ повреждён: метаданные блоков некорректны");
    }
    const db = await this.open();
    for (let index = 0; index < chunkCount; index += 1) {
      const tx = db.transaction("singleAnalysisChunks", "readonly");
      const done = transactionDone(tx);
      void done.catch(() => {});
      const chunk = await requestResult(tx.objectStore("singleAnalysisChunks").get([analysisId, index]));
      if (!chunk || !Array.isArray(chunk.devices) || !Array.isArray(chunk.invalid)) {
        throw new Error(`Сохранённый анализ повреждён: отсутствует блок ${index + 1}`);
      }
      for (const name of ["devices", "invalid"]) {
        const expectedLength = Math.min(CHUNK_SIZE, Math.max(0, counts[name] - index * CHUNK_SIZE));
        if (chunk[name].length !== expectedLength) {
          throw new Error(`Сохранённый анализ повреждён: блок ${index + 1} не совпадает с метаданными (${name})`);
        }
      }
      await done;
      yield chunk[field];
    }
  }

  async loadSingleAnalysis(id, { previewOnly = false, previewLimit = 20 } = {}) {
    const db = await this.open();
    const metadataTx = db.transaction("singleAnalyses", "readonly");
    const metadata = await requestResult(metadataTx.objectStore("singleAnalyses").get(String(id || "")));
    await transactionDone(metadataTx);
    if (!metadata) return null;
    const result = {
      filename: metadata.filename,
      headers: metadata.headers,
      mapping: metadata.mapping,
      detection: metadata.detection,
      mappingMode: metadata.mappingMode,
      summary: metadata.summary,
      devices: [],
      diagnostics: {
        invalid: [], invalidMacs: [], ambiguous: [], identityConflicts: [],
        invalidTotal: Number(metadata.diagnosticCounts.invalid || 0),
        invalidMacsTotal: Number(metadata.diagnosticCounts.invalidMacs || 0),
        ambiguousTotal: Number(metadata.diagnosticCounts.ambiguous || 0),
        invalidTruncated: Math.max(0, Number(metadata.diagnosticCounts.invalid || 0) - Number(metadata.storedRecordCounts.invalid || 0)),
        invalidMacsTruncated: Math.max(0, Number(metadata.diagnosticCounts.invalidMacs || 0) - Number(metadata.storedRecordCounts.invalidMacs || 0)),
        ambiguousTruncated: Math.max(0, Number(metadata.diagnosticCounts.ambiguous || 0) - Number(metadata.storedRecordCounts.ambiguous || 0)),
        identityConflictCount: metadata.diagnosticCounts.identityConflicts,
        duplicateRows: metadata.diagnosticCounts.duplicateRows,
      },
    };
    const limit = Math.max(1, Math.min(1_000, Math.floor(Number(previewLimit) || 20)));
    const loadedCounts = { devices: 0, invalid: 0, invalidMacs: 0, ambiguous: 0, identityConflicts: 0 };
    for (let index = 0; index < metadata.chunkCount; index += 1) {
      const tx = db.transaction("singleAnalysisChunks", "readonly");
      const chunk = await requestResult(tx.objectStore("singleAnalysisChunks").get([metadata.id, index]));
      await transactionDone(tx);
      if (!chunk || !Array.isArray(chunk.devices) || !Array.isArray(chunk.invalid)
        || !Array.isArray(chunk.invalidMacs) || !Array.isArray(chunk.ambiguous)
        || !Array.isArray(chunk.identityConflicts)) throw snapshotIntegrityError(`Сохранённый анализ повреждён: отсутствует блок ${index + 1}`);
      loadedCounts.devices += chunk.devices.length;
      if (previewOnly) result.devices.push(...chunk.devices.slice(0, Math.max(0, limit - result.devices.length)));
      else result.devices.push(...chunk.devices);
      for (const field of ["invalid", "invalidMacs", "ambiguous", "identityConflicts"]) {
        loadedCounts[field] += chunk[field].length;
        if (previewOnly) result.diagnostics[field].push(...chunk[field].slice(0, Math.max(0, limit - result.diagnostics[field].length)));
        else result.diagnostics[field].push(...chunk[field]);
      }
    }
    if (loadedCounts.devices !== metadata.deviceCount
      || loadedCounts.invalid !== metadata.storedRecordCounts.invalid
      || loadedCounts.invalidMacs !== metadata.storedRecordCounts.invalidMacs
      || loadedCounts.ambiguous !== metadata.storedRecordCounts.ambiguous
      || loadedCounts.identityConflicts !== metadata.storedRecordCounts.identityConflicts) throw snapshotIntegrityError("Сохранённый анализ повреждён: число записей не совпадает с метаданными");
    result.singleAnalysisId = metadata.id;
    if (previewOnly) {
      result.diagnostics.invalidTruncated = Math.max(0, Number(metadata.diagnosticCounts.invalid || 0) - result.diagnostics.invalid.length);
      result.diagnostics.invalidMacsTruncated = Math.max(0, Number(metadata.diagnosticCounts.invalidMacs || 0) - result.diagnostics.invalidMacs.length);
      result.diagnostics.ambiguousTruncated = Math.max(0, Number(metadata.diagnosticCounts.ambiguous || 0) - result.diagnostics.ambiguous.length);
    }
    result.preview = result.devices.slice(0, 20);
    result.invalidPreview = result.diagnostics.invalid.slice(0, 20);
    result.invalidMacPreview = result.diagnostics.invalidMacs.slice(0, 20);
    result.ambiguousPreview = result.diagnostics.ambiguous.slice(0, 20);
    result.identityConflictPreview = result.diagnostics.identityConflicts.slice(0, 20);
    return { ...metadata, result };
  }

  async deleteSingleAnalysis(id) {
    const db = await this.open();
    const tx = db.transaction(["singleAnalyses", "singleAnalysisChunks"], "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const analyses = tx.objectStore("singleAnalyses");
    const metadata = await requestResult(analyses.get(String(id || "")));
    if (!metadata) { await done; return false; }
    analyses.delete(metadata.id);
    const range = IDBKeyRange.bound([metadata.id, 0], [metadata.id, Number.MAX_SAFE_INTEGER]);
    const request = tx.objectStore("singleAnalysisChunks").openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    await done;
    return true;
  }

  async activeSnapshot() {
    const id = await this.getSetting("activeSnapshotId", "");
    if (!id) return null;
    try {
      const metadata = await this.forEachSnapshotChunk(id, () => {});
      return isFinalSnapshot(metadata) ? await this.loadSnapshot(id) : null;
    } catch (error) {
      if (error?.code === "SNAPSHOT_INTEGRITY") return null;
      throw error;
    }
  }

  async activeSnapshotMetadata() {
    const id = await this.getSetting("activeSnapshotId", "");
    if (!id) return null;
    try {
      const metadata = await this.forEachSnapshotChunk(id, () => {});
      return isFinalSnapshot(metadata) ? metadata : null;
    } catch (error) {
      if (error?.code === "SNAPSHOT_INTEGRITY") return null;
      throw error;
    }
  }

  async recoverActiveSnapshot() {
    const activeId = await this.getSetting("activeSnapshotId", "");
    if (activeId) {
      try {
        const active = await this.forEachSnapshotChunk(activeId, () => {});
        if (isFinalSnapshot(active)) return { snapshotId: activeId, recovered: false };
      } catch (error) {
        if (error?.code !== "SNAPSHOT_INTEGRITY") throw error;
      }
    }
    const db = await this.open();
    const tx = db.transaction(["snapshots", "snapshotChunks"], "readonly");
    const done = transactionDone(tx);
    const snapshots = tx.objectStore("snapshots");
    const snapshotChunks = tx.objectStore("snapshotChunks");
    let hasFinal = false;
    const findNewestComplete = (source, { direction = "prev", missingDateOnly = false } = {}) => new Promise((resolve, reject) => {
      const request = source.openCursor(null, direction);
      request.onerror = () => reject(request.error || new Error("Не удалось просканировать Final для восстановления"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(null); return; }
        const metadata = cursor.value;
        if (missingDateOnly && String(metadata?.createdAt || "")) { cursor.continue(); return; }
        if (!isFinalSnapshot(metadata)) { cursor.continue(); return; }
        hasFinal = true;
        const deviceCount = Number(metadata.deviceCount || 0);
        const chunkCount = Number(metadata.chunkCount ?? Math.ceil(deviceCount / CHUNK_SIZE));
        if (!metadata.id || !Number.isSafeInteger(deviceCount) || deviceCount < 0
          || !Number.isSafeInteger(chunkCount) || chunkCount !== Math.ceil(deviceCount / CHUNK_SIZE)) {
          cursor.continue();
          return;
        }
        if (chunkCount === 0) { resolve(metadata); return; }
        const range = IDBKeyRange.bound([metadata.id, 0], [metadata.id, chunkCount - 1]);
        const chunkRequest = snapshotChunks.openCursor(range, "next");
        let expectedIndex = 0;
        let visitedDevices = 0;
        let invalidChunk = false;
        chunkRequest.onerror = () => reject(chunkRequest.error || new Error(`Не удалось проверить чанки Final ${metadata.id}`));
        chunkRequest.onsuccess = () => {
          const chunkCursor = chunkRequest.result;
          if (!chunkCursor) {
            if (!invalidChunk && expectedIndex === chunkCount && visitedDevices === deviceCount) resolve(metadata);
            else cursor.continue();
            return;
          }
          const key = chunkCursor.primaryKey;
          const devices = chunkCursor.value?.devices;
          const expectedLength = Math.min(CHUNK_SIZE, deviceCount - expectedIndex * CHUNK_SIZE);
          if (!Array.isArray(devices) || key?.[0] !== metadata.id || key?.[1] !== expectedIndex || devices.length !== expectedLength) {
            invalidChunk = true;
            chunkCursor.continue();
            return;
          }
          expectedIndex += 1;
          visitedDevices += devices.length;
          chunkCursor.continue();
        };
      };
    });
    let recovered = null;
    try {
      recovered = await findNewestComplete(snapshots.index("by_created"));
      // Legacy metadata can omit createdAt and therefore has no by_created index entry.
      // The ordinary snapshot cursor checks those only after all dated Final candidates.
      if (!recovered) recovered = await findNewestComplete(snapshots, { direction: "next", missingDateOnly: true });
      await done;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
    if (recovered) {
      await this.setSetting("activeSnapshotId", recovered.id);
      return { snapshotId: recovered.id, recovered: true };
    }
    return { snapshotId: "", recovered: false, unavailable: Boolean(activeId || hasFinal) };
  }

  async saveFinal({ id = crypto.randomUUID(), name, snapshotType, sourceKey = "", createdAt = new Date().toISOString(), processingTimeMs = 0, devices, stagedDeviceQueryId = "", stagedDeviceCount = null, diagnostics = {}, smartroomMacEvidence, comparison = null, comparisonEvents = null, comparisonStream = null, historyPlanId = "", historyPlanEventCount = null, historyPlanBaselineId = "", historyPlanBaselineSignature = "", sourceFiles = [], originalFiles = [], activate = true, updateInventory = true, consumeDevices = false, expectedAddressReset = null, onProgress = null, signal = null }) {
    if (comparison && (comparisonEvents || comparisonStream) || comparisonEvents && comparisonStream) throw new Error("Передайте только один вариант сравнения History");
    if (historyPlanId && (comparison || comparisonEvents || comparisonStream)) throw new Error("План History нельзя совмещать с другим вариантом сравнения");
    if (historyPlanId && (!String(historyPlanId).startsWith("history-plan:") || !Number.isSafeInteger(historyPlanEventCount) || historyPlanEventCount < 0)) {
      throw new TypeError("Для плана History нужен корректный ID и точное число событий");
    }
    if (historyPlanBaselineId && (!historyPlanId || !historyPlanBaselineSignature)
      || historyPlanBaselineSignature && !historyPlanBaselineId) throw new TypeError("Для плана History нужна подпись исходного Previous Final");
    if (comparisonEvents !== null && typeof comparisonEvents !== "function") throw new TypeError("Поток событий сравнения должен быть функцией");
    if (comparisonStream !== null && (typeof comparisonStream?.process !== "function" || typeof comparisonStream?.finish !== "function")) throw new TypeError("Потоковое сравнение Final должно поддерживать process и finish");
    if (onProgress !== null && typeof onProgress !== "function") throw new TypeError("Обработчик прогресса Final должен быть функцией");
    const resolvedSnapshotType = resolveSnapshotType(snapshotType, name);
    if (activate && resolvedSnapshotType !== FINAL_SNAPSHOT_TYPE) throw new Error("Одиночный анализ не может стать активным Final");
    if (sourceKey) {
      const existing = await this.findSnapshotBySourceKey(sourceKey, { snapshotType: resolvedSnapshotType });
      if (existing) {
        if (originalFiles.length) await this.saveOriginalFiles(existing.id, originalFiles);
        return { ...existing, reused: true };
      }
    }
    const usesStagedDevices = Boolean(stagedDeviceQueryId);
    if (usesStagedDevices && (!String(stagedDeviceQueryId).startsWith("final-device-stage:")
      || !Number.isSafeInteger(stagedDeviceCount) || stagedDeviceCount < 1 || (Array.isArray(devices) && devices.length))) {
      throw new TypeError("Для потокового Final нужен корректный временный набор устройств");
    }
    if (!Array.isArray(devices) && !usesStagedDevices) throw new Error("Final должен содержать массив или временный поток устройств");
    const finalDeviceCount = usesStagedDevices ? stagedDeviceCount : devices.length;
    const db = await this.open();
    const stores = ["snapshots", "snapshotChunks", "snapshotRoomIndex", "snapshotRoomIndexMetadata", "inventory", "history", "settings", "knownModels", "switchAddressEvidence", "analyticsCache", "smartroomRoomMappings", "finalAnalyticsMetadata", "originalFiles", ...(historyPlanId || usesStagedDevices ? ["legacyObservationQueryScratch"] : [])];
    const tx = db.transaction(stores, "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const abortForSignal = () => { try { tx.abort(); } catch {} };
    if (signal?.aborted) abortForSignal();
    else signal?.addEventListener("abort", abortForSignal, { once: true });
    const reportProgress = (detail) => { try { onProgress?.(detail); } catch {} };
    try {
    if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
    if (expectedAddressReset !== null) {
      const current = await requestResult(tx.objectStore("settings").get("switchAddressResetAt"));
      if ((current?.value ?? 0) !== expectedAddressReset) throw new Error("Сопоставления были сброшены во время объединения. Запустите цикл повторно.");
    }
    const stageStore = usesStagedDevices ? tx.objectStore("legacyObservationQueryScratch") : null;
    if (usesStagedDevices) {
      const stageLease = await requestResult(stageStore.get([stagedDeviceQueryId, "", "lease"]));
      if (Number(stageLease?.count) !== finalDeviceCount || Number(stageLease?.stagedCount) !== finalDeviceCount) {
        throw new Error("Временный Final неполон; активный снимок не изменён");
      }
    }
    if (historyPlanBaselineId) {
      const baseline = await requestResult(tx.objectStore("snapshots").get(historyPlanBaselineId));
      if (!baseline || finalAnalyticsIndexSignature(baseline) !== historyPlanBaselineSignature) {
        throw snapshotIntegrityError("Previous Final изменился до атомарного сохранения нового Final");
      }
    }
    const metadata = {
      id,
      snapshotType: resolvedSnapshotType,
      name: name || `Final ${new Date(createdAt).toLocaleString("ru-RU")}`,
      createdAt,
      processingTimeMs: Math.max(0, Number(processingTimeMs || 0)),
      sourceKey,
      deviceCount: finalDeviceCount,
      ...(Number.isSafeInteger(diagnostics?.counts?.mainUniqueMacs) && diagnostics.counts.mainUniqueMacs >= 0
        ? { mainUniqueMacs: diagnostics.counts.mainUniqueMacs } : {}),
      ...(typeof smartroomMacEvidence === "string" ? { smartroomMacEvidence } : {}),
      chunkCount: Math.ceil(finalDeviceCount / CHUNK_SIZE),
      dataRevision: 0,
      diagnostics: serializable(diagnostics),
      sourceFiles: serializable(sourceFiles),
      originalFileRoles: [...new Set(originalFiles.map(({ role }) => String(role)))].sort(),
      schemaVersion: 1,
    };
    tx.objectStore("snapshots").put(metadata);
    await deleteCursorRows(tx.objectStore("snapshotRoomIndex"), "", IDBKeyRange.bound([id, "", 0], [id, "\uffff", Number.MAX_SAFE_INTEGER]));
    tx.objectStore("snapshotRoomIndexMetadata").delete(id);
    this.#putOriginalFiles(tx.objectStore("originalFiles"), id, originalFiles);
    tx.objectStore("analyticsCache").clear();
    tx.objectStore("finalAnalyticsMetadata").delete(id);
    const evidenceStore = tx.objectStore("switchAddressEvidence");
    await deleteCursorRows(evidenceStore, "by_snapshot", IDBKeyRange.only(id));
    const roomMappingStore = tx.objectStore("smartroomRoomMappings");
    await deleteCursorRows(roomMappingStore, "by_snapshot", IDBKeyRange.only(id));
    if (comparisonEvents) {
      const history = tx.objectStore("history");
      const historyInventory = tx.objectStore("inventory");
      const addEvent = (event) => {
        if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error("Поток сравнения выдал некорректное событие History");
        history.add({ ...event, snapshotId: id });
        if (updateInventory && event.type === "absent" && event.deviceId) {
          const request = historyInventory.get(event.deviceId);
          request.addEventListener("success", () => {
            if (request.result) historyInventory.put({ ...request.result, present: false, lastMissing: createdAt });
          });
        }
      };
      const result = comparisonEvents(addEvent);
      if (result && typeof result.then === "function") throw new Error("Поток событий History должен завершиться синхронно внутри IndexedDB-транзакции");
    } else if (comparison) {
      const history = tx.objectStore("history");
      const historyInventory = tx.objectStore("inventory");
      for (const row of comparison.modified || []) {
        for (const change of row.changes || []) {
          const ddioEvidence = change.field === "switchIp"
            ? { possibleIps: Array.isArray(row.after.possibleIps) ? row.after.possibleIps : [], possibleIpsTruncated: Boolean(row.after.possibleIpsTruncated) }
            : {};
          history.add({ ...change, ...ddioEvidence, snapshotId: id, deviceId: row.after.id, mac: row.after.mac, macKey: normalizeMac(row.after.mac), type: "modified", timestamp: String(change.timestamp || change.createdAt || createdAt) });
        }
      }
      for (const device of comparison.added || []) history.add({ snapshotId: id, deviceId: device.id, mac: device.mac, macKey: normalizeMac(device.mac), type: "added", timestamp: createdAt });
      for (const device of comparison.absent || []) {
        history.add({ snapshotId: id, deviceId: device.id, mac: device.mac, macKey: normalizeMac(device.mac), type: "absent", timestamp: createdAt });
        if (updateInventory) {
          const request = historyInventory.get(device.id);
          request.addEventListener("success", () => {
            if (request.result) historyInventory.put({ ...request.result, present: false, lastMissing: createdAt });
          });
        }
      }
    }
    const chunkStore = tx.objectStore("snapshotChunks");
    const roomIndexStore = tx.objectStore("snapshotRoomIndex");
    const inventory = tx.objectStore("inventory");
    const models = tx.objectStore("knownModels");
    const streamHistory = tx.objectStore("history");
    const addStreamHistoryEvent = (event) => {
      if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error("Поток сравнения выдал некорректное событие History");
      if (event.type === "added" || event.type === "absent") {
        const device = event.device;
        if (!device || typeof device !== "object") throw new Error("Событие History не содержит устройство");
        streamHistory.add({ snapshotId: id, deviceId: device.id, mac: device.mac, macKey: normalizeMac(device.mac), type: event.type, timestamp: createdAt });
        if (updateInventory && event.type === "absent" && device.id) {
          const request = inventory.get(device.id);
          request.addEventListener("success", () => {
            if (request.result) inventory.put(setInventoryAlternateMacKeys({ ...request.result, present: false, lastMissing: createdAt }));
          });
        }
        return;
      }
      if (event.type !== "modified" || !event.row?.after || !Array.isArray(event.row.changes)) throw new Error("Поток сравнения выдал неподдерживаемое событие History");
      const row = event.row;
      for (const change of row.changes) {
        const ddioEvidence = change.field === "switchIp"
          ? { possibleIps: Array.isArray(row.after.possibleIps) ? row.after.possibleIps : [], possibleIpsTruncated: Boolean(row.after.possibleIpsTruncated) }
          : {};
        streamHistory.add({ ...change, ...ddioEvidence, snapshotId: id, deviceId: row.after.id, mac: row.after.mac, macKey: normalizeMac(row.after.mac), type: "modified", timestamp: String(change.timestamp || change.createdAt || createdAt) });
      }
    };
    if (historyPlanId) {
      const planStore = tx.objectStore("legacyObservationQueryScratch");
      const range = IDBKeyRange.bound([historyPlanId, "", ""], [historyPlanId, "\uffff", "\uffff"]);
      let nextOffset = 0;
      await new Promise((resolve, reject) => {
        const request = planStore.openCursor(range);
        request.onerror = () => reject(request.error || new Error("Не удалось прочитать временный план History"));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            if (nextOffset !== historyPlanEventCount) reject(new Error("Временный план History неполон"));
            else resolve();
            return;
          }
          const record = cursor.value;
          if (record.metric === "history-plan") {
            if (record.value !== String(nextOffset).padStart(16, "0")) {
              reject(new Error("Порядок временного плана History повреждён"));
              return;
            }
            addStreamHistoryEvent(record.event);
            nextOffset += 1;
            if (nextOffset % 250 === 0 || nextOffset === historyPlanEventCount) {
              reportProgress({ phase: "history", completed: nextOffset, total: historyPlanEventCount });
            }
          } else if (!(record.metric === "" && record.value === "lease")) {
            reject(new Error("Временный план History содержит неизвестную запись"));
            return;
          }
          cursor.delete();
          cursor.continue();
        };
      });
    }
    const initialChunkCount = metadata.chunkCount;
    const mainMacBuckets = new Map();
    // Preserve source order while releasing an opt-in disposable output array
    // by clearing consumed slots instead of shifting the remaining records.
    for (let position = 0; position < initialChunkCount; position += 1) {
      const chunkIndex = position;
      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, metadata.deviceCount);
      // The ordinary save sanitizes directly from the disposable output range,
      // avoiding a second 500-reference array. A comparison stream needs its
      // own chunk view because it consumes the complete chunk before cloning.
      let sourceChunk = usesStagedDevices ? [] : comparisonStream ? devices.slice(start, end) : null;
      if (usesStagedDevices) {
        const expectedLength = end - start;
        const range = IDBKeyRange.bound(
          [stagedDeviceQueryId, "final-device-stage", String(start).padStart(16, "0")],
          [stagedDeviceQueryId, "final-device-stage", String(end).padStart(16, "0")],
          false,
          true,
        );
        let stagedOffset = start;
        await new Promise((resolve, reject) => {
          const request = stageStore.openCursor(range);
          request.onerror = () => reject(request.error || new Error("Не удалось прочитать страницу временного Final"));
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              if (sourceChunk.length !== expectedLength) reject(new Error("Страница временного Final неполна"));
              else resolve();
              return;
            }
            const record = cursor.value;
            if (record.value !== String(stagedOffset).padStart(16, "0") || !record.device || typeof record.device !== "object") {
              reject(new Error("Порядок или содержимое временного Final повреждено"));
              return;
            }
            sourceChunk.push(record.device);
            stagedOffset += 1;
            cursor.delete();
            cursor.continue();
          };
        });
      }
      if (comparisonStream) {
        const result = comparisonStream.process(sourceChunk, addStreamHistoryEvent);
        if (result && typeof result.then === "function") throw new Error("Поток сравнения Final должен завершаться синхронно для каждого чанка");
      }
      const cleanChunk = sourceChunk
        ? serializable(sourceChunk, { dropEmbeddedSnapshotRows: true })
        : sanitizeArrayRangeForDatabase(devices, start, end, { dropEmbeddedSnapshotRows: true });
      if (sourceChunk) sourceChunk.length = 0;
      chunkStore.put({ snapshotId: id, index: chunkIndex, devices: cleanChunk });
      const roomOffsets = new Map();
      for (let offset = 0; offset < cleanChunk.length; offset += 1) {
        if (resolvedSnapshotType === FINAL_SNAPSHOT_TYPE) observeMainMacs(cleanChunk[offset], (mac) => collectMainMacBucket(mainMacBuckets, mac));
        for (const roomKey of snapshotRoomIndexKeys(cleanChunk[offset])) {
          if (!roomOffsets.has(roomKey)) roomOffsets.set(roomKey, []);
          roomOffsets.get(roomKey).push(offset);
        }
      }
      for (const [roomKey, offsets] of roomOffsets) roomIndexStore.put({ snapshotId: id, roomKey, chunkIndex, offsets });
      if (consumeDevices && !usesStagedDevices) for (let index = start; index < end; index += 1) devices[index] = null;
      const addressEvidence = new Map();
      const roomObservations = new Map();
      for (const device of cleanChunk) {
        const switchIp = String(device.switchIp || "").trim();
        const address = text(device.address) || text(device.physicalAddress);
        const addressField = text(device.address) ? "address" : "physicalAddress";
        if (isFinalSnapshot(metadata) && switchIp && address && !isFloorOnlyAddress(address) && isObservedSwitchAddress(device, addressField)) {
          const key = `${switchIp}\u0000${address}`;
          if (!addressEvidence.has(key)) addressEvidence.set(key, { switchIp, address, deviceCount: 0, sampleMacs: [] });
          const evidence = addressEvidence.get(key);
          evidence.deviceCount += 1;
          if (device.mac && evidence.sampleMacs.length < 5 && !evidence.sampleMacs.includes(device.mac)) evidence.sampleMacs.push(device.mac);
        }
        const smartroomId = text(device.smartroomId);
        const room = text(device.room);
        const smartroomIdKey = keyText(smartroomId);
        if (!smartroomIdKey || !room) continue;
        if (!roomObservations.has(smartroomIdKey)) roomObservations.set(smartroomIdKey, { smartroomId, byRoom: new Map() });
        const roomEntry = roomObservations.get(smartroomIdKey);
        if (!roomEntry.byRoom.has(room)) {
          roomEntry.byRoom.set(room, { deviceCount: 0, sampleMacs: [] });
        }
        const observation = roomEntry.byRoom.get(room);
        observation.deviceCount += 1;
        const mac = normalizeMac(device.mac);
        if (mac && observation.sampleMacs.length < 5 && !observation.sampleMacs.includes(mac)) observation.sampleMacs.push(mac);
      }
      for (const evidence of addressEvidence.values()) {
        const key = [evidence.switchIp, evidence.address, id];
        const previous = await requestResult(evidenceStore.get(key));
        const sampleMacs = [...(previous?.sampleMacs || [])];
        for (const mac of evidence.sampleMacs) if (sampleMacs.length < 5 && !sampleMacs.includes(mac)) sampleMacs.push(mac);
        evidenceStore.put({
          switchIp: evidence.switchIp,
          address: evidence.address,
          snapshotId: id,
          snapshotName: metadata.name,
          createdAt,
          deviceCount: evidence.deviceCount + Math.max(0, Number(previous?.deviceCount) || 0),
          sampleMacs,
        });
      }
      for (const [smartroomIdKey, roomEntry] of roomObservations) {
        const previous = await requestResult(roomMappingStore.get(smartroomIdKey));
        const byRoom = new Map((previous?.sourceFinalId === id ? previous.alternatives : [])
          .map(({ room, deviceCount, sampleMacs = [], roomOrder = Number.MAX_SAFE_INTEGER }) => [room, {
            deviceCount: Math.max(0, Number(deviceCount) || 0), sampleMacs: [...sampleMacs], roomOrder,
          }]));
        const previousDeviceCount = previous?.sourceFinalId === id ? Math.max(0, Number(previous.deviceCount) || 0) : 0;
        const knownDeviceCount = [...byRoom.values()].reduce((total, item) => total + item.deviceCount, 0);
        let omittedDeviceCount = Math.max(0, previousDeviceCount - knownDeviceCount);
        let alternativesTruncated = Boolean(previous?.sourceFinalId === id && previous.alternativesTruncated);
        let nextRoomOrder = [...byRoom.values()].reduce((next, item) => Math.max(next, Number(item.roomOrder) + 1), 0);
        for (const [room, observation] of roomEntry.byRoom) {
          const known = byRoom.get(room);
          if (known) {
            known.deviceCount += observation.deviceCount;
            for (const mac of observation.sampleMacs) if (known.sampleMacs.length < 5 && !known.sampleMacs.includes(mac)) known.sampleMacs.push(mac);
          } else if (byRoom.size < MAX_SMARTROOM_ALTERNATIVES) byRoom.set(room, {
            deviceCount: observation.deviceCount, sampleMacs: [...observation.sampleMacs], roomOrder: nextRoomOrder++,
          });
          else {
            alternativesTruncated = true;
            omittedDeviceCount += observation.deviceCount;
          }
        }
        const alternatives = [...byRoom.entries()]
          .sort((left, right) => right[1].deviceCount - left[1].deviceCount || left[0].localeCompare(right[0], "ru"))
          .map(([room, observation]) => ({ room, deviceCount: observation.deviceCount, sampleMacs: observation.sampleMacs, roomOrder: observation.roomOrder }));
        const sampleMacs = [];
        for (const alternative of [...alternatives].sort((left, right) => left.roomOrder - right.roomOrder)) {
          for (const mac of alternative.sampleMacs) if (sampleMacs.length < 5 && !sampleMacs.includes(mac)) sampleMacs.push(mac);
        }
        const deviceCount = previousDeviceCount + [...roomEntry.byRoom.values()].reduce((total, item) => total + item.deviceCount, 0);
        const confirmed = alternatives.length === 1 && !alternativesTruncated;
        roomMappingStore.put({
          smartroomIdKey,
          smartroomId: roomEntry.smartroomId || previous?.smartroomId || "",
          room: confirmed ? alternatives[0].room : "",
          status: confirmed ? "confirmed" : "review",
          alternatives,
          alternativesTruncated,
          sourceFinalId: id,
          snapshotName: metadata.name,
          createdAt,
          deviceCount: Math.max(deviceCount, alternatives.reduce((sum, item) => sum + item.deviceCount, 0) + omittedDeviceCount),
          sampleMacs,
        });
      }
      const previousInventory = new Map();
      if (updateInventory) {
        const ids = new Set(cleanChunk.map(({ id }) => id));
        await Promise.all([...ids].map(async (deviceId) => {
          previousInventory.set(deviceId, await requestResult(inventory.get(deviceId)));
        }));
      }
      if (updateInventory) for (const device of cleanChunk) {
        const previous = previousInventory.get(device.id);
        const inventoryRecord = {
          ...mergeKnownRecord(previous, device),
          firstSeen: previous?.firstSeen || createdAt,
          lastSeen: createdAt,
          present: true,
          snapshotId: id,
          observationCount: Math.max(0, Number(previous?.observationCount) || 0) + 1,
        };
        if (smartroomMacEvidence !== undefined && diagnostics.counts?.smartroomRaw > 0) {
          for (const field of ["room", "address", "physicalAddress"]) {
            if (!text(device[field])) inventoryRecord[field] = "";
          }
        }
        inventoryRecord.deviceIdKey = keyText(inventoryRecord.deviceId);
        inventoryRecord.serialKey = keyText(inventoryRecord.serial);
        for (const field of INVENTORY_SORT_FIELDS) if (inventoryRecord[field] === null || inventoryRecord[field] === undefined) inventoryRecord[field] = "";
        inventory.put(setInventoryAlternateMacKeys(inventoryRecord));
        previousInventory.set(device.id, inventoryRecord);
        const learnedMac = normalizeMac(device.mac);
        const learnedModel = text(device.model);
        if (learnedMac && learnedModel) models.put({ mac: learnedMac, model: learnedModel, updatedAt: createdAt });
      }
      reportProgress({ phase: "chunk", completedDevices: end, totalDevices: finalDeviceCount, chunkIndex: position + 1, chunkCount: initialChunkCount });
    }
    if (comparisonStream) {
      const result = comparisonStream.finish(addStreamHistoryEvent);
      if (result && typeof result.then === "function") throw new Error("Завершение потока сравнения Final должно быть синхронным");
      if (result && typeof result === "object" && !Array.isArray(result)) {
        metadata.diagnostics ||= serializable(diagnostics);
        metadata.diagnostics.historyComparison = serializable(result);
        tx.objectStore("snapshots").put(metadata);
      }
    }
    if (usesStagedDevices) stageStore.delete([stagedDeviceQueryId, "", "lease"]);
    tx.objectStore("snapshotRoomIndexMetadata").put({
      snapshotId: id,
      indexVersion: SNAPSHOT_ROOM_INDEX_VERSION,
      dataRevision: Number(metadata.dataRevision || 0),
      chunkCount: Number(metadata.chunkCount || 0),
      deviceCount: Number(metadata.deviceCount || 0),
    });
    if (consumeDevices && !usesStagedDevices) devices.length = 0;
    await new Promise((resolve, reject) => {
      const request = roomMappingStore.index("by_snapshot").openCursor(IDBKeyRange.only(id));
      request.onerror = () => reject(request.error || new Error("Не удалось завершить запись Smartroom evidence"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(); return; }
        const mapping = cursor.value;
        const alternatives = (mapping.alternatives || []).map(({ room, deviceCount: alternativeCount }) => ({ room, deviceCount: alternativeCount }));
        cursor.update({ ...mapping, alternatives });
        cursor.continue();
      };
    });
    const settings = tx.objectStore("settings");
    if (mainMacBuckets.size || metadata.mainUniqueMacs != null) {
      await mergeMainMacBuckets(settings, mainMacBuckets);
      settings.put({ key: mainMacLedgerMarker(metadata), value: [...mainMacBuckets.values()].reduce((total, bucket) => total + bucket.size, 0) });
    }
    if (smartroomMacEvidence) {
      const buckets = new Map();
      for (let index = 0; index < smartroomMacEvidence.length; index += 12) {
        const mac = normalizeMac(smartroomMacEvidence.slice(index, index + 12));
        if (mac) collectMainMacBucket(buckets, mac, SMARTROOM_MAC_BUCKET_PREFIX);
      }
      await mergeMainMacBuckets(settings, buckets, "");
    }
    if (activate) settings.put({ key: "activeSnapshotId", value: id });
    tx.objectStore("settings").put({ key: "analyticsRevision", value: Date.now() });
      await done;
      reportProgress({ phase: "complete", completedDevices: finalDeviceCount, totalDevices: finalDeviceCount, chunkIndex: initialChunkCount, chunkCount: initialChunkCount });
      await this.#deleteStaleFinalAnalyticsGenerations(id, "").catch(() => {});
      return metadata;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
      throw finalWriteError(error);
    } finally {
      signal?.removeEventListener("abort", abortForSignal);
    }
  }

  #putOriginalFiles(store, snapshotId, files = []) {
    const roles = new Set();
    for (const item of files) {
      const role = String(item?.role || "");
      const file = item?.file;
      if (!["main", "smartroom", "ddio"].includes(role) || roles.has(role)) throw new Error(`Некорректный оригинал исходного файла: ${role || "неизвестная роль"}`);
      if (!file || typeof file.slice !== "function" || !Number.isSafeInteger(Number(file.size)) || Number(file.size) < 0) {
        throw new Error(`Исходный файл ${role} нельзя сохранить в IndexedDB`);
      }
      if (Number(file.size) > MAX_SOURCE_FILE_BYTES) throw new Error(`Исходный файл ${file.name || role} превышает лимит 64 МиБ`);
      roles.add(role);
      store.put({
        snapshotId,
        role,
        name: String(file.name || item.name || `${role}-source`),
        type: String(file.type || "application/octet-stream"),
        size: Number(file.size),
        lastModified: Math.max(0, Number(file.lastModified || item.lastModified || 0)),
        blob: file.slice(0, file.size, file.type || "application/octet-stream"),
      });
    }
  }

  async saveOriginalFiles(snapshotId, files = []) {
    if (!snapshotId || !Array.isArray(files) || !files.length) return 0;
    const db = await this.open();
    const tx = db.transaction(["snapshots", "originalFiles"], "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    try {
      const snapshots = tx.objectStore("snapshots");
      const metadata = await requestResult(snapshots.get(snapshotId));
      if (!metadata) throw new Error("Final для исходных файлов не найден");
      const originals = tx.objectStore("originalFiles");
      const missingFiles = [];
      for (const item of files) {
        if (!await requestResult(originals.get([snapshotId, String(item?.role || "")]))) missingFiles.push(item);
      }
      this.#putOriginalFiles(originals, snapshotId, missingFiles);
      const roles = [...new Set([...(metadata.originalFileRoles || []), ...missingFiles.map(({ role }) => String(role))])].sort();
      if (missingFiles.length) snapshots.put({ ...metadata, originalFileRoles: roles });
      await done;
      return missingFiles.length;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw finalWriteError(error);
    }
  }

  async listOriginalFiles(snapshotId) {
    const db = await this.open();
    const tx = db.transaction("originalFiles", "readonly");
    const range = IDBKeyRange.bound([snapshotId, ""], [snapshotId, "\uffff"]);
    const files = await new Promise((resolve, reject) => {
      const result = [];
      const request = tx.objectStore("originalFiles").openCursor(range, "next");
      request.onerror = () => reject(request.error || new Error("Не удалось прочитать список исходных файлов Final"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(result); return; }
        const { snapshotId: _snapshotId, blob: _blob, ...metadata } = cursor.value;
        result.push(metadata);
        cursor.continue();
      };
    });
    await transactionDone(tx);
    return files;
  }

  async getOriginalFile(snapshotId, role) {
    if (!["main", "smartroom", "ddio"].includes(role)) throw new Error("Неизвестная роль исходного файла");
    const db = await this.open();
    const tx = db.transaction("originalFiles", "readonly");
    const file = await requestResult(tx.objectStore("originalFiles").get([snapshotId, role]));
    await transactionDone(tx);
    if (!file) return null;
    return { name: file.name, type: file.type, size: file.size, lastModified: file.lastModified, blob: file.blob };
  }

  async inventoryCount() {
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const count = await requestResult(tx.objectStore("inventory").count());
    await transactionDone(tx);
    return count;
  }

  async inventoryCandidatesForDevices(devices = [], { batchSize = 250, onPage = null, includeExactAliases = false } = {}) {
    if (!devices.some((device) => device?.id)) return new Map();
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("inventory");
    const byDeviceId = store.index("by_device_id_normalized");
    const bySerial = store.index("by_serial_normalized");
    const byMac = store.index("by_mac");
    const byAlternateMac = store.index("by_alternate_mac_normalized");
    const pageLimit = Math.max(1, Math.min(500, Math.floor(Number(batchSize) || 250)));
    const candidates = typeof onPage === "function" ? null : new Map();
    const collectDevice = async (device, output) => {
      if (!device?.id) return;
      const id = String(device.id);
      const exact = await requestResult(store.get(id));
      if (exact) {
        if (!includeExactAliases) {
          output.set(id, { exactId: true, records: [exact] });
          return;
        }
      }
      const records = new Map(exact ? [[String(exact.id), exact]] : []);
      const collect = async (index, value) => {
        const normalized = text(value);
        if (!normalized) return;
        for (const record of await requestResult(index.getAll(normalized, 2))) records.set(record.id, record);
      };
      await collect(byDeviceId, keyText(device.deviceId));
      await collect(bySerial, keyText(device.serial));
      const macs = [];
      visitDeviceMacAddresses(device, (mac) => macs.push(mac));
      for (const mac of macs) {
        if (records.size >= 10) break;
        for (const record of await requestResult(byMac.getAll(mac, 2))) records.set(record.id, record);
        for (const record of await requestResult(byAlternateMac.getAll(mac, 2))) records.set(record.id, record);
      }
      if (records.size) output.set(id, { exactId: Boolean(exact), records: [...records.values()].slice(0, 10) });
    };
    try {
      for (let offset = 0; offset < devices.length; offset += pageLimit) {
        const page = new Map();
        const end = Math.min(devices.length, offset + pageLimit);
        for (let index = offset; index < end; index += 1) await collectDevice(devices[index], page);
        if (onPage) {
          const result = onPage(page, offset);
          if (result && typeof result.then === "function") throw new TypeError("Обработчик страницы Inventory должен быть синхронным");
          page.clear();
        } else {
          for (const [id, candidate] of page) candidates.set(id, candidate);
        }
      }
      await done;
      return candidates || new Map();
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async searchInventory({ query = "", field = "mac", direction = 1, page = 1, pageSize = 50, signal, includeMacCandidates = false } = {}) {
    const exactMac = exactMacSearchQuery(query);
    let latestMacMatch = null;
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("inventory");
    const sortField = INVENTORY_SORT_FIELDS.includes(field) ? field : "mac";
    const request = store.index(`by_sort_${sortField}`).openCursor(null, direction < 0 ? "prev" : "next");
    const abort = () => { try { tx.abort(); } catch {} };
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    const size = Math.max(1, Number(pageSize) || 50);
    const currentPage = Math.max(1, Number(page) || 1);
    const start = (currentPage - 1) * size;
    const end = start + size;
    let total = 0;
    const selected = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const device = cursor.value;
      let matchesMac = false;
      if (exactMac) visitDeviceMacAddresses(device, (mac) => { if (mac === exactMac) matchesMac = true; });
      if (exactMac ? matchesMac : matchesDeviceSearch(device, query)) {
        total += 1;
        if (exactMac && !includeMacCandidates) {
          const newest = String(device.lastSeen || "").localeCompare(String(latestMacMatch?.lastSeen || ""));
          const primary = Number(normalizeMac(device.mac) === exactMac) - Number(normalizeMac(latestMacMatch?.mac) === exactMac);
          const order = newest || primary || String(device.id).localeCompare(String(latestMacMatch?.id || ""));
          if (!latestMacMatch || order > 0) latestMacMatch = device;
        } else if (total > start && total <= end) selected.push(device);
      }
      cursor.continue();
    };
    try {
      await done;
    } catch (error) {
      if (signal?.aborted) {
        const aborted = new Error("Поиск отменён");
        aborted.name = "AbortError";
        throw aborted;
      }
      throw error;
    } finally {
      signal?.removeEventListener("abort", abort);
    }
    if (latestMacMatch) return { items: [latestMacMatch], total: 1, page: 1, pages: 1, macCandidates: total };
    const pages = Math.max(1, Math.ceil(total / size));
    const resolvedPage = Math.min(currentPage, pages);
    if (currentPage > pages) return this.searchInventory({ query, field: sortField, direction, page: resolvedPage, pageSize: size, signal, includeMacCandidates });
    return { items: selected, total, page: resolvedPage, pages, macCandidates: exactMac && includeMacCandidates ? total : undefined };
  }

  async inventoryMacs(limit = 20_000) {
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const request = tx.objectStore("inventory").openCursor();
    const macs = new Set();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      visitDeviceMacAddresses(cursor.value, (mac) => { if (macs.size < limit) macs.add(mac); });
      cursor.continue();
    };
    await done;
    return [...macs].sort();
  }

  async inventoryMacSuggestions(value, limit = 100) {
    const source = String(value || "").trim().toUpperCase();
    if (/[^0-9A-F:.\-\s]/.test(source)) return [];
    const compact = source.replace(/[:.\-\s]/g, "");
    if (compact.length < 2 || compact.length > 12) return [];
    const prefix = compact.match(/.{1,2}/g).join(":");
    const maximum = Math.max(1, Math.min(250, Math.floor(Number(limit) || 100)));
    const range = globalThis.IDBKeyRange.bound(prefix, `${prefix}\uffff`);
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("inventory");
    const collect = (index) => new Promise((resolve, reject) => {
      const matches = new Set();
      const request = index.openKeyCursor(range, "next");
      request.onerror = () => reject(request.error || new Error("Не удалось подобрать MAC"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || matches.size >= maximum) { resolve(matches); return; }
        const mac = String(cursor.key || "");
        if (normalizeMac(mac) === mac) matches.add(mac);
        if (matches.size >= maximum) resolve(matches);
        else cursor.continue();
      };
    });
    try {
      const [primary, alternate] = await Promise.all([
        collect(store.index("by_mac")),
        collect(store.index("by_alternate_mac_normalized")),
      ]);
      await done;
      return [...new Set([...primary, ...alternate])].sort().slice(0, maximum);
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async forEachInventory(visit) {
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const request = tx.objectStore("inventory").openCursor();
    let callbackError = null;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      try {
        visit(cursor.value);
        cursor.continue();
      } catch (error) {
        callbackError = error;
        try { tx.abort(); } catch {}
      }
    };
    try { await done; } catch (error) { throw callbackError || error; }
  }

  async updateInventoryCustomField(deviceId, fieldKey, value) {
    const id = String(deviceId || "");
    const key = String(fieldKey || "");
    if (!id) throw new Error("Для пользовательского поля требуется ID устройства");
    if (!/^custom_[0-9a-f-]{36}$/i.test(key)) throw new Error("Некорректный ключ пользовательского поля");
    const cleanValue = String(value ?? "").slice(0, 4_000);
    const db = await this.open();
    const tx = db.transaction("inventory", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("inventory");
    const record = await requestResult(store.get(id));
    if (!record) {
      tx.abort();
      await done.catch(() => {});
      throw new Error("Устройство Inventory больше не найдено");
    }
    record.customFields = { ...(record.customFields || {}) };
    record.customFieldSources = { ...(record.customFieldSources || {}) };
    if (cleanValue) {
      record.customFields[key] = cleanValue;
      record.customFieldSources[key] = "Manual";
    } else {
      delete record.customFields[key];
      delete record.customFieldSources[key];
    }
    store.put(record);
    await done;
    return record;
  }

  async inventoryPage({ afterId = null, limit = 500 } = {}) {
    const pageSize = Math.max(1, Math.min(2_000, Math.floor(Number(limit) || 500)));
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("inventory");
    const range = afterId === null || afterId === undefined ? null : IDBKeyRange.lowerBound(afterId, true);
    const request = store.openCursor(range, "next");
    const rows = [];
    let nextId = null;
    let hasMore = false;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (rows.length >= pageSize) {
        hasMore = true;
        return;
      }
      rows.push(cursor.value);
      nextId = cursor.primaryKey;
      cursor.continue();
    };
    await done;
    return { rows, nextCursor: hasMore ? nextId : null, hasMore };
  }

  async inventoryRecordsByIds(ids = [], { batchSize = 250 } = {}) {
    if (!Array.isArray(ids) || ids.length > 500) throw new RangeError("Для чтения выбранных Inventory записей передайте не более 500 ID за раз");
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(batchSize) || 250)));
    const db = await this.open();
    const tx = db.transaction("inventory", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("inventory");
    const rows = [];
    try {
      for (let offset = 0; offset < ids.length; offset += pageSize) {
        const pageIds = ids.slice(offset, offset + pageSize).map((id) => String(id));
        const page = await Promise.all(pageIds.map((id) => requestResult(store.get(id))));
        pageIds.length = 0;
        for (const record of page) if (record) rows.push(record);
        page.length = 0;
      }
      await done;
      return rows;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      rows.length = 0;
      throw error;
    }
  }

  async *iterateInventoryPages({ pageSize = 250 } = {}) {
    const size = Math.max(1, Math.min(500, Math.floor(Number(pageSize) || 250)));
    const db = await this.open();
    const highWaterTx = db.transaction("inventory", "readonly");
    const highWaterDone = transactionDone(highWaterTx);
    const highWaterCursor = await requestResult(highWaterTx.objectStore("inventory").openKeyCursor(null, "prev"));
    await highWaterDone;
    if (!highWaterCursor) return;
    const highWaterId = highWaterCursor.primaryKey;
    let afterId = null;

    while (afterId === null || globalThis.indexedDB.cmp(afterId, highWaterId) < 0) {
      const range = afterId === null
        ? globalThis.IDBKeyRange.upperBound(highWaterId)
        : globalThis.IDBKeyRange.bound(afterId, highWaterId, true, false);
      const tx = db.transaction("inventory", "readonly");
      const done = transactionDone(tx);
      const rows = [];
      let hasMore = false;
      let nextAfterId = afterId;
      const request = tx.objectStore("inventory").openCursor(range, "next");
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (rows.length >= size) {
          hasMore = true;
          return;
        }
        rows.push(cursor.value);
        nextAfterId = cursor.primaryKey;
        cursor.continue();
      };
      await done;
      if (!rows.length) return;
      afterId = nextAfterId;
      yield rows;
      if (!hasMore) return;
    }
  }

  async historyPage(deviceId, { cursor: after = null, limit = 100 } = {}) {
    if (deviceId === undefined || deviceId === null || String(deviceId) === "") throw new Error("Для постраничной истории требуется ID устройства");
    const key = String(deviceId);
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const db = await this.open();
    const tx = db.transaction(["history", "inventory"], "readonly");
    const store = tx.objectStore("history");
    const inventory = tx.objectStore("inventory");
    const index = store.index("by_device_timestamp");
    const range = IDBKeyRange.bound([key, ""], [key, "\uffff"]);
    const modifiedRange = IDBKeyRange.only([key, "modified"]);
    const rows = [];
    let hasMore = false;
    let nextCursor = null;
    const done = transactionDone(tx);
    const totalRequest = requestResult(index.count(range));
    const modifiedTotalRequest = requestResult(store.index("by_device_type").count(modifiedRange));
    const deviceRequest = requestResult(inventory.get(key));
    const cursorRequest = index.openCursor(range, "next");
    cursorRequest.onsuccess = () => {
      const current = cursorRequest.result;
      if (!current) return;
      if (after) {
        const cursorKey = [key, String(after.timestamp || "")];
        const indexOrder = indexedDB.cmp(current.key, cursorKey);
        if (indexOrder < 0 || (indexOrder === 0 && indexedDB.cmp(current.primaryKey, after.id) < 0)) {
          current.continuePrimaryKey(cursorKey, after.id);
          return;
        }
        if (indexOrder === 0 && indexedDB.cmp(current.primaryKey, after.id) === 0) {
          current.continue();
          return;
        }
      }
      if (rows.length >= pageSize) {
        hasMore = true;
        return;
      }
      rows.push(current.value);
      nextCursor = { timestamp: String(current.value.timestamp || ""), id: current.primaryKey };
      current.continue();
    };
    await done;
    const [total, modifiedTotal, device] = await Promise.all([totalRequest, modifiedTotalRequest, deviceRequest]);
    return { rows: rows.map((row) => ({ ...row, device: device || null })), total, modifiedTotal, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async legacyObservationPage({ kind = "", mac = "", cursor: after = null, limit = 100 } = {}) {
    const normalizedKind = String(kind || "");
    const normalizedMac = normalizeMac(mac);
    if (!normalizedKind && !normalizedMac) throw new Error("Для поиска legacy-наблюдений укажите таблицу или MAC");
    if (normalizedKind && !LEGACY_OBSERVATION_KINDS.includes(normalizedKind)) {
      throw new Error("Неизвестный тип legacy-наблюдения");
    }
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const prefix = normalizedMac || normalizedKind;
    if (after && (!Array.isArray(after.key) || after.key.length !== 3 || after.key[0] !== prefix
      || typeof after.key[1] !== "string" || typeof after.key[2] !== "string"
      || typeof after.id !== "string" || after.key[2] !== after.id)) {
      throw new Error("Некорректный курсор legacy-наблюдений");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readonly");
    const store = tx.objectStore("legacyObservations");
    const index = normalizedMac ? store.index("by_mac_observed") : store.index("by_kind_observed");
    const lowerBound = [prefix, "", ""];
    let range;
    if (after) {
      range = IDBKeyRange.bound(lowerBound, after.key, false, true);
    } else {
      range = IDBKeyRange.bound(lowerBound, [prefix, "\uffff", "\uffff"]);
    }
    const rows = [];
    let hasMore = false;
    let nextCursor = null;
    const done = transactionDone(tx);
    const request = index.openCursor(range, "prev");
    request.onsuccess = () => {
      const current = request.result;
      if (!current) return;
      const item = current.value;
      if (normalizedKind && normalizedMac && item.kind !== normalizedKind) {
        current.continue();
        return;
      }
      if (rows.length >= pageSize) {
        hasMore = true;
        return;
      }
      rows.push(legacyObservationPageRecord(item));
      nextCursor = { key: current.key, id: current.primaryKey };
      current.continue();
    };
    await done;
    return { rows, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async legacyTaskQueueFileContent(id) {
    if (typeof id !== "string" || !id) throw new TypeError("Для скачивания очереди нужен ID записи");
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readonly");
    const record = await requestResult(tx.objectStore("legacyObservations").get(id));
    await transactionDone(tx);
    if (record?.kind !== "task_file_queue") return null;
    return {
      id: record.id,
      filename: String(record.payload.filename || "queued-file"),
      contentBase64: typeof record.payload.contentBase64 === "string" ? record.payload.contentBase64 : "",
      contentBase64Chars: Number(record.payload.contentBase64Chars) || record.payload.contentBase64?.length || 0,
      contentAvailable: Boolean(record.payload.contentAvailable && typeof record.payload.contentBase64 === "string"),
      taskId: String(record.payload.taskId || ""),
      sourceTaskId: String(record.payload.sourceTaskId || ""),
      contentRetainedLocally: Boolean(record.payload.contentRetainedLocally),
      status: String(record.payload.status || "pending"),
    };
  }

  async legacyScheduledTask(id) {
    if (typeof id !== "string" || !id) throw new TypeError("Для запуска расписания нужен ID записи");
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readonly");
    const record = await requestResult(tx.objectStore("legacyObservations").get(id));
    await transactionDone(tx);
    return record?.kind === "scheduled_tasks" ? legacyObservationPageRecord(record) : null;
  }

  async createLegacyScheduledTask({ name, intervalMinutes, enabled = true } = {}) {
    const taskName = String(name || "").trim();
    const interval = Number(intervalMinutes);
    if (!taskName || taskName.length > 512 || !Number.isSafeInteger(interval) || interval < 1 || typeof enabled !== "boolean") {
      throw new TypeError("Некорректные параметры расписания");
    }
    const taskId = `legacy-task-local-${crypto.randomUUID()}`;
    const id = `legacy-scheduled-local-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const nextRunAt = new Date(Date.now() + interval * 60_000).toISOString();
    const record = {
      id, kind: "scheduled_tasks", sourceTable: "scheduled_tasks", source: "Локальная очередь Next",
      observedAt: now, mac: "", internalDeviceId: "",
      payload: { id: taskId, name: taskName, intervalMinutes: interval, enabled, payload: {}, lastRunAt: "", nextRunAt, createdAt: now },
    };
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readwrite", { durability: "strict" });
    tx.objectStore("legacyObservations").add(record);
    await transactionDone(tx);
    return legacyObservationPageRecord(record);
  }

  async appendLegacyTaskQueueFiles(taskRecordId, files = []) {
    if (typeof taskRecordId !== "string" || !taskRecordId || !Array.isArray(files)) throw new TypeError("Некорректная очередь файлов");
    if (files.length > 500) throw new RangeError("За один раз можно поставить в очередь не более 500 файлов");
    const task = await this.legacyScheduledTask(taskRecordId);
    if (!task) throw new Error("Расписание не найдено");
    let queued = 0;
    const invalid = [];
    for (const file of files) {
      const filename = String(file?.name || "").trim().slice(0, 1024);
      const size = Number(file?.size);
      if (!filename || !Number.isSafeInteger(size) || size < 1 || size > MAX_SOURCE_FILE_BYTES || typeof file?.slice !== "function") {
        invalid.push(String(file?.name || "Без имени"));
        continue;
      }
      const id = `legacy-queue-local-${crypto.randomUUID()}`;
      const localBlobKey = `legacyQueueFile:${id}`;
      const now = new Date().toISOString();
      const record = {
        id, kind: "task_file_queue", sourceTable: "task_file_queue", source: "Локальная очередь Next",
        observedAt: now, mac: "", internalDeviceId: "",
        payload: {
          id, taskId: String(task.payload.id), sourceTaskId: "", filename, status: "pending",
          result: {}, error: "", createdAt: now, contentBase64Chars: 0,
          contentAvailable: false, contentRetainedInSourceDatabase: false,
          contentRetainedLocally: true,
          localBlobKey,
        },
      };
      const db = await this.open();
      const tx = db.transaction(["legacyObservations", "fileHandles"], "readwrite", { durability: "strict" });
      const done = transactionDone(tx);
      tx.objectStore("legacyObservations").add(record);
      if (localBlobKey) tx.objectStore("fileHandles").put({ key: localBlobKey, file, filename, size, taskId: String(task.payload.id), createdAt: now });
      await done;
      queued += 1;
    }
    return { queued, invalid };
  }

  async legacyTaskQueueLocalFile(id) {
    if (typeof id !== "string" || !id) return null;
    const db = await this.open();
    const tx = db.transaction(["legacyObservations", "fileHandles"], "readonly");
    const record = await requestResult(tx.objectStore("legacyObservations").get(id));
    const localBlobKey = record?.kind === "task_file_queue" ? String(record.payload?.localBlobKey || "") : "";
    const local = localBlobKey ? await requestResult(tx.objectStore("fileHandles").get(localBlobKey)) : null;
    await transactionDone(tx);
    return local?.file instanceof Blob ? { id, taskId: String(record.payload.taskId || ""), filename: String(local.filename || record.payload.filename || "queued-file"), blob: local.file } : null;
  }

  async legacyTaskQueuePage(taskId, { after = null, limit = 20 } = {}) {
    if (typeof taskId !== "string" || !taskId) throw new TypeError("Для чтения очереди нужен ID расписания");
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
    const lowerBound = ["task_file_queue", "", ""];
    if (after && (!Array.isArray(after.key) || after.key.length !== 3 || after.key[0] !== "task_file_queue"
      || typeof after.key[1] !== "string" || typeof after.key[2] !== "string")) {
      throw new Error("Некорректный курсор очереди файлов");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readonly");
    const index = tx.objectStore("legacyObservations").index("by_kind_observed");
    const upperBound = ["task_file_queue", "\uffff", "\uffff"];
    const range = after
      ? IDBKeyRange.bound(after.key, upperBound, true)
      : IDBKeyRange.bound(lowerBound, upperBound);
    const rows = [];
    let hasMore = false;
    let nextCursor = null;
    const done = transactionDone(tx);
    const request = index.openCursor(range, "next");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const item = cursor.value;
      if (item.payload?.taskId !== taskId || !["pending", "error", "running"].includes(String(item.payload?.status || "pending"))) {
        cursor.continue();
        return;
      }
      if (rows.length >= pageSize) { hasMore = true; return; }
      rows.push(legacyObservationPageRecord(item));
      nextCursor = { key: cursor.key };
      cursor.continue();
    };
    await done;
    return { rows, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async updateLegacyTaskQueueFile(id, patch = {}) {
    if (typeof id !== "string" || !id || !patch || typeof patch !== "object") throw new TypeError("Некорректное обновление файла очереди");
    const status = String(patch.status || "");
    if (!["pending", "running", "done", "error"].includes(status)) throw new TypeError("Неизвестный статус файла очереди");
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservations");
    const record = await requestResult(store.get(id));
    if (record?.kind !== "task_file_queue") {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      return false;
    }
    record.payload = {
      ...record.payload,
      status,
      ...(patch.startedAt === undefined ? {} : { startedAt: String(patch.startedAt) }),
      ...(patch.finishedAt === undefined ? {} : { finishedAt: String(patch.finishedAt) }),
      ...(patch.error === undefined ? {} : { error: String(patch.error).slice(0, 2000) }),
      ...(patch.result === undefined ? {} : { result: serializable(patch.result) }),
    };
    store.put(record);
    await done;
    return true;
  }

  async legacyTaskQueueSummaries(taskIds = []) {
    if (!Array.isArray(taskIds)) throw new TypeError("Список ID расписаний должен быть массивом");
    const requested = [...new Set(taskIds.map((id) => String(id || "")).filter(Boolean))];
    if (requested.length > 500) throw new RangeError("За один запрос можно получить сводки не более 500 расписаний");
    const summaries = new Map(requested.map((id) => [id, { pending: 0, running: 0, done: 0, error: 0, total: 0 }]));
    if (!requested.length) return summaries;
    const targets = new Set(requested);
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readonly");
    const done = transactionDone(tx);
    const index = tx.objectStore("legacyObservations").index("by_kind_observed");
    const range = IDBKeyRange.bound(["task_file_queue", "", ""], ["task_file_queue", "\uffff", "\uffff"]);
    const request = index.openCursor(range, "next");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const taskId = String(cursor.value.payload?.taskId || "");
      if (targets.has(taskId)) {
        const summary = summaries.get(taskId);
        const status = String(cursor.value.payload?.status || "pending");
        summary.total += 1;
        if (Object.hasOwn(summary, status) && status !== "total") summary[status] += 1;
      }
      cursor.continue();
    };
    await done;
    return summaries;
  }

  async updateLegacyScheduledTaskRun(id, lastRunAt, nextRunAt) {
    if (typeof id !== "string" || !id || !normalizeDate(lastRunAt) || !normalizeDate(nextRunAt)) {
      throw new TypeError("Некорректное время запуска расписания");
    }
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservations");
    const record = await requestResult(store.get(id));
    if (record?.kind !== "scheduled_tasks") {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      return false;
    }
    record.payload = { ...record.payload, lastRunAt, nextRunAt };
    store.put(record);
    await done;
    return true;
  }

  async updateLegacyScheduledTaskEnabled(id, enabled) {
    if (typeof id !== "string" || !id || typeof enabled !== "boolean") throw new TypeError("Некорректное состояние legacy-расписания");
    const db = await this.open();
    const tx = db.transaction("legacyObservations", "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservations");
    const record = await requestResult(store.get(id));
    if (record?.kind !== "scheduled_tasks") {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      return false;
    }
    record.payload = { ...record.payload, enabled };
    store.put(record);
    await done;
    return true;
  }

  async legacyObservationSearchPage(filters = {}, { cursor: after = null, limit = 100 } = {}) {
    const query = legacyObservationFilterSpec(filters);
    if (query.kind && !LEGACY_OBSERVATION_KINDS.includes(query.kind)) throw new Error("Неизвестный тип legacy-наблюдения");
    const range = query.from && query.to ? IDBKeyRange.bound([query.from, ""], [query.to, "\uffff"])
      : query.from ? IDBKeyRange.lowerBound([query.from, ""])
        : query.to ? IDBKeyRange.upperBound([query.to, "\uffff"]) : null;
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const db = await this.open();
    const tx = db.transaction(["legacyObservations", "legacyObservationQueryScratch"], "readwrite");
    const index = tx.objectStore("legacyObservations").index("by_observed_id");
    const scratch = tx.objectStore("legacyObservationQueryScratch");
    const queryId = crypto.randomUUID();
    const metricNames = ["mac", "vendor", "model", "room", "source"];
    const summary = { uniqueMacs: 0, vendors: 0, models: 0, rooms: 0, sources: 0 };
    const summarySeen = new Map();
    let summarySeenChars = 0;
    const touchSummaryKey = (key) => {
      const size = summarySeen.get(key);
      if (size === undefined) return false;
      summarySeen.delete(key);
      summarySeen.set(key, size);
      return true;
    };
    const rememberSummaryKey = (key) => {
      if (key.length > LEGACY_OBSERVATION_SUMMARY_CACHE_MAX_CHARS) return;
      if (summarySeen.has(key)) summarySeen.delete(key);
      else summarySeenChars += key.length;
      summarySeen.set(key, key.length);
      while (summarySeen.size > LEGACY_OBSERVATION_SUMMARY_CACHE_MAX_ENTRIES
        || summarySeenChars > LEGACY_OBSERVATION_SUMMARY_CACHE_MAX_CHARS) {
        const oldestKey = summarySeen.keys().next().value;
        summarySeenChars -= summarySeen.get(oldestKey);
        summarySeen.delete(oldestKey);
      }
    };
    const rows = [];
    const byKind = Object.fromEntries(LEGACY_OBSERVATION_KINDS.map((kind) => [kind, 0]));
    let total = 0;
    let hasMore = false;
    let nextCursor = null;
    const done = transactionDone(tx);
    const request = index.openCursor(range, "prev");
    request.onsuccess = () => {
      const current = request.result;
      if (!current) {
        let waiting = metricNames.length;
        const finishSummary = () => {
          waiting -= 1;
          if (waiting) return;
          const cleanup = scratch.openCursor(IDBKeyRange.bound([queryId, "", ""], [queryId, "\uffff", "\uffff"]));
          cleanup.onsuccess = () => {
            const cursor = cleanup.result;
            if (!cursor) return;
            cursor.delete();
            cursor.continue();
          };
        };
        for (const metric of metricNames) {
          const countRequest = scratch.count(IDBKeyRange.bound([queryId, metric, ""], [queryId, metric, "\uffff"]));
          countRequest.onsuccess = () => {
            const summaryKey = ({ mac: "uniqueMacs", vendor: "vendors", model: "models", room: "rooms", source: "sources" })[metric];
            summary[summaryKey] = Number(countRequest.result || 0);
            finishSummary();
          };
        }
        return;
      }
      const item = current.value;
      if (!matchesLegacyObservation(item, query)) {
        current.continue();
        return;
      }
      total += 1;
      if (byKind[item.kind] !== undefined) byKind[item.kind] += 1;
      const beyondCursor = !after || indexedDB.cmp(current.key, [String(after.observedAt || ""), String(after.id || "")]) < 0;
      if (beyondCursor) {
        if (rows.length < pageSize) {
          rows.push(legacyObservationPageRecord(item));
          nextCursor = { observedAt: String(item.observedAt || ""), id: String(item.id || "") };
        } else hasMore = true;
      }
      const distinctValues = legacyObservationDistinctValues(item);
      let pending = distinctValues.length;
      if (!pending) { current.continue(); return; }
      for (const [metric, value] of distinctValues) {
        const cacheKey = JSON.stringify([metric, value]);
        if (touchSummaryKey(cacheKey)) {
          pending -= 1;
          if (!pending) current.continue();
          continue;
        }
        const add = scratch.add({ queryId, metric, value });
        const settle = () => {
          rememberSummaryKey(cacheKey);
          pending -= 1;
          if (!pending) current.continue();
        };
        add.onerror = (event) => {
          if (add.error?.name !== "ConstraintError") return;
          event.preventDefault();
          event.stopPropagation();
          settle();
        };
        add.onsuccess = settle;
      }
    };
    await done;
    return { rows, total, byKind, summary, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async deleteLegacyObservations(ids = []) {
    if (!Array.isArray(ids)) throw new Error("Список legacy-наблюдений должен быть массивом");
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length > 5_000) throw new Error("За один раз можно удалить не более 5000 наблюдений");
    if (uniqueIds.some((id) => typeof id !== "string" || !id)) throw new Error("Некорректный ID legacy-наблюдения");
    if (!uniqueIds.length) return 0;
    const db = await this.open();
    const tx = db.transaction(["legacyObservations", "legacyVendorModelPrefixCounts", "fileHandles"], "readwrite");
    const done = transactionDone(tx);
    const observations = tx.objectStore("legacyObservations");
    const prefixCounts = tx.objectStore("legacyVendorModelPrefixCounts");
    const fileHandles = tx.objectStore("fileHandles");
    let deleted = 0;
    const taskIds = new Set();
    for (const id of uniqueIds) {
      const item = await requestResult(observations.get(id));
      if (!item) continue;
      if (item.kind === "scheduled_tasks" && item.payload?.id) taskIds.add(String(item.payload.id));
      if (item.kind === "task_file_queue" && item.payload?.localBlobKey) fileHandles.delete(item.payload.localBlobKey);
      for (const row of legacyVendorPrefixRows(item)) await decrementLegacyVendorPrefixCount(prefixCounts, row);
      observations.delete(id);
      deleted += 1;
    }
    await new Promise((resolve) => deleteLegacyTaskQueueRecords(observations, taskIds, fileHandles, (count) => {
      deleted += count;
      resolve();
    }));
    await done;
    return deleted;
  }

  async deleteLegacyObservationsByFilters(filters = {}) {
    const query = legacyObservationFilterSpec(filters);
    if (query.kind && !LEGACY_OBSERVATION_KINDS.includes(query.kind)) throw new Error("Неизвестный тип legacy-наблюдения");
    if (![query.kind, query.mac, query.source, query.vendor, query.model, query.room, query.from, query.to].some(Boolean)) {
      throw new Error("Для удаления задайте хотя бы один фильтр legacy-наблюдений");
    }
    const range = query.from && query.to ? IDBKeyRange.bound([query.from, ""], [query.to, "\uffff"])
      : query.from ? IDBKeyRange.lowerBound([query.from, ""])
        : query.to ? IDBKeyRange.upperBound([query.to, "\uffff"]) : null;
    const db = await this.open();
    const tx = db.transaction(["legacyObservations", "legacyVendorModelPrefixCounts", "fileHandles"], "readwrite");
    const done = transactionDone(tx);
    const observations = tx.objectStore("legacyObservations");
    const prefixCounts = tx.objectStore("legacyVendorModelPrefixCounts");
    const fileHandles = tx.objectStore("fileHandles");
    let deleted = 0;
    const taskIds = new Set();
    const request = observations.index("by_observed_id").openCursor(range, "prev");
    const deletePrefix = (cursor, prefixRows, position = 0) => {
      if (position >= prefixRows.length) {
        if (cursor.value.kind === "scheduled_tasks" && cursor.value.payload?.id) taskIds.add(String(cursor.value.payload.id));
        observations.delete(cursor.primaryKey);
        deleted += 1;
        cursor.continue();
        return;
      }
      const row = prefixRows[position];
      decrementLegacyVendorPrefixCount(prefixCounts, row)
        .then(() => deletePrefix(cursor, prefixRows, position + 1))
        .catch(() => { try { tx.abort(); } catch {} });
    };
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        deleteLegacyTaskQueueRecords(observations, taskIds, fileHandles, (count) => { deleted += count; });
        return;
      }
      if (!matchesLegacyObservation(cursor.value, query)) {
        cursor.continue();
        return;
      }
      deletePrefix(cursor, legacyVendorPrefixRows(cursor.value));
    };
    await done;
    return deleted;
  }

  async historyDateRangeSummary(filters = {}, { queryId = `history-date-summary:${globalThis.crypto.randomUUID()}` } = {}) {
    const id = String(queryId || "");
    if (!id.startsWith("history-date-summary:") || id.length > 160) throw new TypeError("Некорректный ID сводки истории");
    const { from, to, fromTimeMs, toTimeMs } = historyTimestampBounds(filters);
    const range = from && to ? IDBKeyRange.bound(from, to) : from ? IDBKeyRange.lowerBound(from) : to ? IDBKeyRange.upperBound(to) : null;
    const db = await this.open();
    const tx = db.transaction(["history", "legacyObservationQueryScratch"], "readwrite");
    const done = transactionDone(tx);
    const scratch = tx.objectStore("legacyObservationQueryScratch");
    const scan = tx.objectStore("history").index("by_timestamp").openCursor(range, "next");
    scan.onsuccess = () => {
      const cursor = scan.result;
      if (!cursor) return;
      const event = cursor.value || {};
      const timestamp = String(cursor.key || "");
      if (!historyTimestampMatches(timestamp, { fromTimeMs, toTimeMs })) {
        cursor.continue();
        return;
      }
      const observedDate = new Date(timestamp);
      const date = Number.isFinite(observedDate.getTime())
        ? `${observedDate.getFullYear()}-${String(observedDate.getMonth() + 1).padStart(2, "0")}-${String(observedDate.getDate()).padStart(2, "0")}`
        : timestamp.slice(0, 10);
      const oldValue = String(event.oldValue ?? event.before ?? "").trim();
      const newValue = String(event.newValue ?? event.after ?? "").trim();
      const type = normalizeChangeType(event.type);
      const added = type === "added" || (["—", "–", "-"].includes(oldValue) && Boolean(newValue) && !["—", "–", "-"].includes(newValue));
      const removed = type === "absent" || (["—", "–", "-"].includes(newValue) && Boolean(oldValue) && !["—", "–", "-"].includes(oldValue));
      const dayRequest = scratch.get([id, "date", date]);
      dayRequest.onsuccess = () => {
        const row = dayRequest.result || { queryId: id, metric: "date", value: date, count: 0, rankCount: 0, data: { added: 0, removed: 0, modified: 0 } };
        row.count += 1;
        row.data ||= { added: 0, removed: 0, modified: 0 };
        row.data[added ? "added" : removed ? "removed" : "modified"] += 1;
        scratch.put(row);
        cursor.continue();
      };
      dayRequest.onerror = () => { try { tx.abort(); } catch {} };
      const mac = normalizeMac(event.mac);
      if (!mac) return;
      const macRequest = scratch.get([id, "mac", mac]);
      macRequest.onsuccess = () => {
        const row = macRequest.result || { queryId: id, metric: "mac", value: mac, count: 0, rankCount: 0, data: {} };
        row.count += 1;
        row.data ||= {};
        if (!row.data.firstTimestamp || timestamp < row.data.firstTimestamp) row.data.firstTimestamp = timestamp;
        if (!row.data.lastTimestamp || timestamp > row.data.lastTimestamp) row.data.lastTimestamp = timestamp;
        scratch.put(row);
      };
      macRequest.onerror = () => { try { tx.abort(); } catch {} };
    };
    await done;
    return id;
  }

  async historyDateSummaryPage(queryId, { after = null, limit = 100 } = {}) {
    const id = String(queryId || "");
    if (!id.startsWith("history-date-summary:")) throw new TypeError("Некорректный ID сводки истории");
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const db = await this.open();
    const tx = db.transaction("legacyObservationQueryScratch", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("legacyObservationQueryScratch");
    const lower = [id, "date", ""];
    const upper = [id, "date", "\uffff"];
    const range = after ? IDBKeyRange.bound([id, "date", String(after)], upper, true, false) : IDBKeyRange.bound(lower, upper);
    const rows = [];
    let hasMore = false;
    const request = store.openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (rows.length >= pageSize) { hasMore = true; return; }
      rows.push({ date: cursor.value.value, total: Number(cursor.value.count || 0), ...cursor.value.data });
      cursor.continue();
    };
    await done;
    return { rows, hasMore, nextCursor: hasMore ? rows.at(-1)?.date || null : null };
  }

  async historyDateRangePage(filters = {}, { cursor: after = null, limit = 500 } = {}) {
    const pageSize = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 500)));
    const { from, to, fromTimeMs, toTimeMs } = historyTimestampBounds(filters);
    const cursorTimestamp = after?.timestamp ? String(after.timestamp) : "";
    const lower = from && cursorTimestamp ? (from > cursorTimestamp ? from : cursorTimestamp) : from || cursorTimestamp;
    const range = lower && to ? IDBKeyRange.bound(lower, to) : lower ? IDBKeyRange.lowerBound(lower) : to ? IDBKeyRange.upperBound(to) : null;
    const db = await this.open();
    const tx = db.transaction("history", "readonly");
    const done = transactionDone(tx);
    const index = tx.objectStore("history").index("by_timestamp");
    const rows = [];
    let hasMore = false;
    let nextCursor = null;
    const request = index.openCursor(range, "next");
    request.onsuccess = () => {
      const current = request.result;
      if (!current) return;
      const timestamp = String(current.key || "");
      if (after && timestamp === String(after.timestamp || "") && indexedDB.cmp(current.primaryKey, after.id) <= 0) {
        current.continue();
        return;
      }
      if (!historyTimestampMatches(timestamp, { fromTimeMs, toTimeMs })) {
        current.continue();
        return;
      }
      if (rows.length >= pageSize) { hasMore = true; return; }
      rows.push(current.value);
      nextCursor = { timestamp, id: current.primaryKey };
      current.continue();
    };
    await done;
    return { rows, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async #forEachArchivedAnalyticsHistory(sources, criteria, visit, { includeDevice = true } = {}) {
    const archiveIds = new Set([...sources.values()].map(({ archiveId }) => archiveId));
    for (const archiveId of archiveIds) {
      const inventory = new Map();
      for await (const page of this.#localArchivePages(archiveId, "history")) {
        for (const { value: event } of page) {
          const source = sources.get(event?.snapshotId);
          if (source?.archiveId !== archiveId || event.id == null) continue;
          const timestamp = event.timestamp || event.createdAt || source.metadata.createdAt;
          const row = { ...event, timestamp, archived: true };
          if (!criteria.matchesBase(row)) continue;
          let device = null;
          if (event.deviceId != null && (includeDevice || criteria.needsDevice(row))) {
            const id = String(event.deviceId);
            if (!inventory.has(id)) {
              if (inventory.size >= 128) inventory.delete(inventory.keys().next().value);
              inventory.set(id, await this.#localArchiveRecord(archiveId, "inventory", id) || null);
            }
            device = inventory.get(id);
          }
          if (criteria.matches(row, device)) {
            const result = visit({ ...row, device });
            if (result) await result;
          }
        }
      }
    }
  }

  async historyChangeCategoryCounts(filters = {}, { scope = null } = {}) {
    const criteria = historySearchCriteria({ ...filters, type: "", severity: "" });
    const { range, matches, needsDevice } = criteria;
    const db = await this.open();
    const tx = db.transaction(["history", "inventory"], "readonly");
    const index = tx.objectStore("history").index("by_timestamp");
    const inventory = tx.objectStore("inventory");
    const counts = { all: 0, critical: 0, added: 0, absent: 0, modified: 0 };
    const done = transactionDone(tx);
    const request = index.openCursor(range, "next");
    const addEvent = (event) => {
      counts.all += 1;
      const type = normalizeChangeType(event.type);
      if (isCriticalHistoryChange(type, event.field || event.label || event.fieldLabel, event.oldValue ?? event.before, event.newValue ?? event.after)) {
        counts.critical += 1;
      }
      if (type === "added" || type === "absent" || type === "modified") counts[type] += 1;
    };
    const countEvent = (event, device) => {
      if (matches(event, device)) addEvent(event);
    };
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const event = cursor.value;
      if (scope?.hidden.has(event.snapshotId) || scope?.sources.has(event.snapshotId)) {
        cursor.continue();
        return;
      }
      if (!needsDevice(event) || event.deviceId === undefined || event.deviceId === null) {
        countEvent(event, null);
        cursor.continue();
        return;
      }
      const deviceRequest = inventory.get(String(event.deviceId));
      deviceRequest.onsuccess = () => {
        countEvent(event, deviceRequest.result || null);
        cursor.continue();
      };
    };
    await done;
    if (scope?.sources.size) await this.#forEachArchivedAnalyticsHistory(scope.sources, criteria, addEvent, { includeDevice: false });
    return counts;
  }

  async historySearchPage(filters = {}, { cursor: after = null, limit = 100, scope = null } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const criteria = historySearchCriteria(filters);
    const { range, matchesBase, matches, needsDevice } = criteria;
    const db = await this.open();
    const tx = db.transaction(["history", "inventory"], "readonly");
    const index = tx.objectStore("history").index("by_timestamp");
    const inventory = tx.objectStore("inventory");
    const rows = [];
    let total = 0;
    let hasMore = false;
    let nextCursor = null;
    const done = transactionDone(tx);
    const cursorRequest = index.openCursor(range, "next");
    const collect = (current, event, device = null) => {
      const matchesEvent = matches(event, device);
      if (matchesEvent) total += 1;
      const timestamp = String(current.key || "");
      const primaryKey = current.primaryKey;
      let afterCursor = false;
      if (after) {
        const cursorTimestamp = String(after.timestamp || "");
        const timestampOrder = timestamp < cursorTimestamp ? -1 : timestamp > cursorTimestamp ? 1 : 0;
        const primaryOrder = timestampOrder === 0 ? indexedDB.cmp(primaryKey, after.id) : 1;
        afterCursor = timestampOrder < 0 || (timestampOrder === 0 && primaryOrder <= 0);
      }
      if (matchesEvent && !afterCursor) {
        if (rows.length < pageSize) {
          const rowIndex = rows.push({ ...event, device }) - 1;
          if (!device && event.deviceId !== undefined && event.deviceId !== null) {
            const inventoryRequest = inventory.get(String(event.deviceId));
            inventoryRequest.onsuccess = () => { rows[rowIndex].device = inventoryRequest.result || null; };
          }
          nextCursor = { timestamp, id: primaryKey };
        } else hasMore = true;
      }
    };
    cursorRequest.onsuccess = () => {
      const current = cursorRequest.result;
      if (!current) return;
      const event = current.value;
      if (scope?.hidden.has(event.snapshotId) || scope?.sources.has(event.snapshotId) || !matchesBase(event)) {
        current.continue();
        return;
      }
      if (needsDevice(event)) {
        if (event.deviceId === undefined || event.deviceId === null) {
          collect(current, event);
          current.continue();
          return;
        }
        const inventoryRequest = inventory.get(String(event.deviceId));
        inventoryRequest.onsuccess = () => {
          collect(current, event, inventoryRequest.result || null);
          current.continue();
        };
        return;
      }
      collect(current, event);
      current.continue();
    };
    await done;
    if (scope?.sources.size) {
      const archiveKey = (row) => row.archived ? String(row.snapshotId) : "";
      const order = (a, b) => (
        a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1
          : globalThis.indexedDB.cmp(a.id, b.id) || globalThis.indexedDB.cmp(archiveKey(a), archiveKey(b))
      );
      await this.#forEachArchivedAnalyticsHistory(scope.sources, criteria, (event) => {
        total += 1;
        if (after && order(event, after) <= 0) return;
        const index = rows.findIndex((row) => order(event, row) < 0);
        if (index >= 0) rows.splice(index, 0, event);
        else if (rows.length < pageSize) rows.push(event);
        else { hasMore = true; return; }
        if (rows.length > pageSize) {
          rows.pop();
          hasMore = true;
        }
      });
      const last = rows.at(-1);
      nextCursor = last ? { timestamp: last.timestamp, id: last.id, archived: last.archived, snapshotId: last.snapshotId } : null;
    }
    return { rows, total, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async forEachHistorySearch(filters = {}, visit = () => {}) {
    if (typeof visit !== "function") throw new TypeError("Обработчик истории должен быть функцией");
    const { range, matchesBase, matches, needsDevice } = historySearchCriteria(filters);
    const db = await this.open();
    const tx = db.transaction(["history", "inventory"], "readonly");
    const index = tx.objectStore("history").index("by_timestamp");
    const inventory = tx.objectStore("inventory");
    const done = transactionDone(tx);
    let matched = 0;
    try {
      await new Promise((resolve, reject) => {
        let settled = false;
        const fail = (error) => {
          if (settled) return;
          settled = true;
          try { tx.abort(); } catch {}
          reject(error || new Error("Не удалось прочитать журнал истории"));
        };
        const finish = () => { if (!settled) { settled = true; resolve(); } };
        const cursorRequest = index.openCursor(range, "next");
        cursorRequest.onerror = () => fail(cursorRequest.error);
        cursorRequest.onsuccess = () => {
          const current = cursorRequest.result;
          if (!current) { finish(); return; }
          const event = current.value;
          const consume = (device = null) => {
            if (matches(event, device)) {
              try {
                const result = visit({ ...event, device });
                if (result && typeof result.then === "function") throw new TypeError("Обработчик потоковой истории должен быть синхронным");
                matched += 1;
              } catch (error) { fail(error); return; }
            }
            try { current.continue(); } catch (error) { fail(error); }
          };
          if (!matchesBase(event)) { current.continue(); return; }
          if (!needsDevice(event) || event.deviceId === undefined || event.deviceId === null) {
            consume();
            return;
          }
          const inventoryRequest = inventory.get(String(event.deviceId));
          inventoryRequest.onerror = () => fail(inventoryRequest.error);
          inventoryRequest.onsuccess = () => consume(inventoryRequest.result || null);
        };
      });
      await done;
      return matched;
    } catch (error) {
      await done.catch(() => {});
      throw error;
    }
  }

  async *iterateSnapshotHistoryEvents(snapshotId, { pageSize = 250 } = {}) {
    const id = String(snapshotId || "").trim();
    if (!id || id.length > 200) throw new TypeError("Для чтения истории нужен корректный ID Final");
    const size = Math.max(1, Math.min(500, Math.floor(Number(pageSize) || 250)));
    const db = await this.open();
    const highWaterTx = db.transaction("history", "readonly");
    const highWaterDone = transactionDone(highWaterTx);
    const highWaterCursor = await requestResult(highWaterTx.objectStore("history").openKeyCursor(null, "prev"));
    await highWaterDone;
    if (!highWaterCursor) return;
    const highWaterId = highWaterCursor.primaryKey;
    let afterId = null;

    while (afterId === null || globalThis.indexedDB.cmp(afterId, highWaterId) < 0) {
      const range = afterId === null
        ? globalThis.IDBKeyRange.upperBound(highWaterId)
        : globalThis.IDBKeyRange.bound(afterId, highWaterId, true, false);
      const tx = db.transaction("history", "readonly");
      const done = transactionDone(tx);
      const rows = [];
      let hasMore = false;
      let nextAfterId = afterId;
      const request = tx.objectStore("history").openCursor(range, "next");
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (cursor.value?.snapshotId === id) {
          if (rows.length >= size) {
            hasMore = true;
            return;
          }
          rows.push(cursor.value);
          nextAfterId = cursor.primaryKey;
        }
        cursor.continue();
      };
      await done;
      if (!rows.length) return;
      afterId = nextAfterId;
      yield rows;
      if (!hasMore) return;
    }
  }

  async forEachMacHistoryPage(mac, visit = () => {}, { scope = null } = {}) {
    const macKey = normalizeMac(mac);
    if (!macKey) throw new Error("Для хронологии требуется корректный MAC-адрес");
    const accept = (event) => !scope?.hidden.has(event.snapshotId) && !scope?.sources.has(event.snapshotId);
    const db = await this.open();
    const inventoryTx = db.transaction("inventory", "readonly");
    const inventoryDone = transactionDone(inventoryTx);
    const inventoryStore = inventoryTx.objectStore("inventory");
    const deviceIds = new Set();
    for (const index of [inventoryStore.index("by_mac"), inventoryStore.index("by_alternate_mac_normalized")]) {
      const matchRequest = index.openCursor(IDBKeyRange.only(macKey));
      matchRequest.onsuccess = () => {
        const cursor = matchRequest.result;
        if (!cursor) return;
        if (cursor.value?.id !== undefined && cursor.value?.id !== null) deviceIds.add(String(cursor.value.id));
        cursor.continue();
      };
    }
    await inventoryDone;

    let total = 0;
    const highWaterTx = db.transaction("history", "readonly");
    const highWaterDone = transactionDone(highWaterTx);
    const highWater = await requestResult(highWaterTx.objectStore("history").openKeyCursor(null, "prev"));
    await highWaterDone;
    if (highWater) {
      const highWaterId = highWater.primaryKey;
      const historyRange = IDBKeyRange.bound([macKey, ""], [macKey, "\uffff"]);
      let seek = null;
      let hasMore = true;
      while (hasMore) {
        const historyTx = db.transaction("history", "readonly");
        const historyDone = transactionDone(historyTx);
        const page = [];
        let nextSeek = seek;
        let seekPending = Boolean(seek);
        let skipSeekTuple = null;
        hasMore = false;
        const historyRequest = historyTx.objectStore("history").index("by_mac_timestamp").openCursor(historyRange);
        historyRequest.onsuccess = () => {
          const cursor = historyRequest.result;
          if (!cursor) return;
          if (seekPending) {
            seekPending = false;
            skipSeekTuple = seek;
            cursor.continuePrimaryKey(seek.key, seek.id);
            return;
          }
          if (skipSeekTuple) {
            const sameKey = globalThis.indexedDB.cmp(cursor.key, skipSeekTuple.key) === 0;
            const sameId = sameKey && globalThis.indexedDB.cmp(cursor.primaryKey, skipSeekTuple.id) === 0;
            skipSeekTuple = null;
            if (sameId) {
              cursor.continue();
              return;
            }
          }
          if (globalThis.indexedDB.cmp(cursor.primaryKey, highWaterId) > 0) {
            cursor.continue();
            return;
          }
          if (!accept(cursor.value)) {
            cursor.continue();
            return;
          }
          if (page.length >= 500) {
            hasMore = true;
            return;
          }
          page.push(cursor.value);
          nextSeek = { key: cursor.key, id: cursor.primaryKey };
          cursor.continue();
        };
        await historyDone;
        if (page.length) {
          total += page.length;
          await visit(page);
        }
        if (!hasMore) break;
        const seekAdvanced = !seek || (nextSeek && (
          globalThis.indexedDB.cmp(nextSeek.key, seek.key) > 0
          || (globalThis.indexedDB.cmp(nextSeek.key, seek.key) === 0
            && globalThis.indexedDB.cmp(nextSeek.id, seek.id) > 0)
        ));
        if (!nextSeek || !seekAdvanced) {
          throw new Error("Курсор MAC History не продвинулся");
        }
        seek = nextSeek;
      }
    }

    for (const deviceId of deviceIds) {
      let cursor = null;
      do {
        const result = await this.historyPage(deviceId, { cursor, limit: 500 });
        const relatedEvents = result.rows.filter((event) => accept(event) && normalizeMac(event.mac) !== macKey);
        if (relatedEvents.length) {
          total += relatedEvents.length;
          await visit(relatedEvents);
        }
        cursor = result.nextCursor;
        if (!result.hasMore) break;
      } while (cursor);
    }
    if (scope?.sources.size) {
      // The regular MAC index resolves aliases through Inventory. Archive-only
      // snapshots use the catalogue owner's copy of the same Inventory row.
      const criteria = historySearchCriteria({ mac: macKey });
      let pending = [];
      await this.#forEachArchivedAnalyticsHistory(scope.sources, criteria, (event) => {
        pending.push(event);
        total += 1;
        if (pending.length < 128) return;
        const page = pending;
        pending = [];
        return visit(page);
      }, { includeDevice: false });
      if (pending.length) await visit(pending);
    }
    return total;
  }

  async deleteHistoryEvents(ids = []) {
    if (!Array.isArray(ids)) throw new Error("Список событий для удаления должен быть массивом");
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length > 5_000) throw new Error("За один раз можно удалить не более 5000 событий");
    if (uniqueIds.some((id) => !(typeof id === "string" && id) && !(Number.isSafeInteger(id) && id > 0))) {
      throw new Error("Некорректный ID события истории");
    }
    if (!uniqueIds.length) return 0;
    const db = await this.open();
    const tx = db.transaction("history", "readwrite");
    const store = tx.objectStore("history");
    let deleted = 0;
    for (const id of uniqueIds) {
      const request = store.getKey(id);
      request.onsuccess = () => {
        if (request.result === undefined) return;
        store.delete(id);
        deleted += 1;
      };
    }
    await transactionDone(tx);
    return deleted;
  }

  async deleteHistoryEventsByFilters(filters = {}) {
    const { range, matchesBase, matches, needsDevice } = historySearchCriteria(filters);
    const db = await this.open();
    const tx = db.transaction(["history", "inventory"], "readwrite");
    const done = transactionDone(tx);
    const history = tx.objectStore("history");
    const inventory = tx.objectStore("inventory");
    const request = history.index("by_timestamp").openCursor(range, "next");
    let deleted = 0;
    const continueCursor = (cursor, device = null) => {
      if (matches(cursor.value, device)) {
        cursor.delete();
        deleted += 1;
      }
      cursor.continue();
    };
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const event = cursor.value;
      if (!matchesBase(event)) {
        cursor.continue();
        return;
      }
      if (!needsDevice(event) || event.deviceId === undefined || event.deviceId === null) {
        continueCursor(cursor);
        return;
      }
      const deviceRequest = inventory.get(String(event.deviceId));
      deviceRequest.onsuccess = () => continueCursor(cursor, deviceRequest.result || null);
    };
    await done;
    return deleted;
  }

  async deleteDeviceHistoryEvents(deviceId) {
    if (deviceId === undefined || deviceId === null || String(deviceId) === "") {
      throw new Error("Для удаления истории требуется ID устройства");
    }
    const db = await this.open();
    const tx = db.transaction("history", "readwrite");
    const done = transactionDone(tx);
    const index = tx.objectStore("history").index("by_device");
    const request = index.openCursor(IDBKeyRange.only(String(deviceId)));
    let deleted = 0;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      deleted += 1;
      cursor.continue();
    };
    await done;
    return deleted;
  }

  async forEachSwitchAddressEvidence(visit) {
    const db = await this.open();
    const tx = db.transaction("switchAddressEvidence", "readonly");
    const done = transactionDone(tx);
    const request = tx.objectStore("switchAddressEvidence").openCursor();
    let callbackError = null;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      try {
        visit(cursor.value);
        cursor.continue();
      } catch (error) {
        callbackError = error;
        try { tx.abort(); } catch {}
      }
    };
    try { await done; } catch (error) { throw callbackError || error; }
  }

  async forEachSwitchAddressEvidenceForIps(ips = [], visit = () => {}) {
    const keys = [...new Set(ips.map(normalizeIp).filter(Boolean))];
    if (!keys.length) return;
    const db = await this.open();
    for (let offset = 0; offset < keys.length; offset += INDEXED_DB_KEY_READ_BATCH_SIZE) {
      const tx = db.transaction("switchAddressEvidence", "readonly");
      const done = transactionDone(tx);
      const index = tx.objectStore("switchAddressEvidence").index("by_switch");
      let callbackError = null;
      for (const ip of keys.slice(offset, offset + INDEXED_DB_KEY_READ_BATCH_SIZE)) {
        const request = index.openCursor(IDBKeyRange.only(ip));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor || callbackError) return;
          try {
            visit(cursor.value);
            cursor.continue();
          } catch (error) {
            callbackError = error;
            try { tx.abort(); } catch {}
          }
        };
      }
      try { await done; } catch (error) { throw callbackError || error; }
    }
  }

  async switchAddressEvidenceIpsPage(offset = 0, limit = 100, candidateIps = null) {
    const pageOffset = Math.max(0, Math.floor(Number(offset) || 0));
    const pageLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const candidates = candidateIps == null ? null : new Set([...candidateIps].map(normalizeIp).filter(Boolean));
    if (candidates && !candidates.size) return { ips: [], offset: pageOffset, limit: pageLimit, total: 0 };
    const db = await this.open();
    const tx = db.transaction("switchAddressEvidence", "readonly");
    const done = transactionDone(tx);
    const request = tx.objectStore("switchAddressEvidence").index("by_switch").openKeyCursor(null, "nextunique");
    const ips = [];
    let total = 0;
    let cursorError = null;
    await new Promise((resolve) => {
      request.onerror = () => {
        cursorError = request.error || new Error("Не удалось прочитать список IP коммутаторов");
        try { tx.abort(); } catch {}
        resolve();
      };
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(); return; }
        if (!candidates || candidates.has(cursor.key)) {
          if (total >= pageOffset && ips.length < pageLimit) ips.push(cursor.key);
          total += 1;
        }
        cursor.continue();
      };
    });
    try { await done; } catch (error) { throw cursorError || error; }
    if (cursorError) throw cursorError;
    return { ips, offset: pageOffset, limit: pageLimit, total };
  }

  async smartroomRoomMappingsForIds(ids = []) {
    const records = [];
    for await (const page of this.smartroomRoomMappingPagesForIds(ids)) records.push(...page);
    return records;
  }

  async *smartroomRoomMappingPagesForIds(ids = [], { signal } = {}) {
    const keys = [...new Set(ids.map(keyText).filter(Boolean))];
    if (!keys.length) return;
    const db = await this.open();
    for (let offset = 0; offset < keys.length; offset += INDEXED_DB_KEY_READ_BATCH_SIZE) {
      if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError");
      const batch = keys.slice(offset, offset + INDEXED_DB_KEY_READ_BATCH_SIZE);
      const tx = db.transaction("smartroomRoomMappings", "readonly");
      const done = transactionDone(tx);
      const store = tx.objectStore("smartroomRoomMappings");
      const abort = () => { try { tx.abort(); } catch {} };
      signal?.addEventListener("abort", abort, { once: true });
      try {
        const records = (await Promise.all(batch.map((key) => requestResult(store.get(key))))).filter(Boolean);
        if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError");
        await done;
        if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError");
        if (records.length) yield records;
      } catch (error) {
        await done.catch(() => {});
        throw signal?.aborted
          ? signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError")
          : error;
      } finally {
        signal?.removeEventListener("abort", abort);
      }
    }
  }

  async legacySmartroomRoomMappingsForIds(ids = []) {
    const records = [];
    await this.visitLegacySmartroomRoomMappingsForIds(ids, (record) => records.push(record));
    return records;
  }

  async visitLegacySmartroomRoomMappingsForIds(ids = [], visit, { signal } = {}) {
    if (typeof visit !== "function") throw new TypeError("Требуется обработчик записи Smartroom-маппинга");
    const keys = [...new Set(ids.map(keyText).filter(Boolean))];
    if (!keys.length) return 0;
    const db = await this.open();
    let recordsVisited = 0;
    for (let offset = 0; offset < keys.length; offset += INDEXED_DB_KEY_READ_BATCH_SIZE) {
      if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError");
      const batch = keys.slice(offset, offset + INDEXED_DB_KEY_READ_BATCH_SIZE);
      const tx = db.transaction("legacySmartroomRoomMappings", "readonly");
      const done = transactionDone(tx);
      const index = tx.objectStore("legacySmartroomRoomMappings").index("by_smartroom_id");
      const abort = () => { try { tx.abort(); } catch {} };
      signal?.addEventListener("abort", abort, { once: true });
      try {
        for (const key of batch) await new Promise((resolve, reject) => {
          const request = index.openCursor(IDBKeyRange.bound([key, ""], [key, "\uffff"]));
          request.onerror = () => reject(signal?.aborted
            ? signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError")
            : request.error || new Error("Не удалось найти legacy Smartroom-маппинг"));
          request.onsuccess = () => {
            if (signal?.aborted) {
              try { tx.abort(); } catch {}
              reject(signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError"));
              return;
            }
            const cursor = request.result;
            if (!cursor) { resolve(); return; }
            try {
              const result = visit(cursor.value);
              if (result && typeof result.then === "function") throw new TypeError("Обработчик Smartroom-маппинга должен завершаться синхронно");
              recordsVisited += 1;
              if (signal?.aborted) {
                try { tx.abort(); } catch {}
                reject(signal.reason instanceof Error ? signal.reason : new DOMException("Операция отменена", "AbortError"));
                return;
              }
            } catch (error) {
              try { tx.abort(); } catch {}
              reject(error);
              return;
            }
            cursor.continue();
          };
        });
        await done;
      } catch (error) {
        await done.catch(() => {});
        throw error;
      } finally {
        signal?.removeEventListener("abort", abort);
      }
    }
    return recordsVisited;
  }

  async ipAddressMappings() {
    return normalizeIpMappings(await this.getSetting("ipAddressMappings", []));
  }

  async clearSwitchAddressMappings() {
    const db = await this.open();
    const tx = db.transaction(["settings", "switchAddressEvidence", "analyticsCache"], "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const settings = tx.objectStore("settings");
    const posted = settings.get("switchAddressResetAt");
    posted.onsuccess = () => {
      settings.put({ key: "switchAddressResetAt", value: Math.max(Date.now(), Number(posted.result?.value || 0) + 1) });
      settings.put({ key: "ipAddressMappings", value: [] });
    };
    tx.objectStore("switchAddressEvidence").clear();
    tx.objectStore("analyticsCache").clear();
    await done;
  }

  async saveIpAddressMappings(records) {
    const normalized = normalizeIpMappings(records);
    await this.setSetting("ipAddressMappings", normalized);
    return normalized;
  }

  async mergeIpAddressMappings(records, { overwriteExisting = true, expectedAddressReset = null } = {}) {
    const incomingAccumulator = createIpMappingAccumulator();
    for await (const record of records || []) incomingAccumulator.accept(record);
    const incoming = incomingAccumulator.finishMap();
    if (!incoming.size) return this.ipAddressMappings();
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    try {
      const settings = tx.objectStore("settings");
      if (expectedAddressReset !== null) {
        const current = await requestResult(settings.get("switchAddressResetAt"));
        if ((current?.value ?? 0) !== expectedAddressReset) throw new Error("Сопоставления были сброшены во время автоопределения.");
      }
      const stored = await requestResult(settings.get("ipAddressMappings"));
      const byIp = new Map(normalizeIpMappings(stored?.value || []).map((item) => [item.switchIp, item]));
      for (const [switchIp, item] of incoming) {
        if (overwriteExisting || !byIp.has(switchIp)) byIp.set(switchIp, item);
      }
      const merged = [...byIp.values()];
      settings.put({ key: "ipAddressMappings", value: serializable(merged) });
      await done;
      return merged;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async deleteIpAddressMapping(switchIp) {
    const targetIp = normalizeIp(switchIp);
    if (!targetIp) throw new TypeError("Укажите корректный IP коммутатора");
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    try {
      const settings = tx.objectStore("settings");
      const stored = await requestResult(settings.get("ipAddressMappings"));
      const mappings = normalizeIpMappings(stored?.value || []).filter((item) => item.switchIp !== targetIp);
      settings.put({ key: "ipAddressMappings", value: serializable(mappings) });
      await done;
      return mappings;
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async applyIpAddressMappingsToActiveSnapshot() {
    const db = await this.open();
    const tx = db.transaction(["settings", "snapshots", "snapshotChunks", "inventory", "analyticsCache", "finalAnalyticsMetadata"], "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const settings = tx.objectStore("settings");
    const snapshots = tx.objectStore("snapshots");
    const chunks = tx.objectStore("snapshotChunks");
    const inventory = tx.objectStore("inventory");
    const analyticsCache = tx.objectStore("analyticsCache");
    const finalAnalyticsMetadata = tx.objectStore("finalAnalyticsMetadata");
    const [active, mappingsSetting] = await Promise.all([
      requestResult(settings.get("activeSnapshotId")),
      requestResult(settings.get("ipAddressMappings")),
    ]);
    const snapshotId = active?.value || "";
    const rules = new Map(normalizeIpMappings(mappingsSetting?.value || []).map((item) => [item.switchIp, item]));
    if (!snapshotId) {
      tx.abort();
      try { await done; } catch {}
      throw new Error("Нет активного Final");
    }
    const metadata = await requestResult(snapshots.get(snapshotId));
    if (!metadata) {
      tx.abort();
      try { await done; } catch {}
      throw new Error("Активный Final не найден");
    }
    let filled = 0;
    let chunkCount = 0;
    let deviceCount = 0;
    const range = IDBKeyRange.bound([snapshotId, 0], [snapshotId, Number.MAX_SAFE_INTEGER]);
    try {
      await new Promise((resolve, reject) => {
      const request = chunks.openCursor(range);
      request.onerror = () => reject(request.error || new Error("Не удалось прочитать блоки Final"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          if (chunkCount !== metadata.chunkCount || deviceCount !== metadata.deviceCount) {
            reject(snapshotIntegrityError("Final повреждён: число блоков или устройств не совпадает с метаданными"));
            return;
          }
          if (filled) {
            metadata.dataRevision = Number(metadata.dataRevision || 0) + 1;
            snapshots.put(metadata);
            analyticsCache.clear();
            finalAnalyticsMetadata.delete(snapshotId);
          }
          resolve();
          return;
        }
        const chunk = cursor.value;
        chunkCount += 1;
        deviceCount += chunk.devices.length;
        let index = 0;
        let chunkFilled = false;
        const next = () => {
          while (index < chunk.devices.length) {
            const device = chunk.devices[index++];
            if (!applyIpMapping(device, rules)) continue;
            filled += 1;
            chunkFilled = true;
            const inventoryRequest = inventory.get(device.id);
            inventoryRequest.onerror = () => reject(inventoryRequest.error || new Error("Не удалось обновить Inventory"));
            inventoryRequest.onsuccess = () => {
              const record = inventoryRequest.result;
              if (record && !text(record.address)) {
                record.address = device.address;
                record.fieldSources = { ...(record.fieldSources || {}), address: device.fieldSources.address };
                inventory.put(setInventoryAlternateMacKeys(record));
              }
              next();
            };
            return;
          }
          if (chunkFilled) cursor.update(chunk);
          cursor.continue();
        };
        next();
      };
      });
    } catch (error) {
      try { tx.abort(); } catch {}
      try { await done; } catch {}
      throw error;
    }
    await done;
    if (filled) await this.#deleteStaleFinalAnalyticsGenerations(snapshotId, "").catch(() => {});
    return { snapshotId, filled };
  }

  async getSetting(key, fallback = null) {
    const db = await this.open();
    const tx = db.transaction("settings", "readonly");
    const record = await requestResult(tx.objectStore("settings").get(key));
    await transactionDone(tx);
    return record?.value ?? fallback;
  }

  async legacyAutosavePage({ limit = 50, after = null } = {}) {
    const boundedLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const cursorKey = after === null || after === undefined || after === "" ? null : String(after);
    if (cursorKey && (!/^legacyAutosave:[^\u0000-\u001f]{1,160}$/u.test(cursorKey))) {
      throw new TypeError("Некорректный курсор автосохранений");
    }
    const db = await this.open();
    const tx = db.transaction("settings", "readonly");
    const done = transactionDone(tx);
    const range = cursorKey
      ? globalThis.IDBKeyRange.bound(cursorKey, `legacyAutosave:\uffff`, true, false)
      : globalThis.IDBKeyRange.bound("legacyAutosave:", `legacyAutosave:\uffff`);
    const rows = [];
    let hasMore = false;
    await new Promise((resolve, reject) => {
      const request = tx.objectStore("settings").openCursor(range);
      request.onerror = () => reject(request.error || new Error("Не удалось прочитать перенесённые автосохранения"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(); return; }
        if (rows.length >= boundedLimit) { hasMore = true; resolve(); return; }
        const record = cursor.value;
        const value = record?.value && typeof record.value === "object" ? record.value : {};
        rows.push({
          key: String(record?.key || "").slice(0, 180),
          value: {
            snapshotId: String(value.snapshotId || "").slice(0, 200),
            updatedAt: String(value.updatedAt || "").slice(0, 80),
            reason: String(value.reason || "").slice(0, 120),
          },
        });
        cursor.continue();
      };
    });
    await done;
    return { rows, hasMore, nextCursor: hasMore ? rows.at(-1)?.key || null : null };
  }

  async legacyAutosaveState(key, { maxBytes = 1024 * 1024 } = {}) {
    const normalizedKey = String(key || "");
    if (!/^legacyAutosave:[^\u0000-\u001f]{1,160}$/u.test(normalizedKey)) throw new TypeError("Некорректный слот автосохранения");
    const boundedMaxBytes = Math.max(1, Math.min(1024 * 1024, Math.floor(Number(maxBytes) || 1024 * 1024)));
    const db = await this.open();
    const tx = db.transaction("settings", "readonly");
    const record = await requestResult(tx.objectStore("settings").get(normalizedKey));
    await transactionDone(tx);
    const value = record?.value;
    const state = typeof value?.state === "string" ? value.state : "";
    if (!state) throw new Error("Автосохранение не содержит состояния для восстановления");
    if (state.length > boundedMaxBytes || utf8ByteLength(state, boundedMaxBytes) > boundedMaxBytes) {
      throw new RangeError("Состояние автосохранения больше допустимого размера 1 МиБ");
    }
    return state;
  }

  async activateSnapshot(snapshotId) {
    const id = String(snapshotId || "");
    if (!id) throw new TypeError("Для активации нужен ID Final");
    const db = await this.open();
    const tx = db.transaction(["snapshots", "settings"], "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const snapshot = await requestResult(tx.objectStore("snapshots").get(id));
    if (!snapshot || !isFinalSnapshot(snapshot)) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw new Error("Final для активации не найден");
    }
    tx.objectStore("settings").put({ key: "activeSnapshotId", value: id });
    await done;
    return snapshot;
  }

  async saveDataQualityReport(snapshot, report) {
    if (!snapshot?.id || !report || !Number.isFinite(report.score) || !["A", "B", "C", "D"].includes(report.grade)) {
      throw new TypeError("Отчёт качества данных имеет неверный формат");
    }
    const record = {
      id: crypto.randomUUID(), snapshotId: String(snapshot.id), snapshotName: String(snapshot.name || snapshot.id),
      createdAt: new Date().toISOString(), score: report.score, grade: report.grade, report: serializable(report),
    };
    const db = await this.open();
    const tx = db.transaction("dataQualityReports", "readwrite", { durability: "strict" });
    tx.objectStore("dataQualityReports").add(record);
    await transactionDone(tx);
    return record;
  }

  async listDataQualityReports({ limit = 20, snapshotId = "" } = {}) {
    const boundedLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
    const db = await this.open();
    const tx = db.transaction("dataQualityReports", "readonly");
    const store = tx.objectStore("dataQualityReports");
    const index = snapshotId ? store.index("by_snapshot_created") : store.index("by_created");
    const range = snapshotId ? IDBKeyRange.bound([String(snapshotId), ""], [String(snapshotId), "\uffff"]) : null;
    const records = await new Promise((resolve, reject) => {
      const result = [];
      const request = index.openCursor(range, "prev");
      request.onerror = () => reject(request.error || new Error("Не удалось прочитать историю отчётов качества"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || result.length >= boundedLimit) { resolve(result); return; }
        result.push(cursor.value);
        cursor.continue();
      };
    });
    await transactionDone(tx);
    return records;
  }

  async dataQualityReportsPage({ offset = 0, limit = 20, snapshotId = "", scope = null } = {}) {
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
    const pageLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
    const db = await this.open();
    const tx = db.transaction("dataQualityReports", "readonly");
    const store = tx.objectStore("dataQualityReports");
    const index = snapshotId ? store.index("by_snapshot_created") : store.index("by_created");
    const range = snapshotId ? IDBKeyRange.bound([String(snapshotId), ""], [String(snapshotId), "\uffff"]) : null;
    if (scope?.hidden.size || scope?.sources.size) {
      const visible = (record) => !scope.hidden.has(record.snapshotId) && (!snapshotId || snapshotId === record.snapshotId);
      const references = new Map();
      const keep = (record, archiveId = "") => references.set(record.id, { id: record.id, createdAt: record.createdAt, archiveId });
      const read = index.openCursor(range);
      read.onsuccess = () => {
        const cursor = read.result;
        if (!cursor) return;
        if (visible(cursor.value)) keep(cursor.value);
        cursor.continue();
      };
      await transactionDone(tx);
      for (const archiveId of new Set([...scope.sources.values()].map((source) => source.archiveId))) {
        for await (const page of this.#localArchivePages(archiveId, "dataQualityReports")) {
          for (const { value: record } of page) {
            if (record?.id && !references.has(record.id) && visible(record)
              && scope.sources.get(record.snapshotId)?.archiveId === archiveId) keep(record, archiveId);
          }
        }
      }
      const total = references.size;
      const actualOffset = total ? Math.min(safeOffset, Math.floor((total - 1) / pageLimit) * pageLimit) : 0;
      const selected = [...references.values()]
        .sort((a, b) => globalThis.indexedDB.cmp(b.createdAt, a.createdAt) || globalThis.indexedDB.cmp(b.id, a.id))
        .slice(actualOffset, actualOffset + pageLimit);
      const recordsTx = db.transaction("dataQualityReports", "readonly");
      const recordsDone = transactionDone(recordsTx);
      const rows = await Promise.all(selected.map(({ archiveId, id }) => archiveId
        ? this.#localArchiveRecord(archiveId, "dataQualityReports", id)
        : requestResult(recordsTx.objectStore("dataQualityReports").get(id))));
      await recordsDone;
      return { rows: rows.filter(Boolean), total, offset: actualOffset, limit: pageLimit, hasPrevious: actualOffset > 0, hasNext: actualOffset + selected.length < total };
    }
    let total = 0;
    let actualOffset = 0;
    const rows = await new Promise((resolve, reject) => {
      const countRequest = index.count(range);
      countRequest.onerror = () => reject(countRequest.error || new Error("Не удалось посчитать историю отчётов качества"));
      countRequest.onsuccess = () => {
        total = countRequest.result;
        actualOffset = total > 0
          ? Math.min(safeOffset, Math.floor((total - 1) / pageLimit) * pageLimit)
          : 0;
        const result = [];
        let skipped = 0;
        const request = index.openCursor(range, "prev");
        request.onerror = () => reject(request.error || new Error("Не удалось прочитать страницу отчётов качества"));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { resolve(result); return; }
          if (skipped < actualOffset) {
            skipped += 1;
            cursor.continue();
            return;
          }
          result.push(cursor.value);
          if (result.length >= pageLimit) { resolve(result); return; }
          cursor.continue();
        };
      };
    });
    await transactionDone(tx);
    return {
      rows,
      total,
      offset: actualOffset,
      limit: pageLimit,
      hasPrevious: actualOffset > 0,
      hasNext: actualOffset + rows.length < total,
    };
  }

  async setSetting(key, value) {
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite");
    tx.objectStore("settings").put({ key, value: serializable(value) });
    await transactionDone(tx);
  }

  async deleteSetting(key) {
    const normalizedKey = String(key || "");
    if (!normalizedKey) throw new TypeError("Для удаления настройки нужен ключ");
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite", { durability: "strict" });
    tx.objectStore("settings").delete(normalizedKey);
    await transactionDone(tx);
    return true;
  }

  async setSettings(records = []) {
    if (!Array.isArray(records) || records.some((record) => !record || typeof record.key !== "string" || !record.key)) {
      throw new TypeError("Пакет настроек имеет неверный формат");
    }
    if (new Set(records.map(({ key }) => key)).size !== records.length) throw new TypeError("Пакет содержит повторяющиеся ключи настроек");
    const serialized = records.map(({ key, value }) => ({ key, value: serializable(value) }));
    if (!serialized.length) return;
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite", { durability: "strict" });
    const store = tx.objectStore("settings");
    for (const record of serialized) store.put(record);
    await transactionDone(tx);
  }

  async knownMainMacCount() {
    return this.getSetting(MAIN_MAC_TOTAL_KEY, 0);
  }

  async mainMacLedgerProgress(snapshots) {
    const db = await this.open();
    const tx = db.transaction("settings", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("settings");
    const records = await Promise.all(snapshots.map((snapshot) => requestResult(store.get(mainMacLedgerMarker(snapshot)))));
    await done;
    return records.map((record) => record?.value ?? null);
  }

  async indexMainMacSnapshot(snapshot) {
    const key = mainMacLedgerMarker(snapshot);
    const previous = await this.getSetting(key, undefined);
    if (Number.isSafeInteger(previous) || previous === false) return previous;
    const buckets = new Map();
    let provenance = snapshot.mainUniqueMacs != null;
    await this.forEachSnapshotChunk(snapshot.id, (chunk) => {
      for (const device of chunk) {
        if (observeMainMacs(device, (mac) => collectMainMacBucket(buckets, mac))) provenance = true;
      }
    });
    const count = provenance ? [...buckets.values()].reduce((total, bucket) => total + bucket.size, 0) : false;
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("settings");
    await mergeMainMacBuckets(store, buckets);
    store.put({ key, value: count });
    await done;
    return count;
  }

  async mainMacComments() {
    const db = await this.open();
    const tx = db.transaction("settings", "readonly");
    const done = transactionDone(tx);
    const entries = new Map();
    const range = IDBKeyRange.bound(MAIN_MAC_COMMENT_PREFIX, MAIN_MAC_COMMENT_PREFIX + "\uffff");
    const request = tx.objectStore("settings").openCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (typeof cursor.value?.value === "string" && cursor.value.value) entries.set(cursor.key.slice(MAIN_MAC_COMMENT_PREFIX.length), cursor.value.value.slice(0, 1000));
      cursor.continue();
    };
    await done;
    return entries;
  }

  async saveMainMacComment(mac, value) {
    const normalized = normalizeMac(mac);
    if (!normalized) throw new Error("Для комментария нужен корректный MAC");
    const comment = String(value || "").trim();
    if (comment.length > 1000) throw new Error("Комментарий длиннее 1000 символов");
    await this.setSetting(MAIN_MAC_COMMENT_PREFIX + normalized, comment);
    return comment;
  }

  async recordLegacySqliteImportSource(record) {
    if (!record || typeof record.importId !== "string" || !record.importId || typeof record.sourceIdbName !== "string" || !record.sourceIdbName) {
      throw new TypeError("Метаданные SQLite-источника имеют неверный формат");
    }
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite");
    const store = tx.objectStore("fileHandles");
    let previousSourceIdbName = "";
    if (/^[0-9a-f]{24}$/i.test(String(record.sourceNamespace || ""))) {
      const namespaceKey = `legacySqliteNamespace:${String(record.sourceNamespace).toLowerCase()}`;
      const previous = await requestResult(store.get(namespaceKey));
      if (previous?.sourceNamespace === String(record.sourceNamespace).toLowerCase()) {
        previousSourceIdbName = String(previous.sourceIdbName || "");
        if (previous.importId && previous.importId !== record.importId) store.delete(`legacySqliteImport:${previous.importId}`);
      }
    }
    store.put({
      key: `legacySqliteImport:${record.importId}`,
      importId: record.importId,
      sourceIdbName: record.sourceIdbName,
      fileName: String(record.fileName || "database.sqlite"),
      sourceBytes: Math.max(0, Number(record.sourceBytes) || 0),
      integrity: String(record.integrity || ""),
      importedAt: String(record.importedAt || new Date().toISOString()),
      sourceNamespace: String(record.sourceNamespace || ""),
    });
    if (/^[0-9a-f]{24}$/i.test(String(record.sourceNamespace || ""))) {
      store.put({
        key: `legacySqliteNamespace:${String(record.sourceNamespace).toLowerCase()}`,
        importId: record.importId,
        sourceIdbName: record.sourceIdbName,
        fileName: String(record.fileName || "database.sqlite"),
        sourceBytes: Math.max(0, Number(record.sourceBytes) || 0),
        sourceNamespace: String(record.sourceNamespace).toLowerCase(),
        integrity: String(record.integrity || ""),
        importedAt: String(record.importedAt || new Date().toISOString()),
      });
    }
    await transactionDone(tx);
    return previousSourceIdbName && previousSourceIdbName !== record.sourceIdbName ? previousSourceIdbName : "";
  }

  async removeLegacySqliteImportSource(sourceNamespace) {
    const namespace = String(sourceNamespace || "").toLowerCase();
    if (!/^[0-9a-f]{24}$/.test(namespace)) return "";
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite");
    const store = tx.objectStore("fileHandles");
    const key = `legacySqliteNamespace:${namespace}`;
    const previous = await requestResult(store.get(key));
    if (previous?.sourceNamespace === namespace) {
      store.delete(key);
      if (previous.importId) store.delete(`legacySqliteImport:${previous.importId}`);
    }
    await transactionDone(tx);
    return previous?.sourceNamespace === namespace ? String(previous.sourceIdbName || "") : "";
  }

  async legacySqliteSourceForTask(taskId) {
    if (typeof taskId !== "string" || !taskId) return null;
    const namespace = /^legacy-task-([0-9a-f]{24})-[0-9a-f]{16}$/i.exec(taskId)?.[1]?.toLowerCase();
    if (!namespace) return null;
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readonly");
    const record = await requestResult(tx.objectStore("fileHandles").get(`legacySqliteNamespace:${namespace}`));
    await transactionDone(tx);
    return record?.sourceNamespace === namespace ? record : null;
  }

  async recordPerformanceMetric(operation, durationMs, timestamp = new Date().toISOString()) {
    const metric = normalizePerformanceMetric({ operation, durationMs, timestamp });
    if (!metric) throw new TypeError("Метрика производительности имеет неверный формат");
    const eventId = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("settings");
    const request = store.get(PERFORMANCE_METRICS_SETTING);
    request.onsuccess = () => {
      const current = Array.isArray(request.result?.value) ? request.result.value : [];
      const preview = [];
      current.forEach((candidate, index) => {
        const oldMetric = normalizePerformanceMetric(candidate);
        if (!oldMetric) return;
        const oldId = String(candidate?.eventId || `legacy-array-${index}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
        const row = { ...oldMetric, eventId: oldId };
        preview.push(row);
        if (!candidate?.eventId) store.put({ key: `${PERFORMANCE_METRIC_PREFIX}${oldId}`, value: row });
      });
      const row = { ...metric, eventId };
      store.put({ key: `${PERFORMANCE_METRIC_PREFIX}${eventId}`, value: row });
      store.put({ key: PERFORMANCE_METRICS_SETTING, value: [...preview, row].slice(-PERFORMANCE_METRIC_LIMIT) });
    };
    await done;
    return metric;
  }

  async performanceStatistics(options = {}) {
    const preview = await this.getSetting(PERFORMANCE_METRICS_SETTING, []);
    const previewRows = Array.isArray(preview) ? preview : [];
    const previewIds = new Set(previewRows.map((row) => String(row?.eventId || "")).filter(Boolean));
    const foundPreviewIds = new Set();
    const accumulator = new PerformanceStatisticsAccumulator(options);
    for (const row of previewRows) if (!row?.eventId) accumulator.add(row);
    const db = await this.open();
    await visitSettingPrefix(db, PERFORMANCE_METRIC_PREFIX, (_key, record) => {
      const metric = record?.value;
      if (metric?.eventId && previewIds.has(String(metric.eventId))) foundPreviewIds.add(String(metric.eventId));
      accumulator.add(metric);
    });
    for (const row of previewRows) {
      const eventId = String(row?.eventId || "");
      if (eventId && !foundPreviewIds.has(eventId)) accumulator.add(row);
    }
    await visitSettingPrefix(db, LEGACY_PERFORMANCE_METRIC_PREFIX, (_key, record) => accumulator.add(record?.value));
    return accumulator.finish();
  }

  async recordApplicationLog(event, errorName = "", timestamp = new Date().toISOString()) {
    const entry = normalizeApplicationLogEntry({ event, errorName, timestamp });
    if (!entry) throw new TypeError("Запись журнала приложения имеет неверный формат");
    const db = await this.open();
    const tx = db.transaction("settings", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("settings");
    const request = store.get(APPLICATION_LOG_SETTING);
    request.onsuccess = () => {
      const current = Array.isArray(request.result?.value) ? request.result.value : [];
      store.put({ key: APPLICATION_LOG_SETTING, value: appendApplicationLog(current, entry) });
    };
    await done;
    return entry;
  }

  async applicationLog() {
    const rows = await this.getSetting(APPLICATION_LOG_SETTING, []);
    return Array.isArray(rows) ? rows.map(normalizeApplicationLogEntry).filter(Boolean) : [];
  }

  async dataDirectoryConfiguration() {
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readonly");
    const record = await requestResult(tx.objectStore("fileHandles").get("data-directory"));
    await transactionDone(tx);
    return { handle: record?.handle || null, mode: record?.mode === "reader" ? "reader" : "publisher", connectionId: record?.connectionId || "" };
  }

  async dataDirectoryHandle() {
    return (await this.dataDirectoryConfiguration()).handle;
  }

  async setDataDirectoryHandle(handle, { mode = "publisher" } = {}) {
    if (!handle || handle.kind !== "directory") throw new Error("Выбранный объект не является папкой данных");
    const db = await this.open();
    const tx = db.transaction(["fileHandles", "settings"], "readwrite");
    tx.objectStore("fileHandles").put({ key: "data-directory", handle, mode, connectionId: crypto.randomUUID() });
    tx.objectStore("settings").delete("dataDirectoryArchiveStamp");
    await transactionDone(tx);
  }

  async sharedFolderCache() {
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readonly");
    const done = transactionDone(tx);
    const record = await requestResult(tx.objectStore("fileHandles").get("data-directory-cache"));
    await done;
    return record || null;
  }

  async setSharedFolderCache(cache, connectionId) {
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore("fileHandles");
    const source = await requestResult(store.get("data-directory"));
    const matched = source?.mode === "reader" && source.connectionId === connectionId;
    if (matched) store.put({ key: "data-directory-cache", ...cache, connectionId });
    await done;
    return matched;
  }

  async disconnectDataDirectory() {
    const db = await this.open();
    const tx = db.transaction(["fileHandles", "settings"], "readwrite");
    const done = transactionDone(tx);
    const handles = tx.objectStore("fileHandles");
    handles.delete("data-directory");
    const cache = await requestResult(handles.get("data-directory-cache"));
    handles.delete("data-directory-cache");
    tx.objectStore("settings").delete("dataDirectoryArchiveStamp");
    await done;
    return cache;
  }

  async workspaceSourceFileHandles() {
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("fileHandles");
    const records = await Promise.all(WORKSPACE_SOURCE_ROLES.map((role) => requestResult(store.get(workspaceSourceHandleKey(role)))));
    await done;
    return records.filter((record) => record?.role && WORKSPACE_SOURCE_ROLES.includes(record.role));
  }

  async saveWorkspaceSourceFileHandle(role, handle, file) {
    const record = createWorkspaceSourceHandleRecord(role, handle, file);
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite", { durability: "strict" });
    tx.objectStore("fileHandles").put(record);
    await transactionDone(tx);
    return record;
  }

  async deleteWorkspaceSourceFileHandle(role) {
    const key = workspaceSourceHandleKey(role);
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite", { durability: "strict" });
    tx.objectStore("fileHandles").delete(key);
    await transactionDone(tx);
    return true;
  }

  async deleteWorkspaceSourceFileHandles() {
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite", { durability: "strict" });
    const store = tx.objectStore("fileHandles");
    for (const role of WORKSPACE_SOURCE_ROLES) store.delete(workspaceSourceHandleKey(role));
    await transactionDone(tx);
    return true;
  }

  async workspaceBatchDirectoryHandles() {
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("fileHandles");
    const records = await Promise.all(BATCH_DIRECTORY_ROLES.map((role) => requestResult(store.get(batchDirectoryHandleKey(role)))));
    await done;
    return records.filter((record) => record?.role && BATCH_DIRECTORY_ROLES.includes(record.role));
  }

  async saveWorkspaceBatchDirectoryHandle(role, handle) {
    const record = createBatchDirectoryHandleRecord(role, handle);
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite", { durability: "strict" });
    tx.objectStore("fileHandles").put(record);
    await transactionDone(tx);
    return record;
  }

  async deleteWorkspaceBatchDirectoryHandle(role) {
    const key = batchDirectoryHandleKey(role);
    const db = await this.open();
    const tx = db.transaction("fileHandles", "readwrite", { durability: "strict" });
    tx.objectStore("fileHandles").delete(key);
    await transactionDone(tx);
    return true;
  }

  async knownModelsForMacs(macs = []) {
    const keys = [...new Set(macs.map(normalizeMac).filter(Boolean))];
    if (!keys.length) return new Map();
    const db = await this.open();
    const tx = db.transaction("knownModels", "readonly");
    const store = tx.objectStore("knownModels");
    const models = new Map();
    for (const mac of keys) {
      const record = await requestResult(store.get(mac));
      if (record?.model) models.set(mac, record.model);
    }
    await transactionDone(tx);
    return models;
  }

  async legacyVendorModelSuggestionsForMacs(macs = [], { useMac5Match = true, useOuiMatch = true } = {}) {
    const keys = [...new Set(macs.map(normalizeMac).filter(Boolean))];
    if (!keys.length) return new Map();
    const db = await this.open();
    const tx = db.transaction(["legacyObservations", "legacyVendorModelPrefixCounts"], "readonly");
    const index = tx.objectStore("legacyObservations").index("by_mac_observed");
    const prefixIndex = tx.objectStore("legacyVendorModelPrefixCounts").index("by_prefix");
    const suggestions = new Map();
    for (const mac of keys) {
      const range = IDBKeyRange.bound([mac, "", ""], [mac, "\uffff", "\uffff"]);
      let vendorCandidate = null;
      let modelCandidate = null;
      await new Promise((resolve, reject) => {
        const request = index.openCursor(range, "prev");
        request.onerror = () => reject(request.error || new Error("Не удалось прочитать vendor/model историю"));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) { resolve(); return; }
          const observation = cursor.value;
          if (observation.kind === "vendor_model_history") {
            const payload = observation.payload && typeof observation.payload === "object" ? observation.payload : {};
            const sourceTable = payload.legacySourceTable || observation.sourceTable;
            const vendor = knownLegacyVendorValue(payload.vendor);
            const model = knownLegacyVendorValue(payload.model);
            const vendorMatch = vendor ? {
              observedAt: observation.observedAt, sourceId: payload.id, sourceTable,
              timesSeen: Math.max(0, Number(payload.times_seen) || 0),
              confidence: legacyVendorModelConfidence(payload.vendorConfidence,
                historyConfidenceFromOccurrences(payload.times_seen ?? payload.occurrences ?? 1)),
              value: vendor,
            } : null;
            const modelMatch = model ? {
              observedAt: observation.observedAt, sourceId: payload.id, sourceTable,
              timesSeen: Math.max(0, Number(payload.times_seen) || 0),
              confidence: legacyVendorModelConfidence(payload.modelConfidence,
                historyConfidenceFromOccurrences(payload.times_seen ?? payload.occurrences ?? 1)),
              value: model,
            } : null;
            if (vendorMatch && legacyVendorModelCandidateIsBetter(vendorMatch, vendorCandidate)) vendorCandidate = vendorMatch;
            if (modelMatch && legacyVendorModelCandidateIsBetter(modelMatch, modelCandidate)) modelCandidate = modelMatch;
          }
          cursor.continue();
        };
      });
      let vendor = vendorCandidate?.value || "";
      let model = modelCandidate?.value || "";
      const exact = Boolean(vendor || model);
      const hex = mac.replaceAll(":", "");
      let selectedPrefix = exact ? hex : "";
      let vendorConfidence = vendor ? vendorCandidate?.confidence ?? 0.93 : 0;
      let modelConfidence = model ? modelCandidate?.confidence ?? 0.93 : 0;
      let vendorPrefix = vendor ? hex : "";
      let modelPrefix = model ? hex : "";
      let matches = exact ? 1 : 0;
      const prefixOptions = [
        ...(useMac5Match ? [{ length: 10 }, { length: 8 }] : []),
        ...(useOuiMatch ? [{ length: 6 }] : []),
      ];
      for (const option of prefixOptions) {
        if (vendor && model) break;
        const prefix = hex.slice(0, option.length);
        if (prefix.length !== option.length) continue;
        const candidates = { vendor: null, model: null };
        await new Promise((resolve, reject) => {
          const request = prefixIndex.openCursor(IDBKeyRange.only([option.length, prefix]));
          request.onerror = () => reject(request.error || new Error("Не удалось прочитать агрегат vendor/model истории"));
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) { resolve(); return; }
            const row = cursor.value;
            const current = candidates[row.field];
            if ((row.field === "vendor" || row.field === "model") && (!current || Number(row.count) > Number(current.count)
              || (Number(row.count) === Number(current.count) && Number(row.confidence) > Number(current.confidence))
              || (Number(row.count) === Number(current.count) && Number(row.confidence) === Number(current.confidence)
                && String(row.value) < String(current.value)))) candidates[row.field] = row;
            cursor.continue();
          };
        });
        if (!vendor && candidates.vendor) {
          vendor = candidates.vendor.value;
          vendorConfidence = historyConfidenceFromOccurrences(candidates.vendor.count);
          vendorPrefix = prefix;
          matches = Math.max(matches, Number(candidates.vendor.count) || 0);
        }
        if (!model && candidates.model) {
          model = candidates.model.value;
          modelConfidence = historyConfidenceFromOccurrences(candidates.model.count);
          modelPrefix = prefix;
          matches = Math.max(matches, Number(candidates.model.count) || 0);
        }
      }
      const vendorIsExact = Boolean(vendorCandidate);
      const modelIsExact = Boolean(modelCandidate);
      const usedPrefix = (Boolean(vendor) && !vendorIsExact) || (Boolean(model) && !modelIsExact);
      if (usedPrefix && vendorPrefix !== modelPrefix) selectedPrefix = vendorConfidence <= modelConfidence ? vendorPrefix : modelPrefix;
      else selectedPrefix = vendorPrefix || modelPrefix || selectedPrefix;
      const confidenceValues = [vendorConfidence, modelConfidence].filter(Boolean);
      const confidence = confidenceValues.length ? Math.min(...confidenceValues) : 0;
      const source = exact ? (usedPrefix ? "vendor_model_history_mixed" : "vendor_model_history_exact") : "vendor_model_history_prefix";
      if (vendor || model) suggestions.set(mac, {
        vendor, model, source, confidence, matchedPrefix: selectedPrefix, matches,
        vendorConfidence, modelConfidence,
        vendorSource: vendorIsExact ? "vendor_model_history_exact" : "vendor_model_history_prefix",
        modelSource: modelIsExact ? "vendor_model_history_exact" : "vendor_model_history_prefix",
        vendorMatchedPrefix: vendorPrefix, modelMatchedPrefix: modelPrefix,
      });
    }
    await transactionDone(tx);
    return suggestions;
  }

  async mac5ModelPage({ afterPrefix = "", query = "", limit = 100 } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const needle = keyText(query);
    const db = await this.open();
    const tx = db.transaction("mac5Models", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("mac5Models");
    const rows = [];
    let hasMore = false;
    await new Promise((resolve, reject) => {
      const range = afterPrefix ? IDBKeyRange.lowerBound(afterPrefix, true) : null;
      const request = store.openCursor(range, "next");
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve();
        const rule = cursor.value;
        if (!needle || keyText(`${rule.prefix} ${rule.model}`).includes(needle)) {
          if (rows.length === pageSize) {
            hasMore = true;
            return resolve();
          }
          rows.push(rule);
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
    await done;
    return { rows, nextCursor: hasMore ? rows.at(-1)?.prefix || null : null, hasMore };
  }

  async mac5ModelsMatchingModel(query = "") {
    const needle = keyText(query);
    if (!needle) return [];
    const db = await this.open();
    const tx = db.transaction("mac5Models", "readonly");
    const done = transactionDone(tx);
    const rows = [];
    await new Promise((resolve, reject) => {
      const request = tx.objectStore("mac5Models").openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve();
        if (keyText(cursor.value?.model).includes(needle)) rows.push(cursor.value);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
    await done;
    return rows;
  }

  async mac5ModelsForMacs(macs = []) {
    const prefixes = new Set();
    for (const mac of macs) {
      const hex = normalizeMac(mac).replaceAll(":", "");
      if (hex.length === 12) {
        prefixes.add(hex.slice(0, 8));
        prefixes.add(hex.slice(0, 10));
        prefixes.add(hex.slice(0, 6));
      }
    }
    if (!prefixes.size) return new Map();
    const db = await this.open();
    const rows = await getByKeysInBatches(db, "mac5Models", [...prefixes]);
    return new Map(rows.filter((row) => row?.model).map(({ prefix, model }) => [prefix, model]));
  }

  async saveMac5Model(prefix, model) {
    const normalizedPrefix = normalizeMacPrefix(prefix);
    const normalizedModel = text(model);
    if (!normalizedPrefix || !normalizedModel) throw new Error("Введите префикс MAC длиной 6, 8 или 10 символов и модель");
    const db = await this.open();
    const tx = db.transaction("mac5Models", "readwrite");
    tx.objectStore("mac5Models").put({ prefix: normalizedPrefix, model: normalizedModel, updatedAt: new Date().toISOString(), source: "Пользовательское правило" });
    await transactionDone(tx);
    return normalizedPrefix;
  }

  async deleteMac5Model(prefix) {
    const db = await this.open();
    const tx = db.transaction("mac5Models", "readwrite");
    tx.objectStore("mac5Models").delete(prefix);
    await transactionDone(tx);
  }

  async ouiPage({ afterPrefix = "", query = "", limit = 100 } = {}) {
    const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    const needle = keyText(query);
    const db = await this.open();
    const tx = db.transaction("oui", "readonly");
    const done = transactionDone(tx);
    const store = tx.objectStore("oui");
    const rows = [];
    let hasMore = false;
    const range = afterPrefix ? IDBKeyRange.lowerBound(afterPrefix, true) : null;
    await new Promise((resolve, reject) => {
      const request = store.openCursor(range, "next");
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve();
        const rule = cursor.value;
        if (!needle || keyText(`${rule.prefix} ${rule.vendor} ${rule.source}`).includes(needle)) {
          if (rows.length === pageSize) {
            hasMore = true;
            return resolve();
          }
          rows.push(rule);
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error("Не удалось прочитать OUI-правила"));
    });
    await done;
    return { rows, nextCursor: hasMore ? rows.at(-1)?.prefix || null : null, hasMore };
  }

  async importOui(records, { overwriteExisting = true, overwriteSources = null, legacySeedMatches = null } = {}) {
    const db = await this.open();
    const tx = db.transaction("oui", "readwrite");
    const store = tx.objectStore("oui");
    let imported = 0;
    for (const record of records) {
      const prefix = normalizeOuiPrefix(record?.prefix);
      const vendor = text(record?.vendor);
      if (!prefix || !vendor) continue;
      if (!overwriteExisting || Array.isArray(overwriteSources) || legacySeedMatches?.has?.(prefix)) {
        const existing = await requestResult(store.get(prefix));
        if (existing) {
          const overwriteBySource = overwriteExisting && (!Array.isArray(overwriteSources) || overwriteSources.includes(text(existing.source)));
          const overwriteLegacySeed = overwriteExisting
            && text(record?.source) === "Встроенный IEEE OUI"
            && text(existing.source) === "Пользовательский справочник"
            && legacySeedMatches?.get?.(prefix) === text(existing.vendor);
          if (!overwriteBySource && !overwriteLegacySeed) continue;
        }
      }
      store.put({ prefix, vendor, source: text(record?.source) || "Пользовательский справочник" });
      imported += 1;
    }
    await transactionDone(tx);
    return imported;
  }

  async saveLearnedVendorModelRules({ vendors = [], models = [] } = {}) {
    const db = await this.open();
    const tx = db.transaction(["oui", "mac5Models"], "readwrite");
    const done = transactionDone(tx);
    let savedVendors = 0;
    let savedModels = 0;
    for (const item of vendors) {
      const prefix = normalizeOuiPrefix(item?.prefix);
      const vendor = text(item?.vendor);
      if (!prefix || !vendor) continue;
      const store = tx.objectStore("oui");
      if (await requestResult(store.get(prefix))) continue;
      store.add({ prefix, vendor, source: "Обучено по локальной истории", observations: Math.max(1, Number(item.observations) || 1) });
      savedVendors += 1;
    }
    for (const item of models) {
      const prefix = normalizeMacPrefix(item?.prefix);
      const model = text(item?.model);
      if (!prefix || !model) continue;
      const store = tx.objectStore("mac5Models");
      if (await requestResult(store.get(prefix))) continue;
      store.add({ prefix, model, updatedAt: new Date().toISOString(), source: "Обучено по локальной истории", observations: Math.max(1, Number(item.observations) || 1) });
      savedModels += 1;
    }
    await done;
    return { vendors: savedVendors, models: savedModels };
  }

  async applyVendorModelRulesToActiveSnapshot() {
    const db = await this.open();
    const names = ["settings", "snapshots", "snapshotChunks", "inventory", "oui", "mac5Models", "analyticsCache", "finalAnalyticsMetadata"];
    const tx = db.transaction(names, "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const store = (name) => tx.objectStore(name);
    try {
      const active = await requestResult(store("settings").get("activeSnapshotId"));
      const snapshotId = active?.value || "";
      const metadata = snapshotId ? await requestResult(store("snapshots").get(snapshotId)) : null;
      if (!metadata || !isFinalSnapshot(metadata)) throw new Error("Нет активного Final");
      let vendorsFilled = 0; let modelsFilled = 0; let chunksSeen = 0; let devicesSeen = 0;
      const range = IDBKeyRange.bound([snapshotId, 0], [snapshotId, Number.MAX_SAFE_INTEGER]);
      await new Promise((resolve, reject) => {
        const request = store("snapshotChunks").openCursor(range);
        request.onerror = () => reject(request.error || new Error("Не удалось прочитать блоки Final"));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            if (chunksSeen !== metadata.chunkCount || devicesSeen !== metadata.deviceCount) return reject(snapshotIntegrityError("Final повреждён: число блоков или устройств не совпадает с метаданными"));
            if (vendorsFilled || modelsFilled) {
              metadata.dataRevision = Number(metadata.dataRevision || 0) + 1;
              store("snapshots").put(metadata);
              store("analyticsCache").clear();
              store("finalAnalyticsMetadata").delete(snapshotId);
            }
            return resolve();
          }
          void (async () => {
            const chunk = cursor.value; chunksSeen += 1; devicesSeen += chunk.devices.length;
            const vendorKeys = new Set(); const modelKeys = new Set();
            for (const device of chunk.devices) {
              const mac = firstMac(device.mac, device.macFormatted).replaceAll(":", "");
              if (mac.length !== 12) continue;
              if (!text(device.manufacturer)) for (const length of [10, 9, 8, 7, 6]) vendorKeys.add(mac.slice(0, length));
              if (!text(device.model)) for (const length of [10, 8, 6]) modelKeys.add(mac.slice(0, length));
            }
            const readRules = async (objectStore, keys) => {
              const rules = new Map();
              let pending = [];
              const flush = async () => {
                if (!pending.length) return;
                const batch = await Promise.all(pending);
                for (const rule of batch) if (rule) rules.set(rule.prefix, rule);
                pending = [];
              };
              for (const key of keys) {
                pending.push(requestResult(objectStore.get(key)));
                if (pending.length >= INDEXED_DB_KEY_READ_BATCH_SIZE) await flush();
              }
              await flush();
              return rules;
            };
            const [vendors, models] = await Promise.all([readRules(store("oui"), vendorKeys), readRules(store("mac5Models"), modelKeys)]);
            vendorKeys.clear();
            modelKeys.clear();
            const changed = [];
            for (const device of chunk.devices) {
              const mac = firstMac(device.mac, device.macFormatted).replaceAll(":", "");
              if (mac.length !== 12) continue;
              let modified = false;
              if (!text(device.manufacturer)) {
                const rule = [10, 9, 8, 7, 6].map((length) => vendors.get(mac.slice(0, length))).find((row) => text(row?.vendor));
                if (rule) {
                  const confidence = Number(rule.confidence);
                  const source = text(rule.source) || `OUI rule ${rule.prefix}`;
                  device.manufacturer = text(rule.vendor);
                  device.vendorConfidence = Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : 0.95;
                  device.vendorSource = source;
                  device.fieldSources = { ...(device.fieldSources || {}), manufacturer: source };
                  vendorsFilled += 1;
                  modified = true;
                }
              }
              if (!text(device.model)) {
                const rule = [10, 8, 6].map((length) => models.get(mac.slice(0, length))).find((row) => text(row?.model));
                if (rule) { device.model = text(rule.model); device.fieldSources = { ...(device.fieldSources || {}), model: `MAC rule ${rule.prefix}` }; modelsFilled += 1; modified = true; }
              }
              if (!modified) continue;
              device.sources = [...new Set([...(device.sources || []), "OUI/MAC prefix rules"])];
              changed.push(device);
            }
            if (changed.length) {
              cursor.update(chunk);
              for (const device of changed) {
                const record = await requestResult(store("inventory").get(device.id));
                if (!record) continue;
                if (!text(record.manufacturer) && text(device.manufacturer)) {
                  record.manufacturer = device.manufacturer;
                  record.vendorConfidence = device.vendorConfidence;
                  record.vendorSource = device.vendorSource;
                  record.fieldSources = { ...(record.fieldSources || {}), manufacturer: device.fieldSources.manufacturer };
                }
                if (!text(record.model) && text(device.model)) { record.model = device.model; record.fieldSources = { ...(record.fieldSources || {}), model: device.fieldSources.model }; }
                store("inventory").put(setInventoryAlternateMacKeys(record));
              }
            }
            cursor.continue();
          })().catch(reject);
        };
      });
      await done;
      if (vendorsFilled || modelsFilled) await this.#deleteStaleFinalAnalyticsGenerations(metadata.id, "").catch(() => {});
      return { snapshotId, vendorsFilled, modelsFilled };
    } catch (error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }

  async ouiRulesForMacs(macs = []) {
    const prefixes = new Set();
    for (const value of macs) {
      const compact = normalizeMac(value).replaceAll(":", "");
      if (compact.length !== 12) continue;
      for (const length of [10, 9, 8, 7, 6]) prefixes.add(compact.slice(0, length));
    }
    if (!prefixes.size) return new Map();
    const db = await this.open();
    const tx = db.transaction("oui", "readonly");
    const store = tx.objectStore("oui");
    const index = new Map();
    for (const prefix of prefixes) {
      const record = await requestResult(store.get(prefix));
      if (record?.vendor) index.set(prefix, {
        ...record,
        prefix,
        vendor: text(record.vendor),
        source: text(record.source) || "OUI",
      });
    }
    await transactionDone(tx);
    return index;
  }

  async ouiIndexForMacs(macs = []) {
    const rules = await this.ouiRulesForMacs(macs);
    return new Map([...rules].map(([prefix, rule]) => [prefix, rule.vendor]));
  }

  async *#recordPages(storeName, pageSize = 256, includeKeys = false) {
    let lowerBound;
    while (true) {
      const db = await this.open();
      const tx = db.transaction(storeName, "readonly");
      const done = transactionDone(tx);
      const range = lowerBound === undefined ? undefined : IDBKeyRange.lowerBound(lowerBound, true);
      let lastKey;
      let exhausted = false;
      let records;
      try {
        records = await new Promise((resolve, reject) => {
          const page = [];
          const request = tx.objectStore(storeName).openCursor(range);
          request.onerror = () => reject(request.error || new Error(`Не удалось прочитать хранилище ${storeName}`));
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              exhausted = true;
              resolve(page);
              return;
            }
            page.push(includeKeys ? { key: cursor.key, value: cursor.value } : cursor.value);
            lastKey = cursor.key;
            if (page.length >= pageSize) {
              resolve(page);
              return;
            }
            cursor.continue();
          };
        });
        await done;
      } catch (error) {
        await done.catch(() => {});
        throw error;
      }
      if (!records.length) return;
      yield records;
      if (exhausted) return;
      lowerBound = lastKey;
    }
  }

  async *#recordIndexPages(storeName, indexName, pageSize = 256) {
    const limit = Math.max(1, Math.min(500, Math.floor(Number(pageSize) || 256)));
    let afterIndexKey;
    while (true) {
      const db = await this.open();
      const tx = db.transaction(storeName, "readonly");
      const done = transactionDone(tx);
      const index = tx.objectStore(storeName).index(indexName);
      const range = afterIndexKey === undefined ? undefined : IDBKeyRange.lowerBound(afterIndexKey, true);
      let lastIndexKey;
      let exhausted = false;
      let rows;
      try {
        rows = await new Promise((resolve, reject) => {
          const page = [];
          const request = index.openCursor(range, "next");
          request.onerror = () => reject(request.error || new Error(`Не удалось прочитать индекс ${indexName}`));
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              exhausted = true;
              resolve(page);
              return;
            }
            if (page.length >= limit) {
              resolve(page);
              return;
            }
            page.push(cursor.value);
            lastIndexKey = cursor.key;
            cursor.continue();
          };
        });
        await done;
      } catch (error) {
        await done.catch(() => {});
        throw error;
      }
      if (!rows.length) return;
      yield rows;
      if (exhausted) return;
      afterIndexKey = lastIndexKey;
    }
  }

  async *#localArchivePages(archiveId, collection, pageSize = ARCHIVE_PAGE_SIZE, { consumeStagedLegacyObservationPages = false, valuesOnly = false } = {}) {
    if (collection === "legacyObservations") {
      let compactPageCount = 0;
      let observationsPage = [];
      let consumedCompactPageKeys = [];
      const deleteConsumedCompactPages = async () => {
        if (!consumeStagedLegacyObservationPages || !consumedCompactPageKeys.length) return;
        const db = await this.open();
        const tx = db.transaction("archiveRecords", "readwrite");
        const done = transactionDone(tx);
        const store = tx.objectStore("archiveRecords");
        for (const pageKey of consumedCompactPageKeys) {
          store.delete([archiveId, "legacyObservationPages", pageKey]);
        }
        consumedCompactPageKeys = [];
        await done;
      };
      // A packed record can contain thousands of observations. Read one packed
      // record at a time; applying the caller's observation page size here would
      // load every packed string into memory before restoration starts. Restore
      // can still coalesce several bounded packed pages into one write batch.
      for await (const page of this.#localArchivePages(archiveId, "legacyObservationPages", 1)) {
        for (const record of page) {
          let observations;
          try { observations = JSON.parse(record.valueJson); } catch { throw new Error("Локальный архив содержит повреждённую страницу наблюдений"); }
          // The cursor returned a clone, so dropping its packed source text does
          // not modify the archive and avoids retaining that large string while
          // the decoded observation batch is being restored.
          record.valueJson = "";
          if (!Array.isArray(observations)) throw new Error("Локальный архив содержит некорректную страницу наблюдений");
          compactPageCount += 1;
          for (let index = 0; index < observations.length; index += 1) {
            let value;
            if (record.valueEncoding === "json-pairs-v3") {
              const pair = observations[index];
              if (!Array.isArray(pair) || pair.length !== 2) throw new Error("Локальный архив содержит некорректную запись наблюдений");
              value = pair[1];
            } else {
              value = observations[index]?.value;
            }
            let decoded = value;
            if (record.valueEncoding !== "json-values-v2" && record.valueEncoding !== "json-pairs-v3") {
              try { decoded = JSON.parse(value); } catch { throw new Error("Локальный архив содержит повреждённую запись наблюдений"); }
            }
            // Consumers of expanded legacy observations use only `value`;
            // serializing every key again here created one throwaway string per
            // history row during large SQLite restores.
            observationsPage.push(valuesOnly ? decoded : { archiveId, collection, value: decoded });
          }
          if (consumeStagedLegacyObservationPages) consumedCompactPageKeys.push(record.recordKey);
          if (observationsPage.length >= pageSize) {
            const batch = observationsPage;
            observationsPage = [];
            yield batch;
            await deleteConsumedCompactPages();
          }
        }
      }
      if (observationsPage.length) {
        const batch = observationsPage;
        observationsPage = [];
        yield batch;
        await deleteConsumedCompactPages();
      }
      if (compactPageCount) return;
    }
    let lowerBound = collection ? [archiveId, collection, ""] : [archiveId, "", ""];
    const upperBound = collection ? [archiveId, collection, "\uffff"] : [archiveId, "\uffff", "\uffff"];
    let exclusive = false;
    while (true) {
      const db = await this.open();
      const tx = db.transaction("archiveRecords", "readonly");
      const done = transactionDone(tx);
      const range = IDBKeyRange.bound(lowerBound, upperBound, exclusive);
      let records;
      try {
        const store = tx.objectStore("archiveRecords");
        if (typeof store.getAllRecords === "function" && collection !== "legacyObservationPages") {
          const page = await requestResult(store.getAllRecords({ query: range, count: pageSize }));
          records = page.map(({ value }) => value);
        } else {
          records = await new Promise((resolve, reject) => {
            const page = [];
            const request = store.index("by_archive_collection").openCursor(range);
            request.onerror = () => reject(request.error || new Error("Не удалось прочитать локальный архив"));
            request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) { resolve(page); return; }
              page.push(cursor.value);
              if (page.length >= pageSize) { resolve(page); return; }
              cursor.continue();
            };
          });
        }
        await done;
      } catch (error) {
        await done.catch(() => {});
        throw error;
      }
      if (!records.length) return;
      const last = records.at(-1);
      lowerBound = [last.archiveId, last.collection, last.recordKey];
      exclusive = true;
      yield valuesOnly && collection === "legacyObservations"
        ? records.map((record) => decodeLocalArchiveRecord(record).value)
        : records.map(decodeLocalArchiveRecord);
      if (records.length < pageSize) return;
    }
  }

  async #deleteLegacyObservationImportIds(archiveId) {
    const db = await this.open();
    const tx = db.transaction("legacyObservationImportIds", "readwrite");
    const done = transactionDone(tx);
    const range = IDBKeyRange.bound([archiveId, ""], [archiveId, []]);
    const request = tx.objectStore("legacyObservationImportIds").delete(range);
    request.onerror = () => {
      try { tx.abort(); } catch {}
    };
    await done;
  }

  async #localArchiveRecord(archiveId, collection, sourceKey) {
    const db = await this.open();
    const tx = db.transaction("archiveRecords", "readonly");
    const store = tx.objectStore("archiveRecords");
    let record;
    if (collection === "legacyObservations") {
      const index = await requestResult(store.get([archiveId, "legacyObservationQueueIndex", JSON.stringify(sourceKey)]))
        || await requestResult(store.get([archiveId, "legacyObservationIndex", JSON.stringify(sourceKey)]));
      if (index) {
        const page = await requestResult(store.get([archiveId, "legacyObservationPages", index.value.pageKey]));
        let entries;
        try { entries = JSON.parse(page?.valueJson || "null"); } catch { throw new Error("Локальный архив содержит повреждённую страницу наблюдений"); }
        let value;
        try {
          const storedEntry = Array.isArray(entries) ? entries[index.value.offset] : undefined;
          const storedValue = page?.valueEncoding === "json-pairs-v3"
            ? Array.isArray(storedEntry) && storedEntry.length === 2 ? storedEntry[1] : undefined
            : storedEntry?.value;
          if (page?.valueEncoding === "json-pairs-v3" && (!Array.isArray(storedEntry) || storedEntry.length !== 2)) {
            throw new Error("Некорректная запись");
          }
          value = page?.valueEncoding === "json-values-v2" || page?.valueEncoding === "json-pairs-v3"
            ? storedValue
            : JSON.parse(storedValue);
        } catch { throw new Error("Локальный архив содержит повреждённую запись наблюдений"); }
        await transactionDone(tx);
        return value;
      }
    }
    record = await requestResult(store.get([archiveId, collection, JSON.stringify(sourceKey)]));
    await transactionDone(tx);
    return decodeLocalArchiveRecord(record)?.value;
  }

  async #localArchiveRecords(archiveId, collection, sourceKeys) {
    const db = await this.open();
    const tx = db.transaction("archiveRecords", "readonly");
    const store = tx.objectStore("archiveRecords");
    try {
      const records = await Promise.all(sourceKeys.map((sourceKey) => requestResult(
        store.get([archiveId, collection, JSON.stringify(sourceKey)]),
      )));
      await transactionDone(tx);
      return records.map((record) => decodeLocalArchiveRecord(record)?.value);
    } catch (error) {
      await transactionDone(tx).catch(() => {});
      throw error;
    }
  }

  async #fingerprint() {
    const fingerprint = archiveFingerprint();
    for (const collection of ARCHIVE_STORES) {
      fingerprint.addCollection(collection);
      for await (const page of this.#recordPages(collection, archivePageSize(collection), true)) {
        await fingerprint.addPage(collection, page);
      }
    }
    return fingerprint.digest();
  }

  async listLocalArchivesPage({ after = null, limit = 25 } = {}) {
    const pageSize = Number.isSafeInteger(limit) ? Math.max(1, Math.min(100, limit)) : 25;
    const cursorKey = Array.isArray(after) && after.length === 2
      && typeof after[0] === "string" && typeof after[1] === "string" ? after : null;
    const db = await this.open();
    const tx = db.transaction("archives", "readonly");
    const rows = [];
    let hasMore = false;
    let nextCursor = null;
    await new Promise((resolve, reject) => {
      const index = tx.objectStore("archives").index("by_created_id");
      const range = cursorKey ? IDBKeyRange.upperBound(cursorKey, true) : null;
      const request = index.openCursor(range, "prev");
      request.onerror = () => reject(request.error || new Error("Не удалось перечислить локальные архивы"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve();
        if (cursor.value?.status === "ready" && !cursor.value.analyticsPreview) {
          if (rows.length >= pageSize) {
            hasMore = true;
            return resolve();
          }
          rows.push(cursor.value);
          nextCursor = [String(cursor.value.createdAt || ""), String(cursor.value.id || "")];
        }
        cursor.continue();
      };
    });
    await transactionDone(tx);
    return { rows, hasMore, nextCursor: hasMore ? nextCursor : null };
  }

  async #localArchiveMetadata(archiveId) {
    const db = await this.open();
    const tx = db.transaction("archives", "readonly");
    const record = await requestResult(tx.objectStore("archives").get(archiveId));
    await transactionDone(tx);
    return record?.status === "ready" ? record : null;
  }

  async availableAnalyticsArchiveIds(ids) {
    if (!Array.isArray(ids)) return [];
    const db = await this.open();
    const tx = db.transaction("archives", "readonly");
    const store = tx.objectStore("archives");
    const uniqueIds = [...new Set(ids.filter((id) => typeof id === "string" && id.length > 0))];
    const records = await Promise.all(uniqueIds.map((id) => requestResult(store.get(id))));
    await transactionDone(tx);
    return records.filter((record) => record?.status === "ready" && record.analyticsPreview).map(({ id }) => id);
  }

  async createLocalArchive(name = "", { readLegacyTaskQueueFile, hideFromAnalytics = false, onProgress = () => {} } = {}) {
    const archiveId = crypto.randomUUID();
    const record = {
      id: archiveId,
      name: text(name).slice(0, 120) || `Архив ${new Date().toLocaleString("ru-RU")}`,
      createdAt: new Date().toISOString(),
      status: "building",
      recordCount: 0,
      snapshotCount: 0,
      counts: {},
    };
    const db = await this.open();
    let tx = db.transaction("archives", "readwrite");
    tx.objectStore("archives").put(record);
    await transactionDone(tx);
    try {
      const layouts = new Map();
      const hiddenSnapshotIds = [];
      const fingerprint = archiveFingerprint();
      let recordCount = 0;
      const counts = {};
      for (const collection of ARCHIVE_STORES) {
        counts[collection] = 0;
        fingerprint.addCollection(collection);
        for await (const page of this.#recordPages(collection, archivePageSize(collection), true)) {
          if (collection === "snapshots") {
            for (const { key, value } of page) {
              layouts.set(key, { ...snapshotChunkLayout(value), nextIndex: 0 });
              if (hideFromAnalytics && isFinalSnapshot(value)) hiddenSnapshotIds.push(key);
            }
          } else if (collection === "snapshotChunks") {
            for (const { key: [snapshotId, index], value } of page) {
              const layout = layouts.get(snapshotId);
              if (!layout || index >= layout.chunkCount) continue;
              if (index !== layout.nextIndex) throw snapshotIntegrityError(`Final-снимок повреждён: отсутствует блок ${layout.nextIndex + 1}`);
              checkedSnapshotChunk(value, index, layout.deviceCount);
              layout.nextIndex += 1;
            }
          }
          await fingerprint.addPage(collection, page);
          tx = (await this.open()).transaction("archiveRecords", "readwrite");
          const done = transactionDone(tx);
          const store = tx.objectStore("archiveRecords");
          for (const item of page) {
            store.put({ archiveId, collection, recordKey: JSON.stringify(item.key), value: item.value });
            counts[collection] += 1;
            recordCount += 1;
          }
          await done;
        }
        if (collection === "snapshotChunks" && [...layouts.values()].some(({ chunkCount, nextIndex }) => chunkCount !== nextIndex)) {
          throw snapshotIntegrityError("Final-снимок повреждён: отсутствуют блоки устройств");
        }
        onProgress({ stage: "copy", recordCount });
      }
      for await (const page of this.#localArchivePages(archiveId, "legacyObservations")) {
        for (const { value: observation } of page) {
          if (observation?.kind !== "task_file_queue") continue;
          let local = observation.payload?.localBlobKey ? await this.legacyTaskQueueLocalFile(observation.id) : null;
          if (!local && observation.payload?.contentRetainedInSourceDatabase && !observation.payload?.contentAvailable) {
            const source = await this.legacySqliteSourceForTask(String(observation.payload.taskId || ""));
            if (!source || typeof readLegacyTaskQueueFile !== "function") {
              throw new Error(`Файл очереди ${observation.payload.filename || observation.id} хранится в исходной SQLite-базе и недоступен для локального архива`);
            }
            local = await readLegacyTaskQueueFile(source, observation);
          }
          if (!local?.blob) continue;
          if (!Number.isSafeInteger(local.blob.size) || local.blob.size < 1 || local.blob.size > MAX_SOURCE_FILE_BYTES) {
            throw new Error(`Файл очереди ${observation.payload.filename || observation.id} отсутствует или превышает лимит 64 МиБ`);
          }
          const chunkCount = Math.ceil(local.blob.size / SOURCE_FILE_ARCHIVE_CHUNK_BYTES);
          const metadata = {
            id: local.id || observation.id,
            taskId: local.taskId || String(observation.payload.taskId || ""),
            filename: local.filename || observation.payload.filename || "queued-file",
            type: String(local.blob.type || "application/octet-stream"),
            size: local.blob.size,
            chunkCount,
          };
          let archiveTx = (await this.open()).transaction("archiveRecords", "readwrite");
          let archiveDone = transactionDone(archiveTx);
          archiveTx.objectStore("archiveRecords").put({
            archiveId, collection: "legacyTaskQueueFiles", recordKey: JSON.stringify(metadata.id), value: metadata,
          });
          await archiveDone;
          recordCount += 1;
          counts.legacyTaskQueueFiles = (counts.legacyTaskQueueFiles || 0) + 1;
          for (let index = 0; index < chunkCount; index += 1) {
            const blob = local.blob.slice(index * SOURCE_FILE_ARCHIVE_CHUNK_BYTES, Math.min(local.blob.size, (index + 1) * SOURCE_FILE_ARCHIVE_CHUNK_BYTES), metadata.type);
            archiveTx = (await this.open()).transaction("archiveRecords", "readwrite");
            archiveDone = transactionDone(archiveTx);
            archiveTx.objectStore("archiveRecords").put({
              archiveId,
              collection: "legacyTaskQueueFileChunks",
              recordKey: JSON.stringify([metadata.id, index]),
              value: { id: metadata.id, index, size: blob.size, blob },
            });
            await archiveDone;
          }
        }
      }
      onProgress({ stage: "verify", recordCount });
      if (fingerprint.digest() !== await this.#fingerprint()) throw new Error("База изменилась во время создания архива. Повторите сохранение.");
      for await (const page of this.#recordPages("archives")) {
        const markers = page.filter((entry) => entry.externalFile && entry.status === "ready");
        if (!markers.length) continue;
        const markerTx = db.transaction("archiveRecords", "readwrite");
        const done = transactionDone(markerTx);
        const store = markerTx.objectStore("archiveRecords");
        for (const { id, name, createdAt, hiddenSnapshotIds } of markers) {
          store.put({ archiveId, collection: EXTERNAL_ARCHIVE_MARKER_COLLECTION, recordKey: JSON.stringify(id), value: { id, name, createdAt, hiddenSnapshotIds } });
        }
        await done;
        recordCount += markers.length;
        counts[EXTERNAL_ARCHIVE_MARKER_COLLECTION] = (counts[EXTERNAL_ARCHIVE_MARKER_COLLECTION] || 0) + markers.length;
      }
      const ready = { ...record, status: "ready", recordCount, snapshotCount: layouts.size, counts, hiddenSnapshotIds };
      tx = (await this.open()).transaction("archives", "readwrite", { durability: "strict" });
      tx.objectStore("archives").put(ready);
      await transactionDone(tx);
      return ready;
    } catch (error) {
      await this.deleteLocalArchive(archiveId).catch(() => {});
      throw error;
    }
  }

  async deleteLocalArchive(archiveId) {
    const db = await this.open();
    const tx = db.transaction(["archives", "archiveRecords", "legacyObservationImportIds"], "readwrite", { durability: "strict" });
    const done = transactionDone(tx);
    const range = IDBKeyRange.bound([archiveId, "", ""], [archiveId, "\uffff", "\uffff"]);
    tx.objectStore("archiveRecords").delete(range);
    tx.objectStore("legacyObservationImportIds").delete(IDBKeyRange.bound([archiveId, ""], [archiveId, []]));
    tx.objectStore("archives").delete(archiveId);
    await done;
    return true;
  }

  async markExternalSnapshotArchive(name, snapshotIds) {
    const record = {
      id: crypto.randomUUID(), name: text(name).slice(0, 120), createdAt: new Date().toISOString(),
      status: "ready", externalFile: true, snapshotCount: snapshotIds.length, recordCount: 0,
      hiddenSnapshotIds: [...snapshotIds],
    };
    const db = await this.open();
    const tx = db.transaction("archives", "readwrite", { durability: "strict" });
    tx.objectStore("archives").add(record);
    await transactionDone(tx);
    return record;
  }

  async analyticsSnapshotCatalog(liveSnapshots, { includeArchives = false, selectedArchiveIds = [], onProgress = () => {} } = {}) {
    let after = null;
    let archiveCount = 0;
    const hidden = new Set();
    const liveById = new Map(liveSnapshots.map((item) => [item.id, item]));
    const archives = [];
    const sources = new Map();
    do {
      const page = await this.listLocalArchivesPage({ after, limit: 25 });
      for (const archive of page.rows) {
        for (const id of archive.hiddenSnapshotIds || []) hidden.add(id);
        if (includeArchives && !archive.externalFile) archives.push(archive);
      }
      if (!page.hasMore) break;
      after = page.nextCursor;
    } while (after);
    const current = liveSnapshots.filter((snapshot) => !hidden.has(snapshot.id));
    const snapshots = new Map(current.map((snapshot) => [snapshot.id, snapshot]));
    for (const id of new Set(selectedArchiveIds)) {
      const archive = await this.#localArchiveMetadata(id);
      if (archive?.analyticsPreview) archives.unshift(archive);
    }
    for (const archive of archives) {
      for await (const entries of this.#localArchivePages(archive.id, "snapshots", archivePageSize("snapshots"))) {
        for (const { value: metadata } of entries) {
          if (!metadata?.id || snapshots.has(metadata.id) || !isFinalSnapshot(metadata)) continue;
          snapshotChunkLayout(metadata);
          const live = archive.analyticsPreview ? null : liveById.get(metadata.id);
          snapshots.set(metadata.id, live || snapshotCatalogRecord(metadata));
          if (!live) sources.set(metadata.id, { archiveId: archive.id, metadata });
        }
      }
      archiveCount += 1;
      onProgress({ archiveCount, name: archive.name });
    }
    const archivedIds = new Set(hidden);
    for (const id of snapshots.keys()) hidden.delete(id);
    const shown = archives.length ? [...snapshots.values()].sort(compareSnapshotHistoryMetadata) : current;
    return { snapshots: shown, sources, hidden, archivedIds, archiveCount };
  }

  setAnalyticsArchiveSources(sources) {
    this.#analyticsArchiveSources = sources;
  }

  async restoreLocalArchive(archiveId, {
    preserveActiveSnapshot = false,
    consumeStagedLegacyObservationPages = false,
    onProgress = () => {},
    maxRecordsPerBatch = ARCHIVE_RESTORE_INVENTORY_BATCH_SIZE,
  } = {}) {
    const inventoryRestoreBatchSize = boundedArchiveBatchSize(maxRecordsPerBatch, ARCHIVE_RESTORE_INVENTORY_BATCH_SIZE);
    const archive = await this.#localArchiveMetadata(archiveId);
    if (!archive) throw new Error("Локальный архив не найден или ещё не готов");
    const restoredByCollection = new Map();
    const reportRestoreProgress = (collection, pageSize) => {
      const recordsProcessed = (restoredByCollection.get(collection) || 0) + pageSize;
      restoredByCollection.set(collection, recordsProcessed);
      const totalRecords = Math.max(0, Number(archive.counts?.[collection]) || 0);
      onProgress({
        stage: "restoring",
        collection,
        recordsProcessed,
        ...(totalRecords > 0 ? { totalRecords } : {}),
      });
    };
    const snapshotTimeCache = new Map();
    const snapshotTimeFor = async (snapshotId) => {
      if (snapshotTimeCache.has(snapshotId)) {
        const createdAt = snapshotTimeCache.get(snapshotId);
        snapshotTimeCache.delete(snapshotId);
        snapshotTimeCache.set(snapshotId, createdAt);
        return createdAt;
      }
      const db = await this.open();
      const tx = db.transaction("snapshots", "readonly");
      const done = transactionDone(tx);
      const snapshot = await requestResult(tx.objectStore("snapshots").get(snapshotId));
      await done;
      const createdAt = String(snapshot?.createdAt || "");
      snapshotTimeCache.set(snapshotId, createdAt);
      if (snapshotTimeCache.size > 128) snapshotTimeCache.delete(snapshotTimeCache.keys().next().value);
      return createdAt;
    };
    const inventoryDb = await this.open();
    const inventoryCountTx = inventoryDb.transaction("inventory", "readonly");
    const inventoryCountDone = transactionDone(inventoryCountTx);
    const inventoryWasEmpty = await requestResult(inventoryCountTx.objectStore("inventory").count()) === 0;
    await inventoryCountDone;
    const historyCountTx = inventoryDb.transaction("history", "readonly");
    const historyCountDone = transactionDone(historyCountTx);
    const historyWasEmpty = await requestResult(historyCountTx.objectStore("history").count()) === 0;
    await historyCountDone;
    const legacyRestoreCountTx = inventoryDb.transaction(["legacyObservations", "legacyVendorModelPrefixCounts"], "readonly");
    const legacyRestoreCountDone = transactionDone(legacyRestoreCountTx);
    const legacyObservationsWereEmpty = await requestResult(legacyRestoreCountTx.objectStore("legacyObservations").count()) === 0
      && await requestResult(legacyRestoreCountTx.objectStore("legacyVendorModelPrefixCounts").count()) === 0;
    await legacyRestoreCountDone;
    for await (const page of this.#localArchivePages(archiveId, "snapshots")) {
      for (const entry of page) {
        const snapshot = entry.value;
        if (!snapshot?.id) continue;
        const tx = inventoryDb.transaction(["snapshots", "snapshotChunks", "archiveRecords"], "readwrite", { durability: "strict" });
        const done = transactionDone(tx);
        void done.catch(() => {});
        try {
          const snapshots = tx.objectStore("snapshots");
          if (await requestResult(snapshots.getKey(snapshot.id)) === undefined) {
            const { chunkCount, deviceCount } = snapshotChunkLayout(snapshot);
            const { stageKey, devices: _devices, ...metadata } = snapshot;
            const sourceSnapshotId = stageKey ?? snapshot.id;
            const staged = tx.objectStore("archiveRecords");
            const chunks = tx.objectStore("snapshotChunks");
            for (let offset = 0; offset < chunkCount; offset += ARCHIVE_RESTORE_SNAPSHOT_CHUNK_BATCH_SIZE) {
              const indices = Array.from({ length: Math.min(ARCHIVE_RESTORE_SNAPSHOT_CHUNK_BATCH_SIZE, chunkCount - offset) }, (_, index) => offset + index);
              await Promise.all(indices.map(async (index) => {
                const record = await requestResult(staged.get([archiveId, "snapshotChunks", JSON.stringify([sourceSnapshotId, index])]));
                const chunk = decodeLocalArchiveRecord(record)?.value;
                checkedSnapshotChunk(chunk, index, deviceCount);
                await requestResult(chunks.put({ ...chunk, snapshotId: snapshot.id, index }));
              }));
            }
            snapshots.add(metadata);
          }
          await done;
        } catch (error) {
          try { tx.abort(); } catch {}
          await done.catch(() => {});
          throw error;
        }
      }
      reportRestoreProgress("snapshots", page.length);
    }

    for await (const page of this.#localArchivePages(archiveId, "inventory", inventoryRestoreBatchSize)) {
      const db = await this.open();
      const tx = db.transaction("inventory", "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore("inventory");
      const recordsById = new Map();
      for (const { value: item } of page) {
        if (!item?.id) continue;
        const group = recordsById.get(item.id) || [];
        group.push(item);
        recordsById.set(item.id, group);
      }
      try {
        const mergeRecords = (records, current = null) => {
          let existing = current;
          for (const item of records) {
            if (!existing) {
              existing = item;
              continue;
            }
            existing = mergeInventoryObservations(existing, item);
          }
          return existing;
        };
        if (inventoryWasEmpty) {
          for (const [id, records] of recordsById) {
            const record = mergeRecords(records);
            const request = store.add(record);
            request.onerror = (event) => {
              if (request.error?.name !== "ConstraintError") return;
              // Another writer or a duplicate ID from an earlier page can
              // race the empty-store check. Merge only that collision; the
              // common empty-database path avoids one IndexedDB get per row.
              event.preventDefault();
              event.stopPropagation();
              const existingRequest = store.get(id);
              existingRequest.onsuccess = () => store.put(mergeRecords(records, existingRequest.result || null));
            };
          }
        } else {
          await Promise.all([...recordsById].map(async ([id, records]) => {
            const existing = await requestResult(store.get(id));
            store.put(mergeRecords(records, existing || null));
          }));
        }
        await done;
      } catch (error) {
        try { tx.abort(); } catch {}
        await done.catch(() => {});
        throw error;
      }
      reportRestoreProgress("inventory", page.length);
    }

    for await (const page of this.#localArchivePages(archiveId, "history", ARCHIVE_RESTORE_HISTORY_BATCH_SIZE)) {
      const pageSnapshotTimes = new Map();
      for (const { value: item } of page) {
        if (!item?.snapshotId || item.timestamp || item.createdAt || pageSnapshotTimes.has(item.snapshotId)) continue;
        pageSnapshotTimes.set(item.snapshotId, await snapshotTimeFor(item.snapshotId));
      }
      const db = await this.open();
      const tx = db.transaction("history", "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore("history");
      try {
        const existingById = new Map();
        const lookups = [];
        for (const { value: item } of page) {
          if (!item || typeof item !== "object" || item.id === undefined || item.id === null) continue;
          if (historyWasEmpty) continue;
          lookups.push([item.id, requestResult(store.get(item.id))]);
        }
        const existingRows = await Promise.all(lookups.map(([, lookup]) => lookup));
        for (let index = 0; index < lookups.length; index += 1) {
          existingById.set(lookups[index][0], existingRows[index] || null);
        }
        for (const { value: item } of page) {
          if (!item || typeof item !== "object") continue;
          const normalized = { ...item, macKey: normalizeMac(item.mac), timestamp: String(item.timestamp || item.createdAt || pageSnapshotTimes.get(item.snapshotId) || "") };
          if (historyWasEmpty && item.id !== undefined && item.id !== null) {
            const insert = store.add(normalized);
            insert.onerror = (event) => {
              if (insert.error?.name !== "ConstraintError") return;
              event.preventDefault();
              event.stopPropagation();
              const existingRequest = store.get(item.id);
              existingRequest.onsuccess = () => {
                const existing = existingRequest.result || null;
                const duplicateById = existing && historyEventFingerprint(existing) === historyEventFingerprint(normalized);
                if (duplicateById) return;
                void (async () => {
                  if (existing && await hasHistoryEvent(store, normalized)) return;
                  if (existing) {
                    const { id: _archiveId, ...withoutArchiveId } = normalized;
                    store.add(withoutArchiveId);
                  } else store.put(normalized);
                })().catch(() => { try { tx.abort(); } catch {} });
              };
              existingRequest.onerror = () => { try { tx.abort(); } catch {} };
            };
            continue;
          }
          const existing = item.id === undefined || item.id === null ? null : existingById.get(item.id) || null;
          // Stable History IDs are the archive identity. Scanning every prior
          // event in a snapshot for each new ID turns large restores into a
          // quadratic walk and can also collapse distinct sourced events.
          // Use content matching only for idless rows or an actual ID collision.
          const needsContentMatch = item.id === undefined || item.id === null || Boolean(existing);
          const duplicateById = existing && historyEventFingerprint(existing) === historyEventFingerprint(normalized);
          const duplicate = duplicateById || (!duplicateById && needsContentMatch && await hasHistoryEvent(store, normalized));
          if (!duplicate) {
            if (item.id === undefined || item.id === null || !existing) store.put(normalized);
            else { const { id: _archiveId, ...withoutArchiveId } = normalized; store.add(withoutArchiveId); }
          }
        }
        await done;
      } catch (error) {
        try { tx.abort(); } catch {}
        await done.catch(() => {});
        throw error;
      }
      reportRestoreProgress("history", page.length);
    }

    const sourceSwitchAddressResetAt = Number((await this.#localArchiveRecord(archiveId, "settings", "switchAddressResetAt"))?.value || 0);
    const simpleCollections = [
      ["settings", (item) => item?.key, (store, item) => store.add(item)],
      ["dataQualityReports", (item) => item?.id, (store, item) => store.add(item)],
      ["legacySmartroomRoomMappings", (item) => item?.id, (store, item) => store.add(item)],
      ["knownModels", (item) => item?.mac, (store, item) => store.add(item)],
      ["oui", (item) => item?.prefix, (store, item) => store.add(item)],
      ["switchAddressEvidence", (item) => item?.switchIp && item?.address && item?.snapshotId ? [item.switchIp, item.address, item.snapshotId] : null, (store, item) => store.put(item)],
      ["mac5Models", (item) => item?.prefix, (store, item) => store.add(item)],
    ];
    for (const [collection, keyFor, write] of simpleCollections) {
      for await (const page of this.#localArchivePages(archiveId, collection, collection === "oui" ? ARCHIVE_RESTORE_OUI_BATCH_SIZE : ARCHIVE_PAGE_SIZE)) {
        const db = await this.open();
        const tx = db.transaction(collection === "switchAddressEvidence" ? [collection, "settings"] : collection, "readwrite");
        const done = transactionDone(tx);
        const store = tx.objectStore(collection);
        const destinationSwitchAddressResetAt = collection === "settings" || collection === "switchAddressEvidence"
          ? Number((await requestResult(tx.objectStore("settings").get("switchAddressResetAt")))?.value || 0) : 0;
        const acceptSwitchAddresses = sourceSwitchAddressResetAt >= destinationSwitchAddressResetAt;
        const addIfMissing = (item) => {
          const request = store.add(item);
          request.onerror = (event) => {
            if (request.error?.name !== "ConstraintError") return;
            // Archive restore is additive: a destination key wins without
            // paying for a separate read before each bounded-page insert.
            event.preventDefault();
            event.stopPropagation();
          };
        };
        if (collection === "switchAddressEvidence") {
          if (acceptSwitchAddresses) await Promise.all(page.map(async ({ value: item }) => {
            const key = keyFor(item);
            if (key === null || key === undefined || key === false) return;
            if (!await requestResult(store.get(key))) write(store, item);
          }));
        } else {
          const ipMappingMerges = [];
          if (collection === "settings") {
            const records = page.map(({ value }) => value);
            await mergeMainMacBuckets(store, archivedMainMacBuckets(records));
            await mergeMainMacBuckets(store, archivedMainMacBuckets(records, SMARTROOM_MAC_BUCKET_PREFIX), "");
          }
          for (const { value: item } of page) {
            const key = keyFor(item);
            if (key === null || key === undefined || key === false) continue;
            if (collection === "settings" && (key === MAIN_MAC_TOTAL_KEY || key.startsWith(MAIN_MAC_BUCKET_PREFIX) || key.startsWith(SMARTROOM_MAC_BUCKET_PREFIX))) continue;
            if (collection === "settings" && key === "ipAddressMappings") {
              if (!acceptSwitchAddresses) continue;
              ipMappingMerges.push((async () => {
                const existing = await requestResult(store.get(key));
                if (existing) {
                  store.put({ ...existing, value: normalizeIpMappings([...(item.value || []), ...(existing.value || [])]) });
                } else addIfMissing(item);
              })());
            } else addIfMissing(item);
          }
          await Promise.all(ipMappingMerges);
        }
        await done;
        reportRestoreProgress(collection, page.length);
      }
    }
    const restoredPrefixCounts = new Map();
    const rememberRestoredPrefixCount = (serializedKey, count) => {
      if (restoredPrefixCounts.has(serializedKey)) restoredPrefixCounts.delete(serializedKey);
      restoredPrefixCounts.set(serializedKey, count);
      if (restoredPrefixCounts.size > LEGACY_PREFIX_RESTORE_SEEN_KEY_LIMIT) {
        restoredPrefixCounts.delete(restoredPrefixCounts.keys().next().value);
      }
    };
    for await (const page of this.#localArchivePages(archiveId, "legacyObservations", ARCHIVE_RESTORE_LEGACY_OBSERVATION_BATCH_SIZE, { consumeStagedLegacyObservationPages, valuesOnly: true })) {
      const db = await this.open();
      if (legacyObservationsWereEmpty) {
        const committedRecords = restoredByCollection.get("legacyObservations") || 0;
        const totalRecords = Math.max(0, Number(archive.counts?.legacyObservations) || 0);
        const restored = await restoreLegacyObservationPageFast(db, page, {
          onProgress,
          recordsProcessed: committedRecords,
          totalRecords,
          restoredPrefixCounts,
          rememberPrefixCount: rememberRestoredPrefixCount,
        });
        if (restored) {
          reportRestoreProgress("legacyObservations", page.length);
          continue;
        }
      }
      const tx = db.transaction(["legacyObservations", "legacyVendorModelPrefixCounts"], "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore("legacyObservations");
      const prefixCounts = tx.objectStore("legacyVendorModelPrefixCounts");
      const prefixDeltas = [];
      const prefixDeltasByLength = new Map();
      const prefixRowsByRequest = new WeakMap();
      let pendingPrefixAdds = 0;
      let pageRecordsQueued = 0;
      const committedRecords = restoredByCollection.get("legacyObservations") || 0;
      const totalRecords = Math.max(0, Number(archive.counts?.legacyObservations) || 0);
      const reportPendingPageProgress = (request) => {
        pageRecordsQueued += 1;
        if (pageRecordsQueued % ARCHIVE_RESTORE_LEGACY_OBSERVATION_PROGRESS_INTERVAL !== 0) return;
        const recordsProcessed = committedRecords + pageRecordsQueued;
        const report = () => {
          request.removeEventListener("success", report);
          request.removeEventListener("error", report);
          onProgress({
            stage: "restoring",
            collection: "legacyObservations",
            recordsProcessed,
            ...(totalRecords > 0 ? { totalRecords } : {}),
            transactionPending: true,
          });
        };
        request.addEventListener("success", report);
        request.addEventListener("error", report);
      };
      const settlePrefixAdd = () => {
        pendingPrefixAdds -= 1;
        if (pendingPrefixAdds !== 0) return;
        // Batch successful additions before updating derived prefix counts.
        // Duplicate primary keys remain additive and do not inflate evidence.
        for (const { key, row, weight, serializedKey } of prefixDeltas) {
          const cachedCount = restoredPrefixCounts.get(serializedKey);
          if (cachedCount !== undefined) {
            const count = cachedCount + weight;
            prefixCounts.put({ ...row, count });
            rememberRestoredPrefixCount(serializedKey, count);
            continue;
          }
          const request = prefixCounts.add({ ...row, count: weight });
          request.onsuccess = () => rememberRestoredPrefixCount(serializedKey, weight);
          request.onerror = (event) => {
            if (request.error?.name !== "ConstraintError") return;
            event.preventDefault();
            event.stopPropagation();
            const existingRequest = prefixCounts.get(key);
            existingRequest.onsuccess = () => {
              const existing = existingRequest.result;
              const count = Number(existing?.count || 0) + weight;
              prefixCounts.put({ ...row, count });
              rememberRestoredPrefixCount(serializedKey, count);
            };
          };
        }
      };
      const applyPrefixRows = (event) => {
        const request = event.target;
        const prefixRows = prefixRowsByRequest.get(request);
        if (!prefixRows) return;
        prefixRowsByRequest.delete(request);
        for (const row of prefixRows) {
          let byPrefix = prefixDeltasByLength.get(row.prefixLength);
          if (!byPrefix) {
            byPrefix = new Map();
            prefixDeltasByLength.set(row.prefixLength, byPrefix);
          }
          let byField = byPrefix.get(row.prefix);
          if (!byField) {
            byField = new Map();
            byPrefix.set(row.prefix, byField);
          }
          let byValue = byField.get(row.field);
          if (!byValue) {
            byValue = new Map();
            byField.set(row.field, byValue);
          }
          const existing = byValue.get(row.value);
          if (existing) {
            existing.row = row;
            existing.weight += row.weight;
          } else {
            const key = [row.prefixLength, row.prefix, row.field, row.value];
            const delta = { key, row, weight: row.weight, serializedKey: JSON.stringify(key) };
            byValue.set(row.value, delta);
            prefixDeltas.push(delta);
          }
        }
        settlePrefixAdd();
      };
      const ignoreDuplicatePrefixAdd = (event) => {
        const request = event.target;
        if (request?.error?.name !== "ConstraintError") return;
        event.preventDefault();
        event.stopPropagation();
        prefixRowsByRequest.delete(request);
        settlePrefixAdd();
      };
      for (const item of page) {
        if (!item?.id) continue;
        if (item.kind === "app_logs") {
          reportPendingPageProgress(addLegacyApplicationLog(store, item));
          continue;
        }
        const prefixRows = item.kind === "vendor_model_history" ? legacyVendorPrefixRows(item) : [];
        const request = store.add(item);
        reportPendingPageProgress(request);
        if (!prefixRows.length) {
          request.onerror = ignoreDuplicateLegacyObservation;
          continue;
        }
        pendingPrefixAdds += 1;
        prefixRowsByRequest.set(request, prefixRows);
        request.onsuccess = applyPrefixRows;
        request.onerror = ignoreDuplicatePrefixAdd;
      }
      await done;
      reportRestoreProgress("legacyObservations", page.length);
    }
    for await (const page of this.#localArchivePages(archiveId, "legacyTaskQueueFiles")) {
      for (const { value: item } of page) {
        if (!item?.id || !item.taskId || !Number.isSafeInteger(item.size) || item.size < 1
          || !Number.isSafeInteger(item.chunkCount) || item.chunkCount < 1 || item.chunkCount > MAX_ARCHIVE_RECORDS) {
          throw new Error("Локальный архив содержит некорректный файл очереди расписания");
        }
        const parts = [];
        let size = 0;
        for (let index = 0; index < item.chunkCount; index += 1) {
          const chunk = await this.#localArchiveRecord(archiveId, "legacyTaskQueueFileChunks", [item.id, index]);
          if (chunk?.id !== item.id || chunk.index !== index || !(chunk.blob instanceof globalThis.Blob)
            || chunk.blob.size !== chunk.size || chunk.size < 1 || chunk.size > SOURCE_FILE_ARCHIVE_CHUNK_BYTES) {
            throw new Error(`Локальный архив повреждён: отсутствует блок файла очереди ${item.id}/${index}`);
          }
          parts.push(chunk.blob);
          size += chunk.size;
        }
        if (size !== item.size) throw new Error(`Локальный архив повреждён: размер файла очереди ${item.id} не совпадает`);
        const blob = new globalThis.Blob(parts, { type: item.type || "application/octet-stream" });
        if (blob.size !== item.size) throw new Error(`Не удалось собрать файл очереди ${item.id}`);
        const db = await this.open();
        const tx = db.transaction(["legacyObservations", "fileHandles"], "readwrite", { durability: "strict" });
        const done = transactionDone(tx);
        const observations = tx.objectStore("legacyObservations");
        const fileHandles = tx.objectStore("fileHandles");
        const observation = await requestResult(observations.get(item.id));
        if (!observation || observation.kind !== "task_file_queue" || String(observation.payload?.taskId || "") !== item.taskId) {
          try { tx.abort(); } catch {}
          await done.catch(() => {});
          throw new Error(`Файл очереди ${item.id} потерял связь с записью расписания`);
        }
        const referencedFile = observation.payload?.localBlobKey
          ? await requestResult(fileHandles.get(String(observation.payload.localBlobKey)))
          : null;
        if ((typeof observation.payload?.contentBase64 === "string" && observation.payload.contentBase64)
          || referencedFile?.file instanceof globalThis.Blob) {
          await done;
          continue;
        }
        const baseKey = `legacyQueueFile:${item.id}`;
        const key = await requestResult(fileHandles.get(baseKey)) ? `${baseKey}:archive:${archiveId}` : baseKey;
        observation.payload = {
          ...observation.payload,
          localBlobKey: key,
          contentAvailable: false,
          contentRetainedLocally: true,
        };
        observations.put(observation);
        fileHandles.put({ key, file: blob, filename: item.filename, size: item.size, taskId: item.taskId, createdAt: observation.observedAt });
        await done;
      }
      reportRestoreProgress("legacyTaskQueueFiles", page.length);
    }
    for await (const page of this.#localArchivePages(archiveId, "smartroomRoomMappings")) {
      for (const { value: item } of page) {
        const key = item?.smartroomIdKey || keyText(item?.smartroomId);
        if (!key || !item.sourceFinalId || !item.createdAt) continue;
        const db = await this.open();
        const tx = db.transaction("smartroomRoomMappings", "readwrite");
        const store = tx.objectStore("smartroomRoomMappings");
        const existing = await requestResult(store.get(key));
        if (!existing || (Date.parse(item.createdAt) || 0) > (Date.parse(existing.createdAt) || 0)) store.put({ ...item, smartroomIdKey: key });
        await transactionDone(tx);
      }
      reportRestoreProgress("smartroomRoomMappings", page.length);
    }

    for await (const page of this.#localArchivePages(archiveId, "originalFiles")) {
      const db = await this.open();
      const tx = db.transaction("originalFiles", "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore("originalFiles");
      for (const { value: item } of page) {
        if (!item?.snapshotId || !["main", "smartroom", "ddio"].includes(item.role) || !item.blob) continue;
        if (!await requestResult(store.get([item.snapshotId, item.role]))) store.put(item);
      }
      await done;
      reportRestoreProgress("originalFiles", page.length);
    }

    for await (const page of this.#localArchivePages(archiveId, "singleAnalyses")) {
      for (const { value: analysis } of page) {
        const db = await this.open();
        const lookupTx = db.transaction("singleAnalyses", "readonly");
        const existing = await requestResult(lookupTx.objectStore("singleAnalyses").get(analysis.id));
        await transactionDone(lookupTx);
        if (existing) continue;
        const tx = db.transaction(["archiveRecords", "singleAnalyses", "singleAnalysisChunks"], "readwrite", { durability: "strict" });
        const done = transactionDone(tx);
        const staged = tx.objectStore("archiveRecords");
        const analyses = tx.objectStore("singleAnalyses");
        const chunks = tx.objectStore("singleAnalysisChunks");
        await new Promise((resolve, reject) => {
          let index = 0;
          const fail = (error) => { try { tx.abort(); } catch {} reject(error); };
          const next = () => {
            if (index >= analysis.chunkCount) {
              analyses.add(analysis);
              resolve();
              return;
            }
            const current = index++;
            const request = staged.get([archiveId, "singleAnalysisChunks", JSON.stringify([analysis.id, current])]);
            request.onerror = () => fail(request.error || new Error("Не удалось восстановить блок анализа"));
            request.onsuccess = () => {
              const chunk = request.result?.value;
              if (!chunk || chunk.analysisId !== analysis.id || chunk.index !== current) return fail(new Error("Архив неполон: отсутствует блок анализа"));
              chunks.add(chunk);
              next();
            };
          };
          next();
        });
        await done;
      }
      reportRestoreProgress("singleAnalyses", page.length);
    }

    for await (const page of this.#localArchivePages(archiveId, EXTERNAL_ARCHIVE_MARKER_COLLECTION)) {
      const tx = inventoryDb.transaction("archives", "readwrite");
      const done = transactionDone(tx);
      const store = tx.objectStore("archives");
      for (const { value: { id, name, createdAt, hiddenSnapshotIds } } of page) {
        const request = store.add({
          id, name, createdAt, hiddenSnapshotIds, status: "ready", externalFile: true,
          snapshotCount: hiddenSnapshotIds.length, recordCount: 0,
        });
        request.onerror = (event) => {
          if (request.error?.name !== "ConstraintError") return;
          event.preventDefault();
          event.stopPropagation();
        };
      }
      await done;
      reportRestoreProgress(EXTERNAL_ARCHIVE_MARKER_COLLECTION, page.length);
    }

    const snapshotDb = await this.open();
    const snapshotTx = snapshotDb.transaction(["snapshots", "settings", "analyticsCache"], "readwrite", { durability: "strict" });
    const snapshotDone = transactionDone(snapshotTx);
    void snapshotDone.catch(() => {});
    const snapshotStore = snapshotTx.objectStore("snapshots");
    const settings = snapshotTx.objectStore("settings");
    const oldActiveId = (await requestResult(settings.get("activeSnapshotId")))?.value;
    const snapshotCountPromise = requestResult(snapshotStore.count());
    let active = null;
    let newest = null;
    await new Promise((resolve, reject) => {
      const newestRequest = snapshotStore.openCursor();
      newestRequest.onerror = () => reject(newestRequest.error);
      newestRequest.onsuccess = () => {
        const cursor = newestRequest.result;
        if (!cursor) { resolve(); return; }
        const metadata = cursor.value;
        if (isFinalSnapshot(metadata)) {
          if (metadata.id === oldActiveId) active = metadata;
          if (!newest
            || String(metadata.createdAt || "").localeCompare(String(newest.createdAt || "")) > 0
            || (String(metadata.createdAt || "") === String(newest.createdAt || "")
              && String(metadata.id || "").localeCompare(String(newest.id || "")) > 0)) newest = metadata;
        }
        cursor.continue();
      };
    });
    const snapshotCount = Number(await snapshotCountPromise || 0);
    const selected = active && (Date.parse(active.createdAt || "") || 0) >= (Date.parse(newest?.createdAt || "") || 0)
      ? active : newest;
    const selectedActiveId = preserveActiveSnapshot && active && isFinalSnapshot(active) ? active.id : selected?.id || "";
    settings.put({ key: "activeSnapshotId", value: selectedActiveId });
    snapshotTx.objectStore("analyticsCache").clear();
    await snapshotDone;
    return { snapshotCount, activeSnapshotId: selectedActiveId };
  }

  async *#archiveJsonChunks(archiveId = "", { readLegacyTaskQueueFile, snapshotIds = null } = {}) {
    yield `{"format":"MAC_ANALYZER_NEXT_ARCHIVE","version":1,"exportedAt":${JSON.stringify(new Date().toISOString())},"snapshots":[`;
    let firstSnapshot = true;
    let selectedCount = 0;
    const relatedDevices = new Set();
    const exportedFinalIds = new Set();
    const snapshots = archiveId ? this.#localArchivePages(archiveId, "snapshots") : this.#recordPages("snapshots");
    for await (const page of snapshots) {
      for (const entry of page) {
        const metadata = archiveId ? entry.value : entry;
        if (snapshotIds && (!snapshotIds.has(metadata.id) || !isFinalSnapshot(metadata))) continue;
        selectedCount += 1;
        if (!snapshotIds && isFinalSnapshot(metadata)) exportedFinalIds.add(metadata.id);
        if (!firstSnapshot) yield ",";
        firstSnapshot = false;
        const prefix = JSON.stringify(metadata);
        yield `${prefix.slice(0, -1)},"devices":[`;
        const { chunkCount, deviceCount } = snapshotChunkLayout(metadata);
        let firstDevice = true;
        for (let index = 0; index < chunkCount; index += 1) {
          let chunk;
          if (archiveId) chunk = await this.#localArchiveRecord(archiveId, "snapshotChunks", [metadata.stageKey ?? metadata.id, index]);
          else {
            const db = await this.open();
            const tx = db.transaction("snapshotChunks", "readonly");
            chunk = await requestResult(tx.objectStore("snapshotChunks").get([metadata.id, index]));
            await transactionDone(tx);
          }
          for (const device of checkedSnapshotChunk(chunk, index, deviceCount)) {
            if (snapshotIds && device.id != null) relatedDevices.add(String(device.id));
            if (!firstDevice) yield ",";
            firstDevice = false;
            yield JSON.stringify(device);
          }
        }
        yield "]}";
      }
    }
    if (snapshotIds && selectedCount !== snapshotIds.size) throw new Error("Состав снимков изменился во время архивирования");
    yield "]";
    const collections = snapshotIds ? ["history", "inventory", "switchAddressEvidence", "dataQualityReports"]
      : [...PORTABLE_ARCHIVE_RECORD_COLLECTIONS, EXTERNAL_ARCHIVE_MARKER_COLLECTION];
    for (const property of collections) {
      yield `,"${property}":[`;
      let first = true;
      const markers = property === EXTERNAL_ARCHIVE_MARKER_COLLECTION;
      const pages = archiveId ? this.#localArchivePages(archiveId, property) : this.#recordPages(markers ? "archives" : property);
      for await (const page of pages) {
        for (const entry of page) {
          let record = archiveId ? entry.value : entry;
          if (markers) {
            if (!archiveId && (!record.externalFile || record.status !== "ready")) continue;
            const hiddenSnapshotIds = (record.hiddenSnapshotIds || []).filter((id) => exportedFinalIds.has(id));
            if (!hiddenSnapshotIds.length) continue;
            const { id, name, createdAt } = record;
            record = { id, name, createdAt, hiddenSnapshotIds };
          }
          if (snapshotIds) {
            if (property === "inventory" ? !relatedDevices.has(String(record.id)) : !snapshotIds.has(record.snapshotId)) continue;
            if (property === "history" && record.deviceId != null) relatedDevices.add(String(record.deviceId));
          }
          if (!first) yield ",";
          first = false;
          yield JSON.stringify(property === "legacyObservations" ? legacyObservationArchiveRecord(record) : record);
        }
      }
      yield "]";
    }
    yield `,"originalFiles":[`;
    let firstOriginal = true;
    const originalPages = archiveId ? this.#localArchivePages(archiveId, "originalFiles") : this.#recordPages("originalFiles");
    for await (const page of originalPages) {
      for (const entry of page) {
        const record = archiveId ? entry.value : entry;
        if (snapshotIds && !snapshotIds.has(record.snapshotId)) continue;
        const { blob, ...metadata } = record;
        if (!blob || typeof blob.slice !== "function" || Number(blob.size) !== Number(metadata.size)) throw new Error(`Оригинал ${metadata.name || metadata.role} повреждён и не может быть экспортирован`);
        if (!firstOriginal) yield ",";
        firstOriginal = false;
        const prefix = JSON.stringify(metadata);
        yield `${prefix.slice(0, -1)},"chunks":[`;
        let firstChunk = true;
        for (let offset = 0; offset < blob.size; offset += SOURCE_FILE_ARCHIVE_CHUNK_BYTES) {
          if (!firstChunk) yield ",";
          firstChunk = false;
          const bytes = new Uint8Array(await blob.slice(offset, offset + SOURCE_FILE_ARCHIVE_CHUNK_BYTES).arrayBuffer());
          yield JSON.stringify(bytesToBase64(bytes));
        }
        yield "]}";
      }
    }
    yield "]";
    if (snapshotIds) { yield "}"; return; }
    yield `,"legacyTaskQueueFiles":[`;
    let firstQueueFile = true;
    const writeQueueFile = async function* (metadata, readChunk) {
      if (!firstQueueFile) yield ",";
      firstQueueFile = false;
      const { chunkCount: _chunkCount, ...archiveMetadata } = metadata;
      const prefix = JSON.stringify(archiveMetadata);
      yield `${prefix.slice(0, -1)},"chunks":[`;
      for (let index = 0; index < metadata.chunkCount; index += 1) {
        const blob = await readChunk(index);
        if (!blob || !Number.isSafeInteger(blob.size) || typeof blob.arrayBuffer !== "function"
          || blob.size < 1 || blob.size > SOURCE_FILE_ARCHIVE_CHUNK_BYTES) {
          throw new Error(`Файл очереди ${metadata.filename} повреждён: отсутствует блок ${index + 1}`);
        }
        if (index) yield ",";
        const bytes = new Uint8Array(await blob.arrayBuffer());
        yield JSON.stringify(bytesToBase64(bytes));
      }
      yield "]}";
    };
    if (archiveId) {
      for await (const page of this.#localArchivePages(archiveId, "legacyTaskQueueFiles")) {
        for (const { value: metadata } of page) {
          if (!metadata?.id || !metadata.taskId || !metadata.filename || !Number.isSafeInteger(metadata.size)
            || metadata.size < 1 || metadata.size > MAX_SOURCE_FILE_BYTES || !Number.isSafeInteger(metadata.chunkCount) || metadata.chunkCount < 1) {
            throw new Error("Локальный архив содержит некорректные метаданные файла очереди");
          }
          let actualSize = 0;
          yield* writeQueueFile(metadata, async (index) => {
            const chunk = await this.#localArchiveRecord(archiveId, "legacyTaskQueueFileChunks", [metadata.id, index]);
            if (chunk?.id !== metadata.id || chunk.index !== index || chunk.size !== chunk.blob?.size) throw new Error("Локальный архив содержит повреждённый блок файла очереди");
            actualSize += chunk.size;
            return chunk.blob;
          });
          if (actualSize !== metadata.size) throw new Error(`Размер файла очереди ${metadata.filename} в локальном архиве не совпадает`);
        }
      }
    } else {
      for await (const page of this.#recordPages("legacyObservations")) {
        for (const observation of page) {
          if (observation?.kind !== "task_file_queue") continue;
          let local = observation.payload?.localBlobKey ? await this.legacyTaskQueueLocalFile(observation.id) : null;
          if (!local && typeof observation.payload?.contentBase64 === "string" && observation.payload.contentBase64.length) {
            const blob = createBase64FileView(observation.payload.contentBase64, {
              name: observation.payload.filename || "queued-file",
              type: observation.payload.type || "application/octet-stream",
            });
            local = { id: observation.id, taskId: String(observation.payload.taskId || ""), filename: observation.payload.filename, blob };
          }
          if (!local && observation.payload?.contentRetainedInSourceDatabase && !observation.payload?.contentAvailable) {
            const source = await this.legacySqliteSourceForTask(String(observation.payload.taskId || ""));
            if (!source || typeof readLegacyTaskQueueFile !== "function") {
              throw new Error(`Файл очереди ${observation.payload.filename || observation.id} хранится в исходной SQLite-базе и не может быть включён без доступного локального reader`);
            }
            local = await readLegacyTaskQueueFile(source, observation);
          }
          if (!local?.blob) continue;
          if (!Number.isSafeInteger(local.blob.size) || local.blob.size < 1 || local.blob.size > MAX_SOURCE_FILE_BYTES) {
            throw new Error(`Файл очереди ${observation.payload.filename || observation.id} отсутствует или превышает лимит portable-архива 64 МиБ`);
          }
          const metadata = {
            id: local.id || observation.id,
            taskId: local.taskId || String(observation.payload.taskId || ""),
            filename: local.filename || observation.payload.filename || "queued-file",
            type: String(local.blob.type || "application/octet-stream"),
            size: local.blob.size,
            chunkCount: Math.ceil(local.blob.size / SOURCE_FILE_ARCHIVE_CHUNK_BYTES),
          };
          yield* writeQueueFile(metadata, async (index) => local.blob.slice(index * SOURCE_FILE_ARCHIVE_CHUNK_BYTES, Math.min(local.blob.size, (index + 1) * SOURCE_FILE_ARCHIVE_CHUNK_BYTES), metadata.type));
        }
      }
    }
    yield "]";
    yield "}";
  }

  exportArchiveStream(options = {}) {
    return this.#streamArchive(this.#archiveJsonChunks("", options));
  }

  exportSnapshotArchiveStream(snapshotIds) {
    const selected = new Set(snapshotIds);
    if (!selected.size) throw new Error("Выберите хотя бы один снимок для архивирования");
    return this.exportArchiveStream({ snapshotIds: selected });
  }

  async *#referenceArchiveJsonChunks() {
    const exportedAt = new Date().toISOString();
    const activeId = await this.getSetting("activeSnapshotId", "");
    let activeSnapshot = null;
    let newestSnapshot = null;
    let requiresLegacySort = false;
    const canonicalSortableDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    for await (const page of this.#recordPages("snapshots", 500)) {
      for (const snapshot of page) {
        if (!isFinalSnapshot(snapshot)) continue;
        const createdAt = snapshot.createdAt;
        const createdAtText = String(createdAt || "");
        if (createdAt && (typeof createdAt !== "string" || !canonicalSortableDate.test(createdAt) || normalizeDate(createdAt) !== createdAt)) {
          requiresLegacySort = true;
        }
        if (snapshot.id === activeId) activeSnapshot = snapshot;
        if (!newestSnapshot || createdAtText.localeCompare(String(newestSnapshot.createdAt || "")) >= 0) newestSnapshot = snapshot;
      }
    }
    const current = activeSnapshot || newestSnapshot || null;
    const finalSnapshotsInExportOrder = async function* (database) {
      if (requiresLegacySort) {
        const legacyRows = [];
        for await (const page of database.#recordPages("snapshots", 500)) {
          for (const snapshot of page) if (isFinalSnapshot(snapshot)) legacyRows.push(snapshot);
        }
        legacyRows.sort((left, right) => String(left.createdAt || "").localeCompare(String(right.createdAt || "")));
        yield* legacyRows;
        return;
      }
      for await (const page of database.#recordPages("snapshots", 500)) {
        for (const snapshot of page) {
          if (isFinalSnapshot(snapshot) && !snapshot.createdAt) yield snapshot;
        }
      }
      for await (const page of database.#recordIndexPages("snapshots", "by_created_id", 500)) {
        for (const snapshot of page) {
          if (isFinalSnapshot(snapshot) && typeof snapshot.createdAt === "string" && snapshot.createdAt) yield snapshot;
        }
      }
    };
    const latestAnalysis = (await this.listSingleAnalyses({ page: 1, limit: 1 })).rows[0] || null;
    const dashboard = await this.getSetting("analyticsDashboardSettings", {});
    const widgets = dashboard?.widgets && typeof dashboard.widgets === "object" ? dashboard.widgets : {};
    const legacyDashboard = {
      autoRefresh: dashboard?.autoRefresh === true,
      refreshInterval: Number(dashboard?.refreshIntervalSeconds) || 60,
      query: text(dashboard?.filters?.query),
      vendor: text(dashboard?.filters?.manufacturer),
      room: text(dashboard?.filters?.room),
      status: normalizeDashboardFilters(dashboard?.filters).status,
      changeMode: dashboard?.comparisonMode === "period" ? "period" : "snapshots",
      changeDateFrom: text(dashboard?.comparisonDateFrom),
      changeDateTo: text(dashboard?.comparisonDateTo),
      visibleCards: {
        total: widgets["kpi:devices"] !== false,
        changed: widgets["kpi:modified"] !== false,
        missing: widgets["kpi:absent"] !== false,
        unchanged: widgets["kpi:unchanged"] !== false,
        vendors: widgets["kpi:manufacturers"] !== false,
        rooms: widgets["kpi:rooms"] !== false,
      },
      visibleCharts: {
        dynamics: widgets["chart:totals"] !== false,
        vendors: widgets["chart:vendors"] !== false,
        fields: widgets["chart:fields"] !== false,
        missing: widgets["chart:absent-vendors"] !== false,
        presenceChurn: widgets["chart:presence-churn"] !== false,
      },
    };
    const workspace = {
      theme: await this.getSetting("theme", "light"),
      dashboardSettings: legacyDashboard,
      historyEnrichmentSettings: normalizeHistoryEnrichmentSettings(await this.getSetting(
        "historyEnrichmentSettings", await this.getSetting("legacyAppSetting:historyEnrichment", DEFAULT_HISTORY_ENRICHMENT_SETTINGS),
      )),
      ipEnrichmentSettings: normalizeIpEnrichmentSettings(await this.getSetting("ipEnrichmentSettings", {})),
      files: normalizeLegacyWorkspaceFiles(await this.getSetting("legacyAppSetting:sourceFiles", [])),
      vendorDetectorSettings: await this.getSetting("vendorDetectorSettings", {}),
      ipMappings: await this.ipAddressMappings(),
      ...referenceArchiveColumnLayout(await this.getSetting("inventoryColumnConfig", null)),
    };
    const snapshotMetadata = (snapshot) => ({
      id: String(snapshot.id),
      name: String(snapshot.name || ""),
      source: String(snapshot.source || ""),
      kind: "Final",
      fileCreatedAt: String(snapshot.fileCreatedAt || snapshot.createdAt || ""),
      savedAt: String(snapshot.createdAt || ""),
      deviceCount: Number(snapshot.deviceCount || 0),
      invalidCount: Number(snapshot.invalidCount || 0),
    });
    const writeSnapshotDevices = async function* (database, snapshot) {
      const chunkCount = Number(snapshot.chunkCount ?? Math.ceil(Number(snapshot.deviceCount || 0) / CHUNK_SIZE));
      let first = true;
      for (let index = 0; index < chunkCount; index += 1) {
        const db = await database.open();
        const tx = db.transaction("snapshotChunks", "readonly");
        const chunk = await requestResult(tx.objectStore("snapshotChunks").get([snapshot.id, index]));
        await transactionDone(tx);
        if (!chunk || chunk.snapshotId !== snapshot.id || chunk.index !== index || !Array.isArray(chunk.devices)) {
          throw new Error(`Final ${snapshot.name || snapshot.id}: отсутствует блок ${index + 1} из ${chunkCount}`);
        }
        for (const device of chunk.devices) {
          if (!first) yield ",";
          first = false;
          yield JSON.stringify(referenceArchiveDevice(device));
        }
      }
    };
    const writeSingleAnalysisRows = async function* (database, metadata, field) {
      let first = true;
      for await (const rows of database.#singleAnalysisFieldChunks(metadata, field)) {
        for (const row of rows) {
          if (!first) yield ",";
          first = false;
          yield JSON.stringify(field === "devices" ? referenceArchiveDevice(row) : row);
        }
      }
    };
    const writeWorkspaceRules = async function* (database, storeName, fieldName) {
      let first = true;
      for await (const page of database.#recordPages(storeName)) {
        for (const item of page) {
          if (storeName === "oui" && item.source === "Встроенный IEEE OUI") continue;
          const prefix = text(item.prefix);
          const value = text(item[fieldName]);
          if (!prefix || !value) continue;
          if (!first) yield ",";
          first = false;
          yield `${JSON.stringify(prefix)}:${JSON.stringify(value)}`;
        }
      }
    };

    yield `{"format":"mac-analyzer-full-json","version":2,"exportedAt":${JSON.stringify(exportedAt)},"analytics":{},"workspace":${JSON.stringify(workspace).slice(0, -1)},"localVendorMappings":{`;
    yield* writeWorkspaceRules(this, "oui", "vendor");
    yield `},"localModelMappings":{`;
    yield* writeWorkspaceRules(this, "mac5Models", "model");
    yield `}} ,"currentDevices":[`;
    if (latestAnalysis) yield* writeSingleAnalysisRows(this, latestAnalysis, "devices");
    else if (current) yield* writeSnapshotDevices(this, current);
    yield `],"allDevices":[`;
    let firstInventory = true;
    for await (const page of this.#recordPages("inventory")) {
      for (const device of page) {
        if (!firstInventory) yield ",";
        firstInventory = false;
        yield JSON.stringify(referenceArchiveDevice(device));
      }
    }
    yield `],"invalidRows":[`;
    if (latestAnalysis) yield* writeSingleAnalysisRows(this, latestAnalysis, "invalid");
    yield `],"movementHistory":[`;
    let firstMovement = true;
    for await (const page of this.#recordPages("history")) {
      for (const movement of page) {
        if (!firstMovement) yield ",";
        firstMovement = false;
        const type = movement.type === "added" ? "Добавлено" : movement.type === "absent" ? "Отсутствует" : "Изменено";
        yield JSON.stringify({
          ...movement,
          type,
          field: String(movement.field || ""),
          before: movement.oldValue ?? movement.before ?? "",
          after: movement.newValue ?? movement.after ?? "",
          changedAt: String(movement.timestamp || movement.createdAt || ""),
        });
      }
    }
    yield `],"snapshots":[`;
    let firstSnapshot = true;
    for await (const snapshot of finalSnapshotsInExportOrder(this)) {
      if (!firstSnapshot) yield ",";
      firstSnapshot = false;
      yield `{"metadata":${JSON.stringify(snapshotMetadata(snapshot))},"devices":[`;
      yield* writeSnapshotDevices(this, snapshot);
      yield `]}`;
    }
    yield "]}";
  }

  exportReferenceArchiveStream() {
    return this.#streamArchive(this.#referenceArchiveJsonChunks());
  }

  async exportLocalArchiveStream(archiveId, options = {}) {
    const record = await this.#localArchiveMetadata(archiveId);
    if (!record) throw new Error("Локальный архив не найден или ещё не готов");
    return this.#streamArchive(this.#archiveJsonChunks(archiveId, options));
  }

  #streamArchive(iterator) {
    const encoder = new globalThis.TextEncoder();
    let byteCount = 0;
    return new globalThis.ReadableStream({
      async pull(controller) {
        try {
          const parts = [];
          let size = 0;
          let done = false;
          while (size < ARCHIVE_STREAM_BUFFER_CHARS) {
            const result = await iterator.next();
            if (result.done) { done = true; break; }
            parts.push(result.value);
            size += result.value.length;
          }
          if (parts.length) {
            const chunk = encoder.encode(parts.join(""));
            byteCount += chunk.byteLength;
            if (byteCount > MAX_PORTABLE_ARCHIVE_BYTES) throw new Error("Portable archive превышает лимит 4 ГиБ");
            controller.enqueue(chunk);
          }
          if (done) controller.close();
        } catch (error) {
          controller.error(error);
          await iterator.return().catch(() => {});
        }
      },
      cancel() {
        return iterator.return();
      },
    });
  }

  async importArchive(archive) {
    validateArchive(archive);
    const archivedQueueFiles = new Map();
    for (const item of archive.legacyTaskQueueFiles || []) {
      // validateArchive has already checked every encoded chunk and its total
      // size. Keep the encoded source reference and materialize one Blob only
      // if the corresponding observation can actually be restored.
      archivedQueueFiles.set(item.id, item);
    }
    const snapshots = Array.isArray(archive.snapshots) ? archive.snapshots : [];
    const activeId = await this.getSetting("activeSnapshotId", "");
    const incomingSnapshotIds = new Set();
    const snapshotTimes = new Map();
    let importedNewest = null;
    for (const snapshot of snapshots) {
      if (!snapshot || typeof snapshot.id !== "string" || !Array.isArray(snapshot.devices)) continue;
      incomingSnapshotIds.add(snapshot.id);
      snapshotTimes.set(snapshot.id, String(snapshot.createdAt || ""));
      if (isFinalSnapshot(snapshot) && (!importedNewest
        || String(snapshot.createdAt || "").localeCompare(String(importedNewest.createdAt || "")) >= 0)) {
        importedNewest = snapshot;
      }
    }

    const db = await this.open();
    const metadataTx = db.transaction("snapshots", "readonly");
    const metadataDone = transactionDone(metadataTx);
    const pendingSnapshotIds = new Set(incomingSnapshotIds);
    let activeMetadata = null;
    let newestLocalMetadata = null;
    const metadataRequest = metadataTx.objectStore("snapshots").openCursor();
    metadataRequest.onsuccess = () => {
      const cursor = metadataRequest.result;
      if (!cursor) return;
      const metadata = cursor.value;
      if (pendingSnapshotIds.has(metadata.id)) pendingSnapshotIds.delete(metadata.id);
      if (isFinalSnapshot(metadata)) {
        const summary = { id: metadata.id, createdAt: String(metadata.createdAt || "") };
        if (metadata.id === activeId) activeMetadata = summary;
        if (!newestLocalMetadata
          || summary.createdAt.localeCompare(newestLocalMetadata.createdAt) > 0
          || (summary.createdAt === newestLocalMetadata.createdAt && String(summary.id).localeCompare(String(newestLocalMetadata.id)) > 0)) {
          newestLocalMetadata = summary;
        }
      }
      cursor.continue();
    };
    await metadataDone;
    const localMetadata = !activeMetadata || (Date.parse(newestLocalMetadata?.createdAt || "") || 0) > (Date.parse(activeMetadata.createdAt || "") || 0)
      ? newestLocalMetadata
      : activeMetadata;
    const localTime = Date.parse(localMetadata?.createdAt || "") || 0;
    const importedTime = Date.parse(importedNewest?.createdAt || "") || 0;
    const selectedActiveId = localMetadata && localTime >= importedTime
      ? localMetadata.id
      : importedNewest && importedNewest.id ? importedNewest.id : activeId;
    for (const snapshot of snapshots) {
      if (snapshot && typeof snapshot.id === "string" && Array.isArray(snapshot.devices)
        && pendingSnapshotIds.delete(snapshot.id)) {
        await this.saveFinal({ ...snapshot, comparison: null, activate: false, updateInventory: false });
      }
    }
    for (const archivedFile of archive.originalFiles || []) {
      if (await this.getOriginalFile(archivedFile.snapshotId, archivedFile.role)) continue;
      const chunks = archivedFile.chunks.map(base64ToBytes);
      const blob = new globalThis.Blob(chunks, { type: archivedFile.type || "application/octet-stream" });
      await this.saveOriginalFiles(archivedFile.snapshotId, [{
        role: archivedFile.role,
        file: {
          name: archivedFile.name,
          type: archivedFile.type || "application/octet-stream",
          size: blob.size,
          lastModified: archivedFile.lastModified || 0,
          slice: (...args) => blob.slice(...args),
        },
      }]);
    }
    const tx = db.transaction(["inventory", "history", "settings", "knownModels", "oui", "switchAddressEvidence", "mac5Models", "smartroomRoomMappings", "singleAnalyses", "singleAnalysisChunks", "legacyObservations", "legacyVendorModelPrefixCounts", "fileHandles", "dataQualityReports", "legacySmartroomRoomMappings"], "readwrite");
    const inventoryStore = tx.objectStore("inventory");
    for (const item of archive.inventory || []) {
      if (!item?.id) continue;
      const existing = await requestResult(inventoryStore.get(item.id));
      const inventoryRecord = mergeInventoryObservations(existing, item);
      inventoryRecord.id = item.id;
      inventoryRecord.deviceIdKey = keyText(inventoryRecord.deviceId);
      inventoryRecord.serialKey = keyText(inventoryRecord.serial);
      for (const field of INVENTORY_SORT_FIELDS) if (inventoryRecord[field] === null || inventoryRecord[field] === undefined) inventoryRecord[field] = "";
      inventoryStore.put(setInventoryAlternateMacKeys(inventoryRecord));
    }
    const historyStore = tx.objectStore("history");
    const historyWasEmpty = await requestResult(historyStore.count()) === 0;
    for (const item of archive.history || []) {
      if (!item || typeof item !== "object") continue;
      const normalized = { ...item, macKey: normalizeMac(item.mac), timestamp: String(item.timestamp || item.createdAt || snapshotTimes.get(item.snapshotId) || "") };
      if (historyWasEmpty && item.id !== undefined && item.id !== null) {
        // validateArchive rejects repeated stable IDs, so an empty destination
        // can restore these records directly without serial per-row lookups.
        historyStore.put(normalized);
        continue;
      }
      const existing = item.id === undefined || item.id === null ? null : await requestResult(historyStore.get(item.id));
      const needsContentMatch = item.id === undefined || item.id === null || Boolean(existing);
      const duplicateById = existing && historyEventFingerprint(existing) === historyEventFingerprint(normalized);
      const duplicate = duplicateById || (!duplicateById && needsContentMatch && await hasHistoryEvent(historyStore, normalized));
      if (!duplicate) {
        if (item.id === undefined || item.id === null || !existing) historyStore.put(normalized);
        else {
          const { id: _archiveId, ...withoutArchiveId } = normalized;
          historyStore.add(withoutArchiveId);
        }
      }
    }
    const settingsStore = tx.objectStore("settings");
    const sourceSwitchAddressResetAt = Number((archive.settings || []).find(({ key }) => key === "switchAddressResetAt")?.value || 0);
    const destinationSwitchAddressResetAt = Number((await requestResult(settingsStore.get("switchAddressResetAt")))?.value || 0);
    const acceptSwitchAddresses = sourceSwitchAddressResetAt >= destinationSwitchAddressResetAt;
    await mergeMainMacBuckets(settingsStore, archivedMainMacBuckets(archive.settings || []));
    await mergeMainMacBuckets(settingsStore, archivedMainMacBuckets(archive.settings || [], SMARTROOM_MAC_BUCKET_PREFIX), "");
    for (const item of archive.settings || []) {
      if (item?.key === MAIN_MAC_TOTAL_KEY || item?.key?.startsWith(MAIN_MAC_BUCKET_PREFIX) || item?.key?.startsWith(SMARTROOM_MAC_BUCKET_PREFIX)) continue;
      if (item?.key === "ipAddressMappings" && !acceptSwitchAddresses) continue;
      if (item?.key && !(await requestResult(settingsStore.get(item.key)))) settingsStore.put(item);
    }
    const modelStore = tx.objectStore("knownModels");
    for (const item of archive.knownModels || []) if (item?.mac && !(await requestResult(modelStore.get(item.mac)))) modelStore.put(item);
    const ouiStore = tx.objectStore("oui");
    for (const item of archive.oui || []) if (item?.prefix && !(await requestResult(ouiStore.get(item.prefix)))) ouiStore.put(item);
    const evidenceStore = tx.objectStore("switchAddressEvidence");
    for (const item of archive.switchAddressEvidence || []) if (acceptSwitchAddresses && item?.switchIp && item?.address && item?.snapshotId) {
      const key = [item.switchIp, item.address, item.snapshotId];
      if (!await requestResult(evidenceStore.get(key))) evidenceStore.put(item);
    }
    const roomMappingStore = tx.objectStore("smartroomRoomMappings");
    for (const item of archive.smartroomRoomMappings || []) {
      const key = item?.smartroomIdKey || keyText(item?.smartroomId);
      if (!key || !item.sourceFinalId || !item.createdAt) continue;
      const existing = await requestResult(roomMappingStore.get(key));
      if (!existing || (Date.parse(item.createdAt) || 0) > (Date.parse(existing.createdAt) || 0)) roomMappingStore.put({ ...item, smartroomIdKey: key });
    }
    const mac5Store = tx.objectStore("mac5Models");
    for (const item of archive.mac5Models || []) if (!(await requestResult(mac5Store.get(item.prefix)))) mac5Store.put(item);
    const singleAnalysisStore = tx.objectStore("singleAnalyses");
    const singleAnalysisChunksStore = tx.objectStore("singleAnalysisChunks");
    const importedAnalysisIds = new Set();
    for (const item of archive.singleAnalyses || []) {
      if (!await requestResult(singleAnalysisStore.get(item.id))) {
        singleAnalysisStore.put(item);
        importedAnalysisIds.add(item.id);
      }
    }
    for (const item of archive.singleAnalysisChunks || []) {
      if (importedAnalysisIds.has(item.analysisId)) singleAnalysisChunksStore.put(item);
    }
    const legacyObservationStore = tx.objectStore("legacyObservations");
    const legacyPrefixCountStore = tx.objectStore("legacyVendorModelPrefixCounts");
    const fileHandleStore = tx.objectStore("fileHandles");
    const restoreQueueFile = async (observation, archivedFile) => {
      if (observation?.kind !== "task_file_queue" || String(observation.payload?.taskId || "") !== archivedFile.taskId
        || String(observation.payload?.filename || "") !== archivedFile.filename
        || (typeof observation.payload?.contentBase64 === "string" && observation.payload.contentBase64)
        || observation.payload?.localBlobKey) return false;
      const parts = archivedFile.chunks.map(base64ToBytes);
      const blob = new globalThis.Blob(parts, { type: archivedFile.type || "application/octet-stream" });
      if (blob.size !== archivedFile.size) throw new Error("Размер файла очереди в архиве не совпадает");
      const baseKey = `legacyQueueFile:${observation.id}`;
      const key = await requestResult(fileHandleStore.get(baseKey)) ? `${baseKey}:archive:${crypto.randomUUID()}` : baseKey;
      observation.payload = { ...observation.payload, localBlobKey: key, contentAvailable: false, contentRetainedLocally: true };
      legacyObservationStore.put(observation);
      fileHandleStore.put({ key, file: blob, filename: archivedFile.filename, size: archivedFile.size, taskId: archivedFile.taskId, createdAt: observation.observedAt });
      return true;
    };
    for (const rawItem of archive.legacyObservations || []) {
      const item = legacyObservationImportRecord(rawItem);
      if (!item?.id) continue;
      const existing = await requestResult(legacyObservationStore.get(item.id));
      const archivedFile = archivedQueueFiles.get(item.id);
      if (!existing) {
        if (archivedFile) await restoreQueueFile(item, archivedFile);
        legacyObservationStore.put(item);
        await incrementLegacyVendorPrefixCounts(legacyPrefixCountStore, item);
      } else if (archivedFile) {
        await restoreQueueFile(existing, archivedFile);
      }
    }
    const qualityReportStore = tx.objectStore("dataQualityReports");
    for (const item of archive.dataQualityReports || []) if (item?.id && !(await requestResult(qualityReportStore.get(item.id)))) qualityReportStore.put(item);
    const legacySmartroomStore = tx.objectStore("legacySmartroomRoomMappings");
    for (const item of archive.legacySmartroomRoomMappings || []) {
      const existing = await requestResult(legacySmartroomStore.get(item.id));
      if (!existing || (Date.parse(item.updatedAt) || 0) > (Date.parse(existing.updatedAt) || 0)) legacySmartroomStore.put(item);
    }
    settingsStore.put({ key: "activeSnapshotId", value: selectedActiveId || "" });
    await transactionDone(tx);
  }

  async importArchiveEvents(header, events, {
    preserveActiveSnapshot = false,
    allowDuplicateInventoryIds = false,
    onProgress = () => {},
    signal,
    maxRecordsPerBatch = ARCHIVE_RECORD_STAGE_BATCH_SIZE,
    analyticsPreviewName = "",
  } = {}) {
    const recordBatchSize = boundedArchiveBatchSize(maxRecordsPerBatch, ARCHIVE_RECORD_STAGE_MAX_BATCH_SIZE);
    const nativeArchive = header?.format === "MAC_ANALYZER_NEXT_ARCHIVE" && header.version === 1;
    const referenceArchive = header?.format === "mac-analyzer-full-json" && header.version === 2;
    const referenceDeviceArchive = header?.format === "mac-analyzer-devices-json" && header.version === 2;
    if (!nativeArchive && !referenceArchive && !referenceDeviceArchive) throw new Error("Неподдерживаемый формат архива");
    if (analyticsPreviewName && referenceDeviceArchive) throw new Error("Для аналитики нужен архив со снимками объединения");
    const throwIfAborted = () => {
      if (!signal?.aborted) return;
      throw signal.reason instanceof Error ? signal.reason : new DOMException("Импорт архива отменён", "AbortError");
    };
    throwIfAborted();
    const archiveId = crypto.randomUUID();
    const record = {
      id: archiveId,
      name: text(analyticsPreviewName).slice(0, 120) || `Импорт ${new Date().toLocaleString("ru-RU")}`,
      createdAt: new Date().toISOString(),
      status: "building",
      recordCount: 0,
      snapshotCount: 0,
      counts: {},
    };
    let tx = (await this.open()).transaction("archives", "readwrite");
    tx.objectStore("archives").put(record);
    await transactionDone(tx);
    let recordCount = 0;
    let retainedForAnalytics = false;
    let deviceCount = 0;
    let analysisRowCount = 0;
    let sequence = 0;
    let legacyObservationPageSequence = 0;
    const referenceCurrentIndexes = { referenceCurrentDevices: 0, referenceInvalidRows: 0 };
    let sourceFileBuild = null;
    let queueFileBuild = null;
    let uniqueInventoryRecordCount = 0;
    let uniqueOuiRecordCount = 0;
    const counts = {};
    let pendingRecordCollection = "";
    let pendingRecordEntries = [];
    let pendingSnapshotChunks = [];
    let pendingOriginalChunks = [];
    const savePage = async (collection, entries) => {
      if (!entries.length) return;
      const db = await this.open();
      const stageTx = db.transaction(collection === "legacyObservations" ? ["archiveRecords", "legacyObservationImportIds"] : "archiveRecords", "readwrite");
      const done = transactionDone(stageTx);
      const store = stageTx.objectStore("archiveRecords");
      const observationIdStore = collection === "legacyObservations" ? stageTx.objectStore("legacyObservationImportIds") : null;
      let duplicateRecord = false;
      const inventoryMergeRowsByRequest = collection === "inventory" && allowDuplicateInventoryIds ? new WeakMap() : null;
      const ouiMergeRowsByRequest = collection === "oui" ? new WeakMap() : null;
      const countUniqueInventoryRecord = (event) => {
        inventoryMergeRowsByRequest?.delete(event.target);
        uniqueInventoryRecordCount += 1;
      };
      const countUniqueOuiRecord = (event) => {
        ouiMergeRowsByRequest?.delete(event.target);
        uniqueOuiRecordCount += 1;
      };
      const mergeDuplicateInventoryRecord = (event) => {
        const request = event.target;
        if (request?.error?.name !== "ConstraintError") return;
        const duplicate = inventoryMergeRowsByRequest?.get(request);
        inventoryMergeRowsByRequest?.delete(request);
        event.preventDefault();
        event.stopPropagation();
        if (!duplicate) {
          duplicateRecord = true;
          try { stageTx.abort(); } catch {}
          return;
        }
        const { recordKey, value } = duplicate;
        const existingRequest = store.get([archiveId, collection, recordKey]);
        existingRequest.onsuccess = () => {
          if (!existingRequest.result) {
            duplicateRecord = true;
            try { stageTx.abort(); } catch {}
            return;
          }
          store.put({
            ...existingRequest.result,
            value: mergeInventoryObservations(existingRequest.result.value, value),
          });
        };
      };
      const mergeDuplicateOuiRecord = (event) => {
        const request = event.target;
        if (request?.error?.name !== "ConstraintError") return;
        const duplicate = ouiMergeRowsByRequest?.get(request);
        ouiMergeRowsByRequest?.delete(request);
        event.preventDefault();
        event.stopPropagation();
        if (!duplicate) {
          duplicateRecord = true;
          try { stageTx.abort(); } catch {}
          return;
        }
        const { recordKey, value } = duplicate;
        const existingRequest = store.get([archiveId, collection, recordKey]);
        existingRequest.onsuccess = () => {
          if (!existingRequest.result) {
            duplicateRecord = true;
            try { stageTx.abort(); } catch {}
            return;
          }
          store.put({
            ...existingRequest.result,
            value: mergeImportedOuiRules(existingRequest.result.value, value),
          });
        };
      };
      const rejectDuplicateRecord = (event) => {
        if (event?.target?.error?.name !== "ConstraintError") return;
        duplicateRecord = true;
        event.preventDefault();
        try { stageTx.abort(); } catch {}
      };
      try {
        if (collection === "legacyObservations") {
          const queueIndexBatch = [];
          const rejectDuplicateObservationId = (event) => {
            if (event?.target?.error?.name !== "ConstraintError") return;
            duplicateRecord = true;
            event.preventDefault();
            try { stageTx.abort(); } catch {}
          };
          for (let offset = 0; offset < entries.length; offset += recordBatchSize) {
            const pageLength = Math.min(recordBatchSize, entries.length - offset);
            const pageKey = String(legacyObservationPageSequence++).padStart(10, "0");
            const values = [];
            for (let index = 0; index < pageLength; index += 1) {
              const { key, value } = entries[offset + index];
              values.push([key, value]);
              const request = observationIdStore.add(true, [archiveId, key]);
              request.onerror = rejectDuplicateObservationId;
              if (value?.kind === "task_file_queue") {
                queueIndexBatch.push({ archiveId, collection: "legacyObservationQueueIndex", recordKey: JSON.stringify(key), value: { pageKey, offset: index } });
              }
            }
            store.add({ archiveId, collection: "legacyObservationPages", recordKey: pageKey, valueEncoding: "json-pairs-v3", valueJson: JSON.stringify(values) });
          }
          for (const indexedRecord of queueIndexBatch) {
            const request = store.add(indexedRecord);
            request.onerror = (event) => {
              if (request.error?.name !== "ConstraintError") return;
              duplicateRecord = true;
              event.preventDefault();
              try { stageTx.abort(); } catch {}
            };
          }
          await done;
          return;
        }
        for (const { key, value } of entries) {
          // The compound primary key detects duplicates without a serial
          // read before every staged record. ConstraintError is translated
          // to the same archive error below.
          const recordKey = JSON.stringify(key);
          const request = store.add({ archiveId, collection, recordKey, value });
          if (collection === "inventory" && allowDuplicateInventoryIds) {
            inventoryMergeRowsByRequest.set(request, { recordKey, value });
            request.onsuccess = countUniqueInventoryRecord;
            request.onerror = mergeDuplicateInventoryRecord;
            continue;
          }
          if (collection === "oui") {
            ouiMergeRowsByRequest.set(request, { recordKey, value });
            request.onsuccess = countUniqueOuiRecord;
            request.onerror = mergeDuplicateOuiRecord;
            continue;
          }
          request.onerror = rejectDuplicateRecord;
        }
        await done;
      } catch (error) {
        try { stageTx.abort(); } catch {}
        await done.catch(() => {});
        if (duplicateRecord || error?.name === "ConstraintError") {
          throw new Error(collection === "snapshots"
            ? "Архив содержит повторяющийся ID Final"
            : `Архив содержит повторную запись в ${collection}`);
        }
        throw error;
      }
    };
    const flushRecordEntries = async () => {
      if (!pendingRecordEntries.length) return;
      const collection = pendingRecordCollection;
      const entries = pendingRecordEntries;
      pendingRecordCollection = "";
      pendingRecordEntries = [];
      await savePage(collection, entries);
    };
    const stageRecordEntries = async (collection, entries) => {
      if (pendingRecordCollection && pendingRecordCollection !== collection) await flushRecordEntries();
      for (const entry of entries) {
        if (!pendingRecordCollection) pendingRecordCollection = collection;
        pendingRecordEntries.push(entry);
        if (pendingRecordEntries.length >= recordBatchSize) await flushRecordEntries();
      }
    };
    const flushSnapshotChunks = async () => {
      if (!pendingSnapshotChunks.length) return;
      const entries = pendingSnapshotChunks;
      pendingSnapshotChunks = [];
      await savePage("snapshotChunks", entries);
    };
    const flushOriginalChunks = async () => {
      if (!pendingOriginalChunks.length) return;
      const entries = pendingOriginalChunks;
      pendingOriginalChunks = [];
      await savePage("originalFileChunks", entries);
    };
    try {
      for await (const event of events) {
        throwIfAborted();
        if (event?.type !== "records") await flushRecordEntries();
        if (event?.type !== "snapshotChunk") await flushSnapshotChunks();
        if (event?.type === "snapshotChunk") {
          if (!Array.isArray(event.devices) || !Number.isInteger(event.ordinal) || !Number.isInteger(event.index)) throw new Error("Некорректный чанк устройств архива");
          deviceCount += event.devices.length;
          if (deviceCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей устройств");
          const entry = { key: [event.ordinal, event.index], value: { stageKey: event.ordinal, index: event.index, devices: event.devices } };
          pendingSnapshotChunks.push(entry);
          if (pendingSnapshotChunks.length >= ARCHIVE_STAGE_CHUNK_BATCH_SIZE) await flushSnapshotChunks();
          continue;
        }
        if (event?.type === "snapshot") {
          const snapshot = event.value;
          if (!snapshot || typeof snapshot.id !== "string" || !snapshot.id
            || !validOptionalTimestamp(snapshot.createdAt)) throw new Error("Некорректная структура Final в архиве");
          recordCount += 1;
          if (recordCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
          await savePage("snapshots", [{ key: snapshot.id, value: { ...snapshot, stageKey: event.ordinal } }]);
          counts.snapshots = (counts.snapshots || 0) + 1;
          continue;
        }
        if (event?.type === "originalFileStart") {
          const metadata = event.metadata;
          if (sourceFileBuild || typeof metadata?.snapshotId !== "string" || !metadata.snapshotId
            || !["main", "smartroom", "ddio"].includes(metadata.role)
            || typeof metadata.name !== "string" || metadata.name.length > 1024
            || (metadata.type !== undefined && typeof metadata.type !== "string")
            || (metadata.lastModified !== undefined && (!Number.isSafeInteger(metadata.lastModified) || metadata.lastModified < 0))
            || !Number.isSafeInteger(metadata.size)
            || metadata.size < 0 || metadata.size > MAX_SOURCE_FILE_BYTES) throw new Error("Некорректное начало оригинала исходного файла");
          if (!await this.#localArchiveRecord(archiveId, "snapshots", metadata.snapshotId)) {
            throw new Error("Некорректное начало оригинала исходного файла");
          }
          sourceFileBuild = { ...metadata, expectedSize: metadata.size, size: 0, chunkCount: 0 };
          continue;
        }
        if (event?.type === "originalFileChunk") {
          if (!sourceFileBuild) throw new Error("Блок исходного файла получен вне оригинала");
          const bytes = base64ToBytes(event.chunk);
          if (bytes.length < 1 || bytes.length > SOURCE_FILE_ARCHIVE_CHUNK_BYTES
            || (sourceFileBuild.size + bytes.length < sourceFileBuild.expectedSize && bytes.length !== SOURCE_FILE_ARCHIVE_CHUNK_BYTES)) {
            throw new Error("Некорректный блок исходного файла");
          }
          sourceFileBuild.size += bytes.length;
          if (sourceFileBuild.size > sourceFileBuild.expectedSize) throw new Error("Исходный файл превышает объявленный размер");
          const index = sourceFileBuild.chunkCount;
          const blob = new globalThis.Blob([bytes], { type: "application/octet-stream" });
          pendingOriginalChunks.push({
            key: [sourceFileBuild.snapshotId, sourceFileBuild.role, index],
            value: { snapshotId: sourceFileBuild.snapshotId, role: sourceFileBuild.role, index, size: bytes.length, blob },
          });
          if (pendingOriginalChunks.length >= ARCHIVE_STAGE_CHUNK_BATCH_SIZE) await flushOriginalChunks();
          sourceFileBuild.chunkCount += 1;
          continue;
        }
        if (event?.type === "originalFileEnd") {
          if (!sourceFileBuild || sourceFileBuild.size !== sourceFileBuild.expectedSize) throw new Error("Размер импортированного оригинала не совпадает");
          await flushOriginalChunks();
          recordCount += 1;
          if (recordCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
          const { expectedSize: _expectedSize, chunkCount, size, ...metadata } = sourceFileBuild;
          const parts = [];
          for (let offset = 0; offset < chunkCount; offset += ARCHIVE_STAGE_CHUNK_BATCH_SIZE) {
            const keys = Array.from({ length: Math.min(ARCHIVE_STAGE_CHUNK_BATCH_SIZE, chunkCount - offset) }, (_, index) => [metadata.snapshotId, metadata.role, offset + index]);
            const chunks = await this.#localArchiveRecords(archiveId, "originalFileChunks", keys);
            for (const [index, chunk] of chunks.entries()) {
              if (chunk?.snapshotId !== metadata.snapshotId || chunk.role !== metadata.role || chunk.index !== offset + index
                || !(chunk.blob instanceof globalThis.Blob) || chunk.blob.size !== chunk.size
                || chunk.size < 1 || chunk.size > SOURCE_FILE_ARCHIVE_CHUNK_BYTES) {
                throw new Error("В архиве отсутствует или повреждён блок оригинала исходного файла");
              }
              parts.push(chunk.blob);
            }
          }
          const blob = new globalThis.Blob(parts, { type: metadata.type || "application/octet-stream" });
          if (blob.size !== size) throw new Error("Не удалось собрать исходный файл из блоков архива");
          await savePage("originalFiles", [{
            key: [metadata.snapshotId, metadata.role],
            value: { ...metadata, size, blob },
          }], true);
          counts.originalFiles = (counts.originalFiles || 0) + 1;
          sourceFileBuild = null;
          continue;
        }
        if (event?.type === "legacyTaskQueueFileStart") {
          const metadata = event.metadata;
          if (queueFileBuild || typeof metadata?.id !== "string" || !metadata.id || metadata.id.length > 512
            || typeof metadata.taskId !== "string" || !metadata.taskId || metadata.taskId.length > 512
            || typeof metadata.filename !== "string" || !metadata.filename || metadata.filename.length > 1024
            || (metadata.type !== undefined && (typeof metadata.type !== "string" || metadata.type.length > 256))
            || !Number.isSafeInteger(metadata.size) || metadata.size < 1) {
            throw new Error("Некорректное начало файла очереди расписания");
          }
          const observation = await this.#localArchiveRecord(archiveId, "legacyObservations", metadata.id);
          if (observation?.kind !== "task_file_queue" || String(observation.payload?.taskId || "") !== metadata.taskId
            || String(observation.payload?.filename || "") !== metadata.filename) {
            throw new Error("Файл очереди не связан с записью расписания в архиве");
          }
          recordCount += 1;
          if (recordCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
          queueFileBuild = {
            ...metadata,
            type: String(metadata.type || "application/octet-stream"),
            expectedSize: metadata.size,
            size: 0,
            chunkCount: 0,
          };
          continue;
        }
        if (event?.type === "legacyTaskQueueFileChunk") {
          if (!queueFileBuild) throw new Error("Блок файла очереди получен вне файла");
          if (queueFileBuild.chunkCount >= MAX_ARCHIVE_RECORDS) throw new Error("Файл очереди превышает допустимое число блоков архива");
          const bytes = base64ToBytes(event.chunk);
          if (bytes.length < 1 || bytes.length > SOURCE_FILE_ARCHIVE_CHUNK_BYTES
            || (queueFileBuild.size + bytes.length < queueFileBuild.expectedSize && bytes.length !== SOURCE_FILE_ARCHIVE_CHUNK_BYTES)) {
            throw new Error("Некорректный блок файла очереди");
          }
          queueFileBuild.size += bytes.length;
          if (queueFileBuild.size > queueFileBuild.expectedSize) throw new Error("Файл очереди превышает объявленный размер");
          const blob = new globalThis.Blob([bytes], { type: queueFileBuild.type });
          await savePage("legacyTaskQueueFileChunks", [{
            key: [queueFileBuild.id, queueFileBuild.chunkCount],
            value: { id: queueFileBuild.id, index: queueFileBuild.chunkCount, size: bytes.length, blob },
          }], true);
          queueFileBuild.chunkCount += 1;
          continue;
        }
        if (event?.type === "legacyTaskQueueFileEnd") {
          if (!queueFileBuild || queueFileBuild.size !== queueFileBuild.expectedSize || queueFileBuild.chunkCount < 1) {
            throw new Error("Размер импортированного файла очереди не совпадает");
          }
          const { expectedSize: _expectedSize, ...metadata } = queueFileBuild;
          await savePage("legacyTaskQueueFiles", [{ key: metadata.id, value: metadata }]);
          counts.legacyTaskQueueFiles = (counts.legacyTaskQueueFiles || 0) + 1;
          queueFileBuild = null;
          continue;
        }
        if (event?.type === "referenceCurrentAnalysis") {
          const processedAt = typeof event.processedAt === "string" && normalizeDate(event.processedAt)
            ? event.processedAt : new Date().toISOString();
          if (typeof event.id !== "string" || !event.id || !Number.isSafeInteger(event.deviceCount) || event.deviceCount < 0
            || !Number.isSafeInteger(event.invalidCount) || event.invalidCount < 0) throw new Error("Некорректные метаданные текущего анализа MAC Analyzer Pro");
          const chunkCount = Math.ceil(Math.max(event.deviceCount, event.invalidCount) / CHUNK_SIZE);
          for (let index = 0; index < chunkCount; index += 1) {
            const devices = await this.#localArchiveRecord(archiveId, "referenceCurrentDevices", index) || [];
            const invalid = await this.#localArchiveRecord(archiveId, "referenceInvalidRows", index) || [];
            const chunk = {
              analysisId: event.id,
              index,
              devices,
              invalid,
              invalidMacs: [],
              ambiguous: [],
              identityConflicts: [],
            };
            if (devices.length !== Math.min(CHUNK_SIZE, Math.max(0, event.deviceCount - index * CHUNK_SIZE))
              || invalid.length !== Math.min(CHUNK_SIZE, Math.max(0, event.invalidCount - index * CHUNK_SIZE))) {
              throw new Error("Текущий анализ MAC Analyzer Pro неполон или повреждён");
            }
            await savePage("singleAnalysisChunks", [{ key: [event.id, index], value: chunk }]);
          }
          const metadata = {
            id: event.id,
            filename: "MAC Analyzer Pro — текущий анализ из архива",
            sheetName: "",
            finalSnapshotId: "",
            processedAt,
            headers: [],
            mapping: {},
            detection: {},
            mappingMode: "archive-import",
            summary: { importedFrom: "mac-analyzer-full-json" },
            diagnosticCounts: { invalid: event.invalidCount, invalidMacs: 0, ambiguous: 0, identityConflicts: 0, duplicateRows: 0 },
            deviceCount: event.deviceCount,
            storedRecordCounts: { invalid: event.invalidCount, invalidMacs: 0, ambiguous: 0, identityConflicts: 0 },
            chunkCount,
          };
          await savePage("singleAnalyses", [{ key: event.id, value: metadata }]);
          recordCount += chunkCount + 1;
          if (recordCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
          counts.singleAnalyses = (counts.singleAnalyses || 0) + 1;
          counts.singleAnalysisChunks = (counts.singleAnalysisChunks || 0) + chunkCount;
          continue;
        }
        if (event?.type !== "records" || !Array.isArray(event.records)) throw new Error("Некорректный элемент потока архива");
        const collection = event.collection;
        if (referenceArchive && (collection === "referenceCurrentDevices" || collection === "referenceInvalidRows")) {
          if (event.records.length > CHUNK_SIZE) throw new Error("Некорректный блок текущего анализа MAC Analyzer Pro");
          const entry = { key: referenceCurrentIndexes[collection]++, value: event.records };
          await savePage(collection, [entry]);
          recordCount += event.records.length;
          counts[collection] = (counts[collection] || 0) + event.records.length;
          continue;
        }
        if (collection !== EXTERNAL_ARCHIVE_MARKER_COLLECTION && !PORTABLE_ARCHIVE_RECORD_COLLECTIONS.includes(collection)) throw new Error(`Неизвестный раздел архива: ${collection}`);
        const entries = [];
        for (const item of event.records) {
          recordCount += 1;
          if (recordCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
          let key;
          if (collection === "inventory") {
            if (!item || typeof item.id !== "string" || !item.id
              || !validOptionalTimestamp(item.lastSeen) || !validOptionalTimestamp(item.updatedAt)) throw new Error("Некорректная запись Inventory в архиве");
            key = item.id;
          } else if (collection === "history") {
            if (!item || typeof item !== "object" || Array.isArray(item)
              || (item.id !== undefined && item.id !== null && !validArchiveHistoryId(item.id))
              || (item.snapshotId !== undefined && item.snapshotId !== null && item.snapshotId !== "" && typeof item.snapshotId !== "string")
              || !validOptionalTimestamp(item.timestamp) || !validOptionalTimestamp(item.createdAt)) throw new Error("Некорректная запись History в архиве");
            if (item.id !== undefined && item.id !== null) key = item.id;
          } else if (collection === "settings") {
            if (!item || typeof item.key !== "string" || !item.key) throw new Error("Некорректная настройка в архиве");
            key = item.key;
          } else if (collection === EXTERNAL_ARCHIVE_MARKER_COLLECTION) {
            if (typeof item?.id !== "string" || !item.id || item.id.length > 128
              || typeof item.name !== "string" || item.name.length > 120 || !normalizeDate(item.createdAt)
              || !Array.isArray(item.hiddenSnapshotIds) || !item.hiddenSnapshotIds.length
              || item.hiddenSnapshotIds.length > MAX_ARCHIVE_RECORDS
              || item.hiddenSnapshotIds.some((id) => typeof id !== "string" || !id)) {
              throw new Error("Некорректная отметка месячного архива");
            }
            key = item.id;
          } else if (collection === "knownModels") {
            if (!item || typeof item.mac !== "string" || normalizeMac(item.mac) !== item.mac
              || typeof item.model !== "string" || !text(item.model)) throw new Error("Некорректная запись известной модели в архиве");
            key = item?.mac || undefined;
          } else if (collection === "switchAddressEvidence") {
            if (!item || typeof item !== "object" || Array.isArray(item)
              || typeof item.switchIp !== "string" || !item.switchIp.trim()
              || typeof item.address !== "string" || !item.address.trim()
              || typeof item.snapshotId !== "string" || !item.snapshotId
              || (item.createdAt !== undefined && !validOptionalTimestamp(item.createdAt))
              || (item.deviceCount !== undefined && (!Number.isSafeInteger(item.deviceCount) || item.deviceCount < 0))
              || (item.sampleMacs !== undefined && (!Array.isArray(item.sampleMacs) || item.sampleMacs.length > 5
                || item.sampleMacs.some((mac) => typeof mac !== "string")))) {
              throw new Error("Некорректное свидетельство switch IP → адрес в архиве");
            }
            key = [item.switchIp, item.address, item.snapshotId];
          } else if (collection === "oui") {
            const prefix = normalizeOuiPrefix(item?.prefix);
            if (!prefix || prefix !== item.prefix || typeof item.vendor !== "string" || !text(item.vendor)) throw new Error("Некорректное OUI-правило в архиве");
            key = prefix;
          } else if (collection === "smartroomRoomMappings") {
            key = keyText(item?.smartroomId);
            if (!key || item.smartroomIdKey !== key || !item.sourceFinalId || !normalizeDate(item.createdAt)
              || !["confirmed", "review"].includes(item.status) || !Array.isArray(item.alternatives) || !Array.isArray(item.sampleMacs)) {
              throw new Error("Некорректное свидетельство Smartroom ID → помещение в архиве");
            }
          } else if (collection === "mac5Models") {
            key = normalizeMacPrefix(item?.prefix);
            if (!key || key !== item.prefix || typeof item.model !== "string" || !text(item.model)) throw new Error("Некорректное правило MAC5 в архиве");
          } else if (collection === "singleAnalyses") {
            if (!item || typeof item.id !== "string" || !item.id || typeof item.filename !== "string"
              || !item.filename || !Number.isSafeInteger(item.deviceCount) || item.deviceCount < 0
              || !Number.isSafeInteger(item.chunkCount) || item.chunkCount < 0 || !item.storedRecordCounts) throw new Error("Некорректные метаданные анализа одного файла в архиве");
            key = item.id;
          } else if (collection === "singleAnalysisChunks") {
            if (!item || typeof item.analysisId !== "string" || !item.analysisId || !Number.isSafeInteger(item.index) || item.index < 0
              || !["devices", "invalid", "invalidMacs", "ambiguous", "identityConflicts"].every((field) => Array.isArray(item[field]) && item[field].length <= CHUNK_SIZE)) throw new Error("Некорректный блок анализа одного файла в архиве");
            analysisRowCount += item.devices.length + item.invalid.length + item.invalidMacs.length + item.ambiguous.length + item.identityConflicts.length;
            if (analysisRowCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число строк анализов");
            key = [item.analysisId, item.index];
          } else if (collection === "legacyObservations") {
            if (typeof item?.id !== "string" || !item.id
              || !LEGACY_OBSERVATION_KINDS.includes(item.kind)
              || item.sourceTable !== item.kind || typeof item.observedAt !== "string" || !normalizeDate(item.observedAt)
              || !item.payload || typeof item.payload !== "object" || Array.isArray(item.payload)) throw new Error("Некорректная запись legacy-наблюдения в архиве");
            key = item.id;
          } else if (collection === "dataQualityReports") {
            if (!item || typeof item.id !== "string" || !item.id || typeof item.snapshotId !== "string" || !item.snapshotId
              || typeof item.createdAt !== "string" || !normalizeDate(item.createdAt) || !Number.isFinite(item.score) || item.score < 0 || item.score > 100
              || !["A", "B", "C", "D"].includes(item.grade) || !item.report || typeof item.report !== "object" || Array.isArray(item.report)) throw new Error("Некорректный отчёт качества данных в архиве");
            key = item.id;
          } else if (collection === "legacySmartroomRoomMappings") {
            const smartroomIdKey = keyText(item?.smartroomId);
            const mappingId = `${smartroomIdKey}\u0000${text(item?.smartroomId)}`;
            if (!item || !smartroomIdKey || item.smartroomIdKey !== smartroomIdKey || item.id !== mappingId || !text(item.room)
              || typeof item.source !== "string" || typeof item.updatedAt !== "string" || !normalizeDate(item.updatedAt)) throw new Error("Некорректная legacy Smartroom-маппинг-запись в архиве");
            key = mappingId;
          }
          key ??= sequence++;
          entries.push({ key, value: item });
        }
        const containsLargeInlineQueueFile = collection === "legacyObservations"
          && entries.some(({ value }) => value?.kind === "task_file_queue" && typeof value.payload?.contentBase64 === "string");
        if (collection === "singleAnalysisChunks" || containsLargeInlineQueueFile) {
          await flushRecordEntries();
          await savePage(collection, entries);
        } else {
          await stageRecordEntries(collection, entries);
        }
        recordCount += 0;
        counts[collection] = (counts[collection] || 0) + event.records.length;
        onProgress({ stage: "staging", collection, recordsProcessed: counts[collection], totalRecords: 0 });
      }
      await flushRecordEntries();
      await flushSnapshotChunks();
      if (allowDuplicateInventoryIds) counts.inventory = uniqueInventoryRecordCount;
      if (counts.oui) counts.oui = uniqueOuiRecordCount;
      if (sourceFileBuild) throw new Error("Архив завершился до конца оригинала исходного файла");
      if (queueFileBuild) throw new Error("Архив завершился до конца файла очереди расписания");
      if (recordCount > MAX_ARCHIVE_RECORDS) throw new Error("Архив превышает допустимое число записей");
      onProgress({ stage: "validating", recordsProcessed: recordCount, totalRecords: recordCount });
      throwIfAborted();
      if (counts.legacyObservations) {
        // The identity index is only needed to reject duplicate IDs while the
        // source stream is staged. Drop it before restoration to avoid keeping
        // a million redundant keys beside both the JSON pages and final rows.
        await this.#deleteLegacyObservationImportIds(archiveId);
      }
      const archivedSnapshotCache = new Map();
      const hasArchivedSnapshot = async (snapshotId) => {
        if (archivedSnapshotCache.has(snapshotId)) {
          const exists = archivedSnapshotCache.get(snapshotId);
          archivedSnapshotCache.delete(snapshotId);
          archivedSnapshotCache.set(snapshotId, exists);
          return exists;
        }
        const exists = Boolean(await this.#localArchiveRecord(archiveId, "snapshots", snapshotId));
        archivedSnapshotCache.set(snapshotId, exists);
        if (archivedSnapshotCache.size > 128) archivedSnapshotCache.delete(archivedSnapshotCache.keys().next().value);
        return exists;
      };
      const validatedByCollection = new Map();
      const reportValidationProgress = (collection, pageSize) => {
        const recordsProcessed = (validatedByCollection.get(collection) || 0) + pageSize;
        validatedByCollection.set(collection, recordsProcessed);
        onProgress({
          stage: "validating",
          collection,
          recordsProcessed,
          totalRecords: Math.max(0, Number(counts[collection]) || 0),
        });
      };
      for await (const page of this.#localArchivePages(archiveId, EXTERNAL_ARCHIVE_MARKER_COLLECTION)) {
        for (const { value: marker } of page) {
          for (const snapshotId of marker.hiddenSnapshotIds) {
            throwIfAborted();
            if (!await hasArchivedSnapshot(snapshotId)) throw new Error("Отметка месячного архива ссылается на отсутствующий снимок");
          }
        }
        reportValidationProgress(EXTERNAL_ARCHIVE_MARKER_COLLECTION, page.length);
      }
      for await (const page of this.#localArchivePages(archiveId, "smartroomRoomMappings")) {
        throwIfAborted();
        for (const { value: mapping } of page) {
          throwIfAborted();
          if (!await hasArchivedSnapshot(mapping.sourceFinalId)) throw new Error("Некорректное свидетельство Smartroom ID → помещение в архиве");
        }
        reportValidationProgress("smartroomRoomMappings", page.length);
      }
      for await (const page of this.#localArchivePages(archiveId, "switchAddressEvidence")) {
        throwIfAborted();
        for (const { value: evidence } of page) {
          throwIfAborted();
          if (!await hasArchivedSnapshot(evidence.snapshotId)) throw new Error("Некорректное свидетельство switch IP → адрес в архиве");
        }
        reportValidationProgress("switchAddressEvidence", page.length);
      }
      for await (const page of this.#localArchivePages(archiveId, "dataQualityReports")) {
        throwIfAborted();
        for (const { value: report } of page) {
          throwIfAborted();
          if (!await hasArchivedSnapshot(report.snapshotId)) throw new Error("Отчёт качества данных не связан с Final архива");
        }
        reportValidationProgress("dataQualityReports", page.length);
      }
      for await (const page of this.#localArchivePages(archiveId, "history")) {
        throwIfAborted();
        for (const { value: event } of page) {
          throwIfAborted();
          if (event.snapshotId && !await hasArchivedSnapshot(event.snapshotId)) {
            throw new Error("Запись History ссылается на отсутствующий Final в архиве");
          }
        }
        reportValidationProgress("history", page.length);
      }
      for await (const page of this.#localArchivePages(archiveId, "singleAnalyses")) {
        throwIfAborted();
        for (const { value: analysis } of page) {
          throwIfAborted();
          if (!analysis || typeof analysis.id !== "string" || !analysis.id || typeof analysis.filename !== "string"
            || !analysis.filename || analysis.filename.length > 1024 || typeof analysis.processedAt !== "string"
            || !normalizeDate(analysis.processedAt) || !Number.isSafeInteger(analysis.deviceCount) || analysis.deviceCount < 0
            || !Number.isSafeInteger(analysis.chunkCount) || analysis.chunkCount < 0 || !analysis.storedRecordCounts
            || !Number.isSafeInteger(analysis.storedRecordCounts.invalid) || !Number.isSafeInteger(analysis.storedRecordCounts.invalidMacs)
            || !Number.isSafeInteger(analysis.storedRecordCounts.ambiguous) || !Number.isSafeInteger(analysis.storedRecordCounts.identityConflicts)) throw new Error("Некорректные метаданные анализа одного файла в архиве");
          const expectedChunks = Math.ceil(Math.max(analysis.deviceCount, ...Object.values(analysis.storedRecordCounts), 0) / CHUNK_SIZE);
          if (analysis.chunkCount !== expectedChunks) throw new Error("Число блоков анализа в архиве не совпадает с метаданными");
          for (let index = 0; index < analysis.chunkCount; index += 1) {
            throwIfAborted();
            const chunk = await this.#localArchiveRecord(archiveId, "singleAnalysisChunks", [analysis.id, index]);
            if (!chunk || !["devices", "invalid", "invalidMacs", "ambiguous", "identityConflicts"].every((field) => Array.isArray(chunk[field]) && chunk[field].length <= CHUNK_SIZE)) throw new Error("В архиве отсутствует или повреждён блок анализа одного файла");
            const counts = { devices: analysis.deviceCount, ...analysis.storedRecordCounts };
            for (const [field, count] of Object.entries(counts)) if (chunk[field].length !== Math.min(CHUNK_SIZE, Math.max(0, count - index * CHUNK_SIZE))) throw new Error("Размер блока анализа одного файла не совпадает с метаданными");
          }
        }
        reportValidationProgress("singleAnalyses", page.length);
      }
      for await (const page of this.#localArchivePages(archiveId, "singleAnalysisChunks")) {
        throwIfAborted();
        for (const { value: chunk } of page) {
          throwIfAborted();
          const analysis = await this.#localArchiveRecord(archiveId, "singleAnalyses", chunk?.analysisId);
          if (!analysis || !Number.isSafeInteger(chunk.index) || chunk.index < 0 || chunk.index >= analysis.chunkCount) throw new Error("В архиве есть блок без метаданных анализа");
        }
        reportValidationProgress("singleAnalysisChunks", page.length);
      }
      const snapshotCount = counts.snapshots || 0;
      if (analyticsPreviewName && !snapshotCount) throw new Error("В архиве нет снимков объединения");
      // Cancellation is honored until the commit phase starts. Once restoration
      // begins, let its bounded collection transactions finish to avoid leaving
      // a partially restored archive in the user's database.
      throwIfAborted();
      tx = (await this.open()).transaction("archives", "readwrite");
      const ready = { ...record, status: "ready", recordCount, snapshotCount, counts, analyticsPreview: Boolean(analyticsPreviewName) };
      tx.objectStore("archives").put(ready);
      await transactionDone(tx);
      if (analyticsPreviewName) {
        retainedForAnalytics = true;
        return ready;
      }
      const result = await this.restoreLocalArchive(archiveId, {
        preserveActiveSnapshot: preserveActiveSnapshot || referenceDeviceArchive,
        consumeStagedLegacyObservationPages: Boolean(counts.legacyObservations),
        onProgress,
        maxRecordsPerBatch: recordBatchSize,
      });
      return result;
    } finally {
      if (!retainedForAnalytics) await this.deleteLocalArchive(archiveId).catch(() => {});
    }
  }

}

export const database = new Database();

