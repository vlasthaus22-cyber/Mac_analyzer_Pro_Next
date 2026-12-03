import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { mainAbsenceDeviceMatcher, mainAbsenceExportSheets, mainAbsenceMinimumMisses, mainMacAbsenceReport } from "../src/core/main-mac-absence.js";
import { selectArchiveSnapshotIds } from "../src/core/portable-archive.js";
import { Database } from "../src/data/database.js";
import { detectMapping, inspectPortableArchiveHeader, readPortableArchiveEvents } from "../src/data/importer.js";

const gone = "02:00:00:00:00:01";
const present = "02:00:00:00:00:02";
const details = { mac: gone, source: "Main", address: "Москва, Тестовый проезд, 12, этаж 3", room: "301", ip: "10.0.0.7", model: "Test" };

test("period archive exports a fixed set of Finals and mounting selected files preserves the active DB", async () => {
  const database = new Database("mac-analyzer-pro-next-test-" + crypto.randomUUID());
  const create = (id, date) => database.saveFinal({
    id, name: id, createdAt: date, devices: [{ ...details, id: "asset" }],
    comparisonEvents: (add) => add({ type: "added", deviceId: "asset", mac: gone, macKey: gone, timestamp: date }),
  });
  const live = () => database.listSnapshots({ finalOnly: true, catalogOnly: true });
  const file = async (ids, name) => new globalThis.File([await new globalThis.Response(database.exportSnapshotArchiveStream(ids)).blob()], name);
  const mount = async (archive) => {
    const header = await inspectPortableArchiveHeader(archive);
    return database.importArchiveEvents(header, readPortableArchiveEvents(archive), { analyticsPreviewName: archive.name });
  };
  await create("sept", "2026-09-15T12:00:00Z");
  await create("oct", "2026-10-15T12:00:00Z");
  const ids = selectArchiveSnapshotIds(await live(), new Set(), { to: "2026-09-30" });
  assert.deepEqual(ids, ["sept"]);
  const september = await file(ids, "September.madb.json");
  await database.markExternalSnapshotArchive(september.name, ids);
  const withoutSeptember = await database.analyticsSnapshotCatalog(await live());
  assert.deepEqual(withoutSeptember.snapshots.map(({ id }) => id), ["oct"]);
  const october = await file(selectArchiveSnapshotIds(await live(), withoutSeptember.archivedIds), "October.madb.json");
  await database.markExternalSnapshotArchive(october.name, ["oct"]);
  await create("nov", "2026-11-15T12:00:00Z");
  assert.deepEqual((await database.analyticsSnapshotCatalog(await live())).snapshots.map(({ id }) => id), ["nov"]);
  const first = await mount(september);
  const second = await mount(october);
  const one = await database.analyticsSnapshotCatalog(await live(), { selectedArchiveIds: [first.id] });
  assert.deepEqual(one.snapshots.map(({ id }) => id), ["sept", "nov"]);
  const both = await database.analyticsSnapshotCatalog(await live(), { selectedArchiveIds: [first.id, second.id, first.id] });
  assert.deepEqual(both.snapshots.map(({ id }) => id), ["sept", "oct", "nov"]);
  assert.equal(both.archiveCount, 2);
  database.setAnalyticsArchiveSources(both.sources);
  assert.equal((await database.loadSnapshotPage("sept")).devices[0].address, details.address);
  assert.equal((await database.historySearchPage({}, { scope: both })).total, 3);
  assert.equal((await database.activeSnapshotMetadata()).id, "nov");
  assert.equal((await live()).length, 3);
  assert.deepEqual((await database.listLocalArchivesPage()).rows.map(({ name }) => name).sort(), [october.name, september.name].sort());
  const original = JSON.parse(await september.text());
  assert.deepEqual(original.snapshots.map(({ id }) => id), ["sept"]);
  assert.deepEqual(original.history.map(({ snapshotId }) => snapshotId), ["sept"]);
});

test("full backup carries month markers to a new profile and later exports omit those months", async () => {
  const source = new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
  const destination = new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
  const record = { ...details, id: "room-device", customFields: { note: "Полное примечание", serialLabel: "2026-11" } };
  for (const [id, month] of [["first", "09"], ["second", "10"], ["third", "11"]]) {
    await source.saveFinal({ id, createdAt: `2026-${month}-15T12:00:00Z`, devices: [record] });
  }
  await source.markExternalSnapshotArchive("September.madb.json", ["first"]);
  await source.markExternalSnapshotArchive("October.madb.json", ["second"]);
  const backup = await new globalThis.Response(source.exportArchiveStream()).blob();
  const header = await inspectPortableArchiveHeader(backup, { stopAfterHeader: true });
  const imported = () => destination.importArchiveEvents(header, readPortableArchiveEvents(backup));
  assert.equal((await imported()).activeSnapshotId, "third");
  assert.equal((await imported()).snapshotCount, 3);
  const snapshots = await destination.listSnapshots({ finalOnly: true, catalogOnly: true });
  const catalog = await destination.analyticsSnapshotCatalog(snapshots);
  assert.deepEqual([...catalog.archivedIds].sort(), ["first", "second"]);
  assert.deepEqual(catalog.snapshots.map(({ id }) => id), ["third"]);
  assert.equal((await destination.listLocalArchivesPage()).rows.length, 2);
  assert.deepEqual((await destination.loadSnapshotPage("first")).devices[0].customFields, record.customFields);
  const nextIds = selectArchiveSnapshotIds(snapshots, catalog.archivedIds);
  const thirdArchive = await new globalThis.Response(destination.exportSnapshotArchiveStream(nextIds)).json();
  assert.deepEqual(thirdArchive.snapshots.map(({ id }) => id), ["third"]);
  assert.equal(thirdArchive.externalArchiveMarkers, undefined);
});

