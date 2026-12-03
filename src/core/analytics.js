import { compareFinals } from "./comparison.js";
import { stableIdentity } from "./identity.js";
import { firstMac, hasKnownRoom, keyText, locationKey, normalizeIp, normalizeMac, text } from "./normalize.js";
import { createFinalComparisonSummary } from "./comparison.js";
import { compactComparisonDevice } from "./compact-final-analytics.js";
import { createDashboardDeviceMatcher } from "./dashboard-filter.js";
import { isCriticalHistoryChange } from "./change-categories.js";
import { compareSnapshotHistoryMetadata, SnapshotHistorySignatureAccumulator } from "./snapshot-history-signature.js";

function deviceManufacturer(device = {}) {
  return text(device.manufacturer) || text(device.vendor);
}

export function createUniqueAnalyticsDeviceFilter() {
  const seen = new Set();
  return (device) => {
    const mac = firstMac(device.mac, device.macFormatted, device.mac_formatted);
    const key = mac ? `mac:${mac}` : device.id ? `id:${device.id}` : "";
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
}

function sortCountRows(counts, limit = null) {
  const rows = [];
  for (const [label, value] of counts) rows.push({ label, value });
  rows.sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "ru"));
  return limit === null ? rows : rows.slice(0, limit);
}

export function topCountRows(counts, limit) {
  const maximum = Math.max(0, Math.floor(Number(limit) || 0));
  if (!maximum) return [];
  const rows = [];
  const compare = (left, right) => right.value - left.value || left.label.localeCompare(right.label, "ru");
  for (const [label, value] of counts) {
    const row = { label, value };
    let low = 0;
    let high = rows.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (compare(row, rows[middle]) < 0) high = middle;
      else low = middle + 1;
    }
    if (low >= maximum) continue;
    rows.splice(low, 0, row);
    if (rows.length > maximum) rows.pop();
  }
  return rows;
}

function ranked(devices, field, limit = 12) {
  const counts = new Map();
  for (const device of devices) {
    const value = (field === "manufacturer" ? deviceManufacturer(device) : text(device[field])) || "Unknown";
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return topCountRows(counts, limit);
}

function rankedCounts(counts) {
  return sortCountRows(counts);
}

function roomDescriptor(device) {
  return {
    key: locationKey(device),
    smartroomId: text(device.smartroomId),
    businessUnit: text(device.businessUnit),
    city: text(device.city),
    site: text(device.site),
    floor: text(device.floor),
    room: text(device.room),
    address: text(device.address || device.physicalAddress),
    ...(text(device.locationPath) ? { locationPath: text(device.locationPath) } : {}),
  };
}

const ROOM_LOCATION_UNRESOLVED = Symbol("room-location-unresolved");

function roomLocationIndex(devices) {
  const locationToIds = new Map();
  for (const device of devices) {
    const room = roomDescriptor(device);
    if (!room.room || room.smartroomId) continue;
    const location = locationKey({ ...room, smartroomId: "" });
    if (!locationToIds.has(location)) locationToIds.set(location, ROOM_LOCATION_UNRESOLVED);
  }
  for (const device of devices) {
    const room = roomDescriptor(device);
    if (!room.room || !room.smartroomId) continue;
    const location = locationKey({ ...room, smartroomId: "" });
    if (!locationToIds.has(location)) continue;
    const smartroomId = keyText(room.smartroomId);
    const existing = locationToIds.get(location);
    if (existing === ROOM_LOCATION_UNRESOLVED) locationToIds.set(location, smartroomId);
    else if (existing !== null && existing !== smartroomId) locationToIds.set(location, null);
  }
  for (const [location, smartroomId] of locationToIds) {
    if (smartroomId === ROOM_LOCATION_UNRESOLVED) locationToIds.delete(location);
  }
  return locationToIds;
}

function addRoomSmartroomEvidence(locationToIds, device) {
  const room = roomDescriptor(device);
  if (!room.room || !room.smartroomId) return;
  const location = locationKey({ ...room, smartroomId: "" });
  const smartroomId = keyText(room.smartroomId);
  if (!locationToIds.has(location)) {
    locationToIds.set(location, smartroomId);
  } else {
    const existing = locationToIds.get(location);
    // All callers only need to distinguish a unique ID from ambiguity. A
    // null marker preserves that answer without retaining a Set per location.
    if (existing !== null && existing !== smartroomId) locationToIds.set(location, null);
  }
}

function addAmbiguousDevices(target, row) {
  if (row?.after && typeof row.after === "object") target.add(row.after);
  for (const candidate of row?.candidates || []) {
    if (candidate && typeof candidate === "object") target.add(candidate);
  }
}

function collectAmbiguousDevices(rows = []) {
  const devices = new WeakSet();
  for (const row of rows) addAmbiguousDevices(devices, row);
  return devices;
}

function reconciledRoomDescriptor(device, locationToIds) {
  const room = roomDescriptor(device);
  if (room.smartroomId || !room.room) return room;
  const smartroomId = locationToIds.get(locationKey(room));
  return smartroomId ? { ...room, key: `sr:${smartroomId}`, inferredId: true } : room;
}

function knownSwitchCounts(switches) {
  const entries = [];
  let deviceCount = 0;
  for (const [ip, count] of switches) {
    if (ip === "missing") continue;
    entries.push([ip, count]);
    deviceCount += count;
  }
  entries.sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  return { entries, deviceCount };
}

export function analyzeRoomSwitchAnomalies(devices = [], locationToIds = roomLocationIndex(devices)) {
  const rooms = new Map();
  for (const device of devices) {
    const sourceRoom = roomDescriptor(device);
    if (!sourceRoom.smartroomId && sourceRoom.room) {
      const locationIds = locationToIds.get(locationKey({ ...sourceRoom, smartroomId: "" }));
      // Anonymous devices at a location shared by several Smartroom IDs
      // cannot be assigned to a room safely. Exclude them from anomaly votes.
      if (locationIds === null) continue;
    }
    const descriptor = reconciledRoomDescriptor(device, locationToIds);
    if (!descriptor.key || !descriptor.room) continue;
    if (!rooms.has(descriptor.key)) rooms.set(descriptor.key, { ...descriptor, deviceCount: 0, switches: new Map() });
    const room = rooms.get(descriptor.key);
    room.deviceCount += 1;
    const switchIp = normalizeIp(device.switchIp) || "missing";
    room.switches.set(switchIp, (room.switches.get(switchIp) || 0) + 1);
  }

  const anomalies = [];
  for (const room of rooms.values()) {
    const { entries: known, deviceCount: knownDeviceCount } = knownSwitchCounts(room.switches);
    if (knownDeviceCount < 3 || known.length < 2) continue;
    if (known[0][1] <= knownDeviceCount / 2) continue;
    const dominantIp = known[0][0];
    anomalies.push({
      ...room,
      dominantIp,
      switchCount: known.length,
      missingSwitchDevices: room.switches.get("missing") || 0,
      deviationCount: knownDeviceCount - known[0][1],
      switches: Object.fromEntries(known),
    });
  }
  return anomalies.sort((left, right) => right.deviationCount - left.deviationCount || left.room.localeCompare(right.room, "ru"));
}

export function analyzeRoomChangeCoverage(comparison, previousDevices = null, currentDevices = null) {
  const rooms = new Map();
  const locationToIds = new Map();
  const streamedPair = Array.isArray(previousDevices) && Array.isArray(currentDevices);
  const ambiguousDevices = streamedPair
    ? collectAmbiguousDevices(comparison.ambiguous || [])
    : null;
  const forEachRoomDevice = (visit) => {
    if (streamedPair) {
      for (const device of previousDevices) if (!ambiguousDevices.has(device)) visit(device);
      for (const device of currentDevices) if (!ambiguousDevices.has(device)) visit(device);
      return;
    }
    for (const row of comparison.modified || []) { visit(row.before); visit(row.after); }
    for (const row of comparison.unchanged || []) { visit(row.before); visit(row.after); }
    for (const device of comparison.added || []) visit(device);
    for (const device of comparison.absent || []) visit(device);
  };
  forEachRoomDevice((device) => addRoomSmartroomEvidence(locationToIds, device));
  let anonymous = 0;
  let nextMemberGroup = 0;
  const roomMembers = new Map();
  const addMember = (device, identity, changed, roster = false) => {
    const descriptor = reconciledRoomDescriptor(device, locationToIds);
    const key = descriptor.key;
    if (!key) return;
    if (!rooms.has(key)) {
      rooms.set(key, { descriptor, memberGroup: nextMemberGroup++, deviceCount: 0, changedCount: 0, rosterCount: 0 });
    }
    const room = rooms.get(key);
    // Keep identity deduplication exact, but flatten it into one index instead
    // of retaining a separate Map object for every room in the full roster.
    const memberKey = identity || stableIdentity(device) || `anonymous:${anonymous++}`;
    const membershipKey = `${room.memberGroup}\u0000${memberKey}`;
    if (!roomMembers.has(membershipKey)) {
      roomMembers.set(membershipKey, Boolean(changed));
      room.deviceCount += 1;
      if (changed) room.changedCount += 1;
    } else if (changed && !roomMembers.get(membershipKey)) {
      roomMembers.set(membershipKey, true);
      room.changedCount += 1;
    }
    if (roster) room.rosterCount += 1;
  };

  if (streamedPair) {
    const modifiedByCurrent = new Map();
    for (const row of comparison.modified || []) modifiedByCurrent.set(row.after, row);
    const addedRows = comparison.added || [];
    let addedIndex = 0;
    for (const device of currentDevices) {
      if (ambiguousDevices.has(device)) continue;
      const row = modifiedByCurrent.get(device);
      if (row) {
        const beforeRoom = reconciledRoomDescriptor(row.before, locationToIds);
        const afterRoom = reconciledRoomDescriptor(row.after, locationToIds);
        const identity = row.identity || stableIdentity(row.after) || stableIdentity(row.before);
        if (beforeRoom.key !== afterRoom.key) {
          addMember(row.before, identity, true);
          addMember(device, identity, true, true);
        } else {
          addMember(device, identity, true, true);
        }
      } else if (addedRows[addedIndex] === device) {
        addedIndex += 1;
        addMember(device, stableIdentity(device), true, true);
      } else {
        addMember(device, stableIdentity(device), false, true);
      }
    }
    for (const device of comparison.absent || []) addMember(device, stableIdentity(device), true);
  } else {
    for (const row of comparison.modified || []) {
      const beforeRoom = reconciledRoomDescriptor(row.before, locationToIds);
      const afterRoom = reconciledRoomDescriptor(row.after, locationToIds);
      const identity = row.identity || stableIdentity(row.after) || stableIdentity(row.before);
      if (beforeRoom.key !== afterRoom.key) {
        addMember(row.before, identity, true);
        addMember(row.after, identity, true, true);
      } else {
        addMember(row.after, identity, true, true);
      }
    }
    for (const row of comparison.unchanged || []) {
      addMember(row.after, row.identity || stableIdentity(row.after) || stableIdentity(row.before), false, true);
    }
    comparison.added.forEach((device) => addMember(device, stableIdentity(device), true, true));
    comparison.absent.forEach((device) => addMember(device, stableIdentity(device), true));
  }

  const result = [];
  for (const room of rooms.values()) {
    result.push({
      ...room.descriptor,
      deviceCount: room.deviceCount,
      rosterCount: room.rosterCount,
      changedCount: room.changedCount,
      allChanged: room.deviceCount > 0 && room.changedCount === room.deviceCount,
    });
  }
  return result;
}

function weekKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Без даты";
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() - day + 1);
  return utc.toISOString().slice(0, 10);
}

