import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import { enrich } from "../src/core/enrichment.js";
import { detectIpMappingsFromDevices } from "../src/core/ip-mapping.js";
import { buildSourceKey, sourceKeyAddressReset } from "../src/core/source-key.js";
import { Database } from "../src/data/database.js";
import { inspectPortableArchiveHeader, readPortableArchiveEvents } from "../src/data/importer.js";

const disposable = () => new Database(`mac-analyzer-pro-next-test-${crypto.randomUUID()}`);
const device = { id: "kept", mac: "00:11:22:33:44:55", switchIp: "10.0.0.2", address: "Чита", fieldSources: { address: "Main" } };
async function archiveFile(database) {
  return new globalThis.Response(database.exportArchiveStream()).blob();
}

test("clearing switch addresses preserves Final and blocks stale portable rules and evidence", async () => {
  const database = disposable();
  await database.saveFinal({ id: "preserved-final", devices: [device] });
  await database.saveIpAddressMappings([{ switchIp: device.switchIp, address: "Москва" }]);
  const archive = await archiveFile(database);
  const oldKey = buildSourceKey({ mergeVersion: 3 });
  await database.clearSwitchAddressMappings();
  const addressReset = await database.getSetting("switchAddressResetAt");
  assert.ok(addressReset > 0);
  assert.equal(sourceKeyAddressReset(buildSourceKey({ mergeVersion: 3, addressReset })), addressReset);
  assert.equal(sourceKeyAddressReset(oldKey), 0);
  assert.deepEqual(await database.ipAddressMappings(), []);
  assert.equal((await database.switchAddressEvidenceIpsPage()).total, 0);
  assert.equal((await database.activeSnapshotMetadata()).id, "preserved-final");
  assert.equal(await database.inventoryCount(), 1);
  await assert.rejects(database.mergeIpAddressMappings([{ switchIp: device.switchIp, address: "Москва" }], { expectedAddressReset: 0 }), /сброшены/);
  await assert.rejects(database.saveFinal({ devices: [device], expectedAddressReset: 0 }), /сброшены/);
  assert.equal((await database.activeSnapshotMetadata()).id, "preserved-final");
  const header = await inspectPortableArchiveHeader(archive, { stopAfterHeader: true });
  await database.importArchiveEvents(header, readPortableArchiveEvents(archive));
  assert.deepEqual(await database.ipAddressMappings(), []);
  assert.equal((await database.switchAddressEvidenceIpsPage()).total, 0);
  await database.saveFinal({ id: "new-observation", devices: [device] });
  assert.equal((await database.switchAddressEvidenceIpsPage()).total, 1);
});

test("inferred addresses cannot become switch rules or pass from a previous Final after clearing", async () => {
  const inferred = { ...device, address: "Москва", fieldSources: { address: "Ручное правило" } };
  assert.deepEqual(detectIpMappingsFromDevices([inferred]), []);
  assert.deepEqual(detectIpMappingsFromDevices([inferred, device]).map(({ address }) => address), ["Чита"]);
  const inputs = { mainRows: [[device.mac, device.switchIp]], mappings: { main: { mac: 0, switchIp: 1 } }, restrictInferredAddresses: true };
  const result = await enrich({ ...inputs, previousFinal: [inferred] });
  assert.equal(result.devices[0].address, "");
  const observed = await enrich({ ...inputs, previousFinal: [device] });
  assert.equal(observed.devices[0].address, "Чита");
});

test("history deletion reports progress, removes multiple pages of indexed records and retains Inventory", async () => {
  const database = disposable();
  await database.saveFinal({ id: "old", devices: [device] });
  await database.saveFinal({ id: "new", devices: [device] });
  const db = await database.open();
  const tx = db.transaction("history", "readwrite");
  const history = tx.objectStore("history");
  for (let index = 0; index < 1100; index += 1) history.put({ snapshotId: "old", deviceId: `device-${index}` });
  history.put({ snapshotId: "new", deviceId: "another" });
  await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
  const progress = [];
  assert.deepEqual(await database.deleteSnapshots(["old"], { onProgress: (event) => progress.push(event) }), { deleted: 1, activeSnapshotId: "new" });
  assert.deepEqual(progress, [{ phase: "started", deleted: 0 }, { phase: "deleting", deleted: 1 }, { phase: "committing", deleted: 1 }]);
  const remaining = [];
  for await (const event of database.iterateSnapshotHistoryEvents("old")) remaining.push(event);
  assert.deepEqual(remaining, []);
  assert.equal(await database.inventoryCount(), 1);
});

test("reader cache commits only against its connected folder, and disconnect only drops the cache reference", async () => {
  const database = disposable();
  const folder = { kind: "directory", name: "test folder" };
  await database.setDataDirectoryHandle(folder, { mode: "reader" });
  const first = await database.dataDirectoryConfiguration();
  assert.equal(first.mode, "reader");
  assert.equal(await database.setSharedFolderCache({ name: "test-cache", stamp: "version-1" }, first.connectionId), true);
  await database.setDataDirectoryHandle(folder, { mode: "publisher" });
  assert.equal(await database.setSharedFolderCache({ name: "stale-cache" }, first.connectionId), false);
  assert.equal((await database.disconnectDataDirectory()).name, "test-cache");
  assert.equal(await database.sharedFolderCache(), null);
  assert.equal(await database.dataDirectoryHandle(), null);
});