test("absence requires more than five Main misses, ignores SmartRoom-only presence, and retains the latest known record", async () => {
  const snapshots = Array.from({ length: 9 }, (_, index) => ({ id: String(index), createdAt: `2026-11-0${index + 1}`, mainUniqueMacs: index < 3 ? 2 : 1 }));
  const visit = async (id, consume) => {
    const index = Number(id);
    consume([{ mac: present, source: "Main" }, { ...details, model: index === 2 ? "Latest" : "Old", source: index < 3 ? "Main" : "SmartRoom" }]);
  };
  const report = await mainMacAbsenceReport(snapshots, visit);
  assert.deepEqual(report.unknown, []);
  assert.equal(report.rows.length, 1);
  assert.deepEqual(
    [report.rows[0].mac, report.rows[0].snapshotId, report.rows[0].model, report.rows[0].address, report.rows[0].ip, report.rows[0].room, report.rows[0].missingSnapshots, report.rows[0].appearances],
    [gone, "2", "Latest", details.address, details.ip, "301", 6, 3],
  );
  assert.equal((await mainMacAbsenceReport(snapshots.slice(0, 8), visit)).rows.length, 0, "five misses are below threshold");
  const sourceKey = JSON.stringify({ sources: [{ role: "main", name: "same-file", lastModified: 1, sha256: "digest" }] });
  const reprocessed = snapshots.map((row, index) => index >= 7 ? { ...row, sourceKey } : row);
  assert.equal((await mainMacAbsenceReport(reprocessed, visit)).rows.length, 0, "reprocessing one Main must not add another miss");
  const mismatch = await mainMacAbsenceReport(snapshots.map((row, index) => index === 8 ? { ...row, mainUniqueMacs: 3 } : row), visit);
  assert.equal(mismatch.rows.length, 0, "an incomplete recent Main cannot prove absence");
  assert.equal(mismatch.unknown[0].id, "8");
});

test("SmartRoom reserves the uniquely labelled location ID even when the sheet also contains a generic SmartRoom ID", () => {
  const headers = ["MAC", "SmartRoom ID", "Smartroom ID локации", "Device ID"];
  const result = detectMapping(headers, [[gone, "SR-GENERIC", "12345", "DEV-1"]], "smartroom");
  assert.equal(result.smartroomId, 2);
  assert.equal(result.deviceId, 3);
});

test("the selected date window excludes future observations and exports the last Main, first miss and saved comment", async () => {
  const snapshots = Array.from({ length: 9 }, (_, i) => ({
    id: String(i), name: "Main-" + i, createdAt: new Date(2026, 10, i + 1, 12).toISOString(),
    mainUniqueMacs: i === 0 || i === 7 ? 1 : 0,
  }));
  const visit = async (id, accept) => accept(id === "0" || id === "7" ? [details] : []);
  const period = { from: "2026-11-02", to: "2026-11-07" };
  const report = await mainMacAbsenceReport(snapshots, visit, period);
  assert.equal(report.available, 6);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].snapshotName, "Main-0");
  assert.equal(report.rows[0].firstMissing.name, "Main-1");
  assert.equal((await mainMacAbsenceReport(snapshots, visit)).rows.length, 0, "return after the chosen period only affects the unfiltered report");
  const sheets = mainAbsenceExportSheets(report.rows, new Map([[gone, "Проверить порт"]]), period);
  const rows = [];
  for await (const row of sheets[0].rows) rows.push(row);
  assert.equal(rows[0][10], "Main-0");
  assert.equal(rows[0][12], "Main-1");
  assert.equal(rows[0][16], "Проверить порт");
  assert.deepEqual((await sheets[1].rows.next()).value.slice(0, 2), [period.from, period.to]);
});