export function formatWeekRangeLabel(value) {
  const label = String(value || "Без даты");
  const match = label.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return label;
  const start = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== label) return label;
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const format = (date) => `${String(date.getUTCDate()).padStart(2, "0")}.${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const year = start.getUTCFullYear() === end.getUTCFullYear()
    ? String(start.getUTCFullYear())
    : `${start.getUTCFullYear()}/${end.getUTCFullYear()}`;
  return `${format(start)}–${format(end)}.${year}`;
}

function fillWeeklyGaps(rows) {
  let datedCount = 0;
  let firstLabel = "";
  let lastLabel = "";
  const byWeek = new Map();
  for (const row of rows) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.label)) continue;
    datedCount += 1;
    if (!firstLabel || row.label < firstLabel) firstLabel = row.label;
    if (!lastLabel || row.label > lastLabel) lastLabel = row.label;
    byWeek.set(row.label, row);
  }
  if (datedCount < 2) return rows;
  const first = new Date(`${firstLabel}T00:00:00.000Z`);
  const last = new Date(`${lastLabel}T00:00:00.000Z`);
  const weeks = [];
  for (const cursor = new Date(first); cursor <= last; cursor.setUTCDate(cursor.getUTCDate() + 7)) {
    const label = cursor.toISOString().slice(0, 10);
    weeks.push(byWeek.get(label) || { label, modified: 0, added: 0, absent: 0, rooms: 0, macs: 0 });
  }
  for (const row of rows) if (row.label === "Без даты") weeks.push(row);
  return weeks;
}

export function defaultSnapshotSelection(snapshots = [], { snapshotsAscending = false } = {}) {
  const ordered = snapshotsAscending ? snapshots : [...snapshots].sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)));
  return { baseId: ordered.at(-2)?.id || "", currentId: ordered.at(-1)?.id || "" };
}

function filterDevicesInPlace(devices, predicate) {
  if (typeof predicate !== "function") return devices;
  let kept = 0;
  for (let index = 0; index < devices.length; index += 1) {
    if (predicate(devices[index])) devices[kept++] = devices[index];
  }
  devices.length = kept;
  return devices;
}

function buildSelectedAnalytics(previous = { devices: [] }, current = { devices: [] }, deviceMatches, includeAbsentPositionMask = false, includeCurrentStatusMask = false, includeStatusClassifier = true) {
  const comparison = compareFinals(previous.devices || [], current.devices || [], current.createdAt, {
    includeUnchangedRows: false,
    includeCriticalRows: false,
    includeStatusClassifier,
    includeAbsentPositionMask,
    includeCurrentStatusMask,
    ...(typeof deviceMatches === "function" ? { deviceMatches } : {}),
  });
  filterDevicesInPlace(previous.devices || [], deviceMatches);
  filterDevicesInPlace(current.devices || [], deviceMatches);
  const devices = current.devices || [];
  const fieldChangeCounts = new Map();
  let codecChanges = 0;
  for (const row of comparison.modified || []) {
    if (keyText(row.after.deviceType) === "video conference") codecChanges += 1;
    for (const change of row.changes || []) {
      const label = String(change.label || change.field || "Изменение").trim() || "Изменение";
      fieldChangeCounts.set(label, (fieldChangeCounts.get(label) || 0) + 1);
    }
  }
  const absentVendorCounts = new Map();
  for (const device of comparison.absent || []) {
    const vendor = deviceManufacturer(device) || "Unknown";
    absentVendorCounts.set(vendor, (absentVendorCounts.get(vendor) || 0) + 1);
  }
  const dashboardExportSummary = {
    fieldChanges: Array.from(fieldChangeCounts, ([label, value]) => ({ label, value }))
      .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "ru")),
    absentVendors: Array.from(absentVendorCounts, ([label, value]) => ({ label, value }))
      .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "ru")),
  };
  const roomChanges = analyzeRoomChangeCoverage(comparison, previous.devices || [], devices);
  const currentRoomLocations = roomLocationIndex(devices);
  const roomSwitchAnomalies = analyzeRoomSwitchAnomalies(devices, currentRoomLocations);
  const unassignedVendorCounts = new Map();
  const unassignedModelCounts = new Map();
  const currentRoomKeys = new Set();
  const manufacturerKeys = new Set();
  let unassignedCount = 0;
  for (const device of devices) {
    const manufacturer = deviceManufacturer(device);
    if (manufacturer) manufacturerKeys.add(keyText(manufacturer));
    const room = reconciledRoomDescriptor(device, currentRoomLocations);
    if (room.key) currentRoomKeys.add(room.key);
    if (!hasKnownRoom(device)) {
      unassignedCount += 1;
      const vendor = manufacturer || "Unknown";
      const model = text(device.model) || "Unknown";
      unassignedVendorCounts.set(vendor, (unassignedVendorCounts.get(vendor) || 0) + 1);
      unassignedModelCounts.set(model, (unassignedModelCounts.get(model) || 0) + 1);
    }
  }
  const { devices: _previousDevices, ...previousMetadata } = previous;
  let changedRoomCount = 0;
  let allChangedRoomCount = 0;
  for (const room of roomChanges) {
    if (room.changedCount) changedRoomCount += 1;
    if (room.allChanged) allChangedRoomCount += 1;
  }
  return {
    current,
    previous: previousMetadata,
    comparison,
    dashboardExportSummary,
    devices,
    kpis: {
      devices: devices.length,
      modified: comparison.modified.length,
      absent: comparison.absent.length,
      unchanged: comparison.unchangedCount,
      manufacturers: manufacturerKeys.size,
      rooms: currentRoomKeys.size,
      withoutRoom: unassignedCount,
      changedRooms: changedRoomCount,
      allChangedRooms: allChangedRoomCount,
      switchAnomalyRooms: roomSwitchAnomalies.length,
      codecChanges,
    },
    vendors: ranked(devices, "manufacturer"),
    models: ranked(devices, "model"),
    unassignedVendors: rankedCounts(unassignedVendorCounts),
    unassignedModels: rankedCounts(unassignedModelCounts),
    roomChanges,
    roomSwitchAnomalies,
    weekly: [],
    totals: [],
  };
}

export function buildAnalyticsPair(previous = { devices: [] }, current = { devices: [] }, { deviceMatches, includeAbsentPositionMask = false, includeCurrentStatusMask = false, includeStatusClassifier = true } = {}) {
  return buildSelectedAnalytics(previous, current, deviceMatches, includeAbsentPositionMask, includeCurrentStatusMask, includeStatusClassifier);
}

export const MAX_COMPARISON_DIAGNOSTIC_PREVIEW = 100;
const DASHBOARD_KPI_BATCH_SIZE = 100;

/** Build selected Dashboard aggregates by rereading current Final chunks instead of retaining its full projection. */
export async function buildAnalyticsPairFromChunks(previous = { devices: [] }, current = {}, visitCurrentChunks, options = {}) {
  const accumulator = options?.roomChangeAccumulator;
  let retainedRoomIndex = false;
  try {
    const result = await buildAnalyticsPairFromChunksInternal(previous, current, visitCurrentChunks, options);
    retainedRoomIndex = Boolean(result?.roomChangeIndex?.queryId && accumulator?.retainPagedResults);
    return result;
  } finally {
    if (!retainedRoomIndex) await accumulator?.clear?.();
  }
}

async function buildAnalyticsPairFromChunksInternal(previous = { devices: [] }, current = {}, visitCurrentChunks, {
  deviceMatches = () => true,
  includeAbsentPositionMask = false,
  includeCurrentStatusMask = false,
  dashboardStatus = "all",
  resolveIdentityChunk = null,
  visitPreviousChunks = null,
  previousDeviceCount = null,
  releasePreviousDevices = false,
  roomChangeAccumulator = null,
  isCurrent = () => true,
  onProgress = () => {},
} = {}) {
  if (typeof visitCurrentChunks !== "function") throw new TypeError("Для расчёта Dashboard нужен поток чанков current Final");
  const pagedRoomChanges = roomChangeAccumulator?.pagedRoomChanges === true;
  if (roomChangeAccumulator !== null && (!roomChangeAccumulator
    || typeof roomChangeAccumulator.forEach !== "function"
    || typeof roomChangeAccumulator.clear !== "function"
    || (!pagedRoomChanges && typeof roomChangeAccumulator.writeBatch !== "function"))) {
    throw new TypeError("Для bounded room analytics нужен IndexedDB accumulator");
  }
  if (pagedRoomChanges && (!roomChangeAccumulator.queryId || typeof roomChangeAccumulator.writeSummaryBatch !== "function"
    || typeof roomChangeAccumulator.writeOrderedBatch !== "function"
    || typeof roomChangeAccumulator.writeAnalyticsBatches !== "function"
    || typeof roomChangeAccumulator.analyticsMetricCount !== "function"
    || typeof roomChangeAccumulator.forEachAnalyticsMetric !== "function"
    || typeof roomChangeAccumulator.writeRoomLocationEvidence !== "function"
    || typeof roomChangeAccumulator.roomLocationEvidence !== "function"
    || typeof roomChangeAccumulator.writeRoomSwitchVotes !== "function"
    || typeof roomChangeAccumulator.forEachRoomSwitchVotes !== "function"
    || typeof roomChangeAccumulator.writeRoomSwitchSummaries !== "function"
    || !roomChangeAccumulator.retainPagedResults)) {
    throw new TypeError("Для постраничного списка помещений нужен retained IndexedDB summary index");
  }
  let baseline = previous.devices || [];
  if (resolveIdentityChunk !== null && typeof resolveIdentityChunk !== "function") throw new TypeError("Для расчёта Dashboard нужен resolver identity index baseline");
  if (visitPreviousChunks !== null && typeof visitPreviousChunks !== "function") throw new TypeError("Для расчёта Dashboard нужен поток чанков baseline");
  const resolvedPreviousCount = Math.max(0, Math.floor(Number(previousDeviceCount ?? previous.deviceCount ?? baseline.length) || 0));
  if (visitPreviousChunks && baseline.length) throw new Error("Потоковый baseline не должен одновременно удерживать полный массив devices");
  const currentDeviceCount = Math.max(0, Math.floor(Number(current.deviceCount) || 0));
  const timestamp = current.createdAt || new Date().toISOString();
  const totalPasses = 2;
  let observedSnapshotSignature = "";
  let pass = 0;
  const scan = async (label, visit) => {
    pass += 1;
    let processed = 0;
    onProgress({ phase: "start", pass, passes: totalPasses, label, processed, total: currentDeviceCount });
    const metadata = await visitCurrentChunks(async (chunk = []) => {
      if (!isCurrent()) return false;
      // Build the baseline lookup once for the persisted IndexedDB chunk. The
      // KPI pass below yields in smaller batches, but rebuilding this same
      // identity index for every 100-row batch multiplies IndexedDB cursor
      // reads without changing the lookup result.
      if (resolveIdentityChunk) onProgress({ phase: "stage", pass, passes: totalPasses, label: "Подготовка identity index baseline", processed, total: currentDeviceCount });
      const chunkIdentityIndex = resolveIdentityChunk ? await resolveIdentityChunk(chunk) : undefined;
      if (resolveIdentityChunk && !chunkIdentityIndex) throw new Error("Не удалось разрешить identity index baseline для чанка Dashboard");
      if (resolveIdentityChunk) onProgress({ phase: "stage", pass, passes: totalPasses, label: "Identity index baseline готов", processed, total: currentDeviceCount });
      const batchSize = label === "KPI, рейтинги и coverage" ? DASHBOARD_KPI_BATCH_SIZE : chunk.length || 1;
      for (let offset = 0; offset < chunk.length; offset += batchSize) {
        const batch = chunk.slice(offset, offset + batchSize);
        await visit(batch, chunkIdentityIndex);
        processed += batch.length;
        onProgress({ phase: "progress", pass, passes: totalPasses, label, processed, total: currentDeviceCount });
        if (label === "KPI, рейтинги и coverage" && offset + batch.length < chunk.length) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
      return true;
    });
    if (!isCurrent()) return false;
    if (current.id && metadata?.id) {
      if (metadata.id !== current.id) throw new Error("Во время расчёта изменился выбранный Final");
      const signature = JSON.stringify([metadata.id, metadata.createdAt || "", Number(metadata.deviceCount || 0), Number(metadata.chunkCount || 0), Number(metadata.dataRevision || 0)]);
      if (observedSnapshotSignature && observedSnapshotSignature !== signature) throw new Error("Выбранный Final изменился во время потокового расчёта. Обновите Dashboard и повторите.");
      observedSnapshotSignature = signature;
    }
    onProgress({ phase: "complete", pass, passes: totalPasses, label, processed, total: currentDeviceCount });
    return true;
  };
  const createSummary = (options = {}) => createFinalComparisonSummary(baseline, timestamp, {
    deviceMatches,
    includeChangeLocations: false,
    previousCount: resolvedPreviousCount,
    deviceCount: includeCurrentStatusMask ? currentDeviceCount : null,
    includeAbsentPositionMask,
    includeCurrentStatusMask,
    ...options,
  });

  const comparisonPassOptions = { includeAmbiguousPositionMask: Boolean(visitPreviousChunks) };
  const observeSummaryChunk = async (summary, chunk, identityIndex) => {
    summary.observeChunk(chunk, identityIndex);
  };
  const finishSummary = async (summary, pass, label, onPreviousChunk = null) => {
    if (!visitPreviousChunks) return summary.finish();
    let previousOffset = 0;
    onProgress({ phase: "start", pass, passes: totalPasses, label, processed: previousOffset, total: resolvedPreviousCount });
    await visitPreviousChunks(async (chunk = []) => {
      for (let offset = 0; offset < chunk.length; offset += DASHBOARD_KPI_BATCH_SIZE) {
        const page = chunk.slice(offset, offset + DASHBOARD_KPI_BATCH_SIZE);
        summary.observePreviousChunk(page, previousOffset + offset);
        await onPreviousChunk?.(page, previousOffset + offset);
      }
      previousOffset += chunk.length;
      onProgress({ phase: "progress", pass, passes: totalPasses, label, processed: previousOffset, total: resolvedPreviousCount });
    });
    if (previousOffset !== resolvedPreviousCount) {
      throw new Error("Поток предыдущего Final не совпал с метаданными числа устройств");
    }
    const result = summary.finish({ streamedPrevious: true });
    onProgress({ phase: "complete", pass, passes: totalPasses, label, processed: previousOffset, total: resolvedPreviousCount });
    return result;
  };

  const ambiguous = [];
  const identityConflicts = [];
  const ambiguousDevices = new WeakSet();
  const currentRoomLocations = pagedRoomChanges ? null : new Map();
  const comparisonRoomLocations = pagedRoomChanges ? null : new Map();
  const manufacturerOptions = pagedRoomChanges ? null : new Set();
  const roomOptions = pagedRoomChanges ? null : new Set();
  const roomLocationEvidenceCache = pagedRoomChanges ? new Map() : null;
  const writeAnalyticsMetricMaps = async (metricMaps) => {
    if (!pagedRoomChanges) return;
    const metrics = {};
    for (const [metric, counts] of metricMaps) {
      if (!counts.size) continue;
      metrics[metric] = [...counts].map(([value, count]) => ({ value, count }));
      counts.clear();
    }
    if (Object.keys(metrics).length) await roomChangeAccumulator.writeAnalyticsBatches(metrics);
  };
  const roomLocationEvidenceForDevices = async (metric, devices) => {
    const keys = new Set();
    for (const device of devices) {
      const room = roomDescriptor(device);
      if (room.room && !room.smartroomId) keys.add(locationKey({ ...room, smartroomId: "" }));
    }
    if (!keys.size) return new Map();
    if (!roomLocationEvidenceCache.has(metric)) roomLocationEvidenceCache.set(metric, new Map());
    const cache = roomLocationEvidenceCache.get(metric);
    const result = new Map();
    const missing = [];
    for (const key of keys) {
      if (!cache.has(key)) {
        missing.push(key);
        continue;
      }
      const value = cache.get(key);
      cache.delete(key);
      cache.set(key, value);
      if (value !== undefined) result.set(key, value);
    }
    if (missing.length) {
      const fetched = await roomChangeAccumulator.roomLocationEvidence(metric, missing);
      for (const key of missing) {
        const value = fetched.has(key) ? fetched.get(key) : undefined;
        cache.set(key, value);
        if (value !== undefined) result.set(key, value);
      }
    }
    while (cache.size > 500) cache.delete(cache.keys().next().value);
    return result;
  };
  const comparisonPass = createSummary({
    ...comparisonPassOptions,
    onAmbiguous: (row) => {
      if (ambiguous.length < MAX_COMPARISON_DIAGNOSTIC_PREVIEW) ambiguous.push(row);
      addAmbiguousDevices(ambiguousDevices, row);
    },
    onIdentityConflict: (row) => {
      if (identityConflicts.length < MAX_COMPARISON_DIAGNOSTIC_PREVIEW) identityConflicts.push(row);
    },
  });
  if (!await scan("Сверка идентичности и сбор индексов", async (chunk, identityIndex) => {
    const projectedChunk = chunk.map(compactComparisonDevice);
    await observeSummaryChunk(comparisonPass, projectedChunk, identityIndex);
    if (!pagedRoomChanges) {
      for (const device of projectedChunk) {
        const manufacturer = deviceManufacturer(device);
        const room = text(device.room);
        if (manufacturer) manufacturerOptions.add(manufacturer);
        if (room) roomOptions.add(room);
        if (!deviceMatches(device)) continue;
        addRoomSmartroomEvidence(currentRoomLocations, device);
        if (!ambiguousDevices.has(device)) addRoomSmartroomEvidence(comparisonRoomLocations, device);
      }
      return;
    }
    for (let offset = 0; offset < projectedChunk.length; offset += DASHBOARD_KPI_BATCH_SIZE) {
      const options = new Map([["manufacturer-option", new Map()], ["room-option", new Map()]]);
      const currentEvidence = new Map();
      const comparisonEvidence = new Map();
      for (let index = offset; index < Math.min(projectedChunk.length, offset + DASHBOARD_KPI_BATCH_SIZE); index += 1) {
        const device = projectedChunk[index];
        const manufacturer = deviceManufacturer(device);
        const room = text(device.room);
        if (manufacturer) options.get("manufacturer-option").set(manufacturer, (options.get("manufacturer-option").get(manufacturer) || 0) + 1);
        if (room) options.get("room-option").set(room, (options.get("room-option").get(room) || 0) + 1);
        if (!deviceMatches(device)) continue;
        addRoomSmartroomEvidence(currentEvidence, device);
        if (!ambiguousDevices.has(device)) addRoomSmartroomEvidence(comparisonEvidence, device);
      }
      await writeAnalyticsMetricMaps(options);
      await roomChangeAccumulator.writeRoomLocationEvidence("room-location-current", [...currentEvidence].map(([value, smartroomId]) => ({ value, smartroomId })));
      await roomChangeAccumulator.writeRoomLocationEvidence("room-location-comparison", [...comparisonEvidence].map(([value, smartroomId]) => ({ value, smartroomId })));
    }
  })) return null;
  const compared = await finishSummary(comparisonPass, 1, "Подсчёт отсутствующих устройств предыдущего Final", async (chunk, previousOffset) => {
    if (pagedRoomChanges) {
      const evidence = new Map();
      for (let index = 0; index < chunk.length; index += 1) {
        const position = previousOffset + index;
        if (deviceMatches(chunk[index]) && !comparisonPass.isAmbiguousPreviousPosition(position)) {
          addRoomSmartroomEvidence(evidence, chunk[index]);
        }
      }
      await roomChangeAccumulator.writeRoomLocationEvidence(
        "room-location-comparison",
        [...evidence].map(([value, smartroomId]) => ({ value, smartroomId })),
      );
      return;
    }
    for (let index = 0; index < chunk.length; index += 1) {
      const position = previousOffset + index;
      if (deviceMatches(chunk[index]) && !comparisonPass.isAmbiguousPreviousPosition(position)) addRoomSmartroomEvidence(comparisonRoomLocations, chunk[index]);
    }
  });

  const vendorCounts = pagedRoomChanges ? null : new Map();
  const modelCounts = pagedRoomChanges ? null : new Map();
  const manufacturerKeys = pagedRoomChanges ? null : new Set();
  const currentRoomKeys = pagedRoomChanges ? null : new Set();
  const unassignedVendorCounts = pagedRoomChanges ? null : new Map();
  const unassignedModelCounts = pagedRoomChanges ? null : new Map();
  const anomalyRooms = new Map();
  const pagedRoomSwitches = pagedRoomChanges;
  const pendingRoomSwitchVotes = new Map();
  const changeRooms = roomChangeAccumulator ? null : new Map();
  const roomOrder = pagedRoomChanges ? null : new Map();
  const pendingRoomMembers = new Map();
  let nextRoomOrder = 0;
  let deviceCount = 0;
  let unassignedCount = 0;
  let anonymous = 0;
  const addCount = (counts, value) => counts.set(value, (counts.get(value) || 0) + 1);
  const addChangeMember = (device, identity, changed, roster = false, locationToIds = comparisonRoomLocations) => {
    const descriptor = reconciledRoomDescriptor(device, locationToIds);
    if (!descriptor.key) return;
    if (roomChangeAccumulator) {
      let order = null;
      if (!pagedRoomChanges) {
        order = roomOrder.get(descriptor.key);
        if (!order) {
          order = { descriptor, value: nextRoomOrder++ };
          roomOrder.set(descriptor.key, order);
        }
      }
      const memberKey = identity || stableIdentity(device) || `anonymous:${anonymous++}`;
      const value = JSON.stringify([descriptor.key, memberKey]);
      const existing = pendingRoomMembers.get(value);
      pendingRoomMembers.set(value, {
        value,
        data: {
          descriptor: order?.descriptor || descriptor,
          ...(order ? { roomOrder: order.value } : {}),
          changed: Boolean(existing?.data.changed || changed),
          rosterCount: (existing?.data.rosterCount || 0) + (roster ? 1 : 0),
        },
      });
      return;
    }
    if (!changeRooms.has(descriptor.key)) changeRooms.set(descriptor.key, { descriptor, members: new Map(), deviceCount: 0, changedCount: 0, rosterCount: 0 });
    const room = changeRooms.get(descriptor.key);
    const memberKey = identity || stableIdentity(device) || `anonymous:${anonymous++}`;
    if (!room.members.has(memberKey)) {
      room.members.set(memberKey, Boolean(changed));
      room.deviceCount += 1;
      if (changed) room.changedCount += 1;
    } else if (changed && !room.members.get(memberKey)) {
      room.members.set(memberKey, true);
      room.changedCount += 1;
    }
    if (roster) room.rosterCount += 1;
  };
  const flushRoomChangeMembers = async () => {
    if (!roomChangeAccumulator || !pendingRoomMembers.size) return;
    const page = [...pendingRoomMembers.values()];
    pendingRoomMembers.clear();
    if (pagedRoomChanges) await roomChangeAccumulator.writeOrderedBatch(page);
    else await roomChangeAccumulator.writeBatch(page);
  };
  const flushRoomSwitchVotes = async () => {
    if (!pagedRoomSwitches || !pendingRoomSwitchVotes.size) return;
    const page = [...pendingRoomSwitchVotes.values()];
    pendingRoomSwitchVotes.clear();
    await roomChangeAccumulator.writeRoomSwitchVotes(page);
  };
  const pendingRoomChangeEvents = [];
  let roomEventSequence = 0;
  const processRoomChangeEvents = async () => {
    if (!pagedRoomChanges || !pendingRoomChangeEvents.length) return;
    const events = pendingRoomChangeEvents.splice(0, pendingRoomChangeEvents.length);
    const devices = [];
    for (const event of events) {
      if (event.type === "modified") devices.push(event.row.before, event.row.after);
      else if (event.type === "unchanged") devices.push(event.row.before, event.row.after);
      else devices.push(event.device);
    }
    const locationToIds = await roomLocationEvidenceForDevices("room-location-comparison", devices);
    const detailRows = [];
    const rosterRows = [];
    const record = (key, event) => {
      if (!key || !roomChangeAccumulator.writeRoomChangeDetails) return;
      const value = JSON.stringify(key) + ":" + String(roomEventSequence++).padStart(12, "0");
      detailRows.push({ value, data: event });
    };
    for (const event of events) {
      if (event.type !== "absent" && roomChangeAccumulator.writeRoomRosterPositions) {
        const key = reconciledRoomDescriptor(event.row?.after || event.device, locationToIds).key;
        if (key) rosterRows.push({
          value: JSON.stringify(key) + ":" + String(event.position).padStart(12, "0"),
          data: event.position,
        });
      }
      if (event.type === "added") {
        addChangeMember(event.device, stableIdentity(event.device), true, true, locationToIds);
        record(reconciledRoomDescriptor(event.device, locationToIds).key, event);
      } else if (event.type === "modified") {
        const { row } = event;
        const beforeRoom = reconciledRoomDescriptor(row.before, locationToIds);
        const afterRoom = reconciledRoomDescriptor(row.after, locationToIds);
        const detail = { type: "modified", before: row.before, device: row.after, changes: row.changes };
        record(afterRoom.key, detail);
        if (beforeRoom.key !== afterRoom.key) record(beforeRoom.key, detail);
        const identity = row.identity || stableIdentity(row.after) || stableIdentity(row.before);
        if (beforeRoom.key !== afterRoom.key) {
          addChangeMember(row.before, identity, true, false, locationToIds);
          addChangeMember(row.after, identity, true, true, locationToIds);
        } else addChangeMember(row.after, identity, true, true, locationToIds);
      } else if (event.type === "unchanged") {
        const { row } = event;
        addChangeMember(row.after, row.identity || stableIdentity(row.after) || stableIdentity(row.before), false, true, locationToIds);
      } else if (event.type === "absent") {
        addChangeMember(event.device, stableIdentity(event.device), true, false, locationToIds);
        record(reconciledRoomDescriptor(event.device, locationToIds).key, event);
      }
    }
    if (detailRows.length) await roomChangeAccumulator.writeRoomChangeDetails(detailRows);
    if (rosterRows.length) await roomChangeAccumulator.writeRoomRosterPositions(rosterRows);
  };
  const statusVendors = new Map();
  const countStatusVendor = (device) => addCount(statusVendors, deviceManufacturer(device) || "Unknown");
  const analyticsPass = createSummary({
    onAdded: (device, position) => {
      if (pagedRoomChanges) pendingRoomChangeEvents.push({ type: "added", device, position });
      else addChangeMember(device, stableIdentity(device), true, true);
    },
    onModified: (row, position) => {
      if (dashboardStatus === "changed") countStatusVendor(row.after);
      if (pagedRoomChanges) {
        pendingRoomChangeEvents.push({ type: "modified", row, position });
        return;
      }
      const beforeRoom = reconciledRoomDescriptor(row.before, comparisonRoomLocations);
      const afterRoom = reconciledRoomDescriptor(row.after, comparisonRoomLocations);
      const identity = row.identity || stableIdentity(row.after) || stableIdentity(row.before);
      if (beforeRoom.key !== afterRoom.key) {
        addChangeMember(row.before, identity, true);
        addChangeMember(row.after, identity, true, true);
      } else addChangeMember(row.after, identity, true, true);
    },
    onUnchanged: (row, position) => {
      if (dashboardStatus === "unchanged") countStatusVendor(row.after);
      if (pagedRoomChanges) pendingRoomChangeEvents.push({ type: "unchanged", row, position });
      else addChangeMember(row.after, row.identity || stableIdentity(row.after) || stableIdentity(row.before), false, true);
    },
    onAbsent: (device) => {
      if (pagedRoomChanges) pendingRoomChangeEvents.push({ type: "absent", device });
      else addChangeMember(device, stableIdentity(device), true);
    },
  });
  if (!await scan("KPI, рейтинги и coverage", async (chunk, identityIndex) => {
    onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "KPI: подготовка блока", processed: deviceCount, total: currentDeviceCount });
    const projectedChunk = chunk.map(compactComparisonDevice);
    const currentRoomLocationsForBatch = pagedRoomChanges
      ? await roomLocationEvidenceForDevices("room-location-current", projectedChunk)
      : currentRoomLocations;
    const aggregateCounts = new Map();
    const countMetric = (metric, value) => {
      const normalized = String(value);
      if (!pagedRoomChanges) {
        const target = {
          vendor: vendorCounts,
          model: modelCounts,
          "unassigned-vendor": unassignedVendorCounts,
          "unassigned-model": unassignedModelCounts,
        }[metric];
        addCount(target, normalized);
        return;
      }
      if (!aggregateCounts.has(metric)) aggregateCounts.set(metric, new Map());
      const counts = aggregateCounts.get(metric);
      counts.set(normalized, (counts.get(normalized) || 0) + 1);
    };
    const addUniqueMetric = (metric, value) => {
      const normalized = String(value);
      if (!pagedRoomChanges) {
        (metric === "manufacturer-key" ? manufacturerKeys : currentRoomKeys).add(normalized);
        return;
      }
      if (!aggregateCounts.has(metric)) aggregateCounts.set(metric, new Map());
      const values = aggregateCounts.get(metric);
      values.set(normalized, values.get(normalized) || 1);
    };
    for (const device of projectedChunk) {
      if (!deviceMatches(device)) continue;
      deviceCount += 1;
      const manufacturer = deviceManufacturer(device);
      const model = text(device.model);
      countMetric("vendor", manufacturer || "Unknown");
      countMetric("model", model || "Unknown");
      if (manufacturer) addUniqueMetric("manufacturer-key", keyText(manufacturer));
      const room = reconciledRoomDescriptor(device, currentRoomLocationsForBatch);
      if (room.key) addUniqueMetric("room-key", room.key);
      if (!hasKnownRoom(device)) {
        unassignedCount += 1;
        countMetric("unassigned-vendor", manufacturer || "Unknown");
        countMetric("unassigned-model", model || "Unknown");
      }
      const sourceRoom = roomDescriptor(device);
      const locationIds = !sourceRoom.smartroomId && sourceRoom.room
        ? currentRoomLocationsForBatch.get(locationKey({ ...sourceRoom, smartroomId: "" }))
        : undefined;
      // Match analyzeRoomSwitchAnomalies: an anonymous row at a location
      // shared by multiple Smartroom IDs cannot vote in any room's anomaly.
      if (room.key && room.room && locationIds !== null) {
        const switchIp = normalizeIp(device.switchIp) || "missing";
        if (pagedRoomSwitches) {
          const value = `${encodeURIComponent(room.key)}|${switchIp}`;
          const current = pendingRoomSwitchVotes.get(value);
          pendingRoomSwitchVotes.set(value, {
            value,
            count: Number(current?.count || 0) + 1,
            data: current?.data || { roomKey: room.key, descriptor: room },
          });
        } else {
          if (!anomalyRooms.has(room.key)) anomalyRooms.set(room.key, { ...room, deviceCount: 0, switches: new Map() });
          const anomaly = anomalyRooms.get(room.key);
          anomaly.deviceCount += 1;
          addCount(anomaly.switches, switchIp);
        }
      }
    }
    await writeAnalyticsMetricMaps(aggregateCounts);
    onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "KPI: сверка identity", processed: deviceCount, total: currentDeviceCount });
    onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "KPI: подсчёт статусов", processed: deviceCount, total: currentDeviceCount });
    analyticsPass.observeChunk(projectedChunk, identityIndex);
    await processRoomChangeEvents();
    await flushRoomChangeMembers();
    await flushRoomSwitchVotes();
    onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "KPI: блок обработан", processed: deviceCount, total: currentDeviceCount });
  })) return null;
  onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "Завершение точной сверки статусов", processed: currentDeviceCount, total: currentDeviceCount });
  await finishSummary(analyticsPass, 2, "Проверка baseline статусов", processRoomChangeEvents);
  await flushRoomChangeMembers();
  onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "Сводка статусов готова", processed: currentDeviceCount, total: currentDeviceCount });

  const roomSwitchAnomalies = [];
  let roomSwitchAnomalyCount = 0;
  if (pagedRoomSwitches) {
    let aggregate = null;
    let aggregateKey = "";
    const summaryBatch = [];
    const flushAnomalySummary = async () => {
      if (!aggregate) return;
      const knownDeviceCount = aggregate.knownDeviceCount;
      if (knownDeviceCount >= 3 && aggregate.switchCount >= 2 && aggregate.dominantCount > knownDeviceCount / 2) {
        const deviationCount = knownDeviceCount - aggregate.dominantCount;
        summaryBatch.push({
          value: aggregate.key,
          count: deviationCount,
          data: {
            ...aggregate.descriptor,
            deviceCount: aggregate.deviceCount,
            dominantIp: aggregate.dominantIp,
            switchCount: aggregate.switchCount,
            missingSwitchDevices: aggregate.missingSwitchDevices,
            deviationCount,
          },
        });
        roomSwitchAnomalyCount += 1;
        if (summaryBatch.length >= 500) {
          await roomChangeAccumulator.writeRoomSwitchSummaries(summaryBatch.splice(0, summaryBatch.length));
        }
      }
      aggregate = null;
      aggregateKey = "";
    };
    await roomChangeAccumulator.forEachRoomSwitchVotes(async (rows) => {
      for (const row of rows) {
        const roomKey = row.data?.roomKey;
        const descriptor = row.data?.descriptor;
        const separator = String(row.value).indexOf("|");
        if (typeof roomKey !== "string" || !descriptor || separator < 0
          || String(row.value).slice(0, separator) !== encodeURIComponent(roomKey)) {
          throw new Error("Запись switch-IP агрегата имеет некорректный формат");
        }
        if (aggregateKey !== roomKey) {
          await flushAnomalySummary();
          aggregateKey = roomKey;
          aggregate = { key: roomKey, descriptor, deviceCount: 0, knownDeviceCount: 0, switchCount: 0, missingSwitchDevices: 0, dominantIp: "", dominantCount: 0 };
        }
        const switchIp = String(row.value).slice(separator + 1);
        const count = Number(row.count || 0);
        aggregate.deviceCount += count;
        if (switchIp === "missing") {
          aggregate.missingSwitchDevices += count;
          continue;
        }
        aggregate.knownDeviceCount += count;
        aggregate.switchCount += 1;
        if (count > aggregate.dominantCount || (count === aggregate.dominantCount && switchIp.localeCompare(aggregate.dominantIp) < 0)) {
          aggregate.dominantIp = switchIp;
          aggregate.dominantCount = count;
        }
      }
    });
    await flushAnomalySummary();
    if (summaryBatch.length) await roomChangeAccumulator.writeRoomSwitchSummaries(summaryBatch);
  } else {
    for (const room of anomalyRooms.values()) {
      const { entries: known, deviceCount: knownDeviceCount } = knownSwitchCounts(room.switches);
      if (knownDeviceCount < 3 || known.length < 2) continue;
      if (known[0][1] <= knownDeviceCount / 2) continue;
      roomSwitchAnomalies.push({
        ...room,
        dominantIp: known[0][0],
        switchCount: known.length,
        missingSwitchDevices: room.switches.get("missing") || 0,
        deviationCount: knownDeviceCount - known[0][1],
        switches: Object.fromEntries(known),
      });
    }
    roomSwitchAnomalies.sort((left, right) => right.deviationCount - left.deviationCount || left.room.localeCompare(right.room, "ru"));
    roomSwitchAnomalyCount = roomSwitchAnomalies.length;
  }
  const roomChanges = [];
  let changedRoomCount = 0;
  let allChangedRoomCount = 0;
  if (roomChangeAccumulator) {
    let aggregate = null;
    let aggregateKey = null;
    const summaryBatch = [];
    const writeSummaries = async () => {
      if (!summaryBatch.length) return;
      const page = summaryBatch.splice(0, summaryBatch.length);
      await roomChangeAccumulator.writeSummaryBatch(page);
    };
    const addSummary = async (row) => {
      if (summaryBatch.length >= 500) await writeSummaries();
      summaryBatch.push(row);
    };
    const flushAggregate = async () => {
      if (!aggregate) return;
      aggregate.allChanged = aggregate.deviceCount > 0 && aggregate.changedCount === aggregate.deviceCount;
      if (aggregate.changedCount) changedRoomCount += 1;
      if (aggregate.allChanged) allChangedRoomCount += 1;
      if (pagedRoomChanges) {
        if (aggregate.changedCount) {
          await addSummary({
            metric: "room-change-summary-changed",
            value: String(aggregate.roomOrder).padStart(12, "0"),
            count: 1,
            data: {
              descriptor: {
                key: aggregate.key,
                smartroomId: aggregate.smartroomId,
                businessUnit: aggregate.businessUnit,
                city: aggregate.city,
                site: aggregate.site,
                floor: aggregate.floor,
                room: aggregate.room,
                address: aggregate.address,
              },
              roomOrder: aggregate.roomOrder,
              changed: true,
              rosterCount: aggregate.rosterCount,
              deviceCount: aggregate.deviceCount,
              changedCount: aggregate.changedCount,
              allChanged: aggregate.allChanged,
            },
          });
        }
        if (aggregate.allChanged) {
          await addSummary({
            metric: "room-change-summary-all",
            value: String(aggregate.roomOrder).padStart(12, "0"),
            count: 1,
            data: {
              descriptor: {
                key: aggregate.key,
                smartroomId: aggregate.smartroomId,
                businessUnit: aggregate.businessUnit,
                city: aggregate.city,
                site: aggregate.site,
                floor: aggregate.floor,
                room: aggregate.room,
                address: aggregate.address,
              },
              roomOrder: aggregate.roomOrder,
              changed: true,
              rosterCount: aggregate.rosterCount,
              deviceCount: aggregate.deviceCount,
              changedCount: aggregate.changedCount,
              allChanged: true,
            },
          });
        }
      } else {
        roomChanges.push(aggregate);
      }
      aggregate = null;
      aggregateKey = null;
    };
    await roomChangeAccumulator.forEach(async (rows) => {
      for (const { data } of rows) {
        const { descriptor, roomOrder: order, changed, rosterCount } = data;
        if (aggregateKey !== descriptor.key) {
          await flushAggregate();
          aggregateKey = descriptor.key;
          aggregate = {
            ...descriptor,
            roomOrder: order,
            deviceCount: 0,
            rosterCount: 0,
            changedCount: 0,
          };
        }
        aggregate.deviceCount += 1;
        aggregate.rosterCount += rosterCount;
        if (changed) aggregate.changedCount += 1;
      }
    });
    await flushAggregate();
    await writeSummaries();
    if (!pagedRoomChanges) {
      roomChanges.sort((left, right) => left.roomOrder - right.roomOrder);
      for (const room of roomChanges) delete room.roomOrder;
    }
  } else {
    for (const room of changeRooms.values()) {
      roomChanges.push({ ...room.descriptor, deviceCount: room.deviceCount, rosterCount: room.rosterCount, changedCount: room.changedCount, allChanged: room.deviceCount > 0 && room.changedCount === room.deviceCount });
    }
    for (const room of roomChanges) {
      if (room.changedCount) changedRoomCount += 1;
      if (room.allChanged) allChangedRoomCount += 1;
    }
  }
  onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "Сводка помещений готова", processed: currentDeviceCount, total: currentDeviceCount });
  const sortCounts = (counts) => sortCountRows(counts);
  const comparison = {
    added: [], absent: [], modified: [], unchanged: [], critical: [],
    ambiguous,
    identityConflicts,
    timestamp,
    addedCount: compared.added,
    absentCount: compared.absent,
    modifiedDeviceCount: compared.modified,
    unchangedCount: compared.unchanged,
    modifiedEventCount: compared.modifiedEventCount,
    criticalModifiedEventCount: compared.criticalModifiedEventCount,
    criticalModifiedDeviceCount: compared.criticalModifiedDeviceCount,
    ambiguousCount: compared.ambiguous,
    identityConflictCount: compared.identityConflicts,
    codecChanges: compared.codecChanges,
    ...(compared.absentPositionMask ? { absentPositionMask: compared.absentPositionMask } : {}),
    ...(compared.currentStatusMask ? { currentStatusMask: compared.currentStatusMask } : {}),
  };
  const previousMetadata = { ...previous };
  delete previousMetadata.devices;
  const dashboardExportSummary = {
    ...(dashboardStatus === "all" ? {} : { statusVendors: topCountRows(dashboardStatus === "missing" ? new Map(Object.entries(compared.absentVendors)) : statusVendors, 10) }),
    fieldChanges: sortCounts(new Map(Object.entries(compared.fieldChanges))),
    absentVendors: sortCounts(new Map(Object.entries(compared.absentVendors))),
  };
  const countOrder = (left, right) => right.value - left.value || left.label.localeCompare(right.label, "ru");
  const optionOrder = (left, right) => left.localeCompare(right, "ru", { sensitivity: "base" }) || left.localeCompare(right);
  const readAnalyticsMetricRows = async (metric, limit = null) => {
    const rows = [];
    await roomChangeAccumulator.forEachAnalyticsMetric(metric, (page) => {
      for (const row of page) {
        const candidate = { label: row.value, value: Number(row.count || 0) };
        if (limit === null) {
          rows.push(candidate);
          continue;
        }
        let low = 0;
        let high = rows.length;
        while (low < high) {
          const middle = (low + high) >>> 1;
          if (countOrder(candidate, rows[middle]) < 0) high = middle;
          else low = middle + 1;
        }
        if (low >= limit) continue;
        rows.splice(low, 0, candidate);
        if (rows.length > limit) rows.pop();
      }
    });
    if (limit === null) rows.sort(countOrder);
    return rows;
  };
  const readAnalyticsMetricOptions = async (metric) => {
    const values = [];
    await roomChangeAccumulator.forEachAnalyticsMetric(metric, (page) => {
      for (const row of page) values.push(row.value);
    });
    return values.sort(optionOrder);
  };
  const dashboardFilterOptions = pagedRoomChanges ? {
    manufacturers: await readAnalyticsMetricOptions("manufacturer-option"),
    rooms: await readAnalyticsMetricOptions("room-option"),
  } : {
    manufacturers: [...manufacturerOptions].sort(optionOrder),
    rooms: [...roomOptions].sort(optionOrder),
  };
  const dashboardRankings = pagedRoomChanges ? {
    vendors: await readAnalyticsMetricRows("vendor", 12),
    models: await readAnalyticsMetricRows("model", 12),
    unassignedVendors: await readAnalyticsMetricRows("unassigned-vendor"),
    unassignedModels: await readAnalyticsMetricRows("unassigned-model"),
    manufacturerCount: await roomChangeAccumulator.analyticsMetricCount("manufacturer-key"),
    roomCount: await roomChangeAccumulator.analyticsMetricCount("room-key"),
  } : null;
  if (releasePreviousDevices) {
    previous.devices = [];
    baseline = null;
  }
  onProgress({ phase: "stage", pass: 2, passes: totalPasses, label: "Сборка результатов Dashboard готова", processed: currentDeviceCount, total: currentDeviceCount });
  return {
    current: { ...current },
    previous: previousMetadata,
    comparison,
    dashboardExportSummary,
    devices: [],
    dashboardFilterOptions,
    kpis: {
      devices: deviceCount,
      modified: compared.modified,
      absent: compared.absent,
      unchanged: compared.unchanged,
      manufacturers: dashboardRankings?.manufacturerCount ?? manufacturerKeys.size,
      rooms: dashboardRankings?.roomCount ?? currentRoomKeys.size,
      withoutRoom: unassignedCount,
      changedRooms: changedRoomCount,
      allChangedRooms: allChangedRoomCount,
      switchAnomalyRooms: roomSwitchAnomalyCount,
      codecChanges: compared.codecChanges,
    },
    vendors: dashboardRankings?.vendors ?? sortCounts(vendorCounts).slice(0, 12),
    models: dashboardRankings?.models ?? sortCounts(modelCounts).slice(0, 12),
    unassignedVendors: dashboardRankings?.unassignedVendors ?? sortCounts(unassignedVendorCounts),
    unassignedModels: dashboardRankings?.unassignedModels ?? sortCounts(unassignedModelCounts),
    roomChanges,
    ...(pagedRoomChanges ? { roomChangeIndex: { queryId: roomChangeAccumulator.queryId } } : {}),
    ...(pagedRoomSwitches ? { roomSwitchAnomalyIndex: { queryId: roomChangeAccumulator.queryId } } : {}),
    roomSwitchAnomalies,
    weekly: [],
    totals: [],
  };
}

export function releaseDashboardCurrentDevices(analytics) {
  if (!analytics?.current?.id) return analytics;
  delete analytics.current.devices;
  delete analytics.devices;
  const modifiedRows = analytics.comparison.modified || [];
  if (!Number.isFinite(Number(analytics.comparison.modifiedDeviceCount))) analytics.comparison.modifiedDeviceCount = modifiedRows.length;
  const needsModifiedEventCount = !Number.isFinite(Number(analytics.comparison.modifiedEventCount));
  const needsCriticalEventCount = !Number.isFinite(Number(analytics.comparison.criticalModifiedEventCount));
  const needsCriticalDeviceCount = !Number.isFinite(Number(analytics.comparison.criticalModifiedDeviceCount));
  if (needsModifiedEventCount || needsCriticalEventCount || needsCriticalDeviceCount) {
    let modifiedEventCount = 0;
    let criticalModifiedEventCount = 0;
    let criticalModifiedDeviceCount = 0;
    for (const row of modifiedRows) {
      let criticalDevice = false;
      for (const change of row.changes || []) {
        modifiedEventCount += 1;
        const before = String(change.oldValue ?? "").trim();
        const after = String(change.newValue ?? "").trim();
        if (["mac", "ip", "switchIp"].includes(change.field) && before && after && keyText(before) !== keyText(after)) {
          criticalModifiedEventCount += 1;
        }
        if (isCriticalHistoryChange("modified", change.field, change.oldValue, change.newValue)) criticalDevice = true;
      }
      if (criticalDevice) criticalModifiedDeviceCount += 1;
    }
    if (needsModifiedEventCount) analytics.comparison.modifiedEventCount = modifiedEventCount;
    if (needsCriticalEventCount) analytics.comparison.criticalModifiedEventCount = criticalModifiedEventCount;
    if (needsCriticalDeviceCount) analytics.comparison.criticalModifiedDeviceCount = criticalModifiedDeviceCount;
  }
  analytics.comparison.modified = [];
  analytics.comparison.addedCount = Math.max(analytics.comparison.added.length, Math.floor(Number(analytics.comparison.addedCount) || 0));
  analytics.comparison.added = [];
  analytics.comparison.absentCount = Math.max(analytics.comparison.absent.length, Math.floor(Number(analytics.comparison.absentCount) || 0));
  analytics.comparison.absent = [];
  return analytics;
}

export function createWeeklyComparisonAccumulator() {
  const weekly = new Map();
  const observeSummary = (current, comparison) => {
    const key = weekKey(current.createdAt);
    const bucket = weekly.get(key) || { label: key, modified: 0, added: 0, absent: 0, rooms: new Set(), macs: new Set() };
    bucket.modified += comparison.modified;
    bucket.added += comparison.added;
    bucket.absent += comparison.absent;
    comparison.rooms.forEach((room) => bucket.rooms.add(room));
    comparison.macs.forEach((mac) => bucket.macs.add(mac));
    weekly.set(key, bucket);
  };
  return Object.freeze({
    observe(previous, current, comparison = compareFinals(previous.devices || [], current.devices || [], current.createdAt)) {
      const key = weekKey(current.createdAt);
      const bucket = weekly.get(key) || { label: key, modified: 0, added: 0, absent: 0, rooms: new Set(), macs: new Set() };
      bucket.modified += comparison.modified.length;
      bucket.added += comparison.added.length;
      bucket.absent += comparison.absent.length;
      comparison.modified.forEach((row) => {
        const room = locationKey(row.after);
        if (room) bucket.rooms.add(room);
        if (row.after.mac) bucket.macs.add(row.after.mac);
      });
      weekly.set(key, bucket);
    },
    observeSummary(current, comparison) { observeSummary(current, comparison); },
    result() {
      const rows = [];
      for (const item of weekly.values()) rows.push({ ...item, rooms: item.rooms.size, macs: item.macs.size });
      rows.sort((left, right) => left.label.localeCompare(right.label));
      return fillWeeklyGaps(rows);
    },
  });
}

export function buildAnalytics(snapshots = [], selectedBaseId = "", selectedCurrentId = "") {
  const ordered = [...snapshots].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const current = ordered.find((snapshot) => snapshot.id === selectedCurrentId) || ordered.at(-1) || { devices: [] };
  const currentIndex = ordered.indexOf(current);
  const previous = ordered.find((snapshot) => snapshot.id === selectedBaseId) || ordered[currentIndex - 1] || { devices: [] };
  const analytics = buildSelectedAnalytics(previous, current);
  const weekly = createWeeklyComparisonAccumulator();
  const snapshotChanges = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const before = ordered[index - 1];
    const after = ordered[index];
    const comparison = compareFinals(before.devices || [], after.devices || [], after.createdAt);
    weekly.observe(before, after, comparison);
    snapshotChanges.push({ label: after.name || after.createdAt, added: comparison.added.length, absent: comparison.absent.length });
  }
  analytics.weekly = weekly.result();
  analytics.snapshotChanges = snapshotChanges;
  analytics.totals = buildSnapshotTotalSeries(ordered, { snapshotsAscending: true });
  return analytics;
}

function presenceMac(device) {
  if (typeof device === "string") return firstMac(device);
  return firstMac(device?.mac, device?.macFormatted);
}

export function createPresenceChurnTracker() {
  const indexes = new Map();
  const macByIndex = [];
  const details = new Map();
  const snapshotDates = [];
  let capacity = 0;
  let transitions = new Uint32Array(0);
  let present = new Uint32Array(0);
  let disappearances = new Uint32Array(0);
  let reappearances = new Uint32Array(0);
  let presentLast = new Uint8Array(0);
  let everSeen = new Uint8Array(0);
  let firstSeenIndex = new Int32Array(0);
  let lastSeenIndex = new Int32Array(0);
  let seenInSnapshot = new Uint32Array(0);
  let previousPositions = new Uint32Array(0);
  let previousPositionCount = 0;
  let incoming = null;
  let snapshotCount = 0;
  let snapshotGeneration = 0;
  const ensureCapacity = (required) => {
    if (required <= capacity) return;
    const nextCapacity = Math.max(16, capacity ? capacity * 2 : 16, required);
    const grow = (array, Type, fill = 0) => {
      const next = new Type(nextCapacity);
      next.set(array);
      if (fill !== 0) next.fill(fill, array.length);
      return next;
    };
    transitions = grow(transitions, Uint32Array);
    present = grow(present, Uint32Array);
    disappearances = grow(disappearances, Uint32Array);
    reappearances = grow(reappearances, Uint32Array);
    presentLast = grow(presentLast, Uint8Array);
    everSeen = grow(everSeen, Uint8Array);
    firstSeenIndex = grow(firstSeenIndex, Int32Array, -1);
    lastSeenIndex = grow(lastSeenIndex, Int32Array, -1);
    seenInSnapshot = grow(seenInSnapshot, Uint32Array);
    capacity = nextCapacity;
  };
  const indexFor = (mac) => {
    let index = indexes.get(mac);
    if (index === undefined) {
      index = indexes.size;
      ensureCapacity(index + 1);
      indexes.set(mac, index);
      macByIndex.push(mac);
    }
    return index;
  };
  const hasDisappeared = (macOrIndex) => {
    const index = typeof macOrIndex === "number" ? macOrIndex : indexes.get(macOrIndex);
    return index !== undefined && disappearances[index] > 0;
  };
  const compactPresenceRecord = (device = {}) => ({
    macFormatted: presenceMac(device),
    vendor: String(device.vendor || device.manufacturer || ""),
    model: String(device.model || ""),
    ip: String(device.ip || ""),
    room: String(device.room || ""),
    address: String(device.address || device.physicalAddress || ""),
    smartroomId: String(device.smartroomId || device.smartroom_id || ""),
  });
  const commit = (current) => {
    const observedAt = current.observedAt;
    const observedAtIndex = snapshotDates.length;
    snapshotDates.push(observedAt);
    for (let position = 0; position < previousPositionCount; position += 1) {
      const index = previousPositions[position];
      if (seenInSnapshot[index] === current.generation) continue;
      transitions[index] += 1;
      disappearances[index] += 1;
      presentLast[index] = 0;
    }
    for (let position = 0; position < current.count; position += 1) {
      const index = current.positions[position];
      const mac = macByIndex[index];
      const device = current.details.get(mac);
      if (everSeen[index] && !presentLast[index]) {
        transitions[index] += 1;
        reappearances[index] += 1;
      }
      if (device && disappearances[index] > 0 && reappearances[index] > 0) {
        details.set(mac, { mac, ...device });
      }
      if (observedAt && firstSeenIndex[index] < 0) firstSeenIndex[index] = observedAtIndex;
      if (observedAt) lastSeenIndex[index] = observedAtIndex;
      present[index] += 1;
      presentLast[index] = 1;
      everSeen[index] = 1;
    }
    previousPositions = current.positions;
    previousPositionCount = current.count;
    snapshotCount += 1;
  };
  const beginSnapshot = (snapshot = {}) => {
    if (incoming) throw new Error("Предыдущий MAC-churn снимок ещё не завершён");
    if (snapshotGeneration === 0xffffffff) {
      seenInSnapshot.fill(0);
      snapshotGeneration = 1;
    } else snapshotGeneration += 1;
    incoming = {
      generation: snapshotGeneration,
      positions: new Uint32Array(0),
      count: 0,
      details: new Map(),
      observedAt: String(snapshot.fileCreatedAt || snapshot.createdAt || snapshot.savedAt || ""),
    };
  };
  const observeDevice = (device) => {
    if (!incoming) throw new Error("Перед MAC устройством не начат churn-снимок");
    const mac = presenceMac(device);
    if (!mac) return;
    const index = indexFor(mac);
    if (seenInSnapshot[index] !== incoming.generation) {
      seenInSnapshot[index] = incoming.generation;
      if (incoming.count === incoming.positions.length) {
        const next = new Uint32Array(Math.max(16, incoming.positions.length * 2));
        next.set(incoming.positions);
        incoming.positions = next;
      }
      incoming.positions[incoming.count++] = index;
    }
    if (hasDisappeared(index)) {
      incoming.details.set(mac, compactPresenceRecord(typeof device === "string" ? {} : device));
    }
  };
  const endSnapshot = () => {
    if (!incoming) throw new Error("Нет текущего MAC-churn снимка");
    const current = incoming;
    incoming = null;
    commit(current);
    return current.count;
  };
  return Object.freeze({
    beginSnapshot,
    observeDevice,
    endSnapshot,
    observe(_snapshot = {}, devices = []) {
      if (incoming) throw new Error("Завершите MAC-churn снимок перед прямым наблюдением");
      beginSnapshot(_snapshot);
      for (const device of devices || []) observeDevice(device);
      endSnapshot();
    },
    result() {
      const result = [];
      for (const [mac, index] of indexes) {
        if (disappearances[index] === 0 || reappearances[index] === 0) continue;
        result.push({
          ...details.get(mac),
          transitions: transitions[index],
          present: present[index],
          disappearances: disappearances[index],
          reappearances: reappearances[index],
          presentLast: Boolean(presentLast[index]),
          everSeen: Boolean(everSeen[index]),
          firstSeen: firstSeenIndex[index] >= 0 ? snapshotDates[firstSeenIndex[index]] : "",
          lastSeen: lastSeenIndex[index] >= 0 ? snapshotDates[lastSeenIndex[index]] : "",
          absent: Math.max(0, snapshotCount - present[index]),
          transitionCount: transitions[index],
        });
      }
      return result
        .sort((left, right) => right.transitionCount - left.transitionCount || right.reappearances - left.reappearances || left.mac.localeCompare(right.mac));
    },
    uniqueCount() { return indexes.size; },
  });
}

export async function collectPresenceTransitions(mac, snapshots = [], visitSnapshotChunks, { filters = {}, snapshotsAscending = false } = {}) {
  const normalizedMac = normalizeMac(mac);
  if (!normalizedMac) return [];
  if (typeof visitSnapshotChunks !== "function") throw new Error("Требуется потоковое чтение чанков Final");
  const matchesFilters = createDashboardDeviceMatcher(filters);
  const orderedSnapshots = snapshotsAscending ? snapshots : [...snapshots].sort((left, right) => String(left.createdAt || "").localeCompare(String(right.createdAt || "")));
  const transitions = [];
  let everSeen = false;
  let previousPresent = false;
  let lastSeen = null;
  let lastDevice = null;
  for (const snapshot of orderedSnapshots) {
    let currentDevice = null;
    await visitSnapshotChunks(snapshot.id, (devices = []) => {
      if (currentDevice) return false;
      for (const device of devices) {
        if (!matchesFilters(device)) continue;
        if (presenceMac(device) === normalizedMac) {
          currentDevice = { ...compactComparisonDevice(device), mac: normalizedMac };
          return false;
        }
      }
    });
    const date = String(snapshot.fileCreatedAt || snapshot.createdAt || snapshot.savedAt || "");
    const details = { snapshotId: String(snapshot.id || ""), name: String(snapshot.name || ""), date };
    if (previousPresent && !currentDevice) transitions.push({ type: "absent", ...details, lastSeen, before: lastDevice });
    else if (currentDevice && everSeen && !previousPresent) transitions.push({ type: "present", ...details, lastSeen, before: lastDevice, after: currentDevice });
    if (currentDevice) {
      everSeen = true;
      lastSeen = details;
      lastDevice = currentDevice;
    }
    previousPresent = Boolean(currentDevice);
  }
  return transitions;
}

export function snapshotHistorySignature(snapshots = [], { snapshotsAscending = false } = {}) {
  const ordered = snapshotsAscending ? snapshots : [...snapshots].sort(compareSnapshotHistoryMetadata);
  const signature = new SnapshotHistorySignatureAccumulator();
  ordered.forEach((snapshot) => signature.add(snapshot));
  return signature.digest();
}

export function buildSnapshotTotalSeries(snapshots = [], { snapshotsAscending = false } = {}) {
  const ordered = snapshotsAscending ? snapshots : [...snapshots]
    .sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)));
  return ordered.map((snapshot) => ({
      label: snapshot.name || snapshot.createdAt,
      value: Math.max(0, Number(snapshot.deviceCount ?? snapshot.devices?.length ?? 0) || 0),
    }));
}

export async function aggregateSnapshotHistory(snapshots = [], visitSnapshotChunks, { filters = {}, deviceMatches = null, snapshotsAscending = false } = {}) {
  if (typeof visitSnapshotChunks !== "function") throw new Error("Требуется функция последовательного чтения чанков Final");
  const matchesDevice = deviceMatches || createDashboardDeviceMatcher(filters);
  const ordered = snapshotsAscending ? snapshots : [...snapshots].sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)));
  const weekly = createWeeklyComparisonAccumulator();
  const churn = createPresenceChurnTracker();
  const snapshotChanges = [];
  const snapshotTotals = [];
  let deviceTotal = 0;
  let previousDevices = [];
  let chunkMatchCache = new WeakMap();
  const compactMatchCache = new WeakMap();
  const matchesCurrentDevice = (device) => {
    if (!device || (typeof device !== "object" && typeof device !== "function")) return matchesDevice(device);
    if (compactMatchCache.has(device)) return compactMatchCache.get(device);
    if (chunkMatchCache.has(device)) return chunkMatchCache.get(device);
    const matched = Boolean(matchesDevice(device));
    chunkMatchCache.set(device, matched);
    return matched;
  };
  for (let index = 0; index < ordered.length; index += 1) {
    const snapshot = ordered[index];
    const comparison = index > 0 ? createFinalComparisonSummary(previousDevices, snapshot.createdAt, { deviceMatches: matchesCurrentDevice }) : null;
    const currentDevices = [];
    churn.beginSnapshot(snapshot);
    await visitSnapshotChunks(snapshot.id, (devices) => {
      chunkMatchCache = new WeakMap();
      for (const device of devices) {
        const matched = matchesCurrentDevice(device);
        const compact = compactComparisonDevice(device);
        compactMatchCache.set(compact, matched);
        currentDevices.push(compact);
      }
      comparison?.observeChunk(devices);
      for (const device of devices) if (matchesCurrentDevice(device)) churn.observeDevice(device);
    }, snapshot, index);
    const uniqueMacCount = churn.endSnapshot();
    if (comparison) {
      const summary = comparison.finish();
      weekly.observeSummary(snapshot, summary);
      snapshotChanges.push({ label: snapshot.name || snapshot.createdAt, added: summary.added, absent: summary.absent });
    }
    previousDevices = currentDevices;
    snapshotTotals.push({ id: String(snapshot.id || ""), label: snapshot.name || snapshot.createdAt, value: Number.isSafeInteger(snapshot.mainUniqueMacs) ? snapshot.mainUniqueMacs : uniqueMacCount });
    deviceTotal += uniqueMacCount;
  }
  return {
    weekly: weekly.result(),
    snapshotChanges,
    totals: snapshotTotals,
    churn: churn.result(),
    history: {
      snapshots: ordered.length,
      deviceTotal,
      uniqueMacs: churn.uniqueCount(),
      selectedSnapshotUniqueMacs: snapshotTotals.at(-1)?.value || 0,
    },
  };
}

export function buildPresenceChurn(snapshots = []) {
  const ordered = [...snapshots].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const tracker = createPresenceChurnTracker();
  for (const snapshot of ordered) tracker.observe(snapshot, snapshot.devices || []);
  return tracker.result();
}

