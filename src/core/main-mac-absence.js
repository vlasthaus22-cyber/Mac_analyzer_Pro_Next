import { normalizeMac } from "./normalize.js";

export const MAIN_MAC_ABSENCE_WINDOW = 6;

function distinctMainFiles(snapshots) {
  const seen = new Set();
  return snapshots.filter((snapshot) => {
    let main;
    try { main = JSON.parse(snapshot.sourceKey || "{}").sources?.find(({ role }) => role === "main"); } catch { /* Older snapshots use opaque identifiers. */ }
    if (!main?.sha256) return true;
    const key = JSON.stringify([main.name, main.lastModified, main.sha256]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function observeMainMacs(device, add) {
  const inMain = device.source === "Main" || device.sources?.includes("Main");
  if (!inMain && !device.mainMacs?.length) return false;
  for (const value of device.mainMacs || [device.mac]) {
    const mac = normalizeMac(value);
    if (mac) add(mac);
  }
  return true;
}

export function mainAbsencePeriod({ from = "", to = "" } = {}) {
  if (from && to && from > to) throw new RangeError("Начальная дата позже конечной");
  return {
    start: from ? Date.parse(`${from}T00:00:00`) : -Infinity,
    end: to ? Date.parse(`${to}T23:59:59.999`) : Infinity,
  };
}

const DEVICE_FIELDS = [
  "id", "manufacturer", "vendor", "model", "deviceType", "deviceName", "hostname",
  "serial", "deviceId", "smartroomId", "address", "physicalAddress", "room",
  "businessUnit", "city", "site", "floor", "ip", "switchIp", "switchPort", "authenticationTime",
];

export async function mainMacAbsenceReport(snapshots, visitSnapshotChunks, { from, to, isCurrent = () => true, onProgress = () => {} } = {}) {
  const windowSize = MAIN_MAC_ABSENCE_WINDOW;
  const { start, end } = mainAbsencePeriod({ from, to });
  const timeline = distinctMainFiles(to ? snapshots.filter(({ createdAt }) => Date.parse(createdAt) <= end) : snapshots);
  const available = from ? timeline.filter(({ createdAt }) => Date.parse(createdAt) >= start).length : timeline.length;
  const sufficient = available >= windowSize && timeline.length > windowSize;
  if (!sufficient) return { rows: [], available, unknown: [], sufficient };
  const recent = new Set();
  const missing = new Map();
  const unknown = [];
  let countedSnapshots = 0;
  for (let index = timeline.length - 1; index >= 0; index -= 1) {
    if (!isCurrent()) return null;
    const snapshot = timeline[index];
    const recentSnapshot = timeline.length - index <= windowSize;
    const seen = new Set();
    let hasProvenance = snapshot.mainUniqueMacs != null;
    await visitSnapshotChunks(snapshot.id, (chunk) => {
      if (!isCurrent()) return false;
      for (const device of chunk) {
        const observed = observeMainMacs(device, (mac) => {
          if (seen.has(mac)) return;
          seen.add(mac);
          if (recentSnapshot) {
            recent.add(mac);
          } else if (!recent.has(mac)) {
            const existing = missing.get(mac);
            if (existing) existing.appearances += 1;
            else {
              const details = {};
              for (const field of DEVICE_FIELDS) if (device[field] !== undefined) details[field] = device[field];
              const next = timeline[index + 1];
              missing.set(mac, {
                ...details, mac, snapshotId: snapshot.id, snapshotName: snapshot.name,
                lastSeen: snapshot.createdAt, missingSnapshots: timeline.length - index - 1,
                firstMissing: { id: next.id, name: next.name, createdAt: next.createdAt },
                appearances: 1,
              });
            }
          }
        });
        if (observed) hasProvenance = true;
      }
    });
    if (!isCurrent()) return null;
    countedSnapshots += 1;
    onProgress(countedSnapshots, timeline.length);
    const count = Number(snapshot.mainUniqueMacs);
    const expectedCount = snapshot.mainUniqueMacs != null && Number.isSafeInteger(count) ? count : null;
    if (!hasProvenance || (expectedCount !== null && expectedCount !== seen.size)) {
      unknown.push({ id: snapshot.id, name: snapshot.name, recent: recentSnapshot });
    }
  }
  const rows = unknown.some(({ recent }) => recent) ? [] : [...missing.values()]
    .sort((a, b) => b.missingSnapshots - a.missingSnapshots || a.mac.localeCompare(b.mac));
  const unverified = new Set(unknown.map(({ id }) => id));
  for (const row of rows) if (unverified.has(row.firstMissing.id)) row.firstMissing = null;
  return { rows, available, unknown, sufficient };
}

export function mainAbsenceExportSheets(rows, comments, { from = "", to = "", incompleteHistory = false } = {}) {
  return [
    {
      name: "Отсутствующие MAC",
      headings: ["MAC", "Производитель", "Модель", "Тип", "IP", "Адрес", "Помещение", "Серийный номер", "Device ID", "SmartRoom ID", "Последний файл с MAC", "Дата последнего появления", "Первый файл без MAC", "Дата первого пропуска", "Файлов без MAC", "Наблюдений в файлах от сетевиков", "Комментарий"],
      rows: (async function* () {
        for (const row of rows) yield [
          row.mac, row.manufacturer || row.vendor, row.model, row.deviceType, row.ip, row.address || row.physicalAddress,
          row.room, row.serial, row.deviceId, row.smartroomId, row.snapshotName || row.snapshotId, row.lastSeen,
          row.firstMissing?.name || row.firstMissing?.id, row.firstMissing?.createdAt,
          incompleteHistory ? MAIN_MAC_ABSENCE_WINDOW : row.missingSnapshots,
          row.appearances, comments.get(row.mac) || "",
        ];
      })(),
    },
    {
      name: "Период",
      headings: ["С даты включительно", "По дату включительно", "Минимум пропусков", "История неполная"],
      rows: (async function* () { yield [from, to, MAIN_MAC_ABSENCE_WINDOW, incompleteHistory ? "Да" : "Нет"]; })(),
    },
  ];
}