test("custom absence thresholds count consecutive verified Main files within the selected period", async () => {
  const snapshots = Array.from({ length: 20 }, (_, index) => ({
    id: String(index),
    createdAt: new Date(2026, 10, index + 1, 12).toISOString(),
    mainUniqueMacs: index === 0 || index === 18 ? 1 : 0,
  }));
  const visit = async (id, accept) => accept(id === "0" || id === "18" ? [details] : []);
  const options = { from: "2026-11-03", to: "2026-11-18", moreThan: 15 };
  assert.equal(mainAbsenceMinimumMisses("15"), 16);
  assert.throws(() => mainAbsenceMinimumMisses(""), /целое число/);
  assert.throws(() => mainAbsenceMinimumMisses("15.5"), /целое число/);
  const report = await mainMacAbsenceReport(snapshots, visit, options);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].missingSnapshots, 16, "misses before the start date must not increase the count");
  assert.equal(report.rows[0].lastSeen, snapshots[0].createdAt, "last observation may precede the selected period");
  assert.equal(report.rows[0].firstMissing.id, "2");
  assert.equal((await mainMacAbsenceReport(snapshots, visit, { ...options, from: "2026-11-04" })).rows.length, 0);
  assert.equal((await mainMacAbsenceReport(snapshots, visit, { ...options, to: "2026-11-19" })).rows.length, 0, "presence later in the selected window breaks the streak");
  const olderGap = snapshots.map((row) => row.id === "1" ? { ...row, mainUniqueMacs: undefined } : row);
  const lowerBound = await mainMacAbsenceReport(olderGap, visit, { to: options.to, moreThan: 15 });
  assert.equal(lowerBound.rows[0].streakIsLowerBound, true);
  assert.equal(lowerBound.rows[0].missingSnapshots, 16);
  assert.equal(lowerBound.rows[0].firstMissing, null);
});

test("MAC report filters combine device, switch and room criteria and document the exported selection", async () => {
  const rows = [
    { ...details, manufacturer: "Huawei", model: "T50", switchIp: "10.1.1.3", room: "" },
    { ...details, mac: present, manufacturer: "Huawei", model: "T50", switchIp: "10.1.1.30", room: "" },
    { ...details, mac: "02:00:00:00:00:09", manufacturer: "Huawei", model: "T50", switchIp: "10.1.1.3" },
  ];
  const filters = { query: "тестовый", manufacturer: "huawei", model: "t50", switchIp: "10.1.1.3", room: "unassigned" };
  const result = rows.filter(mainAbsenceDeviceMatcher(filters));
  assert.deepEqual(result.map(({ mac }) => mac), [gone]);
  const sheets = mainAbsenceExportSheets(result, new Map(), { moreThan: 15, filters });
  assert.equal((await sheets[0].rows.next()).value[17], "10.1.1.3");
  assert.deepEqual((await sheets[1].rows.next()).value.slice(2), [16, "Нет", "тестовый", "huawei", "t50", "10.1.1.3", "Без помещения"]);
});

test("the persistent Main MAC counter and comments survive deleting a Final and merge additively from a backup", async () => {
  const source = new Database("mac-analyzer-pro-next-test-" + crypto.randomUUID());
  const other = new Database("mac-analyzer-pro-next-test-" + crypto.randomUUID());
  await source.saveFinal({ id: "history-one", devices: [{ ...details, id: "first" }, { id: "smartroom-only", mac: "02:00:00:00:00:03", source: "SmartRoom" }] });
  await source.saveFinal({ id: "history-two", devices: [{ ...details, id: "first" }] });
  assert.equal(await source.knownMainMacCount(), 1);
  await source.saveMainMacComment(gone.toLowerCase(), "  Проверить порт  ");
  await source.deleteSnapshots(["history-one", "history-two"]);
  const reopened = new Database(source.name);
  assert.equal(await reopened.knownMainMacCount(), 1);
  assert.equal((await reopened.mainMacComments()).get(gone), "Проверить порт");
  await other.saveFinal({ id: "current", devices: [{ id: "new", mac: present, source: "Main" }] });
  const backup = new globalThis.File([await new globalThis.Response(reopened.exportArchiveStream()).blob()], "backup.madb.json");
  const header = await inspectPortableArchiveHeader(backup);
  await other.importArchiveEvents(header, readPortableArchiveEvents(backup));
  assert.equal(await other.knownMainMacCount(), 2);
  assert.equal((await other.mainMacComments()).get(gone), "Проверить порт");
});

test("preview reads only the archive header first and skips binary attachments while validating JSON", async () => {
  const prefix = '{"format":"MAC_ANALYZER_NEXT_ARCHIVE","version":1,"originalFiles":[';
  const tail = '],"snapshots":[{"id":"small","devices":[{"mac":"' + gone + '"}]}],"settings":[{"key":"other","value":true}]}';
  const body = JSON.stringify({ chunks: ["A".repeat(900_000)] });
  const blob = new globalThis.File([prefix + body + tail], "old.madb.json");
  let bytes = 0;
  const file = {
    size: blob.size,
    slice(start, end) {
      const piece = blob.slice(start, end);
      bytes += piece.size;
      return piece;
    },
  };
  assert.equal((await inspectPortableArchiveHeader(file, { stopAfterHeader: true })).version, 1);
  assert.ok(bytes < blob.size / 2, "format/version inspection must not reread the entire archive");
  const events = [];
  for await (const event of readPortableArchiveEvents(file, { analyticsOnly: true })) events.push(event);
  assert.deepEqual(events.map(({ type }) => type), ["snapshotChunk", "snapshot"]);
  const malformed = new globalThis.File([prefix + body + tail + " extra"], "malformed.madb.json");
  await assert.rejects(async () => { for await (const event of readPortableArchiveEvents(malformed, { analyticsOnly: true })) assert.ok(event); }, /после корневого объекта|JSON/);
});
