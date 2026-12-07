import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync as readTextFile, readdirSync } from "node:fs";
import { PORTABLE_MODULES, PORTABLE_WORKER_MODULES } from "../scripts/build-config.js";
import { normalizePortableText } from "../scripts/portable-text.js";

const readFileSync = (path, encoding) => {
  const value = readTextFile(path, encoding);
  return typeof value === "string" ? value.replace(/\r\n/g, "\n") : value;
};

const builder = readFileSync("scripts/build-portable.mjs", "utf8");
const artifactCheck = readFileSync("scripts/check-portable-artifact.mjs", "utf8");
const archiveBuilder = readFileSync("scripts/build-release-archive.mjs", "utf8");
const archiveChecker = readFileSync("scripts/check-release-archive.mjs", "utf8");
const outputDirectory = readFileSync("scripts/output-directory.js", "utf8");
const windowsBackendBuilder = readFileSync("scripts/build-windows-backend.mjs", "utf8");
const windowsBackendCheck = readFileSync("scripts/check-windows-backend.py", "utf8");
const browserSmoke = readFileSync("tools/browser-smoke.mjs", "utf8");

test("portable text normalization makes Windows and Unix line endings deterministic", () => {
  assert.equal(normalizePortableText("first\r\nsecond\rthird\n"), "first\nsecond\nthird\n");
  assert.match(builder, /readPortableText/);
  assert.equal((builder.match(/readFile\([^\n]+, "utf8"\)/g) || []).length, 0);
});

test("production IndexedDB getAll calls always set a fixed result limit", () => {
  const unboundedCalls = [];
  for (const file of readdirSync("src/data").filter((name) => name.endsWith(".js"))) {
    const source = readFileSync(`src/data/${file}`, "utf8");
    for (const match of source.matchAll(/\.getAll\s*\(([^)]*)\)/g)) {
      const bound = match[1].match(/,\s*(\d+)\s*$/);
      if (!bound || Number(bound[1]) < 1 || Number(bound[1]) > 1000) {
        unboundedCalls.push(`${file}: ${match[0]}`);
      }
    }
  }
  assert.deepEqual(unboundedCalls, [], "large IndexedDB collections must use cursors or fixed-size pages");
});

test("portable and release artifact paths can be isolated from an open default dist file", () => {
  assert.match(outputDirectory, /MAC_ANALYZER_DIST_DIR/);
  assert.match(windowsBackendBuilder, /getOutputDirectory\(\)/);
  assert.match(windowsBackendCheck, /MAC_ANALYZER_DIST_DIR/);
  for (const source of [builder, artifactCheck, archiveBuilder, archiveChecker]) {
    assert.match(source, /getOutputDirectory/);
  }
});

test("standalone Windows host embeds the parity registry for packaged diagnostics", () => {
  assert.match(windowsBackendBuilder, /const parityRegistry = path\.resolve\("PARITY_REGISTRY\.md"\)/);
  assert.match(windowsBackendBuilder, /"--add-data", `\$\{parityRegistry\};\.`/);
  assert.match(windowsBackendCheck, /api\/system\/diagnostics/);
  assert.match(windowsBackendCheck, /embedded parity registry/);
});

test("Windows batch creation dates use only the optional loopback host and are in the portable module graph", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const controls = readFileSync("src/ui/optional-host-controls.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  assert.ok(PORTABLE_MODULES.includes("src/core/batch-file-metadata.js"));
  assert.match(html, /id="batchWindowsCreationTime"[^>]*hidden/);
  assert.match(html, /id="batchWindowsMainPath"/);
  assert.match(html, /id="scanBatchWindowsDatesButton"/);
  assert.match(app, /\$\("#batchWindowsCreationTime"\)\.hidden = !optionalHostDatabaseExportPath/);
  assert.match(app, /scanWindowsBatchFolderDates\(\)/);
  assert.match(app, /matchBatchFileMetadata\(state\.batch, result\.files\)/);
  assert.match(controls, /request\("\/api\/batch\/folders\/scan"/);
  assert.match(importer, /setFileObservationDateOverride/);
});

test("optional-host database maintenance is explicit, loopback-only, and included in portable HTML", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const controls = readFileSync("src/ui/optional-host-controls.js", "utf8");
  assert.ok(PORTABLE_MODULES.includes("src/ui/optional-host-controls.js"));
  assert.match(html, /id="optionalHostDatabaseMaintenancePanel"[^>]*hidden/);
  assert.match(html, /id="optionalHostDatabaseMaintenanceButton"/);
  assert.match(html, /id="optionalHostDatabaseVacuum"[^>]*type="checkbox"/);
  assert.match(app, /optionalHostDatabaseMaintenancePanel"\)\.hidden = false/);
  assert.match(app, /if \(vacuum && !globalThis\.confirm\(/);
  assert.match(app, /runOptionalHostDatabaseMaintenance\(\{ integrity: true, optimize: true, vacuum \}\)/);
  assert.match(controls, /request\("\/api\/database\/maintenance"/);
  assert.match(controls, /credentials: "same-origin"/);
  assert.match(html, /IndexedDB и активный снимок объединения не изменяются/);
});

test("Windows-hosted frontend connects to SQLite with a read-only summary while file mode stays autonomous", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const controls = readFileSync("src/ui/optional-host-controls.js", "utf8");
  assert.match(html, /id="optionalHostConnectionStatus"[^>]*aria-live="polite"[^>]*hidden/);
  assert.match(app, /await database\.open\(\);\s*initializeOptionalHostConnection\(\);/);
  assert.match(app, /function initializeOptionalHostConnection\(\)[\s\S]*?optionalHostDatabaseExportHref\(globalThis\.location\)[\s\S]*?loadOptionalHostDatabaseConnection\(\)/);
  assert.match(controls, /request\("\/api\/database\/summary",\s*\{\s*method: "GET",\s*credentials: "same-origin",\s*cache: "no-store",\s*redirect: "error"/);
  assert.doesNotMatch(controls.match(/export async function loadOptionalHostDatabaseConnection\([\s\S]*?\n\}/)?.[0] || "", /POST|PUT|upload|restore/i);
});

test("portable module bundle includes the shared archive collection manifest", () => {
  assert.ok(PORTABLE_MODULES.includes("src/core/portable-archive.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/snapshot-time-cache.js"));
});

test("portable HTML bundles and wires the PyQt-compatible local KMeans feature", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.ok(PORTABLE_MODULES.includes("src/core/pyqt-clustering.js"));
  assert.match(app, /from ["']\.\/core\/pyqt-clustering\.js["']/);
  assert.match(app, /runPyqtClustering\(state\.analytics\)/);
  assert.match(app, /const compacted = compactPyqtClusterLabels\(result\.labels\)/);
  assert.match(app, /compacted\.labels\[position\+\+\]/);
  assert.match(app, /assertBrowserHeapCapacity\(deviceCount \* 112 \+ 1024 \* 1024\)/);
  assert.match(html, /id="runPyqtClusteringButton"/);
  assert.match(html, /id="pyqtClusteringSummary"/);
});

test("portable HTML renders the PyQt seven-field coverage chart from the full Final", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const analytics = readFileSync("src/core/analytics-detail.js", "utf8");
  assert.match(analytics, /function pyqtFieldCoverageChartItems\(dataset = \{\}\)/);
  assert.match(app, /pyqtFieldCoverageChartItems\(analytics\.dataset\)/);
  assert.match(app, /maximum: 100/);
  assert.match(html, /id="pyqtFieldCoverageChart"[^>]*aria-label="Заполненность семи полей полного снимок объединения"/);
});

test("portable HTML renders the PyQt top-eight vendor share pie from full analytics", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const analytics = readFileSync("src/core/analytics-detail.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(analytics, /function pyqtVendorShareChartItems\(dataset = \{\}\)/);
  assert.match(app, /pyqtVendorShareChartItems\(analytics\.dataset\)/);
  assert.match(app, /drawPie\(\$\("#pyqtVendorShareChart"\)/);
  assert.match(renderer, /export function drawPie\(/);
  assert.match(html, /id="pyqtVendorShareChart"[^>]*aria-label="Доля восьми ведущих производителей полного снимок объединения"/);
  assert.match(analytics, /function pyqtVendorTopChartItems\(dataset = \{\}\)/);
  assert.match(analytics, /function pyqtRoomDistributionChartItems\(dataset = \{\}\)/);
  assert.match(app, /drawPie\(\$\("#pyqtVendorTopChart"\)/);
  assert.match(app, /pyqtRoomDistributionChartItems\(analytics\.dataset\)/);
  assert.match(app, /drawBars\(\$\("#pyqtRoomDistributionChart"\)/);
  assert.match(html, /id="pyqtVendorTopChart"[^>]*aria-label="Топ-10 производителей полного снимок объединения"/);
  assert.match(html, /id="pyqtRoomDistributionChart"[^>]*aria-label="Топ-10 помещений по числу устройств в полном снимок объединения"/);
});

test("release packaging refreshes and verifies sidecars for built HTML and Windows host artifacts", () => {
  assert.match(archiveBuilder, /artifactSidecars\.push\(\{ path: `\$\{file\.fullPath\}\.sha256`/);
  assert.match(archiveBuilder, /for \(const sidecar of artifactSidecars\) await writeFile\(sidecar\.path, sidecar\.value, "utf8"\)/);
  assert.match(archiveChecker, /Built artifact SHA-256 does not match the release ZIP manifest/);
  assert.match(archiveChecker, /Built artifact SHA-256 sidecar does not match/);
});

test("IndexedDB identity getAll lookups stay capped to the ambiguity limit", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const lookups = [...database.matchAll(/\.getAll\(([^)]*)\)/g)];
  assert.equal(lookups.length, 3, "only the two-record identity probe should use getAll");
  for (const [, args] of lookups) {
    assert.match(args, /^\s*[^,]+,\s*2\s*$/, "identity getAll must specify its two-row ambiguity limit");
  }
});

test("MAC history suggestions load bounded indexed prefixes only after the user types", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(database, /async inventoryMacSuggestions\(value, limit = 100\)/);
  assert.match(database, /collect\(store\.index\("by_mac"\)\)/);
  assert.match(database, /collect\(store\.index\("by_alternate_mac_normalized"\)\)/);
  assert.match(database, /index\.openKeyCursor\(range/);
  assert.match(database, /Math\.min\(250, Math\.floor\(Number\(limit\) \|\| 100\)\)/);
  assert.doesNotMatch(app, /inventoryMacs\(20_000\)/);
  assert.match(app, /addEventListener\("input", \(event\) => \{[\s\S]*renderMacOptions\(query\)/);
  assert.match(app, /macHistoryOptionsRequest/);
});

test("XLSX ZIP capacity checks reuse their entry Map without a parallel entry array", () => {
  const importer = readFileSync("src/data/importer.js", "utf8");
  const limits = readFileSync("src/core/import-limits.js", "utf8");
  assert.match(importer, /const result = new Map\(\);[\s\S]*?result\.set\(name, entry\);[\s\S]*?assertZipDirectoryCapacity\(result\)/);
  assert.doesNotMatch(importer, /const capacityEntries = \[\]/);
  assert.match(limits, /entries instanceof Map \? entries\.values\(\)/);
  assert.doesNotMatch(limits, /entries instanceof Map \? \[\.\.\.entries\.values\(\)\]/);
});

test("XLSX shared strings use compact chunk storage rather than one JS string-array slot per cell", () => {
  const importer = readFileSync("src/data/importer.js", "utf8");
  const shared = importer.slice(importer.indexOf("class CompactSharedStringTable"), importer.indexOf("function columnIndex"));
  assert.match(shared, /chunkIndexes = new Uint32Array\(256\)/);
  assert.match(shared, /offsets = new Uint32Array\(256\)/);
  assert.match(shared, /lengths = new Uint32Array\(256\)/);
  assert.match(shared, /pending\.join\(""\)/);
  assert.match(shared, /function readSharedStrings\(zip, signal\)[\s\S]*?const values = new CompactSharedStringTable\(\)[\s\S]*?zipXmlElements\(zip, "xl\/sharedStrings\.xml", "si", \{[^}]*signal[^}]*\}\)[\s\S]*?values\.append\(xlsxRichTextValue\(item\)\)[\s\S]*?return values\.finish\(\)/);
  assert.match(importer, /typeof sharedStrings\?\.get === "function" \? sharedStrings\.get\(Number\(raw\)\)/);
  assert.doesNotMatch(shared, /const values = \[\]/);
  const richText = importer.slice(importer.indexOf("function xlsxRichTextValue"), importer.indexOf("function columnIndex"));
  assert.match(richText, /while \(\(match = textRuns\.exec\(source\)\)\) value \+= decodeXml\(match\[1\]\)/);
  assert.doesNotMatch(richText, /matchAll|\.map\(/);
});

test("Dashboard count sorting materializes one output array from Map iterators", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  assert.match(analytics, /function sortCountRows\(counts, limit = null\) \{[\s\S]*?for \(const \[label, value\] of counts\) rows\.push\(\{ label, value \}\)/);
  assert.doesNotMatch(analytics, /\[\.\.\.[A-Za-z_$][\w$]*\.entries\(\)\][\s\S]{0,100}\.map\(\(\[label, value\]\)/);
  assert.match(analytics, /function rankedCounts\(counts\) \{\s*return sortCountRows\(counts\);/);
});

test("room change KPI deduplicates through one flat index without per-room member Maps", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const roomCoverage = analytics.match(/export function analyzeRoomChangeCoverage\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(roomCoverage, /const roomMembers = new Map\(\)/);
  assert.match(roomCoverage, /const membershipKey = `\$\{room\.memberGroup\}\\u0000\$\{memberKey\}`/);
  assert.doesNotMatch(roomCoverage, /members:\s*new Map\(/);
  assert.match(roomCoverage, /deviceCount: room\.deviceCount,[\s\S]*?changedCount: room\.changedCount/);
  assert.doesNotMatch(analytics, /const added = new Set\(comparison\.added \|\| \[\]\)/);
  assert.match(analytics, /const addedRows = comparison\.added \|\| \[\];\s*let addedIndex = 0/);
});

test("room switch anomaly summaries filter missing IPs in one Map pass", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  assert.match(analytics, /function knownSwitchCounts\(switches\) \{[\s\S]*?for \(const \[ip, count\] of switches\) \{[\s\S]*?if \(ip === "missing"\) continue;[\s\S]*?entries\.push\(\[ip, count\]\);[\s\S]*?deviceCount \+= count;/);
  assert.equal((analytics.match(/knownSwitchCounts\(room\.switches\)/g) || []).length, 2);
  assert.doesNotMatch(analytics, /\[\.\.\.room\.switches\.entries\(\)\]\.filter\(\(\[ip\]\) => ip !== "missing"\)/);
});

test("room switch reconciliation drains source room aggregates while building reconciled keys", () => {
  const analyticsDetail = readFileSync("src/core/analytics-detail.js", "utf8");
  assert.match(analyticsDetail, /const rows = roomSwitchRows\.entries\(\);\s*for \(let entry = rows\.next\(\); !entry\.done; entry = rows\.next\(\)\) \{\s*const \[sourceKey, row\] = entry\.value;[\s\S]*?roomSwitchRows\.delete\(sourceKey\);[\s\S]*?reconciled\.set\(targetKey, merged\);/);
});

test("room anomaly chunk lookup builds spilled location keys without filter/map arrays", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(database, /const lookupLocationSet = new Set\(\);\s*for \(const device of chunk\) \{\s*if \(keyText\(device\.smartroomId \|\| device\.smartroom_id\)\) continue;\s*const location = deviceLocation\(device\);\s*if \(location\) lookupLocationSet\.add\(location\);\s*\}\s*const lookupLocations = \[\.\.\.lookupLocationSet\];/);
  assert.doesNotMatch(database, /const lookupLocations = \[\.\.\.new Set\(chunk\s*\.filter\(/);
});

test("room history compacts detached IndexedDB records in place", () => {
  const history = readFileSync("src/core/room-history.js", "utf8");
  const compactor = history.match(/export function compactRoomHistoryChunkInPlace\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(compactor, /for \(const field of Object\.keys\(device\)\) \{\s*if \(!ROOM_HISTORY_FIELDS\.has\(field\)\) delete device\[field\];/);
  assert.match(compactor, /devices\[write\] = device/);
  assert.doesNotMatch(compactor, /compactRoomHistoryDevice\(device/);
});

test("data quality duplicate totals visit MAC counts once without value arrays", () => {
  const quality = readFileSync("src/core/data-quality.js", "utf8");
  assert.match(quality, /let duplicateMacs = 0;\s*let duplicateDevices = 0;\s*for \(const count of macCounts\.values\(\)\) \{[\s\S]*?if \(count > 1\) duplicateMacs \+= 1;[\s\S]*?duplicateDevices \+= Math\.max\(0, count - 1\);/);
  assert.doesNotMatch(quality, /\[\.\.\.macCounts\.values\(\)\]/);
});

test("room and weekly analytics page unique room-change aggregates without a room-sized Map", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  assert.match(analytics, /const result = \[\];\s*for \(const room of rooms\.values\(\)\) \{[\s\S]*?result\.push\(\{/);
  assert.match(analytics, /if \(roomChangeAccumulator\) \{[\s\S]*?let aggregate = null;[\s\S]*?await roomChangeAccumulator\.forEach\(async \(rows\) => \{[\s\S]*?if \(aggregateKey !== descriptor\.key\) \{[\s\S]*?await flushAggregate\(\);/);
  assert.match(analytics, /await addSummary\(\{\s*metric: "room-change-summary-changed"/);
  assert.match(analytics, /await addSummary\(\{\s*metric: "room-change-summary-all"/);
  assert.match(analytics, /\} else \{\s*roomChanges\.push\(aggregate\)/);
  assert.match(analytics, /roomChangeIndex: \{ queryId: roomChangeAccumulator\.queryId \}/);
  assert.match(analytics, /roomSwitchAnomalyIndex: \{ queryId: roomChangeAccumulator\.queryId \}/);
  assert.match(analytics, /const roomOrder = pagedRoomChanges \? null : new Map\(\)/);
  assert.match(analytics, /const currentRoomLocations = pagedRoomChanges \? null : new Map\(\)/);
  assert.match(analytics, /const comparisonRoomLocations = pagedRoomChanges \? null : new Map\(\)/);
  assert.match(analytics, /roomLocationEvidenceForDevices\("room-location-current", projectedChunk\)/);
  assert.match(analytics, /processRoomChangeEvents\(\)/);
  assert.match(analytics, /if \(pagedRoomSwitches\) \{[\s\S]*?forEachRoomSwitchVotes\(async \(rows\) => \{[\s\S]*?writeRoomSwitchSummaries/);
  assert.doesNotMatch(analytics, /const aggregates = new Map\(\);/);
  assert.match(analytics, /\} else \{\s*for \(const room of changeRooms\.values\(\)\) \{\s*roomChanges\.push\(/);
  assert.match(analytics, /const rows = \[\];\s*for \(const item of weekly\.values\(\)\) rows\.push\(/);
  assert.doesNotMatch(analytics, /\[\.\.\.(?:rooms|changeRooms|weekly)\.values\(\)\]\.map\(/);
  assert.match(analytics, /const modifiedByCurrent = new Map\(\);\s*for \(const row of comparison\.modified \|\| \[\]\) modifiedByCurrent\.set\(row\.after, row\);/);
  assert.doesNotMatch(analytics, /new Map\(\(comparison\.modified \|\| \[\]\)\.map\(/);
  const app = readFileSync("src/app.js", "utf8");
  const accumulator = app.match(/function createDashboardRoomChangeAccumulator\(database\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(accumulator, /pagedRoomChanges: true/);
  assert.match(accumulator, /ensureAnalyticsRoomOrders\(queryId, rows\.map\(/);
  assert.match(accumulator, /mergeUniqueAnalyticsAggregateBatch\(queryId, metric, orderedRows\)/);
  assert.match(accumulator, /analyticsAggregatePage\(queryId, metric, \{ after, limit: 500 \}\)/);
  assert.match(accumulator, /writeSummaryBatch\(rows\)/);
  assert.match(accumulator, /writeRoomSwitchVotes: \(rows\) => database\.mergeAnalyticsAggregateBatches/);
  assert.match(accumulator, /writeRoomLocationEvidence: \(metric, rows\) => database\.mergeAnalyticsRoomLocationEvidence/);
  assert.match(accumulator, /roomLocationEvidence: \(metric, keys\) => database\.analyticsRoomLocationEvidence/);
  assert.match(accumulator, /forEachRoomSwitchVotes\(visit\)[\s\S]*?analyticsAggregateValuePage\(queryId, "room-switch-votes"/);
  assert.match(accumulator, /writeRoomSwitchSummaries: \(rows\) => database\.mergeAnalyticsAggregateBatches/);
  assert.match(accumulator, /clear: \(\) => database\.clearAnalyticsAggregateQuery\(queryId\)/);
  assert.match(app, /database\.analyticsAggregateValuePage\(analytics\.roomChangeIndex\.queryId, metric, \{ after: cursor, limit: pageSize \}\)/);
  assert.match(app, /analyticsAggregateRankedPage\([\s\S]*?"room-switch-anomaly-summary"[\s\S]*?limit: 50/);
  assert.match(app, /analyticsAggregateValuePage\(index, "room-switch-votes", \{ prefix, after: cursor, limit: 50 \}\)/);
  assert.match(app, /roomAnomalyListPage && roomAnomalyAnalytics[\s\S]*?loadRoomAnomalySummaryPage/);
  assert.match(app, /roomAnomalyDistributionPage && roomAnomalyAnalytics[\s\S]*?loadRoomSwitchDistributionPage/);
  assert.match(app, /buildAnalyticsPairFromChunks\(previous, current,[\s\S]*?roomChangeAccumulator: createDashboardRoomChangeAccumulator\(database\)/);
});

test("weekly gap filling uses one result array and a direct date Map pass", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const fill = analytics.match(/function fillWeeklyGaps\(rows\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(fill, /for \(const row of rows\) \{[\s\S]*?byWeek\.set\(row\.label, row\)/);
  assert.match(fill, /for \(const row of rows\) if \(row\.label === "Без даты"\) weeks\.push\(row\);\s*return weeks;/);
  assert.doesNotMatch(fill, /rows\.filter|dated\.map|return \[\.\.\.weeks/);
});

test("legacy packed alternate MACs use the shared visitor across search and enrichment paths", () => {
  const identity = readFileSync("src/core/identity.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const ddio = readFileSync("src/core/ddio-overlay.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const historicalMapping = readFileSync("src/core/historical-mapping.js", "utf8");
  const search = readFileSync("src/core/search.js", "utf8");
  assert.match(identity, /export function visitDeviceMacAddresses\(/);
  assert.match(identity, /export function visitDeviceAlternateMacs\(/);
  assert.match(identity, /function\* alternateMacValueIterator\(value\)[\s\S]*?value\.indexOf\(",", start\)/);
  assert.doesNotMatch(identity, /typeof value === "string" \? value\.split\(","\)/);
  assert.match(database, /visitDeviceMacAddresses\(device, \(mac\) => macs\.push\(mac\)\)/);
  assert.match(database, /visitDeviceMacAddresses\(cursor\.value, \(mac\) => \{ if \(macs\.size < limit\) macs\.add\(mac\); \}\)/);
  assert.match(ddio, /visitDeviceMacAddresses\(device, \(mac\) => targetMacs\.addNormalized\(mac\)\)/);
  assert.match(ddio, /visitDeviceMacAddresses\(device, applyMacEntry\)/);
  assert.match(historicalMapping, /visitDeviceMacAddresses\(device, \(mac\) => deviceMacs\.add\(mac\)\)/);
  assert.match(historicalMapping, /visitDeviceMacAddresses\(candidate, \(mac\) =>/);
  assert.match(search, /visitDeviceMacAddresses\(device, \(mac\) =>/);
  assert.match(comparison, /visitDeviceAlternateMacs\(record, addAlternateMac\)/);
  assert.match(comparison, /visitDeviceAlternateMacs\(device, addAlternateMac\)/);
  assert.match(enrichment, /visitDeviceAlternateMacs\(target, add\)/);
  assert.match(enrichment, /visitDeviceAlternateMacs\(incoming, add\)/);
  assert.doesNotMatch(comparison.match(/function reconcileInventoryWithIndex\(current, index\) \{([\s\S]*?)\n\}/)?.[0] || "", /\.\.\.\(record\.alternateMacs \|\| \[\]\)/);
  assert.doesNotMatch(enrichment.match(/function mergeAlternateMacs\(target, incoming\) \{([\s\S]*?)\n\}/)?.[0] || "", /\.\.\.\((?:target|incoming)\.alternateMacs \|\| \[\]\)/);
});

test("critical comparison scans modified rows directly without two full intermediate arrays", () => {
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const critical = /const critical = \[\];([\s\S]*?)\n  const statusClassifier/.exec(comparison)?.[1] || "";
  assert.match(critical, /for \(const row of modified\)/);
  assert.match(critical, /for \(const change of row\.changes\)/);
  assert.doesNotMatch(critical, /modified\.map|row\.changes\.filter|\.filter\(/);
});

test("normalization and History filtering preserve packed alternate MAC identity", () => {
  const normalize = readFileSync("src/core/normalize.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const sqliteImporter = readFileSync("src/data/sqlite-database-importer.js", "utf8");
  assert.match(normalize, /function\* alternateMacValues\(value\)[\s\S]*?value\.indexOf\(",", start\)/);
  assert.match(normalize, /for \(const value of alternateMacValues\(input\.alternateMacs\)\)/);
  assert.match(normalize, /for \(const mac of alternateMacValues\(device\.alternateMacs\)\)/);
  assert.match(database, /if \(!matchesPrimary\) visitDeviceMacAddresses\(device \|\| \{\}, \(mac\) =>/);
  assert.doesNotMatch(database, /\[device\?\.mac, \.\.\.\(device\?\.alternateMacs \|\| \[\]\)\]/);
  assert.match(sqliteImporter, /visitDeviceAlternateMacs\(value, \(alternate\) =>/);
  assert.doesNotMatch(sqliteImporter, /value\.alternateMacs\.split\(","\)/);
});

test("model-prefix detail counts all Final appearances and wires its XLSX export", () => {
  const app = readFileSync("src/app.js", "utf8");
  const render = readFileSync("src/ui/render.js", "utf8");
  const modelKnowledge = readFileSync("src/core/model-knowledge.js", "utf8");
  assert.match(app, /countMac5Occurrences/);
  const modelPrefixAnalytics = app.match(/async function openModelPrefixAnalytics\([\s\S]*?\n}\n\nasync function exportModelPrefixAnalyticsXlsx/ )?.[0] || "";
  assert.ok(modelPrefixAnalytics, "model-prefix analytics should remain a bounded, separately reviewable flow");
  assert.doesNotMatch(modelPrefixAnalytics, /listSnapshots\(/, "model-prefix occurrence counting must not materialize every snapshot metadata row");
  assert.match(modelPrefixAnalytics, /database\.snapshotMetadataPage\(\{ afterId, limit: 500, includeDiagnostics: false \}\)/);
  assert.match(modelKnowledge, /for await \(const snapshot of snapshotSource\)/);
  assert.match(app, /database\.legacyObservationPage\(\{ kind: "mac_history", cursor, limit: 500 \}\)/);
  assert.match(app, /data-export-model-prefix-analytics-xlsx/);
  assert.match(app, /exportModelPrefixAnalyticsXlsx/);
  const modelPrefixExport = app.match(/async function exportModelPrefixAnalyticsXlsx\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(modelPrefixExport, /createXlsxWorkbookStream\(modelPrefixAnalyticsXlsxSheets\(result\)\)/);
  assert.match(modelPrefixExport, /downloadReadableStream\(/);
  assert.doesNotMatch(modelPrefixExport, /Response\(stream\)\.blob\(\)/);
  assert.match(render, /Количество вхождений/);
  assert.match(app, /occurrences: rule\.occurrences, firstSeen: rule\.firstSeen, lastSeen: rule\.lastSeen/);
});

test("static UI control IDs have direct or explicitly delegated runtime wiring", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const allIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(allIds).size, allIds.length, "static HTML IDs must be unique");
  const knownIds = new Set(allIds);
  for (const attribute of ["for", "aria-controls", "aria-labelledby"]) {
    const unresolved = [...html.matchAll(new RegExp(`\\b${attribute}="([^"]+)"`, "g"))]
      .flatMap((match) => match[1].split(/\s+/))
      .filter((id) => id && !knownIds.has(id));
    assert.deepEqual(unresolved, [], `${attribute} references must resolve to static elements`);
  }
  const buttonIds = [...html.matchAll(/<button[^>]*id="([^"]+)"/g)].map((match) => match[1]);
  const unlabelledButtons = [...html.matchAll(/<button\b([^>]*)>/g)].map((match) => match[1]).filter((attributes) => !/\bid=/.test(attributes));
  const inputIds = [...html.matchAll(/<input[^>]*id="([^"]+)"/g)].map((match) => match[1]);
  const formIds = [...html.matchAll(/<form[^>]*id="([^"]+)"/g)].map((match) => match[1]);
  const selectIds = [...html.matchAll(/<select[^>]*id="([^"]+)"/g)].map((match) => match[1]);
  const errorBanner = readFileSync("src/ui/error-banner.js", "utf8");
  const indirectlyWired = buttonIds.filter((id) => !app.includes(id));
  const indirectlyWiredInputs = inputIds.filter((id) => !app.includes(id));
  assert.deepEqual(indirectlyWired.sort(), [
    "dashboardSettingsCardsTab",
    "dashboardSettingsChartsTab",
    "dashboardSettingsGeneralTab",
    "exportFinalHtmlButton",
    "exportFinalJsonButton",
    "exportFinalTxtButton",
    "exportFinalYamlButton",
  ]);
  assert.ok(app.includes('$$("#analyticsDashboardSettingsDialog [role=\'tab\']")'));
  assert.ok(app.includes('dashboardSettingsTabs.forEach((tab, index) => tab.addEventListener("click"'));
  assert.ok(app.includes('for (const format of ["csv", "xlsx", "txt", "json", "yaml", "html"])'));
  assert.ok(app.includes('$(`#exportFinal${format[0].toUpperCase()}${format.slice(1)}Button`).addEventListener("click"'));
  assert.deepEqual(indirectlyWiredInputs.sort(), [
    "batchDdIoFolderInput",
    "batchDdIoInput",
    "batchMainFolderInput",
    "batchMainInput",
    "batchSmartroomFolderInput",
    "batchSmartroomInput",
    "compareFile0Input",
    "compareFile1Input",
    "ddioFileInput",
    "smartroomFileInput",
  ]);
  assert.match(app, /for \(const role of \["main", "smartroom", "ddio"\]\) \{\s*\$\(`#\$\{role\}FileInput`\)\.addEventListener\("change"/);
  assert.ok(app.includes('for (const role of ["Main", "Smartroom", "DdIo"])'));
  assert.ok(app.includes('$(`#batch${role}FolderInput`).addEventListener("change"'));
  assert.ok(app.includes('for (const position of [0, 1]) $(`#compareFile${position}Input`).addEventListener("change"'));
  for (const id of formIds) {
    assert.ok(app.includes(`$("#${id}").addEventListener("submit"`) || app.includes(`$("#${id}").onsubmit =`), `${id} must own a submit handler`);
  }
  assert.deepEqual(selectIds.filter((id) => !app.includes(id)), []);
  const indirectlyWiredSelects = selectIds.filter((id) => !app.includes(`$("#${id}").addEventListener("change"`));
  assert.deepEqual(indirectlyWiredSelects.sort(), [
    "analyticsDashboardManufacturer",
    "analyticsDashboardRoom",
    "analyticsDashboardStatus",
    "baseSnapshotSelect",
    "businessUnitFilter",
    "cityFilter",
    "currentSnapshotSelect",
    "externalVendorApiProvider",
    "floorFilter",
    "historyEnrichmentPrecedenceProfile",
    "legacyWorkspaceRestoreRoleSelect",
    "notificationEmailSecurity",
    "roomFilter",
    "siteFilter",
  ]);
  assert.ok(app.includes('$("#applyAnalyticsDashboardFiltersButton").addEventListener("click"'));
  assert.ok(app.includes('$("#applyComparisonButton").addEventListener("click"'));
  assert.ok(app.includes('["businessUnit", "city", "site", "floor", "room"].forEach((field) => $(`#${field === "businessUnit" ? "businessUnit" : field}Filter`).addEventListener("change"'));
  const delegatedButtonAttributes = [...new Set(unlabelledButtons.flatMap((attributes) => [...attributes.matchAll(/\b(data-[\w-]+)/g)].map((match) => match[1])))].sort();
  assert.deepEqual(unlabelledButtons.filter((attributes) => !/\btype="submit"/.test(attributes) && !/\bdata-[\w-]+/.test(attributes)), []);
  assert.deepEqual(delegatedButtonAttributes, [
    "data-batch-directory-handle",
    "data-dashboard-settings-close",
    "data-data-section",
    "data-device-action",
    "data-dialog-close",
    "data-engineering-close",
    "data-error-dismiss",
    "data-inventory-columns-close",
    "data-mapping-review-close",
    "data-oui-formats-all",
    "data-oui-formats-none",
    "data-theme-choice",
    "data-theme-close",
    "data-view",
    "data-workspace-cache-delete",
    "data-workspace-cache-restore",
    "data-workspace-cache-save",
    "data-workspace-source-handle",
  ]);
  for (const attribute of delegatedButtonAttributes.filter((name) => !["data-view", "data-error-dismiss", "data-workspace-cache-delete", "data-workspace-cache-restore", "data-workspace-cache-save"].includes(name))) {
    assert.ok(app.includes(`[${attribute}]`), `${attribute} must have a delegated action`);
  }
  for (const attribute of ["save", "restore", "delete"]) assert.ok(app.includes(`data-workspace-cache-${attribute}="\${role}"`));
  assert.ok(errorBanner.includes("[data-error-dismiss]"));
  assert.ok(app.includes('$$(".nav-button").forEach((button) => button.addEventListener("click", () => activateView(button.dataset.view)))'));
  const unlabelledFields = [...html.matchAll(/<(input|select)\b([^>]*)>/g)].filter((match) => !/\bid=/.test(match[2]));
  const delegatedFieldAttributes = [...new Set(unlabelledFields.flatMap((match) => [...match[2].matchAll(/\b(data-[\w-]+)/g)].map((attribute) => attribute[1])))].sort();
  assert.deepEqual(delegatedFieldAttributes, ["data-comparison-field", "data-dashboard-widget-setting", "data-enrichment-field", "data-oui-format", "data-workspace-cache-select"]);
  for (const attribute of delegatedFieldAttributes.filter((name) => name !== "data-workspace-cache-select")) assert.ok(app.includes(`[${attribute}]`), `${attribute} must have a field handler`);
  assert.ok(app.includes('data-workspace-cache-select="${role}"'), "workspace cache role selectors must have a change handler");
  for (const field of unlabelledFields.filter((match) => !/\bdata-[\w-]+/.test(match[2]))) {
    if (/\bname="strategy"/.test(field[2])) {
      assert.ok(app.includes('document.addEventListener("change"') && app.includes('input[name="strategy"]'), "enrichment strategy radios must have a delegated change handler");
      continue;
    }
    const form = [...html.slice(0, field.index).matchAll(/<form\b[^>]*id="([^"]+)"[^>]*>/g)].at(-1);
    assert.ok(form && html.indexOf("</form>", form.index) > field.index, `${field[0]} must belong to a form`);
    const formId = form[1];
    assert.ok(app.includes(`$("#${formId}").addEventListener("submit"`) || app.includes(`$("#${formId}").onsubmit =`), `${formId} must handle its unlabelled fields`);
  }
});

test("opt-in analysis notifications derive aggregate address and room counts from Final chunks", () => {
  const app = readFileSync("src/app.js", "utf8");
  const summary = readFileSync("src/core/notification-summary.js", "utf8");
  assert.match(app, /createNotificationSummaryAccumulator\(\)/);
  assert.match(app, /database\.forEachSnapshotChunk\(snapshotId, \(chunk\) => summary\.acceptChunk\(chunk\)\)/);
  assert.match(summary, /counts\.filledAddresses \+= 1/);
  assert.match(summary, /counts\.rooms \+= 1/);
  assert.match(app, /deliverAnalysisNotification\(\{ type: "analysis", title, message, \.\.\.notificationFields, \.\.\.summary\.finish\(\) \}\)/);
  assert.doesNotMatch(app, /deliverAnalysisNotification\(\{[^}]*ip:/);
});

test("single-file analysis sends one summary notification linked to its Final snapshot", () => {
  const app = readFileSync("src/app.js", "utf8");
  const calls = [...app.matchAll(/sendAnalysisNotification\("Анализ одного файла завершён"[^\n]*/g)];
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /snapshotId: finalSnapshot\.id/);
});

test("normal browser single-file analysis streams 500-row batches into IndexedDB staging", () => {
  const app = readFileSync("src/app.js", "utf8");
  const task = app.match(/async function runSingleFileAnalysisTask\([\s\S]*?(?=\nfunction renderFileCompareMapping)/)?.[0] || "";
  assert.match(task, /if \(table\.preview && supportsBoundedTableRows\(file\)\)/);
  assert.match(task, /analyzeSingleFileBatchesIntoStore\(table\.headers, readTableRowBatches\(file,\s*\{\s*sheetName: state\.singleFile\.sheetName,\s*batchSize: 500/);
  assert.match(task, /createSingleAnalysisDeviceStageStore\(stageId\)/);
  assert.match(task, /result\.devices = await stagedDeviceStore\.readPage\(0, 20\)/);
  assert.match(task, /state\.singleFile\.result = result/);
  assert.doesNotMatch(task, /result = analyzeSingleFile\(table, \{ mapping, source: file\.name \}\);[\s\S]{0,250}analyzeSingleFileBatchesIntoStore/);
});

test("portable HTML configuration includes every current runtime module", () => {
  assert.ok(PORTABLE_MODULES.includes("src/core/ieee-registry.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/ip-mapping.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/request-gate.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/analytics-lifecycle.js"));
  assert.ok(PORTABLE_MODULES.includes("src/ui/dashboard-export.js"));
  assert.ok(PORTABLE_MODULES.includes("src/ui/error-banner.js"));
  assert.ok(PORTABLE_MODULES.includes("src/ui/history-date-summary.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/analytics-history-worker-client.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/batch.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/daily-scheduler.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/snapshot-kind.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/data-quality.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/historical-mapping.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/room-history.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/history-enrichment.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/analytics-detail.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/pdf-export.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/dashboard-fleet.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/import-limits.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/single-file-analysis.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/file-comparison-export.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/stream-writer.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/file-stream.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/multi-file-comparison.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/temporal-statistics.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/shortcuts.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/device-analytics.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/history-export.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/table-actions.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/diagnostics.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/theme.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/workspace-state.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/compact-final-analytics.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/inventory-columns.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/upload-history.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/legacy-pyqt-settings.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/history-confidence.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/enrichment-settings.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/oui-formats.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/source-mapping-preferences.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/auto-save.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/vendor-model-history.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/xlsx-export.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/inventory-export.js"));
  assert.ok(PORTABLE_MODULES.includes("src/data/base64-file.js"));
  assert.ok(PORTABLE_MODULES.indexOf("src/data/importer.js") < PORTABLE_MODULES.indexOf("src/core/batch.js"));
  assert.equal(new Set(PORTABLE_MODULES).size, PORTABLE_MODULES.length);
  assert.ok(PORTABLE_WORKER_MODULES.includes("src/core/analytics-history-worker.js"));
  assert.ok(PORTABLE_WORKER_MODULES.includes("src/core/compact-final-analytics.js"));
  assert.ok(PORTABLE_WORKER_MODULES.includes("src/core/dashboard-filter.js"));
});

test("database refresh filters single-analysis metadata during cursor traversal", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /state\.snapshotMetadata = await database\.listSnapshots\(\{\s*includeDiagnostics: false, finalOnly: true, catalogOnly: true, verifyFinalIntegrity, skipArchivedIntegrity:/);
  assert.match(database, /async listSnapshots\(\{ includeDiagnostics = true, finalOnly = false, catalogOnly = false, verifyFinalIntegrity = false, skipArchivedIntegrity = false \} = \{\}\)/);
  assert.match(database, /store\.indexNames\.contains\("by_created_id"\)[\s\S]{0,80}store\.index\("by_created_id"\)/);
  assert.match(database, /const request = \(chronologyIndex \|\| store\)\.openCursor\(\)/);
  assert.match(database, /const projectRecord = \(metadata\) => \{\s*if \(catalogOnly\) return snapshotCatalogRecord\(metadata\)/);
  assert.match(database, /function snapshotCatalogRecord\(metadata\) \{[\s\S]*?SNAPSHOT_CATALOG_FIELDS[\s\S]*?sourceFiles\.map/);
  assert.match(database, /items\.push\(projectRecord\(metadata\)\)/);
  assert.match(database, /records\.visitedCount !== totalCount \|\| records\.hasNonStringDate/);
  assert.match(database, /snapshots = records\.items/);
  assert.match(database, /return snapshots\.filter\(\(\{ id \}\) => this\.finalSnapshotIntegrityCache\.get\(String\(id\)\) !== false\)/);
  assert.match(database, /if \(finalOnly && !isFinalSnapshot\(metadata\)\)[\s\S]{0,120}cursor\.continue\(\)/);
});

test("history column widths persist in IndexedDB and reapply to every rendered page", () => {
  const app = readFileSync("src/app.js", "utf8");
  const render = readFileSync("src/ui/render.js", "utf8");
  assert.match(app, /getSetting\("historyLogColumnWidths", null\)/);
  assert.match(app, /setSetting\("historyLogColumnWidths", state\.historyLog\.columnWidths\)/);
  assert.match(app, /\[data-history-log-width\].*saveHistoryLogColumnWidths/s);
  assert.match(app, /\[data-history-log-width-reset\].*resetHistoryLogColumnWidths/s);
  assert.match(app, /\[data-history-log-width-optimize\].*optimizeHistoryLogColumnWidths/s);
  assert.match(app, /database\.forEachHistorySearch\(filters, \(row\) =>/);
  assert.match(app, /createHistoryLogColumnWidthOptimizer\(columns\)/);
  assert.match(render, /normalizedHistoryLogColumnWidths/);
  assert.match(render, /data-history-log-column-width/);
  assert.match(app, /collapseHistoryLogGroupsButton.*setHistoryLogGroupsOpen/s);
  assert.match(app, /expandHistoryLogGroupsButton.*setHistoryLogGroupsOpen/s);
});

test("portable artifact verification checks static UI references and error overlay order", () => {
  assert.match(artifactCheck, /duplicate static element IDs/);
  assert.ok(artifactCheck.includes("unresolved ${attribute} references"));
  assert.match(artifactCheck, /MutationObserverRef = globalThis\.MutationObserver/);
  assert.match(artifactCheck, /error-banner recovery when a dialog opens after the error/);
  assert.match(artifactCheck, /engineering guard may prevent the error close action in a restricted view/);
  assert.match(artifactCheck, /zIndex\("error-banner"\) > zIndex\("progress-panel"\)/);
});

test("workspace resume autosaves bounded UI state to IndexedDB and restores it before navigation", () => {
  const app = readFileSync("src/app.js", "utf8");
  const workspaceState = readFileSync("src/core/workspace-state.js", "utf8");
  const bootstrap = app.slice(app.indexOf("async function bootstrap()"));
  assert.match(app, /database\.setSetting\("workspaceState", value\)/);
  assert.match(app, /captureWorkspaceState\(\{[\s\S]*?view: state\.workspaceView,[\s\S]*?sort: state\.sort,[\s\S]*?\}, options\.views/);
  assert.match(app, /await readWorkspaceState\(workspaceStateQueue, database\)/);
  assert.match(workspaceState, /readWorkspaceState\(queue, database\)[\s\S]*?queue\.enqueue\(\(\) => database\.getSetting\("workspaceState", null\)\)/);
  assert.match(app, /workspaceAutosaveTimer/);
  assert.match(bootstrap, /await initializeEngineeringMode\(\);\s*await restoreWorkspaceState\(\);/);
  assert.match(bootstrap, /allowedViews\.includes\(requestedView\) \? requestedView : state\.workspaceView/);
});

test("workspace checkpoint controls save, restore and delete only the checkpoint setting", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const workspaceState = readFileSync("src/core/workspace-state.js", "utf8");
  for (const id of ["saveWorkspaceStateButton", "restoreWorkspaceStateButton", "deleteWorkspaceStateButton", "workspaceStateStatus"]) {
    assert.ok(html.includes(`id="${id}"`), `${id} is available in the UI`);
  }
  assert.match(app, /#saveWorkspaceStateButton"\)\.addEventListener\("click"/);
  assert.match(app, /#restoreWorkspaceStateButton"\)\.addEventListener\("click"/);
  assert.match(app, /#deleteWorkspaceStateButton"\)\.addEventListener\("click"/);
  assert.match(app, /deleteWorkspaceStateSetting\(workspaceStateQueue, database\)/);
  assert.match(workspaceState, /deleteWorkspaceState\(queue, database\)[\s\S]*?queue\.enqueue\(\(\) => database\.deleteSetting\("workspaceState"\)\)/);
  assert.match(database, /async deleteSetting\(key\)[\s\S]*?objectStore\("settings"\)\.delete\(normalizedKey\)/);
});

test("workspace source files can restore through origin-bound handles after explicit permission", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const handles = readFileSync("src/core/workspace-source-handles.js", "utf8");
  const buildConfig = readFileSync("scripts/build-config.js", "utf8");
  for (const role of ["main", "smartroom", "ddio"]) {
    assert.ok(html.includes(`data-workspace-source-handle="${role}"`));
    assert.ok(html.includes(`id="${role}WorkspaceSourceStatus"`));
  }
  assert.match(app, /typeof globalThis\.showOpenFilePicker === "function"/);
  assert.match(app, /const pickerPromise = picker\.call\(globalThis,/);
  assert.match(app, /restoreWorkspaceSourceHandles\(\{ loadPermittedFiles: true \}\)/);
  assert.match(app, /async function handleSourceFile[\s\S]*?readAndApplySourceFile\(role, file, \{ beforeApply: async \(\) => \{[\s\S]*?deleteWorkspaceSourceFileHandle\(role\)/);
  assert.match(app, /const table = await readSourceTable\(file\);[\s\S]*?if \(beforeApply\) await beforeApply\(file, table\);[\s\S]*?setSourceTable\(role, file, table/);
  assert.match(app, /readAndApplySourceFile\(role, file, \{ beforeApply: async \(\) => \{[\s\S]*?saveWorkspaceSourceFileHandle\(role, handle, file\)/);
  assert.match(app, /await database\.deleteWorkspaceSourceFileHandle\(role\)/);
  assert.match(app, /изменился с момента сохранения\. Загрузить его текущую версию/);
  assert.match(handles, /queryPermission\(\{ mode: "read" \}\)/);
  assert.match(handles, /requestPermission\(\{ mode: "read" \}\)/);
  assert.match(handles, /if \(permission !== "granted"\) return \{ permission, file: null/);
  assert.match(database, /async saveWorkspaceSourceFileHandle\(role, handle, file\)[\s\S]*?transactionDone\(tx\)/);
  assert.match(database, /async deleteWorkspaceSourceFileHandles\(\)[\s\S]*?workspaceSourceHandleKey\(role\)/);
  assert.ok(buildConfig.includes("src/core/workspace-source-handles.js"));
});

test("mass-merge source folders can persist and restore through read-only browser handles", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const buildConfig = readFileSync("scripts/build-config.js", "utf8");
  for (const role of ["main", "smartroom", "ddio"]) {
    assert.ok(html.includes(`data-batch-directory-handle="${role}"`));
    assert.ok(html.includes(`id="batch${role === "main" ? "Main" : role === "smartroom" ? "Smartroom" : "DdIo"}DirectoryStatus"`));
  }
  assert.match(app, /typeof globalThis\.showDirectoryPicker === "function"/);
  assert.match(app, /picker\.call\(globalThis, \{ mode: "read" \}\)/);
  assert.match(app, /restoreWorkspaceBatchDirectories\(\{ loadPermittedFiles: true \}\)/);
  assert.match(app, /try \{ await restoreWorkspaceSourceHandles\(\{ loadPermittedFiles: true \}\); \}\s*catch \(error\) \{ showError\(error\); \}\s*try \{ await restoreWorkspaceBatchDirectories\(\{ loadPermittedFiles: true \}\); \}/);
  assert.match(app, /await database\.deleteWorkspaceBatchDirectoryHandle\(role\)/);
  assert.match(app, /requestBatchDirectoryPermission\(saved\.handle\)/);
  assert.match(app, /listBatchDirectoryFiles\(inspected\.handle\)/);
  assert.match(app, /const loadedFileCount = state\.batch\[role\]\.length;[\s\S]*?loadedFileCount[\s\S]*?Восстановлена папка/);
  assert.match(database, /async saveWorkspaceBatchDirectoryHandle\(role, handle\)[\s\S]*?transactionDone\(tx\)/);
  assert.match(database, /async deleteWorkspaceBatchDirectoryHandle\(role\)[\s\S]*?transactionDone\(tx\)/);
  assert.ok(buildConfig.includes("src/core/batch-directory-handles.js"));
});

test("restored mass-merge plans preserve relative paths for duplicate filenames", () => {
  const app = readFileSync("src/app.js", "utf8");
  const batch = readFileSync("src/core/batch.js", "utf8");
  const directories = readFileSync("src/core/batch-directory-handles.js", "utf8");
  assert.match(app, /batchSourceFileRelativePath/);
  assert.match(app, /entry\.relativePath \|\| batchSourceFileRelativePath\(entry\.file\)/);
  assert.match(app, /batchFileDisplayName\(file\).*?title="\$\{escapeHtml\(label\)\}"/);
  assert.match(batch, /relativePath = batchSourceFileRelativePath\(file\)/);
  assert.match(batch, /left\.candidate\.relativePath.*?localeCompare\(right\.candidate\.relativePath/s);
  assert.match(batch, /left\.relativePath.*?localeCompare\(right\.relativePath/s);
  assert.match(directories, /batchDirectoryFilePaths\.set\(file, path\)/);
  assert.match(directories, /String\(handle\.name \|\| ""\)/);
  assert.match(directories, /for \(let index = 0; index < files\.length; index \+= 1\)[\s\S]*?files\[index\] = file;/);
  assert.doesNotMatch(directories, /return files\.map\(\(\{ file \}\) => file\)/);
});

test("temporal analytics uses disposable IndexedDB sets and cleans them after every request", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const statistics = readFileSync("src/core/temporal-statistics.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /macStore: database/);
  assert.match(app, /queryId: `temporal:\$\{crypto\.randomUUID\(\)\}`/);
  assert.match(app, /await accumulator\.observeChunk\(devices\)/);
  assert.match(app, /analyticsCacheScope\(allSnapshots\)[\s\S]*?selectTemporalSnapshotWindow\(allSnapshots, \{ rangeDays, snapshotsAscending: true \}\)/);
  assert.match(app, /function analyticsCacheScope\(snapshots\)[\s\S]*?snapshotHistorySignature\(snapshots, \{ snapshotsAscending: true \}\)/);
  assert.match(html, /id="temporalRangeSelect"[\s\S]*?value="30"[\s\S]*?value="90"[\s\S]*?value="365"/);
  assert.match(statistics, /export function selectTemporalSnapshotWindow\(/);
  assert.match(app, /finally\s*\{\s*temporalStage\("Временная статистика: очистка временных MAC-индексов…"\);\s*await accumulator\.cleanup\(\(\{ phase, removed \}\) => temporalStage\(phase === "start"[\s\S]*?\)\);\s*\}/);
  assert.match(statistics, /await this\.macStore\.addAnalyticsDistinctBatch\(this\.queryId, this\.current\.metric, macs, "ever", this\.onStoreProgress\)/);
  assert.match(statistics, /compareAnalyticsDistinctMetrics/);
  assert.match(statistics, /export function\* temporalStatisticsCsvChunks/);
  assert.match(app, /yield\* temporalStatisticsCsvChunks\(state\.temporalStatistics\)/);
  assert.match(app, /writeReadableStreamToWritable\(stream, await handle\.createWritable\(\)\)/);
  assert.doesNotMatch(app, /temporalStatisticsCsv\(state\.temporalStatistics\)/);
  assert.match(database, /async addAnalyticsDistinctBatch/);
  assert.match(database, /async clearAnalyticsAggregateQuery\(queryId, metric = "", \{ onProgress = null \} = \{\}\)/);
  assert.match(database, /const countRequest = requestResult\(store\.count\(range\)\);\s*const deleteRequest = requestResult\(store\.delete\(range\)\);\s*const \[removed\] = await Promise\.all\(\[countRequest, deleteRequest\]\)/);
  assert.match(database, /async clearExpiredAnalyticsAggregateQueries/);
  assert.match(database, /async compareAnalyticsDistinctMetrics/);
});

test("snapshot history cache signatures stream in IndexedDB order in app and portable build", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const signature = readFileSync("src/core/snapshot-history-signature.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.ok(PORTABLE_MODULES.includes("src/core/snapshot-history-signature.js"));
  assert.ok(PORTABLE_WORKER_MODULES.includes("src/core/snapshot-history-signature.js"));
  assert.ok(PORTABLE_WORKER_MODULES.indexOf("src/core/incremental-sha256.js") < PORTABLE_WORKER_MODULES.indexOf("src/core/snapshot-history-signature.js"));
  assert.match(analytics, /new SnapshotHistorySignatureAccumulator\(\)/);
  assert.match(signature, /snapshot-history-v3/);
  assert.match(signature, /return a < b \? -1 : a > b \? 1 : 0/);
  assert.match(signature, /SIGNATURE_TEXT_BATCH_CHARACTERS = 64 \* 1024/);
  assert.match(signature, /pendingText\.length >= SIGNATURE_TEXT_BATCH_CHARACTERS/);
  const cacheScan = database.slice(database.indexOf("async saveAnalyticsCache("), database.indexOf("async clearAnalyticsAggregateQuery("));
  assert.match(cacheScan, /snapshots\.openCursor\(\)/);
  assert.match(cacheScan, /snapshots\.index\("by_created"\)\.openCursor\(\)/);
  assert.match(cacheScan, /new SnapshotHistorySignatureAccumulator\(\)/);
  assert.doesNotMatch(cacheScan, /const rows = \[\]|snapshotMetadataSignature\(rows\)/);
});

test("reference archive streams Final metadata through the compound chronology index", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const archiveExport = database.slice(database.indexOf("async *#referenceArchiveJsonChunks()"), database.indexOf("exportReferenceArchiveStream()"));
  assert.match(database, /createIndex\("by_created_id", \["createdAt", "id"\]\)/);
  assert.match(database, /async \*#recordIndexPages\(storeName, indexName, pageSize = 256\)/);
  assert.match(archiveExport, /#recordIndexPages\("snapshots", "by_created_id", 500\)/);
  assert.match(archiveExport, /#recordPages\("snapshots", 500\)/);
  assert.doesNotMatch(archiveExport, /const allSnapshots = \[\]/);
  assert.match(archiveExport, /requiresLegacySort/);
});

test("PyQt settings import stays local, bounded, atomic, and restores supported preferences", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(html, /id="importPyQtSettingsInput"[^>]*type="file"[^>]*accept="\.json,application\/json"/);
  assert.match(html, /id="reselectPyQtIpMappingButton"[^>]*hidden/);
  assert.match(app, /file\.size > LEGACY_PYQT_SETTINGS_MAX_BYTES/);
  assert.match(app, /normalizeLegacyPyQtSettings\(raw\)/);
  assert.match(app, /if \(settings\.externalVendorApiSettings\)\s*\{\s*applyExternalVendorApiSettings\(settings\.externalVendorApiSettings, state\.externalVendorApiProviders\);[\s\S]*?внешний API выключен[\s\S]*?Сохранить настройки/);
  assert.match(app, /importedExternalVendorSettingsFallback\(await database\.getSetting\("externalVendorApiSettings", null\)\)/);
  assert.match(app, /raw\?\.ip_address_mapping_file/);
  assert.match(app, /\$\("#reselectPyQtIpMappingButton"\)\.addEventListener\("click", \(\) => \$\("#importIpMappingsInput"\)\.click\(\)\)/);
  assert.match(app, /await database\.setSettings\(records\)/);
  assert.match(database, /async setSettings\(records = \[\]\)[\s\S]*?transaction\("settings", "readwrite", \{ durability: "strict" \}\)/);
  assert.match(app, /getSetting\("enrichmentStrategy", "NO_EXPANSION"\)/);
  assert.match(app, /getSetting\("enrichmentFieldSettings", DEFAULT_ENRICHMENT_FIELD_SETTINGS\)/);
  assert.match(app, /database\.setSetting\("enrichmentFieldSettings", settings\)/);
  assert.match(html, /data-enrichment-field="switch_port"/);
  assert.match(html, /data-oui-format="6"/);
  assert.match(app, /database\.setSetting\("ouiFormats", settings\)/);
  assert.match(app, /resolveThemeChoice\(databaseTheme, localTheme/);
});

test("PyQt notification config import is bounded, local, disabled by default, and bound to its UI controls", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const migration = readFileSync("src/core/legacy-pyqt-settings.js", "utf8");
  assert.match(html, /id="importPyQtNotificationConfigInput"[^>]*type="file"[^>]*accept="\.json,application\/json"/);
  assert.match(app, /file\.size > LEGACY_PYQT_SETTINGS_MAX_BYTES/);
  assert.match(app, /normalizeLegacyPyQtNotificationConfig\(JSON\.parse\(await file\.text\(\)\)\)/);
  assert.match(app, /database\.setSetting\("legacyPyQtNotificationSettings", settings\)/);
  assert.match(app, /importPyQtNotificationConfigButton[\s\S]*?importPyQtNotificationConfigInput/);
  assert.match(app, /legacyPyQtNotificationSettings[\s\S]*?applyNotificationSettings\(migratedSettings\)/);
  assert.match(migration, /email: \{[\s\S]*?enabled: false[\s\S]*?telegram: \{ enabled: false[\s\S]*?slack: \{ enabled: false \}/);
});

test("data-directory archive restores after the first screen and preserves the active Final", () => {
  const app = readFileSync("src/app.js", "utf8");
  const bootstrap = app.slice(app.indexOf("async function bootstrap()"));
  const restore = app.slice(app.indexOf("async function restoreDataDirectoryArchive("), app.indexOf("\nasync function synchronizeDataDirectoryArchiveOnce()"));
  const databaseOpen = bootstrap.indexOf("await database.open()");
  const restoreCall = bootstrap.indexOf("await restoreDataDirectoryArchive({ skipUnchanged: true })");
  const finalRecovery = bootstrap.indexOf("const finalRecovery = await database.recoverActiveSnapshot()");
  assert.ok(databaseOpen >= 0 && databaseOpen < restoreCall, "open IndexedDB before checking the retained directory handle");
  const ready = bootstrap.indexOf('document.documentElement.dataset.appReady = "true"');
  assert.ok(finalRecovery < ready && ready < restoreCall, "show the local Final before archive maintenance");
  assert.match(restore, /await workspaceDatabase\.dataDirectoryConfiguration\(\)[\s\S]*?state\.dataDirectoryHandle = handle/);
  assert.match(restore, /const permission = await queryDirectoryPermission\(handle, reader \? "read" : "readwrite"\)[\s\S]*?state\.dataDirectoryPermission = permission/);
  assert.match(readFileSync("src/data/data-directory.js", "utf8"), /async function queryDirectoryPermission\(handle, mode = "readwrite"\)\s*\{[^}]*try\s*\{[^}]*await handle\.queryPermission\(\{ mode \}\)[^}]*\}\s*catch\s*\{[^}]*return "unavailable"/);
  const permissionGuard = restore.indexOf('if (state.dataDirectoryPermission !== "granted") return openedCachedCopy');
  assert.ok(permissionGuard >= 0 && permissionGuard < restore.indexOf("getDirectoryArchiveFile(handle)"));
  assert.match(restore, /await importPortableArchiveFile\(file, \{ preserveActiveSnapshot: true, reportProgress: !skipUnchanged, signal \}\)/);
  assert.match(restore, /Не удалось загрузить базу из папки/);
  assert.doesNotMatch(restore, /clearFinalHistory|deleteSnapshot|deleteDatabase/);
});

test("directory archive sync serializes writes and retries when IndexedDB changes mid-write", () => {
  const app = readFileSync("src/app.js", "utf8");
  const once = app.slice(app.indexOf("async function synchronizeDataDirectoryArchiveOnce()"), app.indexOf("\nfunction synchronizeDataDirectoryArchive()"));
  assert.match(app, /runCoalescedTask\(state, synchronizeDataDirectoryArchiveOnce,\s*\{\s*runningKey: "dataDirectorySyncing",\s*pendingKey: "dataDirectorySyncRequested"/);
  assert.match(once, /await writeDirectoryArchive\(handle, portableDatabaseArchiveStream\(\), \{ signal, expectedStamp \}\)/);
  assert.match(app, /function portableDatabaseArchiveOptions\(\)\s*\{\s*return\s*\{\s*readLegacyTaskQueueFile:\s*\(source, observation\) => readLegacyTaskQueueFileFromSQLite\(source, observation\)/);
  assert.match(app, /database\.createLocalArchive\(\$\("#localArchiveName"\)\.value, \{\s*\.\.\.portableDatabaseArchiveOptions\(\),/);
  assert.match(once, /if \(handle !== state\.dataDirectoryHandle\)\s*\{\s*state\.dataDirectorySyncRequested = true;/);
  assert.match(once, /state\.dataDirectoryWriteFailed = true/);
  assert.match(once, /снимок объединения сохранён в IndexedDB/);
});

test("portable app schedules streaming Final XLSX autosaves only through the granted local folder", () => {
  const app = readFileSync("src/app.js", "utf8");
  const lifecycle = readFileSync("src/core/page-lifecycle.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="autoSaveStatus"/);
  assert.match(app, /setInterval\(requestFinalAutoSaveIfDue, AUTO_SAVE_INTERVAL_MS\)/);
  assert.match(app, /document\.addEventListener\("visibilitychange", \(\) => \{[\s\S]*?document\.visibilityState === "visible"\) \{\s*requestFinalAutoSaveIfDue\(\)/);
  assert.match(app, /function requestFinalAutoSaveIfDue\(now = Date\.now\(\)\)[\s\S]*?isAutoSaveDue\(state\.autoSaveLastAttemptAt, now\)/);
  const autoSaveModule = readFileSync("src/core/auto-save.js", "utf8");
  assert.match(autoSaveModule, /export function isAutoSaveDue\(/);
  assert.match(app, /state\.dataDirectoryPermission = await queryDirectoryPermission\(handle\)/);
  assert.match(app, /writeDirectoryFile\(handle, fileName, createXlsxWorkbookStream\(sheets\), \{ signal \}\)/);
  assert.match(app, /const columns = inventoryOutputColumns\(\)/);
  assert.match(app, /createSnapshotXlsxSheets\(database, state\.activeSnapshot, columns\)/);
  assert.match(app, /снимок объединения остаётся в IndexedDB/);
  const autoSave = app.slice(app.indexOf("async function autoSaveActiveFinal()"), app.indexOf("\nfunction startFinalAutoSave()"));
  assert.match(autoSave, /if \(state\.dataDirectoryWriteFailed\)[\s\S]*?Автосохранение приостановлено/);
  assert.match(autoSave, /state\.dataDirectoryWriteFailed = true;[\s\S]*?await refreshDataDirectoryControls\(\);/);
  assert.match(lifecycle, /for \(const timer of intervalTimers\) if \(timer\) clearInterval\(timer\)/);
});

test("manual Final XLSX exports use the same configured columns as autosave", () => {
  const app = readFileSync("src/app.js", "utf8");
  const exportFinal = app.slice(app.indexOf("function exportActiveFinal(format)"), app.indexOf("\nasync function exportTopologyHtml()"));
  assert.match(exportFinal, /const columns = format === "xlsx"\s*\? inventoryOutputColumns\(\)/);
  assert.match(exportFinal, /createSnapshotXlsxSheets\(database, snapshot, columns\)/);
});

test("closing the app cancels active work and stops browser-owned background schedules", () => {
  const app = readFileSync("src/app.js", "utf8");
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  const cleanup = app.slice(app.indexOf("function handleAppPageHide("), app.indexOf("\nfunction progress("));
  assert.match(app, /globalThis\.addEventListener\("pagehide", handleAppPageHide\)/);
  assert.match(app, /import \{ cleanupPageHide \} from "\.\/core\/page-lifecycle\.js"/);
  assert.match(cleanup, /cleanupPageHide\(event,\s*\{/);
  assert.match(cleanup, /abortActive: cancelActiveProcess/);
  assert.match(cleanup, /invalidatePending: invalidateAnalyticsRequests/);
  assert.match(app, /function invalidateAnalyticsRequests\(\) \{\s*analyticsIdleScheduler\.cancel\(\);\s*state\.analyticsRequests\.invalidate\(\);/);
  assert.match(cleanup, /intervalTimers: \[state\.autoSaveTimer, state\.analyticsAutoRefreshTimer, state\.engineeringSessionTimer, state\.workspaceAutosaveTimer, state\.sharedFolderTimer\]/);
  assert.match(cleanup, /stopScheduledBatch\(/);
  assert.match(cleanup, /legacyTaskSchedulers\.values\(\)/);
  assert.match(cleanup, /legacyTaskSchedulers\.clear\(\)/);
  assert.match(app, /function handleAppPageShow\(event\)\s*\{\s*if \(!event\?\.persisted\) return;\s*refreshDatabaseState\(\)\.catch\(showError\);\s*\}/);
  assert.match(app, /globalThis\.addEventListener\("pageshow", handleAppPageShow\)/);
  assert.match(smoke, /--pagehide-cleanup-only/);
  assert.match(smoke, /new PageTransitionEvent\("pagehide",\{persisted:false\}\)/);
  assert.match(smoke, /cleanup\.after\.cleared !== cleanup\.before\.created/);
});

test("PyQt SQLite browser smoke checks data preservation through the visible import UI", () => {
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  const fixture = readFileSync("tools/create-pyqt-sqlite-smoke-fixture.py", "utf8");
  assert.match(smoke, /--pyqt-sqlite-import-ui-only/);
  assert.match(smoke, /integrity:\s*"ok"/);
  assert.match(smoke, /sourceTables:\s*8/);
  assert.match(smoke, /imported\.activeId !== baseline\.activeId/);
  assert.match(smoke, /imported\.snapshotCount !== baseline\.snapshotCount/);
  assert.match(smoke, /; пропущены:/);
  for (const table of ["mac_history", "mac_movements", "oui_vendor_history", "mac5_model_history", "history_loads", "daily_stats", "analysis_history", "performance_metrics"]) {
    assert.match(fixture, new RegExp(`CREATE TABLE ${table}\\b`));
  }
});

test("reference SQLite import smoke selects the real file and checks the audited full-database counts", () => {
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  assert.match(smoke, /--reference-sqlite-import-ui-only/);
  assert.match(smoke, /DOM\.setFileInputFiles/);
  assert.match(smoke, /legacyObservations !== 1_005_968/);
  assert.match(smoke, /inventory !== expectedInventoryWithBaseline/);
  assert.match(smoke, /counts\.oui < baseline\.ouiCount \+ 40_161/);
  assert.match(smoke, /sourceBytes: 373_112_832/);
  assert.match(smoke, /activeId !== baseline\.activeId/);
  assert.match(smoke, /importedSettingCount !== 388/);
  assert.match(smoke, /engineering_sessions.*notification_settings/);
});

test("imported PyQt autosaves expose only a validated Final recovery action", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const sqlite = readFileSync("src/data/sqlite-database-importer.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(html, /id="legacyAutosaveRestoreList"/);
  assert.match(sqlite, /SELECT "slot", "state_json" FROM "app_autosaves"/);
  assert.match(sqlite, /legacySnapshotReferences\.has\(String\(row\.id\)\.slice\(0, 200\)\)\) legacySnapshotIds\.set/);
  assert.match(sqlite, /legacyAutosaveSnapshotId\(row\.state_json, legacySnapshotIds\)/);
  assert.match(app, /data-activate-legacy-autosave/);
  assert.match(app, /data-restore-legacy-autosave-settings/);
  assert.match(app, /data-legacy-autosave-page/);
  assert.match(app, /legacyAutosaveCursors\[pageIndex \+ 1\] = page\.nextCursor/);
  assert.match(app, /database\.activateSnapshot\(snapshot\.id\)/);
  assert.match(app, /normalizeLegacyAutosaveSettings\(JSON\.parse\(rawState\)\)/);
  assert.match(app, /database\.legacyAutosaveState\(key, \{ maxBytes: LEGACY_PYQT_SETTINGS_MAX_BYTES \}\)/);
  assert.match(app, /settings\.ipAddressMappings, \.\.\.existingMappings/);
  assert.match(app, /applyAnalyticsDashboardSettings\(settings\.analyticsDashboardSettings\)/);
  assert.match(app, /Текущие снимки и история сохранятся/);
  assert.match(app, /Исходные файлы и незавершённые строки старого рабочего пространства не восстанавливаются/);
  assert.match(database, /async legacyAutosavePage\(/);
  assert.match(database, /after = null/);
  assert.match(database, /async legacyAutosaveState\(key/);
  assert.match(database, /async activateSnapshot\(snapshotId\)/);
});

test("global shortcut dispatch allows public help outside engineer mode", () => {
  const app = readFileSync("src/app.js", "utf8");
  const shortcuts = readFileSync("src/core/shortcuts.js", "utf8");
  assert.match(app, /isShortcutAllowedWithoutEngineer\(shortcut\)/);
  assert.match(shortcuts, /USER_MODE_SHORTCUTS\s*=\s*new Set\(\[[^\]]*"f1"/);
});

test("Ctrl+S selects Final XLSX or portable backup and Ctrl+E opens export choices", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.match(app, /state\.snapshotMetadata\.length\s*\?\s*"#exportFinalXlsxButton"\s*:\s*"#exportDatabaseButton"/);
  assert.match(app, /const menu = \$\("#exportFinalCsvButton"\)\.closest\("details\.export-menu"\)/);
  assert.match(app, /menu\.open = true;\s*menu\.querySelector\("summary"\)\.focus\(\)/);
  assert.match(html, /Ctrl\+S — выгрузить активный снимок объединения в XLSX; если снимок объединения ещё нет — создать переносимый архив/);
  assert.match(html, /Ctrl\+E — открыть меню форматов экспорта снимок объединения/);
});

test("Ctrl+F selects the existing global search query for immediate replacement", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /"ctrl\+f":\s*\(\)\s*=>\s*\{\s*activateView\("search"\);\s*\$\("#globalSearch"\)\.focus\(\);\s*\$\("#globalSearch"\)\.select\(\);\s*\}/);
});

test("saved Final search is reachable and renders a bounded, cancellable historical MAC search", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const search = readFileSync("src/core/search.js", "utf8");
  const shortcuts = readFileSync("src/core/shortcuts.js", "utf8");
  assert.match(html, /id="searchSavedFinalsButton"[^>]*>Поиск по сохранённым снимкам объединения/);
  assert.match(html, /id="savedFinalSearchStatus"[^>]*aria-live="polite"/);
  assert.match(html, /id="cancelSavedFinalSearchButton"/);
  assert.ok(app.includes("searchSavedFinalSnapshots(query, {"));
  assert.ok(app.includes("snapshots: state.snapshotMetadata,"));
  assert.ok(app.includes("iterateSnapshotDevices: (snapshotId) => database.iterateSnapshotDevices(snapshotId),"));
  assert.ok(app.includes("data-saved-final-snapshot"));
  assert.ok(app.includes("savedFinalSearchController?.abort()"));
  assert.match(app, /state\.tableController,\s*savedFinalSearchController,\s*pyqtClusteringController/);
  assert.ok(app.includes("<th>Адрес</th>"));
  assert.match(app, /<th>Помещение<\/th><th>Адрес<\/th><th>снимок объединения<\/th>/);
  assert.ok(app.includes('"ctrl+shift+f": () => { activateView("search"); runSavedFinalSearch().catch(showError); },'));
  assert.ok(search.includes("for (let snapshotIndex = snapshots.length - 1; snapshotIndex >= 0; snapshotIndex -= 1)"));
  assert.ok(search.includes("seenIdentities.has(identityKey)"));
  assert.ok(search.includes("identityTokens(device).find((token) => token.strong)"));
  assert.ok(app.includes("MAC / ID"));
  assert.ok(app.includes("В сохранённых снимок объединения совпадений не найдено."));
  assert.ok(search.includes("if (rows.length >= limit)"));
  assert.ok(shortcuts.includes('"ctrl+shift+f"'));
  assert.ok(html.includes("Ctrl+Shift+F — поиск по всем сохранённым снимкам объединения"));
});

test("Ctrl+Shift+C opens the engineer-only Inventory column manager", () => {
  const app = readFileSync("src/app.js", "utf8");
  const shortcuts = readFileSync("src/core/shortcuts.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.match(shortcuts, /event\.shiftKey\) return \["c", "f", "o", "r", "s", "l"\]\.includes\(key\) \? `ctrl\+shift\+\$\{key\}` : ""/);
  assert.match(app, /"ctrl\+shift\+c":\s*\(\)\s*=>\s*\{\s*openInventoryColumnManagerDialog\(\$\("#inventoryColumnManagerDialog"\), \$\("#inventoryCustomColumnLabel"\), \$\("#toggleInventoryColumnManager"\)\);/);
  assert.match(app, /if \(!isEngineerActive\(\) && !isShortcutAllowedWithoutEngineer\(shortcut\)\) return/);
  assert.match(html, /Ctrl\+Shift\+C — открыть менеджер колонок Inventory \(инженерный режим\)/);
  assert.match(html, /<dialog id="inventoryColumnManagerDialog"[^>]*aria-labelledby="inventoryColumnManagerTitle"/);
  assert.match(html, /Настройки применяются к таблице Inventory, просмотру снимка объединения и экспорту снимка объединения/);
  assert.match(html, /aria-controls="inventoryColumnManagerDialog"/);
  assert.match(app, /inventoryColumnDialog\.addEventListener\("close", \(\) => inventoryColumnToggle\.setAttribute\("aria-expanded", "false"\)\)/);
  assert.match(app, /async function saveInventoryColumnConfig\(config, \{ rerender = true \} = \{\}\)[\s\S]*?if \(state\.snapshotDetail\.id && \$\("#detailsDialog"\)\.open && \$\("#detailsDialog \[data-dialog-title\]"\)\.textContent\.startsWith\("Final: "\)\)\s*\{\s*await openFinalSnapshotPage\(state\.snapshotDetail\.id, state\.snapshotDetail\.page\);/);
});

test("PyQt result-column width shortcuts save and restore the portable Inventory column configuration", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const functionalSpec = readFileSync("docs/FUNCTIONAL_SPEC.md", "utf8");
  assert.match(app, /"ctrl\+shift\+o":\s*\(\)\s*=> optimizeInventoryColumns\(\)\.catch\(showError\)/);
  assert.match(app, /"ctrl\+shift\+r":\s*\(\)\s*=> resetInventoryColumnConfig\(\)\.catch\(showError\)/);
  assert.match(app, /"ctrl\+shift\+s":\s*\(\)\s*=> saveInventoryColumnConfig\(state\.inventoryColumnConfig\)/);
  assert.match(app, /"ctrl\+shift\+l":\s*\(\)\s*=> reloadInventoryColumnConfig\(\)\.catch\(showError\)/);
  assert.match(app, /async function resetInventoryColumnConfig\(\)[\s\S]*?saveInventoryColumnConfig\(resetInventoryColumnConfigToDefaults\(state\.inventoryColumnConfig\)\)/);
  assert.match(app, /async function reloadInventoryColumnConfig\(\)[\s\S]*?state\.inventoryColumnConfigLoaded = false;\s*await loadInventoryColumnConfig\(\);\s*await renderDeviceTable\(\)/);
  assert.match(html, /Ctrl\+Shift\+O\/R\/S\/L[^<]*ширин/);
  assert.match(functionalSpec, /Ctrl\+Shift\+O\/R\/S\/L[^\n]*ширин/);
});

test("Inventory result columns resize by pointer and keyboard and persist their bounded width", () => {
  const app = readFileSync("src/app.js", "utf8");
  const stylesheet = readFileSync("styles.css", "utf8");
  assert.match(app, /data-inventory-column-resize="\$\{escapeHtml\(key\)\}" data-column-index=/);
  assert.match(app, /document\.addEventListener\("pointerdown"[\s\S]*?\[data-inventory-column-resize\]/);
  assert.match(app, /function bindInventoryColumnResizing\(\)[\s\S]*?document\.addEventListener\("pointermove"/);
  assert.match(app, /document\.addEventListener\("pointerup", \(event\) => finishDrag\(event\)\)/);
  assert.match(app, /const finishDrag = \(event, canceled = false\) =>[\s\S]*?persistWidth\(current\.key, width\)/);
  assert.match(app, /document\.addEventListener\("keydown"[\s\S]*?\[data-inventory-column-resize\][\s\S]*?event\.key === "ArrowLeft"[\s\S]*?event\.key === "ArrowRight"[\s\S]*?event\.key === "Home"[\s\S]*?event\.key === "End"/);
  assert.match(app, /saveInventoryColumnConfig\([\s\S]*?\{ rerender: false \}/);
  assert.match(stylesheet, /\.column-resize-handle \{[\s\S]*?cursor: col-resize/);
  assert.match(stylesheet, /body\.is-resizing-column/);
});

test("legacy XLS is selectable across data screens and uses the local bounded parser", () => {
  const html = readFileSync("index.html", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const batch = readFileSync("src/core/batch.js", "utf8");
  const build = readFileSync("scripts/build-portable.mjs", "utf8");
  const limits = readFileSync("src/core/import-limits.js", "utf8");
  for (const id of ["singleFileInput", "compareFile0Input", "compareFile1Input", "multiCompareFilesInput", "mainFileInput", "smartroomFileInput", "ddioFileInput", "batchMainInput", "batchSmartroomInput", "batchDdIoInput", "ouiFileInput", "importIpMappingsInput"]) {
    const field = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0];
    assert.ok(field?.includes(".xls"), `${id} must expose legacy XLS files`);
  }
  assert.match(batch, /xlsx\|xlsm\|xls/);
  assert.match(importer, /export function supportsBoundedTableRows\(file\)/);
  assert.match(app, /if \(!supportsBoundedTableRows\(file\)\) throw new Error/);
  assert.match(app, /handleBatchFileSelection\(key, files\)/);
  assert.match(importer, /legacyXlsRowBatches\(file/);
  assert.match(importer, /library\.read\(bytes/);
  assert.match(importer, /hasHeapTelemetry \? IMPORT_LIMITS\.sourceFileBytes : IMPORT_LIMITS\.legacyXlsFileBytes/);
  assert.match(importer, /assertBrowserHeapCapacity\(sourceBytes \* 4, memoryInfo\)/);
  assert.match(importer, /function readLegacyXlsBytes\(file, memoryInfo, signal\)[\s\S]*?reader\.read\(\)[\s\S]*?reader\.cancel\([\s\S]*?file\.arrayBuffer\(\)[\s\S]*?assertLegacyXlsCapacity\(file, globalThis\.performance\?\.memory \|\| memoryInfo\)/);
  assert.match(limits, /legacyXlsFileBytes: 16 \* 1024 \* 1024/);
  assert.match(html, /vendor\/xlsx\.full\.min\.js/);
  assert.match(build, /vendor\/xlsx\.full\.min\.js/);
  assert.match(build, /SheetJS\.LICENSE\.md/);
  assert.doesNotMatch(importer, /Старый XLS не поддерживается/);
});

test("merge view can queue its currently selected Main, SmartRoom and DDIO files", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const batchStart = html.indexOf('<section class="view" id="batchView"');
  const dataStart = html.indexOf('<section class="view" id="dataView"');
  assert.ok(batchStart >= 0 && dataStart > batchStart);
  assert.ok(html.slice(batchStart, dataStart).includes('id="legacyTaskCreateForm"'), "file schedule creation belongs to the automation view");
  assert.ok(!html.slice(dataStart).includes('id="legacyTaskCreateForm"'), "the schedule form must not be buried in imported history");
  assert.match(html, /id="queueCurrentSourceFilesButton"[^>]*>Поставить текущие файлы в очередь/);
  assert.match(app, /\$\("#queueCurrentSourceFilesButton"\)\.addEventListener\("click", \(\) => queueCurrentSourceFiles\(\)\.catch\(showError\)\)/);
  assert.match(app, /\["main", "smartroom", "ddio"\]\.map\(\(role\) => state\.sourceFiles\[role\]\)\.filter\(Boolean\)/);
  assert.match(app, /legacyObservationSearchPage\(\{ kind: "scheduled_tasks" \}, \{ limit: 1 \}\)/);
  assert.match(app, /database\.appendLegacyTaskQueueFiles\(task\.id, files\)/);
  assert.match(database, /async appendLegacyTaskQueueFiles\(taskRecordId, files = \[\]\)/);
});

test("browser smoke waits for DevTools and enters the disposable engineer UI before lazy imports", () => {
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(smoke, /getJsonEventually\(`http:\/\/127\.0\.0\.1:\$\{port\}\/json\/list`\)/);
  assert.match(smoke, /for \(let attempt = 0; attempt < 50; attempt \+= 1\)[\s\S]*?target = targets\.find/);
  assert.match(smoke, /new URL\(item\.url\)\.searchParams\.get\("db"\) === requestedSmokeUrl\.searchParams\.get\("db"\)/);
  assert.match(smoke, /json\/new\?\$\{encodeURIComponent\(smokeUrl\.href\)\}/);
  assert.match(smoke, /mac-analyzer-pro-next-test-\$\{crypto\.randomUUID\(\)\}/);
  assert.match(smoke, /document\.querySelector\('#engineeringModeButton'\)\.click\(\)/);
  assert.match(smoke, /document\.querySelector\('#engineeringModeForm'\)\.requestSubmit\(\)/);
  assert.match(smoke, /document\.querySelector\('\[data-view="enrichment"\]'\)\?\.click\(\)/);
  assert.match(smoke, /process\.argv\.includes\("--roster-only"\)/);
  assert.match(smoke, /--roster-size=/);
  assert.match(smoke, /Math\.min\(12_249, Math\.max\(101, requestedRosterSize\)\)/);
  assert.match(smoke, /tr:not\(\[data-virtual-spacer="true"\]\)/);
  assert.match(smoke, /new WritableStream\(\{write:async\(chunk\)=>window\.__smokeXlsx\.chunks\.push\(chunk\)/);
  assert.match(smoke, /process\.argv\.includes\("--data-directory-reauthorize-only"\)/);
  assert.match(smoke, /process\.argv\.includes\("--external-vendor-ui-only"\)/);
  assert.match(smoke, /const mac2vendorSuccess = await waitForStatus\(\(\{ status \}\) => status\.toLowerCase\(\)\.includes\("xerox"\) && status\.includes\("mac2vendor"\)/);
  assert.match(smoke, /process\.argv\.includes\("--notifications-settings-ui-only"\)/);
  const notificationSettingsSmoke = smoke.match(/if \(process\.argv\.includes\("--notifications-settings-ui-only"\)\) \{([\s\S]*?)\n\}\n\nif \(process\.argv\.includes\("--external-vendor-ui-only"\)\)/)?.[1] || "";
  assert.match(notificationSettingsSmoke, /Object\.values\(initial\.enabled\)\.some\(Boolean\)/);
  assert.match(notificationSettingsSmoke, /secretsConfigured\s*\|\|\s*\{\}\)\.some\(Boolean\)/);
  assert.match(notificationSettingsSmoke, /Page\.reload/);
  assert.match(notificationSettingsSmoke, /restoredEngineer/);
  assert.match(notificationSettingsSmoke, /restoredForm\.emailPassword/);
  assert.doesNotMatch(notificationSettingsSmoke, /testNotification(?:Email|Telegram|Slack).*click/);
  assert.match(smoke, /process\.argv\.includes\("--ip-address-mapping-workflow-only"\)/);
  assert.match(smoke, /IPMAP-TARGET-1[\s\S]*?Imported Address[\s\S]*?Manual Address[\s\S]*?Existing Address/);
  assert.match(smoke, /process\.argv\.includes\("--smartroom-mapping-workflow-only"\)/);
  assert.match(smoke, /SR-ROOM-10[\s\S]*?Conference Room 10[\s\S]*?SR-ROOM-CONFLICT/);
  assert.match(smoke, /process\.argv\.includes\("--column-mapping-review-only"\)/);
  assert.match(smoke, /Cancelling review applied its draft/);
  assert.match(smoke, /Review accepted a draft without strong identity/);
  assert.match(smoke, /Column recommendations violated required MAC, identity or uniqueness validation/);
  assert.match(smoke, /Reviewed MAC\/strong-identity mapping did not apply/);
  assert.match(smoke, /Reviewed mapping did not produce an exact two-device\/two-MAC analysis/);
  assert.match(smoke, /navigator\.storage\.getDirectory\(\)/);
  assert.match(smoke, /async function dispatchTrustedClick\(selector\)/);
  assert.match(smoke, /Input\.dispatchMouseEvent/);
  assert.match(smoke, /globalThis\.__smokeRequestPermissionActivation=navigator\.userActivation\?\.isActive===true/);
  assert.match(smoke, /requestPermissionActivation:window\.__smokeRequestPermissionActivation===true/);
  assert.match(smoke, /syntheticPermissionAdapter:false/);
  assert.match(smoke, /nativePermissionApi:true/);
  assert.match(smoke, /const permission=await nativeRequest\.call\(this,options\)/);
  assert.match(smoke, /globalThis\.__smokeNativePermissionResult=permission/);
  assert.match(smoke, /permissionStillMissing/);
  assert.match(smoke, /grantedAndRestored/);
  assert.match(smoke, /realPermissionPromptVerified: false/);
  assert.match(smoke, /sessionStorage\.setItem\('mac-analyzer-smoke-fsa-permission','prompt'\)/);
  assert.match(smoke, /#dataDirectoryButton/);
  assert.match(smoke, /process\.argv\.includes\("--legacy-autosave-recovery-only"\)/);
  assert.match(smoke, /process\.argv\.includes\("--room-history-parity-only"\)/);
  assert.match(smoke, /switchIpAndPortMovement/);
  assert.match(smoke, /deviceIdMatchedWithoutMac/);
  assert.match(smoke, /duplicateSourceRowDeduplicated/);
  assert.match(smoke, /process\.argv\.includes\("--final-export-all-only"\)/);
  assert.match(smoke, /deviceIncludedInEveryTextExport/);
  assert.match(smoke, /signature\.slice\(0, 4\)/);
  assert.match(smoke, /directAnalyticsReload/);
  assert.match(smoke, /pyqtFieldCoverageChart/);
  assert.match(smoke, /reloadDatabaseAndWait\(databaseName\)/);
  assert.match(smoke, /process\.argv\.includes\("--identity-diagnostics-parity-only"\)/);
  assert.match(smoke, /identity-diagnostics-conflict-base\.csv/);
  assert.match(smoke, /identity-diagnostics-conflict-current\.csv/);
  assert.match(smoke, /browserComparison\.identityConflicts\.length !== 1/);
  assert.match(smoke, /compareFinals\(conflictRows\.before, conflictRows\.after\)/);
  assert.match(smoke, /process\.argv\.includes\("--comparison-history-backfill-only"\)/);
  assert.match(smoke, /restoredFieldCount < 1/);
  assert.match(smoke, /derivedModel !== "Historical Model"/);
  assert.match(smoke, /bad mac without id/);
  assert.match(smoke, /invalidRows\.length !== 1/);
  assert.match(smoke, /process\.argv\.includes\("--batch-all-formats-preview-only"\)/);
  assert.match(smoke, /formats=\['csv','tsv','txt','json','xlsx','xlsm','xls'\]/);
  assert.match(smoke, /reviewed!==7/);
  assert.match(smoke, /process\.argv\.includes\("--inventory-field-history-only"\)/);
  assert.match(smoke, /state\.inventory\?\.observationCount !== 3/);
  assert.match(smoke, /process\.argv\.includes\("--inventory-column-manager-only"\)/);
  assert.match(smoke, /optimizedManufacturer\?\.width !== 600/);
  assert.match(smoke, /Reset should hide custom definitions without deleting their saved device values/);
  assert.match(smoke, /process\.argv\.includes\("--device-analytics-appearances-only"\)/);
  assert.match(smoke, /appearanceHeaders\.length !== 8/);
  assert.match(smoke, /historyHeaders\.length !== 5/);
  assert.match(smoke, /XLSX export is not a ZIP workbook/);
  assert.match(smoke, /History MAC\/source filters did not return the exact two-event result/);
  assert.match(smoke, /History vendor\/model\/room\/date filters did not preserve exact matching rows/);
  assert.match(smoke, /History group collapse or persistent column visibility failed/);
  assert.match(smoke, /Selected History deletion did not remove exactly one event/);
  assert.match(smoke, /Filtered History deletion changed unrelated data or kept matching rows/);
  assert.match(smoke, /process\.argv\.includes\("--vendor-model-history-only"\)/);
  assert.match(smoke, /Imported \$\{kind\} observation did not appear in the history UI/);
  assert.match(smoke, /Deleting imported load history changed unrelated records or left entries/);
  assert.match(smoke, /process\.argv\.includes\("--vendor-model-history-only"\)/);
  assert.match(smoke, /Vendor\/model \$\{kind\} search did not find the expected matching rows/);
  assert.match(smoke, /Deleting imported load history changed unrelated records or left entries/);
  assert.match(smoke, /process\.argv\.includes\("--final-history-management-only"\)/);
  assert.match(smoke, /Final filters did not isolate/);
  assert.match(smoke, /Selected Final deletion did not preserve unrelated user data/);
  assert.match(smoke, /Clear Final history did not remove the full snapshot scope/);
  assert.match(smoke, /--older-archive-preserves-new-final-only/);
  assert.match(smoke, /afterImport.activeId !== newerFinal.activeId/);
  assert.match(smoke, /temporaryDeviceRoomAbsence/);
  assert.match(smoke, /restoredModelVisible/);
  assert.match(smoke, /latestPairAddedReturningDevice/);
  assert.match(smoke, /legacy-browser-id-collision\.sqlite/);
  assert.match(smoke, /afterReload\.activeId !== beforeImport\.activeId/);
  assert.match(smoke, /smoke-incomplete-newest/);
  assert.match(smoke, /startupRecovery\.ready/);
  assert.match(smoke, /attempt < 600/);
  assert.match(smoke, /secondPageEnd/);
  assert.match(app, /const files = \[\.\.\.event\.target\.files\];\s*event\.target\.value = "";\s*handleBatchFileSelection\(key, files\)/);
  assert.match(smoke, /#exportAnalyticsHtmlButton/);
  assert.match(smoke, /#exportAnalyticsPngButton/);
  assert.match(smoke, /#exportAnalyticsXlsxButton/);
  assert.match(smoke, /#exportAllMultiCompareCsvButton/);
  assert.match(smoke, /async function openDashboardAggregateKpi\(key, title\)[\s\S]*?data-dashboard-aggregate-filter/);
  assert.match(smoke, /openDashboardAggregateKpi\("manufacturers", "Производители выбранного снимка объединения"\)/);
  assert.match(smoke, /openDashboardAggregateKpi\("rooms", "Помещения выбранного снимка объединения"\)/);
  assert.match(smoke, /137,80,78,71,13,10,26,10/);
  assert.match(smoke, /80,75,3,4/);
  assert.match(smoke, /window\.confirm=\(message\)=>/);
  assert.match(smoke, /data-mapping-field="room"/);
  assert.match(smoke, /command\("Page\.reload", \{ ignoreCache: true \}\)/);
  assert.match(smoke, /#legacyTaskCreateForm/);
  assert.match(smoke, /#queueCurrentSourceFilesButton/);
  assert.match(smoke, /const readDeviceRows = \(\) => evaluate/);
  assert.match(smoke, /missingSmartroomIdRow\?\.room !== "Переговорная 1"/);
  assert.match(smoke, /#singleFileInput/);
  assert.match(smoke, /#runSingleAnalysisButton/);
  assert.match(smoke, /singleAnalysisHistoryRows/);
  assert.match(smoke, /singleFileNotice\.includes\("активный снимок объединения не переключается"\)/);
  assert.match(smoke, /compare_before\.csv/);
  assert.match(smoke, /file-comparison\.xlsx/);
  assert.match(smoke, /multiComparePairSelect/);
  assert.match(smoke, /six directed comparisons|шесть направленных пар/);
  assert.match(smoke, /data-multi-position=\\?"2\\?"/);
  assert.match(smoke, /data-run-legacy-task/);
  assert.match(smoke, /очередь: 0 ждёт \/ 3 готово \/ 0 ошибок/);
  assert.match(smoke, /задача выполнена: 3 файлов, успешно 3, ошибок 0/);
  assert.match(smoke, /record\.payload\.intervalMinutes=1;record\.payload\.nextRunAt=new Date\(Date\.now\(\)\+2000\)/);
  assert.match(smoke, /timedQueueCompleted/);
  assert.match(smoke, /mode\.value='same-date'/);
  assert.match(smoke, /tolerance\.value='0'/);
  assert.match(smoke, /reassignResult\.moved/);
  assert.match(smoke, /reassignDdIoResult\.moved/);
  assert.match(smoke, /data-kpi="switchAnomalyRooms"/);
  assert.match(smoke, /data-room-anomaly-page/);
  assert.match(smoke, /data-batch-pair-enabled="1"/);
  assert.match(smoke, /DevTools command timed out/);
});

test("notification browser smoke delivers only to its isolated TLS SMTP sink", () => {
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  const runner = readFileSync("tools/run-notification-email-browser-smoke.ps1", "utf8");
  const sink = readFileSync("tools/local-smtp-sink.py", "utf8");
  assert.match(smoke, /process\.argv\.includes\("--notification-email-loopback-only"\)/);
  assert.match(smoke, /document\.querySelector\('#testNotificationEmail'\)\.click\(\)/);
  assert.match(smoke, /Тестовое сообщение email отправлено/);
  assert.match(smoke, /sink@example\.test/);
  assert.match(runner, /SSL_CERT_FILE/);
  assert.match(runner, /notification-email-loopback-only/);
  assert.match(runner, /receipt\.recipients\[0\] -ne "sink@example\.test"/);
  assert.match(sink, /listener\.bind\(\("127\.0\.0\.1", args\.port\)\)/);
  assert.match(sink, /args\.expected_to != "sink@example\.test"/);
  assert.match(sink, /Данные оборудования не включены/);
});

test("autonomous enrichment rechecks heap reserve during streamed stages and lookup batches", () => {
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  assert.match(enrichment, /async function assertUniqueDeviceIds\(devices, signal, diagnostics\)[\s\S]*?const hashes = new Uint32Array\(capacity\);[\s\S]*?await deviceIdAt\(devices, previousIndex, rows, pageOffset\) === id[\s\S]*?duplicateInternalIdsRekeyed[\s\S]*?await assertUniqueDeviceIds\(final, signal, diagnostics\);[\s\S]*?diagnostics\.counts\.finalUnique/);
  const ddio = readFileSync("src/core/ddio-overlay.js", "utf8");
  const limits = readFileSync("src/core/import-limits.js", "utf8");
  assert.match(limits, /export function assertBrowserHeapReserve/);
  assert.ok(enrichment.includes("rowIndex % 500 === 0) assertBrowserHeapReserve();"));
  assert.ok(/const lookup = await loadLookup\(macs\);\s*assertBrowserHeapReserve\(\)/.test(enrichment));
  assert.match(ddio, /if \(rowCount % 500 === 0\) \{\s*assertBrowserHeapReserve\(\);\s*if \(signal\?\.aborted\)/);
});

test("streamed Main and SmartRoom keep the identity index on disk outside bounded working batches", () => {
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const main = enrichment.slice(enrichment.indexOf("async function createMainDevices("), enrichment.indexOf("async function enrichSmartroom("));
  const stagedMain = enrichment.slice(enrichment.indexOf("async function createMainDevicesInStage("), enrichment.indexOf("function applyPreviousFinal("));
  const smartroom = enrichment.slice(enrichment.indexOf("async function enrichSmartroom("), enrichment.indexOf("function applyOuiKnowledge("));
  assert.match(stagedMain, /async function createMainDevicesInStage\([\s\S]*?hydrateStagedIdentityBatch\(prepared, index, deviceStore[\s\S]*?appendPage\(pending, \{ offset: stagedCount, total: null, identityEntries: index\.tokens \}\)[\s\S]*?index\.tokens\.clear\(\)[\s\S]*?identityIndex: \{ tokens: new Map\(\) \}/);
  assert.doesNotMatch(stagedMain, /prepared\.filter\([\s\S]*?\.map\(/, "staged Main hydration must not allocate a second candidate array");
  assert.doesNotMatch(stagedMain, /const devices = \[\]/);
  assert.match(main, /if \(!retainIdentityIndex\) index\.tokens\.clear\(\);\s*return \{ devices, rowCount: rowIndex, identityIndex: retainIdentityIndex \? index : null \}/);
  assert.match(main, /const resolution = findIdentityMatch\(candidate, index\)/);
  assert.match(main, /addIdentityToIndex\(index, candidate, devices\.length - 1\)/);
  assert.match(smartroom, /if \(Array\.isArray\(rows\) && rows\.length === 0\) \{[\s\S]*?await devices\.finalize\?\.\(devices\.count\);\s*return 0;\s*\}\s*const isStaged = isPagedDeviceStore\(devices\);\s*const index = identityIndex \|\| \(isStaged \? \{ tokens: new Map\(\) \} : await buildIdentityIndexAsync\(devices, \{ signal \}\)\)/);
  assert.match(smartroom, /hydrateStagedIdentityBatch\(prepared, index, devices, pendingDevicesByPosition, stagedCount/);
  assert.doesNotMatch(smartroom, /prepared\.filter\([\s\S]*?\.map\(/, "staged SmartRoom hydration must not allocate a second candidate array");
  assert.match(enrichment, /for \(let offset = 0; offset < requested\.length; offset \+= 10_000\)[\s\S]*?deviceStore\.readPositions\(requested\.slice\(offset, offset \+ 10_000\)\)/);
  assert.match(smartroom, /devices\.writePositions\(changedDevicesByPosition\)/);
  assert.match(app, /appendFinalDeviceStageChunk\(stagedDeviceQueryId, devices, \{ offset, total, identityEntries \}\)[\s\S]*?readIdentityEntries: \(keys\) => database\.finalDeviceStageIdentityEntries\(stagedDeviceQueryId, keys\)[\s\S]*?writeIdentityEntries: \(entries, maxPositionExclusive\) => database\.writeFinalDeviceStageIdentityEntries/);
  assert.match(smartroom, /: findIdentityMatch\(candidate, index\)/);
  assert.match(smartroom, /addIdentityToIndex\(index, candidate, devices\.length - 1\)/);
  assert.match(enrichment, /const smartroomInputIsEmpty = Array\.isArray\(smartroomRows\) && smartroomRows\.length === 0/);
  assert.match(enrichment, /rowCount: mainDevices\.length, identityIndex: smartroomInputIsEmpty \? null : await buildIdentityIndexAsync\(mainDevices, \{ signal \}\)/);
  assert.match(enrichment, /signal, !smartroomInputIsEmpty\)/);
  assert.match(enrichment, /enrichSmartroom\(devices, smartroomRows,[\s\S]*?fieldSettings, configuredComparisonSettings, main\.identityIndex, signal, smartroomExactMac,[\s\S]*?smartroomMacs\)/);
  assert.ok(smartroom.replaceAll("\r\n", "\n").includes("index.tokens.clear();\n  await devices.finalize?.(devices.count);\n  if (exactMac)"));
});

test("autonomous enrichment checks available heap before hashing sources and XLSX inflation", () => {
  const app = readFileSync("src/app.js", "utf8");
  const limits = readFileSync("src/core/import-limits.js", "utf8");
  assert.match(app, /const hashWorkingSetBytes = estimateSha256WorkingSetBytes\(entries\.map\(\(\[, file\]\) => file\)\);\s*assertBrowserHeapCapacity\(hashWorkingSetBytes \* 2\)/);
  assert.ok(app.indexOf("assertBrowserHeapCapacity(hashWorkingSetBytes * 2)") < app.indexOf("const results = await Promise.allSettled(entries.map"));
  assert.equal([...app.matchAll(/assertBrowserHeapCapacity\(estimateSha256WorkingSetBytes\(\[file\]\) \* 2\)/g)].length, 2,
    "single-file and legacy scheduled analysis use the bounded SHA-256 working set");
  assert.match(limits, /assertBrowserHeapCapacity\(expandedBytes \* 2, memoryInfo\)/);
  assert.match(limits, /const safeAvailableBytes = Math\.max\(0, availableBytes - reserveBytes\)/);
});

test("XLSX builds the shared-string table after transient workbook catalog parsing", () => {
  const importer = readFileSync("src/data/importer.js", "utf8");
  const prepareXlsx = importer.match(/async function prepareXlsx\([\s\S]*?\n\}/)?.[0] || "";
  const catalogRead = prepareXlsx.indexOf("const catalog = await xlsxSheets(zip, signal)");
  const sheetValidation = prepareXlsx.indexOf("if (!selected) throw new Error");
  const sharedTableRead = prepareXlsx.indexOf("const shared = await readSharedStrings(zip, signal)");
  assert.ok(catalogRead >= 0 && catalogRead < sheetValidation, "resolve the selected worksheet before its data tables are prepared");
  assert.ok(sheetValidation < sharedTableRead, "do not retain the shared-string table while parsing workbook and relationship XML");
});

test("XLSX shared strings decode directly from their XML element without wrapper copies", () => {
  const importer = readFileSync("src/data/importer.js", "utf8");
  const readSharedStrings = importer.match(/async function readSharedStrings\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(readSharedStrings, /values\.append\(xlsxRichTextValue\(item\)\)/);
  assert.doesNotMatch(readSharedStrings, /item\.replace\(/, "avoid allocating trimmed copies of every shared-string XML element");
});

test("source mapping review uses a local draft dialog and validates before applying", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const batch = readFileSync("src/core/batch.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /ddio: \["reservationMac", "reservationIp", "leaseMac", "leaseIp"\]/,
    "DDIO mapping UI must expose only the separate reservation and lease MAC/IP pairs");
  assert.match(html, /id="mappingReviewDialog"[^>]*aria-labelledby="mappingReviewTitle"/);
  for (const id of ["mappingReviewSummary", "mappingReviewContent", "mappingReviewValidation", "mappingReviewRecommendations", "mappingReviewClear", "mappingReviewApply"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(app, /data-open-mapping-review="\$\{role\}"/);
  assert.match(html, /Выбрать рекомендации/);
  assert.match(app, /report\.details\[field\].*conflict/s);
  assert.match(app, /const recommendedIndex = detail\?\.recommendedIndex/);
  assert.match(app, /detail\?\.alternatives\?\.find\(\(item\) => item\.index === recommendedIndex\)/);
  assert.match(app, /Number\(draft\[field\]\) === index/);
  assert.match(app, /const supportsCustomFields = !isSingle && \["main", "smartroom", "ddio"\]\.includes\(role\)/);
  assert.match(app, /data-mapping-add-custom/);
  assert.match(app, /data-add-source-custom-field/);
  assert.match(app, /createCustomSourceFieldMapping\(/);
  assert.match(app, /customColumns\.map\(\(\{ key \}\) => key\)/);
  assert.match(enrichment, /customFields\[field\] = normalized/);
  assert.match(enrichment, /target\.customFields\[key\] = value/);
  assert.match(app, /кандидат, не назначен/);
  assert.match(app, /const updateValidation = \(\) => \{\s*const problems = isSingle\s*\?/);
  assert.match(app, /batchMappingProblems\(role, draft/);
  assert.match(app, /<small class="mapping-reason">Причина:/);
  assert.match(app, /mappingRecommendationsWithoutReservedColumns\(report, Object\.values\(customMappings\)\)/);
  assert.match(app, /\$\("#mappingReviewForm"\)\.onsubmit = \(event\) =>/);
  assert.match(app, /state\.mappings\[role\] = allowedSourceMapping\(role, draft\);/);
  assert.match(app, /renderMapping\(role\);/);
  assert.match(app, /Ручной выбор запоминается для этой схемы заголовков/);
  assert.match(app, /dialog\.close\(\);/);
  assert.match(batch, /MAIN_IDENTITY_FIELDS\.some/);
  assert.match(batch, /reservationMac\).*reservationIp/);
  assert.match(batch, /new Set\(selected\)\.size !== selected\.length/);
  assert.match(css, /\.mapping-review-table/);
  assert.match(css, /\.mapping-validation\.error/);
});

test("manual source column mappings persist locally and restore only for matching headers", () => {
  const app = readFileSync("src/app.js", "utf8");
  const preferences = readFileSync("src/core/source-mapping-preferences.js", "utf8");
  assert.match(app, /database\.getSetting\("sourceMappingPreferences", \{\}\)/);
  assert.match(app, /restoreSourceMapping\(table\.headers, state\.sourceMappingPreferences\[role\], detected\)/);
  assert.match(app, /database\.setSetting\("sourceMappingPreferences", state\.sourceMappingPreferences\)/);
  assert.match(app, /persistSourceMappingPreference\(role\)\.catch\(showError\)/);
  assert.match(preferences, /preference\.headers\.length === normalized\.length/);
  assert.match(preferences, /MAX_SOURCE_MAPPING_PREFERENCES_PER_ROLE = 8/);
});

test("legacy workspace file summaries require local reselection and restore only bounded mappings", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const recovery = readFileSync("src/core/legacy-workspace-recovery.js", "utf8");
  assert.match(html, /id="legacyWorkspaceRestorePanel"/);
  assert.match(html, /id="legacyWorkspaceSourceSelect"/);
  assert.match(html, /id="legacyWorkspaceRestoreRoleSelect"/);
  assert.match(html, /id="legacyWorkspaceSourceInput" type="file"/);
  assert.match(app, /database\.getSetting\("legacyAppSetting:sourceFiles", \[\]\)/);
  assert.match(app, /restoreLegacyWorkspaceSource\(\$\("#legacyWorkspaceSourceSelect"\)\.value, event\.target\.files\[0\], \$\("#legacyWorkspaceRestoreRoleSelect"\)\.value\)/);
  assert.match(app, /\$\("#legacyWorkspaceSourceInput"\)\.closest\("label"\)\.addEventListener\("click"/);
  assert.match(app, /migration\.fileSources\.length[\s\S]*?records\.push\(\{ key: "legacyAppSetting:sourceFiles", value: restoredFileSources \}\)/);
  assert.match(app, /summary\?\.role === "additional" && \["main", "smartroom", "ddio"\]\.includes\(roleOverride\)/);
  assert.match(app, /restoreLegacyWorkspaceMapping\(summary, table\.headers, allowedFields, fallback\)/);
  assert.match(app, /state\.legacyWorkspaceSources = updatedSources;\s*renderLegacyWorkspaceSources\(\);/);
  assert.match(app, /readSourceTable\(file, \{ sheetName: summary\.sheet \}\)/);
  assert.match(app, /readTablePreview\(file, \{ maxRows: 100, sheetName \}\)/);
  assert.match(app, /escapeHtml\(file\.createdAt\)/);
  assert.match(app, /finishProgress\("Источник PyQt не восстановлен"\)/);
  assert.match(app, /Файл не восстановлен\. Подробности доступны в сообщении об ошибке\./);
  assert.ok(PORTABLE_MODULES.includes("src/core/legacy-workspace-recovery.js"));
  assert.match(recovery, /index >= headers\.length/);
  assert.match(recovery, /const allowed = new Set/);
});

test("historical address aggregation builds snapshot evidence only for the winning address", () => {
  const mapping = readFileSync("src/core/historical-mapping.js", "utf8");
  const accumulator = mapping.match(/export function createHistoricalAddressAccumulator\(\)\s*\{([\s\S]*?)\n\}\n\nexport function buildHistoricalAddressIndex/)?.[1] || "";
  assert.match(accumulator, /addresses\.get\(address\)\.set\(record\.snapshotId,\s*\{\s*snapshotId: record\.snapshotId,[\s\S]*?sampleMacs: record\.sampleMacs \|\| \[\]/);
  assert.doesNotMatch(accumulator, /\.set\(record\.snapshotId,\s*record\)/);
  assert.match(accumulator, /for \(const \[address, snapshots\] of addresses\)[\s\S]*?candidates\.push\(\{ address, snapshotCount: snapshots\.size, deviceCount \}\)/);
  assert.match(accumulator, /for \(const item of addresses\.get\(winner\.address\)\.values\(\)\)[\s\S]*?observations\.push\(/);
  assert.doesNotMatch(accumulator, /observations:\s*snapshots\.values|\[\.\.\.snapshots\.values\(\)\]/);
});

test("single-file analysis exposes the same review and apply flow as source imports", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const detector = readFileSync("src/data/importer.js", "utf8");
  const single = readFileSync("src/core/single-file-analysis.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /data-open-single-mapping-review/);
  assert.match(app, /openMappingReview\("single"\)/);
  assert.match(app, /const isSingle = role === "single"/);
  assert.match(app, /state\.singleFile\.mapping = \{ \.\.\.draft \}/);
  assert.match(app, /state\.singleFile\.mappingReviewed = true/);
  assert.match(app, /hasSingleFileMappingConflicts\(report\) && !state\.singleFile\.mappingReviewed/);
  assert.match(app, /Перед анализом откройте проверку вариантов и примените сопоставление/);
  assert.match(app, /async function enrichStandaloneDevices\(devices, signal, \{ progressStart = 55, progressEnd = 90, readOnly = false \} = \{\}\)/);
  const standaloneEnrichment = app.match(/async function enrichStandaloneDevices\(devices, signal, \{ progressStart = 55, progressEnd = 90, readOnly = false \} = \{\}\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(standaloneEnrichment, /loadHistoricalAddressIndex: async \(ips\)[\s\S]*?retainHistoricalAddressIndex: false/);
  assert.match(app, /const enriched = await enrichStandaloneDevices\(result\.devices, controller\.signal, \{ progressStart: 30, progressEnd: 75 \}\)/);
  assert.match(app, /enrichStandaloneDevices\(stagedDeviceStore, controller\.signal, \{ progressStart: 40, progressEnd: 58 \}\)/);
  assert.match(app, /Object\.assign\(result\.summary, countSingleFileDeviceFields\(result\.devices\)\)/);
  assert.doesNotMatch(app, /result\.summary\.with(?:Manufacturer|Model|Address|Room|SwitchIp) = result\.devices\.filter/);
  const legacyAnalysis = app.match(/async function analyzeLegacyTaskFile\(file\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(legacyAnalysis, /else if \(\(Array\.isArray\(table\.rows\) && table\.rows\.length\) \|\| table\.rowsConsumed\)[\s\S]*?consumeStoredTableRows\(table, \{ batchSize: 500 \}\)[\s\S]*?analyzeSingleFileBatchesIntoStore\(table\.headers, batches/);
  assert.match(legacyAnalysis, /Object\.assign\(result\.summary, countSingleFileDeviceFields\(result\.devices\)\)/);
  assert.match(legacyAnalysis, /analyzeSingleFileBatchesIntoStore\([\s\S]*?deviceStore: stagedDeviceStore/);
  assert.match(legacyAnalysis, /sha256File\(file,\s*\{[\s\S]*?onProgress:/);
  assert.match(legacyAnalysis, /progressStart: 35, progressEnd: 65/);
  assert.match(legacyAnalysis, /onProgress: \(done\) => progress\(65 \+/);
  assert.match(legacyAnalysis, /onProgress: \(done\) => progress\(73 \+/);
  assert.match(legacyAnalysis, /saveSingleAnalysis\(\{[\s\S]*?deviceStore: stagedDeviceStore\?\.count \? stagedDeviceStore : null/);
  assert.match(legacyAnalysis, /onProgress: \(\{ completed, total, phase \}\) => progress\(81 \+/);
  assert.ok(legacyAnalysis.indexOf("database.saveSingleAnalysis(") < legacyAnalysis.indexOf("database.saveFinal("), "save staged analysis before Final consumes its page store");
  assert.match(legacyAnalysis, /progress\(88 \+ \(totalDevices \?/);
  assert.match(legacyAnalysis, /stagedDeviceQueryId: stagedDeviceStore\.queryId[\s\S]*?historyPlanId: stagedComparison\.historyPlanId/);
  assert.match(legacyAnalysis, /prepareStagedInventoryComparison\(stagedDeviceStore, createdAt/);
  assert.match(legacyAnalysis, /attachSingleAnalysisSnapshot\(savedAnalysis\.id, finalSnapshotId\)/);
  assert.match(legacyAnalysis, /clearAnalyticsAggregateQuery\(stagedDeviceStore\.queryId\)/);
  assert.match(legacyAnalysis, /result\.devices = previewDevices/);
  assert.match(legacyAnalysis, /progress\(100, `Завершён анализ/);
  assert.doesNotMatch(legacyAnalysis, /result\.devices\.filter\(\(device\) => text\(device\[field\]\)\)/);
  assert.match(app, /const chunks = result\.singleAnalysisId[\s\S]*?singleFileDevicesCsvChunks\(result\.devices\)/);
  assert.match(single, /appendSourceRow\(match\.match, rowNumber\)/);
  assert.match(single, /tailRun < 8 \|\| \(tailRun & \(tailRun - 1\)\) !== 0/);
  assert.match(single, /ranges\.length \* 2 >= rows\.length/);
  assert.match(single, /ranges\.length \* 2 >= device\.sourceRowCount/);
  assert.match(app, /singleAnalysisDevices\(analysisId\)[\s\S]*?singleFileDeviceJson\(device\)/);
  assert.match(app, /currentSingleAnalysisDevices\(result\)[\s\S]*?singleFileDeviceJson\(device\)[\s\S]*?streamJsonArray\(devices\)/);
  assert.match(app, /preview: Array\.isArray\(result\?\.preview\) \? result\.preview\.map\(singleFileDeviceJson\)/);
  assert.match(app, /readableTextStreamFromIterable\(chunks\)/);
  assert.match(app, /writeReadableStreamToWritable\([\s\S]*?readableTextStreamFromIterable\(chunks\)/);
  assert.doesNotMatch(app, /singleFileDevicesCsv\(state\.singleFile\.result\.devices\)/);
  assert.match(app, /async function compareInventoryObservationFromDatabase\(devices, timestamp\)[\s\S]*?database\.inventoryCandidatesForDevices\(devices,\s*\{\s*batchSize: 250,[\s\S]*?onPage: \(candidates\) => comparator\.acceptCandidates\(candidates\)/);
  assert.match(legacyAnalysis, /const comparison = stagedDeviceStore\?\.count \? null : await compareInventoryObservationFromDatabase\(result\.devices, createdAt\)/);
  assert.match(app, /const finalSnapshot = await database\.saveFinal\(/);
  assert.match(app, /activate: false,\s*updateInventory: true/);
  assert.match(app, /database\.attachSingleAnalysisSnapshot\(savedAnalysis\.id, finalSnapshot\.id\)/);
  assert.match(html, /Анализ сохраняется в отдельной истории и снимке; активный снимок объединения не переключается, а найденные устройства обновляют Inventory/);
  assert.doesNotMatch(html, /Этот анализ не создаёт снимок объединения и не меняет базу/);
  assert.match(app, /Выберите внутренний ID, Device ID, серийный номер или MAC/);
  assert.match(detector, /role === "single"/);
  assert.match(single, /detectMapping\(headers, rows, "single"\)/);
  assert.match(single, /MAX_DIAGNOSTIC_SAMPLES = 1_000/);
  assert.match(single, /invalid: diagnostics\.invalidTotal/);
  assert.match(database, /invalid: Number\(diagnostics\.invalidTotal \?\? diagnostics\.invalid\?\.length/);
  assert.match(database, /invalidTruncated: Math\.max\(0, Number\(metadata\.diagnosticCounts\.invalid/);
});

test("Main and SmartRoom mapping controls include every non-DDIO device attribute", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  assert.match(app, /main: \["id", "deviceId", "serial", "mac", "mac2"[\s\S]*"manufacturer", "model", "deviceType", "deviceName", "smartroomId", "businessUnit", "city", "site", "floor", "room", "address", "physicalAddress", "locationPath"\]/);
  assert.match(app, /smartroom: \["id", "deviceId", "serial", "mac", "mac2"[\s\S]*"switchPort"[\s\S]*"locationPath"\]/);
  assert.match(importer, /const allowed = role === "ddio"[\s\S]*Object\.keys\(FIELD_LABELS\)\.filter\(\(field\) => !field\.startsWith\("reservation"\) && !field\.startsWith\("lease"\) && field !== "possibleIps"\)/);
});

test("analytics refresh retains a complete in-memory dashboard until its replacement succeeds", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /const fallbackAnalytics = usableAnalyticsFallback\(state\.analytics\)/);
  assert.match(app, /analytics\.fallbackAnalytics = fallbackAnalytics/);
  assert.match(app, /showAnalyticsFallback\(error, analytics\.fallbackAnalytics\)/);
  assert.match(app, /Обновление не удалось\. Показан последний успешно рассчитанный полный Dashboard/);
  assert.match(app, /refreshAnalyticsButton.*renderAnalytics\(true\)\.catch\(\(error\) => showAnalyticsFallback\(error, state\.analytics\)\)/);
  assert.ok(app.includes('$("#applyComparisonButton").addEventListener("click"'));
  assert.ok(app.includes('comparisonMode: "snapshots"'));
  assert.ok(app.includes('$("#applyDashboardPeriodButton").addEventListener("click"'));
  assert.ok(app.includes('comparisonMode: "period"'));
  assert.ok(app.includes('resolveDashboardSnapshotPair(metadata,'));
});

test("full check runs every Node test file and the Python optional-host integration suite", () => {
  const runner = readFileSync("scripts/check.mjs", "utf8");
  const pythonRunner = readFileSync("scripts/run-python-tests.mjs", "utf8");
  assert.match(runner, /readdirSync\("tests"\)\.filter\(\(name\) => name\.endsWith\("\.test\.js"\)\)/);
  assert.match(runner, /\["--test", \.\.\.readdirSync\("tests"\)/);
  assert.match(runner, /Python optional-host integration tests/);
  assert.match(pythonRunner, /\.codex-release-venv[\s\S]*Scripts[\s\S]*python\.exe/);
  assert.match(pythonRunner, /process\.env\.PYTHON\s*\?\s*\[\[process\.env\.PYTHON, \[\]\]\]/);
  assert.match(pythonRunner, /Python 3\.10\+ is required/);
  assert.match(pythonRunner, /-m", "unittest", "discover", "-s", "tests", "-p", "test_\*\.py/);
});

test("local notification journal is removed while opt-in external notification settings remain", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.doesNotMatch(html, /localNotification|Локальные уведомления|local-notification/);
  assert.match(html, /Внешние уведомления/);
  assert.doesNotMatch(app, /localNotification|recordLocalNotification|renderLocalNotificationLog/);
  assert.match(app, /async function sendAnalysisNotification\(/);
  assert.match(app, /deliverAnalysisNotification\(/);
  assert.match(html, /notificationEmailEnabled/);
  assert.match(html, /notificationTelegramEnabled/);
  assert.match(html, /notificationSlackEnabled/);
});

test("the application opens one shared current IndexedDB version without a legacy v4 fallback", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const diagnostics = readFileSync("src/core/diagnostics.js", "utf8");
  assert.match(database, /const DB_VERSION = 34;/);
  assert.match(database, /createIndex\("by_alternate_mac_normalized", "alternateMacKeys", \{ unique: false, multiEntry: true \}\)/);
  assert.match(database, /if \(event\.oldVersion < 29\)[\s\S]*?setInventoryAlternateMacKeys\(/);
  assert.match(database, /createIndex\("by_identity_lookup", "identityLookupKeys", \{ unique: false, multiEntry: true \}\)/);
  assert.match(database, /indexedDB\.open\(this\.name, DB_VERSION\)/);
  assert.equal((database.match(/indexedDB\.open\(/g) || []).length, 1);
  assert.match(app, /import \{ Database, database as workspaceDatabase, databaseNameFromSearch \} from "\.\/data\/database\.js"/);
  assert.match(diagnostics, /runBrowserDiagnostics\(\{ database,/);
  assert.doesNotMatch(app, /indexedDB\.open\([^,]+,\s*4\)/);
});

test("MAC chronology uses the migrated compound history index and preserves alternate-MAC events", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(database, /createIndex\("by_mac_timestamp", \["macKey", "timestamp"\]/);
  assert.match(database, /async forEachMacHistoryPage\(mac/);
  assert.match(database, /forEachMacHistoryPage\(mac/);
  assert.match(database, /index\("by_alternate_mac_normalized"\)/);
  assert.match(database, /macKey: normalizeMac\(item\.mac\)/);
  assert.match(app, /database\.forEachMacHistoryPage\(mac/);
});

test("imported legacy history has a searchable UI bound to the indexed database APIs", () => {
  const html = readFileSync("index.html", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="legacyObservationFilters"/);
  assert.match(html, /<option value="app_logs">Журнал приложения<\/option>/);
  assert.match(html, /id="legacyObservationResults"/);
  assert.match(html, /id="deleteLegacyObservationsButton"/);
  assert.match(html, /id="deleteFilteredLegacyObservationsButton"/);
  assert.match(html, /id="showImportedApiCacheButton"/);
  assert.match(html, /Включённые расписания с доступными файлами очереди автоматически восстанавливаются/);
  assert.match(html, /<option value="scheduled_tasks">Scheduled tasks<\/option>/);
  assert.match(html, /<option value="task_file_queue">Task file queue<\/option>/);
  assert.match(html, /<option value="daily_stats">Daily statistics<\/option>/);
  assert.match(html, /id="refreshLegacyDailyStatisticsButton"/);
  assert.match(html, /id="legacyDailyStatisticsChart"/);
  assert.match(app, /database\.legacyObservationPage\(\{ kind: "daily_stats", cursor, limit: 100 \}\)/);
  assert.match(app, /createLegacyDailyStatisticsAccumulator\(\{ fromDate: from, throughDate: through \}\)/);
  assert.match(app, /accumulator\.add\(row\)/);
  assert.match(app, /const rows = accumulator\.finish\(\)/);
  assert.doesNotMatch(app.match(/async function renderImportedDailyStatistics\(\) \{([\s\S]*?)\n\}/)?.[1] || "", /observations\.push/);
  assert.match(app, /drawLegacyDailyStatistics\(canvas, rows\)/);
  assert.match(database, /"daily_stats"/);
  const renderer = readFileSync("src/ui/render.js", "utf8");
  const queue = readFileSync("src/core/legacy-task-queue.js", "utf8");
  assert.match(database, /legacyObservationSearchPage\(filters = \{\}/);
  assert.match(database, /deleteLegacyObservations\(ids = \[\]\)/);
  assert.match(database, /deleteLegacyObservationsByFilters\(filters = \{\}\)/);
  assert.match(database, /uniqueMacs: 0, vendors: 0, models: 0, rooms: 0, sources: 0/);
  assert.match(database, /createIndex\("by_observed_id", \["observedAt", "id"\]/);
  assert.match(app, /database\.legacyObservationSearchPage\(filters, \{ cursor, limit: 100 \}\)/);
  assert.match(app, /form\.elements\.namedItem\("source"\)\.value = "SQLite API cache"/);
  assert.match(app, /showImportedApiCacheButton.*showImportedApiCache\(\)\.catch\(showError\)/);
  assert.match(app, /loadPage: \(taskId, options\) => database\.legacyTaskQueuePage\(taskId, options\)/);
  assert.match(app, /analyzeLegacyTaskFile\(file\)/);
  assert.match(app, /runLegacyTaskQueue\(String\(task\.payload\.id \|\| id\)/);
  assert.match(app, /updateLegacyScheduledTaskRun\(id, lastRunAt, nextRunAt\)/);
  assert.match(app, /readLegacyTaskQueueFileFromSQLite\(source, queued/);
  const legacyQueueBlob = app.match(/async function legacyTaskQueueBlob\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(legacyQueueBlob, /if \(local\) \{\s*assertSourceFileCapacity\(local\.blob\);\s*assertBrowserHeapCapacity\(local\.blob\.size \* 2\);/);
  assert.match(legacyQueueBlob, /createBoundedBase64FileView\(queued\.contentBase64[\s\S]*?new globalThis\.Response\(file\.slice\(0, file\.size\)\.stream\(\)[\s\S]*?\.blob\(\)/);
  assert.doesNotMatch(app, /function legacyTaskFileBlob\(/);
  const retainedQueueRunner = app.match(/const retainedBase64 = queued\.contentAvailable[\s\S]*?const result = await analyzeLegacyTaskFile\(file\);/)?.[0] || "";
  assert.match(retainedQueueRunner, /createBoundedBase64FileView\(queued\.contentBase64/);
  assert.doesNotMatch(retainedQueueRunner, /assertBrowserHeapCapacity\(Math\.ceil\(queued\.contentBase64Chars/);
  assert.match(app, /legacySqliteSourceForTask\(taskId\)/);
  assert.match(database, /legacySqliteSourceForTask\(taskId\)/);
  assert.match(app, /sqliteSource && item\.payload\?\.contentRetainedInSourceDatabase/);
  assert.match(app, /await restoreLegacyTaskSchedulers\(\)/);
  assert.match(app, /const firstRunAt = Number\.isFinite\(parsedNext\) \? new Date\(parsedNext\) : new Date\(\)/);
  assert.match(app, /активных legacy-расписаний: \$\{restored\} \(работают, пока страница открыта\)/);
  assert.match(app, /updateItem: \(itemId, patch\) => \{\s*if \(!isEngineerActive\(\)\) throw[^}]*database\.updateLegacyTaskQueueFile\(itemId, patch\)/);
  assert.match(queue, /status: "done"/);
  assert.match(renderer, /data-run-legacy-task=/);
});

test("saving a new Final counts unchanged devices without retaining pairwise row copies", () => {
  const app = readFileSync("src/app.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const historyPlan = readFileSync("src/core/history-plan.js", "utf8");
  const build = readFileSync("scripts/build-config.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /database\.buildPreviousFinalIdentityIndex\(activeSnapshotId, currentDevices(?:, "", \{ readOnly \})?\)/);
  assert.match(app, /finalHistoryComparisonDetails\(result\.diagnostics\.historyComparison\)/);
  const executeEnrichment = app.slice(app.indexOf("async function executeEnrichment("), app.indexOf("\nfunction recordOperationDuration", app.indexOf("async function executeEnrichment(")));
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const resultReady = executeEnrichment.indexOf("const result = await enrich(");
  const planStage = executeEnrichment.indexOf("historyPlan = await stageFinalHistoryPlan({");
  assert.ok(resultReady >= 0 && resultReady < planStage, "resolve History with indexed candidates and stage its event plan before the atomic Final write");
  assert.match(enrichment, /if \(typeof loadPreviousIdentityIndex === "function"\) \{[\s\S]*?forEachDevicePage\(devices, async \(rows\)[\s\S]*?loadPreviousIdentityIndex\(rows\)/);
  assert.ok(enrichment.includes("if (ownsPreviousIndex) previousIndex.tokens.clear();"), "release only internally built Previous Final tokens");
  assert.match(app, /if \(!table\?\.rowsConsumed && Array\.isArray\(table\?\.rows\) && table\.rows\.length\) return consumeStoredTableRows\(table, \{ batchSize: 500 \}\)/);
  assert.match(app, /if \(table\?\.rowCount === 0 \|\| !file\) return \[\];\s*return readTableRowBatches\(file,/);
  assert.match(app, /import \{ consumeStoredTableRows,[^\n]+from "\.\/data\/importer\.js"/);
  const finalSave = executeEnrichment.indexOf("await database.saveFinal({");
  const stageResultDevices = executeEnrichment.indexOf("database.appendFinalDeviceStageChunk(stagedDeviceQueryId, devices");
  const switchHistoryScan = executeEnrichment.indexOf("compareSwitchIpHistoryInBatches(");
  assert.ok(enrichment.includes("if (!currentDeviceCount) {\n    throw new Error(\"В основном файле нет устройств с сильным идентификатором"), "a Main file with no valid strong identities must fail validation");
  assert.ok(resultReady < finalSave, "Main validation must finish before the atomic Final write can start");
  assert.ok(stageResultDevices >= 0 && stageResultDevices < resultReady && resultReady < switchHistoryScan && switchHistoryScan < planStage && planStage < finalSave, "stage bounded device pages during enrichment before switch-IP scan, History comparison and atomic Final save");
  assert.match(executeEnrichment, /const deviceStore = \{[\s\S]*?appendFinalDeviceStageChunk\(stagedDeviceQueryId, devices, \{ offset, total, identityEntries \}\)[\s\S]*?replaceFinalDeviceStagePage/);
  assert.match(executeEnrichment, /deviceStore,\s*signal: state\.controller\?\.signal/);
  assert.match(executeEnrichment, /if \(result\.deviceStore !== deviceStore\) \{[\s\S]*?result\.devices\.length = 0;/);
  assert.match(enrichment, /currentDeviceCount = devices\.length;[\s\S]*?deviceStore\.appendPage\(page, \{ offset, total: currentDeviceCount \}\)[\s\S]*?devices = deviceStore/);
  assert.match(executeEnrichment, /compareSwitchIpHistoryInBatches\(\s*\[\],[\s\S]*?deviceCount: finalDeviceCount,[\s\S]*?loadDevicePage: \(offset, limit\) => database\.finalDeviceStagePage/);
  assert.match(executeEnrichment, /deviceCount: finalDeviceCount,\s*loadDevicePage: \(offset, limit\) => database\.finalDeviceStagePage/);
  assert.match(executeEnrichment, /historyPlanId: historyPlan\.queryId,\s*historyPlanEventCount: historyPlan\.eventCount,/);
  assert.match(executeEnrichment, /finally \{\s*if \(historyPlan\?\.queryId\) await database\.clearAnalyticsAggregateQuery\(historyPlan\.queryId\)[\s\S]*?await database\.clearAnalyticsAggregateQuery\(stagedDeviceQueryId\)/);
  assert.match(executeEnrichment, /if \(!metadata\.reused\) recordOperationDuration\("enrichment", metadata\.processingTimeMs\);\s*result\.diagnostics\.historyComparison = metadata\.diagnostics\?\.historyComparison \|\| null;/);
  assert.match(executeEnrichment, /let presentation = null;[\s\S]*?createHistoricalAddressDeviceSummaryAccumulator\(\)[\s\S]*?createAppliedSmartroomMappingSummaryAccumulator\(\)/);
  assert.match(executeEnrichment, /onDevicePage: \(page\) => \{\s*historicalAddressSummary\.add\(page\);\s*appliedSmartroomSummary\.add\(page\);\s*\}/);
  assert.match(executeEnrichment, /historicalAddressSummary: historicalAddressSummary\.finish\(\),\s*appliedSmartroomSummary: appliedSmartroomSummary\.finish\(\)/);
  assert.match(executeEnrichment, /if \(!includeSwitchIpReport\) \{\s*result\.historicalAddressIndex = null;\s*result\.historicalRoomIndex = null;\s*result\.importedSmartroomRoomIndex = null;/);
  assert.match(app, /const \{ historicalAddressSummary, appliedSmartroomSummary \} = result\.presentation/);
  assert.match(executeEnrichment, /stagedDeviceQueryId,\s*stagedDeviceCount: finalDeviceCount,[\s\S]*?historyPlanId: historyPlan\.queryId,\s*historyPlanEventCount: historyPlan\.eventCount/);
  assert.match(app, /clearExpiredAnalyticsAggregateQueries\("final-device-stage:", Date\.now\(\) - 60 \* 60 \* 1000\)/);
  assert.match(historyPlan, /createFinalHistoryComparisonStream\(previousIdentityIndex\.devices, timestamp, \{ previousIdentityIndex \}\)/);
  assert.match(build, /"src\/core\/history-plan\.js"/);
  assert.match(executeEnrichment, /return \{ \.\.\.result, presentation, metadata, historicalSwitchChangeQueryId, historicalSwitchChangeTotal \};/);
  assert.match(comparison, /const matchedPrevious = new Uint8Array\(previous\.length\)/);
  assert.match(comparison, /export function createFinalHistoryComparisonStream\(previous = \[\]/);
  assert.match(comparison, /const item = \{ after, candidates, reason: "conflicting-strong-identifiers" \};\s*if \(includeDiagnosticRows\) ambiguous\.push\(item\);\s*onAmbiguous\?\.\(item\)/);
  assert.match(comparison, /const absentPositionMask = includeAbsentPositionMask \? matchedPrevious : null/);
  assert.match(comparison, /const absentPositionMask = includeAbsentPositionMask \? matched : null/);
  assert.doesNotMatch(comparison, /includeAbsentPositionMask \? new Uint8Array\((?:previous|baselineDevices)\.length\)/);
  assert.match(comparison, /absentPositionMask\[position\] = absentPositionMask\[position\] === 2 \? 1 : 0/);
  assert.match(database, /comparisonEvents\(addEvent\)/);
  assert.match(database, /metadata\.diagnostics\.historyComparison = serializable\(result\);\s*tx\.objectStore\("snapshots"\)\.put\(metadata\)/);
  assert.match(database, /async appendFinalHistoryPlanEvents\(queryId, events = \[\]/);
  assert.match(database, /if \(historyPlanId\) \{[\s\S]*?planStore\.openCursor\(range\)[\s\S]*?cursor\.delete\(\)/);
  assert.match(database, /history\.add\(\{ \.\.\.event, snapshotId: id \}\)/);
  const saveFinalDatabase = database.slice(database.indexOf("async saveFinal("), database.indexOf("async saveOriginalFiles(", database.indexOf("async saveFinal(")));
  assert.ok(saveFinalDatabase.indexOf("comparisonStream.process(sourceChunk, addStreamHistoryEvent)") < saveFinalDatabase.indexOf("chunkStore.put({ snapshotId: id, index: chunkIndex, devices: cleanChunk })"), "compare current chunks before releasing them in the same transaction");
  assert.ok(saveFinalDatabase.indexOf("comparisonStream.finish(addStreamHistoryEvent)") > saveFinalDatabase.indexOf("for (let position = 0; position < initialChunkCount; position += 1)"), "compare absences after every current chunk has been visited");
});

test("Previous Final enrichment hydrates only indexed identity candidates", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const identity = readFileSync("src/core/identity.js", "utf8");
  assert.doesNotMatch(app, /loadCompactSnapshot\(/);
  assert.equal((app.match(/database\.buildPreviousFinalIdentityIndex\(activeSnapshotId, currentDevices(?:, "", \{ readOnly \})?\)/g) || []).length, 2);
  assert.match(database, /async buildPreviousFinalIdentityIndex\(snapshotId, currentDevices = \[\], expectedSignature = "", \{ readOnly = false \} = \{\}\)/);
  assert.match(database, /async assertSnapshotSignature\(snapshotId, expectedSignature\)/);
  assert.match(database, /indexed\.forEachCandidate\(\(_device, position\) =>/);
  assert.match(database, /compactPreviousFinalDevice\(device\)/);
  assert.match(identity, /forEachCandidate/);
});

test("unchanged room filter views reuse their cascade by catalogue and selection signature", () => {
  const app = readFileSync("src/app.js", "utf8");
  const filters = readFileSync("src/core/room-filters.js", "utf8");
  assert.match(filters, /export function roomFilterSignature\(revision, filters = \{\}\)/);
  assert.match(filters, /export function roomFilterCascadeOptions\(devices = \[\], filters = \{\}, fields = ROOM_FILTER_FIELDS\)/);
  assert.match(app, /if \(!changed && state\.roomFilterCascadeSignature === initialSignature\) return/);
  assert.match(app, /state\.roomFilterCascadeSignature = roomFilterSignature\(state\.roomCatalogRevision, values\)/);
  assert.match(app, /const cascadeOptions = roomFilterCascadeOptions\(roomDevices\(\), initialValues, order\)/);
  assert.match(app, /const ancestorsChanged = ancestors\.some\(\(ancestor\) => values\[ancestor\] !== initialValues\[ancestor\]\)[\s\S]*?ancestorsChanged\s*\?\s*roomFilterOptions/);
  assert.match(app, /roomFilterOptions\(roomDevices\(\), field, values, ancestors\)/);
  assert.doesNotMatch(app, /roomDevices\(\)\.filter\(\(device\) => matchesRoomFilters/);
  assert.match(app, /cachedRoomCatalogLoad\(state, async \(\) =>/);
  assert.match(app, /if \(!publishRoomCatalogForRevision\(state, revision, catalog\)\) return/);
  assert.match(app, /if \(revision !== state\.roomCatalogRevision\) return;\s*cascadeRoomFilters\(\)/);
  assert.match(app, /state\.roomFilterCascadeSignature = ""/);
});

test("complete performance statistics are bundled and exposed with a bounded preview in the Data view", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const build = readFileSync("scripts/build-config.js", "utf8");
  assert.match(build, /src\/core\/performance-statistics\.js/);
  assert.match(database, /visitSettingPrefix\(db, PERFORMANCE_METRIC_PREFIX/);
  assert.match(database, /visitSettingPrefix\(db, LEGACY_PERFORMANCE_METRIC_PREFIX/);
  assert.match(database, /new PerformanceStatisticsAccumulator\(options\)/);
  assert.match(database, /performanceStatistics\(options = \{\}\)/);
  assert.match(app, /recordOperationDuration\("enrichment", metadata\.processingTimeMs\)/);
  assert.match(app, /csv: \{ filename: "final\.csv"[\s\S]*operation: "export_csv"/);
  assert.match(app, /recordOperationDuration\(definition\.operation/);
  assert.match(app, /renderPerformanceMetrics\(\)/);
  assert.match(html, /id="performanceMetricsTable"/);
  assert.doesNotMatch(html, /Журнал ограничен последними 500 операциями/);
});

test("application errors persist only safe event categories in a capped local journal", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const build = readFileSync("scripts/build-config.js", "utf8");
  assert.match(build, /src\/core\/application-log\.js/);
  assert.match(app, /recordApplicationLog\("ui_error", errorName\)/);
  assert.doesNotMatch(app, /console\.error\(error\)/);
  assert.match(app, /renderApplicationLog\(\)/);
  assert.match(database, /appendApplicationLog\(current, entry\)/);
  assert.match(database, /applicationLog\(\)/);
  assert.match(html, /id="applicationLogEntries"/);
  assert.match(html, /последние 100 записей/);
});

test("Inventory column manager persists local preferences and optimizes from a full cursor scan", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="inventoryColumnManagerDialog"/);
  assert.match(html, /id="optimizeInventoryColumnsButton"/);
  assert.match(app, /database\.getSetting\("inventoryColumnConfig", null\)/);
  assert.match(app, /inventoryColumnConfigFromLegacyPreferences\(legacy\)/);
  assert.match(app, /legacyColumnPreferences:\$\{viewName\}/);
  assert.match(app, /database\.setSetting\("inventoryColumnConfig", state\.inventoryColumnConfig\)/);
  assert.match(app, /optimizeInventoryColumnWidths\(state\.inventoryColumnConfig, \(visit\) => database\.forEachInventory\(visit\)\)/);
  assert.match(app, /visibleInventoryColumns\(state\.inventoryColumnConfig\)/);
  assert.match(html, /id="inventoryCustomColumnForm"/);
  assert.match(app, /removeCustomInventoryColumn\(state\.inventoryColumnConfig, removeButton\.dataset\.columnRemove\)/);
  assert.match(app, /data-column-remove=.*Удалить пользовательский столбец/);
  assert.match(app, /Пользовательский столбец удалён\. Сохранённые значения в данных устройства остаются без изменений\./);
  assert.match(app, /database\.updateInventoryCustomField\(deviceId, fieldKey, value\)/);
  assert.match(app, /columns: visibleInventoryColumns\(state\.inventoryColumnConfig\)/);
  assert.match(html, /XLSX-экспорт всех устройств каталога с выбранными столбцами из менеджера таблицы/);
  assert.match(app, /const rowNumber = \(result\.page - 1\) \* state\.pageSize \+ rowIndex \+ 1/);
  assert.match(app, /inventoryCellText\(device, key, rowNumber\)/);
});

test("Inventory result pages expose the full reference page-size choices up to 1000 rows", () => {
  const html = readFileSync("index.html", "utf8");
  const options = html.match(/<select id="pageSizeSelect"[^>]*>([\s\S]*?)<\/select>/)?.[1] || "";
  const sizes = [...options.matchAll(/<option(?:\s+value="(\d+)")?[^>]*>(\d+)<\/option>/g)]
    .map(([, value, label]) => Number(value || label));
  assert.deepEqual(sizes, [50, 100, 250, 500, 1000]);
});

test("Final comparison selectors update before expensive Inventory and MAC refreshes", () => {
  const app = readFileSync("src/app.js", "utf8");
  const refresh = app.slice(app.indexOf("async function refreshDatabaseState("), app.indexOf("\nasync function renderLocalArchiveList("));
  assert.match(refresh, /state\.snapshotMetadata = await database\.listSnapshots\([\s\S]*?await refreshAnalyticsSnapshotScope\(\);[\s\S]*?if \(\$\("\.nav-button\.active"\)\?\.dataset\.view === "analytics"\) \{\s*renderAnalytics\(false\)\.catch\(showError\);\s*\}[\s\S]*?await renderDeviceTable\(\);\s*if \(startup\) return;\s*await renderMacOptions\(\)/);
  assert.match(app, /async function refreshAnalyticsSnapshotScope\([\s\S]*?renderSnapshotSelectors\(\);\s*return true;/);
  assert.match(refresh, /state\.snapshotTimeCache\.clear\(\)/);
  assert.doesNotMatch(refresh, /new Map\(state\.snapshotMetadata\.map/);
  assert.match(app, /snapshotTimeCache: createSnapshotTimeCache\(\(ids\) => database\.snapshotCreatedAtByIds\(ids\)\)/);
  assert.match(app, /state\.snapshotTimeCache\.resolve\(page\.rows\)/);
  const snapshotTimeCache = readFileSync("src/core/snapshot-time-cache.js", "utf8");
  assert.match(snapshotTimeCache, /maxEntries = 256/);
  assert.match(snapshotTimeCache, /new Set\(\)/);
  assert.match(snapshotTimeCache, /while \(cache\.size > limit\)/);
});

test("engineering mode uses a stored Web Crypto credential, TTL, and user view gate", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const auth = readFileSync("src/core/engineering-session.js", "utf8");
  assert.match(html, /id="engineeringModeButton"/);
  assert.match(html, /id="engineeringModeDialog"/);
  assert.match(app, /database\.setSetting\("engineeringCredential"/);
  assert.match(app, /verifyEngineerCredential\(password, state\.engineeringCredential\)/);
  const login = app.match(/async function submitEngineeringLogin\(event\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(login, /const credential = await createEngineerCredential\(password\);\s*await database\.setSetting\("engineeringCredential", credential\);\s*state\.engineeringCredential = credential;/);
  assert.match(login, /finally \{\s*\$\("#engineeringPassword"\)\.value = "";\s*\$\("#engineeringPasswordConfirm"\)\.value = "";\s*submit\.disabled = false;/);
  assert.match(app, /canAccessView\(name, isEngineerActive\(\)\)/);
  const engineeringAccess = readFileSync("src/ui/engineering-access.js", "utf8");
  const roleActionGate = app.match(/document\.addEventListener\("click", \(event\) => \{([\s\S]*?)\n  \}, true\);/)?.[1] || "";
  for (const selector of ["[data-delete-device-history]", "[data-delete-local-archive]", "[data-delete-ip-mapping]", "[data-delete-mac5]", "[data-run-legacy-task]", "[data-toggle-legacy-task]", "[data-add-legacy-task-files]", "[data-download-legacy-task-file]", "#deleteHistoryEventsButton", "#deleteFilteredHistoryEventsButton", "#deleteLegacyObservationsButton", "#deleteFilteredLegacyObservationsButton", "#legacyTaskQueueFilePicker", "#analyticsSettingsButton"]) {
    assert.ok(engineeringAccess.includes(selector), `access policy blocks ${selector}`);
  }
  assert.match(roleActionGate, /guardEngineeringClick\(event, \{/);
  assert.match(roleActionGate, /expireSession: expireEngineeringSessionIfNeeded/);
  assert.match(engineeringAccess, /targetMatchesAny\(target, \["\[data-error-dismiss\]"\]\)\) return false/);
  const restrictedFormEvents = app.match(/for \(const eventName of \["change", "input", "submit"\]\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.match(restrictedFormEvents, /isEngineeringOnlyInputTarget\(event\.target\)/);
  const endSession = app.match(/function endEngineeringSession\([\s\S]*?\n\}/)?.[0] || "";
  const renderMode = app.match(/function renderEngineeringMode\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  for (const selector of ["#deleteHistoryEventsButton", "#deleteFilteredHistoryEventsButton", "#deleteLegacyObservationsButton", "#deleteFilteredLegacyObservationsButton"]) assert.ok(renderMode.includes(selector));
  assert.match(renderMode, /button\.hidden = !engineer/);
  assert.match(renderMode, /state\.renderedEngineerMode !== engineer[\s\S]*?historyLogContent\([\s\S]*?engineer[\s\S]*?legacyObservationLogContent\([\s\S]*?engineer/);
  assert.match(renderMode, /if \(!engineer\) \{\s*state\.historyLog\.selectedIds\.clear\(\);\s*state\.legacyObservationLog\.selectedIds\.clear\(\);/);
  assert.match(renderMode, /historyPage\.total[\s\S]*?отмечено 0[\s\S]*?deleteHistoryEventsButton"\)\.disabled = true/);
  assert.match(app, /historyLogContent\(page\.rows, state\.historyLog\.columns, state\.historyLog\.selectedIds, state\.historyLog\.columnWidths, isEngineerActive\(\)\)/);
  const legacyLogLoader = app.match(/async function loadLegacyObservationLog\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(legacyLogLoader, /legacyObservationLogContent\([^\n]*isEngineerActive\(\)/);
  assert.match(endSession, /loadLegacyObservationLog\(/);
  assert.match(login, /if \(!\$\("#historyView"\)\.hidden[\s\S]*?loadLegacyObservationLog\(/);
  assert.match(endSession, /legacyTaskSchedulers\.values\(\)[\s\S]*?scheduler\.stop\(\{ notify: false \}\)[\s\S]*?legacyTaskSchedulers\.clear\(\)/);
  const restoreSchedulers = app.match(/async function restoreLegacyTaskSchedulers\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(restoreSchedulers, /if \(!isEngineerActive\(\)\) \{[\s\S]*?legacyTaskSchedulers\.clear\(\)[\s\S]*?return 0/);
  const legacyRun = app.match(/async function runLegacyScheduledTask\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(legacyRun, /if \(!isEngineerActive\(\)\) throw/);
  assert.match(legacyRun, /processItem: async \(item\) => \{\s*if \(!isEngineerActive\(\)\) throw/);
  assert.match(app, /import \{ createBoundedBase64FileView \} from "\.\/data\/base64-file\.js"/);
  assert.match(legacyRun, /const retainedBase64 = queued\.contentAvailable && typeof queued\.contentBase64 === "string";[\s\S]*?const restored = retainedBase64 \? null : await legacyTaskQueueBlob\([\s\S]*?if \(retainedBase64\) \{[\s\S]*?createBoundedBase64FileView\(queued\.contentBase64/);
  assert.match(legacyRun, /updateItem: \(itemId, patch\) => \{\s*if \(!isEngineerActive\(\)\) throw/);
  const downloadLegacyTaskFile = app.match(/async function downloadLegacyTaskFile\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(downloadLegacyTaskFile, /if \(!isEngineerActive\(\)\) throw/);
  assert.match(downloadLegacyTaskFile, /await legacyTaskQueueBlob\(file\);\s*if \(!isEngineerActive\(\)\) throw/);
  const toggleLegacyTask = app.match(/async function toggleLegacyScheduledTask\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(toggleLegacyTask, /await database\.legacyScheduledTask\(id\);\s*if \(!isEngineerActive\(\)\) throw/);
  const restoreLegacyTasks = app.match(/async function restoreLegacyTaskSchedulers\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(restoreLegacyTasks, /await database\.legacyObservationSearchPage[\s\S]*?if \(!isEngineerActive\(\)\)[\s\S]*?legacyTaskSchedulers\.clear\(\)/);
  assert.match(restoreLegacyTasks, /await database\.legacyTaskQueuePage[\s\S]*?if \(!isEngineerActive\(\)\) break;[\s\S]*?for \(const item of queuePage\.rows\) \{\s*if \(!isEngineerActive\(\)\) break;/);
  assert.match(auth, /PBKDF2-SHA-256/);
  assert.match(auth, /MAX_ENGINEERING_SESSION_MINUTES = 1_440/);
});

test("analytics dashboard persists engineer-only auto-refresh and skips hidden tabs", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const settings = readFileSync("src/core/analytics-dashboard-settings.js", "utf8");
  assert.match(html, /id="analyticsDashboardSettingsDialog"/);
  assert.match(html, /id="analyticsAutoRefreshEnabled"/);
  assert.match(html, /id="analyticsRefreshIntervalSeconds" type="number" min="10" max="300"/);
  assert.match(app, /database\.getSetting\("analyticsDashboardSettings"/);
  assert.match(app, /database\.setSetting\("analyticsDashboardSettings"/);
  assert.match(app, /legacyAnalyticsDashboardSettings\(await database\.getSetting\("legacyAppSetting:dashboard"/);
  assert.match(app, /document\.visibilityState === "hidden" \|\| \$\("#analyticsView"\)\.hidden/);
  assert.match(app, /analyticsSettingsButton\.hidden = !engineer/);
  assert.match(settings, /MAX_ANALYTICS_REFRESH_SECONDS = 300/);
  assert.equal((html.match(/<details class="analytics-group" name="dashboard-details">/g) || []).length, 3);
  assert.match(html, /<span>Динамика сети<\/span>/);
  assert.match(html, /<span>Состав и качество данных<\/span>/);
  assert.match(html, /<span>Расширенная аналитика<\/span>/);
  for (const panel of ["dashboardStatusTotalsChart", "datasetOverview", "clusterSummary", "topologySummary", "weeklyChart", "presenceChart", "totalChart", "vendorRanking", "modelRanking", "churnRanking", "changeTable"]) {
    assert.match(html, new RegExp(`id="${panel}"`));
  }
  assert.match(readFileSync("styles.css", "utf8"), /\.analytics-group\[open\] > summary::after/);
});

test("restored Dashboard controls are applied before the selected view renders", () => {
  const app = readFileSync("src/app.js", "utf8");
  const activateView = app.match(/function activateView\(name\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(activateView, /if \(name === "analytics"\) \{[\s\S]*?state\.analyticsDashboardSettings\.comparisonMode[\s\S]*?comparisonDateFrom[\s\S]*?comparisonDateTo[\s\S]*?syncDashboardComparisonControls\(\);[\s\S]*?renderAnalytics\(force\)/);
  assert.match(app, /initializeLazyTabs\(\$\$\("\.view"\), initialView\);\s*activateView\(initialView\);\s*document\.documentElement\.dataset\.appReady = "true";/);
});

test("Dashboard settings expose three tabs, six KPI and five screen chart controls with PNG and HTML exports", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const settings = readFileSync("src/core/analytics-dashboard-settings.js", "utf8");
  const exporter = readFileSync("src/core/analytics-dashboard-export.js", "utf8");
  const renderer = readFileSync("src/ui/dashboard-export.js", "utf8");
  const fileStream = readFileSync("src/core/file-stream.js", "utf8");
  const styles = readFileSync("styles.css", "utf8");
  assert.equal((html.match(/role="tab" aria-selected=/g) || []).length, 3);
  assert.equal((html.match(/data-dashboard-widget-setting="kpi:/g) || []).length, 6);
  assert.equal((html.match(/data-dashboard-widget-setting="chart:/g) || []).length, 5);
  assert.match(html, /id="exportAnalyticsPngButton"/);
  assert.match(html, /id="exportAnalyticsXlsxButton"/);
  assert.match(html, /id="exportAnalyticsHtmlButton"/);
  assert.match(app, /analyticsDashboardHtmlChunks\(state\.analytics, createdAt, state\.analyticsDashboardSettings\)/);
  const dashboardHtmlExport = app.match(/async function exportAnalyticsDashboardHtml\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(dashboardHtmlExport, /downloadReadableStream\(filename, readableTextStreamFromIterable\(chunks\), mime/);
  assert.doesNotMatch(dashboardHtmlExport, /Response\(stream\)\.blob\(\)|showSaveFilePicker/);
  assert.match(app, /exportAnalyticsHtmlButton"\)\.addEventListener\("click".*exportAnalyticsDashboardHtml/);
  assert.match(fileStream, /String\(mimeType \|\| "application\/json"\)\.split\(";"\)\[0\]\.trim\(\)\.toLowerCase\(\)/);
  assert.match(browserSmoke, /window\.showSaveFilePicker=async\(options\)=>[\s\S]*?accept\?\.\['text\/html'\][\s\S]*?window\.showSaveFilePicker=undefined/);
  assert.match(browserSmoke, /process\.argv\.includes\("--dashboard-settings-ui-only"\)[\s\S]*?document\.querySelector\('#exportAnalyticsHtmlButton'\)\.click\(\)[\s\S]*?window\.__dashboardHtmlBlob\.text\(\)[\s\S]*?htmlKpiCount !== 6/);
  const detailsDialogStyles = styles.match(/\.details-dialog\s*\{([^}]*)\}/)?.[1] || "";
  assert.match(detailsDialogStyles, /resize:\s*both/);
  assert.match(detailsDialogStyles, /overflow:\s*auto/);
  assert.match(detailsDialogStyles, /min-width:/);
  assert.match(detailsDialogStyles, /max-width:/);
  assert.match(browserSmoke, /detailsDialogResize\.resize !== 'both'[\s\S]*?detailsDialogResize\.overflow !== 'auto'/);
  assert.match(browserSmoke, /Input\.dispatchMouseEvent[\s\S]*?resizedDialog\.width < resizeStart\.width \+ 10 \|\| resizedDialog\.height < resizeStart\.height \+ 20/);
  assert.match(exporter, /export function analyticsDashboardHtml/);
  assert.match(exporter, /export function\* analyticsDashboardHtmlChunks/);
  assert.doesNotMatch(exporter, /chart\.items\.map\(\(item\).*?<tr>/);
  assert.match(app, /analyticsDashboardXlsxSheets\(state\.analytics, state\.analyticsDashboardSettings\)/);
  assert.match(app, /analyticsSummaryXlsxSheets\(state\.analytics, \(queryId, metric, options\) => database\.analyticsAggregateRankedPage\(queryId, metric, options\)\)/);
  assert.match(app, /const sheets = \[\.\.\.summarySheets, \.\.\.analyticsDashboardXlsxSheets/);
  const dashboardExport = app.match(/async function exportAnalyticsDashboardXlsx\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(dashboardExport, /createXlsxWorkbookStream\(sheets\)/);
  assert.match(dashboardExport, /downloadReadableStream\(/);
  assert.doesNotMatch(dashboardExport, /Response\(stream\)\.blob\(\)|showSaveFilePicker/);
  assert.match(app, /drawDashboardStatusCharts\(state\.analytics\)/);
  assert.match(app, /exportAnalyticsXlsxButton"\)\.addEventListener\("click".*exportAnalyticsDashboardXlsx/);
  assert.match(app, /selectDashboardSettingsTab\(nextIndex, true\)/);
  assert.match(app, /canvas\.width = model\.width;[\s\S]*?canvas\.height = model\.height/);
  assert.match(app, /download\(`analytics-dashboard-.*?\.png`, blob, "image\/png"\)/);
  assert.match(settings, /DASHBOARD_KPI_WIDGETS/);
  assert.match(exporter, /width: 2_000,[\s\S]*?height: 1_200/);
  assert.doesNotMatch(exporter, /key: "chart:presence-churn"/, "MAC churn remains a screen widget and is not one of the four Dashboard export charts");
  assert.match(exporter, /type: "line"[\s\S]*?datasets:/);
  assert.match(app, /import \{ drawDashboardExportChart, formatDashboardExportKpiValue \} from "\.\/ui\/dashboard-export\.js"/);
  assert.match(renderer, /context\.arc\(pointX\(index\), pointY, 4/);
});

test("weekly history chart stays independent from the configurable status chart widgets", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  const weeklyChart = html.match(/<article class="panel"><h3>Динамика изменения MAC-адресов по неделям<\/h3>[\s\S]*?<\/article>/)?.[0] || "";
  assert.match(weeklyChart, /<h3>Динамика изменения MAC-адресов по неделям<\/h3>/);
  assert.match(weeklyChart, /id="weeklyChart"[^>]*aria-label="Динамика изменения MAC-адресов по неделям"/);
  assert.match(html, /class="analytics-grid analytics-trends"/);
  for (const id of ["weeklyChart", "presenceChart", "totalChart", "dashboardStatusTotalsChart"]) {
    assert.ok(html.includes(`<div class="chart-frame"><canvas id="${id}"`), id);
  }
  assert.match(html, /data-dashboard-widget="chart:fields"/);
  assert.match(html, /data-dashboard-widget="chart:vendors"/);
  assert.match(html, /data-dashboard-widget="chart:absent-vendors"/);
  assert.match(html, /data-dashboard-widget="chart:presence-churn"/);
  assert.match(app, /data-churn-search/);
  assert.match(app, /data-churn-rows/);
  assert.match(app, /churnContent\(analytics\.churn, \{ query, page, pageSize: 100 \}\)/);
  assert.match(renderer, /export function churnContent\(/);
  assert.match(renderer, /data-churn-page=/);
  assert.match(app, /data-churn-transitions/);
  assert.match(app, /collectPresenceTransitions\(mac, state\.analyticsSnapshotScope\.snapshots,[\s\S]*?forEachSnapshotChunk\(snapshotId, visit\)/);
  assert.match(app, /filters: analytics\.dashboardFilters \|\| \{\}/);
  assert.match(analytics, /export async function collectPresenceTransitions\(/);
  assert.match(app, /drawFinalChangeTrend\(\$\("#presenceChart"\), analytics\.snapshotChanges, analytics\.snapshotChangeDates\)/);
  assert.match(app, /drawFinalTotalsTrend\(\$\("#totalChart"\), analytics\.totals, analytics\.snapshotDates\)/);
});

test("absence KPI, chart, and detail page use the selected Final comparison result", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  assert.match(app, /renderKpis\(\$\("#analyticsKpis"\), analytics\.kpis/);
  assert.match(app, /buildAnalyticsDashboardExportModel\(analytics, state\.analyticsDashboardSettings\)/);
  assert.match(app, /async function showAnalyticsAbsencePage\(analytics[\s\S]*?analytics\.comparison\.absentCount \?\? analytics\.kpis\.absent/);
  assert.match(app, /key === "absent"\) await showAnalyticsAbsencePage\(selected, 0, true\)/);
  assert.match(analytics, /const absentVendorCounts = new Map\(\);[\s\S]*?for \(const device of comparison\.absent \|\| \[\]\)/);
});

test("dark chart palette keeps text, grid, and danger series readable", () => {
  const styles = readFileSync("styles.css", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  const darkTheme = styles.match(/body\.dark\s*\{([^}]+)\}/)?.[1] || "";
  assert.match(darkTheme, /--text:\s*#edf6f7/);
  assert.match(darkTheme, /--border:\s*#34464b/);
  assert.match(darkTheme, /--primary:\s*#43b7c3/);
  assert.match(darkTheme, /--danger:\s*#ff8b92/);
  assert.match(renderer, /globalThis\.getComputedStyle\?\.\(globalThis\.document\?\.body\)/);
});

test("light and dark status foregrounds maintain WCAG AA contrast on their surfaces", () => {
  const styles = readFileSync("styles.css", "utf8");
  const root = styles.match(/:root\s*\{([^}]+)\}/)?.[1] || "";
  const dark = styles.match(/body\.dark\s*\{([^}]+)\}/)?.[1] || "";
  const value = (block, name) => block.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"))?.[1];
  const luminance = (hex) => {
    const [r, g, b] = hex.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255)
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (foreground, background) => {
    const first = luminance(foreground);
    const second = luminance(background);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  };
  for (const [theme, tokens] of [["light", root], ["dark", dark]]) {
    for (const [foreground, background] of [
      ["text", "surface"], ["muted", "surface"], ["primary", "surface"],
      ["primary-dark", "surface-soft"], ["on-primary", "primary"], ["on-primary", "primary-dark"],
      ["on-danger", "danger"], ["danger", "danger-soft"],
    ]) {
      const textColor = value(tokens, foreground);
      const backgroundColor = value(tokens, background);
      assert.ok(textColor && backgroundColor, `${theme} theme must define ${foreground}/${background}`);
      assert.ok(contrast(textColor, backgroundColor) >= 4.5, `${theme} ${foreground} on ${background} must meet WCAG AA`);
    }
  }
  assert.match(styles, /\.button\.primary\s*\{[^}]*color:\s*var\(--on-primary\)/);
  assert.match(styles, /\.button\.danger\s*\{[^}]*color:\s*var\(--on-danger\)/);
  assert.match(styles, /\.error-banner\s*\{[^}]*color:\s*var\(--on-danger\)/);
});

test("upload history screen searches, pages and opens successful Final snapshots", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="snapshotHistoryFilters"/);
  assert.match(html, /id="snapshotHistoryPreviousButton"/);
  assert.match(html, /id="snapshotHistoryNextButton"/);
  assert.match(html, /id="deleteSelectedFinalsButton"/);
  assert.match(html, /id="clearFinalHistoryButton"/);
  assert.match(html, /name="vendor"/);
  assert.match(html, /name="model"/);
  assert.match(html, /name="room"/);
  assert.match(html, /поиском по устройствам/i);
  assert.match(app, /snapshotDeviceMatchesHistorySearch\(device, query, deviceFilters, \{ metadataMatchesQuery \}\)/);
  assert.match(app, /database\.loadSnapshotPage\(snapshotId/);
  assert.match(app, /snapshotSourceNames\(snapshot\)/);
  assert.match(app, /selectUploadHistoryPage\(snapshots, \{ \.\.\.current, query: current\.results === null \? current\.query : "", snapshotsAscending: current\.results === null, snapshotsDescending: current\.results !== null, snapshotsCanonical: current\.results === null && state\.snapshotMetadataCanonical \}\)/);
  assert.match(app, /state\.snapshotMetadataCanonical = isCanonicalUploadHistoryOrder\(state\.snapshotMetadata\)/);
  assert.match(app, /snapshotsDescending: current\.results !== null/);
  assert.match(app, /current\.resultMatchingDeviceCounts = matchingDeviceCounts/);
  assert.match(app, /uploadHistorySnapshotCandidates\(state\.snapshotMetadata, candidateFilters\)/);
  assert.match(app, /countUploadHistorySnapshotCandidates\(state\.snapshotMetadata, candidateFilters\)/);
  assert.match(app, /snapshotsCanonical: state\.snapshotMetadataCanonical/);
  assert.doesNotMatch(app, /filterUploadHistorySnapshots\(state\.snapshotMetadata/);
  assert.match(app, /database\.deleteSnapshots\(targets\.map\(\(\{ id \}\) => id\), options\)/);
  assert.match(app, /state\.snapshotMetadata\s*=\s*await database\.listSnapshots\(\{\s*includeDiagnostics: false, finalOnly: true, catalogOnly: true, verifyFinalIntegrity, skipArchivedIntegrity:/);
  assert.match(app, /database\.deleteFinalSnapshots\(options\)/);
  assert.match(app, /state\.uploadHistory\.selectedIds\.add/);
  assert.match(app, /const metadataMatchesQuery = Boolean\(query && metadataText\.includes\(query\)\)/);
  assert.match(app, /synchronizeDataDirectoryArchive\(\)/);
});

test("selected snapshot deletion scans metadata by cursor instead of materializing every snapshot", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const start = database.indexOf("async deleteSnapshots(");
  const end = database.indexOf("async clearSnapshots() {", start);
  assert.ok(start >= 0 && end > start);
  const deletion = database.slice(start, end);
  assert.match(deletion, /snapshots\.openCursor\(\)/);
  assert.match(deletion, /finalOnly && isFinalSnapshot\(record\)/);
  assert.doesNotMatch(deletion, /snapshots\.getAll\(/);
});

test("clear Final history uses cursor deletion instead of materializing every Final ID", () => {
  const app = readFileSync("src/app.js", "utf8");
  const start = app.indexOf("async function deleteFinalHistory(all = false) {");
  const end = app.indexOf("async function searchUploadHistory(", start);
  assert.ok(start >= 0 && end > start);
  const clear = app.slice(start, end);
  assert.match(clear, /database\.deleteFinalSnapshots\(options\)/);
  assert.doesNotMatch(clear, /snapshotMetadata\.map\(/);
});

test("startup active-Final recovery scans newest metadata and chunks by cursors without collecting history", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const start = database.indexOf("async recoverActiveSnapshot() {");
  const end = database.indexOf("async saveFinal(", start);
  assert.ok(start >= 0 && end > start);
  const recovery = database.slice(start, end);
  assert.match(recovery, /snapshots\.index\("by_created"\)/);
  assert.match(recovery, /source\.openCursor\(null, direction\)/);
  assert.match(recovery, /snapshotChunks\.openCursor\(range, "next"\)/);
  assert.doesNotMatch(recovery, /listSnapshots\(|\.getAll\(/);
});

test("switch-IP change details persist bounded batches and read exact cursor pages", () => {
  const app = readFileSync("src/app.js", "utf8");
  const core = readFileSync("src/core/historical-mapping.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /onChangesBatch: \(changes, \{ total \}\) => database\.appendSwitchIpReportChanges\(/);
  assert.match(app, /signal: state\.controller\?\.signal,\s*onChangesBatch:/);
  assert.match(app, /database\.switchIpReportChangesPage\(queryId, \{ offset, limit: 100 \}\)/);
  assert.match(app, /function historicalSwitchChangeDetails\(page\)/);
  assert.match(app, /data-switch-ip-change-offset=/);
  assert.match(app, /data-switch-ip-change-container/);
  assert.match(app, /switchIpChangePage\.closest\("\[data-switch-ip-change-container\]"\)/);
  assert.match(app, /loadSwitchIpChangeReportPage\(host, Number\(switchIpChangePage\.dataset\.switchIpChangeOffset\) \|\| 0\)\.catch\(showError\)/);
  assert.match(core, /onChangesBatch = null/);
  assert.match(core, /signal = null/);
  assert.match(core, /throwIfAborted\(\)/);
  assert.match(core, /return onChangesBatch \? \{ total \} : changes/);
  assert.match(database, /async appendSwitchIpReportChanges\(/);
  assert.match(database, /async switchIpReportChangesPage\(/);
  assert.match(app, /await database\.clearExpiredAnalyticsAggregateQueries\("switch-ip-report:"\)/);
  assert.match(app, /\.catch\(async \(error\) => \{\s*error\.batchStage = "атомарное сохранение снимок объединения";\s*if \(historicalSwitchChangeQueryId\) await database\.clearAnalyticsAggregateQuery\(historicalSwitchChangeQueryId\)\.catch\(\(\) => \{\}\);/);
});

test("vendor inference settings persist locally and are included in the portable runtime", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="vendorInferenceEnabled"/);
  assert.match(html, /id="vendorDetectorEnabled"/);
  assert.match(html, /id="vendorOuiEnabled"/);
  assert.match(html, /id="vendorMac5Enabled"/);
  assert.match(html, /id="vendorTextEnabled"/);
  assert.match(html, /id="vendorInferenceThreshold"/);
  assert.match(app, /database\.setSetting\("vendorDetectorSettings", settings\)/);
  assert.match(app, /enabled: \$\("#vendorDetectorEnabled"\)\.checked/);
  assert.match(app, /vendorDetectorSettings,/);
  assert.ok(PORTABLE_MODULES.includes("src/core/vendor-detector.js"));
  assert.ok(PORTABLE_MODULES.includes("src/core/external-vendor-settings.js"));
  assert.ok(PORTABLE_MODULES.includes("src/ui/external-vendor-controls.js"));
  assert.match(html, /id="externalVendorApiEnabled"/);
  assert.match(html, /id="runExternalVendorEnrichment"/);
  assert.match(html, /только MAC-адреса неизвестных производителей/);
  assert.match(app, /saveExternalVendorSettings\(settings\)/);
  assert.match(app, /testExternalVendorApi\(\$\("#externalVendorApiTestMac"\)\.value\)/);
  assert.match(app, /async function enrichActiveFinalWithExternalVendorApi\(\)/);
  assert.match(app, /database\.appendFinalDeviceStageChunk\(stageId, devices/);
  assert.match(app, /historyPlanBaselineId: baseline\.id/);
  assert.ok(PORTABLE_MODULES.includes("src/core/coalesced-task.js"));
  assert.match(html, /id="historyEnrichmentEnabled"/);
  assert.match(html, /id="historyEnrichmentPriority"/);
  assert.match(html, /id="historyEnrichmentPrecedenceProfile"/);
  assert.match(app, /\$\("#historyEnrichmentPrecedenceProfile"\)\.value = state\.historyEnrichmentSettings\.precedenceProfile/);
  assert.match(html, /PyQt: локальные правила и детектор, затем история/);
  assert.match(html, /Web: история до локальных правил и детектора/);
  assert.match(html, /Профиль поведения/);
  assert.match(html, /алгоритм похожих устройств/);
  assert.match(app, /precedenceProfile: \$\("#historyEnrichmentPrecedenceProfile"\)\.value/);
  assert.match(html, /id="historyEnrichmentOui"/);
  assert.match(html, /id="historyEnrichmentMac5"/);
  assert.match(app, /database\.setSetting\("historyEnrichmentSettings", settings\)/);
  assert.match(app, /historyEnrichmentSettings,/);
  assert.ok(PORTABLE_MODULES.includes("src/core/history-enrichment-settings.js"));
  assert.match(html, /id="ipEnrichmentEnabled"/);
  assert.match(html, /id="ipEnrichmentPartial"/);
  assert.match(html, /id="ipEnrichmentOverwrite"/);
  assert.match(html, /id="ipHistoricalAddressEnabled"/);
  assert.match(app, /database\.setSetting\("ipEnrichmentSettings", settings\)/);
  assert.match(app, /historicalAddress: \$\("#ipHistoricalAddressEnabled"\)\.checked/);
  assert.match(app, /\$\("#ipHistoricalAddressEnabled"\)\.checked = state\.ipEnrichmentSettings\.historicalAddress/);
  assert.match(app, /ipAddressMappings,/);
  assert.match(app, /ipEnrichmentSettings,/);
  assert.ok(PORTABLE_MODULES.includes("src/core/ip-mapping.js"));
});

test("vendor and model rule learning reads Final chunks and persists without replacing existing rules", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(html, /id="learnVendorModelButton"/);
  assert.match(html, /id="vendorModelLearnMinCount"/);
  assert.match(html, /id="vendorModelLearnSource"/);
  assert.match(app, /createVendorModelRuleLearner\(/);
  assert.match(app, /database\.forEachSnapshotChunk\(snapshot\.id/);
  assert.match(app, /database\.saveLearnedVendorModelRules\(suggestions\)/);
  assert.match(app, /database\.applyVendorModelRulesToActiveSnapshot\(\)/);
  assert.match(database, /async saveLearnedVendorModelRules/);
  assert.match(database, /async applyVendorModelRulesToActiveSnapshot/);
  assert.match(database, /pending\.length >= INDEXED_DB_KEY_READ_BATCH_SIZE\) await flush\(\)/);
  assert.doesNotMatch(database, /Promise\.all\(\[\.\.\.keys\]\.map/);
  assert.match(database, /store\.add\(\{ prefix, vendor/);
  assert.match(app, /rule\.observations/);
  assert.match(app, /rule\.source/);
});

test("leaving analytics invalidates pending work and returning recalculates from IndexedDB", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /previousView === "analytics" && name !== "analytics"[\s\S]{0,240}invalidateAnalyticsRequests\(\)[\s\S]{0,180}state\.analytics = null[\s\S]{0,180}state\.analyticsNeedsRefresh = true/);
  assert.match(app, /if \(name === "analytics"\) \{[\s\S]*?state\.analyticsDashboardSettings\.comparisonMode[\s\S]*?const force = state\.analyticsNeedsRefresh;\s*state\.analyticsNeedsRefresh = false;\s*renderAnalytics\(force\)/);
  assert.match(app, /async function renderAnalytics\(force = false\) \{\s*analyticsIdleScheduler\.cancel\(\);/);
});

test("extended selected-Final analytics reuses its loaded payload and falls back to IndexedDB chunks", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /createDatasetAnalyticsCollector\(\{ includeTopologyDevices: false, includeTopologySummary: !clusterQueryId, includeClusters: !clusterQueryId, includeRankings: !clusterQueryId, countFinalRows: true, clusterFields \}\)/);
  assert.match(app, /devices: datasetSnapshotId \? undefined : analytics\.devices/);
  assert.match(app, /database\.mergeAnalyticsAggregateBatches\(clusterQueryId, \{[\s\S]*?\.\.\.collectAnalyticsBuckets\(selectedChunk\)/);
  assert.match(app, /const builtAnalytics = await buildAnalyticsPairFromChunks\(previous, current,[\s\S]*?database\.forEachSnapshotChunk\(currentMetadata\.id, visit, \{[\s\S]*?onProgress: \(\{ phase, index, chunkCount \}\)[\s\S]*?includeAbsentPositionMask: dashboardFilters\.status === "missing",[\s\S]*?includeCurrentStatusMask: dashboardFilters\.status === "changed" \|\| dashboardFilters\.status === "unchanged"/);
  assert.match(app, /buildAnalyticsPairFromChunks\(previous, current,[\s\S]*?releasePreviousDevices: true/);
  assert.doesNotMatch(app, /loadCompactFinalForComparison\(currentMetadata/);
  assert.match(app, /renderDashboardFilterOptions\(\[\], builtAnalytics\.dashboardFilterOptions\)/);
  assert.match(app, /await feedAnalyticsDatasetRows\(\{[\s\S]*?devices: datasetSnapshotId \? undefined : analytics\.devices[\s\S]*?visitChunks: \(snapshotId, visit\) => database\.forEachSnapshotChunk\(snapshotId, visit, \{/);
  assert.match(app, /selected-final-dataset-v15:/);
  assert.match(app, /database\.loadAnalyticsCache\(datasetCacheKey, historySignature, 15\)/);
  assert.match(app, /database\.saveAnalyticsCache\(datasetCacheKey, historySignature, \{ snapshotId: datasetCacheSnapshotId, dataset \}, 15, \{[\s\S]*?onProgress/);
  assert.match(app, /\.\.\.collectTopologyBuckets\(selectedChunk\)/);
  assert.match(app, /analyticsAggregateRankedPage\(clusterQueryId, "topology-switch", \{ limit: 20 \}\)/);
  assert.match(app, /dataset\.sourceRowCount !== expectedDevices/);
  assert.doesNotMatch(app, /buildDatasetAnalytics\(analytics\.devices/);
});

test("selected-Final clusters page and export the complete IndexedDB aggregate", () => {
  const app = readFileSync("src/app.js", "utf8");
  const detail = readFileSync("src/core/analytics-detail.js", "utf8");
  assert.match(app, /analyticsAggregatePage\(clusters\.queryId, "cluster", \{ after, limit: 50 \}\)/);
  assert.match(app, /async function exportAnalyticsClustersCsv\(\)/);
  assert.match(app, /analyticsAggregatePage\(clusters\.queryId, "cluster", \{ after, limit: 500 \}\)/);
  const exportBody = app.match(/async function exportAnalyticsClustersCsv\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(exportBody, /downloadTextWriterExport\("clusters\.csv"/);
  assert.match(exportBody, /writeClustersCsv\(fields,[\s\S]*?writable\)/);
  assert.doesNotMatch(exportBody, /Response|TransformStream|parts = \[\]/);
  assert.match(detail, /function collectClusterBuckets\(/);
  assert.match(detail, /async function writeClustersCsv\(/);
  assert.doesNotMatch(app, /clustersCsv\(state\.analytics\.dataset\)/);
});

test("topology pages read exact switch, port and room aggregates from IndexedDB", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const detail = readFileSync("src/core/analytics-detail.js", "utf8");
  assert.match(app, /async function loadTopologyAggregateNodes\(/);
  assert.match(app, /fetchTopologySwitchPage = async \(/);
  assert.match(app, /fetchTopologyChildPage = async \(/);
  assert.match(database, /async analyticsAggregateRankedPage\(/);
  assert.match(database, /async analyticsAggregateValuePage\(/);
  assert.match(detail, /function collectTopologyBuckets\(/);
  assert.equal((detail.match(/return materializeAnalyticsBuckets\(metrics(?:, labels)?\)/g) || []).length, 2);
  assert.match(detail, /function materializeAnalyticsBuckets\(metrics, labels = new Map\(\)\)[\s\S]*?for \(const \[metric, rows\] of metrics\)[\s\S]*?for \(const \[value, count\] of rows\)/);
  assert.doesNotMatch(detail, /Object\.fromEntries\(\.\.\.metrics|Object\.fromEntries\(\[\.\.\.metrics\]/);
  assert.match(detail, /topology\.pageTotal/);
  assert.match(detail, /data-topology-room-page/);
});

test("database refresh stores only active-Final metadata and exports or scans its chunks on demand", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const modules = readFileSync("scripts/build-config.js", "utf8");
  assert.match(app, /state\.activeSnapshot = await database\.activeSnapshotMetadata\(\)/);
  assert.match(app, /function exportActiveFinal\(format\)/);
  for (const writer of ["writeSnapshotCsv", "writeSnapshotJson", "writeSnapshotYaml", "writeSnapshotHtml"]) assert.match(app, new RegExp(`${writer}`));
  assert.match(app, /typeof globalThis\.showSaveFilePicker === "function"/);
  const activeFinalExport = app.match(/function exportActiveFinal\(format\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(activeFinalExport, /requestReadableStreamFileHandle/);
  assert.match(activeFinalExport, /definition\.stream\(snapshot, visitChunks, columns, writable\)/);
  assert.match(activeFinalExport, /downloadTextWriterExport\(/);
  assert.match(activeFinalExport, /downloadReadableStream\(definition\.filename, createXlsxWorkbookStream\(sheets\)/);
  assert.doesNotMatch(activeFinalExport, /\.blob\(\)|definition\.blob/);
  assert.match(app, /import \{ createTextBlobStreamSink, readableTextStreamFromIterable, writeReadableStreamToWritable \} from "\.\/core\/stream-writer\.js"/);
  assert.match(app, /async function exportTopologyHtml\(\)[\s\S]*?writeTopologyHtml\(analytics\.current,[\s\S]*?database\.forEachSnapshotChunk\(id, visit\)/);
  const topologyExport = app.match(/async function exportTopologyHtml\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(topologyExport, /downloadTextWriterExport\("topology\.html"/);
  assert.doesNotMatch(topologyExport, /Response|TransformStream|chunks = \[\]/);
  const writerExportHelper = app.match(/async function downloadTextWriterExport\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(writerExportHelper, /requestReadableStreamFileHandle/);
  assert.match(writerExportHelper, /resolveSaveHandle/);
  assert.match(writerExportHelper, /new globalThis\.TransformStream/);
  assert.match(writerExportHelper, /downloadReadableStream\(filename, transform\.readable/);
  assert.match(writerExportHelper, /sink\.blobPromise/);
  assert.doesNotMatch(app, /createDatasetAnalyticsCollector\(\{ includeTopologyDevices: true \}\)/);
  assert.match(app, /for \(const format of \["csv", "xlsx", "txt", "json", "yaml", "html"\]\)/);
  assert.match(app, /createSnapshotPdfBlob\(state\.activeSnapshot, \(id, visit\) => database\.forEachSnapshotChunk\(id, visit\), inventoryOutputColumns\(\)/);
  assert.match(app, /download\(`mac-analyzer-final-\$\{new Date\(\)\.toISOString\(\)\.slice\(0, 10\)\}\.pdf`, blob, "application\/pdf"\)/);
  assert.match(html, /id="exportFinalYamlButton"/);
  assert.match(html, /id="exportFinalCsvButton"/);
  assert.match(html, /id="exportFinalXlsxButton"/);
  assert.match(html, /id="exportFinalTxtButton"/);
  assert.match(html, /id="exportFinalJsonButton"/);
  assert.match(html, /id="exportFinalHtmlButton"/);
  assert.match(html, /id="exportFinalPdfButton"/);
  assert.match(app, /database\.forEachSnapshotChunk\(state\.activeSnapshot\.id, \(chunk\) => detector\.accept\(chunk\)\)/);
  assert.match(app, /database\.forEachSnapshotChunk\(snapshot\.id, \(chunk\) => collector\.accept\(chunk\)\)/);
  assert.match(modules, /"src\/core\/snapshot-export\.js"/);
  assert.match(modules, /"src\/core\/pdf-export\.js"/);
  assert.match(builder, /node_modules\/jspdf\/dist\/jspdf\.umd\.min\.js/);
  assert.match(builder, /assets\/NotoSans-Regular\.ttf/);
  assert.match(builder, /__MAC_ANALYZER_PDF_FONT_BASE64__/);
  assert.match(artifactCheck, /embedded Cyrillic font/);
  assert.match(artifactCheck, /Version 4\.2\.1/);
});

test("large Dashboard updates show detail progress and clear the previous dataset summary", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  assert.match(app, /function paintAnalyticsSummary\(analytics\) \{[\s\S]*Подробная сводка выбранного снимка рассчитывается/);
  assert.match(app, /function calculateAnalyticsDetails\([\s\S]*Подготовка истории выбранных снимков объединения/);
  assert.match(app, /Сводки выбранного снимка: \$\{rowsProcessed\.toLocaleString/);
  assert.match(app, /Сохранение агрегатов выбранного снимка: \$\{pendingRowsProcessed\.toLocaleString/);
  assert.match(app, /Чтение чанка \$\{index \+ 1\}\/\$\{chunkCount\} снимка объединения/);
  assert.match(app, /state\.analyticsRoomAnomalyAnalytics = analytics/);
  assert.match(app, /roomAnomalyButton && roomAnomalyAnalytics/);
  assert.match(app, /Ответ IndexedDB для чанка \$\{index \+ 1\}\/\$\{chunkCount\} получен; обрабатываю/);
  assert.match(app, /Чтение истории снимков объединения \$\{index \+ 1\}\/\$\{metadata\.length\}, чанка/);
  assert.match(app, /Ответ IndexedDB для истории снимков объединения \$\{index \+ 1\}\/\$\{metadata\.length\}, чанка/);
  assert.match(app, /Обработка истории снимков объединения \$\{index \+ 1\}\/\$\{metadata\.length\}, чанка/);
  assert.match(app, /Worker истории снимков объединения \$\{snapshotIndex \+ 1\}\/\$\{snapshotCount\}, чанк \$\{chunkIndex \+ 1\}\/\$\{chunkCount\}/);
  assert.match(app, /const stage = \(message\) => \{ if \(loading && state\.analyticsRequests\.isCurrent\(revision\)\) loading\.textContent = message; \};/);
  assert.match(app, /paintAnalyticsDetails\(pair\);[\s\S]*?renderTemporalStatistics\(false\)\.catch/);
  assert.match(app, /feedAnalyticsDatasetRows\(\{[\s\S]*?isCurrent: \(\) => state\.analyticsRequests\.isCurrent\(revision\)/);
  assert.match(app, /chunk\.filter\(matchesDashboard\)/);
  assert.match(app, /Завершение рейтингов, комнат и топологии/);
  assert.match(app, /if \(!state\.analyticsRequests\.isCurrent\(revision\)\) \{\s*return null;\s*\}/);
  assert.match(app, /deviceMatches: historyFilters\.query \|\| historyFilters\.manufacturer \|\| historyFilters\.room[\s\S]*?снимок объединения \$\{index \+ 1\} из \$\{snapshots\.length\}, блок \$\{chunkNumber\} из \$\{chunkCount\}/);
  assert.match(analytics, /for \(let offset = 0; offset < chunk\.length; offset \+= DASHBOARD_KPI_BATCH_SIZE\) \{\s*const page = chunk\.slice\(offset, offset \+ DASHBOARD_KPI_BATCH_SIZE\);\s*summary\.observePreviousChunk\(page, previousOffset \+ offset\);\s*await onPreviousChunk\?\.\(page, previousOffset \+ offset\);\s*\}\s*previousOffset \+= chunk\.length;\s*onProgress\(\{ phase: "progress", pass, passes: totalPasses, label, processed: previousOffset, total: resolvedPreviousCount \}\)/);
  assert.match(smoke, /const needsApply=current\.value!==.*expectedBase.*if\(needsApply\)document\.querySelector\('#applyComparisonButton'\)\.click\(\)/);
  assert.match(smoke, /analyticsProgressChangedAt = Date\.now\(\)/);
  assert.match(smoke, /analyticsProgressChangedAt > 240_000/);
  assert.match(smoke, /не сообщил о новом этапе аналитики более 240 секунд/);
});

test("focused browser smoke covers IndexedDB Inventory sorting and accessible DOM table sorting", () => {
  const smoke = readFileSync("tools/browser-smoke.mjs", "utf8");
  assert.match(smoke, /--table-sorter-parity-only/);
  assert.match(smoke, /#deviceTable \[data-sort="mac"\]/);
  assert.match(smoke, /#ipMappingList thead th/);
  assert.match(smoke, /key:' '/);
  assert.match(smoke, /key:'Enter'/);
  assert.match(smoke, /aria-sort/);
});

test("vendor and model history screen exposes rebuild, search, paging and full filtered export", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="rebuildVendorModelHistoryButton"/);
  assert.match(html, /id="vendorModelHistoryFilters"/);
  assert.match(html, /id="vendorModelHistoryPreviousButton"/);
  assert.match(html, /id="vendorModelHistoryNextButton"/);
  assert.match(html, /id="exportVendorModelHistoryButton"/);
  assert.match(html, /id="deleteImportedHistoryLoadsButton"/);
  assert.match(html, /<option value="loads">Источники \/ загрузки<\/option>/);
  assert.match(app, /database\.forEachSnapshotChunk\(snapshot\.id/);
  assert.match(app, /for \(const kind of \["vendor_model_history", "mac_history", "resolved_device_history"\]\)/);
  assert.match(app, /database\.legacyObservationPage\(\{ kind, cursor: importedCursor, limit: 250 \}\)/);
  assert.match(app, /accumulator\.addObservation\(observation\)/);
  assert.match(app, /database\.legacyObservationPage\(\{ kind: "history_loads", cursor: loadCursor, limit: 250 \}\)/);
  assert.match(app, /database\.ouiPage\(\{ afterPrefix: ouiCursor, limit: 250 \}\)/);
  assert.match(app, /database\.mac5ModelPage\(\{ afterPrefix: modelCursor, limit: 250 \}\)/);
  assert.match(app, /accumulator\.addMappingRule\(\{ kind: "vendor"/);
  assert.match(app, /accumulator\.addMappingRule\(\{ kind: "model"/);
  assert.match(app, /current\.data = accumulator\.result\(\{ consume: true \}\);\s*accumulator\.clear\(\);\s*accumulator = null;/);
  assert.match(app, /finally \{\s*accumulator\?\.clear\(\);\s*current\.loading = false;/);
  assert.match(app, /importedObservations/);
  assert.match(app, /mappingRules/);
  assert.match(app, /row\.sources\.join\("; "\)/);
  assert.match(app, /stats\.loadRecords\.toLocaleString/);
  assert.match(app, /\["source", "Источник \/ файл"\], \["records", "Устройств \/ записей"\]/);
  assert.match(app, /\["newVendorsAdded", "Новых производителей"\]/);
  assert.match(app, /\["enrichedFromHistory", "Обогащено из истории"\]/);
  assert.match(app, /function exportVendorModelHistory\(\)[\s\S]*?\["newModelsAdded", "Новых моделей"\][\s\S]*?\["lastSeen", "Последняя запись"\]/);
  assert.match(app, /vendorModelHistoryCsvChunks\(current\.data, \{ kind: current\.kind, query: current\.query, columns \}\)/);
  assert.match(app, /writeReadableStreamToWritable\(stream, await handle\.createWritable\(\)\)/);
  assert.doesNotMatch(app.match(/function exportVendorModelHistory\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || "", /filterVendorModelHistory|exportRows|csv\(/);
  assert.match(app, /data-delete-imported-history-load/);
  assert.match(app, /deleteImportedHistoryLoads\(\)/);
  assert.match(app, /deleteLegacyObservationsByFilters\(\{ kind: "history_loads" \}\)/);
  assert.match(app, /deleteLegacyObservations\(\[id\]\)/);
  assert.match(app, /deleteImportedHistoryLoadsButton/);
  assert.match(app, /deleteImportedHistoryLoadsButton"\)\.hidden = current\.kind !== "loads"/);
  assert.match(app, /\["models", "loads"\]\.includes\(values\.kind\)/);
});

test("enrichment displays escaped details for strongest-identifier conflict diagnostics", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /identityConflictDetails,/);
  assert.match(app, /identityConflictDetails\(result\.diagnostics\.conflicts, result\.diagnostics\.counts\.identityConflictsTotal\)/);
  const render = readFileSync("src/ui/render.js", "utf8");
  assert.match(render, /export function identityConflictDetails\(conflicts = \[\], totalCount = null\)/);
  assert.match(render, /escapeHtml\(item\.alternative \|\| "—"\)/);
});

test("selected-pair analytics keeps the baseline in IndexedDB and streams both Final sides", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const compactAnalytics = readFileSync("src/core/compact-final-analytics.js", "utf8");
  const selectedPair = /function buildSelectedAnalytics\([\s\S]*?\n\}/.exec(analytics)?.[0] || "";
  const createSummary = /const createSummary = \(options = \{\}\) => createFinalComparisonSummary\([\s\S]*?\n  \}\);/.exec(analytics)?.[0] || "";
  assert.match(app, /async function ensureDashboardComparisonIndex\(metadata, baselineMetadata/);
  assert.match(app, /database\.saveFinalAnalyticsIndexFromSnapshot\(/);
  assert.match(app, /const previousIndex = await ensureDashboardComparisonIndex\(metadata, previousMetadata/);
  assert.match(app, /resolveIdentityChunk: previousIndex\.snapshotId[\s\S]*?database\.buildFinalAnalyticsIdentityIndex/);
  assert.match(app, /visitPreviousChunks: previousIndex\.snapshotId[\s\S]*?database\.forEachFinalAnalyticsIndexChunk/);
  assert.match(app, /import \{ compactComparisonDevice,[^}]*trimComparisonDeviceInPlace/);
  assert.match(compactAnalytics, /export function trimComparisonDeviceInPlace\(device = \{\}\)[\s\S]*?delete device\[field\]/);
  assert.match(app, /buildAnalyticsPairFromChunks\(previous, current/);
  assert.match(app, /database\.forEachSnapshotChunk\(currentMetadata\.id, visit, \{\s*onProgress: \(\{ phase, index, chunkCount \}\)/);
  assert.doesNotMatch(app, /loadCompactFinalForComparison/);
  assert.match(analytics, /visitPreviousChunks && baseline\.length/);
  assert.match(analytics, /summary\.observePreviousChunk\(page, previousOffset \+ offset\)/);
  assert.match(selectedPair, /compareFinals\([\s\S]*?includeCriticalRows: false/);
  assert.match(createSummary, /includeChangeLocations: false/);
  assert.doesNotMatch(app, /database\.loadFinalAnalyticsIndex\(metadata\.id/);
  assert.match(app, /releaseDashboardCurrentDevices\(builtAnalytics\)/);
  assert.match(app, /devices: datasetSnapshotId \? undefined : analytics\.devices/);
  assert.doesNotMatch(app, /database\.loadSnapshot\((?:current|previous)Metadata\.id\)/);
  assert.match(comparison, /rooms: includeChangeLocations \? new Set\(\) : null/);
  assert.match(comparison, /if \(includeChangeLocations\) \{[\s\S]*?summary\.rooms\.add\(room\)[\s\S]*?summary\.macs\.add\(mac\)/);
});

test("first and history-backfilled Dashboard comparisons stream both Final sides through the sparse identity index", () => {
  const app = readFileSync("src/app.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const compact = readFileSync("src/core/compact-final-analytics.js", "utf8");
  assert.match(app, /async function ensureDashboardComparisonIndex\([\s\S]*?if \(baselineIndex <= 0\)/);
  assert.match(app, /__mac_analyzer_comparison_backfill__:\$\{baseline\.id\}/);
  assert.match(app, /resolveSnapshotIdentityIndex: \(snapshot, devices\) => \{\s*const \{ id, signature \} = indexFor\(snapshot\);\s*return database\.buildFinalAnalyticsIdentityIndex\(id, signature,/);
  assert.match(app, /saveFinalAnalyticsIndexFromSnapshot\(/);
  assert.match(app, /buildFinalAnalyticsIdentityIndex\(/);
  const identityLookup = database.match(/async buildFinalAnalyticsIdentityIndex\([\s\S]*?\n  async findFinalAnalyticsIdentityCandidates/)?.[0] || "";
  assert.match(identityLookup, /identityIndex\.openKeyCursor\(range\)/);
  assert.match(database, /INDEXEDDB_LOOKUP_BATCH_SIZE = 1_000/);
  assert.match(identityLookup, /batchSize < INDEXEDDB_LOOKUP_BATCH_SIZE/);
  assert.match(identityLookup, /lookupCache\?\.has\(cacheKey\)/);
  assert.match(app, /dashboardIdentityLookupCache = new Map\(\)/);
  assert.match(database, /FINAL_ANALYTICS_IDENTITY_CHUNK_READ_BATCH_SIZE = 16/);
  assert.match(identityLookup, /positionsByChunk\.get\(chunkIndex\)/);
  assert.match(identityLookup, /chunkIndexes\.slice\(chunkOffset, chunkOffset \+ FINAL_ANALYTICS_IDENTITY_CHUNK_READ_BATCH_SIZE\)/);
  assert.doesNotMatch(identityLookup, /Promise\.all\(\[\.\.\.new Set\(matchedChunks\.values\(\)\)\]/);
  assert.match(app, /visitPreviousChunks: \(visit\) => database\.forEachFinalAnalyticsIndexChunk\(/);
  assert.match(comparison, /export async function compareFinalAbsencePage\([\s\S]*?visitPreviousChunks = null,[\s\S]*?resolveIdentityChunk = null/);
  assert.match(comparison, /export async function compareFinalAdditionPage\([\s\S]*?resolveIdentityChunk = null/);
  assert.match(database, /forEachFinalAnalyticsIndexChunk\(snapshotId, signature, schemaVersion = 1, visit\)/);
  assert.match(database, /createIndex\("by_identity_lookup", "identityLookupKeys", \{ unique: false, multiEntry: true \}\)/);
  assert.match(compact, /FINAL_ANALYTICS_INDEX_SCHEMA_VERSION = 6/);
});

test("room analytics computes reconciled descriptors per row without a full descriptor roster", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const roomCoverage = analytics.match(/export function analyzeRoomChangeCoverage\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(analytics, /const ROOM_LOCATION_UNRESOLVED = Symbol\([^)]+\);\s*function roomLocationIndex\(devices\) \{\s*const locationToIds = new Map\(\);\s*for \(const device of devices\) \{\s*const room = roomDescriptor\(device\);\s*if \(!room\.room \|\| room\.smartroomId\) continue;[\s\S]*?for \(const device of devices\) \{\s*const room = roomDescriptor\(device\);\s*if \(!room\.room \|\| !room\.smartroomId\) continue;[\s\S]*?if \(!locationToIds\.has\(location\)\) continue/);
  assert.match(analytics, /function addRoomSmartroomEvidence\([\s\S]*?if \(!locationToIds\.has\(location\)\) \{\s*locationToIds\.set\(location, smartroomId\);[\s\S]*?existing !== null && existing !== smartroomId\) locationToIds\.set\(location, null\)/);
  assert.doesNotMatch(analytics.match(/function addRoomSmartroomEvidence\([\s\S]*?\n\}/)?.[0] || "", /new Set\(/);
  assert.match(roomCoverage, /const roomMembers = new Map\(\)/);
  assert.doesNotMatch(roomCoverage, /members:\s*new Map\(/);
  assert.match(analytics, /export function analyzeRoomSwitchAnomalies\(devices = \[\], locationToIds = roomLocationIndex\(devices\)\)[\s\S]*?for \(const device of devices\)[\s\S]*?reconciledRoomDescriptor\(device, locationToIds\)/);
  assert.match(analytics, /const currentRoomLocations = roomLocationIndex\(devices\)[\s\S]*?for \(const device of devices\)[\s\S]*?reconciledRoomDescriptor\(device, currentRoomLocations\)/);
  assert.doesNotMatch(analytics, /function reconcileRoomKeys|const currentRoomDescriptors\s*=|devices\.map\(\(device\) => roomDescriptor\(device\)\)/);
});

test("selected comparison filters reuse pages only under an exact bounded pair cache key", () => {
  const app = readFileSync("src/app.js", "utf8");
  const lifecycle = readFileSync("src/core/analytics-lifecycle.js", "utf8");
  assert.match(app, /createBoundedComparisonPageCache\(\)/);
  assert.match(app, /analytics\.comparisonPairSignature = JSON\.stringify\(\[historySignature, previousMetadata\?\.id \|\| "", currentMetadata\?\.id \|\| "", dashboardFilters\]\)/);
  assert.match(app, /"comparison-page-v1",\s*analytics\.comparisonPairSignature/);
  assert.match(app, /state\.analyticsComparisonPageCache\.clear\(\)/);
  assert.match(lifecycle, /export function createBoundedComparisonPageCache\(/);
  assert.match(lifecycle, /while \(entries\.size > entryLimit \|\| rowCount > rowLimit\)/);
});

test("selected-pair analytics paints the complete metadata fleet trend before loading filtered history details", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const summaryStart = app.indexOf("function paintAnalyticsSummary(analytics)");
  const summaryEnd = app.indexOf("function paintAnalyticsDetails(analytics)", summaryStart);
  const summary = app.slice(summaryStart, summaryEnd);
  const metadataTrendIndex = app.indexOf('drawFinalTotalsTrend($("#totalChart"), totals, snapshotDates)');
  const comparisonStart = app.indexOf("await ensureDashboardComparisonIndex(", metadataTrendIndex);
  const stateCommitIndex = app.indexOf("state.analytics = analytics", metadataTrendIndex);
  const detailsScheduleIndex = app.indexOf("scheduleAnalyticsDetails(analytics, revision", stateCommitIndex);
  assert.ok(metadataTrendIndex >= 0 && metadataTrendIndex < comparisonStart && comparisonStart < stateCommitIndex && stateCommitIndex < detailsScheduleIndex);
  assert.match(app, /const totals = buildSnapshotTotalSeries\(metadata, \{ snapshotsAscending: true \}\)/);
  assert.match(summary, /drawFinalTotalsTrend\(\$\("#totalChart"\), analytics\.totals \|\| \[\], analytics\.snapshotDates\)/);
  assert.match(analytics, /export function buildSnapshotTotalSeries\(/);
});

test("Final result detail pages use the persisted user-configured results columns", () => {
  const app = readFileSync("src/app.js", "utf8");
  const openFinalSnapshotPage = app.match(/async function openFinalSnapshotPage\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(openFinalSnapshotPage, /^async function openFinalSnapshotPage\([^\n]*\) \{\s*await loadInventoryColumnConfig\(\);\s*const pageSize = 100;\s*const result = await database\.loadSnapshotPage/);
  assert.match(openFinalSnapshotPage, /deviceTable\(result\.devices,\s*\{ columnConfig: state\.inventoryColumnConfig, rowNumberOffset: \(result\.page - 1\) \* pageSize \}\)/);
});

test("temporal history gives each request its revision before async cache reads and rejects stale results", () => {
  const app = readFileSync("src/app.js", "utf8");
  const temporal = app.match(/async function renderTemporalStatistics\(force = false\) \{[\s\S]*?\n\}\n\nfunction paintTemporalStatistics/)?.[0] || "";
  const revisionIndex = temporal.indexOf("const revision = ++state.temporalRevision");
  const cacheReadIndex = temporal.indexOf("await database.loadAnalyticsCache");
  assert.ok(revisionIndex >= 0 && revisionIndex < cacheReadIndex, "request order must be recorded before the first asynchronous cache read");
  assert.match(temporal, /await database\.loadAnalyticsCache\([\s\S]*?if \(revision !== state\.temporalRevision\) return;[\s\S]*?cached\?\.windowSignature/);
  assert.doesNotMatch(temporal, /clearExpiredAnalyticsAggregateQueries\("temporal:"\)/);
  assert.match(temporal, /await accumulator\.startSnapshot\(snapshot\);\s*if \(revision !== state\.temporalRevision\) return;/);
  assert.match(temporal, /await accumulator\.finish\(\);\s*if \(revision !== state\.temporalRevision\) return;\s*temporalStage\("Временная статистика: сохранение локального кеша…"\);\s*await database\.saveAnalyticsCache/);
  assert.match(temporal, /await database\.saveAnalyticsCache\([\s\S]*?if \(revision !== state\.temporalRevision\) return;\s*state\.temporalStatistics = result/);
});

test("paged comparison details retain only the currently displayed report", () => {
  const app = readFileSync("src/app.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(app, /function pagedComparisonContent\(comparison\)\s*\{\s*state\.comparisonViews\.clear\(\);\s*const viewId/);
  for (const key of ["modified", "absent", "unchanged"]) {
    assert.equal((app.match(new RegExp(`${key}: \\(\\) => selectDashboardKpiStatus\\("${key}", analytics\\)`, "g")) || []).length, 2);
  }
  for (const key of ["manufacturers", "rooms"]) {
    assert.equal((app.match(new RegExp(`${key}: \\(\\) => showDashboardAggregateDialog\\("${key}", analytics\\)\\.catch\\(showError\\)`, "g")) || []).length, 2);
  }
  assert.match(app, /function showDashboardAggregateDialog\(key, analytics\)[\s\S]*?dashboardAggregateDialogContent\(items, \{ field, offset: 0 \}\)/);
  assert.match(app, /analytics\.dataset\?\.clusters\?\.queryId[\s\S]*?metric: field === "manufacturer" \? "known-vendor" : "occupancy-room"/);
  assert.match(app, /async function loadDashboardAggregatePage\(detail, pageIndex\)[\s\S]*?database\.analyticsAggregateRankedPage\(detail\.queryId, detail\.metric/);
  assert.match(app, /detail\.requestId !== requestId \|\| state\.dashboardAggregateDetail !== detail \|\| state\.analytics !== detail\.analytics/);
  assert.match(app, /if \(detail\.queryId\) \{\s*const pageIndex = Math\.floor\([\s\S]*?loadDashboardAggregatePage\(detail, pageIndex\)/);
  assert.match(app, /data-dashboard-aggregate-page[\s\S]*?dashboardAggregateDialogContent\(detail\.items, detail\)/);
  assert.match(app, /data-dashboard-aggregate-filter[\s\S]*?saveAnalyticsDashboardSettings\(\{ \.\.\.state\.analyticsDashboardSettings, filters \}\)/);
  assert.equal((app.match(/devices: async \(\) => \{\s*const selected = await selectDashboardKpiStatus\("devices", analytics\);\s*if \(selected\) return showDashboardMainDevices\(selected\)\.catch\(showError\);/g) || []).length, 2);
  assert.match(app, /function showDashboardFleetDialog\(analytics\)[\s\S]*?buildDashboardFleetSeries\(analytics, state\.analyticsSnapshotScope\.snapshots, \{ snapshotsAscending: true \}\)/);
  assert.match(app, /function selectDashboardKpiStatus\(key, analytics = state\.analytics\)\s*\{\s*const status = dashboardStatusForKpi\(key\)/);
  const kpiStatusHandler = app.match(/function selectDashboardKpiStatus\(key, analytics = state\.analytics\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(kpiStatusHandler, /state\.dashboardKpiRequest !== requestId/);
  assert.ok(kpiStatusHandler.indexOf("await renderAnalytics(true)") < kpiStatusHandler.indexOf("await showAnalyticsModificationPage(selected"));
  assert.match(kpiStatusHandler, /showAnalyticsAbsencePage\(selected, 0, true\)/);
  assert.doesNotMatch(kpiStatusHandler, /changeReportSettings\.mode/);
  assert.match(app, /async function loadDashboardAbsencePage\(analytics, offset = 0, limit = 100, sharedRequestId = null\)/);
  assert.match(app, /async function loadDashboardChangeGroupPage\(analytics, category, offset = 0, limit = 100\)/);
  assert.match(app, /const comparePage = kind === "added"[\s\S]*?compareFinalModificationEventPage : kind === "unchanged" \? compareFinalUnchangedPage : compareFinalAbsencePage/);
  assert.match(app, /const result = await comparePage\(\s*previousDevices/);
  assert.match(app, /if \(kind === "allDevices"\) \{\s*const result = await compareFinalDevicePage\(\s*\(visit\) => database\.forEachSnapshotChunk\(currentId, visit\),\s*\{ offset, limit, deviceMatches:/);
  assert.match(app, /async function loadDashboardAdditionPage\(analytics, offset = 0, limit = 100, sharedRequestId = null\)/);
  assert.match(app, /async function loadDashboardModificationPage\(analytics, offset = 0, limit = 100, options = \{\}\)/);
  assert.match(app, /async function renderAnalyticsUnchangedPage\(analytics = state\.analytics, offset = 0, dialog = false\)[\s\S]*?const pageAttribute = dialog \? "data-analytics-unchanged-page"/);
  assert.match(app, /const unchangedPage = event\.target\.closest\("\[data-analytics-unchanged-page\]"\)[\s\S]*?renderAnalyticsUnchangedPage\(state\.analytics, Number\(unchangedPage\.dataset\.analyticsUnchangedPage\) \|\| 0, true\)/);
  assert.match(app, /async function loadDashboardComparisonPage\(analytics, kind, offset = 0, limit = 100, options = \{\}, sharedRequestId = null\)/);
  assert.match(app, /compareFinalAdditionPage[\s\S]*const comparePage = kind === "added"/);
  assert.match(app, /compareFinalModificationEventPage[\s\S]*const comparePage = kind === "added"/);
  assert.match(app, /if \(baselineIndex > 0 && baselineId !== currentId\)/);
  assert.equal((app.match(/codecChanges: \(\) => showAnalyticsModificationPage\(analytics, 0, true\)\.catch\(showError\)/g) || []).length, 2);
  assert.match(app, /data-analytics-modified-page=/);
  assert.match(app, /const missingModificationOffsets = page\.rows/);
  assert.match(renderer, /const absentPage = pageData \? absent : absent\.slice\(absentStart/);
  assert.match(renderer, /data-analytics-absence-page=/);
  assert.doesNotMatch(app, /comparisonViews\.size > 32/);
});

test("enrichment resolves the active Previous Final through the bounded identity lookup", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.equal((app.match(/database\.buildPreviousFinalIdentityIndex\(activeSnapshotId, currentDevices(?:, "", \{ readOnly \})?\)/g) || []).length, 2, "both standalone and full enrichment must use bounded lookups into the active baseline");
  assert.match(app, /const activeSnapshotId = await database\.getSetting\("activeSnapshotId", ""\)/);
  assert.doesNotMatch(app, /loadPreviousSnapshotOrEmpty\(activeSnapshotId/);
  assert.doesNotMatch(app, /previous = await database\.activeSnapshot\(\)/);
});

test("enrichment bounds large current-room lookups and releases Smartroom and DDIO indexes after use", () => {
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const roomLookup = enrichment.slice(enrichment.indexOf("const currentRoomTargets ="), enrichment.indexOf("await progress(58, \"Использование предыдущего Final\")"));
  assert.match(enrichment, /MAX_CURRENT_ROOM_TARGET_IDS = 10_000/);
  assert.match(enrichment, /targetIds\.size >= maxTargets[\s\S]*?targetIds\.clear\(\)[\s\S]*?return false[\s\S]*?return exceeded \? null : targetIds/);
  assert.match(roomLookup, /canOffloadCurrentRoomIndex[\s\S]*?appendCurrentRoomEvidencePage\(rows\)[\s\S]*?currentRoomEvidenceForIds\(\[\.\.\.keys\]\)[\s\S]*?roomIndex\.clear\(\)/);
  assert.match(roomLookup, /currentRoomTargets === null[\s\S]*?buildCurrentSmartroomRoomIndexAsync\(devices, \{ signal \}\)[\s\S]*?targetIds: currentRoomTargets[\s\S]*?currentRoomTargets\?\.clear\(\)[\s\S]*?applyDeviceBatches\(devices,[\s\S]*?applySmartroomRoom\(device, currentRoomIndex,[\s\S]*?currentRoomIndex\.clear\(\)/);
  assert.match(app, /appendCurrentRoomEvidencePage: \(page\) => database\.appendFinalCurrentRoomEvidencePage\(stagedDeviceQueryId, page\)/);
  assert.match(app, /currentRoomEvidenceForIds: \(keys\) => database\.finalCurrentRoomEvidenceForIds\(stagedDeviceQueryId, keys\)/);
  const ddioLookup = enrichment.slice(enrichment.indexOf("const ddioIndex = ddio.index"), enrichment.indexOf("await progress(82, \"Производители и модели\")"));
  assert.match(ddioLookup, /applyDeviceBatches\(devices,[\s\S]*?applyDdIoIpWithChanges\(device, ddioIndex\)[\s\S]*?ddioIndex\.clear\(\)[\s\S]*?ddioIndex\.byDeviceId\.clear\(\)/);
});

test("MAC chronology pages saved history events and merges them into calculated Final transitions without collecting history", () => {
  const app = readFileSync("src/app.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /async function openMacHistory\(\{ includeOptionalHostHistory = false, dialogMac = "" \} = \{\}\)/);
  assert.match(app, /createMacTimelineAccumulator\(mac, \{[\s\S]*?dedupeStableEventIds: false,[\s\S]*?retainEvents: false,[\s\S]*?retainHistoryIndex: false,[\s\S]*?retainSnapshotMetadata: false/);
  assert.match(app, /timeline\.addSnapshot\(metadata, matchCount > 1 \? previewCandidates : firstMatch \? \[firstMatch\] : \[\], \{ matchCount, candidatesInScratch: matchCount > 1 \}\)/);
  assert.match(app, /database\.macTimelineAttachHistoryEvent\(queryId, lookupKey, item\.id\)/);
  assert.match(app, /createMacTimelineStandaloneHistoryEvent\(item, context\.snapshot/);
  assert.match(app, /database\.macTimelineSnapshotContext\(queryId, item\.snapshotId, \{ deviceId: item\.deviceId \}\)/);
  assert.match(app, /if \(!deviceContainsNormalizedMac\(device, mac\)\) continue;[\s\S]*?matchCount \+= 1;[\s\S]*?pendingCandidates\.push/);
  assert.match(app, /await database\.forEachSnapshotChunk\(metadata\.id, async \(devices\) =>/);
  assert.doesNotMatch(app.match(/async function openMacHistory\(\{ includeOptionalHostHistory = false, dialogMac = "" \} = \{\}\) \{([\s\S]*?)\n\}/)?.[1] || "", /\.\.\.device\.alternateMacs/);
  assert.match(comparison, /export function deviceContainsNormalizedMac\(device = \{\}, normalizedMac = ""\)/);
  assert.doesNotMatch(app.match(/async function openMacHistory\(\{ includeOptionalHostHistory = false, dialogMac = "" \} = \{\}\) \{([\s\S]*?)\n\}/)?.[1] || "", /snapshots\.push\(/);
  assert.match(comparison, /export function createMacTimelineAccumulator\(mac, \{[\s\S]*?retainEvents = true,[\s\S]*?retainHistoryIndex = true,[\s\S]*?retainSnapshotMetadata = true,[\s\S]*?onEvent = null,[\s\S]*?onEventPatched = null/);
  assert.match(app, /database\.forEachMacHistoryPage\(mac, async \(page\) =>/);
  assert.match(app, /renderMacHistory\(queryId, summary, \{ dialog, isCurrent \}\)/);
  assert.match(html, /id="macTimelineSummary"/);
  assert.match(html, /id="macAppearancesPanel"/);
  assert.match(renderer, /export function macTimelineSummaryContent\(/);
  assert.match(renderer, /export function macTimelineAppearancesContent\(/);
  assert.match(renderer, /data-mac-appearance-page=/);
  assert.match(renderer, /export function macTimelineSummaryStatsContent\(/);
  assert.match(renderer, /export function macTimelineCandidateRowsContent\(/);
  assert.match(renderer, /data-mac-candidate-load=/);
  assert.match(renderer, /export function macTimelineContent\(events = \[\], \{ page = 1, pageSize = 100, alreadyOrdered = false, total = events\.length, prePaged = false/);
  assert.match(renderer, /data-mac-timeline-page=/);
  assert.match(app, /database\.appendMacTimelinePage\(queryId, rows, \{ snapshots, lookups, candidates \}\)/);
  assert.match(app, /database\.macTimelineCandidatePage\(queryId, candidateButton\.dataset\.macCandidateLoad, \{ offset, limit: 100 \}\)/);
  assert.match(database, /async macTimelineCandidatePage\(queryId, snapshotId, \{ offset = 0, limit = 100 \} = \{\}\)/);
  assert.match(database, /metric: "candidate-id"/);
  assert.match(app, /database\.macTimelineHasSnapshotStatus\(queryId, snapshotId, expectedStatus\)/);
  assert.match(app, /database\.finalizeMacTimelineQuery\(queryId\)/);
  assert.match(app, /database\.macTimelinePage\(queryId, \{ page: timelinePage, limit: pageSize \}\)/);
  assert.match(app, /macTimelineContent\(events, \{ page: timelinePage, pageSize, alreadyOrdered: true, total: page\.total, prePaged: true/);
  assert.match(app, /pageSize: 100/);
  assert.doesNotMatch(app, /const storedHistory = \[\]/);
});

test("device appearance history retains only fields consumed by its tables and exports", () => {
  const app = readFileSync("src/app.js", "utf8");
  const moduleSource = readFileSync("src/core/device-analytics.js", "utf8");
  assert.match(app, /collectDeviceAppearances\(/);
  assert.match(moduleSource, /device: match\.device \? compactDeviceAppearance\(match\.device\) : null/);
  assert.match(moduleSource, /export function compactDeviceAppearance\(device = \{\}\)/);
  assert.match(moduleSource, /const APPEARANCE_DEVICE_FIELDS = Object\.freeze\(\[/);
  const stats = moduleSource.slice(moduleSource.indexOf("export function deviceAnalyticsHistoryStats"), moduleSource.indexOf("export function deviceAnalyticsTxt"));
  assert.doesNotMatch(stats, /\.map\(|\.filter\(/);
  assert.match(stats, /for \(const row of appearances\)/);
});

test("Final analytics change table exposes accessible category tabs with per-event paging", () => {
  const app = readFileSync("src/app.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(app, /function renderAnalyticsChangeCategories\(/);
  assert.match(app, /dashboardChangeDeviceGroupsContent\(page\.rows\)/);
  assert.match(app, /loadDashboardChangeGroupPage\(analytics, selected, offset, 100\)/);
  assert.match(app, /kind === "modifiedGroups" \? compareFinalModificationDeviceGroupPage/);
  assert.match(app, /\["all", "critical", "modified"\]\.includes\(selected\)/);
  assert.match(app, /criticalModifiedDeviceCount/);
  assert.match(app, /Группы изменений не совпали с точным количеством событий/);
  assert.match(renderer, /export function dashboardChangeDeviceGroupsContent\(/);
  assert.match(renderer, /<details class="change-device-group">/);
  assert.match(renderer, /device\.address/);
  assert.match(app, /data-change-category=/);
  assert.match(app, /pageComparisonChanges\(comparison, selected, \{ offset, limit: 100 \}\)/);
  assert.match(app, /addEventListener\("keydown", \(event\) => \{/);
  assert.match(app, /data-change-page=/);
  assert.match(app, /const reportUsesPeriod = state\.changeReportSettings\.mode === "period"/);
  assert.match(app, /renderAnalyticsStatusRoster\(analytics, analytics\.dashboardFilters\.status\)[\s\S]*?renderAnalyticsChangeCategories\(analytics\.comparison\)/);
  assert.match(app, /async function renderAnalyticsStatusRoster\(/);
  assert.match(app, /data-status-roster-page=/);
});

test("change report mode is loaded from and saved to IndexedDB instead of reverting to Final comparison", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="changeReportModeSelect"[\s\S]*?value="period"/);
  assert.match(app, /getSetting\("changeReportSettings", \{\}\)/);
  assert.match(app, /setSetting\("changeReportSettings", state\.changeReportSettings\)/);
  assert.match(app, /if \(reportUsesPeriod\) return renderPeriodChangeCategory\(category \?\? state\.comparisonChangeCategory\)/);
  assert.match(app, /periodHistoryFilters\(category, settings, dashboardFilters\)/);
  assert.match(app, /JSON\.stringify\(\[settings\.from, settings\.to, dashboardFilters\.query, dashboardFilters\.manufacturer, dashboardFilters\.room, state\.temporalDataRevision\]\)/);
  assert.match(app, /database\.historyChangeCategoryCounts\(periodHistoryFilters\("", settings, dashboardFilters\), \{ scope: state\.analyticsSnapshotScope \}\)/);
  assert.match(app, /database\.historySearchPage\(periodHistoryFilters\(category, settings, dashboardFilters\), \{ cursor: current\.cursor, limit: 100, scope: state\.analyticsSnapshotScope \}\)/);
});

test("historical address evidence is read in bounded lookup and UI pages", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(database, /async forEachSwitchAddressEvidenceForIps\(ips = \[\], visit = \(\) => \{\}\)[\s\S]*?index\.openCursor\(IDBKeyRange\.only\(ip\)\)/);
  assert.doesNotMatch(database, /switchAddressEvidence\(\)[\s\S]*?getAll\(\)/);
  assert.match(app, /createHistoricalAddressAccumulator\(\)/);
  assert.match(app, /createHistoricalAddressDeviceSummaryAccumulator\(\)/);
  assert.match(app, /createAppliedSmartroomMappingSummaryAccumulator\(\)/);
  assert.match(app, /onDevicePage: \(page\) => \{\s*historicalAddressSummary\.add\(page\);\s*appliedSmartroomSummary\.add\(page\);\s*\}/);
  assert.match(app, /database\.forEachSwitchAddressEvidenceForIps\(ips, \(record\) => accumulator\.add\(record\)\)/);
  assert.match(database, /async switchAddressEvidenceIpsPage\(offset = 0, limit = 100, candidateIps = null\)[\s\S]*?openKeyCursor\(null, "nextunique"\)/);
  assert.match(database, /candidateIps = null\)[\s\S]*?candidates\.has\(cursor\.key\)/);
  assert.match(app, /loadHistoricalAddressIndex: async \(ips\)/);
  assert.doesNotMatch(app, /database\.forEachSwitchAddressEvidence\(\(record\)/);
  assert.match(app, /retainHistoricalAddressIndex: false/);
  assert.match(app, /async function loadHistoricalAddressDetailsPage\(candidateIps, offset = 0, limit = 100\)[\s\S]*?switchAddressEvidenceIpsPage\(offset, limit, candidateIps\)/);
  const historicalAddress = app.match(/function historicalAddressDetails\([\s\S]*?(?=function historicalSmartroomDetails)/)?.[0] || "";
  assert.match(historicalAddress, /function historicalAddressDetails\(appliedCount, page\)/);
  assert.doesNotMatch(historicalAddress, /\.values\(\)/);
  assert.match(historicalAddress, /loadHistoricalAddressDetailsPage\(candidateIps, nextOffset\)/);
  assert.match(app, /bindHistoricalAddressPager\(\$\("#enrichmentSummary \[data-historical-address-details\]"\)/);
});

test("learned models are fetched by exact MAC for missing model fields instead of loading the full store", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  assert.match(database, /async knownModelsForMacs\(macs = \[\]\)[\s\S]*?store\.get\(mac\)/);
  assert.doesNotMatch(database, /async knownModels\(\)[\s\S]*?getAll\(\)/);
  assert.match(app, /loadKnownModels: \(macs\) => database\.knownModelsForMacs\(macs\)/);
  assert.match(enrichment, /KNOWLEDGE_LOOKUP_BATCH_SIZE = 500/);
  assert.match(enrichment, /applyLocalVendorModelKnowledgeBatches\([\s\S]*?loadKnownModels,[\s\S]*?await loadKnownModels\(missingModelMacs\)/);
});

test("historical Smartroom room mappings are fetched only for devices needing a room", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  assert.match(database, /async smartroomRoomMappingsForIds\(ids = \[\]\)[\s\S]*?smartroomRoomMappingPagesForIds\(ids\)/);
  assert.match(database, /async \*smartroomRoomMappingPagesForIds\(ids = \[\], \{ signal \} = \{\}\)[\s\S]*?for \(let offset = 0; offset < keys\.length; offset \+= INDEXED_DB_KEY_READ_BATCH_SIZE\)[\s\S]*?signal\?\.addEventListener\("abort", abort, \{ once: true \}\)[\s\S]*?yield records[\s\S]*?signal\?\.removeEventListener\("abort", abort\)/);
  assert.match(database, /INDEXED_DB_KEY_READ_BATCH_SIZE = 250/);
  assert.match(app, /async function loadHistoricalRoomIndexFromDatabase\(database, ids, \{ signal \} = \{\}\)[\s\S]*?for await \(const page of database\.smartroomRoomMappingPagesForIds\(ids, \{ signal \}\)\) buildSmartroomRoomIndex\(page, index\)/);
  assert.match(app, /loadHistoricalRoomIndex: \(ids, options\) => loadHistoricalRoomIndexFromDatabase\(database, ids, options\)/);
  assert.match(database, /async visitLegacySmartroomRoomMappingsForIds\(ids = \[\], visit, \{ signal \} = \{\}\)[\s\S]*?visit\(cursor\.value\)[\s\S]*?signal\?\.aborted/);
  assert.match(app, /async function loadImportedRoomIndexFromDatabase\(database, ids, \{ signal \} = \{\}\)[\s\S]*?visitLegacySmartroomRoomMappingsForIds\(ids, \(record\) => accumulator\.accept\(record\), \{ signal \}\)/);
  assert.match(app, /loadImportedSmartroomRoomIndex: \(ids, options\) => loadImportedRoomIndexFromDatabase\(database, ids, options\)/);
  assert.match(enrichment, /const page = await loadIndex\(\[\.\.\.keys\], \{ signal \}\)/);
  assert.match(enrichment, /async function loadDeviceIndexInBatches\(devices, needsLookup, keyFor, loadIndex, \{ retain = true, apply = null, pageKeyFor = null, signal \} = \{\}\)[\s\S]*?forEachDevicePage\(devices, async \(rows\)[\s\S]*?keys\.add\(key\)[\s\S]*?loadIndex\(\[\.\.\.keys\], \{ signal \}\)[\s\S]*?pageKeyFor\(key\)[\s\S]*?writeBack: \(_rows, result\) => Boolean\(apply && result\?\.changed === true\)/);
  assert.match(enrichment, /applyVendorDetectionAsync\(devices,\s*\{\s*\.\.\.detectorSettings,\s*inferenceProfile: historySettings\.precedenceProfile,\s*\}, \{ signal \}\)/);
  assert.match(enrichment, /loadDeviceIndexInBatches\([\s\S]*?\(device\) => !text\(device\.room\) && text\(device\.smartroomId\)/);
  assert.match(enrichment, /loadDeviceIndexInBatches\([\s\S]*?\(device\) => historicalAddressAllowed\(device\) && \(!text\(device\.address\) \|\| isFloorOnlyAddress\(device\.address\)\) && text\(device\.switchIp\)/);
  assert.doesNotMatch(app, /buildSmartroomRoomIndex\(await database\.smartroomRoomMappings\(\)\)/);
});

test("conflicting imported Smartroom room mappings remain visible in the enrichment summary", () => {
  const app = readFileSync("src/app.js", "utf8");
  const mapping = readFileSync("src/core/historical-mapping.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  assert.match(mapping, /for \(const \[key, value\] of candidates\) \{[\s\S]*?const room = value\.rooms\.size === 1 \? value\.rooms\.values\(\)\.next\(\)\.value : "";[\s\S]*?candidates\.set\(key, \{[\s\S]*?status: room \? "confirmed" : "review"/);
  assert.doesNotMatch(mapping, /new Map\(\[\.\.\.candidates\]\.map/);
  assert.match(mapping, /byIp\.set\(switchIp, \{[\s\S]*?status: confirmed \? "confirmed" : "review"/);
  assert.match(mapping, /const alternatives = candidates;\s*alternatives\.shift\(\);/);
  assert.doesNotMatch(mapping, /candidates\.slice\(1\)\.map/);
  assert.match(mapping, /mapping\.status !== "confirmed"/);
  assert.match(enrichment, /importedSmartroomRoomIndex: retainSmartroomRoomEvidence \? effectiveImportedRoomIndex : null/);
  assert.match(enrichment, /retain: retainRoomEvidence,[\s\S]*?apply: retainRoomEvidence \? null : \(device, suggestion\)/);
  assert.match(enrichment, /retain: retainRoomEvidence,[\s\S]*?apply: retainRoomEvidence \? null : \(device, mapping\)/);
  assert.match(app, /retainSmartroomRoomEvidence: includeSwitchIpReport/);
  assert.match(app, /function importedSmartroomDetails\(index, appliedCount, offset = 0, expanded = false\)/);
  assert.match(app, /function bindMappingIndexPager\(container, selector, dataKey, renderPage\)/);
  assert.match(app, /mappingIndexPage\(index, \{ offset, limit: 100 \}\)/);
  assert.match(app, /page\.reviewCount\.toLocaleString\("ru-RU"\)/);
  assert.match(app, /Конфликт · нужна проверка/);
  assert.match(app, /importedSmartroomDetails\(result\.importedSmartroomRoomIndex, appliedSmartroomSummary\.importedCount\)/);
});

test("custom MAC5 rules are fetched by current MAC prefixes instead of loading the full rule store", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  assert.match(database, /async mac5ModelsForMacs\(macs = \[\]\)[\s\S]*?store\.get\(prefix\)/);
  assert.match(app, /loadMac5Models: \(macs\) => database\.mac5ModelsForMacs\(macs\)/);
  assert.match(enrichment, /async function applyLocalVendorModelKnowledgeBatches\([\s\S]*?loadMac5Models,[\s\S]*?await loadMac5Models\(remainingModelMacs\)/);
  assert.match(enrichment, /applyLocalVendorModelKnowledgeBatches\(devices,[\s\S]*?loadMac5Models: typeof loadMac5Models/);
  assert.doesNotMatch(app, /new Map\(\(await database\.mac5Models\(\)\)/);
});

test("custom OUI prefixes are fetched only for current devices missing a vendor", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  assert.match(database, /async ouiRulesForMacs\(macs = \[\]\)[\s\S]*?store\.get\(prefix\)/);
  assert.match(database, /async ouiIndexForMacs\(macs = \[\]\)[\s\S]*?ouiRulesForMacs\(macs\)/);
  assert.doesNotMatch(database, /async ouiIndex\(\)[\s\S]*?getAll\(\)/);
  assert.match(app, /loadOuiIndex: async \(macs\) => vendorDetectorSettings\.enabled && vendorDetectorSettings\.useOui3[\s\S]{0,180}createOuiIndexOverlay\(bundledOuiIndex, await database\.ouiRulesForMacs\(macs\)\)/);
  assert.match(enrichment, /applyKnowledgeLookupBatches\([\s\S]*?\(device\) => !text\(device\.manufacturer\)/);
});

test("every delimited import screen allows TXT files", () => {
  const html = readFileSync("index.html", "utf8");
  for (const id of [
    "singleFileInput", "compareFile0Input", "compareFile1Input", "multiCompareFilesInput",
    "mainFileInput", "smartroomFileInput", "ddioFileInput", "batchMainInput", "batchSmartroomInput", "batchDdIoInput",
  ]) {
    const input = html.match(new RegExp(`<input\\b[^>]*\\bid="${id}"[^>]*>`))?.[0] || "";
    assert.match(input, /accept="[^"]*\.txt/ , `${id} must allow TXT files`);
  }
});

test("single-file XLSX analysis exposes a selectable worksheet", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="singleSheetPicker"[\s\S]*?id="singleSheetSelect"/);
});

test("single-file ambiguity UI uses the escaped bounded candidate comparison", () => {
  const app = readFileSync("src/app.js", "utf8");
  const render = readFileSync("src/ui/render.js", "utf8");
  assert.match(app, /identityCandidateComparisonMarkup\(item\.device, item\.candidates, \{ incomingLabel: "Строка файла" \}\)/);
  assert.match(render, /normalized\.length > 300/);
  assert.match(render, /escapeHtml\(incomingValue \|\| "—"\)/);
});

test("single-file analysis history persists, searches, restores, exports, and deletes saved reports", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  for (const id of ["toggleSingleAnalysisHistoryButton", "singleAnalysisHistoryForm", "singleAnalysisHistoryRows", "previousSingleAnalysisHistoryPage", "nextSingleAnalysisHistoryPage"]) assert.match(html, new RegExp(`id="${id}"`));
  const historyToggle = /\$\("#toggleSingleAnalysisHistoryButton"\)\.addEventListener\("click", \(\) => \{([\s\S]*?)\n  \}\)/.exec(app)?.[1] || "";
  assert.match(historyToggle, /renderSingleAnalysisHistory\(\)\.catch\(showError\)/);
  assert.match(app, /database\.saveSingleAnalysis\(\{ filename: file\.name, sheetName: state\.singleFile\.sheetName, result, deviceStore: stagedDeviceStore\?\.count \? stagedDeviceStore : null, processedAt,[\s\S]*?onProgress:/);
  assert.match(app, /consumeDevices: true/);
  assert.match(app, /database\.attachSingleAnalysisSnapshot\(savedAnalysis\.id, finalSnapshot\.id\)/);
  assert.match(app, /database\.listSingleAnalyses\(\{ query: history\.query, page: history\.page, limit: 25 \}\)/);
  assert.match(app, /database\.loadSingleAnalysis\(id, \{ previewOnly: true \}\)/);
  assert.match(app, /database\.singleAnalysisDevicesPage\(result\.singleAnalysisId, \{ offset: \(requestedPage - 1\) \* pageSize, limit: pageSize \}\)/);
  assert.match(app, /data-single-analysis-device-page/);
  assert.match(app, /singleFileDevicesCsvBatchChunks\(database\.singleAnalysisDeviceChunks\(result\.singleAnalysisId\)\)/);
  assert.match(app, /const devices = result\?\.singleAnalysisId \? singleAnalysisDevices\(result\.singleAnalysisId\) : currentSingleAnalysisDevices\(result\);[\s\S]*?devices: streamJsonArray\(devices\)/);
  assert.match(app, /result\.devices = previewDevices/);
  assert.match(app, /Полный результат анализа сохранён в истории и доступен для экспорта/);
  assert.match(app, /database\.deleteSingleAnalysis\(id\)/);
  assert.match(database, /async saveSingleAnalysis\(/);
  assert.match(database, /async loadSingleAnalysis\(/);
  assert.match(database, /async singleAnalysisDevicesPage\(/);
  assert.match(database, /async \*singleAnalysisDeviceChunks\(id\)/);
});

test("two-file comparison exposes CSV, JSON, Excel, and TXT exports", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  for (const [id, label] of [
    ["exportFileCompareCsvButton", "Экспорт CSV"],
    ["exportFileCompareJsonButton", "Экспорт JSON"],
    ["exportFileCompareXlsxButton", "Экспорт Excel"],
    ["exportFileCompareTxtButton", "Экспорт TXT"],
  ]) assert.match(html, new RegExp(`id="${id}"[^>]*>${label}`));
  const csvHandler = /exportFileCompareCsvButton"\)\.addEventListener\("click", async \(\) => \{([\s\S]*?)\n  \}\);/.exec(app)?.[1] || "";
  assert.match(csvHandler, /fileComparisonCsvChunksFromPlan\(requireFileComparisonPlan\(analysis\), state\.ouiFormats\)/);
  assert.doesNotMatch(csvHandler, /fileComparisonCsvChunksFromDevices|before\.devices|after\.devices/);
  const runFileCompare = /async function runFileCompare\(\) \{([\s\S]*?)\n\}/.exec(app)?.[1] || "";
  assert.match(runFileCompare, /assertFilePairCapacity\(state\.fileCompare\.files\)/);
  assert.ok(runFileCompare.indexOf("assertFilePairCapacity(state.fileCompare.files)") < runFileCompare.indexOf("analyzeFileCompareInputIntoStage(0"), "preflight both complete source files before staging the first roster");
  const fileCompareAnalyzer = /async function analyzeFileCompareInputIntoStage\([\s\S]*?\n\}/.exec(app)?.[0] || "";
  assert.doesNotMatch(fileCompareAnalyzer, /if \(!isStreamableTableFile\(file\)\)/, "pre-materialized file adapters can use cached rows without a slice method");
  assert.match(fileCompareAnalyzer, /const batches = table\.preview \|\| table\.rowsConsumed \|\| !Array\.isArray\(table\.rows\)[\s\S]*?consumeStoredTableRows\(table, \{ batchSize: 500 \}\)[\s\S]*?analyzeSingleFileBatchesIntoStore\(table\.headers, batches/);
  assert.match(fileCompareAnalyzer, /readTableRowBatches\(file,\s*\{[\s\S]*?sheetName: table\.sheet \|\| ""[\s\S]*?batchSize: 500/);
  for (const [option, value] of [["retainSourceRows", "false"], ["retainDiagnosticSamples", "false"], ["compactDevices", "true"]]) {
    assert.match(fileCompareAnalyzer, new RegExp(`${option}: ${value}`), `file comparison staging sets ${option} to ${value}`);
  }
  assert.match(app, /async function runFileCompare\(\)[\s\S]*?analyzeFileCompareInputIntoStage\(0, \{ controller, stageStart: 2 \}\)[\s\S]*?analyzeFileCompareInputIntoStage\(1, \{ controller, stageStart: 50 \}\)[\s\S]*?createStagedMultiFileComparisonPlan\(before\.deviceStore, after\.deviceStore,[\s\S]*?\{ all: true \}/);
  assert.match(app, /function streamFromAsyncIterable\(iterable\)\s*\{\s*return readableTextStreamFromIterable\(iterable\);/);
  assert.match(app, /result\.unchangedCount \?\? result\.unchanged\.length/);
  for (const format of ["Json", "Xlsx", "Txt"]) {
    const handler = new RegExp(`exportFileCompare${format}Button"\\)\\.addEventListener\\("click"[\\s\\S]*?\\n  \\}\\);`).exec(app)?.[0] || "";
    assert.match(handler, format === "Json" ? /fileComparisonJsonFromPlan\(requireFileComparisonPlan\(analysis\), \{ signal: controller\.signal \}\)/
      : format === "Xlsx" ? /fileComparisonXlsxRows\(analysis\)/ : /fileComparisonTxtChunks\(analysis\)/, `${format} export streams comparison rows from source devices`);
    if (format === "Json") {
      assert.match(handler, /fileComparisonJsonFromPlan\(requireFileComparisonPlan\(analysis\)/,
        "JSON export requires a staged plan");
      assert.doesNotMatch(handler, /analyzeFileCompareInput|fileComparisonJsonFromDevices|before\.devices|after\.devices/,
        "JSON export must never fall back to complete in-memory source rosters");
    }
  }
  assert.match(csvHandler, /showSaveFilePicker/);
  assert.match(csvHandler, /writeReadableStreamToWritable\(stream, await handle\.createWritable\(\)\)/);
  assert.doesNotMatch(csvHandler, /const records\s*=\s*\[/);
  const resultRenderer = /function renderFileCompareResult\(analysis\) \{([\s\S]*?)\n\}/.exec(app)?.[1] || "";
  assert.match(resultRenderer, /fileComparisonRowsPagesFromPlan\(requireFileComparisonPlan\(analysis\), pageRequests/);
  assert.doesNotMatch(resultRenderer, /fileComparisonRowsPagesFromDevices|before\.devices|after\.devices/);
  assert.match(resultRenderer, /ambiguousPage\.rows\.map/);
  assert.doesNotMatch(resultRenderer, /\[\.\.\.fileComparisonExportRows/);
  for (const name of ["fileComparisonXlsxRows", "fileComparisonTxtChunks"]) {
    const stream = new RegExp(`async function\\* ${name}\\(analysis\\) \\{([\\s\\S]*?)\\n\\}`).exec(app)?.[1] || "";
    assert.match(stream, /fileComparisonExportRowsFromPlan\(requireFileComparisonPlan\(analysis\)/);
    assert.doesNotMatch(stream, /fileComparisonExportRowsFromDevices|before\.devices|after\.devices/);
  }
  assert.match(app, /function requireFileComparisonPlan\(analysis\)[\s\S]*?throw new Error\("План сравнения недоступен/);
  assert.match(app, /FILE_COMPARE_PAGE_SIZES = \[25, 50, 100, 250, 500, 1_000\]/);
  assert.match(app, /data-file-comparison-page/);
  assert.match(app, /data-file-comparison-page-size/);
});

test("IP mapping import exposes manual switch-IP and address column selection", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const mapping = readFileSync("src/core/ip-mapping.js", "utf8");
  assert.match(html, /id="ipMappingImportPanel"/);
  assert.match(app, /id="ipMappingImportSwitchColumn"/);
  assert.match(app, /id="ipMappingImportAddressColumn"/);
  assert.match(app, /importIpMappings\(file,\s*\{/);
  assert.match(mapping, /if \(!partial\.has\(subnet\)\) partial\.set\(subnet, item\);[\s\S]*?else if \(partial\.get\(subnet\)\?\.address !== item\.address\) partial\.set\(subnet, null\)/);
  assert.doesNotMatch(mapping, /subnetCandidates|new Map\(\[\.\.\.subnet/);
});

test("IP mapping export exposes CSV, JSON and streamed Excel formats", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const mapping = readFileSync("src/core/ip-mapping.js", "utf8");
  assert.match(html, /id="exportIpMappingsButton"[^>]*>Экспорт CSV/);
  assert.match(html, /id="exportIpMappingsJsonButton"[^>]*>Экспорт JSON/);
  assert.match(html, /id="exportIpMappingsXlsxButton"[^>]*>Экспорт Excel/);
  assert.match(app, /ipMappingsJson\(mappings\)/);
  assert.match(app, /createXlsxWorkbookStream\(ipMappingsXlsxSheets\(mappings\)\)/);
  assert.match(mapping, /export function ipMappingsJson/);
  assert.match(mapping, /export function ipMappingsXlsxSheets/);
});

test("IP mapping deletion reads and writes the current settings value atomically", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const renderer = /async function renderIpMappings\(\) \{([\s\S]*?)\n\}\n\nasync function prepareIpMappingImport/.exec(app)?.[1] || "";
  assert.match(renderer, /database\.deleteIpAddressMapping\(button\.dataset\.deleteIpMapping\);\s*await renderIpMappings\(\);\s*await synchronizeDataDirectoryArchive\(\)[\s\S]*?catch\(showError\)/);
  assert.match(database, /async deleteIpAddressMapping\(switchIp\)[\s\S]*?settings\.get\("ipAddressMappings"\)[\s\S]*?settings\.put\(\{ key: "ipAddressMappings", value: serializable\(mappings\) \}\)/);
});

test("IP mapping imports and auto-detection merge atomically without losing concurrent or manual rules", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(app, /const importedRecords = async function\* \(\)[\s\S]*?yield \{ switchIp, address, source: `Файл: \$\{file\.name\}` \}[\s\S]*?database\.mergeIpAddressMappings\(importedRecords\(\)\)/);
  assert.match(app, /database\.mergeIpAddressMappings\(detected, \{ overwriteExisting: false, expectedAddressReset: addressReset \}\)/);
  assert.match(database, /async mergeIpAddressMappings\(records, \{ overwriteExisting = true \} = \{\}\)[\s\S]*?for await \(const record of records \|\| \[\]\)[\s\S]*?settings\.get\("ipAddressMappings"\)[\s\S]*?if \(overwriteExisting \|\| !byIp\.has\(switchIp\)\)[\s\S]*?settings\.put\(\{ key: "ipAddressMappings", value: serializable\(merged\) \}\)/);
});

test("source mapping review shows confidence, sample evidence and strong identity guidance", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  assert.match(app, /detectMappingReport\(table\.headers, table\.rows, role\)/);
  assert.match(app, /batchMappingProblems\("main", state\.mappings\.main,/);
  assert.match(app, /Проверьте сопоставление перед обогащением/);
  assert.match(app, /совпадение \$\{detail\?\.recommendedConfidence/);
  assert.match(app, /примеры:/);
  assert.match(app, /Сильный идентификатор не выбран/);
  assert.match(importer, /export function detectMappingReport/);
  assert.match(importer, /validDdIoPair/);
});

test("OUI import exposes manual prefix and vendor column selection", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const registry = readFileSync("src/core/ieee-registry.js", "utf8");
  assert.match(html, /id="ouiImportPanel"/);
  assert.match(app, /id="ouiPrefixColumn"/);
  assert.match(app, /id="ouiVendorColumn"/);
  assert.match(app, /importOui\(file,\s*\{/);
  assert.match(app, /prefix: normalizeOuiPrefix\(row\[prefixIndex/);
  assert.match(registry, /\[10, 9, 8, 7, 6\]/);
});

test("streamed OUI imports commit each normalized row batch without retaining the full file", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importBody = app.match(/async function importOui\(file, columns\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(importBody, /for await \(const rows of readTableRowBatches\(file, \{ batchSize: 500, signal: controller\.signal \}\)\)/);
  assert.match(importBody, /const records = ouiRecords\(\{ headers: table\.headers, rows \}, columns\);[\s\S]*?await database\.importOui\(records\);[\s\S]*?imported \+= records\.length/);
  assert.match(importBody, /error\?\.name !== "AbortError"/);
  assert.match(importBody, /сохранено \$\{imported\.toLocaleString\("ru-RU"\)\} префиксов/);
  assert.match(app, /function cancelActiveProcess\(\)\s*\{\s*const aborted = abortActiveControllers\(/);
  assert.doesNotMatch(importBody, /records\.push\(\.\.\.ouiRecords/);
});

test("bundled IEEE seeding migrates by registry version in bounded batches without replacing local rules", () => {
  const app = readFileSync("src/app.js", "utf8");
  const initializeBody = app.match(/async function ensureBundledOui\([^\n]*\) \{([\s\S]*?)\n\}/)?.[1] || "";
  const registryLoader = app.match(/async function loadBundledIeeeRegistry\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  const database = readFileSync("src/data/database.js", "utf8");
  const builder = readFileSync("scripts/build-portable.mjs", "utf8");
  const legacyOui = readFileSync("src/core/legacy-oui-seed.js", "utf8");
  assert.match(initializeBody, /all-assignment-lengths-v1/);
  assert.match(initializeBody, /previousVersion === "2026\.10" && currentOuiSource === "Встроенный IEEE OUI"[\s\S]*?overwriteSources\.push\("Пользовательский справочник"\)/);
  assert.match(initializeBody, /previousVersion === LEGACY_OUI_SEED_VERSION && currentOuiSource !== "Встроенный IEEE OUI"[\s\S]*?legacyOuiSeedMatchMap\(\)/);
  assert.match(initializeBody, /for \(const records of ieeeOuiRecordBatches\(registry, \{ batchSize: 500 \}\)\)/);
  assert.match(initializeBody, /database\.importOui\(records, \{ overwriteSources, legacySeedMatches \}\)/);
  assert.match(initializeBody, /if \(!currentOuiSource\) await database\.setSetting\("ouiSource", "Встроенный IEEE OUI"\)/);
  assert.match(initializeBody, /setSetting\("bundledOuiVersion", version\)/);
  assert.match(registryLoader, /validateIeeeRegistry\(registry\)/);
  assert.ok(registryLoader.indexOf("validateIeeeRegistry(registry)") < registryLoader.indexOf("bundledIeeeRegistry = registry"));
  const ieeeCore = readFileSync("src/core/ieee-registry.js", "utf8");
  assert.match(ieeeCore, /export function validateIeeeRegistry\(registry = \{\}\)/);
  assert.match(ieeeCore, /expectedRows = \{ "6": counts\["MA-L"\], "7": counts\["MA-M"\], "9": counts\["MA-S"\] \+ counts\.IAB \}/);
  assert.match(ieeeCore, /const prefixes = \["6", "7", "9"\]/);
  assert.match(ieeeCore, /source\.sha256/);
  assert.match(database, /async importOui\(records, \{ overwriteExisting = true, overwriteSources = null, legacySeedMatches = null \} = \{\}\)[\s\S]*?legacySeedMatches\?\.get\?\.\(prefix\) === text\(existing\.vendor\)/);
  assert.match(legacyOui, /LEGACY_OUI_SEED_VERSION = "2026\.10"/);
  assert.match(legacyOui, /prefix: "B4DB91", oldVendor: "CELESTICA INC\."/);
  assert.doesNotMatch(builder, /assets\/oui\.csv|__MAC_ANALYZER_OUI_CSV__/);
  assert.match(builder, /assets\/ieee-vendor-registry\.json/);
  assert.match(builder, /__MAC_ANALYZER_IEEE_REGISTRY__/);
});

test("Inventory view exposes full XLSX export with a progress status", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="exportInventoryXlsxButton"/);
  assert.match(html, /id="inventoryExportStatus"[^>]*aria-live="polite"/);
});

test("full Inventory XLSX waits for every streamed row before committing the download", () => {
  const app = readFileSync("src/app.js", "utf8");
  const start = app.indexOf("async function exportInventoryXlsx()");
  const end = app.indexOf("\nasync function exportDatabase()", start);
  const exportBody = app.slice(start, end);
  const downloadAt = exportBody.indexOf("await downloadReadableStream(");
  const exportedAt = exportBody.lastIndexOf("const exported = inventoryExport.exported");
  assert.ok(downloadAt >= 0 && exportedAt > downloadAt, "the async sheet iterator must be consumed before reading its final exported count");
  assert.match(exportBody, /new globalThis\.TransformStream\(\{\s*async flush\(\)[\s\S]*?await database\.inventoryCount\(\)[\s\S]*?inventoryExport\.exported[\s\S]*?throw new Error/);
  assert.match(exportBody, /createXlsxWorkbookStream\(inventoryExport\.sheets\)\.pipeThrough\(validation\)/);
  assert.match(browserSmoke, /--inventory-export-only[\s\S]*?#exportInventoryXlsxButton[\s\S]*?indexedDbInventoryCount/);
});

test("filtered Inventory CSV export streams keyset pages with the visible column set", () => {
  const app = readFileSync("src/app.js", "utf8");
  const actions = readFileSync("src/core/table-actions.js", "utf8");
  const exportBody = app.match(/async function exportSearchCsv\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(exportBody, /visibleInventoryColumns\(state\.inventoryColumnConfig\)/);
  assert.match(exportBody, /database\.inventoryPage\(\{ afterId, limit \}\)/);
  assert.match(exportBody, /inventorySearchExportMatcher\(query\)/);
  assert.match(exportBody, /readableTextStreamFromIterable\(iterable\)/);
  assert.match(exportBody, /downloadReadableStream\("devices\.csv", stream, mime, "Inventory CSV"\)/);
  assert.doesNotMatch(exportBody, /showSaveFilePicker|Response\(stream\)\.blob\(\)/);
  assert.doesNotMatch(exportBody, /forEachInventory|const parts =|new Blob\(parts/);
  assert.match(actions, /page\.rows\[index\] = null/);
  assert.match(actions, /const chunk = `\$\{lines\.join\("\\r\\n"\)\}\\r\\n`/);
});

test("filtered Inventory clipboard uses a bounded TSV stream instead of retaining all output chunks", () => {
  const app = readFileSync("src/app.js", "utf8");
  const actions = readFileSync("src/core/table-actions.js", "utf8");
  const copyBody = app.match(/async function copyFilteredInventory\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(app, /import \{ inventorySearchCsvChunks, inventorySearchTsvChunks, tableRowsTsv, tableRowsTsvChunks \} from "\.\/core\/table-actions\.js"/);
  assert.match(copyBody, /inventorySearchTsvChunks\(/);
  assert.match(copyBody, /readPage: \(\{ afterId, limit \}\) => database\.inventoryPage\(\{ afterId, limit \}\)/);
  assert.match(copyBody, /cellText: \(device, key, rowNumber\) => inventoryCellText\(device, key, rowNumber\)/);
  const clipboardBody = app.match(/async function copyTsvStreamToClipboard\(chunks, controller\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(clipboardBody, /readableTextStreamFromIterable\(chunks, \{ signal: controller\.signal \}\)/);
  assert.match(clipboardBody, /new globalThis\.Response\(stream, \{ headers: \{ "Content-Type": "text\/plain;charset=utf-8" \} \}\)\.blob\(\)/);
  assert.match(clipboardBody, /controller\.abort\(error\)/);
  assert.doesNotMatch(copyBody, /TableTsvCollector|forEachInventory|const parts = \[\]/);
  assert.match(actions, /export async function\* inventorySearchTsvChunks\(/);
  assert.match(actions, /const batchSize = Math\.max\(1, Math\.min\(2_000, Math\.floor\(Number\(chunkRows\)/);
  assert.match(actions, /page\.rows\[index\] = null/);
});

test("selected Inventory clipboard streams the selected rows and cancels on selection changes", () => {
  const app = readFileSync("src/app.js", "utf8");
  const copyBody = app.match(/async function copySelectedInventory\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(app, /selectedDevices: new Set\(\)/);
  assert.match(copyBody, /tableRowsTsvChunks\(selectedInventoryRows\(selectionRevision, controller\.signal\), columns/);
  assert.match(copyBody, /includeHeaders: false/);
  assert.match(copyBody, /isCurrent: \(\) => state\.inventorySelectionRevision === selectionRevision/);
  assert.match(copyBody, /copyTsvStreamToClipboard\(chunks, controller\)/);
  assert.match(copyBody, /count > 500/);
  assert.match(copyBody, /database\.inventoryRecordsByIds\(ids, \{ batchSize: 250 \}\)/);
  const selectedRows = app.match(/async function\* selectedInventoryRows\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(selectedRows, /ids\.push\(id\)[\s\S]*?ids\.length < 250/);
  assert.match(selectedRows, /inventoryRecordsByIds\(pageIds, \{ batchSize: 250 \}\)/);
  assert.match(selectedRows, /rows\[index\] = null/);
  assert.doesNotMatch(selectedRows, /Array\.from\(state\.selectedDevices|\[\.\.\.state\.selectedDevices/);
  assert.match(app, /function clearDeviceSelection\(\)[\s\S]*?state\.inventorySelectionRevision \+= 1/);
  assert.match(app, /function setDeviceSelected\(device, selected, update = true\)[\s\S]*?state\.inventorySelectionRevision \+= 1/);
});

test("room chronology exposes comparison of the two latest Finals", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="compareRoomFinalsButton"[^>]*>Сравнить два последних снимок объединения/);
  assert.match(html, /id="roomFinalComparison"/);
  assert.match(app, /async function loadRoomPairComparison\(pair, requestedPage = 1\)[\s\S]*?scanRoomPairComparison\(currentSnapshot, key, room, baselineIndex, knownRoomIndex, pair\)[\s\S]*?scanRoomPairComparison\(currentSnapshot, key, room, baselineIndex, knownRoomIndex, pair, page\.ranges\)[\s\S]*?roomPairComparisonPage\(actual, detailPass\.rows, page\.page\)/);
  assert.match(app, /state\.roomPair = \{ key, room, baseSnapshot: snapshots\.at\(-2\), currentSnapshot: snapshots\.at\(-1\) \}/);
  assert.match(app, /roomPairComparisonContent\(comparison, baseSnapshot, currentSnapshot, state\.roomPairPage\)/);
  const roomPairLoader = app.match(/async function loadRoomPairComparison\(pair, requestedPage = 1\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(roomPairLoader, /index <= baseIndex/);
  assert.match(roomPairLoader, /buildRoomPairBaselineIndex\(snapshot, key, room, knownRoomIndex, pair\)/);
  assert.doesNotMatch(roomPairLoader, /baseDevices/);
  assert.doesNotMatch(roomPairLoader, /currentDevices|readRoomDevices\(/);
  assert.doesNotMatch(roomPairLoader, /knownRoomDevices/);
  assert.match(app, /async function buildRoomPairBaselineIndex\([\s\S]*?scanRoomTimelineSnapshot\(snapshot, key, room, null, knownIndex[\s\S]*?indexScope: "room-pair"/);
  assert.match(app, /async function scanRoomPairComparison\([\s\S]*?createFinalComparisonSummary\(\[\], snapshot\.createdAt[\s\S]*?carryForwardRoomHistoryPage\(knownCandidates, usedPositions, devices, preservedPositions\)/);
  assert.match(app, /buildFinalAnalyticsIdentityIndex\([\s\S]*?summary\.observeChunk\(carried\.devices, identityIndex\)/);
  assert.match(app, /forEachFinalAnalyticsIndexChunk\([\s\S]*?summary\.observePreviousChunk\(devices, previousPosition\)/);
  assert.match(app, /forEachRoomDeviceBatch\(snapshot\.id, key, room/);
  assert.match(app, /includeChangeLocations: false/);
  assert.doesNotMatch(roomPairLoader, /compactRoomHistoryDevices\(carried\.devices\)/);
  assert.match(app, /data-room-timeline-snapshot/);
  assert.match(app, /\["roster", "changes", "added", "absent"\]/);
  assert.match(app, /state\.roomTimelinePages\[snapshotId\]\[section\] = page/);
  assert.match(app, /async function scanRoomTimelineSnapshot\([\s\S]*?carryForwardRoomHistoryPage\(knownCandidates, usedPositions, devices, preservedPositions\)/);
  const roomTimelineBuilder = app.match(/async function showRoomTimeline\(roomKey = "", room = \{\}\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(roomTimelineBuilder, /scanRoomTimelineSnapshot\(snapshot, key, room, previous\?\.index \|\| null, knownRoomIndex, revision/);
  assert.doesNotMatch(roomTimelineBuilder, /knownRoomDevices|currentDevices/);
  assert.match(app, /retainKnownDevices: !isLatest/);
  assert.match(app, /roomTimelineIndexContent\(/);
  assert.match(app, /openRoomTimelineObservation\(entry\.dataset\.roomTimelineOpen\)/);
  assert.match(app, /retainCurrentIndex: !isLatest/);
  assert.match(app, /async function scanRoomTimelineSnapshot\([\s\S]*?carryForwardRoomHistoryPage\(knownCandidates, usedPositions, devices, preservedPositions\)[\s\S]*?buildNextRoomHistoryIndex\(/);
  assert.match(app, /async function buildNextRoomHistoryIndex\([\s\S]*?forEachFinalAnalyticsIndexChunk\([\s\S]*?usedPositions\[position >> 3\]/);
  assert.doesNotMatch(app, /currentDevices = retainCurrentDevices|previous\.currentDevices/);
  const roomTimelinePageLoader = app.match(/async function loadRoomTimelineObservation\(snapshotId\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
  const selectedSnapshotBranch = roomTimelinePageLoader.indexOf("if (snapshot.id === snapshotId)");
  const selectedSnapshotComparison = roomTimelinePageLoader.indexOf("const countPass = await scanRoomTimelineSnapshot");
  assert.ok(selectedSnapshotBranch >= 0 && selectedSnapshotComparison > selectedSnapshotBranch);
  assert.match(roomTimelinePageLoader, /const detailPass = await scanRoomTimelineSnapshot[\s\S]*?countPass\.counts\?\.[\s\S]*?detailPass\.rows/);
  assert.match(roomTimelinePageLoader, /const firstPage = \["roster", "changes", "added", "absent"\]\.every/);
  assert.match(roomTimelinePageLoader, /if \(firstPage\) \{[\s\S]*?devices: countPass\.rosterRows[\s\S]*?roomTimelineComparisonPage\(countPass\.counts, countPass\.rows/);
  assert.match(roomTimelinePageLoader, /captureRanges:[\s\S]*?rosterRange: \{ offset: 0, limit: 20 \}/);
  assert.doesNotMatch(roomTimelinePageLoader, /readRoomDevices\(|createFinalComparisonEventPlan\(/);
  assert.match(app, /function roomTimelineComparisonPage\(counts, rows, previousName, pages = \{\}\)/);
  assert.match(app, /function roomPairComparisonPage\(counts, rows, requestedPage = 1\)/);
  assert.doesNotMatch(app, /function comparisonEventPage\(/);
  assert.match(app, /compactRoomHistoryChunkInPlace\(chunk, \(device\) => roomTimelineMatch\(device, key, room\)\)/);
  assert.match(app, /data-room-pair-page/);
  assert.match(readFileSync("src/ui/render.js", "utf8"), /comparisonContent\(\{ \.\.\.comparison, absent: \[\], absentCount: 0 \}, \{ offset: changesStart, limit: 20, viewId: `room-\$\{snapshotId\}`, showMore: false \}\)/);
  assert.match(readFileSync("src/ui/render.js", "utf8"), /const pageSize = 20;/);
  assert.match(roomPairLoader, /buildRoomPairBaselineIndex\(snapshot, key, room, knownRoomIndex, pair\)[\s\S]*?if \(!scanned \|\| state\.roomPair !== pair\) return null/);
  assert.match(roomPairLoader, /finally\s*\{[\s\S]*?invalidateFinalAnalyticsIndex\(baselineIndex\.snapshotId\)[\s\S]*?invalidateFinalAnalyticsIndex\(knownRoomIndex\.snapshotId\)/);
  assert.match(roomTimelinePageLoader, /await scanRoomTimelineSnapshot\(snapshot, key, room, previous\?\.index \|\| null, knownRoomIndex, revision/);
  assert.doesNotMatch(roomTimelinePageLoader, /knownRoomDevices/);
});

test("portable build embeds licensed Chart.js and chart error states are present in the UI", () => {
  const build = readFileSync("scripts/build-portable.mjs", "utf8");
  const checker = readFileSync("scripts/check-portable-artifact.mjs", "utf8");
  const html = readFileSync("index.html", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(build, /vendor\/chart\.umd\.min\.js/);
  assert.match(build, /licenses\/Chart\.js\.LICENSE\.md/);
  assert.match(build, /\$\{chartSource\}/);
  assert.match(build, /PORTABLE_WORKER_MODULES/);
  assert.match(build, /__MAC_ANALYZER_HISTORY_WORKER_SOURCE__/);
  assert.match(checker, /Chart\.js v4\.5\.1/);
  assert.match(checker, /chart:presence-churn/);
  assert.match(checker, /height: 1_200/);
  assert.match(checker, /Исчезающие и возвращающиеся MAC/);
  assert.match(checker, /four-chart Dashboard export/);
  assert.match(html, /data-chart-state="weeklyChart" role="status"/);
  assert.match(renderer, /Ошибка: библиотека Chart\.js не загружена/);
  assert.match(renderer, /Нет данных для построения графика/);
});

test("history aggregation streams into its embedded worker and honors request cancellation", () => {
  const app = readFileSync("src/app.js", "utf8");
  const client = readFileSync("src/core/analytics-history-worker-client.js", "utf8");
  const worker = readFileSync("src/core/analytics-history-worker.js", "utf8");
  assert.match(app, /aggregateSnapshotHistoryInWorker\(metadata, visitHistoryChunks,\s*\{\s*snapshotsAscending: true,\s*isCurrent: \(\) => state\.analyticsRequests\.isCurrent\(revision\)/);
  assert.match(app, /if \(!history\) history = await aggregateSnapshotHistory\(metadata, visitHistoryChunks,\s*\{\s*filters: historyFilters, snapshotsAscending: true\s*\}\)/);
  assert.match(client, /await visitSnapshotChunks\(snapshot\.id, async \(devices, chunkIndex\) =>/);
  assert.match(client, /worker\.terminate\?\.\(\)/);
  assert.match(client, /error\.name = "AbortError"/);
  assert.match(worker, /createFinalComparisonSummary\(current\.previousDevices, snapshot\.createdAt,\s*\{\s*deviceMatches: \(device\) => device\.__dashboardFilterMatch === true\s*\}\)/);
  assert.match(client, /const matchesFilters = createDashboardDeviceMatcher\(options\.filters \|\| \{\}\)/);
  assert.match(client, /const projected = compactComparisonDevice\(devices\[index\]\)/);
  assert.match(client, /projected\.__dashboardFilterMatch = matchesFilters\(devices\[index\]\)/);
  assert.match(client, /request\("ingest", \{ devices: projectedDevices, projected: true \}\)/);
});

test("opening analytics from a startup hash loads restored snapshots before painting the dashboard", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /if \(name === "analytics"\) \{[\s\S]*?state\.analyticsDashboardSettings\.comparisonMode[\s\S]*?const force = state\.analyticsNeedsRefresh;[\s\S]*?renderAnalytics\(force\)\.catch\(/);
  assert.match(app, /await refreshDatabaseState\(\);[\s\S]*?const requestedView = location\.hash\.slice\(1\);[\s\S]*?const initial = allowedViews\.includes\(requestedView\) \? requestedView : state\.workspaceView;[\s\S]*?initializeLazyTabs\(\$\$\("\.view"\), initialView\);\s*activateView\(initialView\);\s*document\.documentElement\.dataset\.appReady = "true";/);
  assert.match(app, /async function renderAnalytics\(force = false\)/);
  assert.match(readFileSync("src/ui/render.js", "utf8"), /export function drawBars\(canvas, items/);
});

test("Final analytics has a live status for restored historical comparison fields", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="analyticsHistoryFallback"[^>]*aria-live="polite"/);
});

test("context actions are delegated to non-Inventory device tables", () => {
  const app = readFileSync("src/app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /document\.addEventListener\("click",[\s\S]*?selectContextTableRow\(row\)/);
  assert.match(app, /event\.key !== "Enter" && event\.key !== " "/);
  assert.match(app, /document\.addEventListener\("contextmenu",[\s\S]*?\[data-device-context-row\]/);
  assert.match(app, /selectContextTableRow\(row\);\s*const device = contextDeviceFromRow\(row\)/);
  assert.match(app, /document\.addEventListener\("keydown",[\s\S]*?event\.key !== "F10"/);
  assert.match(css, /\.data-table tr\.context-row-selected[^\n]*background: var\(--surface-soft\)/);
});

test("topology switch, port and device pages are connected to analytics controls", () => {
  const app = readFileSync("src/app.js", "utf8");
  const renderer = readFileSync("src/core/analytics-detail.js", "utf8");
  assert.match(renderer, /data-topology-switch-page=/);
  assert.match(renderer, /data-topology-port-page=/);
  assert.match(renderer, /data-topology-device-page=/);
  assert.match(renderer, /data-topology-load-device-page=/);
  assert.match(renderer, /data-topology-unassigned-page=/);
  assert.match(renderer, /data-topology-load-unassigned-page=/);
  assert.match(app, /\[data-topology-switch-page\]/);
  assert.match(app, /\[data-topology-port-page\]/);
  assert.match(app, /\[data-topology-device-page\]/);
  assert.match(app, /\[data-topology-unassigned-page\]/);
  assert.match(app, /database\.loadSnapshotDevicePage\(snapshotId, \{ switchIp, switchPort, page: page \+ 1, limit: 50 \}\)/);
  assert.match(app, /database\.loadSnapshotDevicePage\(snapshotId, \{ unassigned: true, page: page \+ 1, limit: 50 \}\)/);
  assert.match(app, /includeTopologyDevices: false/);
  assert.match(app, /details\.local-topology-node\[open\]/);
  assert.match(app, /details\.local-topology-port\[open\]/);
});

test("unassigned analytics details load bounded pages instead of retaining a full roster", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.doesNotMatch(analytics, /unassignedDevices\s*=\s*devices\.filter/);
  assert.doesNotMatch(app, /analytics\.unassignedDevices/);
  assert.match(app, /database\.loadSnapshotUnassignedRoomPage\(snapshotId, \{\s*page, limit: 50, filters: analytics\.dashboardFilters,\s*\}\)/);
  assert.match(app, /\[data-unassigned-device-page\]/);
  assert.match(database, /async loadSnapshotUnassignedRoomPage/);
  assert.match(database, /const matchesFilters = createDashboardDeviceMatcher\(filters\)/);
  assert.match(database, /matchesFilters\(device\) && uniqueDevice\(device\) && !hasKnownRoom\(device\)\) yield device/);
  assert.match(renderer, /data-unassigned-device-page=/);
});

test("room change coverage keeps counts and loads the complete roster from Final pages on demand", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(analytics, /rosterCount: room\.rosterCount/);
  assert.doesNotMatch(analytics, /devices: room\.devices/);
  assert.match(app, /async function loadRoomCoveragePage\(analytics, roomKey, page\)/);
  assert.match(app, /database\.loadSnapshotRoomAnomalyPage\(snapshotId, \{ roomKey, page, limit: 100, filters: analytics\.dashboardFilters \}\)/);
  assert.match(app, /database\.loadSnapshotRoomCoveragePage\(snapshotId, \{ queryId: analytics\.roomChangeIndex\.queryId, roomKey, page, limit: 100 \}\)/);
  assert.match(app, /state\.analyticsRoomCoveragePages = \{ \[roomKey\]: \{ \.\.\.current, loading: true \} \}/);
  assert.match(app, /loadRoomCoveragePage\([\s\S]*?roomCoveragePageButton\.dataset\.roomCoveragePage/);
  assert.match(renderer, /data-room-coverage-page=/);
  assert.match(renderer, /deviceTable\(roster\)/);
});

test("supported enrichment sources select bounded previews and re-read rows in batches", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  assert.match(importer, /export function supportsBoundedTableRows\(file\)/);
  assert.match(app, /readTablePreview\(file, \{ maxRows: 100 \}\)/);
  assert.match(app, /return readTableRowBatches\(file, \{/);
  assert.match(app, /rowsFor = \(role\)[\s\S]*?tables\[role\][\s\S]*?files\[role\][\s\S]*?table\?\.preview && file && supportsBoundedTableRows\(file\)/);
  assert.match(app, /Чтение \$\{role\.toUpperCase\(\)\}: \$\{rowsRead\.toLocaleString\("ru-RU"\)\} строк/);
  assert.doesNotMatch(app, /Чтение XLSX \$\{role\.toUpperCase\(\)\}/);
  assert.match(importer, /async function\* readTableRowBatches/);
  assert.match(importer, /yield batch/);
});

test("single and two-file previews cancel replaced reads and reject stale results", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  const singleFile = app.match(/async function handleSingleFile\(file, requestedSheet = ""\) \{([\s\S]*?)\n\}/)?.[1] || "";
  const compareFile = app.match(/async function handleCompareFile\(position, file\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(singleFile, /state\.singleFileController\?\.abort\(\)[\s\S]*?const controller = new AbortController\(\)/);
  assert.match(singleFile, /if \(supportsBoundedTableRows\(file\)\) \{\s*table = await readTablePreview\(file, \{ maxRows: 100, sheetName: requestedSheet, signal: controller\.signal \}\);\s*sheets = Array\.isArray\(table\.sheets\) \? table\.sheets : \[\];/);
  assert.match(singleFile, /else \{\s*sheets = await listXlsxSheets\(file, \{ signal: controller\.signal \}\);/);
  assert.match(importer, /return \{ zip, shared, selected, sheets: catalog\.sheets\.map\(\(\{ name \}\) => name\), \.\.\.metadata \}/);
  assert.match(importer, /const headerMetadata = includeSheetCatalog \? \{ \.\.\.metadata, sheets: context\.sheets \} : metadata/);
  assert.match(singleFile, /if \(revision !== state\.singleFileRevision \|\| controller\.signal\.aborted\) return/);
  assert.match(compareFile, /state\.fileCompare\.controller\?\.abort\(\)[\s\S]*?const controller = new AbortController\(\)/);
  assert.match(compareFile, /readTablePreview\(file, \{ maxRows: 100, signal: controller\.signal \}\)/);
  assert.match(compareFile, /if \(revision !== state\.fileCompare\.revision \|\| controller\.signal\.aborted\) return/);
  assert.match(compareFile, /finally \{\s*if \(state\.fileCompare\.controller === controller\) state\.fileCompare\.controller = null;/);
  assert.match(importer, /export async function readTablePreview\(file, \{[^}]*signal \} = \{\}\)/);
  assert.match(importer, /if \(signal\?\.aborted\) throw new DOMException\("Операция отменена", "AbortError"\);\s*const tailStart = Math\.max\(0, file\.size - 65_557\)/);
});

test("JSON source screens use bounded previews and the async row-batch reader", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  assert.match(importer, /export function supportsBoundedTableRows\(file\)/);
  assert.match(app, /table\.preview && supportsBoundedTableRows\(file\)/);
  assert.match(importer, /async function sliceReadableFile/);
  assert.match(importer, /if \(typeof file\.slice === "function"\) batches = jsonRowBatches\(file,/);
  assert.match(importer, /assertBrowserHeapCapacity\(Number\(file\.size \|\| 0\) \* 3, options\.memoryInfo\);\s*const jsonFile = await sliceReadableFile\(file, \{ memoryInfo: options\.memoryInfo, signal: options\.signal \}\);/);
  assert.match(importer, /assertSourceFileCapacity\(\{ size: buffer\.byteLength \}\);/);
  assert.match(importer, /assertBrowserHeapCapacity\(buffer\.byteLength \* 2, memoryInfo\);/);
  assert.match(importer, /batches = jsonRowBatches\(jsonFile,/);
  assert.match(importer, /batches = jsonRowBatches\(file, \{ \.\.\.options, batchSize \}\)/);
  assert.match(importer, /for await \(const rows of batches\) \{\s*assertBrowserHeapReserve\(options\.memoryInfo\);\s*yield rows;/);
});

test("multi-file comparison accepts JSON and streams it through the shared row-batch reader", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const multiFileComparison = readFileSync("src/core/multi-file-comparison.js", "utf8");
  assert.match(html, /id="multiCompareFilesInput"[^>]*accept="[^"]*\.json/);
  assert.match(html, /id="exportAllMultiCompareButton"[^>]*>Экспорт всех пар XLSX/);
  assert.match(html, /id="exportAllMultiCompareCsvButton"[^>]*>Экспорт всех пар CSV/);
  assert.match(app, /if \(!supportsBoundedTableRows\(file\)\)/);
  assert.match(app, /const preview = entry\.preview\?\.preview\s*\? entry\.preview\s*: await readTablePreview\(entry\.file, \{ maxRows: 100 \}\)/);
  assert.match(app, /readTableRowBatches\(entry\.file, \{/);
  const multiPairLoader = app.match(/async function loadMultiComparePair\(pair, \{ signal \} = \{\}\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(multiPairLoader, /const files = \[state\.multiCompare\.files\[pair\.first\], state\.multiCompare\.files\[pair\.second\]\]/);
  assert.match(multiPairLoader, /stageMultiCompareFiles\(files, \{ signal \}\)/);
  assert.match(multiPairLoader, /cache\.loadPair\(\{ first: 0, second: 1 \}\)/);
  assert.match(multiPairLoader, /result\.pair\.first = pair\.first;\s*result\.pair\.second = pair\.second/);
  assert.match(multiPairLoader, /result\.cleanup = cache\.clear;[\s\S]*?catch \(error\) \{\s*await cache\.clear\(\);/);
  assert.doesNotMatch(multiPairLoader, /analyzeSingleFileBatches\(|analyzeSingleFile\(|createMultiFileComparisonPlan\(/);
  assert.doesNotMatch(multiPairLoader, /compareFinals\(|selectMultiFileComparisonFields\(/);
  const multiCompareStage = app.match(/async function stageMultiCompareFiles\(files, \{ signal \} = \{\}\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(multiCompareStage, /analyzeSingleFileBatchesIntoStore\([\s\S]*?deviceStore, signal/);
  assert.match(multiCompareStage, /const preview = entry\.preview\?\.preview\s*\? entry\.preview\s*: await readTablePreview\(entry\.file, \{ maxRows: 100 \}\)/);
  assert.match(multiCompareStage, /readTableRowBatches\(entry\.file, \{\s*batchSize: 500/);
  assert.doesNotMatch(multiCompareStage, /readTable\(entry\.file\)|analyzeSingleFile\(|consumeMultiFileAnalysisIntoStage\(/,
    "multi-file comparison must not materialize a full source roster when its bounded preview is absent");
  assert.match(multiFileComparison, /export async function consumeMultiFileAnalysisIntoStage\([\s\S]*?devices\[index\] = null;[\s\S]*?finally \{\s*devices\.length = 0;/);
  assert.match(multiCompareStage, /createStagedMultiFileComparisonPlan\(first\.deviceStore, second\.deviceStore/);
  assert.doesNotMatch(multiCompareStage, /devices\.push\(\.\.\.await deviceStore\.readPage/);
  assert.match(multiFileComparison, /export async function createStagedMultiFileComparisonPlan[\s\S]*?readPage\(offset, Math\.min\(size, afterCount - offset\)\)/);
  assert.match(multiFileComparison, /currentStatus = new Uint8Array\(afterCount\)[\s\S]*?matchedBefore = new Uint8Array\(Math\.ceil\(beforeCount \/ 8\)\)/);
  assert.match(multiFileComparison, /assertBrowserHeapCapacity\(afterCount \* 9 \+ beforeCount \* 4\.125, memoryInfo\);[\s\S]*?currentStatus = new Uint8Array\(afterCount\)/);
  assert.match(multiFileComparison, /export async function multiFileComparisonRowsPageAsync/);
  assert.match(multiCompareStage, /database\.clearAnalyticsAggregateQuery\(stageId\)/);
  assert.match(app, /multiFileComparisonWorkbookSheets\(pairs, files, \(pair\) => cache\.loadPair\(pair\), \{ signal \}\)/);
  for (const functionName of ["exportAllMultiComparePairsCsv", "exportAllMultiComparePairs"]) {
    const exportBody = app.match(new RegExp(`async function ${functionName}\\(\\) \\{([\\s\\S]*?)\\n\\}`))?.[1] || "";
    assert.match(exportBody, /const pickerRequest = typeof globalThis\.showSaveFilePicker/);
    assert.match(exportBody, /resolveSaveHandle\(pickerRequest\)/);
    assert.match(exportBody, /stageMultiCompareFiles\(files, \{ signal \}\)/);
    assert.match(exportBody, /downloadReadableStream\(/);
    assert.match(exportBody, /saved === "cancelled"/);
    assert.match(exportBody, /finally \{\s*await cache\.clear\(\);/);
    assert.doesNotMatch(exportBody, /Response\(stream\)\.blob\(\)/);
  }
  assert.match(app, /exportAllMultiCompareCsvButton.*exportAllMultiComparePairsCsv/);
  assert.match(app, /multiFileComparisonRowsPageAsync\(pair, result, \{ offset: \(state\.multiCompare\.page - 1\) \* state\.multiCompare\.pageSize, limit: state\.multiCompare\.pageSize \}\)/);
  const pairSelector = app.match(/function renderMultiCompareState\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(pairSelector, /value="\$\{escapeHtml\(pair\.id\)\}"/);
  assert.match(pairSelector, /escapeHtml\(files\[pair\.first\]\.file\.name\)/);
  assert.match(pairSelector, /escapeHtml\(files\[pair\.second\]\.file\.name\)/);
  assert.match(app, /MULTI_COMPARE_PAGE_SIZES = \[25, 50, 100, 250, 500, 1_000\]/);
  assert.match(app, /data-multi-compare-page-size/);
  assert.match(app, /data-multi-compare-page/);
  assert.doesNotMatch(app.match(/function renderMultiCompareResult\(result\) \{([\s\S]*?)\n\}/)?.[1] || "", /comparisonRows\(/);
  const multiCompareCsvExport = app.match(/async function exportAllMultiComparePairsCsv\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(multiCompareCsvExport, /pairwiseComparisonCsvChunksAsync\(result\.pair, result, \{ signal \}\)/);
  assert.match(multiCompareCsvExport, /readableTextStreamFromIterable\(chunks, \{ signal \}\)/);
  assert.match(multiCompareCsvExport, /downloadReadableStream\(filename, stream, "text\/csv;charset=utf-8"/);
  assert.match(app, /async function runMultiCompareCancellable\(title, action\)[\s\S]*?state\.controller = controller;[\s\S]*?controller\.signal\.aborted/);
  assert.match(app, /readTableRowBatches\(entry\.file, \{\s*batchSize: 500,\s*signal,/);
  assert.match(app, /function cancelActiveProcess\(\)\s*\{\s*const aborted = abortActiveControllers\(/);
  assert.match(app, /escape: \(\) => \{[\s\S]*?escapeActionTarget\([\s\S]*?errorVisible: !\$\("#errorBanner"\)\.hidden[\s\S]*?target === "error"\) dismissErrorBanner/);
  assert.match(app, /if \(shortcut === "escape"\) \{\s*if \(action\(\)\) event\.preventDefault\(\);\s*return;/);
  assert.match(app, /function cancelActiveProcess\(\)[\s\S]*?state\.tableController,[\s\S]*?savedFinalSearchController,[\s\S]*?pyqtClusteringController/);
  assert.match(app, /Объединение отменено/);
  assert.match(app, /cancelProcessButton"\)\.addEventListener\("click", cancelActiveProcess\)/);
  assert.match(app, /async function runSingleFileAnalysis\(\)[\s\S]*?runSingleFileAnalysisTask\([\s\S]*?finally\s*\{[\s\S]*?runSingleAnalysisButton/);
  assert.match(app, /async function runFileCompare\(\)[\s\S]*?finally\s*\{[\s\S]*?runFileCompareButton/);
});

test("device history exposes a streaming XLSX export backed by paged IndexedDB events", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/device-analytics.js", "utf8");
  assert.match(analytics, /data-export-device-analytics-xlsx/);
  assert.match(analytics, /data-export-device-analytics-txt/);
  assert.match(analytics, /deviceAnalyticsXlsxSheets/);
  assert.match(app, /data-export-device-analytics-xlsx/);
  assert.match(app, /data-export-device-analytics-txt/);
  assert.match(app, /deviceAnalyticsTxt\(payload\)/);
  assert.match(app, /database\.historyPage\(device\.id, \{ cursor, limit: 500 \}\)/);
  assert.match(app, /createXlsxWorkbookStream\(deviceAnalyticsXlsxSheets\(payload, historyRows\)\)/);
});

test("device analytics can delete that device's event history without changing its Final or Inventory", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const analytics = readFileSync("src/core/device-analytics.js", "utf8");
  assert.match(analytics, /data-delete-device-history/);
  assert.match(app, /database\.deleteDeviceHistoryEvents\(current\.device\.id\)/);
  assert.match(app, /Появления в снимок объединения, снимки снимок объединения и Inventory сохранятся/);
  assert.match(database, /async deleteDeviceHistoryEvents\(deviceId\)/);
  assert.match(database, /index\.openCursor\(IDBKeyRange\.only\(String\(deviceId\)\)\)/);
});

test("device analytics HTML export emits appearance rows in bounded batches", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/device-analytics.js", "utf8");
  assert.match(analytics, /export async function\* deviceAnalyticsHtmlChunks\(payload, readHistoryPage\)/);
  assert.match(analytics, /offset \+= 100/);
  assert.match(analytics, /appearances\.slice\(offset, offset \+ 100\)/);
  assert.match(analytics, /readHistoryPage\(item\.device\.id, \{ cursor, limit: 500 \}\)/);
  const handler = app.match(/async function exportDeviceAnalytics\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(handler, /readableTextStreamFromIterable\(deviceAnalyticsHtmlChunks\(/);
  assert.match(handler, /downloadReadableStream\(/);
  assert.doesNotMatch(handler, /parts\.push|new globalThis\.Blob/);
});

test("device analytics cancels stale appearance scans when its dialog changes or closes", () => {
  const app = readFileSync("src/app.js", "utf8");
  const loader = app.match(/async function openDeviceAnalytics\(device\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(loader, /collectDeviceAppearances\([\s\S]*?\{\s*isCurrent,\s*findSnapshotCandidates:/);
  assert.match(loader, /findSnapshotCandidates:[\s\S]*?database\.findFinalAnalyticsIdentityCandidates\(/);
  assert.match(loader, /finalAnalyticsIndexSignature\(metadata\)/);
  assert.match(loader, /state\.deviceAnalyticsRequestId === requestId/);
  assert.match(loader, /if \(!isCurrent\(\)\) return;/);
  assert.match(loader, /\.catch\(\(error\) => \{\s*if \(!isCurrent\(\)\) return null;\s*throw error;/);
  assert.match(loader, /catch \(error\) \{\s*if \(!isCurrent\(\)\) return;\s*throw error;/);
  assert.match(app, /\$\("#detailsDialog"\)\.addEventListener\("close", \(\) => \{\s*if \(!\$\("#detailsDialog"\)\.open\) \{\s*state\.deviceAnalyticsRequestId \+= 1;\s*state\.analyticsRoomAnomalyAnalytics = null;/);
});

test("device history appends each cursor page and retains only that page in the analytics payload", () => {
  const app = readFileSync("src/app.js", "utf8");
  const loader = app.match(/async function loadMoreDeviceHistory\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(loader, /current\.history = added/);
  assert.match(loader, /current\.historyLoading\) return/);
  assert.match(loader, /current\.historyLoading = true/);
  assert.match(loader, /button\.disabled = true/);
  assert.match(loader, /finally \{[\s\S]*?current\.historyLoading = false/);
  assert.match(loader, /current\.historyShown = Number\(current\.historyShown \?\? current\.history\.length\) \+ added\.length/);
  assert.match(loader, /historyRows\.insertAdjacentHTML\("beforeend", deviceAnalyticsHtmlHistoryRows\(added\)\)/);
  assert.doesNotMatch(loader, /\[\.\.\.current\.history/);
  assert.doesNotMatch(loader, /innerHTML = deviceAnalyticsContent/);
});

test("history screen exposes global MAC, event, field, source and date filters with paging", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(html, /id="historyLogFilters"/);
  for (const filter of ["query", "mac", "type", "field", "source", "manufacturer", "model", "room", "from", "fromTime", "to", "toTime"]) assert.match(html, new RegExp(`name="${filter}"`));
  assert.match(html, /id="historyLogPreviousButton"/);
  assert.match(html, /id="historyLogNextButton"/);
  assert.match(html, /id="exportHistoryDateRangeButton"/);
  assert.match(app, /database\.historySearchPage\(filters, \{ cursor, limit: 100 \}\)/);
  assert.match(app, /historyExportSheets\(database, filters\)/);
  assert.match(app, /exportHistoryDateRangeButton.*exportHistoryDateRange\(\)/);
  const historyExport = app.match(/async function exportHistoryDateRange\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(historyExport, /downloadReadableStream\(/);
  assert.match(historyExport, /result === "cancelled"/);
  assert.doesNotMatch(historyExport, /Response\(workbook\)\.blob\(\)|showSaveFilePicker/);
  assert.match(app, /historyLogResults.*addEventListener\("dblclick"/);
  assert.match(app, /row\.dataset\.historyEventMac[\s\S]*?openMacHistory\(\)/);
  assert.match(renderer, /export function historyLogContent/);
});

test("DDIO alternatives are kept on switch-IP history events and exposed as guidance", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const render = readFileSync("src/ui/render.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(database, /change\.field === "switchIp"[\s\S]*?possibleIps: Array\.isArray\(row\.after\.possibleIps\)/);
  assert.match(render, /class="ddio-ip-marker"/);
  assert.match(render, /не изменяет подтверждённый IP устройства/);
  assert.match(app, /excelColumnLabel\(index\)/);
  assert.match(render, /export function excelColumnLabel/);
});

test("global history supports selected and filtered deletion plus persisted visible columns", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(html, /id="deleteHistoryEventsButton"/);
  assert.match(html, /id="deleteFilteredHistoryEventsButton"/);
  assert.match(html, /id="historyLogColumns"/);
  assert.match(app, /database\.deleteHistoryEvents\(ids\)/);
  assert.match(app, /globalThis\.confirm\(`Удалить/);
  assert.match(app, /setSetting\("historyLogColumns"/);
  assert.match(database, /async deleteHistoryEvents\(ids = \[\]\)/);
  assert.match(app, /database\.deleteHistoryEventsByFilters\(current\.filters\)/);
  assert.match(database, /async deleteHistoryEventsByFilters\(filters = \{\}\)/);
  assert.match(app, /state\.historyLog\.filters = defaultHistoryLogFilters\(\)/);
});

test("DDIO enrichment builds its evidence index only for current Main and SmartRoom devices", () => {
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const ddio = readFileSync("src/core/ddio-overlay.js", "utf8");
  assert.match(enrichment, /buildDdIoIndexFromRows\(ddioRows, mappings\.ddio \|\| \{\}, devices, \{[\s\S]*?signal,[\s\S]*?onIndexPage: \(index\) => deviceStore\.appendDdIoEvidencePage\(index\)/);
  assert.match(enrichment, /targetIdentityKeys: \(keys\) => deviceStore\.ddIoTargetIdentityKeys\(keys\)/);
  assert.match(enrichment, /if \(ddio\.offloaded && ddio\.offloadedEntries\)[\s\S]*?deviceStore\.ddIoEvidenceForKeys\([\.\.\.macKeys\], \[\.\.\.deviceKeys\]\)[\s\S]*?writeBack: \(_rows, result\) => result\?\.changed === true/);
  assert.match(enrichment, /from "\.\/ddio-overlay\.js"/);
  assert.match(enrichment, /if \(ddioIndex\.size \|\| ddioIndex\.byDeviceId\.size\) \{\s*await applyDeviceBatches\(devices/);
  assert.match(ddio, /const index = attachDeviceIdIndex\(new Map\(\)\);\s*const offloaded = typeof onIndexPage === "function";\s*const lookupTargets = Boolean\(targetDevices && typeof targetIdentityKeys === "function"\);\s*let offloadedEntries = 0;\s*if \(Array\.isArray\(rows\) && rows\.length === 0\) return \{ index, rowCount: 0, offloaded, offloadedEntries \};/);
  assert.match(ddio, /const flushOffloadedIndex = async \(\) => \{\s*if \(!offloaded \|\| \(!index\.size && !index\.byDeviceId\.size\)\) return;\s*const saved = await onIndexPage\(index\);[\s\S]*?index\.byDeviceId\.clear\(\)/);
  assert.match(ddio, /class CompactMacSet \{[\s\S]*?this\.high = new Uint32Array\(16\);[\s\S]*?this\.used = new Uint8Array\(16\)/);
  assert.match(ddio, /targetDevices && !lookupTargets\) \{[\s\S]*?targetMacs = new CompactMacSet\(\);[\s\S]*?targetDeviceIds = new Set\(\)/);
  assert.match(ddio, /visitDeviceMacAddresses\(device, \(mac\) => targetMacs\.addNormalized\(mac\)\)/);
  assert.match(ddio, /const processTargetRows = async \(pendingRows\) => \{[\s\S]*?await targetIdentityKeys\(\[\.\.\.candidateKeys\]\)[\s\S]*?pendingRows\.length = 0/);
  assert.doesNotMatch(ddio.match(/let targetMacs = null;[\s\S]*?let rowCount = 0;/)?.[0] || "", /unique\(\[device\.mac/);
  assert.match(ddio, /if \(!hasTargetMac\(mac\)\) return/);
  assert.match(ddio, /if \(targetDeviceIds && !targetDeviceIds\.has\(key\)\) return/);
  assert.match(ddio, /const applyMacEntry = \(rawMac\) => \{[\s\S]*?visitDeviceMacAddresses\(device, applyMacEntry\)/);
  assert.doesNotMatch(ddio.match(/export function applyDdIoIp\(device, ddioIndex\) \{([\s\S]*?)\n\}/)?.[0] || "", /unique\(\[device\.mac/);
});

test("portable archive import validates its header and streams events into removable staging", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const importer = readFileSync("src/data/importer.js", "utf8");
  const sqliteImporter = readFileSync("src/data/sqlite-database-importer.js", "utf8");
  assert.match(app, /inspectPortableArchiveHeader\(file, \{ stopAfterHeader: true \}\)/);
  assert.match(app, /targetDatabase\.importArchiveEvents\(header,\s*readPortableArchiveEvents\(file/);
  assert.match(app, /header\.sourceFormat === "mac-analyzer-full-json"[\s\S]*?new Database\(profileName\)/);
  assert.match(app, /importPortableArchiveFile\(file, \{ targetDatabase: profileDatabase, header \}\)/);
  assert.match(app, /profileUrl\.searchParams\.set\("db", profileName\)[\s\S]*?location\.assign\(profileUrl\.href\)/);
  assert.match(database, /PROFILE_DB_NAME_PATTERN/);
  assert.match(app, /getDirectoryArchiveFile\(handle\)/);
  assert.match(app, /await importPortableArchiveFile\(file, \{ preserveActiveSnapshot: true, reportProgress: !skipUnchanged, signal \}\)/);
  const archiveImport = app.slice(app.indexOf("async function importPortableArchiveFile("), app.indexOf("\nasync function ", app.indexOf("async function importPortableArchiveFile(")));
  assert.doesNotMatch(archiveImport, /JSON\.parse\(await file\.text\(\)\)/);
  assert.match(importer, /export async function\* readPortableArchiveEvents/);
  assert.match(importer, /yield \{ type: "snapshotChunk"/);
  assert.match(database, /async importArchiveEvents\(header, events, \{[\s\S]*?maxRecordsPerBatch = ARCHIVE_RECORD_STAGE_BATCH_SIZE,[\s\S]*?\} = \{\}\) \{\s*const recordBatchSize = boundedArchiveBatchSize\(maxRecordsPerBatch, ARCHIVE_RECORD_STAGE_MAX_BATCH_SIZE\)/);
  assert.match(sqliteImporter, /const SQLITE_ARCHIVE_STAGE_BATCH_SIZE = 10_000;/);
  assert.match(sqliteImporter, /database\.importArchiveEvents\([\s\S]*?maxRecordsPerBatch: SQLITE_ARCHIVE_STAGE_BATCH_SIZE/);
  assert.match(database, /finally \{\s*if \(!retainedForAnalytics\) await this\.deleteLocalArchive\(archiveId\)/);
});

test("SQLite import status shows why tables or views were skipped", () => {
  const app = readFileSync("src/app.js", "utf8");
  const importer = readFileSync("src/data/sqlite-database-importer.js", "utf8");
  assert.match(app, /result\.skippedTables\.map\(\(\{ table, reason \}\) => reason \? `\$\{table\} \(\$\{reason\}\)` : table\)/);
  assert.match(app, /Object\.entries\(result\.skippedRows \|\| \{\}\)/);
  assert.match(app, /пропущены строки:/);
  assert.match(app, /result\.identityReconciliation/);
  assert.match(app, /reconciliation\.linked[\s\S]*?reconciliation\.ambiguous[\s\S]*?reconciliation\.conflicts/);
  assert.match(app, /неоднозначных[\s\S]*?конфликтных/);
  assert.match(app, /sqliteImportStatus/);
  assert.match(app, /stage === "mapping"[\s\S]*?recordsProcessed[\s\S]*?totalRecords/);
  assert.match(app, /stage === "mapping"[\s\S]*?Сопоставление/);
  assert.match(app, /counting\s*\?\s*`Подсчёт строк для точного прогресса:/);
  assert.match(app, /Импорт SQLite · \$\{counting \? "подсчёт строк" : "сопоставление"\}/);
  assert.match(app, /stage === "restoring"[\s\S]*?recordsProcessed[\s\S]*?totalRecords/);
  assert.match(app, /transactionPending[\s\S]*?фиксация транзакции ожидается/);
  assert.match(readFileSync("src/data/database.js", "utf8"), /ARCHIVE_RESTORE_LEGACY_OBSERVATION_PROGRESS_INTERVAL = 1_000/);
  assert.match(app, /sqliteImportStageProgress\(\{ stage, bytesRead, totalBytes, recordsProcessed, totalRecords \}\)/);
  assert.match(app, /progress\(stageProgress\.value, status, stageName, stageProgress\.label\)/);
  assert.doesNotMatch(app, /progress\(15, status, "Импорт SQLite"\)/);
  assert.match(app, /progressBar\.removeAttribute\("value"\)/);
  assert.match(importer, /allowDuplicateInventoryIds: true,[\s\S]*?onProgress,/);
  assert.match(importer, /allowDuplicateInventoryIds: true/);
});

test("legacy SQLite import releases its resolved identity index before streaming large histories", () => {
  const importer = readFileSync("src/data/sqlite-database-importer.js", "utf8");
  const inventoryStart = importer.indexOf("const inventoryTables =");
  const historyStart = importer.indexOf('for (const table of ["mac_history", "resolved_device_history", "vendor_model_history"])');
  assert.ok(inventoryStart >= 0 && historyStart > inventoryStart);
  const inventoryFlow = importer.slice(inventoryStart, historyStart);
  assert.match(inventoryFlow, /resolvedInventoryIdentityIndex\?\.clearCandidates\(\);\s*resolvedInventoryIdentityIndex = null;/);
});

test("guide exposes non-mutating browser diagnostics for the IndexedDB store", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const diagnostics = readFileSync("src/core/diagnostics.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  assert.match(html, /id="runDiagnosticsButton"/);
  assert.match(html, /id="diagnosticsResults"[^>]*aria-live="polite"/);
  assert.match(app, /runBrowserDiagnostics\(\{[\s\S]*?database,[\s\S]*?directoryPermission: state\.dataDirectoryPermission/);
  assert.match(app, /#runDiagnosticsButton.*runSystemDiagnostics/s);
  assert.match(diagnostics, /forEachSnapshotChunk\(snapshot\.id/);
  assert.match(diagnostics, /singleAnalysisMetadataPage/);
  assert.match(diagnostics, /forEachSingleAnalysisChunk/);
  assert.match(database, /async singleAnalysisMetadataPage/);
  assert.match(database, /async forEachSingleAnalysisChunk/);
  assert.match(diagnostics, /Backend \/ SQLite \/ REST API/);
  const writeProbe = diagnostics.slice(diagnostics.indexOf("async function probeIndexedDbWriteAccess"), diagnostics.indexOf("export async function runBrowserDiagnostics"));
  const diagnosticsRun = diagnostics.slice(diagnostics.indexOf("export async function runBrowserDiagnostics"));
  assert.match(writeProbe, /transaction\("settings", "readwrite"\)/);
  assert.match(writeProbe, /transaction\.abort\(\)/);
  assert.match(writeProbe, /objectStore\("settings"\)\.get\(key\)/);
  assert.doesNotMatch(diagnosticsRun, /transaction\([^\n]*,\s*["']readwrite/);
});

test("user guide explains the complete strong identity priority without promoting hostname", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /сохранённый внутренний ID → Device ID → серийный номер → основной MAC → дополнительный MAC/);
  assert.match(html, /Hostname помогает сопоставлению, но сам не разрешает неоднозначность/);
  assert.match(html, /Smartroom ID и IP — слабые признаки/);
  assert.doesNotMatch(html, /Приоритет: Device ID → serial → MAC/);
});

test("user guide names the browser database, portable archive, and source SQLite locations", () => {
  const html = readFileSync("index.html", "utf8");
  const readme = readFileSync("README.md", "utf8");
  const storageGuide = readFileSync("docs/DATA_STORAGE.md", "utf8");
  for (const content of [html, readme, storageGuide]) {
    assert.match(content, /IndexedDB/);
    assert.match(content, /mac-analyzer-next-ГГГГ-ММ-ДД\.madb\.json/);
    assert.match(content, /Загрузить\s+(?:базу\s+из JSON|архив)/);
    assert.match(content, /data[\\/]legacy[\\/]/);
    assert.match(content, /mac_history\.db/);
    assert.match(content, /vendor_model_history\.db/);
    assert.match(content, /mac_analyzer_stats\.db/);
    assert.match(content, /относительно рабочей папки/);
  }
  assert.match(html, /Импортировать SQLite/);
  assert.match(html, /настройки vendor\/history enrichment и параметры заполнения адреса по IP/);
  assert.match(html, /mac-analyzer-data\.madb/);
  assert.match(storageGuide, /MAC_ANALYZER_DATA_DIR/);
  assert.match(html, /Импорт базы MAC Analyzer Pro Web/);
  for (const content of [html, storageGuide]) {
    assert.match(content, /mac_analyzer_web\.db/);
    assert.match(content, /MAC_ANALYZER_DATABASE_PATH/);
    assert.match(content, /остановите Web-сервер/);
    assert.match(content, /Импортировать SQLite/);
    assert.match(content, /вне папок проекта/);
  }
  assert.match(storageGuide, /data\/databases\/mac_analyzer_web\.db/);
  assert.match(html, /data\\databases\\mac_analyzer_web\.db/);
});

test("legacy SQLite column preference guide documents collision-safe fallback and archive preservation", () => {
  const guide = readFileSync("docs/DATA_FORMATS.md", "utf8");
  assert.match(guide, /представлений\s+`inventory` и `results` точное имя в нижнем регистре имеет приоритет/);
  assert.match(guide, /детерминированный вариант среди имён с другим регистром\s+или пробелами/);
  assert.match(guide, /исходные варианты сохраняются в отдельных\s+collision-safe ключах настроек/);
  assert.match(guide, /Настройки и исходные варианты входят в portable archive/);
  assert.match(guide, /прочие\s+представления сохраняются как legacy-данные без применения к интерфейсу Next/);
});

test("enrichment source cards accept one supported file by drag and drop", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const drop = readFileSync("src/ui/file-drop.js", "utf8");
  for (const role of ["main", "smartroom", "ddio"]) {
    assert.match(html, new RegExp(`data-source-file-drop="${role}"`));
    assert.match(html, new RegExp(`id="${role}FileStatus"[^>]*role="status"`));
  }
  assert.match(app, /for \(const role of \["main", "smartroom", "ddio"\]\) \{[\s\S]*bindSourceFileDrop\(/);
  assert.match(app, /handleSourceFile\(role, file\)\.catch\(showError\)/);
  assert.match(drop, /!multiple && files\.length !== 1/);
  assert.match(drop, /Перетащите сюда один файл за раз/);
  assert.match(drop, /fileExtension\(file\.name\)/);
  for (const role of ["main", "smartroom", "ddio"]) {
    assert.match(html, new RegExp(`data-batch-file-drop="${role}"`));
  }
  assert.match(app, /bindSourceFilesDrop\(.*\$\(\`\[data-batch-file-drop=/);
  assert.match(app, /handleBatchFileSelection\(key, files, \{ append: true \}\)/);
  assert.match(app, /renderBatchSourceFiles\(role\)/);
  assert.ok(PORTABLE_MODULES.includes("src/ui/file-drop.js"));
  assert.ok(PORTABLE_MODULES.includes("src/ui/batch-file-list.js"));
});

test("batch source drops expose a paged, removable roster before pairing", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const list = readFileSync("src/ui/batch-file-list.js", "utf8");
  for (const role of ["main", "smartroom", "ddio"]) {
    const id = role === "main" ? "batchMainFiles" : role === "smartroom" ? "batchSmartroomFiles" : "batchDdIoFiles";
    assert.match(html, new RegExp(`id="${id}"[^>]*aria-label="Выбранные файлы`));
  }
  assert.match(app, /function renderBatchSourceFiles\(role\)[\s\S]*?host\.querySelectorAll\("\[data-batch-file-remove-role\]"\)/);
  assert.match(app, /handleBatchFileSelection\(role, removeBatchFileAt\(state\.batch\[role\], index\), \{ page: pageNumber \}\)/);
  assert.match(app, /const pageNumber = state\.batch\.filePages\[role\];\s*handleBatchFileSelection\(role,[\s\S]{0,120}\{ page: pageNumber \}\)/);
  assert.match(app, /handleBatchFileSelection\(key, files, \{ append: true \}\)/);
  assert.match(list, /export const BATCH_FILE_LIST_PAGE_SIZE = 25/);
  assert.ok(PORTABLE_MODULES.includes("src/ui/batch-file-list.js"));
});

test("theme button opens an accessible selector and persists its active choice", () => {
  const html = readFileSync("index.html", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(html, /id="themeDialog"[^>]*aria-labelledby="themeDialogTitle"/);
  assert.match(html, /data-theme-choice="light"[^>]*aria-pressed="false"/);
  assert.match(html, /data-theme-choice="dark"[^>]*aria-pressed="false"/);
  assert.match(app, /legacyThemeChoice\(await database\.getSetting\("legacyAppSetting:theme"/);
  assert.match(app, /resolveThemeChoice\(databaseTheme, localTheme, importedLegacyTheme\s*\?/);
  assert.match(app, /localStorage\?\.setItem\("mac-analyzer-theme", theme\)/);
  assert.match(app, /database\.setSetting\("theme", theme\)/);
  assert.match(app, /aria-pressed", String\(active\)/);
});

test("batch XLSX queue reuses per-file previews and submits streamable table metadata", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /headers: entry\.headers,[\s\S]*?rows: entry\.previewRows,[\s\S]*?preview: true,[\s\S]*?sheet: entry\.sheet/);
  assert.match(app, /tables\[role\] = await readTable\(entry\.file\)/);
  const editor = app.slice(app.indexOf("function batchMappingEditor("), app.indexOf("function refreshBatchValidation(", app.indexOf("function batchMappingEditor(")));
  assert.match(editor, /state\.inventoryColumnConfig\.columns\.filter\(\(\{ custom \}\) => custom\)/);
  assert.match(editor, /customColumns\.map\(\(\{ key \}\) => key\)/);
  assert.match(editor, /FIELD_LABELS\[field\] \|\| field/);
});

test("batch date UI labels unknown observation dates explicitly and Final keeps runtime time", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.match(app, /entry\.date\.date\.slice\(0, 10\) \|\| "Дата неизвестна"/);
  assert.match(app, /entry\.date\.date\.slice\(0, 10\) \|\| "не определена"/);
  assert.match(app, /const createdAt = mainObservationDate\.date \|\| new Date\(\)\.toISOString\(\)/);
});

test("large analysis and comparison JSON exports use the bounded writer and Save File picker", () => {
  const app = readFileSync("src/app.js", "utf8");
  const config = readFileSync("scripts/build-config.js", "utf8");
  assert.match(config, /src\/core\/json-stream\.js/);
  assert.match(config, /src\/core\/file-stream\.js/);
  assert.match(app, /import \{ streamJsonArray, writePrettyJson \} from "\.\/core\/json-stream\.js"/);
  assert.match(app, /await writePrettyJson\(value, writable\)/);
  assert.match(app, /exportJsonFile\("single-file-analysis\.json", \(\) => singleAnalysisJsonPayload\(state\.singleFile\.result\)\)/);
  const fileComparisonJsonHandler = /exportFileCompareJsonButton"\)\.addEventListener\("click", async \(\) => \{([\s\S]*?)\n  \}\);/.exec(app)?.[1] || "";
  assert.match(fileComparisonJsonHandler, /fileComparisonJsonFromPlan\(requireFileComparisonPlan\(analysis\), \{ signal: controller\.signal \}\)/);
  assert.doesNotMatch(fileComparisonJsonHandler, /fileComparisonJsonFromDevices|before\.devices|after\.devices/);
  const jsonExport = app.match(/async function exportJsonFile\(filename, valueOrFactory\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.match(jsonExport, /downloadTextWriterExport\(filename, "application\/json;charset=utf-8", "JSON", async \(writable\)/);
  assert.match(jsonExport, /await \(typeof valueOrFactory === "function" \? valueOrFactory\(\) : valueOrFactory\)/);
  assert.match(jsonExport, /await writePrettyJson\(value, writable\)/);
  assert.doesNotMatch(jsonExport, /showSaveFilePicker|TransformStream|\.blob\(\)|const chunks = \[\]/);
  assert.match(app, /async function downloadTextWriterExport\([\s\S]*?requestReadableStreamFileHandle\([\s\S]*?new globalThis\.TransformStream\([\s\S]*?createTextBlobStreamSink\(mimeType\)/);
  assert.match(app, /const textWriter = \{ write: \(chunk\) => writer\.write\(String\(chunk\)\) \}/);
  assert.match(app, /async function downloadReadableStream\(filename, stream, mimeType, description, fileHandle = null, \{ streamToDiskOnly = false \} = \{\}\)[\s\S]*?saveReadableStreamToFile\(stream,[\s\S]*?if \(streamToDiskOnly\)[\s\S]*?new globalThis\.Response\(stream,[\s\S]*?\.blob\(\)/);
  assert.match(app, /async function exportReferenceArchive\(\)[\s\S]*?downloadReadableStream\(filename, archiveStream,[\s\S]*?Экспорт архива отменён/);
  const databaseExport = app.slice(app.indexOf("async function exportDatabase()"), app.indexOf("\nasync function uploadActiveFinalToOptionalHost()"));
  assert.match(databaseExport, /\.madb\.json/);
  assert.match(databaseExport, /streamToDiskOnly: true/);
  assert.match(databaseExport, /База JSON записана потоково на диск/);
  assert.match(app, /async function importDatabase\(file, \{ separateProfile = false \} = \{\}\)[\s\S]*?inspectPortableArchiveHeader\(file, \{ stopAfterHeader: true \}\)[\s\S]*?importPortableArchiveFile\(file, \{ header \}\)/);
  assert.match(app, /importDatabaseInput"\)\.addEventListener\("change", \(event\) => \{[\s\S]*?finally\(\(\) => \{ input\.value = ""; \}\)/);
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /Скачать базу в JSON \(\.madb\.json\)/);
  assert.match(html, /Загрузить базу из JSON/);
  assert.match(html, /Портативный JSON Next проверяется и дополняет текущую базу/);
  assert.match(app, /async function exportDeviceAnalyticsXlsx\(\)[\s\S]*?createXlsxWorkbookStream\(deviceAnalyticsXlsxSheets[\s\S]*?downloadReadableStream\(/);
  const localArchiveStart = app.indexOf('host.querySelectorAll("[data-export-local-archive]")');
  const localArchiveEnd = app.indexOf('\n  host.querySelectorAll("[data-delete-local-archive]")', localArchiveStart);
  const localArchiveExport = app.slice(localArchiveStart, localArchiveEnd);
  assert.match(localArchiveExport, /downloadReadableStream\(filename, stream, "application\/json"[^)]*fileHandle\)/);
  assert.ok(localArchiveExport.indexOf("requestReadableStreamFileHandle") < localArchiveExport.indexOf("exportLocalArchiveStream"));
  const inventoryExportStart = app.indexOf("async function exportInventoryXlsx()");
  const inventoryExportEnd = app.indexOf("\nasync function exportDatabase()", inventoryExportStart);
  const inventoryExport = app.slice(inventoryExportStart, inventoryExportEnd);
  assert.ok(inventoryExport.indexOf("requestReadableStreamFileHandle") < inventoryExport.indexOf("await createInventoryXlsxSheets"));
  assert.match(inventoryExport, /downloadReadableStream\(filename, createXlsxWorkbookStream\(inventoryExport\.sheets\)[\s\S]*?fileHandle\)/);
  assert.doesNotMatch(app, /JSON\.stringify\(state\.(?:singleFile\.result|fileCompare\.result), null, 2\)/);
});

test("batch queue commits each pair serially and applies its explicit failure policy", () => {
  const app = readFileSync("src/app.js", "utf8");
  const batch = readFileSync("src/core/batch.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const runBatchStart = app.indexOf("async function runBatch(");
  const runBatch = app.slice(runBatchStart, app.indexOf("\nfunction ", runBatchStart));
  const queueStart = batch.indexOf("export async function runBatchQueue(");
  const queueRunner = batch.slice(queueStart, batch.indexOf("\nconst MAIN_IDENTITY_FIELDS", queueStart));
  assert.match(html, /id="batchPreview"/);
  assert.match(html, /id="runBatchButton"/);
  assert.match(html, /id="batchFailurePolicy"[\s\S]*value="continue"[\s\S]*value="stop"/);
  assert.match(runBatch, /runBatchQueue\(pairs, async \(pair, index\)/);
  assert.match(runBatch, /failurePolicy,[\s\S]*onError:/);
  assert.match(batch, /for \(let index = 0; index < pairs\.length; index \+= 1\)/);
  assert.match(batch, /await executePair\(pair, index\)/);
  assert.match(batch, /batchFailureAction\(failurePolicy, error\) === "stop"/);
  assert.match(batch, /pair\.status = error\?\.name === "AbortError" \? "cancelled" : "error"/);
  assert.match(runBatch, /state\.batch\.failurePolicy/);
  assert.match(app, /const failed = \["error", "cancelled"\]\.includes\(pair\.status\)/);
  assert.match(app, /успешно \$\{successful\} из \$\{total\}[\s\S]*?не объединено \$\{total - successful\}/);
  assert.match(app, /pair\.queueMessage \|\|/);
  assert.match(runBatch, /onStart:[\s\S]*?renderPair\(pair, index\)/);
  assert.doesNotMatch(runBatch, /refreshBatchValidation\(\)/);
  assert.doesNotMatch(queueRunner, /Promise\.all/);
});

test("batch scheduler supports named queues, serial execution, and engineering-session cleanup", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="batchScheduleTime"/);
  assert.match(html, /id="batchScheduleName"/);
  assert.match(html, /id="batchScheduleMode"/);
  assert.match(html, /id="batchScheduleInterval"/);
  assert.match(html, /id="batchScheduleDaily"/);
  assert.match(html, /id="scheduleBatchButton"/);
  assert.match(html, /id="stopScheduledBatchButton"/);
  assert.match(html, /id="scheduledBatchStatus"/);
  assert.match(html, /id="scheduledBatchList"/);
  assert.match(app, /import \{ createDailyScheduler, createSerialQueue, nextIntervalExecution, nextLocalExecution, normalizeScheduleName \} from "\.\/core\/daily-scheduler\.js"/);
  const schedule = app.slice(app.indexOf("function scheduleBatch()"), app.indexOf("\nasync function exportInventoryXlsx", app.indexOf("function scheduleBatch()")));
  assert.match(schedule, /batchQueueProblems\(state\.batch\.pairs\)/);
  assert.match(schedule, /state\.scheduledBatches\.values\(\)/);
  assert.match(schedule, /normalizeScheduleName\(\$\("#batchScheduleName"\)\.value/);
  assert.doesNotMatch(schedule, /stopScheduledBatch\("Предыдущее расписание/, "adding a named schedule must keep existing schedules active");
  assert.match(schedule, /nextLocalExecution\(hour, minute\)/);
  assert.match(schedule, /nextIntervalExecution\(intervalMinutes\)/);
  assert.match(schedule, /cloneBatchEntry\(pair\.main\)/);
  assert.match(schedule, /failurePolicy: state\.batch\.failurePolicy/);
  assert.match(schedule, /repeatDaily: \$\("#batchScheduleDaily"\)\.checked/);
  assert.match(schedule, /intervalMinutes: schedule\.intervalMinutes/);
  assert.match(schedule, /start\(\{ hour, minute, repeatDaily: schedule\.repeatDaily, intervalMinutes: schedule\.intervalMinutes \}\)/);
  assert.match(schedule, /scheduledBatchQueue\.enqueue\(\(\) =>/);
  assert.match(schedule, /runBatch\(schedule\.pairs, schedule\.strategy, schedule\.failurePolicy\)/);
  assert.match(app, /function renderScheduledBatches\(\)/);
  assert.match(app, /data-schedule-delete/);
  assert.match(app, /#runBatchButton"\)\.addEventListener\("click", \(\) => \{[\s\S]*?if \(batchLaunchPending\) return;[\s\S]*?scheduledBatchQueue\.enqueue\(\(\) => startSelectedBatch\(\)\)/);
  assert.match(schedule, /stopScheduledBatch\("Планировщик остановлен: инженерная сессия завершилась/);
  const endSession = app.slice(app.indexOf("function endEngineeringSession("), app.indexOf("\nasync function initializeEngineeringMode", app.indexOf("function endEngineeringSession(")));
  assert.match(endSession, /stopScheduledBatch\(/);
});

test("quality analysis is engineer-only and streams the complete selected Final locally", () => {
  const app = readFileSync("src/app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /id="dataQualityPanel"/);
  assert.match(html, /id="runDataQualityButton"/);
  assert.match(html, /Данные не отправляются во внешние сервисы/);
  const quality = app.slice(app.indexOf("async function runDataQualityAnalysis()"), app.indexOf("\nasync function renderDataQualityHistory", app.indexOf("async function runDataQualityAnalysis()")));
  assert.match(quality, /if \(!isEngineerActive\(\)\)/);
  assert.match(quality, /database\.forEachSnapshotChunk\(snapshot\.id/);
  assert.match(quality, /createDataQualityAccumulator\(\)/);
  assert.match(quality, /escapeHtml\(issue\.title\)/);
  assert.match(quality, /database\.saveDataQualityReport\(snapshot, report\)/);
  assert.match(app, /database\.dataQualityReportsPage\(\{ offset, limit: 20, scope: state\.analyticsSnapshotScope \}\)/);
  assert.match(app, /dataQualityHistoryPreviousButton/);
  assert.match(app, /dataQualityHistoryNextButton/);
  assert.match(html, /id="dataQualityHistoryPreviousButton"/);
  assert.match(html, /id="dataQualityHistoryNextButton"/);
  assert.match(html, /id="dataQualityHistoryStatus"/);
  assert.match(html, /id="dataQualityHistory"/);
  assert.match(app, /dataQualityPanel\.hidden = !engineer/);
});

test("every successful import passes its source File objects into atomic Final storage", () => {
  const app = readFileSync("src/app.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const recovery = readFileSync("src/core/source-file-recovery.js", "utf8");
  const buildConfig = readFileSync("scripts/build-config.js", "utf8");
  assert.match(app, /originalFiles: Object\.entries\(files\)\.filter\(\(\[, file\]\) => file\)\.map\(\(\[role, file\]\) => \(\{ role, file \}\)\)/);
  assert.match(app, /data-download-original=/);
  assert.match(app, /database\.getOriginalFile\(snapshotId, role\)/);
  assert.match(app, /data-restore-originals=/);
  assert.match(app, /isEngineerActive\(\) && sourceRoles\.length/);
  assert.match(app, /const restoreButton = event\.target\.closest\("\[data-restore-originals\]"\);[\s\S]*?restoreOriginalSources\(restoreButton\.dataset\.restoreOriginals, restoreButton\)/);
  assert.match(app, /prepareOriginalSourceRecovery\(snapshotId/);
  assert.match(app, /if \(!isEngineerActive\(\)\) throw new Error\("Восстановление исходников доступно только в инженерном режиме"\)/);
  assert.match(app, /const stagedByRole = new Map\(prepared\.map\(\(item\) => \[item\.role, item\]\)\)/);
  assert.match(recovery, /database\.getOriginalFile\(snapshotId, role\)/);
  assert.match(recovery, /await readTable\(file, role\)/);
  assert.match(recovery, /Инженерный сеанс завершился до восстановления файлов/);
  assert.match(buildConfig, /"src\/core\/source-file-recovery\.js"/);
  assert.match(html, /id="snapshotList"/);
  assert.match(database, /const stores = \[[\s\S]*?"originalFiles"\]/);
  assert.match(database, /this\.#putOriginalFiles\(tx\.objectStore\("originalFiles"\), id, originalFiles\)/);
  assert.match(database, /createObjectStore\("originalFiles", \{ keyPath: \["snapshotId", "role"\] \}\)/);
});

test("source restoration confirms replacements and validates the full queue before applying it", () => {
  const app = readFileSync("src/app.js", "utf8");
  const start = app.indexOf("async function restoreOriginalSources(");
  const end = app.indexOf("\nasync function executeEnrichment", start);
  const restore = app.slice(start, end);
  assert.ok(start >= 0 && end > start, "source restoration handler is present");
  assert.ok(restore.indexOf("globalThis.confirm(") < restore.indexOf("prepareOriginalSourceRecovery("), "replacement is confirmed before database reads");
  assert.ok(restore.indexOf("await prepareOriginalSourceRecovery(") < restore.indexOf("const stagedByRole = new Map("), "every original file is parsed before staging roles");
  assert.ok(restore.indexOf("const stagedByRole = new Map(") < restore.indexOf("setSourceTable(role, staged.file, staged.table"), "no queued source changes until all roles validate");
  assert.match(restore, /catch \(error\) \{\s*finishProgress\("Исходные файлы не восстановлены"\);\s*throw error;/);
});

test("source-key reuse includes a bounded streaming digest of each imported file", () => {
  const app = readFileSync("src/app.js", "utf8");
  const digest = readFileSync("src/core/incremental-sha256.js", "utf8");
  const sourceKey = readFileSync("src/core/source-key.js", "utf8");
  assert.match(app, /sourceDigests\[role\] = await sha256File\(file/);
  assert.match(app, /buildSourceKey\(\{ strategy, files, mappings, sourceDigests, mergeVersion: 3, addressReset \}\)/);
  assert.match(sourceKey, /sha256: String\(sourceDigests\[role\] \|\| ""\)/);
  assert.match(digest, /file\.slice\(offset, Math\.min\(fileSize, offset \+ chunkSize\)\)\.arrayBuffer\(\)/);
  assert.match(digest, /typeof file\?\.stream === "function"/);
  assert.match(digest, /const reader = stream\.getReader\(\)/);
  assert.match(digest, /typeof file\?\.arrayBuffer === "function"/);
  assert.match(digest, /bytes\.byteLength !== fileSize/);
  assert.match(digest, /requiresWholeBuffer = typeof file\?\.slice !== "function"[\s\S]*?typeof file\?\.arrayBuffer === "function"/);
});

test("enrichment caps diagnostic samples and the UI reports exact totals and truncation", () => {
  const core = readFileSync("src/core/enrichment.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(core, /MAX_DIAGNOSTIC_SAMPLES = 1_000/);
  assert.match(core, /retainDiagnosticSample\(diagnostics, "invalid"/);
  assert.match(core, /retainDiagnosticSample\(diagnostics, "unmatched"/);
  assert.match(core, /retainDiagnosticSample\(diagnostics, "decisions"/);
  assert.match(app, /counts\.unmatchedTruncated \|\| 0/);
  assert.match(app, /counts\.invalidTruncated \|\| 0/);
  assert.match(app, /counts\.conflictsTruncated \|\| 0/);
  assert.match(app, /identityConflictDetails\(result\.diagnostics\.conflicts, result\.diagnostics\.counts\.identityConflictsTotal\)/);
  assert.match(renderer, /Показаны первые \$\{preview\.length\} из \$\{total\.toLocaleString/);
});

test("Inventory candidate lookup iterates Final devices without building a second full reference list", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  assert.match(database, /async inventoryCandidatesForDevices\(devices = \[\], \{ batchSize = 250, onPage = null, includeExactAliases = false \} = \{\}\)[\s\S]*?for \(let offset = 0; offset < devices\.length; offset \+= pageLimit\)[\s\S]*?page\.clear\(\)/);
  assert.doesNotMatch(database, /const uniqueDevices = \[\.\.\.new Map\(devices\.filter/);
  assert.match(comparison, /acceptCandidates\(candidates[\s\S]*?previous\.push\(compactInventoryComparisonRecord\(record\)\)/);
  assert.doesNotMatch(comparison, /previous\[position\] = compactInventoryComparisonRecord\(previous\[position\]\)/);
  assert.match(comparison, /streamStarted = true;[\s\S]*?seenIds\.clear\(\)/);
  assert.match(comparison, /compactInventoryComparisonRecord[\s\S]*?for \(const \[field\] of COMPARED_FIELDS\)/);
});

test("single-file persistence streams staged output through analysis, Inventory comparison, and Final", () => {
  const app = readFileSync("src/app.js", "utf8");
  const enrichment = readFileSync("src/core/enrichment.js", "utf8");
  const database = readFileSync("src/data/database.js", "utf8");
  const taskStart = app.indexOf("async function runSingleFileAnalysisTask(");
  const taskEnd = app.indexOf("\nfunction renderFileCompareMapping(", taskStart);
  assert.ok(taskStart >= 0 && taskEnd > taskStart, "single-file analysis task must be discoverable");
  const task = app.slice(taskStart, taskEnd);
  const saveAnalysis = task.indexOf("database.saveSingleAnalysis(");
  const saveFinal = task.indexOf("database.saveFinal(");
  assert.ok(saveAnalysis >= 0 && saveAnalysis < saveFinal, "persist complete analysis chunks before consuming the device array");
  assert.match(task, /consumeDevices: true/);
  assert.match(task, /const previewDevices = result\.devices\.slice\(0, 20\)/);
  assert.match(task, /result\.devices = previewDevices/);
  assert.match(task, /savedAnalysisRecord = savedAnalysis/);
  assert.match(task, /result\.singleAnalysisId = savedAnalysis\.id/);
  assert.ok(task.indexOf("result.singleAnalysisId = savedAnalysis.id") < saveFinal, "full saved chunks must become the active export source before Final persistence begins");
  assert.ok(task.indexOf('$("#exportSingleCsvButton").disabled = false', task.indexOf("savedAnalysisRecord = savedAnalysis")) < saveFinal, "exports stay enabled if the later Final write rejects");
  assert.match(task, /Снимок снимок объединения не сохранён:[\s\S]*?error\.message/);
  assert.match(task, /Полный результат анализа сохранён в истории и доступен для экспорта/);
  assert.doesNotMatch(task, /database\.deleteSingleAnalysis\(savedAnalysis\.id\)/, "a saved analysis remains exportable if persisting its Final snapshot fails");
  assert.match(task, /database\.attachSingleAnalysisSnapshot\(savedAnalysis\.id, finalSnapshot\.id\)/);
  assert.match(app, /singleFileDevicesCsvBatchChunks\(database\.singleAnalysisDeviceChunks\(result\.singleAnalysisId\)\)/);
  assert.match(task, /analyzeSingleFileBatchesIntoStore\([\s\S]*?deviceStore: stagedDeviceStore/);
  assert.match(task, /else if \(\(Array\.isArray\(table\.rows\) && table\.rows\.length\) \|\| table\.rowsConsumed\)[\s\S]*?consumeStoredTableRows\(table, \{ batchSize: 500 \}\)[\s\S]*?analyzeSingleFileBatchesIntoStore\(table\.headers, batches/);
  assert.match(task, /enrichStandaloneDevices\(stagedDeviceStore, controller\.signal, \{ progressStart: 40, progressEnd: 58 \}\)/);
  assert.doesNotMatch(task, /readStagedDeviceRows\(stagedDeviceStore\)/);
  assert.match(task, /deviceStore: stagedDeviceStore\?\.count \? stagedDeviceStore : null/);
  assert.match(task, /prepareStagedInventoryComparison\(stagedDeviceStore, createdAt, \{/);
  assert.match(task, /stagedDeviceQueryId: stagedDeviceStore\.queryId/);
  assert.match(task, /historyPlanId: stagedComparison\.historyPlanId/);
  assert.match(task, /historyPlanEventCount: stagedComparison\.historyPlanEventCount/);
  assert.match(app, /appendFinalHistoryPlanEvents\(queryId, events, \{ offset: eventOffset \}\)/);
  assert.match(app, /reconcileAndCompareInventoryObservation\(page, candidates, timestamp\)/);
  assert.match(app, /await deviceStore\.writePage\(offset, page\)/);
  const inventoryPlanStart = app.indexOf("async function prepareStagedInventoryComparison(");
  const inventoryPlanEnd = app.indexOf("\nasync function completeSingleFileStageSummary(", inventoryPlanStart);
  const inventoryPlan = app.slice(inventoryPlanStart, inventoryPlanEnd);
  assert.doesNotMatch(inventoryPlan, /createInventoryObservationComparator/);
  assert.doesNotMatch(task, /comparisonStream: stagedComparison\.comparisonStream/);
  assert.match(app, /async function completeSingleFileStageSummary\(deviceStore, summary, \{ signal, onProgress/);
  assert.match(task, /completeSingleFileStageSummary\(stagedDeviceStore, result\.summary, \{[\s\S]*?signal: controller\.signal/);
  assert.match(task, /onProgress: \(\{ completed, total, phase \}\) => progress\(75 \+/);
  assert.match(task, /onProgress: \(\{ phase, completedDevices = 0, totalDevices = 0, completed = 0, total = 0 \}\) =>/);
  assert.match(task, /progress\(86 \+ \(totalDevices \?/);
  assert.match(app, /progressStart = 55, progressEnd = 90/);
  assert.match(task, /prepareStagedInventoryComparison\(stagedDeviceStore, createdAt, \{[\s\S]*?signal: controller\.signal/);
  assert.match(database, /async saveSingleAnalysis\([\s\S]*?deviceStore = null/);
  assert.match(task, /clearAnalyticsAggregateQuery\(stageId\)/);
  assert.match(enrichment, /: isPagedDeviceStore\(mainDevices\)\s*\? \{ devices: mainDevices, rowCount: mainDevices\.count, identityIndex: null \}/);
});

test("Final switch-address and Smartroom evidence maps are scoped to one source chunk", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const start = database.indexOf("async saveFinal(");
  const end = database.indexOf("async saveOriginalFiles(", start);
  assert.ok(start >= 0 && end > start, "saveFinal implementation must be discoverable");
  const saveFinal = database.slice(start, end);
  const chunkLoop = saveFinal.indexOf("for (let position = 0; position < initialChunkCount; position += 1)");
  const addressMap = saveFinal.indexOf("const addressEvidence = new Map()", chunkLoop);
  const roomMap = saveFinal.indexOf("const roomObservations = new Map()", chunkLoop);
  assert.ok(chunkLoop >= 0 && addressMap > chunkLoop && roomMap > chunkLoop);
  assert.match(saveFinal, /const chunkIndex = position/);
  assert.match(saveFinal, /let sourceChunk = usesStagedDevices \? \[\] : comparisonStream \? devices\.slice\(start, end\) : null/);
  assert.match(saveFinal, /stageStore\.openCursor\(range\)[\s\S]*?cursor\.delete\(\)/);
  assert.match(saveFinal, /sanitizeArrayRangeForDatabase\(devices, start, end, \{ dropEmbeddedSnapshotRows: true \}\)/);
  assert.match(saveFinal, /if \(consumeDevices && !usesStagedDevices\) for \(let index = start; index < end; index \+= 1\) devices\[index\] = null/);
  assert.ok(saveFinal.indexOf("if (sourceChunk) sourceChunk.length = 0", chunkLoop) < addressMap, "release each staged or comparison chunk before building per-chunk evidence");
  assert.match(saveFinal, /for \(const device of cleanChunk\) \{\s*const switchIp = String\(device\.switchIp/);
  assert.ok(saveFinal.indexOf("const addressEvidence = new Map()") === addressMap, "address grouping must not precede chunk iteration");
  assert.ok(saveFinal.indexOf("const roomObservations = new Map()") === roomMap, "room grouping must not precede chunk iteration");
  assert.match(saveFinal, /await deleteCursorRows\(evidenceStore, "by_snapshot", IDBKeyRange\.only\(id\)\)/);
  assert.match(saveFinal, /await deleteCursorRows\(roomMappingStore, "by_snapshot", IDBKeyRange\.only\(id\)\)/);
});

test("local archive metadata listing uses a cursor and targeted archive lookups", () => {
  const database = readFileSync("src/data/database.js", "utf8");
  const app = readFileSync("src/app.js", "utf8");
  assert.match(database, /async listLocalArchivesPage\(\{ after = null, limit = 25 \} = \{\}\) \{[\s\S]*?index\("by_created_id"\)[\s\S]*?openCursor\(range, "prev"\)[\s\S]*?cursor\.continue\(\)/);
  assert.match(database, /const DB_VERSION = 34;[\s\S]*?archives\.createIndex\("by_created_id", \["createdAt", "id"\]\)/);
  assert.doesNotMatch(database, /async listLocalArchives\(/);
  assert.match(database, /async listLocalArchivesPage\(\{ after = null, limit = 25 \} = \{\}\) \{[\s\S]*?return \{ rows, hasMore, nextCursor:/);
  assert.match(app, /database\.listLocalArchivesPage\(\{ after: catalog\.after, limit: 25 \}\)/);
  assert.match(app, /data-local-archive-next/);
  assert.match(app, /data-local-archive-previous/);
  assert.match(database, /async #localArchiveMetadata\(archiveId\) \{[\s\S]*?get\(archiveId\)/);
  assert.match(database, /async exportLocalArchiveStream\(archiveId, options = \{\}\) \{\s*const record = await this\.#localArchiveMetadata\(archiveId\)/);
  assert.match(database, /async restoreLocalArchive\(archiveId, \{[\s\S]*?maxRecordsPerBatch = ARCHIVE_RESTORE_INVENTORY_BATCH_SIZE,[\s\S]*?\} = \{\}\) \{\s*const inventoryRestoreBatchSize = boundedArchiveBatchSize\(maxRecordsPerBatch, ARCHIVE_RESTORE_INVENTORY_BATCH_SIZE\);[\s\S]*?const archive = await this\.#localArchiveMetadata\(archiveId\)/);
  assert.match(database, /async #deleteLegacyObservationImportIds\(archiveId\) \{[\s\S]*?tx\.objectStore\("legacyObservationImportIds"\)\.delete\(range\)/);
  assert.match(database, /db\.createObjectStore\("legacyObservationImportIds"\)/);
});

test("Dashboard and details reuse freshly loaded comparison baselines for history backfill", () => {
  const app = readFileSync("src/app.js", "utf8");
  assert.equal([...app.matchAll(/backfillComparisonDevices\(/g)].length, 2);
  assert.match(app, /async function ensureDashboardComparisonIndex\([\s\S]*?backfillComparisonDevices\([\s\S]*?inPlace: true/);
  assert.equal((app.match(/historySnapshotsAscending: true/g) || []).length, 2);
  assert.doesNotMatch(app, /\[\.\.\.state\.snapshotMetadata\]\.sort/);
  assert.equal([...app.matchAll(/ensureDashboardComparisonIndex\(/g)].length, 3);
  assert.match(app, /visitPreviousChunks: previousIndex\.snapshotId/);
  assert.match(app, /resolveIdentityChunk: previousIndex\.snapshotId/);
  assert.match(app, /backfillStats\.restoredFieldCount \+= restored\.restoredFieldCount/);
  assert.match(app, /historyMetadata\.length <= 32 && historyDeviceCount <= 50_000 \? new Map\(\) : null/);
  assert.match(app, /buildFinalAnalyticsIdentityIndex\(id, signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, devices, historicalIdentityLookupCache\)/);
  assert.match(app, /Подготовка индекса сравнения/);
  assert.match(app, /historyBackfill = \{\s*restoredFields: previousIndex\.restoredFieldCount/);
  assert.doesNotMatch(app, /packAlternateMacsInPlace\(previous\.devices\)/);
});

test("analytics consumers reuse the canonical ascending snapshot metadata order", () => {
  const app = readFileSync("src/app.js", "utf8");
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const workerClient = readFileSync("src/core/analytics-history-worker-client.js", "utf8");
  assert.match(app, /defaultSnapshotSelection\(state\.analyticsSnapshotScope\.snapshots, \{ snapshotsAscending: true \}\)/);
  assert.match(app, /aggregateSnapshotHistoryInWorker\(metadata, visitHistoryChunks, \{\s*snapshotsAscending: true/);
  assert.match(app, /aggregateSnapshotHistory\(metadata, visitHistoryChunks, \{ filters: historyFilters, snapshotsAscending: true \}\)/);
  assert.match(app, /buildSnapshotTotalSeries\(metadata, \{ snapshotsAscending: true \}\)/);
  assert.match(app, /collectPresenceTransitions\([\s\S]*?snapshotsAscending: true/);
  assert.match(analytics, /snapshotsAscending \? snapshots : \[\.\.\.snapshots\]\.sort/);
  assert.match(workerClient, /options\.snapshotsAscending \? snapshots : \[\.\.\.snapshots\]\.sort/);
});

test("period change categories render without requiring a two-Final comparison", () => {
  const app = readFileSync("src/app.js", "utf8");
  const handler = app.match(/async function renderAnalyticsChangeCategories\([\s\S]*?\n\}/)?.[0] || "";
  assert.match(handler, /if \(reportUsesPeriod\) return renderPeriodChangeCategory\(category \?\? state\.comparisonChangeCategory\);\s*if \(!comparison\) return;/);
});

test("completed Analytics is retained across tab navigation and incomplete work is refreshed", () => {
  const app = readFileSync("src/app.js", "utf8");
  const activation = app.match(/function activateView\(name\) \{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(activation, /if \(!state\.analytics\?\.detailsReady\) \{\s*state\.analytics = null;\s*state\.analyticsNeedsRefresh = true;\s*\} else \{\s*state\.analyticsNeedsRefresh = false;/);
  assert.match(activation, /if \(previousView === "analytics" && name !== "analytics"\) \{\s*invalidateAnalyticsRequests\(\);/);
});

test("MAC churn deduplicates each snapshot with indexed positions, not a full MAC-keyed map", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const tracker = analytics.match(/export function createPresenceChurnTracker\(\) \{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(tracker, /let seenInSnapshot = new Uint32Array\(0\)/);
  assert.match(tracker, /incoming\.positions\[incoming\.count\+\+\] = index/);
  assert.match(tracker, /previousPositions = current\.positions/);
  assert.match(tracker, /current\.details\.get\(mac\)/);
  assert.doesNotMatch(tracker, /incoming\.devices\s*=\s*new Map/);
});

test("Dashboard ambiguity excludes candidate objects without a flattened temporary array", () => {
  const analytics = readFileSync("src/core/analytics.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  assert.match(analytics, /const devices = new WeakSet\(\)/);
  assert.match(analytics, /const ambiguousDevices = new WeakSet\(\)/);
  assert.match(analytics, /function addAmbiguousDevices\(target, row\)[\s\S]*?for \(const candidate of row\?\.candidates \|\| \[\]\) \{\s*if \(candidate && typeof candidate === "object"\) target\.add\(candidate\)/);
  assert.match(analytics, /onAmbiguous: \(row\) => \{\s*if \(ambiguous\.length < MAX_COMPARISON_DIAGNOSTIC_PREVIEW\) ambiguous\.push\(row\);\s*addAmbiguousDevices\(ambiguousDevices, row\)/);
  assert.match(analytics, /comparisonPass\.isAmbiguousPreviousPosition\(position\)/);
  assert.match(comparison, /isAmbiguousPreviousPosition\(position\) \{\s*return Boolean\(summary\.ambiguousPositionMask\?\.\[position\]\)/);
  assert.match(analytics, /collectAmbiguousDevices\(comparison\.ambiguous \|\| \[\]\)/);
  assert.doesNotMatch(analytics, /ambiguous\.flatMap\(/);
});

test("Dashboard identity diagnostics keep bounded previews and reload exact pages from Final chunks", () => {
  const app = readFileSync("src/app.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  const renderer = readFileSync("src/ui/render.js", "utf8");
  assert.match(comparison, /export async function compareFinalIdentityDiagnosticPage[\s\S]*?rows\.push\(\{ type, row \}\)[\s\S]*?total !== summary\.ambiguous \+ summary\.identityConflicts/);
  assert.match(app, /compareFinalIdentityDiagnosticPage\([\s\S]*?database\.forEachSnapshotChunk\(currentId, visit\)/);
  assert.match(app, /loadIdentityDiagnosticsMarkup\(analytics, offset\)/);
  assert.match(app, /return ambiguous\.length \|\| identityConflicts\.length\s*\? pagedComparisonContent\([\s\S]*?: "";/);
  assert.match(app, /data-comparison-diagnostic-page/);
  assert.match(renderer, /export function comparisonDiagnosticsPageContent\(page\)/);
  assert.match(renderer, /Диагностика идентичности .*из \$\{total\.toLocaleString/);
});

test("first-baseline identity diagnostics use the sparse index and validate exact summary counts", () => {
  const app = readFileSync("src/app.js", "utf8");
  const comparison = readFileSync("src/core/comparison.js", "utf8");
  assert.match(app, /kind === "identityDiagnostics"\s*\? compareFinalIdentityDiagnosticPage/);
  assert.match(app, /result\.ambiguousCount !== Number\(analytics\.comparison\.ambiguousCount/);
  assert.match(comparison, /resolveIdentityChunk = null/);
  assert.match(comparison, /identityConflictCount \+= conflicts\.length/);
});

