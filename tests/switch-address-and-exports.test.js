import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { enrich } from "../src/core/enrichment.js";
import { CURRENT_SWITCH_ADDRESS_SOURCE } from "../src/core/ip-mapping.js";
import { Database } from "../src/data/database.js";
import { inspectPortableArchiveHeader, readPortableArchiveEvents } from "../src/data/importer.js";

const mac = (index) => `02:AD:00:00:00:${index.toString(16).padStart(2, "0").toUpperCase()}`;
const moscow = "Москва, Тестовая улица, 4";
const chita = "Чита, Синтетическая улица, 12";
const mappings = {
  main: { mac: 0, switchIp: 1, ip: 2, address: 3, room: 4, smartroomId: 5 },
  smartroom: { mac: 0, switchIp: 1, ip: 2, address: 3, room: 4, smartroomId: 5 },
};

test("the current exact switch IP fills only the address, even when endpoint IPs and room IDs coincide", async () => {
  const result = await enrich({
    smartroomExactMac: true, mappings,
    mainRows: [
      [mac(1), "10.92.168.3", "192.0.2.18"],
      [mac(2), "10.92.168.3", "192.0.2.22", "", "Устаревшее помещение", "SR-1"],
      [mac(3), "10.92.168.4", "10.92.168.3"],
      [mac(4), "10.92.168.9", "192.0.2.24"],
      [mac(5), "10.92.168.3", "192.0.2.25", "Подтверждённый адрес Main"],
      [mac(6), "10.92.168.3", "", "", "", "SR-1"],
    ],
    smartroomRows: [
      [mac(1), "", "192.0.2.19", moscow, "Переговорная", "SR-1"],
      [mac(7), "10.92.168.9", "192.0.2.77", chita, "Чита 1", "SR-9"],
    ],
    previousFinal: [{ id: "prior", mac: mac(2), switchIp: "10.92.168.3", room: "Старое помещение", address: chita }],
  });
  const byMac = new Map(result.devices.map((device) => [device.mac, device]));
  assert.equal(byMac.get(mac(1)).ip, "192.0.2.19");
  assert.equal(byMac.get(mac(1)).fieldSources.ip, "SmartRoom");
  assert.equal(byMac.get(mac(2)).address, moscow);
  assert.equal(byMac.get(mac(2)).fieldSources.address, CURRENT_SWITCH_ADDRESS_SOURCE);
  assert.equal(byMac.get(mac(2)).ip, "192.0.2.22");
  assert.equal(byMac.get(mac(2)).room, "");
  assert.equal(byMac.get(mac(3)).address, "");
  assert.equal(byMac.get(mac(4)).address, chita);
  assert.equal(byMac.get(mac(4)).room, "");
  assert.equal(byMac.get(mac(5)).address, "Подтверждённый адрес Main");
  assert.equal(byMac.get(mac(6)).room, "");
  assert.equal(byMac.get(mac(6)).ip, "");
  assert.equal(byMac.has(mac(7)), false);
});

test("conflicting current addresses never fall through to a stale manual or historical address", async () => {
  const ip = "10.92.168.3";
  const result = await enrich({
    smartroomExactMac: true, mappings,
    mainRows: [[mac(1), ip], [mac(2), ip], [mac(3), ip], [mac(4), "10.92.168.8"]],
    smartroomRows: [[mac(1), "", "192.0.2.19", moscow, "М1"], [mac(2), ip, "", chita, "Ч1"]],
    ipAddressMappings: [{ switchIp: ip, address: moscow }],
    historicalAddressIndex: new Map([
      [ip, { address: moscow, status: "confirmed" }],
      ["10.92.168.8", { address: chita, status: "confirmed", alternatives: [{ address: moscow }] }],
    ]),
  });
  assert.deepEqual(result.devices.map(({ address }) => address), [moscow, chita, "", ""]);
});

test("new Main-only exports deduplicate by MAC and exclude earlier and unmatched SmartRoom observations after archive transfer", async () => {
  const source = new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
  const restored = new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
  const query = `main-only-export:${crypto.randomUUID()}`;
  const removeSeparators = (value) => value.replaceAll(":", "");
  const create = (id, model, createdAt, devices, smartroomMacEvidence) => source.saveFinal({
    id, name: id, createdAt, smartroomMacEvidence,
    devices: devices.map(([macValue, deviceId]) => ({ mac: macValue, id: deviceId, source: "Main", model })),
  });
  await create("old", "Old", "2026-11-01T10:00:00Z", [[mac(1), "one"], [mac(2), "two"]], removeSeparators(mac(3)));
  await create("new", "New", "2026-11-02T10:00:00Z", [[mac(1), "changed-id"], [mac(3), "three"], [mac(4), "four"]], removeSeparators(mac(2)));
  const backup = await new globalThis.Response(source.exportArchiveStream()).blob();
  await restored.importArchiveEvents(await inspectPortableArchiveHeader(backup), readPortableArchiveEvents(backup));
  const snapshots = await restored.listSnapshots({ finalOnly: true, catalogOnly: true });
  assert.equal(await restored.buildMainOnlyExportIndex(query, snapshots), 2);
  const rows = [];
  for await (const row of restored.iterateMainOnlyExportDevices(query)) rows.push(row);
  assert.deepEqual(rows.map(({ mac: value, model, mainSnapshot }) => [value, model, mainSnapshot]), [
    [mac(1), "New", "new"], [mac(4), "New", "new"],
  ]);
  await restored.clearAnalyticsAggregateQuery(query);
  assert.equal(await restored.analyticsAggregateCount(query, "main"), 0);
  await restored.deleteSnapshots(["old"]);
  const surviving = await restored.listSnapshots({ finalOnly: true, catalogOnly: true });
  assert.equal(await restored.buildMainOnlyExportIndex(query, surviving), 2, "recorded SmartRoom MACs are still excluded after deleting their snapshot");
  await restored.clearAnalyticsAggregateQuery(query);
});

test("comparison roster pages read exactly the positions from the comparison, including anonymous rows reconciled to a SmartRoom ID", async () => {
  const database = new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
  const devices = Array.from({ length: 102 }, (_, index) => ({ id: `row-${index}`, mac: mac(index), room: "Переговорная" }));
  await database.saveFinal({ id: "room-snapshot", devices });
  const queryId = `dashboard-room-changes:${crypto.randomUUID()}`;
  const roomKey = "sr:known-from-comparison";
  await database.mergeAnalyticsAggregateBatches(queryId, {
    "room-change-roster": [0, 100, 101].map((position) => ({ value: `${JSON.stringify(roomKey)}:${String(position).padStart(12, "0")}`, data: position })),
  });
  const first = await database.loadSnapshotRoomCoveragePage("room-snapshot", { queryId, roomKey, limit: 2 });
  const second = await database.loadSnapshotRoomCoveragePage("room-snapshot", { queryId, roomKey, limit: 2, page: 2 });
  assert.equal(first.total, 3);
  assert.deepEqual(first.devices.map(({ id }) => id), ["row-0", "row-100"]);
  assert.deepEqual(second.devices.map(({ id }) => id), ["row-101"]);
  await database.clearAnalyticsAggregateQuery(queryId);
});

test("the unassigned export iterates all filtered unique rows and directory disconnect keeps database data", async () => {
  const database = new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
  const devices = Array.from({ length: 60 }, (_, index) => ({
    id: `device-${index}`, mac: mac(index), manufacturer: "Fixture", room: index === 0 ? "Переговорная" : "",
  }));
  await database.saveFinal({ id: "active", devices, name: "active" });
  const filters = { vendor: "Fixture" };
  const page = await database.loadSnapshotUnassignedRoomPage("active", { filters });
  assert.equal(page.devices.length, 50);
  const rows = [];
  for await (const row of database.iterateSnapshotUnassignedDevices("active", { filters })) rows.push(row);
  assert.equal(rows.length, page.total);
  assert.equal(rows.length, 59);
  await database.setDataDirectoryHandle({ kind: "directory", name: "Test" });
  await database.setSetting("dataDirectoryArchiveStamp", "old-stamp");
  await database.disconnectDataDirectory();
  const reopened = new Database(database.name);
  assert.equal(await reopened.dataDirectoryHandle(), null);
  assert.equal(await reopened.getSetting("dataDirectoryArchiveStamp", "absent"), "absent");
  assert.equal((await reopened.activeSnapshotMetadata()).id, "active");
});
