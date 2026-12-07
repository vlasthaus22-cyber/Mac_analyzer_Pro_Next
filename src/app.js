import { tsvQuote } from "./core/csv-cell.js";
import { aggregateSnapshotHistory, buildAnalyticsPairFromChunks, buildSnapshotTotalSeries, collectPresenceTransitions, createUniqueAnalyticsDeviceFilter, defaultSnapshotSelection, releaseDashboardCurrentDevices, snapshotHistorySignature } from "./core/analytics.js";
import { MAIN_MAC_ABSENCE_WINDOW, mainAbsenceDeviceMatcher, mainAbsenceExportSheets, mainMacAbsenceReport } from "./core/main-mac-absence.js";
import { selectArchiveSnapshotIds } from "./core/portable-archive.js";
import { createDashboardDeviceMatcher, dashboardFilterOptions, dashboardStatusForKpi } from "./core/dashboard-filter.js";
import { buildDashboardFleetSeries } from "./core/dashboard-fleet.js";
import { createSnapshotTimeCache } from "./core/snapshot-time-cache.js";
import { resolveDashboardSnapshotPair } from "./core/dashboard-selection.js";
import { ANALYTICS_DISTINCT_METRICS, createCollector as createDatasetAnalyticsCollector, chartsSvg, collectAnalyticsBuckets, collectClusterBuckets, collectTopologyBuckets, applyAnalyticsAggregateView, pyqtFieldCoverageChartItems, pyqtRoomDistributionChartItems, pyqtVendorShareChartItems, pyqtVendorTopChartItems, renderClusters, renderOverview, renderTopology, writeClustersCsv, writeTopologyHtml } from "./core/analytics-detail.js";
import { batchStartPlan, batchMappingProblems, batchPairProblems, batchQueueProblems, compactSupportedBatchFiles, normalizeBatchPairing, pairBatchEntries, prepareBatchEntries, reassignBatchSource, runBatchQueue, unmatchedBatchEntries } from "./core/batch.js";
import { batchSourceFileRelativePath } from "./core/batch-directory-handles.js";
import { matchBatchFileMetadata } from "./core/batch-file-metadata.js";
import { createDailyScheduler, createSerialQueue, nextIntervalExecution, nextLocalExecution, normalizeScheduleName } from "./core/daily-scheduler.js";
import { runLegacyTaskQueue } from "./core/legacy-task-queue.js";
import { createBoundedBase64FileView } from "./data/base64-file.js";
import { streamJsonArray, writePrettyJson } from "./core/json-stream.js";
import { requestReadableStreamFileHandle, saveReadableStreamToFile } from "./core/file-stream.js";
import { createDataQualityAccumulator } from "./core/data-quality.js";
import { DEFAULT_EXTERNAL_VENDOR_SETTINGS, externalVendorCandidateMacs, importedExternalVendorSettingsFallback, normalizeExternalVendorMac, normalizeExternalVendorSettings } from "./core/external-vendor-settings.js";
import { clearExternalVendorCache, getExternalVendorCacheSummary, loadExternalVendorSettings, lookupExternalVendorMacs, saveExternalVendorSettings, testExternalVendorApi } from "./ui/external-vendor-controls.js";
import { DEFAULT_NOTIFICATION_SETTINGS, normalizeNotificationSettings } from "./core/notification-settings.js";
import { createNotificationSummaryAccumulator } from "./core/notification-summary.js";
import { deliverAnalysisNotification, loadNotificationSettings, saveNotificationChannel, testNotificationChannel } from "./ui/notification-controls.js";
import { historyDateSummaryHtml, openHistoryFromDateSummary } from "./ui/history-date-summary.js";
import { FINAL_SNAPSHOT_TYPE } from "./core/snapshot-kind.js";
import { createMacTimelineAccumulator, createMacTimelineStandaloneHistoryEvent, macTimelineHistoryLookupKey, compactMacTimelineDevice, deviceContainsNormalizedMac, compareFinalAbsencePage, compareFinalAdditionPage, compareFinalDevicePage, compareFinalIdentityDiagnosticPage, compareFinalModifiedDevicePage, compareFinalModificationDeviceGroupPage, compareFinalModificationEventPage, compareFinalUnchangedPage, createFinalComparisonSummary, createInventoryObservationComparator, reconcileAndCompareInventoryObservation, CURRENT_STATUS_MASK, legacyObservationTimelineEvent } from "./core/comparison.js";
import { readDatabaseStatusCache, writeDatabaseStatusCache } from "./core/database-status-cache.js";
import { estimateSha256WorkingSetBytes, sha256File } from "./core/incremental-sha256.js";
import { buildSourceKey, sourceKeyAddressReset } from "./core/source-key.js";
import { runCoalescedTask } from "./core/coalesced-task.js";
import { AUTO_SAVE_INTERVAL_MS, autoSaveXlsxFilename, isAutoSaveDue } from "./core/auto-save.js";
import { createCustomSourceFieldMapping, normalizeSourceMappingPreferences, rememberSourceMapping, restoreSourceMapping, upsertSourceMappingPreference } from "./core/source-mapping-preferences.js";
import { prepareOriginalSourceRecovery } from "./core/source-file-recovery.js";
import { inspectWorkspaceSourceHandle, requestWorkspaceSourcePermission, workspaceSourceFileMatchesRecord, WORKSPACE_SOURCE_ROLES } from "./core/workspace-source-handles.js";
import { BATCH_DIRECTORY_ROLES, inspectBatchDirectoryHandle, listBatchDirectoryFiles, requestBatchDirectoryPermission } from "./core/batch-directory-handles.js";
import { assertBrowserHeapCapacity, assertFilePairCapacity, assertSourceFileCapacity } from "./core/import-limits.js";
import { CHANGE_CATEGORIES, CHANGE_CATEGORY_LABELS, isCriticalHistoryChange, normalizeChangeType, pageComparisonChanges, pageComparisonModificationEvents, pageComparisonModificationGroups, summarizeChangeCategories } from "./core/change-categories.js";
import { compactComparisonDevice, trimComparisonBaseline, trimComparisonDeviceInPlace, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, finalAnalyticsIndexSignature } from "./core/compact-final-analytics.js";
import { enrich, mapRow } from "./core/enrichment.js";
import { filePreviewLookupDevice, fillFromPreviewCatalog } from "./core/file-preview.js";
import { stageFinalHistoryPlan } from "./core/history-plan.js";
import { DEFAULT_ENRICHMENT_FIELD_SETTINGS, normalizeEnrichmentFieldSettings } from "./core/enrichment-settings.js";
import { DEFAULT_COMPARISON_SETTINGS, normalizeComparisonSettings } from "./core/comparison-settings.js";
import { DEFAULT_HISTORY_ENRICHMENT_SETTINGS, normalizeHistoryEnrichmentSettings, normalizeLegacyWorkspaceFiles } from "./core/history-enrichment-settings.js";
import { legacyWorkspaceSourceRole, restoreLegacyWorkspaceMapping } from "./core/legacy-workspace-recovery.js";
import { applyHistoricalAddress, createHistoricalAddressAccumulator, createHistoricalAddressDeviceSummaryAccumulator, createAppliedSmartroomMappingSummaryAccumulator, createImportedSmartroomRoomIndexAccumulator, buildSmartroomRoomIndex, compareSwitchIpHistoryInBatches, mappingIndexPage } from "./core/historical-mapping.js";
import { createIpMappingDetector, DEFAULT_IP_ENRICHMENT_SETTINGS, detectIpMappingColumns, ipMappingsCsv, ipMappingsJson, ipMappingsXlsxSheets, normalizeIpEnrichmentSettings, normalizeIpMappings } from "./core/ip-mapping.js";
import { clusterPyqtFeatureRows, compactPyqtClusterLabels, writePyqtDeviceFeatures } from "./core/pyqt-clustering.js";
import { visitDeviceMacAddresses } from "./core/identity.js";
import { isFloorOnlyAddress, keyText, locationKey, normalizeIp, normalizeMac, text } from "./core/normalize.js";
import { createRequestGate } from "./core/request-gate.js";
import { canAccessView, createEngineerCredential, createEngineeringSession, engineeringSessionRemainingSeconds, isEngineeringSessionActive, normalizeEngineeringSessionMinutes, verifyEngineerCredential } from "./core/engineering-session.js";
import { DASHBOARD_CHART_WIDGETS, DASHBOARD_KPI_WIDGETS, DEFAULT_ANALYTICS_DASHBOARD_SETTINGS, isDashboardWidgetVisible, legacyAnalyticsDashboardSettings, normalizeAnalyticsDashboardSettings } from "./core/analytics-dashboard-settings.js";
import { analyticsDashboardHtmlChunks, analyticsDashboardXlsxSheets, analyticsSummaryXlsxSheets, buildAnalyticsDashboardExportModel } from "./core/analytics-dashboard-export.js";
import { drawDashboardExportChart, formatDashboardExportKpiValue } from "./ui/dashboard-export.js";
import { bindErrorBannerDismiss, currentOpenDialog, dismissErrorBanner, showErrorBanner } from "./ui/error-banner.js";
import { bindSourceFileDrop, bindSourceFilesDrop } from "./ui/file-drop.js";
import { BATCH_FILE_LIST_PAGE_SIZE, batchFileListPage, removeBatchFileAt } from "./ui/batch-file-list.js";
import { dataDirectoryControlState } from "./ui/data-directory-controls.js";
import { deleteOptionalHostSnapshot, deleteOptionalHostSnapshots, deleteOptionalHostWorkspaceFile, importOptionalHostOuiReferenceIntoDatabase, listOptionalHostHistoryForMac, listOptionalHostSnapshots, listOptionalHostWorkspaceFiles, loadOptionalHostDatabaseConnection, loadOptionalHostDiagnostics, optionalHostDatabaseExportHref, restoreOptionalHostWorkspaceFile, restoreWorkspaceBackupFromOptionalHost, runOptionalHostDatabaseMaintenance, saveOptionalHostWorkspaceFile, saveWorkspaceBackupToOptionalHost, scanOptionalHostBatchFolders, searchOptionalHostDatabase, uploadFinalSnapshotToOptionalHost, uploadInventoryToOptionalHost, uploadSnapshotHistoryToOptionalHost, uploadSQLiteBackupToOptionalHost } from "./ui/optional-host-controls.js";
import { createAnalyticsIdleScheduler, createBoundedComparisonPageCache, feedAnalyticsDatasetRows, reuseInFlightRequest, runAnalyticsInStages, usableAnalyticsFallback } from "./core/analytics-lifecycle.js";
import { aggregateSnapshotHistoryInWorker } from "./core/analytics-history-worker-client.js";
import { addRoomCatalogDevices, cachedRoomCatalogLoad, matchesRoomFilters, publishRoomCatalogForRevision, reconcileRoomCatalog, roomFilterCascadeOptions, roomFilterOptions, roomFilterSignature, ROOM_FILTER_FIELDS, uniqueRoomFilterSelection } from "./core/room-filters.js";
import { carryForwardRoomHistoryPage, compactRoomHistoryChunkInPlace, roomHistoryFallbackKey } from "./core/room-history.js";
import { backfillComparisonDevices } from "./core/history-enrichment.js";
import { defaultHistoryLogFilters, historyLogNeedsRefresh } from "./core/history-log-state.js";
import { exactMacSearchQuery, matchesDeviceSearch, searchResultDoubleClickTarget, searchSavedFinalSnapshots } from "./core/search.js";
import { analyzeSingleFile, analyzeSingleFileBatches, analyzeSingleFileBatchesIntoStore, countSingleFileDeviceFields, detectSingleFileMapping, formatSingleFileSourceRows, hasSingleFileMappingConflicts, SINGLE_FILE_FIELDS, singleFileDeviceJson, singleFileDevicesCsvBatchChunks, singleFileDevicesCsvChunks } from "./core/single-file-analysis.js";
import { createStagedMultiFileComparisonPlan, multiFileComparisonRowsPageAsync, multiFileComparisonWorkbookSheets, pairwiseComparisonCsvChunksAsync, pairwiseComparisonPairs, pairwiseCsvHeader } from "./core/multi-file-comparison.js";
import { fileComparisonColumns, fileComparisonCsvChunksFromPlan, fileComparisonExportRowsFromPlan, fileComparisonJsonFromPlan, fileComparisonRowsPagesFromPlan } from "./core/file-comparison-export.js";
import { createTextBlobStreamSink, readableTextStreamFromIterable, writeReadableStreamToWritable } from "./core/stream-writer.js";
import { DEFAULT_OUI_FORMATS, normalizeOuiFormats } from "./core/oui-formats.js";
import { selectTemporalSnapshotWindow, TemporalStatisticsAccumulator, temporalStatisticsCsvChunks } from "./core/temporal-statistics.js";
import { createLegacyDailyStatisticsAccumulator } from "./core/legacy-daily-statistics.js";
import { abortActiveControllers, escapeActionTarget, identifyShortcut, isShortcutAllowedWithoutEngineer } from "./core/shortcuts.js";
import { openInventoryColumnManagerDialog } from "./ui/inventory-column-manager-dialog.js";
import { guardEngineeringClick, isEngineeringOnlyInputTarget, isRestrictedEngineeringViewTarget } from "./ui/engineering-access.js";
import { cleanupPageHide } from "./core/page-lifecycle.js";
import { runBrowserDiagnostics } from "./core/diagnostics.js";
import { buildAnalyticsBugReport } from "./core/analytics-bug-report.js";
import { importLegacySQLiteFile, readLegacyTaskQueueFileFromSQLite, resolveLegacySQLiteFileSelection } from "./data/sqlite-database-importer.js";
import { sqliteImportStageProgress } from "./ui/progress.js";
import { isThemeChoice, legacyThemeChoice, resolveThemeChoice } from "./core/theme.js";
import { captureWorkspaceState, deleteWorkspaceState as deleteWorkspaceStateSetting, normalizeWorkspaceState, readWorkspaceState } from "./core/workspace-state.js";
import { LEGACY_PYQT_SETTINGS_MAX_BYTES, normalizeLegacyAutosaveSettings, normalizeLegacyPyQtNotificationConfig, normalizeLegacyPyQtSettings } from "./core/legacy-pyqt-settings.js";
import { isFinalSnapshot, SINGLE_ANALYSIS_SNAPSHOT_TYPE } from "./core/snapshot-kind.js";
import { countUploadHistorySnapshotCandidates, isCanonicalUploadHistoryOrder, selectUploadHistoryPage, snapshotDeviceMatchesHistorySearch, snapshotSourceNames, uploadHistorySnapshotCandidates } from "./core/upload-history.js";
import { selectVendorModelHistoryPage, vendorModelHistoryCsvChunks, VendorModelHistoryAccumulator } from "./core/vendor-model-history.js";
import { addCustomInventoryColumn, defaultInventoryColumnConfig, inventoryCellText, inventoryColumnConfigFromLegacyPreferences, inventoryColumnWidthAfterDrag, INVENTORY_DEFAULT_COLUMNS, moveInventoryColumn, normalizeInventoryColumnConfig, optimizeInventoryColumnWidths, removeCustomInventoryColumn, resetInventoryColumnConfigToDefaults, updateInventoryColumn, visibleInventoryColumns } from "./core/inventory-columns.js";
import { buildIeeeRegistryIndex, createOuiIndexOverlay, detectOuiColumns, ieeeCidCatalogPage, ieeeOuiRecordBatches, ieeeRegistryStatus, normalizeOuiPrefix, validateIeeeRegistry } from "./core/ieee-registry.js";
import { countMac5Occurrences, createModelPrefixAnalyticsCollector, modelPrefixAnalyticsXlsxSheets } from "./core/model-knowledge.js";
import { createVendorModelRuleLearner } from "./core/vendor-model-learning.js";
import { legacyOuiSeedMatchMap, LEGACY_OUI_SEED_VERSION } from "./core/legacy-oui-seed.js";
import { DEFAULT_VENDOR_DETECTOR_SETTINGS, legacyVendorDetectorSettings, normalizeVendorDetectorSettings } from "./core/vendor-detector.js";
import { inventorySearchCsvChunks, inventorySearchTsvChunks, tableRowsTsv, tableRowsTsvChunks } from "./core/table-actions.js";
import { createSnapshotXlsxSheets, writeSnapshotCsv, writeSnapshotHtml, writeSnapshotJson, writeSnapshotText, writeSnapshotYaml } from "./core/snapshot-export.js";
import { createSnapshotPdfBlob } from "./core/pdf-export.js";
import { createInventorySearchXlsxSheets, createInventoryXlsxSheets } from "./core/inventory-export.js";
import { createXlsxWorkbookStream, MAX_SHEET_DATA_ROWS } from "./core/xlsx-export.js";
import { historyExportSheets } from "./core/history-export.js";
import { buildDeviceAnalytics, collectDeviceAppearances, deviceAnalyticsContent, deviceAnalyticsHtmlChunks, deviceAnalyticsHtmlHistoryRows, deviceAnalyticsTxt, deviceAnalyticsXlsxSheets } from "./core/device-analytics.js";
import { activateLazyTab, initializeLazyTabs, queryAllLazyTabs, queryLazyTab } from "./ui/lazy-tabs.js";
import { initializeVirtualTables, refreshVirtualTable } from "./ui/virtual-table.js";
import { installTableSorter } from "./ui/table-sorter.js";
import { selectContextTableRow } from "./ui/table-context-selection.js";
import { Database, database as workspaceDatabase, databaseNameFromSearch } from "./data/database.js";
import { directoryArchiveStamp, getDirectoryArchiveFile, MAX_PORTABLE_ARCHIVE_BYTES, pickDataDirectory, queryDirectoryPermission, reauthorizeDirectoryHandle, requestDirectoryPermission, writeDirectoryArchive, writeDirectoryFile } from "./data/data-directory.js";
import { consumeStoredTableRows, assignSourceMapping, effectiveMergeMapping, detectMappingReport, FIELD_LABELS, SMARTROOM_DEFAULT_FIELDS, fileObservationDate, inspectPortableArchiveHeader, listXlsxSheets, mappingRecommendationsWithoutReservedColumns, readPortableArchiveEvents, readTable, readTablePreview, readTableRowBatches, setFileObservationDateOverride, smartroomLocationIdColumn, supportsBoundedTableRows } from "./data/importer.js";
import {
  comparisonContent,
  comparisonDiagnosticsPageContent,
  absentDevicesPageContent,
  churnContent,
  dashboardFleetDialogContent,
  dashboardAggregateDialogContent,
  dashboardChangeDeviceGroupsContent,
  fullRoomAddress,
  deviceTable,
  defaultHistoryLogColumnWidths,
  excelColumnLabel,
  modelPrefixAnalyticsContent,
  download,
  drawBars,
  drawPie,
  drawFinalChangeTrend,
  drawFinalTotalsTrend,
  drawLegacyDailyStatistics,
  drawWeekly,
  escapeHtml,
  HISTORY_LOG_COLUMNS,
  historyLogColumnControls,
  historyLogContent,
  createHistoryLogColumnWidthOptimizer,
  setHistoryLogGroupsOpen,
  legacyObservationLogContent,
  identityConflictDetails,
  finalHistoryComparisonDetails,
  identityCandidateComparisonMarkup,
  macTimelineContent,
  macTimelineCandidateRowsContent,
  macTimelineAppearancesContent,
  macTimelineSummaryStatsContent,
  normalizedHistoryLogColumns,
  normalizedHistoryLogColumnWidths,
  paginationSummary,
  renderKpis,
  renderRanked,
  renderSelect,
  roomAnomalyContent,
  roomPairComparisonContent,
  roomCoverageContent,
  roomTimelineObservationContent,
  roomTimelineIndexContent,
  setChartState,
  showDialog,
  unassignedDevicesContent,
} from "./ui/render.js";

const $ = (selector) => document.querySelector(selector) || queryLazyTab(selector);
const $$ = (selector) => [...document.querySelectorAll(selector), ...queryAllLazyTabs(selector)];
let database = workspaceDatabase;
const SHARED_FOLDER_POLL_MS = 60_000;
const SHARED_FOLDER_CACHE_PREFIX = "mac-analyzer-pro-next-shared-";
async function loadHistoricalRoomIndexFromDatabase(database, ids, { signal } = {}) {
  const index = new Map();
  for await (const page of database.smartroomRoomMappingPagesForIds(ids, { signal })) buildSmartroomRoomIndex(page, index);
  return index;
}
async function loadImportedRoomIndexFromDatabase(database, ids, { signal } = {}) {
  const accumulator = createImportedSmartroomRoomIndexAccumulator();
  await database.visitLegacySmartroomRoomMappingsForIds(ids, (record) => accumulator.accept(record), { signal });
  return accumulator.finish();
}
const scheduledBatchQueue = createSerialQueue();
let batchLaunchPending = false;
let batchSelectionPending = 0;
const workspaceStateQueue = createSerialQueue();
let ieeeOuiIndex = null;
let bundledIeeeRegistry = null;
let bundledOuiInitialization = Promise.resolve();
let macHistoryOptionsTimer = 0;
let macHistoryOptionsRequest = 0;

const TABLE_COLUMNS = INVENTORY_DEFAULT_COLUMNS;

const ROLE_FIELDS = Object.freeze({
  main: ["id", "deviceId", "serial", "mac", "mac2", "hostname", "ip", "switchIp", "switchPort", "authenticationTime", "manufacturer", "model", "deviceType", "deviceName", "smartroomId", "businessUnit", "city", "site", "floor", "room", "address", "physicalAddress", "locationPath"],
  smartroom: ["id", "deviceId", "serial", "mac", "mac2", "hostname", "ip", "switchIp", "switchPort", "authenticationTime", "manufacturer", "model", "deviceType", "deviceName", "smartroomId", "businessUnit", "city", "site", "floor", "room", "address", "physicalAddress", "locationPath"],
  ddio: ["reservationMac", "reservationIp", "leaseMac", "leaseIp"],
});

const MAIN_PRIMARY_FIELDS = Object.freeze(["mac", "ip", "switchIp", "switchPort", "authenticationTime", "deviceId", "serial", "manufacturer", "model"]);
const sourceExtraFields = new Set();

function collapseSourceMapping(container, selector, fieldAttribute, primaryFields = SMARTROOM_DEFAULT_FIELDS, sourceLabel = "SmartRoom", enabled = false, onToggle = () => {}) {
  const controls = [...container.querySelectorAll(selector)];
  const anchor = controls[0]?.closest("label");
  if (anchor) {
    const marker = document.createComment("Primary source fields");
    anchor.before(marker);
    for (const field of primaryFields) {
      const label = controls.find((control) => control.dataset[fieldAttribute] === field)?.closest("label");
      if (label) marker.before(label);
    }
    marker.remove();
  }
  const extra = controls.filter((control) => !primaryFields.includes(control.dataset[fieldAttribute]));
  if (!extra.length) return;
  const details = document.createElement("details");
  details.className = "mapping-extra-fields";
  const summary = document.createElement("summary");
  summary.textContent = `＋ Дополнительные поля ${sourceLabel}`;
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.checked = enabled;
  toggle.setAttribute("aria-label", `Учитывать дополнительные поля ${sourceLabel}`);
  toggle.dataset.includeExtraFields = sourceLabel;
  toggle.addEventListener("click", (event) => event.stopPropagation());
  toggle.addEventListener("change", () => onToggle(toggle.checked));
  summary.prepend(toggle);
  const grid = document.createElement("div");
  grid.className = "mapping-grid";
  details.append(summary, grid);
  for (const control of extra) { control.disabled = !enabled; grid.append(control.closest("label")); }
  container.append(details);
}

function allowedSourceMapping(role, mapping = {}) {
  const customFields = state.inventoryColumnConfig.columns.filter(({ custom }) => custom).map(({ key }) => key);
  const allowed = new Set([...ROLE_FIELDS[role], ...customFields]);
  return effectiveMergeMapping(role, Object.fromEntries(Object.entries(mapping || {}).filter(([field, index]) => allowed.has(field) && Number.isInteger(index) && index >= 0)), sourceExtraFields.has(role));
}

let savedFinalSearchController = null;

const state = {
  inventory: [],
  inventoryTotal: 0,
  inventoryColumnConfig: defaultInventoryColumnConfig(),
  inventoryColumnConfigLoaded: false,
  vendorDetectorSettings: DEFAULT_VENDOR_DETECTOR_SETTINGS,
  historyEnrichmentSettings: DEFAULT_HISTORY_ENRICHMENT_SETTINGS,
  ipEnrichmentSettings: DEFAULT_IP_ENRICHMENT_SETTINGS,
  enrichmentFieldSettings: DEFAULT_ENRICHMENT_FIELD_SETTINGS,
  comparisonSettings: DEFAULT_COMPARISON_SETTINGS,
  ouiFormats: DEFAULT_OUI_FORMATS,
  selectedDevices: new Set(),
  inventorySelectionRevision: 0,
  contextDevice: null,
  contextDeviceKey: "",
  contextRow: null,
  contextIsInventory: false,
  tableRevision: 0,
  tableController: null,
  activeSnapshot: null,
  snapshotMetadata: [],
  snapshotMetadataCanonical: false,
  analyticsSnapshotScope: { snapshots: [], sources: new Map(), hidden: new Set(), archivedIds: new Set() },
  analyticsArchiveFileIds: [],
  showArchivedSnapshots: false,
  analyticsScopeRequest: 0,
  localArchivePage: { after: null, previous: [], result: null, request: 0 },
  snapshotTimeCache: createSnapshotTimeCache((ids) => database.snapshotCreatedAtByIds(ids)),
  deviceAnalyticsRequestId: 0,
  legacyAutosavePage: 0,
  legacyAutosaveCursors: [null],
  legacyAutosavePageRequest: 0,
  roomCatalog: [],
  roomCatalogRevision: 0,
  roomCatalogPromise: null,
  roomFilterCascadeSignature: "",
  roomTimelineSnapshotIds: [],
  roomTimelineEntries: [],
  roomTimelineIndexPage: 1,
  roomTimelineSelectedId: "",
  roomTimelineRoom: {},
  roomTimelineKey: "",
  roomTimelineRevision: 0,
  roomTimelinePages: {},
  roomTimelineDiagnostics: 0,
  roomPair: null,
  roomPairPage: 1,
  sourceTables: { main: null, smartroom: null, ddio: null },
  sourceFiles: { main: null, smartroom: null, ddio: null },
  workspaceSourceHandles: { main: null, smartroom: null, ddio: null },
  workspaceCacheFiles: [],
  batchDirectoryHandles: { main: null, smartroom: null, ddio: null },
  switchIpChangeQueryId: "",
  switchIpChangeTotal: 0,
  switchIpChangesOffset: 0,
  switchIpChangePageRequest: 0,
  mappings: { main: {}, smartroom: {}, ddio: {} },
  sourceMappingPreferences: { main: [], smartroom: [], ddio: [] },
  legacyWorkspaceSources: [],
  search: "",
  page: 1,
  pageSize: 50,
  sort: { field: "mac", direction: 1 },
  workspaceView: "search",
  workspaceAutosaveTimer: 0,
  analytics: null,
  dataQualityHistoryOffset: 0,
  dataQualityHistoryRequestId: 0,
  externalVendorApiSettings: { ...DEFAULT_EXTERNAL_VENDOR_SETTINGS },
  externalVendorApiProviders: [],
  notificationApiSettings: normalizeNotificationSettings({ channels: DEFAULT_NOTIFICATION_SETTINGS }),
  analyticsNeedsRefresh: false,
  analyticsClusterPage: 0,
  analyticsClusterCursors: [null],
  analyticsTopologyPage: 0,
  analyticsTopologyPortPages: {},
  analyticsTopologyDevicePages: {},
  analyticsTopologyDevicePageData: {},
  analyticsTopologyUnassignedPage: 0,
  analyticsTopologyUnassignedPageData: null,
  analyticsUnassignedDeviceRequest: 0,
  analyticsComparisonDetailRequest: 0,
  analyticsComparisonPageCache: createBoundedComparisonPageCache(),
  analyticsRoomAnomalySnapshotId: "",
  analyticsRoomAnomalyPages: {},
  analyticsRoomAnomalyList: null,
  analyticsRoomAnomalyListRequest: 0,
  analyticsRoomAnomalyDistributionPages: {},
  analyticsRoomAnomalyDistributionRequests: new Map(),
  analyticsRoomAnomalyAnalytics: null,
  dashboardFleet: null,
  dashboardFleetOffset: 0,
  analyticsRoomCoveragePages: {},
  analyticsRoomCoverageRequests: new Map(),
  analyticsRoomCoverageSnapshotId: "",
  analyticsRoomCoverageOnlyAllChanged: false,
  analyticsRoomCoverageList: null,
  analyticsRoomCoverageListRequest: 0,
  analyticsRequests: createRequestGate(),
  dataDirectoryHandle: null,
  dataDirectoryMode: "publisher",
  sharedFolderTimer: 0,
  sharedFolderPulling: false,
  dataDirectoryController: null,
  dataDirectoryPermission: "unavailable",
  dataDirectoryArchiveWritable: false,
  dataDirectoryWriteFailed: false,
  dataDirectoryIssue: "",
  dataDirectorySyncing: false,
  dataDirectorySyncRequested: false,
  autoSaveTimer: 0,
  autoSaveLastAttemptAt: 0,
  autoSaveRunning: false,
  deviceAnalytics: null,
  modelPrefixAnalytics: null,
  historyLog: { filters: {}, cursor: null, previous: [], page: null, requestId: 0, loaded: false, initialized: false, initializing: null, loadedRevision: -1, columns: HISTORY_LOG_COLUMNS.map(({ key }) => key), columnWidths: normalizedHistoryLogColumnWidths(null), selectedIds: new Set() },
  historyDateSummary: { queryId: null, cursor: null, hasMore: false },
  legacyObservationLog: { filters: {}, cursor: null, previous: [], page: null, requestId: 0, selectedIds: new Set(), queueTaskId: "" },
  uploadHistory: { query: "", from: "", to: "", vendor: "", model: "", room: "", page: 1, limit: 50, results: null, resultMatchingDeviceCounts: new Map(), requestId: 0, selectedIds: new Set() },
  snapshotDetail: { id: "", page: 1 },
  vendorModelHistory: { data: null, kind: "vendors", query: "", page: 1, loading: false },
  temporalStatistics: null,
  temporalStatisticsWindowSignature: "",
  temporalStatisticsRequests: new Map(),
  temporalDataRevision: 0,
  activeMacTimelineQueryId: "",
  comparisonViews: new Map(),
  comparisonChangeCategory: "all",
  comparisonChangeOffset: 0,
  changeReportSettings: { mode: "snapshots", from: "", to: "" },
  periodChangePage: { category: "all", cursor: null, previous: [], page: null, requestId: 0 },
  periodChangeSummary: null,
  comparisonViewSequence: 0,
  temporalRevision: 0,
  ipMappingImport: null,
  ouiImport: null,
  ouiImportController: null,
  controller: null,
  batch: { main: [], smartroom: [], ddio: [], entries: { main: [], smartroom: [], ddio: [] }, filePages: { main: 1, smartroom: 1, ddio: 1 }, pairs: [], pairing: { mode: "nearest", toleranceHours: 24 }, failurePolicy: "continue" },
  scheduledBatches: new Map(),
  legacyTaskSchedulers: new Map(),
  singleFile: { file: null, table: null, mapping: {}, mappingReviewed: false, result: null, sheets: [], sheetName: "" },
  singleAnalysisDevicePage: 1,
  singleAnalysisDevicePageSize: 100,
  singleAnalysisDevicePageRequest: 0,
  singleAnalysisHistory: { query: "", page: 1, result: null },
  singleFileRevision: 0,
  singleFileController: null,
  fileCompare: { files: [null, null], tables: [null, null], mappings: [{}, {}], result: null, page: 1, ambiguousPage: 1, pageSize: 100, revision: 0, controller: null },
  multiCompare: { files: [], pairs: [], currentResult: null, page: 1, pageSize: 100 },
  engineeringCredential: null,
  engineeringSession: null,
  renderedEngineerMode: null,
  engineeringSessionTimer: 0,
  engineeringSessionMinutes: 30,
  analyticsDashboardSettings: { ...DEFAULT_ANALYTICS_DASHBOARD_SETTINGS },
  analyticsAutoRefreshTimer: 0,
  analyticsAutoRefreshing: false,
  mac5Rules: { query: "", cursor: null, previous: [], page: null, requestId: 0 },
};

const optionalHostSnapshotPage = { after: "", previous: [], items: [], selected: new Set() };

const ieeeCidCatalogState = { query: "", page: 1, pageSize: 20 };
let progressGeneration = 0;
let progressHideTimer = 0;

async function downloadReadableStream(filename, stream, mimeType, description, fileHandle = null, { streamToDiskOnly = false } = {}) {
  const extension = [".macarchive.json", ".madb.json"].find((suffix) => filename.endsWith(suffix))
    || `.${String(filename).split(".").at(-1) || "json"}`;
  try {
    const saved = await saveReadableStreamToFile(stream, {
      suggestedName: filename,
      description,
      mimeType,
      extension,
      fileHandle,
    });
    if (saved) return "saved";
  } catch (error) {
    if (error?.name === "AbortError") return "cancelled";
    throw error;
  }
  if (streamToDiskOnly) throw new Error("Полная база JSON не помещается в память браузера для обычной загрузки. Используйте Chrome или Edge и сохранение файла через системное окно.");
  const blob = await new globalThis.Response(stream, { headers: { "Content-Type": mimeType } }).blob();
  download(filename, blob, mimeType);
  return "downloaded";
}

async function resolveSaveHandle(handleRequest) {
  if (!handleRequest) return { fileHandle: null, cancelled: false };
  try {
    return { fileHandle: await handleRequest, cancelled: false };
  } catch (error) {
    if (error?.name === "AbortError") return { fileHandle: null, cancelled: true };
    throw error;
  }
}

async function downloadTextWriterExport(filename, mimeType, description, produce, { fileHandle: suppliedHandle = null, pickerResolved = false } = {}) {
  const handleRequest = pickerResolved ? null : requestReadableStreamFileHandle({
    suggestedName: filename,
    description,
    mimeType: mimeType.split(";")[0],
    extension: `.${String(filename).split(".").at(-1) || "txt"}`,
  });
  const resolved = await resolveSaveHandle(handleRequest);
  if (resolved.cancelled) return "cancelled";
  const fileHandle = pickerResolved ? suppliedHandle : resolved.fileHandle;
  if (fileHandle) {
    const writable = await fileHandle.createWritable();
    try {
      await produce(writable);
      await writable.close();
      return "saved";
    } catch (error) {
      if (typeof writable.abort === "function") await writable.abort(error).catch(() => {});
      throw error;
    }
  }
  if (typeof globalThis.TransformStream === "function") {
    const encoder = new globalThis.TextEncoder();
    const transform = new globalThis.TransformStream({
      transform(chunk, controller) { controller.enqueue(encoder.encode(String(chunk))); },
    });
    const writer = transform.writable.getWriter();
    const textWriter = { write: (chunk) => writer.write(String(chunk)) };
    const savePromise = downloadReadableStream(filename, transform.readable, mimeType, description);
    const producePromise = (async () => {
      try {
        await produce(textWriter);
        await writer.close();
      } catch (error) {
        await writer.abort(error).catch(() => {});
        throw error;
      }
    })();
    try {
      const result = await savePromise;
      if (result === "cancelled") {
        await writer.abort(new DOMException("Сохранение отменено", "AbortError")).catch(() => {});
        await producePromise.catch(() => {});
        return result;
      }
      await producePromise;
      return result;
    } catch (error) {
      await writer.abort(error).catch(() => {});
      await producePromise.catch(() => {});
      throw error;
    }
  }
  const sink = createTextBlobStreamSink(mimeType);
  if (!sink) throw new Error("Потоковый экспорт недоступен в этом браузере");
  try {
    await produce(sink.writable);
    await sink.writable.close();
    download(filename, await sink.blobPromise, mimeType);
    return "downloaded";
  } catch (error) {
    await sink.writable.abort(error);
    await sink.blobPromise.catch(() => {});
    throw error;
  }
}

function showError(error) {
  const banner = $("#errorBanner");
  const occurrence = error && (typeof error === "object" || typeof error === "function") ? error : String(error);
  showErrorBanner(banner, error instanceof Error ? error.message : String(error), { dialog: currentOpenDialog(), occurrence });
  const errorName = error instanceof Error && /^[a-z][a-z0-9]{0,63}$/i.test(error.name) ? error.name : "Error";
  console.error("[MAC Analyzer]", errorName);
  database.recordApplicationLog("ui_error", errorName).catch(() => {});
}

let displayedDashboard = null;

async function showAnalyticsBugReport() {
  const button = $("#analyticsBugReportButton");
  button.disabled = true;
  const analytics = displayedDashboard;
  const latestId = analytics?.unassignedSnapshot?.id || state.analyticsSnapshotScope.snapshots.at(-1)?.id;
  const snapshotId = analytics?.current?.id || latestId;
  const uiCounts = {};
  if (analytics) {
    for (const key of ["devices", "modified", "absent", "unchanged", "manufacturers", "rooms", "withoutRoom"]) {
      const value = $("#analyticsKpis")?.querySelector(`[data-kpi="${key}"] strong`)?.textContent?.replace(/\s/g, "");
      if (/^\d+$/.test(value || "")) uiCounts[key] = Number(value);
    }
  }
  try {
    const chartCounts = {};
    const roomOverview = [...$("#datasetOverview").querySelectorAll(".bar-item")].find((row) => row.querySelector(".bar-label span")?.textContent === "Помещений")?.querySelector("strong")?.textContent.replace(/\s/g, "");
    if (/^\d+$/.test(roomOverview || "")) chartCounts.roomOverview = Number(roomOverview);
    for (const [key, id] of [["statusVendors", "dashboardStatusVendorsChart"], ["vendorTop", "pyqtVendorTopChart"], ["roomTop", "pyqtRoomDistributionChart"], ["changedFields", "dashboardStatusFieldsChart"], ["absentVendors", "dashboardStatusAbsentChart"]]) {
      const values = globalThis.Chart?.getChart?.($("#" + id))?.data?.datasets?.[0]?.data;
      if (Array.isArray(values) && values.every((value) => Number.isSafeInteger(value) && value >= 0)) chartCounts[key] = values.reduce((sum, value) => sum + value, 0);
      else if (document.querySelector(`[data-chart-state="${id}"]`)?.textContent === "Нет данных для построения графика.") chartCounts[key] = 0;
    }
    const listCounts = {};
    let comparisonReadFailures = 0;
    if (analytics && analytics === state.analytics) {
      for (const [key, kind] of [["modified", "modifiedDevices"], ["absent", "absent"], ["unchanged", "unchanged"]]) {
        try {
          const page = await loadDashboardComparisonPage(analytics, kind, 0, 1, {}, false);
          if (page) listCounts[key] = page.total;
          else comparisonReadFailures++;
        } catch { comparisonReadFailures++; }
      }
    }
    const report = await buildAnalyticsBugReport({
      analytics,
      visitLatestChunks: latestId && latestId !== snapshotId ? (visit) => database.forEachSnapshotChunk(latestId, visit) : null,
      visitCurrentChunks: (visit) => snapshotId ? database.forEachSnapshotChunk(snapshotId, visit) : Promise.resolve(null),
      applicationLog: await database.applicationLog().catch(() => []), uiCounts, chartCounts, listCounts, comparisonReadFailures,
      changeReportMode: state.changeReportSettings.mode, periodEventCount: state.periodChangeSummary?.counts?.all,
    });
    if (report.mismatchCount) await database.recordApplicationLog("analytics_audit_mismatch", "").catch(() => {});
    showDialog($("#detailsDialog"), "Отчёт о багах аналитики", '<p>Отчёт сформирован локально. Просмотрите его перед передачей. Тексты ошибок и данные устройств исключены.</p><button type="button" class="button primary" data-download-bug-report>Скачать TXT</button><pre data-bug-report-preview></pre>');
    $("#detailsDialog [data-bug-report-preview]").textContent = report.text;
    $("#detailsDialog [data-download-bug-report]").addEventListener("click", () => download("analytics-bug-report.txt", report.text, "text/plain;charset=utf-8"));
  } finally {
    button.disabled = false;
  }
}

async function compareInventoryObservationFromDatabase(devices, timestamp) {
  const comparator = createInventoryObservationComparator(devices, timestamp);
  await database.inventoryCandidatesForDevices(devices, {
    batchSize: 250,
    includeExactAliases: true,
    onPage: (candidates) => comparator.acceptCandidates(candidates),
  });
  return comparator.finish();
}

async function prepareStagedInventoryComparison(deviceStore, timestamp, { signal, onProgress = () => {} } = {}) {
  const queryId = `history-plan:${Date.now()}:${crypto.randomUUID()}`;
  let eventOffset = 0;
  const summary = { addedCount: 0, modifiedDeviceCount: 0, unchangedCount: 0, ambiguousCount: 0, identityConflictCount: 0 };
  try {
    for (let offset = 0; offset < deviceStore.count; offset += 250) {
      if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
      const page = await deviceStore.readPage(offset, 250);
      const candidates = await database.inventoryCandidatesForDevices(page, {
        batchSize: 250,
        includeExactAliases: true,
      });
      const comparison = reconcileAndCompareInventoryObservation(page, candidates, timestamp);
      await deviceStore.writePage(offset, page);
      for (const field of Object.keys(summary)) summary[field] += Number(comparison[field] || 0);
      const events = [
        ...comparison.added.map((device) => ({ type: "added", device: { id: device.id, mac: device.mac } })),
        ...comparison.modified.map((row) => ({
          type: "modified",
          row: {
            after: {
              id: row.after.id,
              mac: row.after.mac,
              possibleIps: row.after.possibleIps,
              possibleIpsTruncated: row.after.possibleIpsTruncated,
            },
            changes: row.changes,
          },
        })),
      ];
      await database.appendFinalHistoryPlanEvents(queryId, events, { offset: eventOffset });
      eventOffset += events.length;
      onProgress(Math.min(deviceStore.count, offset + page.length));
    }
    if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
    return {
      historyPlanId: queryId,
      historyPlanEventCount: eventOffset,
      historyComparison: { ...summary, absentCount: 0, timestamp },
    };
  } catch (error) {
    await database.clearAnalyticsAggregateQuery(queryId).catch(() => {});
    throw error;
  }
}

async function completeSingleFileStageSummary(deviceStore, summary, { signal, onProgress = () => {} } = {}) {
  const queryId = `single-analysis-summary:${crypto.randomUUID()}`;
  const fields = { manufacturer: 0, model: 0, address: 0, room: 0, switchIp: 0 };
  const metrics = { manufacturers: "manufacturer", models: "model", rooms: "room" };
  try {
    for (let offset = 0; offset < deviceStore.count; offset += 500) {
      if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
      const devices = await deviceStore.readPage(offset, 500);
      const counts = countSingleFileDeviceFields(devices);
      fields.manufacturer += counts.withManufacturer;
      fields.model += counts.withModel;
      fields.address += counts.withAddress;
      fields.room += counts.withRoom;
      fields.switchIp += counts.withSwitchIp;
      const macs = [];
      const aggregate = Object.fromEntries(Object.keys(metrics).map((metric) => [metric, []]));
      for (const device of devices) {
        if (device.mac) macs.push(device.mac);
        for (const [metric, field] of Object.entries(metrics)) {
          aggregate[metric].push({ value: String(device[field] || "Не указано"), count: 1 });
        }
      }
      await database.addAnalyticsDistinctBatch(queryId, "unique-mac", macs);
      await database.mergeAnalyticsAggregateBatches(queryId, aggregate);
      onProgress(Math.min(deviceStore.count, offset + devices.length));
    }
    const [uniqueMacs, manufacturers, models, rooms] = await Promise.all([
      database.analyticsAggregateCount(queryId, "unique-mac"),
      database.analyticsAggregateTop(queryId, "manufacturers", 10, "ru", { tieBreak: "numeric" }),
      database.analyticsAggregateTop(queryId, "models", 10, "ru", { tieBreak: "numeric" }),
      database.analyticsAggregateTop(queryId, "rooms", 10, "ru", { tieBreak: "numeric" }),
    ]);
    return {
      ...summary,
      valid: deviceStore.count,
      uniqueMacs,
      withManufacturer: fields.manufacturer,
      withModel: fields.model,
      withAddress: fields.address,
      withRoom: fields.room,
      withSwitchIp: fields.switchIp,
      manufacturers: manufacturers.map(({ value: label, count: value }) => ({ label, value })),
      models: models.map(({ value: label, count: value }) => ({ label, value })),
      rooms: rooms.map(({ value: label, count: value }) => ({ label, value })),
    };
  } finally {
    await database.clearAnalyticsAggregateQuery(queryId).catch(() => {});
  }
}

function createSingleAnalysisDeviceStageStore(queryId) {
  return {
    queryId,
    count: 0,
    async appendPage(devices, { offset, total, identityEntries = new Map() }) {
      const appended = await database.appendFinalDeviceStageChunk(queryId, devices, { offset, total, identityEntries });
      this.count = offset + appended;
      return appended;
    },
    readPage: (offset, limit) => database.finalDeviceStagePage(queryId, { offset, limit }),
    readPositions: (positions) => database.finalDeviceStageDevicesAtPositions(queryId, positions),
    readIdentityEntries: (keys) => database.finalDeviceStageIdentityEntries(queryId, keys),
    writeIdentityEntries: (entries, maxPositionExclusive) => database.writeFinalDeviceStageIdentityEntries(
      queryId, entries, { maxPositionExclusive },
    ),
    writePositions: (updates) => database.replaceFinalDeviceStageDevicesAtPositions(queryId, updates),
    writePage: (offset, devices) => database.replaceFinalDeviceStagePage(queryId, { offset, devices }),
    finalize: (total) => database.finalizeFinalDeviceStage(queryId, total),
  };
}

function isEngineerActive() {
  return isEngineeringSessionActive(state.engineeringSession);
}

async function sendAnalysisNotification(title, message, summaryDetails = {}) {
  if (!Object.values(state.notificationApiSettings.channels).some((channel) => channel.enabled)) return;
  const { snapshotId, ...notificationFields } = summaryDetails;
  try {
    const summary = createNotificationSummaryAccumulator();
    if (snapshotId) await database.forEachSnapshotChunk(snapshotId, (chunk) => summary.acceptChunk(chunk));
    const result = await deliverAnalysisNotification({ type: "analysis", title, message, ...notificationFields, ...summary.finish() });
    const failed = Object.entries(result.channels || {}).filter(([, status]) => status !== "sent").map(([channel]) => channel);
    $("#externalNotificationStatus").textContent = failed.length
      ? "Внешняя доставка не выполнена для каналов: " + failed.join(", ") + ". Проверьте настройки."
      : "Сводка анализа отправлена во включённые каналы.";
  } catch {
    $("#externalNotificationStatus").textContent = "Внешняя доставка не выполнена. Проверьте optional host и настройки канала.";
  }
}

const notificationChannelFields = Object.freeze({
  email: ["enabled", "host", "port", "security", "username", "sender", "recipients", "password"],
  telegram: ["enabled", "chatId", "botToken"],
  slack: ["enabled", "webhookUrl"],
});
const notificationControlIds = Object.freeze([
  "externalNotificationStatus",
  "notificationEmailEnabled", "notificationEmailHost", "notificationEmailPort", "notificationEmailUsername", "notificationEmailSender", "notificationEmailRecipients", "notificationEmailPassword", "notificationEmailClearSecret", "notificationEmailSecretStatus", "saveNotificationEmail", "testNotificationEmail",
  "notificationEmailSecurity",
  "notificationTelegramEnabled", "notificationTelegramChatId", "notificationTelegramBotToken", "notificationTelegramClearSecret", "notificationTelegramSecretStatus", "saveNotificationTelegram", "testNotificationTelegram",
  "notificationSlackEnabled", "notificationSlackWebhookUrl", "notificationSlackClearSecret", "notificationSlackSecretStatus", "saveNotificationSlack", "testNotificationSlack",
]);

function notificationElementId(channel, field) {
  const prefix = channel === "email" ? "notificationEmail" : "notification" + channel[0].toUpperCase() + channel.slice(1);
  const suffix = { enabled: "Enabled", host: "Host", port: "Port", security: "Security", username: "Username", sender: "Sender", recipients: "Recipients", password: "Password", chatId: "ChatId", botToken: "BotToken", webhookUrl: "WebhookUrl" }[field];
  return prefix + suffix;
}

function applyNotificationSettings(settings) {
  state.notificationApiSettings = normalizeNotificationSettings(settings);
  for (const channel of ["email", "telegram", "slack"]) {
    const config = state.notificationApiSettings.channels[channel];
    for (const [field, value] of Object.entries(config)) {
      const control = $("#" + notificationElementId(channel, field));
      if (!control) continue;
      if (control.type === "checkbox") control.checked = value === true;
      else control.value = Array.isArray(value) ? value.join(", ") : String(value ?? "");
    }
    const secretConfigured = state.notificationApiSettings.secretsConfigured[channel];
    const secretStatus = $("#notification" + channel[0].toUpperCase() + channel.slice(1) + "SecretStatus");
    if (secretStatus) secretStatus.textContent = secretConfigured
      ? "Секрет сохранён локально под защитой Windows DPAPI; его значение не читается в браузер."
      : "Секрет не сохранён.";
  }
}

async function loadNotificationApiSettings() {
  if (!notificationControlIds.every((id) => document.getElementById(id))) return;
  try {
    const settings = await loadNotificationSettings();
    applyNotificationSettings(settings);
    $("#externalNotificationStatus").textContent = "Настройки optional host загружены. Внешние каналы выключены, пока вы их явно не включите.";
  } catch {
    let migratedSettings = null;
    try {
      const storedSettings = await database.getSetting("legacyPyQtNotificationSettings", null);
      if (storedSettings) migratedSettings = normalizeNotificationSettings(storedSettings);
    } catch { /* IndexedDB may not be available during early bootstrap. */ }
    if (migratedSettings) applyNotificationSettings(migratedSettings);
    $("#externalNotificationStatus").textContent = migratedSettings
      ? "Настройки каналов PyQt восстановлены из локального импорта; все каналы выключены, секреты нужно ввести заново. Для сохранения запустите optional host."
      : "Внешние каналы доступны только при запуске optional host на этом компьютере; локальный журнал работает автономно.";
  }
}

async function importLegacyPyQtNotificationConfig(file) {
  if (!file) return;
  if (file.size > LEGACY_PYQT_SETTINGS_MAX_BYTES) throw new Error("Файл уведомлений PyQt больше допустимого размера 1 МиБ");
  const settings = normalizeLegacyPyQtNotificationConfig(JSON.parse(await file.text()));
  await database.setSetting("legacyPyQtNotificationSettings", settings);
  const previousSecrets = state.notificationApiSettings?.secretsConfigured || {};
  applyNotificationSettings({ ...settings, secretsConfigured: previousSecrets });
  $("#externalNotificationStatus").textContent = "Непарольные настройки перенесены локально. Каналы выключены; пароли, Telegram token и Slack webhook не переносились. Для сохранения запустите optional host и сохраните каждый канал.";
}

async function saveNotificationApiChannel(channel) {
  const values = {};
  for (const field of notificationChannelFields[channel]) {
    const control = $("#" + notificationElementId(channel, field));
    if (!control) continue;
    values[field] = control.type === "checkbox" ? control.checked : control.type === "number" ? Number(control.value) : control.value;
  }
  if (channel === "email") values.recipients = String(values.recipients || "").split(/[;,]/).map((item) => item.trim()).filter(Boolean);
  const secretField = { email: "password", telegram: "botToken", slack: "webhookUrl" }[channel];
  const clearSecret = $("#notification" + channel[0].toUpperCase() + channel.slice(1) + "ClearSecret").checked;
  const result = await saveNotificationChannel(channel, values, { [secretField]: values[secretField] }, { clearSecret });
  state.notificationApiSettings.channels[channel] = result.settings.channels[channel];
  state.notificationApiSettings.secretsConfigured[channel] = result.settings.secretsConfigured[channel];
  const secretControl = $("#" + notificationElementId(channel, secretField));
  if (secretControl) secretControl.value = "";
  $("#notification" + channel[0].toUpperCase() + channel.slice(1) + "ClearSecret").checked = false;
  applyNotificationSettings(state.notificationApiSettings);
  $("#externalNotificationStatus").textContent = "Настройки " + channel + " сохранены на этом компьютере.";
}

async function testNotificationApiChannel(channel) {
  const result = await testNotificationChannel(channel);
  $("#externalNotificationStatus").textContent = result.ok
    ? "Тестовое сообщение " + channel + " отправлено."
    : "Тестовое сообщение " + channel + " не отправлено.";
}

function applyExternalVendorApiSettings(settings, providers = []) {
  state.externalVendorApiSettings = normalizeExternalVendorSettings(settings);
  state.externalVendorApiProviders = Array.isArray(providers) ? providers : [];
  const values = {
    externalVendorApiEnabled: state.externalVendorApiSettings.enabled,
    externalVendorApiProvider: state.externalVendorApiSettings.provider,
    externalVendorApiRateLimit: state.externalVendorApiSettings.rateLimit,
    externalVendorApiCacheTtl: state.externalVendorApiSettings.cacheTtlDays,
    externalVendorApiOnlyUnknown: state.externalVendorApiSettings.onlyUnknown,
  };
  for (const [id, value] of Object.entries(values)) {
    const input = document.getElementById(id);
    if (input) {
      if (input.type === "checkbox") input.checked = value;
      else input.value = String(value);
    }
  }
}

async function loadExternalVendorApiSettings() {
  const status = $("#externalVendorApiStatus");
  try {
    const result = await loadExternalVendorSettings();
    applyExternalVendorApiSettings(result.settings, result.providers);
    if (status) status.textContent = result.settings.enabled
      ? "Включён " + result.settings.provider + "; API используется только для неизвестных производителей."
      : "Внешний сервис выключен. Сетевых запросов нет.";
    await refreshExternalVendorCacheStatus();
  } catch {
    let migratedSettings = null;
    try { migratedSettings = importedExternalVendorSettingsFallback(await database.getSetting("externalVendorApiSettings", null)); } catch { /* IndexedDB may not be available during early bootstrap. */ }
    applyExternalVendorApiSettings(migratedSettings || DEFAULT_EXTERNAL_VENDOR_SETTINGS);
    if (status) status.textContent = migratedSettings
      ? `Провайдер ${migratedSettings.provider} восстановлен из импорта PyQt; API выключен. Для работы запустите optional host и явно сохраните настройки.`
      : "Настройки API доступны при запуске через локальный optional host; внешние запросы выключены.";
  }
}

function externalVendorSettingsFromForm() {
  return normalizeExternalVendorSettings({
    enabled: $("#externalVendorApiEnabled").checked,
    provider: $("#externalVendorApiProvider").value,
    rateLimit: $("#externalVendorApiRateLimit").value,
    cacheTtlDays: $("#externalVendorApiCacheTtl").value,
    onlyUnknown: $("#externalVendorApiOnlyUnknown").checked,
  });
}

async function saveExternalVendorApiSettingsFromForm() {
  const settings = externalVendorSettingsFromForm();
  if (!settings.onlyUnknown) throw new Error("Внешний API заполняет только пустое поле производителя; известные значения защищены.");
  const result = await saveExternalVendorSettings(settings);
  applyExternalVendorApiSettings(result.settings, result.providers);
  $("#externalVendorApiStatus").textContent = result.settings.enabled
    ? "Сохранено: " + result.settings.provider + ", лимит " + result.settings.rateLimit + " новых запросов, кэш " + result.settings.cacheTtlDays + " дней."
    : "Сохранено: внешние запросы выключены.";
}

async function testExternalVendorApiFromForm() {
  const status = $("#externalVendorApiStatus");
  if (!$("#externalVendorApiEnabled").checked || !state.externalVendorApiSettings.enabled) {
    throw new Error("Сначала включите и сохраните разрешение на vendor API. Без этого внешние запросы запрещены.");
  }
  status.textContent = "Проверка API. MAC отправляется выбранному сервису только после этого действия.";
  const result = await testExternalVendorApi($("#externalVendorApiTestMac").value);
  status.textContent = result.ok
    ? "Найден производитель: " + result.vendor + " · " + (result.source === "cache" ? "локальный кэш" : result.provider)
    : result.error || "Производитель не найден.";
  await refreshExternalVendorCacheStatus();
}

async function refreshExternalVendorCacheStatus() {
  const status = $("#externalVendorCacheStatus");
  if (!status) return;
  try {
    const result = await getExternalVendorCacheSummary();
    status.textContent = "В кэше " + Number(result.total || 0).toLocaleString("ru-RU") + " MAC-записей; MAC-адреса не показываются.";
  } catch {
    status.textContent = "Кэш vendor API доступен только через локальный optional host.";
  }
}

async function clearExternalVendorApiCache() {
  const result = await clearExternalVendorCache(state.externalVendorApiSettings.provider);
  $("#externalVendorApiStatus").textContent = "Кэш " + state.externalVendorApiSettings.provider + " очищен: " + Number(result.deleted || 0).toLocaleString("ru-RU") + " записей.";
  await refreshExternalVendorCacheStatus();
}

async function enrichActiveFinalWithExternalVendorApi() {
  const settings = state.externalVendorApiSettings;
  if (!settings.enabled || !$("#externalVendorApiEnabled").checked) {
    throw new Error("Сначала включите и сохраните разрешение на vendor API.");
  }
  const baseline = state.activeSnapshot || await database.activeSnapshotMetadata();
  if (!baseline || baseline.snapshotType !== FINAL_SNAPSHOT_TYPE || !baseline.deviceCount) {
    throw new Error("Нет активного снимка объединения для обогащения.");
  }
  const status = $("#externalVendorApiStatus");
  const stageId = "final-device-stage:external-vendor:" + Date.now() + ":" + crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const startedAt = performance.now();
  let requestBudget = settings.rateLimit;
  let candidates = 0;
  let lookups = 0;
  let cached = 0;
  let updated = 0;
  let historyPlan = null;
  try {
    await database.forEachSnapshotChunk(baseline.id, async (chunk, chunkIndex) => {
      const macs = externalVendorCandidateMacs(chunk, { ...settings, rateLimit: 500 });
      const resolved = new Map();
      candidates += macs.length;
      if (macs.length) {
        const result = await lookupExternalVendorMacs(macs, { lookupBudget: requestBudget });
        requestBudget = Math.max(0, requestBudget - Number(result.lookups || 0));
        lookups += Number(result.lookups || 0);
        cached += Number(result.cached || 0);
        for (const [mac, item] of Object.entries(result.results || {})) resolved.set(normalizeExternalVendorMac(mac), item);
      }
      let pageUpdated = 0;
      const devices = chunk.map((device) => {
        const vendorResult = resolved.get(normalizeExternalVendorMac(device.mac || device.macFormatted));
        if (!vendorResult || String(device.vendor || "").trim() && !["Unknown", "Не определено"].includes(String(device.vendor).trim())) return device;
        pageUpdated += 1;
        return {
          ...device,
          vendor: vendorResult.vendor,
          vendorSource: vendorResult.source,
          vendorConfidence: Number(vendorResult.confidence) || 0.95,
          fieldSources: { ...(device.fieldSources || {}), vendor: vendorResult.source },
        };
      });
      updated += pageUpdated;
      await database.appendFinalDeviceStageChunk(stageId, devices, {
        offset: chunkIndex * 500,
        total: baseline.deviceCount,
      });
      status.textContent = "Проверено " + Math.min((chunkIndex + 1) * 500, baseline.deviceCount).toLocaleString("ru-RU")
        + " / " + baseline.deviceCount.toLocaleString("ru-RU") + " устройств · найдено производителей: "
        + updated.toLocaleString("ru-RU") + " · новых запросов осталось: " + requestBudget;
    });
    await database.finalizeFinalDeviceStage(stageId, baseline.deviceCount);
    if (!updated) {
      await database.clearAnalyticsAggregateQuery(stageId);
      status.textContent = "Новых производителей не найдено. Активный снимок объединения не изменён.";
      await refreshExternalVendorCacheStatus();
      return null;
    }
    historyPlan = await stageFinalHistoryPlan({
      snapshotId: baseline.id,
      deviceCount: baseline.deviceCount,
      loadDevicePage: (offset, limit) => database.finalDeviceStagePage(stageId, { offset, limit }),
      timestamp: createdAt,
      loadPreviousIdentityIndex: (snapshotId, devices, signature) => database.buildPreviousFinalIdentityIndex(snapshotId, devices, signature),
      visitPreviousChunks: (snapshotId, visit) => database.forEachSnapshotChunk(snapshotId, visit),
      verifyPreviousSnapshot: (snapshotId, signature) => database.assertSnapshotSignature(snapshotId, signature),
      appendEvents: (queryId, events, options) => database.appendFinalHistoryPlanEvents(queryId, events, options),
      clearEvents: (queryId) => database.clearAnalyticsAggregateQuery(queryId),
    });
    const metadata = await database.saveFinal({
      name: baseline.name + " · API " + settings.provider,
      snapshotType: FINAL_SNAPSHOT_TYPE,
      createdAt,
      processingTimeMs: Math.max(0, Math.round(performance.now() - startedAt)),
      devices: [],
      stagedDeviceQueryId: stageId,
      stagedDeviceCount: baseline.deviceCount,
      diagnostics: {
        ...(baseline.diagnostics || {}),
        externalVendorApi: { provider: settings.provider, candidates, lookups, cached, updated },
        historyComparison: historyPlan.historyComparison,
      },
      historyPlanId: historyPlan.queryId,
      historyPlanEventCount: historyPlan.eventCount,
      historyPlanBaselineId: baseline.id,
      historyPlanBaselineSignature: historyPlan.snapshotSignature,
      sourceFiles: baseline.sourceFiles || [],
      activate: true,
      updateInventory: true,
      consumeDevices: true,
      onProgress: ({ completedDevices, totalDevices }) => {
        status.textContent = "Сохраняю новый снимок объединения: " + Number(completedDevices || 0).toLocaleString("ru-RU")
          + " / " + Number(totalDevices || baseline.deviceCount).toLocaleString("ru-RU") + " устройств.";
      },
    });
    status.textContent = "Создан новый активный снимок объединения. Кандидатов: " + candidates.toLocaleString("ru-RU")
      + "; найдено: " + updated.toLocaleString("ru-RU") + "; из кэша: " + cached.toLocaleString("ru-RU")
      + "; внешних запросов: " + lookups.toLocaleString("ru-RU") + ".";
    await refreshDatabaseState();
    sendAnalysisNotification("API-обогащение завершено", "Создан новый снимок объединения; заполнено производителей: " + updated.toLocaleString("ru-RU") + ".");
    await refreshExternalVendorCacheStatus();
    return metadata;
  } finally {
    if (historyPlan?.queryId) await database.clearAnalyticsAggregateQuery(historyPlan.queryId).catch(() => {});
    await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
  }
}

function workspaceStateOptions() {
  return {
    views: $$(".nav-button").map((button) => button.dataset.view),
    sortFields: TABLE_COLUMNS.map(([key]) => key),
    pageSizes: [...$("#pageSizeSelect").options].map((option) => Number(option.value || option.textContent)),
  };
}

async function persistWorkspaceState() {
  return workspaceStateQueue.enqueue(async () => {
    const options = workspaceStateOptions();
    const value = captureWorkspaceState({
      view: state.workspaceView,
      search: state.search,
      page: state.page,
      pageSize: state.pageSize,
      sort: state.sort,
    }, options.views, options.sortFields, options.pageSizes);
    await database.setSetting("workspaceState", value);
    const status = $("#workspaceStateStatus");
    if (status) status.textContent = `Рабочее состояние сохранено · ${new Date().toLocaleTimeString("ru-RU")}`;
    return value;
  });
}

function scheduleWorkspaceStateSave() {
  globalThis.clearTimeout(state.workspaceAutosaveTimer);
  state.workspaceAutosaveTimer = globalThis.setTimeout(() => {
    state.workspaceAutosaveTimer = 0;
    persistWorkspaceState().catch(showError);
  }, 350);
}

async function restoreWorkspaceState() {
  const saved = await readWorkspaceState(workspaceStateQueue, database);
  applyWorkspaceState(saved);
  if (saved) $("#workspaceStateStatus").textContent = "Рабочее состояние восстановлено из IndexedDB.";
}

function applyWorkspaceState(value) {
  const options = workspaceStateOptions();
  const restored = normalizeWorkspaceState(value, options);
  state.workspaceView = restored.view;
  state.search = restored.search;
  state.page = restored.page;
  state.pageSize = restored.pageSize;
  state.sort = restored.sort;
  $("#globalSearch").value = state.search;
  $("#pageSizeSelect").value = String(state.pageSize);
}

async function saveWorkspaceStateNow() {
  globalThis.clearTimeout(state.workspaceAutosaveTimer);
  state.workspaceAutosaveTimer = 0;
  return persistWorkspaceState();
}

async function restoreWorkspaceStateNow() {
  globalThis.clearTimeout(state.workspaceAutosaveTimer);
  state.workspaceAutosaveTimer = 0;
  const saved = await readWorkspaceState(workspaceStateQueue, database);
  if (!saved) {
    $("#workspaceStateStatus").textContent = "Сохранённого рабочего состояния нет.";
    return false;
  }
  applyWorkspaceState(saved);
  const accessibleView = canAccessView(state.workspaceView, isEngineerActive()) ? state.workspaceView : "search";
  activateView(accessibleView);
  await renderDeviceTable();
  $("#workspaceStateStatus").textContent = "Сохранённое рабочее состояние восстановлено.";
  return true;
}

async function deleteWorkspaceState() {
  globalThis.clearTimeout(state.workspaceAutosaveTimer);
  state.workspaceAutosaveTimer = 0;
  await deleteWorkspaceStateSetting(workspaceStateQueue, database);
  $("#workspaceStateStatus").textContent = "Checkpoint удалён. Автосохранение продолжится при следующем изменении интерфейса.";
}

async function downloadWorkspaceStateBackup() {
  const button = $("#optionalHostWorkspaceBackupButton");
  const status = $("#optionalHostWorkspaceBackupStatus");
  button.disabled = true;
  status.hidden = false;
  status.textContent = "Сохранение JSON-копии рабочего состояния…";
  try {
    const workspace = await saveWorkspaceStateNow();
    const backup = await saveWorkspaceBackupToOptionalHost(workspace);
    download(backup.filename, new globalThis.Blob([backup.content], { type: backup.mimeType }), backup.mimeType);
    status.textContent = `JSON-копия сохранена в backups optional host и скачана (${backup.bytes.toLocaleString("ru-RU")} байт). В ней только состояние интерфейса.`;
  } finally {
    button.disabled = false;
  }
}

async function restoreWorkspaceStateBackup(file) {
  const status = $("#optionalHostWorkspaceBackupStatus");
  status.hidden = false;
  status.textContent = "Проверка JSON-копии рабочего состояния…";
  const restored = await restoreWorkspaceBackupFromOptionalHost(file);
  const workspace = normalizeWorkspaceState(restored.state, workspaceStateOptions());
  await database.setSetting("workspaceState", workspace);
  applyWorkspaceState(workspace);
  const accessibleView = canAccessView(workspace.view, isEngineerActive()) ? workspace.view : "search";
  activateView(accessibleView);
  await renderDeviceTable();
  status.textContent = `Рабочее состояние восстановлено из JSON-копии (${restored.bytes.toLocaleString("ru-RU")} байт); локальный backup сохранён в папке optional host.`;
}

function expireEngineeringSessionIfNeeded() {
  if (!state.engineeringSession || isEngineerActive()) return false;
  endEngineeringSession();
  return true;
}

function formatSessionRemaining(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function renderEngineeringMode() {
  const engineer = isEngineerActive();
  const button = $("#engineeringModeButton");
  if (button) {
    button.textContent = engineer
      ? `Инженер · ${formatSessionRemaining(engineeringSessionRemainingSeconds(state.engineeringSession))} · Выйти`
      : "Пользователь · Войти";
    button.setAttribute("aria-label", engineer ? "Завершить инженерную сессию" : "Войти в инженерный режим");
  }
  $$(".nav-button").forEach((nav) => { nav.hidden = !canAccessView(nav.dataset.view, engineer); });
  $$(".nav-group").forEach((group) => { group.hidden = !group.querySelector(".nav-button:not([hidden])"); });
  const columnManager = $("#toggleInventoryColumnManager");
  const columnDialog = $("#inventoryColumnManagerDialog");
  if (columnManager) columnManager.hidden = !engineer;
  if (!engineer && columnDialog?.open) columnDialog.close();
  const analyticsSettingsButton = $("#analyticsSettingsButton");
  if (analyticsSettingsButton) analyticsSettingsButton.hidden = !engineer;
  for (const selector of ["#deleteHistoryEventsButton", "#deleteFilteredHistoryEventsButton", "#deleteLegacyObservationsButton", "#deleteFilteredLegacyObservationsButton"]) {
    const button = $(selector);
    if (button) button.hidden = !engineer;
  }
  if (state.renderedEngineerMode !== engineer) {
    state.renderedEngineerMode = engineer;
    if (!engineer) {
      state.historyLog.selectedIds.clear();
      state.legacyObservationLog.selectedIds.clear();
      const historyPage = state.historyLog.page;
      if (historyPage) {
        $("#historyLogStatus").textContent = `${historyPage.total.toLocaleString("ru-RU")} событий · страница ${state.historyLog.previous.length + 1} · показано ${historyPage.rows.length.toLocaleString("ru-RU")} · отмечено 0`;
        $("#deleteHistoryEventsButton").disabled = true;
      }
      $("#deleteLegacyObservationsButton").disabled = true;
    }
    if (state.historyLog.page) {
      $("#historyLogResults").innerHTML = historyLogContent(state.historyLog.page.rows, state.historyLog.columns, state.historyLog.selectedIds, state.historyLog.columnWidths, engineer);
    }
    if (state.legacyObservationLog.page) {
      $("#legacyObservationResults").innerHTML = legacyObservationLogContent(state.legacyObservationLog.page.rows, state.legacyObservationLog.selectedIds, state.legacyObservationLog.queueSummaries, engineer);
    }
  }
  const dataQualityPanel = $("#dataQualityPanel");
  if (dataQualityPanel) dataQualityPanel.hidden = !engineer;
  if (engineer && dataQualityPanel?.dataset.historyLoaded !== "true") {
    void renderDataQualityHistory().catch(showError);
  }
}

function renderAnalyticsDashboardSettings() {
  $("#analyticsAutoRefreshEnabled").checked = state.analyticsDashboardSettings.autoRefresh;
  $("#analyticsRefreshIntervalSeconds").value = String(state.analyticsDashboardSettings.refreshIntervalSeconds);
  $$("[data-dashboard-widget-setting]").forEach((input) => {
    input.checked = isDashboardWidgetVisible(state.analyticsDashboardSettings, input.dataset.dashboardWidgetSetting);
  });
}

function applyDashboardWidgetVisibility() {
  $$("#analyticsKpis [data-dashboard-widget-kpi]").forEach((item) => {
    item.classList.toggle("dashboard-widget-hidden", !isDashboardWidgetVisible(state.analyticsDashboardSettings, item.dataset.dashboardWidgetKpi));
  });
  $$("[data-dashboard-widget]").forEach((item) => {
    item.classList.toggle("dashboard-widget-hidden", !isDashboardWidgetVisible(state.analyticsDashboardSettings, item.dataset.dashboardWidget));
  });
  if (state.analytics?.detailsReady) drawDashboardStatusCharts(state.analytics);
}

function activeDashboardWidgetKeys() {
  return new Map([...DASHBOARD_KPI_WIDGETS, ...DASHBOARD_CHART_WIDGETS]
    .map(({ key }) => [key, isDashboardWidgetVisible(state.analyticsDashboardSettings, key)]));
}

function scheduleAnalyticsAutoRefresh() {
  globalThis.clearInterval(state.analyticsAutoRefreshTimer);
  state.analyticsAutoRefreshTimer = 0;
  if (!state.analyticsDashboardSettings.autoRefresh) return;
  state.analyticsAutoRefreshTimer = globalThis.setInterval(() => {
    if (document.visibilityState === "hidden" || $("#analyticsView").hidden || state.analyticsAutoRefreshing || !state.analytics?.detailsReady) return;
    state.analyticsAutoRefreshing = true;
    renderAnalytics(true).catch((error) => {
      state.analyticsAutoRefreshing = false;
      showAnalyticsFallback(error, state.analytics);
    });
  }, state.analyticsDashboardSettings.refreshIntervalSeconds * 1_000);
}

async function loadAnalyticsDashboardSettings() {
  const savedSettings = await database.getSetting("analyticsDashboardSettings", null);
  const importedLegacySettings = savedSettings
    ? null
    : legacyAnalyticsDashboardSettings(await database.getSetting("legacyAppSetting:dashboard", null));
  state.analyticsDashboardSettings = normalizeAnalyticsDashboardSettings(savedSettings || importedLegacySettings || DEFAULT_ANALYTICS_DASHBOARD_SETTINGS);
  if (importedLegacySettings) await database.setSetting("analyticsDashboardSettings", importedLegacySettings);
  renderAnalyticsDashboardSettings();
  applyDashboardWidgetVisibility();
  scheduleAnalyticsAutoRefresh();
}

async function saveAnalyticsDashboardSettings(settings) {
  applyAnalyticsDashboardSettings(settings);
  await database.setSetting("analyticsDashboardSettings", state.analyticsDashboardSettings);
}

function applyAnalyticsDashboardSettings(settings) {
  state.analyticsDashboardSettings = normalizeAnalyticsDashboardSettings(settings);
  renderAnalyticsDashboardSettings();
  applyDashboardWidgetVisibility();
  scheduleAnalyticsAutoRefresh();
  $("#dashboardComparisonMode").value = state.analyticsDashboardSettings.comparisonMode;
  $("#dashboardComparisonDateFrom").value = state.analyticsDashboardSettings.comparisonDateFrom;
  $("#dashboardComparisonDateTo").value = state.analyticsDashboardSettings.comparisonDateTo;
  syncDashboardComparisonControls();
  syncDashboardFilterControls();
  $("#analyticsDashboardSettingsStatus").textContent = state.analyticsDashboardSettings.autoRefresh
    ? `Автообновление включено: каждые ${state.analyticsDashboardSettings.refreshIntervalSeconds} с, пока открыта аналитика.`
    : "Автообновление выключено.";
}

function endEngineeringSession({ returnToSearch = true } = {}) {
  stopScheduledBatch("Планировщик остановлен вместе с инженерной сессией.");
  for (const scheduler of state.legacyTaskSchedulers.values()) scheduler.stop({ notify: false });
  state.legacyTaskSchedulers.clear();
  state.engineeringSession = null;
  if ($("#analyticsDashboardSettingsDialog").open) $("#analyticsDashboardSettingsDialog").close();
  renderEngineeringMode();
  if (returnToSearch) activateView("search");
  renderDeviceTable().catch(showError);
  if (state.legacyObservationLog.page) {
    const current = state.legacyObservationLog;
    loadLegacyObservationLog({ filters: current.filters, cursor: current.cursor, previous: current.previous }).catch(showError);
  }
}

async function initializeEngineeringMode() {
  state.engineeringCredential = await database.getSetting("engineeringCredential", null);
  state.engineeringSessionMinutes = normalizeEngineeringSessionMinutes(await database.getSetting("engineeringSessionMinutes", 30));
  $("#engineeringSessionMinutes").value = String(state.engineeringSessionMinutes);
  renderEngineeringMode();
  state.engineeringSessionTimer = globalThis.setInterval(() => {
    if (!isEngineerActive()) {
      if (state.engineeringSession) endEngineeringSession();
      else renderEngineeringMode();
      return;
    }
    renderEngineeringMode();
  }, 1_000);
}

function openEngineeringModeDialog() {
  expireEngineeringSessionIfNeeded();
  if (isEngineerActive()) {
    endEngineeringSession();
    return;
  }
  const firstUse = !state.engineeringCredential;
  $("#engineeringModeDescription").textContent = firstUse
    ? "Задайте пароль инженера. Сохранится только стойкий хеш; пароль не записывается в базу."
    : "Введите пароль, чтобы открыть инженерные разделы. Неверный пароль не меняет текущий режим.";
  $("#engineeringPasswordConfirmField").hidden = !firstUse;
  $("#engineeringPassword").autocomplete = firstUse ? "new-password" : "current-password";
  $("#engineeringPasswordConfirm").required = firstUse;
  $("#engineeringPassword").value = "";
  $("#engineeringPasswordConfirm").value = "";
  $("#engineeringModeStatus").textContent = "";
  $("#engineeringModeSubmit").textContent = firstUse ? "Создать пароль и войти" : "Войти в инженерный режим";
  $("#engineeringModeDialog").showModal();
  $("#engineeringPassword").focus();
}

async function submitEngineeringLogin(event) {
  event.preventDefault();
  const password = $("#engineeringPassword").value;
  const firstUse = !state.engineeringCredential;
  const status = $("#engineeringModeStatus");
  const submit = $("#engineeringModeSubmit");
  submit.disabled = true;
  try {
    if (firstUse) {
      if (password !== $("#engineeringPasswordConfirm").value) throw new Error("Пароли не совпадают");
      const credential = await createEngineerCredential(password);
      await database.setSetting("engineeringCredential", credential);
      state.engineeringCredential = credential;
    } else if (!await verifyEngineerCredential(password, state.engineeringCredential)) {
      throw new Error("Неверный пароль инженера");
    }
    state.engineeringSessionMinutes = normalizeEngineeringSessionMinutes($("#engineeringSessionMinutes").value);
    await database.setSetting("engineeringSessionMinutes", state.engineeringSessionMinutes);
    state.engineeringSession = createEngineeringSession(state.engineeringSessionMinutes);
    $("#engineeringModeDialog").close();
    renderEngineeringMode();
    try { await restoreWorkspaceSourceHandles({ loadPermittedFiles: true }); }
    catch (error) { showError(error); }
    try { await restoreWorkspaceBatchDirectories({ loadPermittedFiles: true }); }
    catch (error) { showError(error); }
    await restoreLegacyTaskSchedulers();
    if (!$("#historyView").hidden && state.legacyObservationLog.page) {
      const current = state.legacyObservationLog;
      await loadLegacyObservationLog({ filters: current.filters, cursor: current.cursor, previous: current.previous });
    }
    await renderDeviceTable();
  } catch (error) {
    status.textContent = error.message || String(error);
    $("#engineeringPassword").focus();
  } finally {
    $("#engineeringPassword").value = "";
    $("#engineeringPasswordConfirm").value = "";
    submit.disabled = false;
  }
}

function clearError() {
  dismissErrorBanner($("#errorBanner"));
}

function cancelActiveProcess() {
  const aborted = abortActiveControllers([
    state.controller,
    state.singleFileController,
    state.fileCompare.controller,
    state.ouiImportController,
    state.tableController,
    savedFinalSearchController,
    pyqtClusteringController,
  ]);
  if (aborted) {
    const button = $("#cancelProcessButton");
    if (button) button.disabled = true;
    const detail = $("#progressDetail");
    if (detail && !$("#progressPanel")?.hidden) detail.textContent = "Отмена… ожидаю безопасного завершения текущего шага";
  }
  return aborted;
}

function handleAppPageHide(event) {
  const cleaned = cleanupPageHide(event, {
    abortActive: cancelActiveProcess,
    invalidatePending: invalidateAnalyticsRequests,
    intervalTimers: [state.autoSaveTimer, state.analyticsAutoRefreshTimer, state.engineeringSessionTimer, state.workspaceAutosaveTimer, state.sharedFolderTimer],
    stopSchedulers: [
      () => stopScheduledBatch("Планировщик остановлен при закрытии приложения."),
      () => {
        for (const scheduler of state.legacyTaskSchedulers.values()) scheduler.stop({ notify: false });
        state.legacyTaskSchedulers.clear();
      },
    ],
  });
  if (!cleaned) return;
  state.autoSaveTimer = 0;
  state.analyticsAutoRefreshTimer = 0;
  state.engineeringSessionTimer = 0;
  state.sharedFolderTimer = 0;
}

function handleAppPageShow(event) {
  if (!event?.persisted) return;
  refreshDatabaseState().catch(showError);
}

function progress(value, detail, title = "Обработка", percentLabel = "") {
  progressGeneration += 1;
  if (progressHideTimer) {
    globalThis.clearTimeout(progressHideTimer);
    progressHideTimer = 0;
  }
  const panel = $("#progressPanel");
  panel.hidden = false;
  $("#progressTitle").textContent = title;
  const progressBar = $("#progressBar");
  if (typeof value === "number" && Number.isFinite(value)) {
    $("#progressPercent").textContent = percentLabel || `${Math.round(value)}%`;
    progressBar.value = value;
  } else {
    $("#progressPercent").textContent = percentLabel || "Выполняется";
    progressBar.removeAttribute("value");
  }
  $("#progressDetail").textContent = detail;
}

function finishProgress(detail = "Готово") {
  progress(100, detail);
  $("#cancelProcessButton").disabled = false;
  const finishedGeneration = progressGeneration;
  progressHideTimer = setTimeout(() => {
    if (finishedGeneration !== progressGeneration) return;
    $("#progressPanel").hidden = true;
    progressHideTimer = 0;
  }, 900);
}

function supportsDataDirectoryAccess() {
  return globalThis.isSecureContext !== false && typeof globalThis.showDirectoryPicker === "function";
}

async function refreshDataDirectoryControls() {
  const pickerButton = $("#chooseDataDirectoryButton");
  const permissionButton = $("#dataDirectoryButton");
  const status = $("#dataDirectoryStatus");
  const supported = supportsDataDirectoryAccess();
  if (!state.dataDirectoryHandle) state.dataDirectoryIssue = "";
  const controls = dataDirectoryControlState({
    supported,
    permission: state.dataDirectoryPermission,
    handle: state.dataDirectoryHandle,
    writeFailed: state.dataDirectoryWriteFailed,
    issue: state.dataDirectoryIssue,
  });
  pickerButton.hidden = controls.picker.hidden;
  pickerButton.disabled = controls.picker.disabled;
  pickerButton.textContent = controls.picker.text;
  const reader = state.dataDirectoryMode === "reader" && state.dataDirectoryHandle;
  $("#chooseSharedDataDirectoryButton").hidden = !supported;
  $("#refreshSharedDataDirectoryButton").hidden = !reader || state.dataDirectoryPermission !== "granted";
  $("#disconnectDataDirectoryButton").hidden = !state.dataDirectoryHandle;
  permissionButton.hidden = controls.reauthorize.hidden;
  permissionButton.textContent = controls.reauthorize.text;
  status.textContent = reader && state.dataDirectoryPermission === "granted"
    ? state.dataDirectoryIssue || `Общая папка «${state.dataDirectoryHandle.name || "папка данных"}» · чтение, проверка раз в минуту.`
    : controls.status;
}

function useDatabase(next) {
  if (next === database) return;
  if (database !== workspaceDatabase) database.connection?.close();
  database = next;
  state.uploadHistory.selectedIds.clear();
  state.uploadHistory.results = null;
  state.uploadHistory.page = 1;
  state.analyticsArchiveFileIds = [];
  invalidateAnalyticsRequests();
  state.temporalRevision += 1;
  state.historyLog.requestId += 1;
}

async function loadSharedFolderCopy(file, stamp, connectionId, signal) {
  const previous = await workspaceDatabase.sharedFolderCache();
  signal.throwIfAborted();
  if (previous?.stamp === stamp && previous.connectionId === connectionId && previous.name?.startsWith(SHARED_FOLDER_CACHE_PREFIX)) {
    const changed = database.name !== previous.name;
    if (changed) useDatabase(new Database(previous.name));
    return changed;
  }
  const cache = new Database(`${SHARED_FOLDER_CACHE_PREFIX}${crypto.randomUUID()}`);
  try {
    await importPortableArchiveFile(file, { targetDatabase: cache, preserveActiveSnapshot: true, reportProgress: false, signal });
    signal.throwIfAborted();
    if (!await workspaceDatabase.setSharedFolderCache({ name: cache.name, stamp }, connectionId)) {
      throw new DOMException("Папка отключена во время обновления", "AbortError");
    }
  } catch (error) {
    cache.connection?.close();
    void deleteIndexedDatabase(cache.name).catch(() => {});
    throw error;
  }
  if (signal.aborted) return false;
  useDatabase(cache);
  if (previous?.name?.startsWith(SHARED_FOLDER_CACHE_PREFIX)) {
    void deleteIndexedDatabase(previous.name).catch(() => {});
  }
  return true;
}

async function refreshSharedDataDirectory({ manual = false } = {}) {
  if (state.dataDirectoryMode !== "reader" || !state.dataDirectoryHandle || state.sharedFolderPulling
    || batchLaunchPending || state.historyDeletionPending || !$("#progressPanel").hidden
    || (!manual && document.visibilityState !== "visible")) return;
  state.sharedFolderPulling = true;
  const button = $("#refreshSharedDataDirectoryButton");
  button.disabled = true;
  if (manual) $("#dataDirectoryStatus").textContent = "Проверка общей папки…";
  try {
    if (await restoreDataDirectoryArchive({ skipUnchanged: true })) {
      await refreshDatabaseState({ synchronizeArchive: false, verifyFinalIntegrity: "keys", startup: true });
      await renderIpMappings();
      if ($(".nav-button.active")?.dataset.view === "data") renderSnapshotList();
      if ($(".nav-button.active")?.dataset.view === "history") await loadHistoryLog();
    }
    await refreshDataDirectoryControls();
  } finally {
    button.disabled = false;
    state.sharedFolderPulling = false;
  }
}

async function restoreDataDirectoryArchive({ skipUnchanged = false } = {}) {
  state.dataDirectoryController?.abort();
  const controller = new AbortController();
  const { signal } = controller;
  state.dataDirectoryController = controller;
  state.dataDirectoryArchiveWritable = false;
  state.dataDirectoryWriteFailed = false;
  const { handle, mode, connectionId } = await workspaceDatabase.dataDirectoryConfiguration();
  if (signal.aborted) return false;
  state.dataDirectoryHandle = handle;
  state.dataDirectoryMode = mode;
  if (!state.dataDirectoryHandle) {
    state.dataDirectoryPermission = "unavailable";
    await refreshDataDirectoryControls();
    return false;
  }
  const reader = mode === "reader";
  let openedCachedCopy = false;
  if (reader && database === workspaceDatabase) {
    const cached = await workspaceDatabase.sharedFolderCache();
    if (signal.aborted) return false;
    if (cached?.connectionId === connectionId && cached.name?.startsWith(SHARED_FOLDER_CACHE_PREFIX)) {
      useDatabase(new Database(cached.name));
      openedCachedCopy = true;
    }
  }
  const permission = await queryDirectoryPermission(handle, reader ? "read" : "readwrite");
  if (signal.aborted) return false;
  state.dataDirectoryPermission = permission;
  await refreshDataDirectoryControls();
  if (state.dataDirectoryPermission !== "granted") return openedCachedCopy;
  try {
    const file = await getDirectoryArchiveFile(handle);
    signal.throwIfAborted();
    if (!file) {
      state.dataDirectoryArchiveWritable = !reader;
      state.dataDirectoryIssue = reader ? "В общей папке пока нет опубликованной базы."
        : "Архив в выбранной папке отсутствует; будет создан после сверки с IndexedDB.";
      if (!reader) await workspaceDatabase.setSetting("dataDirectoryArchiveStamp", "");
      return openedCachedCopy;
    }
    const stamp = directoryArchiveStamp(handle, file);
    if (reader) {
      const readCopy = () => loadSharedFolderCopy(file, stamp, connectionId, signal);
      const changed = globalThis.navigator?.locks
        ? await globalThis.navigator.locks.request(`mac-analyzer-shared-folder:${workspaceDatabase.name}`, { signal }, readCopy)
        : await readCopy();
      state.dataDirectoryIssue = "";
      return changed || openedCachedCopy;
    }
    const previousStamp = await workspaceDatabase.getSetting("dataDirectoryArchiveStamp", "");
    signal.throwIfAborted();
    if (skipUnchanged && previousStamp === stamp) {
      state.dataDirectoryArchiveWritable = true;
      state.dataDirectoryIssue = "";
      return false;
    }
    await importPortableArchiveFile(file, { preserveActiveSnapshot: true, reportProgress: !skipUnchanged, signal });
    signal.throwIfAborted();
    await workspaceDatabase.setSetting("dataDirectoryArchiveStamp", stamp);
    signal.throwIfAborted();
    state.dataDirectoryArchiveWritable = true;
    state.dataDirectoryIssue = "";
    state.analytics = null;
    $("#dataDirectoryStatus").textContent = `Архив из «${handle.name || "папки данных"}» объединён с IndexedDB.`;
    return true;
  } catch (error) {
    if (signal.aborted) return false;
    state.dataDirectoryIssue = `Не удалось загрузить базу из папки. ${error.message}`;
    $("#dataDirectoryStatus").textContent = state.dataDirectoryIssue;
    return openedCachedCopy;
  }
}

function portableDatabaseArchiveStream() {
  let reader = null;
  let cancelled = false;
  return new globalThis.ReadableStream({
    async pull(controller) {
      try {
        await bundledOuiInitialization;
        if (cancelled) return;
        reader ||= database.exportArchiveStream(portableDatabaseArchiveOptions()).getReader();
        const result = await reader.read();
        if (cancelled) return;
        if (result.done) controller.close();
        else controller.enqueue(result.value);
      } catch (error) { if (!cancelled) controller.error(error); }
    },
    async cancel(reason) {
      cancelled = true;
      if (reader) await reader.cancel(reason);
    },
  }, { highWaterMark: 0 });
}

function portableDatabaseArchiveOptions() {
  return {
    readLegacyTaskQueueFile: (source, observation) => readLegacyTaskQueueFileFromSQLite(source, observation),
  };
}

async function synchronizeDataDirectoryArchiveOnce() {
  const handle = state.dataDirectoryHandle;
  const signal = state.dataDirectoryController?.signal;
  if (!handle || !state.dataDirectoryArchiveWritable) return;
  try {
    const permission = await queryDirectoryPermission(handle);
    signal?.throwIfAborted();
    state.dataDirectoryPermission = permission;
    if (state.dataDirectoryPermission !== "granted") {
      await refreshDataDirectoryControls();
      return;
    }
    const expectedStamp = await workspaceDatabase.getSetting("dataDirectoryArchiveStamp", "");
    await writeDirectoryArchive(handle, portableDatabaseArchiveStream(), { signal, expectedStamp });
    if (handle !== state.dataDirectoryHandle) {
      state.dataDirectorySyncRequested = true;
      return;
    }
    state.dataDirectoryWriteFailed = false;
    const writtenFile = await getDirectoryArchiveFile(handle);
    signal?.throwIfAborted();
    if (writtenFile) await workspaceDatabase.setSetting("dataDirectoryArchiveStamp", directoryArchiveStamp(handle, writtenFile));
    state.dataDirectoryIssue = "";
    $("#dataDirectoryStatus").textContent = `Portable archive синхронизирован · ${new Date().toLocaleString("ru-RU")}.`;
  } catch (error) {
    if (signal?.aborted) return;
    if (handle !== state.dataDirectoryHandle) {
      state.dataDirectorySyncRequested = true;
      return;
    }
    state.dataDirectoryArchiveWritable = false;
    state.dataDirectoryWriteFailed = true;
    state.dataDirectoryIssue = `Запись архива не выполнена: ${error.message}. снимок объединения сохранён в IndexedDB; выберите папку с правом записи.`;
    try { state.dataDirectoryPermission = await queryDirectoryPermission(handle); } catch { state.dataDirectoryPermission = "prompt"; }
    await refreshDataDirectoryControls();
    $("#dataDirectoryStatus").textContent = state.dataDirectoryIssue;
  }
}

function synchronizeDataDirectoryArchive() {
  if (!state.dataDirectoryHandle || !state.dataDirectoryArchiveWritable) return;
  return runCoalescedTask(state, synchronizeDataDirectoryArchiveOnce, {
    runningKey: "dataDirectorySyncing",
    pendingKey: "dataDirectorySyncRequested",
  });
}

async function autoSaveActiveFinal() {
  if (state.autoSaveRunning) return;
  const status = $("#autoSaveStatus");
  const handle = state.dataDirectoryHandle;
  const signal = state.dataDirectoryController?.signal;
  if (state.dataDirectoryMode === "reader") {
    status.textContent = "Общая папка открыта для чтения.";
    return;
  }
  if (!state.activeSnapshot || !(state.activeSnapshot.deviceCount > 0)) {
    status.textContent = "Автосохранение снимок объединения ожидает успешный снимок с устройствами.";
    return;
  }
  if (!handle) {
    status.textContent = "Автосохранение снимок объединения: выберите папку данных, чтобы сохранять XLSX каждые 5 минут.";
    return;
  }
  if (state.dataDirectoryWriteFailed) {
    status.textContent = "Автосохранение приостановлено после ошибки записи. Выберите другую папку кнопкой в шапке приложения.";
    return;
  }
  state.autoSaveRunning = true;
  try {
    const permission = await queryDirectoryPermission(handle);
    signal?.throwIfAborted();
    state.dataDirectoryPermission = permission;
    if (state.dataDirectoryPermission !== "granted") {
      await refreshDataDirectoryControls();
      status.textContent = "Автосохранение пропущено: разрешите доступ к папке кнопкой в шапке приложения.";
      return;
    }
    const date = new Date();
    const uniqueToken = globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    const fileName = autoSaveXlsxFilename(date, uniqueToken);
    const columns = inventoryOutputColumns();
    const sheets = createSnapshotXlsxSheets(database, state.activeSnapshot, columns);
    let result;
    try {
      result = await writeDirectoryFile(handle, fileName, createXlsxWorkbookStream(sheets), { signal });
    } catch (error) {
      if (signal?.aborted) return;
      state.dataDirectoryWriteFailed = true;
      state.dataDirectoryIssue = `Автосохранение не выполнено: ${error.message}. снимок объединения остаётся в IndexedDB; выберите другую папку.`;
      try { state.dataDirectoryPermission = await queryDirectoryPermission(handle); } catch { state.dataDirectoryPermission = "prompt"; }
      await refreshDataDirectoryControls();
      throw error;
    }
    status.textContent = `снимок объединения сохранён в ${result.fileName} · ${date.toLocaleString("ru-RU")}.`;
  } catch (error) {
    if (signal?.aborted) return;
    status.textContent = `Автосохранение не выполнено: ${error.message}. снимок объединения остаётся в IndexedDB.`;
  } finally {
    state.autoSaveRunning = false;
  }
}

function startFinalAutoSave() {
  if (state.autoSaveTimer) return;
  state.autoSaveLastAttemptAt = Date.now();
  $("#autoSaveStatus").textContent = state.activeSnapshot?.deviceCount > 0
    ? (state.dataDirectoryHandle && state.dataDirectoryPermission === "granted"
      ? "Автосохранение снимок объединения включено · первый XLSX будет создан через 5 минут."
      : "Автосохранение снимок объединения ожидает выбранную папку с разрешением на запись.")
    : "Автосохранение снимок объединения ожидает успешный снимок с устройствами.";
  state.autoSaveTimer = globalThis.setInterval(requestFinalAutoSaveIfDue, AUTO_SAVE_INTERVAL_MS);
}

function requestFinalAutoSaveIfDue(now = Date.now()) {
  if (!state.autoSaveTimer || state.autoSaveRunning || !isAutoSaveDue(state.autoSaveLastAttemptAt, now)) return false;
  state.autoSaveLastAttemptAt = now;
  void autoSaveActiveFinal();
  return true;
}

async function chooseDataDirectory(mode = "publisher") {
  if (!supportsDataDirectoryAccess()) throw new Error("Выбор папки данных доступен в поддерживаемом Chrome или Edge в защищённом контексте");
  const access = mode === "reader" ? "read" : "readwrite";
  const handle = await pickDataDirectory((options) => globalThis.showDirectoryPicker(options), access);
  if (!handle || state.sharedFolderPulling || state.historyDeletionPending) return;
  state.dataDirectoryController?.abort();
  const controller = new AbortController();
  state.dataDirectoryController = controller;
  state.dataDirectoryWriteFailed = false;
  state.dataDirectoryIssue = "";
  useDatabase(workspaceDatabase);
  await workspaceDatabase.setDataDirectoryHandle(handle, { mode });
  if (controller.signal.aborted) return;
  state.dataDirectoryHandle = handle;
  state.dataDirectoryMode = mode;
  const permission = await queryDirectoryPermission(handle, access);
  if (controller.signal.aborted) return;
  state.dataDirectoryPermission = permission;
  await refreshDataDirectoryControls();
  if (state.dataDirectoryPermission !== "granted") {
    const requested = await requestDirectoryPermission(handle, access);
    if (controller.signal.aborted) return;
    state.dataDirectoryPermission = requested;
  }
  if (state.dataDirectoryPermission === "granted") {
    await restoreDataDirectoryArchive();
    await refreshDatabaseState({ synchronizeArchive: mode !== "reader", verifyFinalIntegrity: "keys" });
  } else {
    await refreshDataDirectoryControls();
  }
}

async function disconnectDataDirectory() {
  state.dataDirectoryController?.abort();
  state.dataDirectoryHandle = null;
  state.dataDirectoryPermission = "unavailable";
  state.dataDirectoryArchiveWritable = false;
  state.dataDirectoryWriteFailed = false;
  state.dataDirectorySyncRequested = false;
  const usingSharedCopy = database !== workspaceDatabase;
  useDatabase(workspaceDatabase);
  state.dataDirectoryMode = "publisher";
  const cached = await workspaceDatabase.disconnectDataDirectory();
  if (cached?.name?.startsWith(SHARED_FOLDER_CACHE_PREFIX)) void deleteIndexedDatabase(cached.name).catch(() => {});
  if (usingSharedCopy) await refreshDatabaseState({ synchronizeArchive: false, verifyFinalIntegrity: "keys" });
  await refreshDataDirectoryControls();
  $("#autoSaveStatus").textContent = "Папка отключена. Автосохранение в папку остановлено.";
}

async function reauthorizeDataDirectory() {
  if (state.dataDirectoryWriteFailed) return chooseDataDirectory();
  if (!state.dataDirectoryHandle) return chooseDataDirectory();
  const handle = state.dataDirectoryHandle;
  await reauthorizeDirectoryHandle(handle, {
    mode: state.dataDirectoryMode === "reader" ? "read" : "readwrite",
    onPermission: (permission) => { if (state.dataDirectoryHandle === handle) state.dataDirectoryPermission = permission; },
    onDenied: () => refreshDataDirectoryControls(),
    onGranted: async () => {
      if (state.dataDirectoryHandle !== handle) return;
      await restoreDataDirectoryArchive();
      await refreshDatabaseState();
    },
  });
}

function activateView(name) {
  if (!canAccessView(name, isEngineerActive())) {
    $("#engineeringModeStatus").textContent = "Этот раздел доступен в инженерном режиме.";
    return false;
  }
  activateLazyTab(name);
  const previousView = $(".nav-button.active")?.dataset.view || "";
  if (previousView === "analytics" && name !== "analytics") {
    invalidateAnalyticsRequests();
    state.analyticsAutoRefreshing = false;
    if (!state.analytics?.detailsReady) {
      state.analytics = null;
      state.analyticsNeedsRefresh = true;
    } else {
      state.analyticsNeedsRefresh = false;
    }
    state.analyticsRoomAnomalyPages = {};
    state.analyticsRoomAnomalyList = null;
    state.analyticsRoomAnomalyListRequest += 1;
    state.analyticsRoomAnomalyDistributionPages = {};
    state.analyticsRoomAnomalyDistributionRequests.clear();
    state.analyticsRoomAnomalyAnalytics = null;
    state.analyticsRoomCoveragePages = {};
    state.analyticsRoomCoverageRequests.clear();
    state.analyticsTopologyDevicePageData = {};
    state.analyticsTopologyUnassignedPageData = null;
  }
  hideDeviceContextMenu();
  $$(".nav-button").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
  $$(".view").forEach((view) => {
    const active = view.id === `${name}View`;
    view.classList.toggle("active", active);
    view.hidden = !active;
  });
  history.replaceState(null, "", `#${name}`);
  state.workspaceView = name;
  scheduleWorkspaceStateSave();
  if (name === "analytics") {
    // Lazy tabs can reattach the dashboard controls after bootstrap has loaded
    // persisted settings. Reapply the authoritative state before rendering so
    // a remounted control cannot silently fall back to its HTML default.
    $("#dashboardComparisonMode").value = state.analyticsDashboardSettings.comparisonMode;
    $("#dashboardComparisonDateFrom").value = state.analyticsDashboardSettings.comparisonDateFrom;
    $("#dashboardComparisonDateTo").value = state.analyticsDashboardSettings.comparisonDateTo;
    syncDashboardComparisonControls();
    const force = state.analyticsNeedsRefresh;
    state.analyticsNeedsRefresh = false;
    renderAnalytics(force).catch((error) => {
      if (force) state.analyticsNeedsRefresh = true;
      showAnalyticsFallback(error, state.analytics);
    });
  }
  if (name === "history") {
    renderMacOptions().catch(showError);
    if (!state.historyLog.initialized) initializeHistoryLog().catch(showError);
    else if (!state.historyLog.initializing && historyLogNeedsRefresh(state.historyLog, state.temporalDataRevision)) {
      loadHistoryLog({ filters: state.historyLog.filters, cursor: null, previous: [] }).catch(showError);
    }
  }
  if (name === "notifications") loadNotificationApiSettings();
  if (name === "rooms") initializeRoomFilters().catch(showError);
  if (name === "data") { renderSnapshotList(); renderMac5RuleList().catch(showError); renderLocalArchiveList().catch(showError); renderLegacyAutosaveRestoreList().catch(showError); renderPerformanceMetrics().catch(showError); renderApplicationLog().catch(showError); }
  return true;
}

function handleGlobalShortcut(event) {
  expireEngineeringSessionIfNeeded();
  const shortcut = identifyShortcut(event);
  if (!shortcut) return;
  if (!isEngineerActive() && !isShortcutAllowedWithoutEngineer(shortcut)) return;
  const actions = {
    "ctrl+o": () => { activateView("enrichment"); $("#mainFileInput").click(); },
    "ctrl+s": () => {
      activateView("data");
      $(state.snapshotMetadata.length ? "#exportFinalXlsxButton" : "#exportDatabaseButton").click();
    },
    "ctrl+e": () => {
      activateView("data");
      const menu = $("#exportFinalCsvButton").closest("details.export-menu");
      menu.open = true;
      menu.querySelector("summary").focus();
    },
    "ctrl+a": () => activateView("analytics"),
    "ctrl+h": () => activateView("history"),
    "ctrl+f": () => { activateView("search"); $("#globalSearch").focus(); $("#globalSearch").select(); },
    "ctrl+shift+f": () => { activateView("search"); runSavedFinalSearch().catch(showError); },
    "ctrl+shift+c": () => {
      openInventoryColumnManagerDialog($("#inventoryColumnManagerDialog"), $("#inventoryCustomColumnLabel"), $("#toggleInventoryColumnManager"));
    },
    "ctrl+shift+o": () => optimizeInventoryColumns().catch(showError),
    "ctrl+shift+r": () => resetInventoryColumnConfig().catch(showError),
    "ctrl+shift+s": () => saveInventoryColumnConfig(state.inventoryColumnConfig).then(() => {
      $("#inventoryColumnStatus").textContent = "Настройки ширины столбцов сохранены.";
    }).catch(showError),
    "ctrl+shift+l": () => reloadInventoryColumnConfig().catch(showError),
    f1: () => activateView("guide"),
    f5: () => { activateView("enrichment"); $("#runEnrichmentButton").click(); },
    f6: () => activateView("filecompare"),
    f7: () => { activateView("analytics"); $("#datasetOverview").scrollIntoView({ block: "start" }); },
    f8: () => { activateView("analytics"); $("#topologySummary").closest("article").scrollIntoView({ block: "start" }); },
    f9: () => activateView("multicompare"),
    escape: () => {
      const target = escapeActionTarget({
        contextMenuOpen: !$("#deviceContextMenu").hidden,
        dialogOpen: document.querySelector("dialog[open]") !== null,
        errorVisible: !$("#errorBanner").hidden,
        processVisible: !$("#progressPanel").hidden,
      });
      if (target === "context-menu") hideDeviceContextMenu();
      else if (target === "error") dismissErrorBanner($("#errorBanner"), { suppressRepeat: true });
      else if (target === "process") cancelActiveProcess();
      return target !== "" && target !== "native-dialog";
    },
  };
  const action = actions[shortcut];
  if (!action) return;
  if (shortcut === "escape") {
    if (action()) event.preventDefault();
    return;
  }
  event.preventDefault();
  action();
}

async function refreshAnalyticsSnapshotScope(includeArchives = state.showArchivedSnapshots, onProgress) {
  const request = ++state.analyticsScopeRequest;
  const catalog = await database.analyticsSnapshotCatalog(state.snapshotMetadata, {
    includeArchives, selectedArchiveIds: state.analyticsArchiveFileIds, onProgress,
  });
  if (request !== state.analyticsScopeRequest) return false;
  const previousScope = state.analyticsSnapshotScope;
  const hidden = catalog.hidden;
  const changed = includeArchives !== state.showArchivedSnapshots
    || hidden.size !== previousScope.hidden.size
    || [...hidden].some((id) => !previousScope.hidden.has(id))
    || snapshotHistorySignature(catalog.snapshots, { snapshotsAscending: true })
      !== snapshotHistorySignature(previousScope.snapshots, { snapshotsAscending: true })
    || catalog.sources.size !== previousScope.sources.size
    || [...catalog.sources].some(([id, source]) => previousScope.sources.get(id)?.archiveId !== source.archiveId);
  state.showArchivedSnapshots = includeArchives;
  state.analyticsSnapshotScope = { ...catalog, hidden };
  database.setAnalyticsArchiveSources(catalog.sources);
  const button = $("#includeArchivedSnapshotsButton");
  button.setAttribute("aria-pressed", String(includeArchives));
  button.textContent = includeArchives ? "Скрыть локальные архивы" : "Показать локальные архивы";
  $("#clearAnalyticsArchiveFiles").hidden = !state.analyticsArchiveFileIds.length;
  $("#archiveAnalyticsStatus").textContent = includeArchives || state.analyticsArchiveFileIds.length
    ? `Подключено архивов · ${catalog.archiveCount}. Доступно снимков · ${catalog.snapshots.length}.${state.analyticsArchiveFileIds.length ? " Выбор сохранён для следующего запуска." : ""}`
    : hidden.size ? `Скрыто архивных снимков · ${hidden.size}.` : "";
  if (changed) {
    const previousAnalytics = state.analytics;
    invalidateAnalyticsRequests();
    state.analytics = null;
    displayedDashboard = null;
    clearDashboardRoomChangeIndex(previousAnalytics?.roomChangeIndex);
    state.analyticsComparisonPageCache.clear();
    state.snapshotTimeCache.clear();
    state.roomCatalogRevision += 1;
    state.roomCatalogPromise = null;
    state.roomCatalog = [];
    state.roomFilterCascadeSignature = "";
    state.roomTimelineRevision += 1;
    state.roomTimelineSelectedId = "";
    state.roomPair = null;
    $("#roomTimeline").textContent = "Выберите помещение по каскаду.";
    $("#roomFinalComparison").textContent = "Выберите помещение для сравнения.";
    $("#roomSearchResults").replaceChildren();
    for (const property of ["activeMacTimelineQueryId", "dialogMacTimelineQueryId"]) {
      const queryId = state[property];
      state[property] = "";
      if (queryId) database.clearMacTimelineQuery(queryId).catch(() => {});
    }
    $("#macTimeline").textContent = "Выберите MAC-адрес.";
    $("#macTimelineSummary").hidden = true;
    $("#macHistoryDialog").close();
    $("#detailsDialog").close();
    state.temporalStatistics = null;
    state.temporalStatisticsWindowSignature = "";
    state.temporalRevision += 1;
    state.temporalDataRevision += 1;
    state.periodChangeSummary = null;
    state.periodChangePage = { category: "all", cursor: null, previous: [], page: null, requestId: state.periodChangePage.requestId + 1 };
    state.dataQualityHistoryRequestId += 1;
    state.dataQualityHistoryOffset = 0;
    for (const selector of ["#analyticsKpis", "#temporalSummary", "#temporalTable", "#dataQualityHistory", "#dataQualityReport", "#datasetOverview"]) $(selector).replaceChildren();
    delete $("#dataQualityPanel").dataset.historyLoaded;
    $(".analytics-groups").hidden = true;
  }
  renderSnapshotSelectors();
  return true;
}

async function refreshDatabaseState({ synchronizeArchive = true, verifyFinalIntegrity = true, startup = false } = {}) {
  invalidateAnalyticsRequests();
  state.analytics = null;
  state.analyticsComparisonPageCache.clear();
  state.comparisonViews.clear();
  const staleMacTimelineQueryId = state.activeMacTimelineQueryId;
  state.activeMacTimelineQueryId = "";
  if (staleMacTimelineQueryId) database.clearMacTimelineQuery(staleMacTimelineQueryId).catch(() => {});
  state.snapshotMetadata = await database.listSnapshots({
    includeDiagnostics: false, finalOnly: true, catalogOnly: true, verifyFinalIntegrity, skipArchivedIntegrity: !state.showArchivedSnapshots,
  });
  state.snapshotMetadataCanonical = isCanonicalUploadHistoryOrder(state.snapshotMetadata);
  state.snapshotTimeCache.clear();
  state.roomCatalogRevision += 1;
  state.roomCatalogPromise = null;
  state.roomCatalog = [];
  state.roomFilterCascadeSignature = "";
  state.temporalStatistics = null;
  state.temporalStatisticsWindowSignature = "";
  state.temporalRevision += 1;
  state.temporalDataRevision += 1;
  state.periodChangeSummary = null;
  state.periodChangePage = { category: "all", cursor: null, previous: [], page: null, requestId: state.periodChangePage.requestId + 1 };
  state.activeSnapshot = await database.activeSnapshotMetadata();
  await refreshAnalyticsSnapshotScope();
  const optionalSnapshotUploadButton = $("#optionalHostSnapshotUploadButton");
  if (optionalSnapshotUploadButton) optionalSnapshotUploadButton.disabled = !state.activeSnapshot;
  state.inventoryTotal = await database.inventoryCount();
  const optionalInventoryUploadButton = $("#optionalHostInventoryUploadButton");
  if (optionalInventoryUploadButton) optionalInventoryUploadButton.disabled = state.inventoryTotal === 0;
  const activeFinalCount = Number(state.activeSnapshot?.mainUniqueMacs ?? state.activeSnapshot?.deviceCount ?? 0);
  writeDatabaseStatusCache({ snapshotCount: state.snapshotMetadata.length, activeFinalCount, inventoryCount: state.inventoryTotal });
  $("#databaseStatus").textContent = `${state.snapshotMetadata.length} снимок объединения · ${activeFinalCount.toLocaleString("ru-RU")} в активном снимке объединения`;
  // The catalogue is authoritative now. Restart active Dashboard work before
  // slower, unrelated page refreshes so cancellation cannot strand its UI.
  if ($(".nav-button.active")?.dataset.view === "analytics") {
    renderAnalytics(false).catch(showError);
  }
  await renderDeviceTable();
  if (startup) return;
  await renderMacOptions();
  await renderIpMappings();
  await renderLocalArchiveList(true);
  await refreshDataDirectoryControls();
  if (synchronizeArchive) await synchronizeDataDirectoryArchive();
}

async function renderLocalArchiveList(reset = false) {
  const host = $("#localArchiveList");
  if (!host) return;
  const catalog = state.localArchivePage;
  if (reset) { catalog.after = null; catalog.previous = []; }
  const request = ++catalog.request;
  const page = await database.listLocalArchivesPage({ after: catalog.after, limit: 25 });
  if (request !== catalog.request) return;
  if (!page.rows.length && catalog.after && catalog.previous.length) {
    catalog.after = catalog.previous.pop();
    return renderLocalArchiveList();
  }
  catalog.result = page;
  const archives = page.rows;
  host.innerHTML = archives.length
    ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Архив</th><th>Создан</th><th>Снимков</th><th>Записей</th><th>Действия</th></tr></thead><tbody>${archives.map((archive) => {
      const id = escapeHtml(archive.id);
      const actions = archive.externalFile
        ? `<button type="button" class="button secondary" data-delete-local-archive="${id}">Вернуть снимки в аналитику</button>`
        : `<button type="button" class="button secondary" data-restore-local-archive="${id}">Восстановить</button> <button type="button" class="button secondary" data-export-local-archive="${id}">Выгрузить</button> <button type="button" class="button secondary" data-delete-local-archive="${id}">Удалить</button>`;
      return `<tr><td>${escapeHtml(archive.name)}</td><td>${escapeHtml(new Date(archive.createdAt).toLocaleString("ru-RU"))}</td><td>${Number(archive.snapshotCount || 0).toLocaleString("ru-RU")}</td><td>${archive.externalFile ? "На диске" : Number(archive.recordCount || 0).toLocaleString("ru-RU")}</td><td>${actions}</td></tr>`;
    }).join("")}</tbody></table></div>`
    : '<p class="empty">Локальные архивы ещё не сохранены.</p>';
  host.insertAdjacentHTML("beforeend", `<div class="action-row"><button type="button" class="button secondary" data-local-archive-previous${catalog.previous.length ? "" : " disabled"}>Назад</button><span class="muted">Страница ${catalog.previous.length + 1}</span><button type="button" class="button secondary" data-local-archive-next${page.hasMore ? "" : " disabled"}>Дальше</button></div>`);
  host.querySelector("[data-local-archive-previous]")?.addEventListener("click", () => {
    if (!catalog.previous.length) return;
    catalog.after = catalog.previous.pop();
    renderLocalArchiveList().catch(showError);
  });
  host.querySelector("[data-local-archive-next]")?.addEventListener("click", () => {
    if (!catalog.result?.hasMore || !catalog.result.nextCursor) return;
    catalog.previous.push(catalog.after);
    catalog.after = catalog.result.nextCursor;
    renderLocalArchiveList().catch(showError);
  });
  host.querySelectorAll("[data-restore-local-archive]").forEach((button) => button.addEventListener("click", () => (async () => {
    const result = await database.restoreLocalArchive(button.dataset.restoreLocalArchive);
    state.analytics = null;
    await refreshDatabaseState();
    $("#localArchiveStatus").textContent = `Архив объединён с базой. снимок объединения: ${result.snapshotCount}; активный: ${result.activeSnapshotId || "не выбран"}.`;
  })().catch(showError)));
  host.querySelectorAll("[data-export-local-archive]").forEach((button) => button.addEventListener("click", () => (async () => {
    const archive = archives.find((item) => item.id === button.dataset.exportLocalArchive);
    const safeName = String(archive?.name || "archive").replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 60) || "archive";
    const filename = `${safeName}.madb.json`;
    let fileHandle = null;
    try {
      const handleRequest = requestReadableStreamFileHandle({
        suggestedName: filename,
        description: "Локальный архив MAC Analyzer",
        mimeType: "application/json",
        extension: ".madb.json",
      });
      fileHandle = handleRequest ? await handleRequest : null;
    } catch (error) {
      if (error?.name === "AbortError") return;
      throw error;
    }
    const stream = await database.exportLocalArchiveStream(button.dataset.exportLocalArchive, portableDatabaseArchiveOptions());
    const result = await downloadReadableStream(filename, stream, "application/json", "Локальный архив MAC Analyzer", fileHandle);
    if (result !== "cancelled") {
      const message = result === "saved" ? "Локальный архив записан на диск" : "Локальный архив передан в загрузки";
      recordArchiveReceipt(message);
      $("#localArchiveStatus").textContent = message;
    }
  })().catch(showError)));
  host.querySelectorAll("[data-delete-local-archive]").forEach((button) => button.addEventListener("click", () => (async () => {
    const archive = archives.find((item) => item.id === button.dataset.deleteLocalArchive);
    const question = archive?.externalFile ? `Вернуть в аналитику снимки архива «${archive.name}»?`
      : `Удалить локальный архив «${archive?.name || ""}»?`;
    if (!globalThis.confirm(question)) return;
    await database.deleteLocalArchive(button.dataset.deleteLocalArchive);
    await refreshAnalyticsSnapshotScope();
    $("#localArchiveStatus").textContent = archive?.externalFile ? "Метка архивирования снята." : "Локальный архив удалён.";
    await renderLocalArchiveList();
    if (archive?.externalFile) synchronizeDataDirectoryArchive()?.catch(showError);
  })().catch(showError)));
}

async function renderLegacyAutosaveRestoreList() {
  const host = $("#legacyAutosaveRestoreList");
  if (!host) return;
  const pageIndex = Math.max(0, Math.floor(Number(state.legacyAutosavePage) || 0));
  const requestId = ++state.legacyAutosavePageRequest;
  const page = await database.legacyAutosavePage({ limit: 50, after: state.legacyAutosaveCursors[pageIndex] || null });
  if (requestId !== state.legacyAutosavePageRequest) return;
  if (!page.rows.length) {
    host.innerHTML = '<p class="muted">Импортированные автосохранения не найдены.</p>';
    return;
  }
  host.innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr><th>Слот</th><th>Сохранено</th><th>снимок объединения</th><th>Действие</th></tr></thead><tbody>${page.rows.map((record) => {
    const value = record.value && typeof record.value === "object" ? record.value : {};
    const slot = String(record.key || "").slice("legacyAutosave:".length);
    const snapshot = state.snapshotMetadata.find((item) => item.id === value.snapshotId && isFinalSnapshot(item));
    const snapshotStatus = snapshot ? `${escapeHtml(snapshot.name || snapshot.id)} · ${Number(snapshot.deviceCount || 0).toLocaleString("ru-RU")} устройств` : "Связанный импортированный снимок объединения не найден";
    const action = `<div class="action-row">${snapshot ? `<button class="button secondary" type="button" data-activate-legacy-autosave="${escapeHtml(record.key)}">Сделать снимок объединения активным</button>` : ""}<button class="button secondary" type="button" data-restore-legacy-autosave-settings="${escapeHtml(record.key)}">Восстановить настройки</button></div>`;
    return `<tr><td>${escapeHtml(slot || "—")}</td><td>${escapeHtml(value.updatedAt ? new Date(value.updatedAt).toLocaleString("ru-RU") : "—")}</td><td>${snapshotStatus}</td><td>${action}</td></tr>`;
  }).join("")}</tbody></table></div><div class="pagination-controls"><button class="button secondary" type="button" data-legacy-autosave-page="previous"${pageIndex === 0 ? " disabled" : ""}>Назад</button><span class="muted">Страница ${pageIndex + 1} · ${page.rows.length} автосохранений</span><button class="button secondary" type="button" data-legacy-autosave-page="next"${!page.hasMore || !page.nextCursor ? " disabled" : ""}>Далее</button></div>`;
  host.querySelectorAll("[data-legacy-autosave-page]").forEach((button) => button.addEventListener("click", () => {
    if (button.disabled) return;
    if (button.dataset.legacyAutosavePage === "previous") {
      state.legacyAutosavePage = Math.max(0, pageIndex - 1);
    } else if (button.dataset.legacyAutosavePage === "next" && page.hasMore && page.nextCursor) {
      state.legacyAutosaveCursors[pageIndex + 1] = page.nextCursor;
      state.legacyAutosaveCursors.length = pageIndex + 2;
      state.legacyAutosavePage = pageIndex + 1;
    }
    renderLegacyAutosaveRestoreList().catch(showError);
  }));
  host.querySelectorAll("[data-activate-legacy-autosave]").forEach((button) => button.addEventListener("click", () => (async () => {
    const record = page.rows.find((item) => item.key === button.dataset.activateLegacyAutosave);
    const snapshotId = record?.value?.snapshotId;
    const snapshot = state.snapshotMetadata.find((item) => item.id === snapshotId && isFinalSnapshot(item));
    if (!snapshot) throw new Error("Связанный снимок объединения больше не доступен");
    if (!globalThis.confirm(`Сделать снимок объединения «${snapshot.name || snapshot.id}» активным? Текущие снимки и история сохранятся. Исходные файлы и незавершённые строки старого рабочего пространства не восстанавливаются.`)) return;
    await database.activateSnapshot(snapshot.id);
    state.analytics = null;
    await refreshDatabaseState();
    $("#legacyAutosaveRestoreStatus").textContent = `Импортированный снимок объединения «${snapshot.name || snapshot.id}» активирован; существующие снимки и история сохранены.`;
  })().catch(showError)));
  host.querySelectorAll("[data-restore-legacy-autosave-settings]").forEach((button) => button.addEventListener("click", () => (async () => {
    const key = button.dataset.restoreLegacyAutosaveSettings;
    const rawState = await database.legacyAutosaveState(key, { maxBytes: LEGACY_PYQT_SETTINGS_MAX_BYTES });
    const migration = normalizeLegacyAutosaveSettings(JSON.parse(rawState));
    const labels = migration.applied.join(", ");
    if (!globalThis.confirm(`Восстановить совместимые настройки из этого автосохранения (${labels})? Настройки текущего профиля будут заменены только в перечисленных пунктах. Результаты и импортированные снимки не изменятся; секреты и локальные пути не переносятся.`)) return;
    const settings = migration.settings;
    let mergedSourceMappingPreferences = null;
    if (settings.sourceMappingPreferences) {
      const current = normalizeSourceMappingPreferences(state.sourceMappingPreferences);
      const restored = normalizeSourceMappingPreferences(settings.sourceMappingPreferences);
      for (const role of ["main", "smartroom", "ddio"]) {
        const entries = [...current[role]];
        for (const preference of restored[role]) {
          const existing = entries.findIndex((entry) => entry.headers.length === preference.headers.length
            && entry.headers.every((header, index) => header === preference.headers[index]));
          if (existing >= 0) entries.splice(existing, 1);
          entries.push(preference);
        }
        current[role] = entries.slice(-8);
      }
      mergedSourceMappingPreferences = current;
      settings.sourceMappingPreferences = current;
    }
    if (settings.ipAddressMappings) {
      const existingMappings = await database.ipAddressMappings();
      settings.ipAddressMappings = normalizeIpMappings([...settings.ipAddressMappings, ...existingMappings]);
    }
    const records = Object.entries(settings).map(([settingKey, value]) => ({ key: settingKey, value }));
    await database.setSettings(records);
    if (settings.theme) {
      applyTheme(settings.theme);
      try { globalThis.localStorage?.setItem("mac-analyzer-theme", settings.theme); } catch { /* IndexedDB remains the persistent source. */ }
    }
    if (settings.vendorDetectorSettings) applyVendorDetectorSettings(settings.vendorDetectorSettings);
    if (settings.historyEnrichmentSettings) applyHistoryEnrichmentSettings(settings.historyEnrichmentSettings);
    if (settings.ipEnrichmentSettings) applyIpEnrichmentSettings(settings.ipEnrichmentSettings);
    if (settings.enrichmentFieldSettings) applyEnrichmentFieldSettings(settings.enrichmentFieldSettings);
    if (settings.comparisonSettings) applyComparisonSettings(settings.comparisonSettings);
    if (settings.ouiFormats) applyOuiFormatSettings(settings.ouiFormats);
    if (settings.enrichmentStrategy) {
      const strategy = document.querySelector(`input[name="strategy"][value="${settings.enrichmentStrategy}"]`);
      if (strategy) strategy.checked = true;
    }
    if (settings.analyticsDashboardSettings) applyAnalyticsDashboardSettings(settings.analyticsDashboardSettings);
    if (settings.ipAddressMappings) await renderIpMappings();
    if (settings.inventoryColumnConfig) {
      state.inventoryColumnConfig = normalizeInventoryColumnConfig(settings.inventoryColumnConfig);
      state.inventoryColumnConfigLoaded = true;
      renderInventoryColumnManager();
      await renderDeviceTable();
    }
    if (mergedSourceMappingPreferences) state.sourceMappingPreferences = mergedSourceMappingPreferences;
    $("#legacyAutosaveRestoreStatus").textContent = `Настройки восстановлены: ${labels}. Результаты и снимок объединения не менялись.`;
  })().catch(showError)));
}

async function renderIpMappings() {
  const mappings = await database.ipAddressMappings();
  const host = $("#ipMappingList");
  host.innerHTML = mappings.length
    ? `<div class="table-scroll"><table class="data-table ip-mapping-table"><thead><tr><th>IP коммутатора</th><th>Физический адрес</th><th>Источник</th><th></th></tr></thead><tbody>${mappings.map((item) => `<tr><td title="${escapeHtml(item.switchIp)}">${escapeHtml(item.switchIp)}</td><td title="${escapeHtml(item.address)}">${escapeHtml(item.address)}</td><td title="${escapeHtml(item.source)}">${escapeHtml(item.source)}</td><td><button type="button" class="button secondary" data-delete-ip-mapping="${escapeHtml(item.switchIp)}">Удалить</button></td></tr>`).join("")}</tbody></table></div>`
    : '<p class="empty">Правила ещё не добавлены.</p>';
  host.querySelectorAll("[data-delete-ip-mapping]").forEach((button) => button.addEventListener("click", () => (async () => {
    await database.deleteIpAddressMapping(button.dataset.deleteIpMapping);
    await renderIpMappings();
    await synchronizeDataDirectoryArchive();
  })().catch(showError)));
}

async function prepareIpMappingImport(file) {
  if (!file) return;
  const table = supportsBoundedTableRows(file) ? await readTablePreview(file, { maxRows: 100 }) : await readTable(file);
  const suggested = detectIpMappingColumns(table.headers, table.rows);
  state.ipMappingImport = { file, table, ...suggested };
  const panel = $("#ipMappingImportPanel");
  const columnOptions = (selected) => `<option value="">Выберите колонку</option>${table.headers.map((header, index) => `<option value="${index}" ${selected === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}`;
  panel.innerHTML = `<p>Файл: ${escapeHtml(file.name)} · выберите столбцы для IP коммутатора и физического адреса.</p><div class="mapping-grid"><label><span>IP коммутатора</span><select id="ipMappingImportSwitchColumn">${columnOptions(suggested.switchIndex)}</select></label><label><span>Физический адрес</span><select id="ipMappingImportAddressColumn">${columnOptions(suggested.addressIndex)}</select></label></div><button id="confirmIpMappingImportButton" class="button primary" type="button">Импортировать правила</button>`;
  panel.hidden = false;
  const confirm = $("#confirmIpMappingImportButton");
  const update = () => {
    const switchIndex = Number($("#ipMappingImportSwitchColumn").value);
    const addressIndex = Number($("#ipMappingImportAddressColumn").value);
    confirm.disabled = !Number.isInteger(switchIndex) || !Number.isInteger(addressIndex) || switchIndex === addressIndex
      || $("#ipMappingImportSwitchColumn").value === "" || $("#ipMappingImportAddressColumn").value === "";
  };
  panel.querySelectorAll("select").forEach((select) => select.addEventListener("change", update));
  confirm.addEventListener("click", () => importIpMappings(file, {
    switchIndex: Number($("#ipMappingImportSwitchColumn").value),
    addressIndex: Number($("#ipMappingImportAddressColumn").value),
  }).catch(showError));
  update();
}

async function importIpMappings(file, { switchIndex, addressIndex } = {}) {
  if (!file) return;
  const prepared = state.ipMappingImport?.file === file ? state.ipMappingImport : null;
  const streamingTable = supportsBoundedTableRows(file);
  const table = prepared?.table || (streamingTable ? await readTablePreview(file, { maxRows: 100 }) : await readTable(file));
  if (!Number.isInteger(switchIndex) || switchIndex < 0 || switchIndex >= table.headers.length
    || !Number.isInteger(addressIndex) || addressIndex < 0 || addressIndex >= table.headers.length || switchIndex === addressIndex) {
    throw new Error("Выберите разные колонки IP коммутатора и физического адреса");
  }
  const importedRecords = async function* () {
    const batches = streamingTable
      ? readTableRowBatches(file, { batchSize: 500 })
      : (async function* () { yield table.rows; })();
    for await (const rows of batches) {
      for (const row of rows) {
        const switchIp = text(row[switchIndex]);
        const address = text(row[addressIndex]);
        if (switchIp && address) yield { switchIp, address, source: `Файл: ${file.name}` };
      }
    }
  };
  const saved = await database.mergeIpAddressMappings(importedRecords());
  await synchronizeDataDirectoryArchive();
  $("#ipMappingStatus").textContent = `Всего сохранено правил: ${saved.length}`;
  $("#ipMappingImportPanel").hidden = true;
  $("#ipMappingImportPanel").replaceChildren();
  state.ipMappingImport = null;
  await renderIpMappings();
}

async function loadInventoryColumnConfig() {
  if (state.inventoryColumnConfigLoaded) return;
  let saved = await database.getSetting("inventoryColumnConfig", null);
  let restoredLegacyPreferences = false;
  if (!saved) {
    for (const viewName of ["inventory", "results"]) {
      const legacy = await database.getSetting(`legacyColumnPreferences:${viewName}`, null);
      const migrated = inventoryColumnConfigFromLegacyPreferences(legacy);
      if (!migrated) continue;
      saved = migrated;
      await database.setSetting("inventoryColumnConfig", migrated);
      restoredLegacyPreferences = true;
      break;
    }
  }
  state.inventoryColumnConfig = normalizeInventoryColumnConfig(saved);
  state.inventoryColumnConfigLoaded = true;
  renderInventoryColumnManager();
  if (restoredLegacyPreferences) $("#inventoryColumnStatus").textContent = "Настройки столбцов восстановлены из импортированной базы.";
}

function renderInventoryColumnManager() {
  const host = $("#inventoryColumnSettings");
  if (!host) return;
  const columns = state.inventoryColumnConfig.columns;
  host.innerHTML = columns.map((column, index) => `<div class="inventory-column-setting" data-column-setting="${escapeHtml(column.key)}"><label class="inventory-column-visible"><input type="checkbox" data-column-visible="${escapeHtml(column.key)}" ${column.visible ? "checked" : ""}> Показать${column.custom ? " · своё поле" : ""}</label><label>Заголовок<input type="text" maxlength="60" data-column-label="${escapeHtml(column.key)}" value="${escapeHtml(column.label)}"></label><label>Ширина, px<input type="number" min="70" max="600" step="10" data-column-width="${escapeHtml(column.key)}" value="${column.width}"></label><span class="inventory-column-order"><button class="button secondary" type="button" data-column-move="${escapeHtml(column.key)}" data-direction="-1" aria-label="Переместить ${escapeHtml(column.label)} выше" ${index === 0 ? "disabled" : ""}>↑</button><button class="button secondary" type="button" data-column-move="${escapeHtml(column.key)}" data-direction="1" aria-label="Переместить ${escapeHtml(column.label)} ниже" ${index === columns.length - 1 ? "disabled" : ""}>↓</button></span>${column.custom ? `<button class="button secondary" type="button" data-column-remove="${escapeHtml(column.key)}" aria-label="Удалить пользовательский столбец ${escapeHtml(column.label)}">Удалить</button>` : ""}</div>`).join("");
}

async function saveInventoryColumnConfig(config, { rerender = true } = {}) {
  state.inventoryColumnConfig = normalizeInventoryColumnConfig(config);
  await database.setSetting("inventoryColumnConfig", state.inventoryColumnConfig);
  renderInventoryColumnManager();
  if (rerender) {
    await renderDeviceTable();
    if (state.snapshotDetail.id && $("#detailsDialog").open && $("#detailsDialog [data-dialog-title]").textContent.startsWith("Final: ")) {
      await openFinalSnapshotPage(state.snapshotDetail.id, state.snapshotDetail.page);
    }
  }
}

async function saveInventoryCustomField(deviceId, fieldKey, value) {
  const updated = await database.updateInventoryCustomField(deviceId, fieldKey, value);
  const device = state.inventory.find((item) => String(item.id) === String(deviceId));
  if (device) Object.assign(device, { customFields: updated.customFields, customFieldSources: updated.customFieldSources });
  if (state.contextDevice && String(state.contextDevice.id) === String(deviceId)) {
    Object.assign(state.contextDevice, { customFields: updated.customFields, customFieldSources: updated.customFieldSources });
  }
  $("#inventoryColumnStatus").textContent = "Значение пользовательского поля сохранено в Inventory.";
}

async function optimizeInventoryColumns() {
  const status = $("#inventoryColumnStatus");
  status.textContent = "Измерение ширины по полному Inventory…";
  try {
    const optimized = await optimizeInventoryColumnWidths(state.inventoryColumnConfig, (visit) => database.forEachInventory(visit));
    await saveInventoryColumnConfig(optimized);
    status.textContent = "Ширина рассчитана по всему Inventory.";
  } catch (error) {
    status.textContent = `Не удалось измерить Inventory: ${error.message || error}`;
    throw error;
  }
}

async function resetInventoryColumnConfig() {
  await saveInventoryColumnConfig(resetInventoryColumnConfigToDefaults(state.inventoryColumnConfig));
  $("#inventoryColumnStatus").textContent = "Настройки сброшены; пользовательские поля сохранены скрытыми.";
}

function bindInventoryColumnResizing() {
  let drag = null;
  const updateLiveWidth = (handle, width) => {
    const table = handle.closest("table");
    const column = table?.querySelectorAll("col")[Number(handle.dataset.columnIndex)];
    if (!column) return null;
    column.style.width = `${width}px`;
    handle.setAttribute("aria-valuenow", String(width));
    return column;
  };
  const persistWidth = (key, width) => saveInventoryColumnConfig(
    updateInventoryColumn(state.inventoryColumnConfig, key, { width }),
    { rerender: false },
  ).catch(showError);

  document.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest?.("[data-inventory-column-resize]");
    if (!handle || event.button !== 0 || drag) return;
    const column = state.inventoryColumnConfig.columns.find(({ key }) => key === handle.dataset.inventoryColumnResize);
    if (!column) return;
    event.preventDefault();
    drag = { handle, key: column.key, startWidth: column.width, startX: event.clientX, pointerId: event.pointerId };
    handle.classList.add("active");
    document.body.classList.add("is-resizing-column");
    try { handle.setPointerCapture(event.pointerId); } catch { /* Document-level pointer listeners remain available. */ }
  });
  document.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    updateLiveWidth(drag.handle, inventoryColumnWidthAfterDrag(drag.startWidth, event.clientX - drag.startX));
  });
  const finishDrag = (event, canceled = false) => {
    if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;
    const current = drag;
    drag = null;
    current.handle.classList.remove("active");
    document.body.classList.remove("is-resizing-column");
    const width = canceled ? current.startWidth : inventoryColumnWidthAfterDrag(current.startWidth, event.clientX - current.startX);
    updateLiveWidth(current.handle, width);
    if (!canceled) persistWidth(current.key, width);
  };
  document.addEventListener("pointerup", (event) => finishDrag(event));
  document.addEventListener("pointercancel", (event) => finishDrag(event, true));
  document.addEventListener("keydown", (event) => {
    const handle = event.target.closest?.("[data-inventory-column-resize]");
    if (!handle) return;
    let delta = event.shiftKey ? 50 : 10;
    if (event.key === "ArrowLeft") delta = -delta;
    else if (event.key === "ArrowRight") delta = delta;
    else if (event.key === "Home") delta = 70 - Number(handle.getAttribute("aria-valuenow"));
    else if (event.key === "End") delta = 600 - Number(handle.getAttribute("aria-valuenow"));
    else return;
    event.preventDefault();
    const column = state.inventoryColumnConfig.columns.find(({ key }) => key === handle.dataset.inventoryColumnResize);
    if (!column) return;
    const width = inventoryColumnWidthAfterDrag(column.width, delta);
    updateLiveWidth(handle, width);
    persistWidth(column.key, width);
  });
}

async function reloadInventoryColumnConfig() {
  state.inventoryColumnConfigLoaded = false;
  await loadInventoryColumnConfig();
  await renderDeviceTable();
  if (state.snapshotDetail.id && $("#detailsDialog").open && $("#detailsDialog [data-dialog-title]").textContent.startsWith("Final: ")) {
    await openFinalSnapshotPage(state.snapshotDetail.id, state.snapshotDetail.page);
  }
  $("#inventoryColumnStatus").textContent = "Сохранённые настройки ширины столбцов загружены.";
}

function inventoryOutputColumns() {
  return visibleInventoryColumns(state.inventoryColumnConfig).map(({ key, label }) => ({
    key,
    label,
    value: (device, rowNumber) => inventoryCellText(device, key, rowNumber),
  }));
}

async function renderDeviceTable() {
  await loadInventoryColumnConfig();
  state.tableController?.abort();
  const controller = new globalThis.AbortController();
  state.tableController = controller;
  const revision = ++state.tableRevision;
  let result;
  try {
    result = await database.searchInventory({ query: state.search, includeMacCandidates: $("#showInventoryMacCandidates").checked, field: state.sort.field, direction: state.sort.direction, page: state.page, pageSize: state.pageSize, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) return;
    throw error;
  }
  if (revision !== state.tableRevision) return;
  const variants = $("#showInventoryMacCandidates");
  variants.closest("label").hidden = !(result.macCandidates > 1);
  state.inventory = result.items;
  state.page = result.page;
  scheduleWorkspaceStateSave();
  const columns = visibleInventoryColumns(state.inventoryColumnConfig);
  const sortableColumnKeys = new Set(TABLE_COLUMNS.map(([key]) => key));
  $("#searchCount").textContent = `Всего найдено: ${result.total.toLocaleString("ru-RU")} устройств`;
  $("#pageLabel").textContent = paginationSummary(result);
  $("#deviceTable").scrollTop = 0;
  $("#deviceTable").innerHTML = `<table class="data-table inventory-data-table" data-virtual-scroll="true"><colgroup><col style="width:44px">${columns.map(({ width }) => `<col style="width:${width}px">`).join("")}</colgroup><thead><tr><th><input class="row-select" type="checkbox" data-select-page aria-label="Выбрать все строки этой страницы" title="Выбрать строки этой страницы"></th>${columns.map(({ key, label, width }, index) => `<th>${sortableColumnKeys.has(key) ? `<button class="table-sort" type="button" data-sort="${escapeHtml(key)}">${escapeHtml(label)}${state.sort.field === key ? (state.sort.direction > 0 ? " ↑" : " ↓") : ""}</button>` : escapeHtml(label)}<span class="column-resize-handle" role="separator" aria-orientation="vertical" aria-valuemin="70" aria-valuemax="600" aria-valuenow="${width}" tabindex="0" aria-label="Изменить ширину столбца ${escapeHtml(label)}" title="Изменить ширину столбца" data-inventory-column-resize="${escapeHtml(key)}" data-column-index="${index + 1}"></span></th>`).join("")}</tr></thead><tbody>${result.items.map((device, rowIndex) => { const rowNumber = (result.page - 1) * state.pageSize + rowIndex + 1; return `<tr data-device-id="${escapeHtml(device.id)}" tabindex="0" aria-selected="${state.selectedDevices.has(device.id)}" class="${state.selectedDevices.has(device.id) ? "is-selected" : ""}"><td><input class="row-select" type="checkbox" data-select-device="${escapeHtml(device.id)}" aria-label="Выбрать ${escapeHtml(device.mac || device.hostname || device.id)}" ${state.selectedDevices.has(device.id) ? "checked" : ""}></td>${columns.map(({ key, label, custom }) => { const value = inventoryCellText(device, key, rowNumber); return custom && isEngineerActive() ? `<td><input class="inventory-custom-cell" type="text" maxlength="4000" data-inventory-custom-field="${escapeHtml(key)}" aria-label="${escapeHtml(label)} для ${escapeHtml(device.mac || device.hostname || device.id)}" value="${escapeHtml(value)}"></td>` : `<td title="${escapeHtml(value)}">${escapeHtml(value || "—")}</td>`; }).join("")}</tr>`; }).join("")}</tbody></table>`;
  $("#deviceTable").querySelectorAll("[data-sort]").forEach((button) => button.addEventListener("click", () => {
    state.sort = state.sort.field === button.dataset.sort ? { field: button.dataset.sort, direction: -state.sort.direction } : { field: button.dataset.sort, direction: 1 };
    scheduleWorkspaceStateSave();
    renderDeviceTable().catch(showError);
  }));
  $("#deviceTable").querySelectorAll("[data-device-id]").forEach((row) => row.addEventListener("dblclick", () => {
    const device = state.inventory.find((item) => item.id === row.dataset.deviceId);
    const target = searchResultDoubleClickTarget(device);
    if (target?.kind === "mac") {
      showDialog($("#detailsDialog"), `Выбор действия · ${target.mac}`, `<p>Выберите действие для MAC-адреса ${escapeHtml(target.mac)}:</p><div class="action-row"><button class="button primary" type="button" data-search-result-action="history" data-device-id="${escapeHtml(device.id)}">Показать историю</button><button class="button secondary" type="button" data-search-result-action="analytics" data-device-id="${escapeHtml(device.id)}">Аналитика устройства</button></div>`);
      return;
    }
    if (target?.kind === "model") {
      openModelPrefixAnalytics(target.model).catch(showError);
      return;
    }
    openDeviceAnalytics(device).catch(showError);
  }));
  $("#deviceTable").querySelectorAll("[data-select-device]").forEach((checkbox) => checkbox.addEventListener("change", () => {
    const device = state.inventory.find((item) => item.id === checkbox.dataset.selectDevice);
    setDeviceSelected(device, checkbox.checked);
  }));
  $("#deviceTable").addEventListener("change", (event) => {
    const input = event.target.closest("[data-inventory-custom-field]");
    if (!input) return;
    const row = input.closest("[data-device-id]");
    saveInventoryCustomField(row?.dataset.deviceId, input.dataset.inventoryCustomField, input.value).catch(showError);
  });
  $("#deviceTable [data-select-page]").addEventListener("change", (event) => {
    for (const device of state.inventory) setDeviceSelected(device, event.target.checked, false);
    updateDeviceSelectionUi();
  });
  $("#deviceTable").querySelectorAll("[data-device-id]").forEach((row) => {
    row.addEventListener("click", (event) => {
      if (event.target.closest("button, input, a")) return;
      const device = state.inventory.find((item) => item.id === row.dataset.deviceId);
      if (!device) return;
      if (event.ctrlKey || event.metaKey) setDeviceSelected(device, !state.selectedDevices.has(device.id));
      else {
        clearDeviceSelection();
        setDeviceSelected(device, true, false);
        updateDeviceSelectionUi();
      }
    });
    row.addEventListener("keydown", (event) => {
      if (event.key === " " && !event.target.closest("input,button")) {
        event.preventDefault();
        const device = state.inventory.find((item) => item.id === row.dataset.deviceId);
        if (device) setDeviceSelected(device, !state.selectedDevices.has(device.id));
      } else if (event.key === "Enter") {
        event.preventDefault();
        const device = state.inventory.find((item) => item.id === row.dataset.deviceId);
        openDeviceAnalytics(device).catch(showError);
      } else if (event.key === "F10" && event.shiftKey) {
        event.preventDefault();
        const device = state.inventory.find((item) => item.id === row.dataset.deviceId);
        if (device && !state.selectedDevices.has(device.id)) {
          clearDeviceSelection();
          setDeviceSelected(device, true, false);
          updateDeviceSelectionUi();
        }
        showDeviceContextMenu(row.dataset.deviceId, row.getBoundingClientRect().left, row.getBoundingClientRect().bottom, { device, row, inventory: true });
      }
    });
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const device = state.inventory.find((item) => item.id === row.dataset.deviceId);
      if (device && !state.selectedDevices.has(device.id)) {
        clearDeviceSelection();
        setDeviceSelected(device, true, false);
        updateDeviceSelectionUi();
      }
      showDeviceContextMenu(row.dataset.deviceId, event.clientX, event.clientY, { device, row, inventory: true });
    });
  });
  const deviceTbody = $("#deviceTable table tbody");
  deviceTbody.addEventListener("virtual-table-render", () => {
    deviceTbody.querySelectorAll("[data-device-id]").forEach((row) => {
      const selected = state.selectedDevices.has(row.dataset.deviceId);
      row.classList.toggle("is-selected", selected);
      row.setAttribute("aria-selected", String(selected));
      const checkbox = row.querySelector("[data-select-device]");
      if (checkbox) checkbox.checked = selected;
    });
  });
  refreshVirtualTable(deviceTbody);
  updateDeviceSelectionUi();
}

function clearDeviceSelection() {
  if (!state.selectedDevices.size) return;
  state.selectedDevices.clear();
  state.inventorySelectionRevision += 1;
}

function setDeviceSelected(device, selected, update = true) {
  if (!device?.id) return;
  if (selected) {
    if (!state.selectedDevices.has(device.id)) state.inventorySelectionRevision += 1;
    state.selectedDevices.add(device.id);
  } else if (state.selectedDevices.delete(device.id)) state.inventorySelectionRevision += 1;
  const row = [...$("#deviceTable").querySelectorAll("[data-device-id]")].find((item) => item.dataset.deviceId === device.id);
  if (row) {
    row.classList.toggle("is-selected", selected);
    row.setAttribute("aria-selected", String(selected));
    const checkbox = row.querySelector("[data-select-device]");
    if (checkbox) checkbox.checked = selected;
  }
  if (update) updateDeviceSelectionUi();
}

function updateDeviceSelectionUi() {
  const count = state.selectedDevices.size;
  $("#deviceSelectionStatus").textContent = count ? `Выбрано строк: ${count.toLocaleString("ru-RU")}` : "Не выбрано строк";
  $("#clearDeviceSelectionButton").disabled = !count;
  const header = $("#deviceTable [data-select-page]");
  if (header) {
    let selectedOnPage = 0;
    for (const device of state.inventory) if (state.selectedDevices.has(device.id)) selectedOnPage += 1;
    header.checked = state.inventory.length > 0 && selectedOnPage === state.inventory.length;
    header.indeterminate = selectedOnPage > 0 && selectedOnPage < state.inventory.length;
  }
}

function contextDeviceFromRow(row) {
  const values = Object.fromEntries([...row.querySelectorAll("[data-device-field]")]
    .map((cell) => {
      const value = cell.dataset.deviceFieldValue ?? cell.textContent.trim();
      return [cell.dataset.deviceField, value === "—" ? "" : value];
    }));
  if (!values.mac && row.dataset.historyEventMac) values.mac = row.dataset.historyEventMac;
  return { ...values, id: row.dataset.deviceId || values.id || "" };
}

function contextTableColumns(row) {
  const table = row?.closest("table");
  return [...(row?.querySelectorAll("[data-device-field]") || [])].map((cell) => ({
    key: cell.dataset.deviceField,
    label: table?.querySelector(`thead [data-device-column="${cell.dataset.deviceField}"], thead [data-history-log-column-width="${cell.dataset.deviceField}"]`)?.textContent.trim() || cell.dataset.deviceField,
  }));
}

function contextTablePage(row) {
  const table = row?.closest("table");
  const rows = [...(table?.querySelectorAll("tbody [data-device-context-row]") || [])];
  return { columns: contextTableColumns(row), rows: rows.map(contextDeviceFromRow) };
}

function showDeviceContextMenu(deviceId, x, y, { device = null, row = null, inventory = false } = {}) {
  const menu = $("#deviceContextMenu");
  menu.dataset.deviceId = deviceId;
  state.contextDevice = device || (row ? contextDeviceFromRow(row) : null);
  state.contextDeviceKey = deviceId;
  state.contextRow = row;
  state.contextIsInventory = inventory;
  menu.querySelectorAll('[data-device-action="copy-selected"], [data-device-action="copy-filtered"]').forEach((item) => { item.hidden = !inventory; });
  menu.hidden = false;
  const bounds = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, globalThis.innerWidth - bounds.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, globalThis.innerHeight - bounds.height - 8))}px`;
  menu.querySelector("[role=menuitem]")?.focus();
}

function hideDeviceContextMenu() {
  const menu = $("#deviceContextMenu");
  if (menu) menu.hidden = true;
}

async function copyText(value) {
  if (globalThis.navigator.clipboard?.writeText) {
    try { await globalThis.navigator.clipboard.writeText(value); return; } catch {}
  }
  const helper = document.createElement("textarea");
  helper.value = value;
  helper.setAttribute("readonly", "");
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.append(helper);
  helper.select();
  const copied = document.execCommand("copy");
  helper.remove();
  if (!copied) throw new Error("Браузер не разрешил скопировать данные в буфер обмена");
}

async function copyTsvStreamToClipboard(chunks, controller) {
  const clipboard = globalThis.navigator.clipboard;
  if (!clipboard?.write || !globalThis.ClipboardItem) {
    throw new Error("Браузер не поддерживает потоковое копирование. Используйте экспорт CSV или копирование видимой страницы.");
  }
  const stream = readableTextStreamFromIterable(chunks, { signal: controller.signal });
  const blobPromise = new globalThis.Response(stream, { headers: { "Content-Type": "text/plain;charset=utf-8" } }).blob();
  const writePromise = clipboard.write([new globalThis.ClipboardItem({ "text/plain": blobPromise })]);
  writePromise.catch((error) => controller.abort(error));
  try {
    await writePromise;
    await blobPromise;
  } catch (error) {
    controller.abort(error);
    throw error;
  }
}

async function copyFilteredInventory() {
  const controller = new globalThis.AbortController();
  const query = state.search;
  let rowsMatched = 0;
  const chunks = inventorySearchTsvChunks({
    readPage: ({ afterId, limit }) => database.inventoryPage({ afterId, limit }),
    query,
    columns: inventoryOutputColumns(),
    matches: matchesDeviceSearch,
    cellText: (device, key, rowNumber) => inventoryCellText(device, key, rowNumber),
    pageSize: 500,
    chunkRows: 500,
    signal: controller.signal,
    onProgress: ({ rowsScanned: scanned, rowsMatched: matched }) => {
      rowsMatched = matched;
      if (scanned && scanned % 5_000 === 0) {
        $("#deviceSelectionStatus").textContent = `Проверено записей: ${scanned.toLocaleString("ru-RU")}`;
      }
    },
  });
  try {
    await copyTsvStreamToClipboard(chunks, controller);
    $("#deviceSelectionStatus").textContent = `Скопированы все найденные строки: ${rowsMatched.toLocaleString("ru-RU")}`;
  } catch (error) {
    controller.abort(error);
    throw error;
  }
}

async function copySelectedInventory() {
  const columns = inventoryOutputColumns();
  const count = state.selectedDevices.size;
  if (!count) throw new Error("Сначала выберите строки таблицы");
  if (typeof globalThis.navigator.clipboard?.write !== "function" || typeof globalThis.ClipboardItem !== "function") {
    if (count > 500) throw new Error("Браузер не поддерживает потоковое копирование. Экспортируйте CSV или скопируйте не более 500 строк.");
    const ids = [...state.selectedDevices];
    const rows = await database.inventoryRecordsByIds(ids, { batchSize: 250 });
    ids.length = 0;
    try {
      await copyText(tableRowsTsv(rows, columns, { includeHeaders: false }));
    } finally {
      rows.length = 0;
    }
    return;
  }
  const controller = new globalThis.AbortController();
  const selectionRevision = state.inventorySelectionRevision;
  const chunks = tableRowsTsvChunks(selectedInventoryRows(selectionRevision, controller.signal), columns, {
    chunkRows: 500,
    includeHeaders: false,
    signal: controller.signal,
    isCurrent: () => state.inventorySelectionRevision === selectionRevision,
  });
  await copyTsvStreamToClipboard(chunks, controller);
}

async function* selectedInventoryRows(selectionRevision, signal) {
  const ids = [];
  const yieldRows = async function* (pageIds) {
    const rows = await database.inventoryRecordsByIds(pageIds, { batchSize: 250 });
    pageIds.length = 0;
    try {
      for (let index = 0; index < rows.length; index += 1) {
        if (signal?.aborted || state.inventorySelectionRevision !== selectionRevision) {
          throw new DOMException("Копирование TSV отменено", "AbortError");
        }
        const device = rows[index];
        rows[index] = null;
        yield device;
      }
    } finally {
      rows.length = 0;
    }
  };
  try {
    for (const id of state.selectedDevices) {
      if (signal?.aborted || state.inventorySelectionRevision !== selectionRevision) {
        throw new DOMException("Копирование TSV отменено", "AbortError");
      }
      ids.push(id);
      if (ids.length < 250) continue;
      const pageIds = ids.splice(0, ids.length);
      yield* yieldRows(pageIds);
    }
    if (ids.length) yield* yieldRows(ids.splice(0, ids.length));
  } finally {
    ids.length = 0;
  }
}

async function runDeviceContextAction(action, deviceId) {
  const device = state.contextDevice && state.contextDeviceKey === deviceId
    ? state.contextDevice
    : state.inventory.find((item) => item.id === deviceId);
  const contextRow = state.contextRow;
  const inventoryContext = state.contextIsInventory;
  hideDeviceContextMenu();
  if (action === "copy-mac") {
    if (!device?.mac) throw new Error("У выбранного устройства нет MAC-адреса");
    await copyText(device.mac);
  } else if (action === "copy-row") {
    if (!device) throw new Error("Устройство больше не найдено");
    await copyText(tableRowsTsv([device], inventoryContext ? inventoryOutputColumns() : contextTableColumns(contextRow), { includeHeaders: false }));
  } else if (action === "copy-selected") {
    if (!inventoryContext) throw new Error("Выбор нескольких строк доступен в таблице Inventory");
    await copySelectedInventory();
  } else if (action === "copy-page") {
    if (inventoryContext) await copyText(tableRowsTsv(state.inventory, inventoryOutputColumns()));
    else {
      const page = contextTablePage(contextRow);
      if (!page.rows.length) throw new Error("В этой таблице нет строк для копирования");
      await copyText(tableRowsTsv(page.rows, page.columns));
    }
  } else if (action === "copy-filtered") {
    if (!inventoryContext) throw new Error("Копирование полного результата поиска доступно в Inventory");
    await copyFilteredInventory();
    return;
  } else if (action === "history") {
    if (!normalizeMac(device?.mac)) throw new Error("У выбранного устройства нет MAC-адреса");
    await openMacHistory({ dialogMac: device.mac });
    return;
  } else if (action === "analytics") {
    await openDeviceAnalytics(device);
    return;
  }
  $("#deviceSelectionStatus").textContent = action === "copy-selected"
    ? `Скопировано строк: ${state.selectedDevices.size.toLocaleString("ru-RU")}`
    : action === "copy-page" ? `Скопирована видимая таблица: ${(inventoryContext ? state.inventory.length : contextTablePage(contextRow).rows.length).toLocaleString("ru-RU")} строк`
      : "Скопировано в буфер обмена";
}

async function openDeviceAnalytics(device) {
  if (!device) throw new Error("Устройство больше не найдено в Inventory");
  const requestId = ++state.deviceAnalyticsRequestId;
  const dialog = $("#detailsDialog");
  const title = `Аналитика устройства · ${device.mac || device.hostname || device.id}`;
  state.deviceAnalytics = null;
  showDialog(dialog, title, '<p class="empty">Загружаются появления и история устройства…</p>');
  const isCurrent = () => state.deviceAnalyticsRequestId === requestId
    && dialog.open
    && $("#detailsDialog [data-dialog-title]").textContent === title;
  const appearances = await collectDeviceAppearances(
    device,
    state.analyticsSnapshotScope.snapshots,
    (snapshotId, visit) => database.forEachSnapshotChunk(snapshotId, visit),
    {
      isCurrent,
      findSnapshotCandidates: (snapshotId, metadata, target) => database.findFinalAnalyticsIdentityCandidates(
        snapshotId,
        finalAnalyticsIndexSignature(metadata),
        FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
        target,
      ),
    },
  ).catch((error) => {
    if (!isCurrent()) return null;
    throw error;
  });
  if (!appearances || !isCurrent()) return;
  let historyPage = { rows: [], total: 0, hasMore: false, nextCursor: null };
  try {
    if (device.id) {
      historyPage = await database.historyPage(device.id, { limit: 100 });
      historyPage.rows = await state.snapshotTimeCache.resolve(historyPage.rows);
    }
  } catch (error) {
    if (!isCurrent()) return;
    throw error;
  }
  if (!isCurrent()) return;
  const events = historyPage.rows;
  state.deviceAnalytics = buildDeviceAnalytics(device, appearances, events, historyPage);
  $("#detailsDialog [data-dialog-content]").innerHTML = deviceAnalyticsContent(state.deviceAnalytics);
}

async function loadMoreDeviceHistory() {
  const current = state.deviceAnalytics;
  if (!current?.historyHasMore || !current.device.id || current.historyLoading) return;
  current.historyLoading = true;
  const button = $("#detailsDialog [data-dialog-content] [data-load-device-history]");
  const buttonLabel = button?.textContent || "Показать следующие 100 событий";
  if (button) {
    button.disabled = true;
    button.textContent = "Загрузка истории…";
  }
  try {
    const page = await database.historyPage(current.device.id, { cursor: current.historyCursor, limit: 100 });
    if (state.deviceAnalytics !== current) return;
    const added = await state.snapshotTimeCache.resolve(page.rows);
    if (state.deviceAnalytics !== current) return;
    const content = $("#detailsDialog [data-dialog-content]");
    const historyRows = content.querySelector("#deviceHistoryRows");
    const historyHeading = content.querySelector("#deviceHistoryHeading");
    if (!historyRows || !historyHeading) throw new Error("Не удалось продолжить показ истории устройства");
    current.historyShown = Number(current.historyShown ?? current.history.length) + added.length;
    current.history = added;
    current.historyTotal = Number(page.total ?? current.historyTotal);
    current.modifiedTotal = Number(page.modifiedTotal ?? current.modifiedTotal);
    current.historyHasMore = Boolean(page.hasMore);
    current.historyCursor = page.nextCursor || null;
    historyRows.insertAdjacentHTML("beforeend", deviceAnalyticsHtmlHistoryRows(added));
    historyHeading.textContent = `Изменения параметров (${current.historyTotal.toLocaleString("ru-RU")}) · показано ${current.historyShown.toLocaleString("ru-RU")}`;
    if (!current.historyHasMore) content.querySelector("[data-load-device-history]")?.remove();
  } finally {
    current.historyLoading = false;
    if (state.deviceAnalytics === current && current.historyHasMore && button) {
      button.disabled = false;
      button.textContent = buttonLabel;
    }
  }
}

async function deleteDeviceHistory() {
  const current = state.deviceAnalytics;
  if (!current?.device?.id || !current.historyTotal) return;
  const count = Number(current.historyTotal);
  if (!globalThis.confirm(`Удалить ${count.toLocaleString("ru-RU")} событий журнала этого устройства? Появления в снимок объединения, снимки снимок объединения и Inventory сохранятся.`)) return;
  const deleted = await database.deleteDeviceHistoryEvents(current.device.id);
  if (state.deviceAnalytics !== current) return;
  const page = await database.historyPage(current.device.id, { limit: 100 });
  if (state.deviceAnalytics !== current) return;
  const events = await state.snapshotTimeCache.resolve(page.rows);
  if (state.deviceAnalytics !== current) return;
  state.deviceAnalytics = buildDeviceAnalytics(current.device, current.appearances, events, page);
  state.macHistoryCache.clear();
  $("#detailsDialog [data-dialog-content]").innerHTML = `<p class="muted" role="status">Удалено событий журнала: ${deleted.toLocaleString("ru-RU")}. снимок объединения и Inventory сохранены.</p>${deviceAnalyticsContent(state.deviceAnalytics)}`;
}

async function exportDeviceAnalytics() {
  const payload = state.deviceAnalytics;
  if (!payload) throw new Error("Сначала откройте аналитику устройства");
  const safeMac = normalizeMac(payload.device.mac) || "device";
  const stream = readableTextStreamFromIterable(deviceAnalyticsHtmlChunks(
    payload,
    (deviceId, options) => database.historyPage(deviceId, options),
  ));
  await downloadReadableStream(`device-analytics-${safeMac.replaceAll(":", "")}.html`, stream, "text/html;charset=utf-8", "HTML аналитики устройства");
}

function exportDeviceAnalyticsTxt() {
  const payload = state.deviceAnalytics;
  if (!payload) throw new Error("Сначала откройте аналитику устройства");
  const safeMac = normalizeMac(payload.device.mac) || "device";
  const content = deviceAnalyticsTxt(payload);
  download(`device-analytics-${safeMac.replaceAll(":", "")}.txt`, new globalThis.Blob([content], { type: "text/plain;charset=utf-8" }), "text/plain;charset=utf-8");
}

async function* deviceAnalyticsHistoryRows(device) {
  let cursor = null;
  do {
    const page = await database.historyPage(device.id, { cursor, limit: 500 });
    for (const event of await state.snapshotTimeCache.resolve(page.rows)) yield event;
    if (!page.hasMore) break;
    cursor = page.nextCursor;
  } while (cursor);
}

async function exportDeviceAnalyticsXlsx() {
  const payload = state.deviceAnalytics;
  if (!payload) throw new Error("Сначала откройте аналитику устройства");
  const historyRows = payload.device.id ? deviceAnalyticsHistoryRows(payload.device) : (async function* emptyHistory() {})();
  const stream = createXlsxWorkbookStream(deviceAnalyticsXlsxSheets(payload, historyRows));
  const safeMac = normalizeMac(payload.device.mac) || "device";
  await downloadReadableStream(
    `device-analytics-${safeMac.replaceAll(":", "")}.xlsx`,
    stream,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Аналитика устройства",
  );
}

function renderMapping(role) {
  const table = state.sourceTables[role];
  const container = $(`#${role}Mapping`);
  if (!table) {
    container.innerHTML = "";
    return;
  }
  const report = detectMappingReport(table.headers, table.rows, role);
  const currentMapping = state.mappings[role] || {};
  const identityFields = role === "ddio" ? [] : ["id", "deviceId", "serial", "mac", "mac2"];
  const hasCurrentIdentity = identityFields.some((field) => Number.isInteger(currentMapping[field]));
  const hasCurrentDdIoPair = (Number.isInteger(currentMapping.reservationMac) && Number.isInteger(currentMapping.reservationIp))
    || (Number.isInteger(currentMapping.leaseMac) && Number.isInteger(currentMapping.leaseIp))
    || (Number.isInteger(currentMapping.mac) && Number.isInteger(currentMapping.ip))
    || (Number.isInteger(currentMapping.possibleIps) && ["mac", "reservationMac", "leaseMac"].some((field) => Number.isInteger(currentMapping[field])))
    || (Number.isInteger(currentMapping.deviceId) && ["reservationIp", "leaseIp", "ip", "possibleIps"].some((field) => Number.isInteger(currentMapping[field])));
  const identityNote = role === "ddio"
    ? hasCurrentDdIoPair ? "Сопоставлена пара MAC/IP, MAC и Possible IPs либо идентификатор и возможное IP из DDIO." : "Для продолжения выберите пару MAC/IP, MAC и Possible IPs либо Device ID и IP из DDIO."
    : hasCurrentIdentity ? "В сопоставлении выбран сильный идентификатор; проверьте колонки." : "Сильный идентификатор не выбран. Выберите ID, Device ID, серийный номер или MAC вручную.";
  const customColumns = state.inventoryColumnConfig.columns.filter(({ custom }) => custom);
  const mappingControl = (field, label) => `<label><span>${escapeHtml(label)}</span><select data-mapping-role="${role}" data-mapping-field="${field}"><option value="">Не использовать</option>${table.headers.map((header, index) => `<option value="${index}" ${Number(currentMapping[field]) === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}</select></label>`;
  container.innerHTML = `<p class="mapping-review">${escapeHtml(identityNote)} Автовыбор — подсказка: выбор в списках можно изменить. Ручной выбор запоминается для этой схемы заголовков.</p><button class="button secondary mapping-review-open" type="button" data-open-mapping-review="${role}">Проверить варианты колонок</button>${ROLE_FIELDS[role].map((field) => {
    const detail = report.details[field];
    const recommendedIndex = detail?.recommendedIndex;
    const suggestedHeader = Number.isInteger(recommendedIndex)
      ? text(table.headers[recommendedIndex]) || `Колонка ${recommendedIndex + 1}`
      : "нет уверенного совпадения";
    const recommendedCandidate = detail?.alternatives?.find((item) => item.index === recommendedIndex);
    const examples = recommendedCandidate?.examples?.length ? ` · примеры: ${recommendedCandidate.examples.map((item) => escapeHtml(item)).join(" / ")}` : "";
    const alternatives = detail?.alternatives?.filter((item) => item.index !== recommendedIndex).length
      ? ` · варианты: ${detail.alternatives.filter((item) => item.index !== recommendedIndex).map((item) => `${escapeHtml(item.header)} (${item.score})`).join(", ")}`
      : "";
    const warning = detail?.conflict ? " · есть конфликт кандидатов, проверьте вручную" : "";
    const reason = detail?.recommendedReason ? ` · причины: ${escapeHtml(detail.recommendedReason)}` : "";
    const helper = `Подсказка: ${escapeHtml(suggestedHeader)} · совпадение ${detail?.recommendedConfidence || 0}%${examples}${alternatives}${reason}${warning}`;
    return `<label><span>${escapeHtml(FIELD_LABELS[field])}</span><select data-mapping-role="${role}" data-mapping-field="${field}"><option value="">Не использовать</option>${table.headers.map((header, index) => `<option value="${index}" ${Number(state.mappings[role][field]) === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}</select><small class="mapping-hint">${helper}</small></label>`;
  }).join("")}${customColumns.map(({ key, label }) => mappingControl(key, label)).join("")}${isEngineerActive() ? `<div class="toolbar mapping-custom-field"><label>Новое пользовательское поле<input type="text" data-source-custom-label maxlength="60" autocomplete="off"></label><label>Колонка источника<select data-source-custom-column><option value="">Не указано</option>${table.headers.map((header, index) => `<option value="${index}">${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}</select></label><button class="button secondary" type="button" data-add-source-custom-field>Добавить поле</button></div>` : ""}`;
  const toggleExtras = (enabled) => {
    if (enabled) sourceExtraFields.add(role); else sourceExtraFields.delete(role);
    state.mappings[role] = allowedSourceMapping(role, state.mappings[role]);
    renderMapping(role);
    persistSourceMappingPreference(role).catch(showError);
  };
  if (role === "smartroom") collapseSourceMapping(container, "[data-mapping-field]", "mappingField", SMARTROOM_DEFAULT_FIELDS, "SmartRoom", sourceExtraFields.has(role), toggleExtras);
  if (role === "main") collapseSourceMapping(container, "[data-mapping-field]", "mappingField", MAIN_PRIMARY_FIELDS, "Main", sourceExtraFields.has(role), toggleExtras);
  container.querySelectorAll("[data-mapping-field]").forEach((select) => select.addEventListener("change", () => {
    const assigned = assignSourceMapping(state.mappings[role], select.dataset.mappingField, select.value);
    state.mappings[role] = assigned.mapping;
    renderMapping(role);
    if (assigned.replaced.length) { const notice = document.createElement("p"); notice.textContent = `Колонка переназначена из: ${assigned.replaced.map((field) => FIELD_LABELS[field] || field).join(", ")}`; container.prepend(notice); }
    persistSourceMappingPreference(role).catch(showError);
  }));
  container.querySelector("[data-open-mapping-review]").addEventListener("click", () => openMappingReview(role));
  container.querySelector("[data-add-source-custom-field]")?.addEventListener("click", async () => {
    try {
      if (role !== "ddio" && !sourceExtraFields.has(role)) throw new Error("Сначала включите галочку «Учитывать дополнительные поля»");
      const { config, mapping } = createCustomSourceFieldMapping(
        state.inventoryColumnConfig,
        state.mappings[role],
        container.querySelector("[data-source-custom-label]").value,
        container.querySelector("[data-source-custom-column]").value,
        table.headers.length,
      );
      await saveInventoryColumnConfig(config, { rerender: false });
      state.mappings[role] = mapping;
      renderMapping(role);
      await persistSourceMappingPreference(role);
    } catch (error) {
      showError(error);
    }
  });
}

async function persistSourceMappingPreference(role) {
  const table = state.sourceTables[role];
  if (!table || !["main", "smartroom", "ddio"].includes(role)) return;
  const preference = rememberSourceMapping(table.headers, state.mappings[role]);
  if (!preference) return;
  state.sourceMappingPreferences[role] = upsertSourceMappingPreference(state.sourceMappingPreferences[role], preference);
  await database.setSetting("sourceMappingPreferences", state.sourceMappingPreferences);
}

function openMappingReview(role) {
  const isSingle = role === "single";
  const table = isSingle ? state.singleFile.table : state.sourceTables[role];
  if (!table) return;
  const dialog = $("#mappingReviewDialog");
  const report = detectMappingReport(table.headers, table.rows, role);
  let draft = isSingle ? { ...state.singleFile.mapping } : allowedSourceMapping(role, state.mappings[role]);
  const fields = isSingle ? SINGLE_FILE_FIELDS : !sourceExtraFields.has(role) && role !== "ddio" ? role === "main" ? MAIN_PRIMARY_FIELDS : SMARTROOM_DEFAULT_FIELDS : ROLE_FIELDS[role];
  const supportsCustomFields = !isSingle && ["main", "smartroom", "ddio"].includes(role);
  const roleLabel = isSingle ? "Анализ одного файла" : { main: "Основной файл", smartroom: "SmartRoom", ddio: "DDIO" }[role];
  const sourceFile = isSingle ? state.singleFile.file : state.sourceFiles[role];
  const summary = $("#mappingReviewSummary");
  const content = $("#mappingReviewContent");
  const validation = $("#mappingReviewValidation");
  const apply = $("#mappingReviewApply");
  const render = () => {
    const customColumns = supportsCustomFields ? state.inventoryColumnConfig.columns.filter(({ custom }) => custom) : [];
    const mappingFields = [...fields, ...customColumns.map(({ key }) => key)];
    const conflicts = fields.filter((field) => report.details[field]?.conflict).length;
    summary.textContent = `${roleLabel} · ${sourceFile?.name || "файл"} · ${table.rowCount === null ? "потоковая обработка" : `${table.rowCount.toLocaleString("ru-RU")} строк`}. Проверка использует только локальный ограниченный образец.`
      + (conflicts ? ` Кандидатов для ручной проверки: ${conflicts}.` : " Явных конфликтов кандидатов нет.");
    content.innerHTML = `<div class="table-scroll"><table class="data-table mapping-review-table"><thead><tr><th>Поле</th><th>Рекомендация</th><th>Выбранная колонка</th><th>Примеры значений</th></tr></thead><tbody>${mappingFields.map((field) => {
      const customColumn = customColumns.find(({ key }) => key === field);
      const label = customColumn?.label || FIELD_LABELS[field] || field;
      const detail = report.details[field];
      const recommendedIndex = detail?.recommendedIndex;
      const recommended = customColumn ? "Выбирается вручную для пользовательского поля" : Number.isInteger(recommendedIndex)
        ? `${excelColumnLabel(recommendedIndex)} · ${text(table.headers[recommendedIndex]) || `Колонка ${recommendedIndex + 1}`} · ${detail.recommendedConfidence}%${detail.selectedIndex === recommendedIndex ? " · выбрано автоматически" : " · кандидат, не назначен"}`
        : "Нет уверенной рекомендации";
      const alternatives = detail?.alternatives?.filter((item) => item.index !== recommendedIndex).length
        ? ` · другие варианты: ${detail.alternatives.filter((item) => item.index !== recommendedIndex).map((item) => `${excelColumnLabel(item.index)} ${text(item.header)} (${item.score})`).join(", ")}`
        : "";
      const recommendedCandidate = detail?.alternatives?.find((item) => item.index === recommendedIndex);
      const examples = (recommendedCandidate?.examples || detail?.examples || []).slice(0, 3).map((value) => escapeHtml(value)).join(" · ") || "—";
      const conflict = detail?.conflict ? "<strong class=\"mapping-conflict\">Проверьте совпадающие варианты</strong>" : "";
      const reason = detail?.recommendedReason ? `<small class="mapping-reason">Причина: ${escapeHtml(detail.recommendedReason)}</small>` : "";
      const options = table.headers.map((header, index) => `<option value="${index}" ${Number(draft[field]) === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("");
      return `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(recommended)}${escapeHtml(alternatives)}${reason}${conflict}</td><td><select data-review-field="${field}" aria-label="Колонка для поля ${escapeHtml(label)}"><option value="">Не использовать</option>${options}</select></td><td>${examples}</td></tr>`;
    }).join("")}</tbody></table></div>${supportsCustomFields && isEngineerActive() ? `<div class="toolbar mapping-custom-field"><label>Новое пользовательское поле<input id="mappingReviewCustomLabel" maxlength="60" autocomplete="off"></label><button class="button secondary" type="button" data-mapping-add-custom>Добавить поле</button></div>` : ""}`;
    content.querySelectorAll("[data-review-field]").forEach((select) => select.addEventListener("change", () => {
      const field = select.dataset.reviewField;
      if (select.value === "") delete draft[field];
      else draft[field] = Number(select.value);
      updateValidation();
    }));
    content.querySelector("[data-mapping-add-custom]")?.addEventListener("click", () => {
      const input = content.querySelector("#mappingReviewCustomLabel");
      try {
        const config = addCustomInventoryColumn(state.inventoryColumnConfig, input.value);
        config.columns.at(-1).visible = false;
        saveInventoryColumnConfig(config, { rerender: false }).then(() => {
          input.value = "";
          render();
        }).catch(showError);
      } catch (error) { showError(error); }
    });
    updateValidation();
  };
  const updateValidation = () => {
    const problems = isSingle
      ? [
        ...(["id", "deviceId", "serial", "mac", "mac2"].some((field) => Number.isInteger(draft[field])) ? [] : ["Выберите внутренний ID, Device ID, серийный номер или MAC"]),
        ...(new Set(Object.values(draft).filter(Number.isInteger)).size === Object.values(draft).filter(Number.isInteger).length ? [] : ["Одна колонка не может быть назначена нескольким полям"]),
      ]
      : batchMappingProblems(role, draft, { rowCount: table.rowCount, file: sourceFile || { name: roleLabel } });
    validation.textContent = problems.length ? problems.join(" · ") : "Сопоставление корректно и готово к применению.";
    validation.classList.toggle("error", problems.length > 0);
    validation.classList.toggle("success", problems.length === 0);
    apply.disabled = problems.length > 0;
  };
  $("#mappingReviewRecommendations").onclick = () => {
    const customMappings = Object.fromEntries(Object.entries(draft).filter(([field]) => /^custom_[0-9a-f-]{36}$/i.test(field)));
    const recommendations = isSingle ? mappingRecommendationsWithoutReservedColumns(report, Object.values(customMappings)) : effectiveMergeMapping(role, mappingRecommendationsWithoutReservedColumns(report, Object.values(customMappings)));
    draft = { ...recommendations, ...customMappings };
    render();
  };
  $("#mappingReviewClear").onclick = () => {
    draft = {};
    render();
  };
  $("#mappingReviewForm").onsubmit = (event) => {
    event.preventDefault();
    const problems = isSingle
      ? [
        ...(["id", "deviceId", "serial", "mac", "mac2"].some((field) => Number.isInteger(draft[field])) ? [] : ["Выберите внутренний ID, Device ID, серийный номер или MAC"]),
        ...(new Set(Object.values(draft).filter(Number.isInteger)).size === Object.values(draft).filter(Number.isInteger).length ? [] : ["Одна колонка не может быть назначена нескольким полям"]),
      ]
      : batchMappingProblems(role, draft, { rowCount: table.rowCount, file: sourceFile || { name: roleLabel } });
    if (problems.length) { updateValidation(); return; }
    if (isSingle) {
      state.singleFileController?.abort();
      state.singleFileController = null;
      state.singleFileRevision += 1;
      state.singleFile.mapping = { ...draft };
      state.singleFile.mappingReviewed = true;
      state.singleFile.result = null;
      $("#exportSingleCsvButton").disabled = true;
      renderSingleMapping();
    } else {
      state.mappings[role] = allowedSourceMapping(role, draft);
      renderMapping(role);
      persistSourceMappingPreference(role).catch(showError);
    }
    dialog.close();
  };
  render();
  if (!dialog.open) dialog.showModal();
  content.querySelector("select")?.focus();
}

document.querySelectorAll("[data-mapping-review-close]").forEach((button) => button.addEventListener("click", () => {
  const dialog = $("#mappingReviewDialog");
  if (dialog.open) dialog.close();
}));

function renderSingleMapping() {
  const { table, mapping } = state.singleFile;
  const host = $("#singleMapping");
  if (!table) { host.innerHTML = ""; return; }
  const conflictReport = detectMappingReport(table.headers, table.rows, "single");
  const hasConflicts = hasSingleFileMappingConflicts(conflictReport);
  const reviewRequired = hasConflicts && !state.singleFile.mappingReviewed;
  const hasStrongIdentity = ["id", "deviceId", "serial", "mac", "mac2"].some((field) => Number.isInteger(mapping[field]));
  const conflictCount = SINGLE_FILE_FIELDS.filter((field) => conflictReport.details[field]?.conflict).length;
  const status = hasConflicts
    ? `Автоподбор нашёл неоднозначные варианты в ${conflictCount} полях.${reviewRequired ? " Перед анализом откройте проверку вариантов и примените сопоставление." : " Варианты проверены."}`
    : `${hasStrongIdentity ? "Выбрано поле сильной идентичности." : "Для анализа выберите внутренний ID, Device ID, серийный номер или MAC."} Рекомендации основаны на локальном ограниченном образце.`;
  host.innerHTML = `<p class="mapping-review">${escapeHtml(status)}</p><button class="button secondary mapping-review-open" type="button" data-open-single-mapping-review>Проверить варианты колонок</button>${SINGLE_FILE_FIELDS.map((field) => `<label><span>${escapeHtml(FIELD_LABELS[field] || field)}</span><select data-single-mapping-field="${field}"><option value="">Не использовать</option>${table.headers.map((header, index) => `<option value="${index}" ${Number(mapping[field]) === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}</select></label>`).join("")}`;
  $("#runSingleAnalysisButton").disabled = !state.singleFile.file || reviewRequired;
  host.querySelector("[data-open-single-mapping-review]").addEventListener("click", () => openMappingReview("single"));
  host.querySelectorAll("[data-single-mapping-field]").forEach((select) => select.addEventListener("change", () => {
    state.singleFileController?.abort();
    state.singleFileController = null;
    state.singleFileRevision += 1;
    $("#runSingleAnalysisButton").disabled = !state.singleFile.file;
    const field = select.dataset.singleMappingField;
    if (select.value === "") delete state.singleFile.mapping[field];
    else state.singleFile.mapping[field] = Number(select.value);
    state.singleFile.mappingReviewed = false;
    state.singleFile.result = null;
    $("#exportSingleCsvButton").disabled = true;
    $("#exportSingleJsonButton").disabled = true;
    $("#singleAnalysisResult").classList.add("empty");
    $("#singleAnalysisResult").textContent = "Сопоставление изменено. Запустите анализ повторно.";
    renderSingleMapping();
  }));
}

async function handleSingleFile(file, requestedSheet = "") {
  if (!file) return;
  state.singleFileController?.abort();
  const revision = ++state.singleFileRevision;
  const controller = new AbortController();
  state.singleFileController = controller;
  state.singleFile = { file: null, table: null, mapping: {}, mappingReviewed: false, result: null };
  $("#singleFileStatus").textContent = `Чтение ${file.name}…`;
  $("#singleMapping").innerHTML = "";
  $("#singleSheetPicker").hidden = true;
  $("#runSingleAnalysisButton").disabled = true;
  $("#exportSingleCsvButton").disabled = true;
  $("#exportSingleJsonButton").disabled = true;
  $("#singleAnalysisResult").classList.add("empty");
  $("#singleAnalysisResult").textContent = "Загружается новый файл…";
  clearError();
  progress(5, `Чтение ${file.name}`, "Анализ одного файла");
  let sheets;
  let sheetName;
  let table;
  try {
    if (supportsBoundedTableRows(file)) {
      table = await readTablePreview(file, { maxRows: 100, sheetName: requestedSheet, signal: controller.signal });
      sheets = Array.isArray(table.sheets) ? table.sheets : [];
      sheetName = table.sheet || (requestedSheet && sheets.includes(requestedSheet) ? requestedSheet : "");
    } else {
      sheets = await listXlsxSheets(file, { signal: controller.signal });
      if (revision !== state.singleFileRevision || controller.signal.aborted) return;
      sheetName = requestedSheet && sheets.includes(requestedSheet) ? requestedSheet : sheets[0] || "";
      table = await readTable(file, { sheetName });
    }
    if (revision !== state.singleFileRevision || controller.signal.aborted) return;
  } catch (error) {
    if (revision !== state.singleFileRevision || (controller.signal.aborted && error?.name === "AbortError")) return;
    throw error;
  } finally {
    if (state.singleFileController === controller) state.singleFileController = null;
  }
  state.singleFile = { file, table, mapping: detectSingleFileMapping(table.headers, table.rows), mappingReviewed: false, result: null, sheets, sheetName };
  const sheetPicker = $("#singleSheetPicker");
  sheetPicker.hidden = sheets.length < 2;
  $("#singleSheetSelect").innerHTML = sheets.map((name) => `<option value="${escapeHtml(name)}" ${name === sheetName ? "selected" : ""}>${escapeHtml(name)}</option>`).join("");
  const rowSummary = table.preview ? `предпросмотр ${table.rows.length.toLocaleString("ru-RU")} строк; полный файл анализируется пакетами` : `${table.rowCount.toLocaleString("ru-RU")} строк`;
  $("#singleFileStatus").textContent = `${file.name}${sheetName ? ` · ${sheetName}` : ""} · ${rowSummary}`;
  $("#runSingleAnalysisButton").disabled = false;
  $("#exportSingleCsvButton").disabled = true;
  $("#exportSingleJsonButton").disabled = true;
  $("#singleAnalysisResult").classList.add("empty");
  $("#singleAnalysisResult").textContent = "Проверьте колонки и запустите анализ.";
  renderSingleMapping();
  finishProgress("Файл прочитан");
}

async function exportSingleAnalysisCsv() {
  const result = state.singleFile.result;
  if (!result) throw new Error("Сначала запустите анализ");
  const filename = "single-file-analysis.csv";
  const mime = "text/csv;charset=utf-8";
  let pickerPromise;
  if (typeof globalThis.showSaveFilePicker === "function") pickerPromise = globalThis.showSaveFilePicker({
    suggestedName: filename,
    types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
  });
  const chunks = result.singleAnalysisId
    ? singleFileDevicesCsvBatchChunks(database.singleAnalysisDeviceChunks(result.singleAnalysisId))
    : singleFileDevicesCsvChunks(result.devices);
  if (pickerPromise) {
    const handle = await pickerPromise;
    await writeReadableStreamToWritable(
      readableTextStreamFromIterable(chunks),
      await handle.createWritable(),
    );
    return;
  }
  const stream = readableTextStreamFromIterable(chunks);
  const blob = await new globalThis.Response(stream, { headers: { "Content-Type": mime } }).blob();
  download(filename, blob, mime);
}

async function* singleAnalysisDevices(analysisId) {
  for await (const batch of database.singleAnalysisDeviceChunks(analysisId)) {
    for (const device of batch) yield singleFileDeviceJson(device);
  }
}

function* currentSingleAnalysisDevices(result) {
  for (const device of result?.devices || []) yield singleFileDeviceJson(device);
}

function singleAnalysisJsonPayload(result) {
  const devices = result?.singleAnalysisId ? singleAnalysisDevices(result.singleAnalysisId) : currentSingleAnalysisDevices(result);
  return {
    ...result,
    preview: Array.isArray(result?.preview) ? result.preview.map(singleFileDeviceJson) : result?.preview,
    devices: streamJsonArray(devices),
  };
}

function renderSingleAnalysis(result) {
  Promise.resolve().then(() => renderSingleAnalysisDevices(result, 1)).catch(showError);
  const { summary } = result;
  const counts = [
    ["Строк", summary.rows], ["Уникальных устройств", summary.valid], ["Уникальных MAC", summary.uniqueMacs],
    ["Ошибки идентификации", summary.invalid], ["Некорректные MAC", summary.invalidMacs || 0], ["Неоднозначные строки", summary.ambiguous], ["Конфликты идентификаторов", summary.identityConflicts || 0], ["Объединено повторов", summary.duplicateRows],
    ["С производителем", summary.withManufacturer], ["С моделью", summary.withModel], ["С помещением", summary.withRoom], ["С адресом", summary.withAddress],
  ];
  const ranking = (title, rows) => `<section><h3>${title}</h3>${rows.length ? `<ol>${rows.map((item) => `<li>${escapeHtml(item.label)} — ${item.value.toLocaleString("ru-RU")}</li>`).join("")}</ol>` : '<p class="muted">Нет данных</p>'}</section>`;
  const columns = [["mac", "MAC"], ["manufacturer", "Производитель"], ["model", "Модель"], ["ip", "IP"], ["switchIp", "IP коммутатора"], ["room", "Помещение"], ["address", "Адрес"], ["sourceRows", "Строки"]];
  const shown = result.preview.map((device) => ({ ...device, address: device.address || device.physicalAddress || "", sourceRows: formatSingleFileSourceRows(device) }));
  const invalid = result.invalidPreview;
  const invalidMacs = result.invalidMacPreview || [];
  const ambiguous = result.ambiguousPreview;
  const identityConflicts = result.identityConflictPreview || [];
  const ambiguousHtml = ambiguous.length
    ? `<h3>Неоднозначные строки · показаны первые ${ambiguous.length} из ${summary.ambiguous}</h3><ul>${ambiguous.map((item) => {
      return `<li><strong>Строка ${item.row}</strong><p class="muted">Соответствие не выбрано. Сравните исходные данные с кандидатами.</p>${identityCandidateComparisonMarkup(item.device, item.candidates, { incomingLabel: "Строка файла" }) || "Кандидаты не найдены"}</li>`;
    }).join("")}</ul>`
    : '<p class="muted">Неоднозначных соответствий нет.</p>';
  const identityConflictHtml = identityConflicts.length
    ? `<h3>Конфликты сильных идентификаторов · показаны первые ${identityConflicts.length} из ${summary.identityConflicts}</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>Строка</th><th>Выбранный идентификатор</th><th>Конфликтующее соответствие</th></tr></thead><tbody>${identityConflicts.map((item) => `<tr><td>${item.row}</td><td>${escapeHtml(item.selected)}</td><td>${escapeHtml(item.alternative)}</td></tr>`).join("")}</tbody></table></div>`
    : '<p class="muted">Конфликтующих соответствий нет.</p>';
  $("#singleAnalysisResult").classList.remove("empty");
  $("#singleAnalysisResult").innerHTML = `<div class="kpi-grid">${counts.map(([label, value]) => `<article class="kpi"><span>${label}</span><strong>${Number(value).toLocaleString("ru-RU")}</strong></article>`).join("")}</div><div class="analytics-grid">${ranking("Производители", summary.manufacturers)}${ranking("Модели", summary.models)}${ranking("Помещения", summary.rooms)}</div><h3>Распознанные устройства · показаны первые ${shown.length} из ${summary.valid}</h3>${shown.length ? `<div class="table-scroll"><table class="data-table"><thead><tr>${columns.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${shown.map((device) => `<tr>${columns.map(([field]) => `<td>${escapeHtml(Array.isArray(device[field]) ? device[field].join(", ") : device[field] || "—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : '<p class="empty">Устройства с сильным идентификатором не найдены.</p>'}<h3>Строки без сильного идентификатора · показаны первые ${invalid.length} из ${summary.invalid}</h3>${invalid.length ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Строка</th><th>Исходный MAC</th><th>Причина</th><th>Рекомендация</th><th>Данные</th></tr></thead><tbody>${invalid.map((item) => `<tr><td>${item.row}</td><td>${escapeHtml(item.rawMac || "—")}</td><td>${escapeHtml(item.reason)}</td><td>${escapeHtml(item.recommendation)}</td><td>${escapeHtml(item.values.join(" · "))}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Ошибок идентификации нет.</p>'}${invalidMacs.length ? `<h3>Некорректные MAC · первые ${invalidMacs.length} из ${summary.invalidMacs}</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>Строка</th><th>Исходное значение</th><th>Причина</th><th>Рекомендация</th></tr></thead><tbody>${invalidMacs.map((item) => `<tr><td>${item.row}</td><td>${escapeHtml(item.value)}</td><td>${escapeHtml(item.reason)}</td><td>${escapeHtml(item.recommendation)}</td></tr>`).join("")}</tbody></table></div>` : ""}${ambiguousHtml}${identityConflictHtml}`;
}

async function renderSingleAnalysisDevices(result, requestedPage = 1) {
  const hostRoot = $("#singleAnalysisResult");
  if (!hostRoot || !result) return;
  const heading = [...hostRoot.querySelectorAll("h3")].find((item) => item.textContent.startsWith("Распознанные устройства"));
  if (!heading) return;
  const oldContent = heading.nextElementSibling;
  const host = document.createElement("div");
  host.id = "singleAnalysisDevicesPage";
  if (oldContent) oldContent.replaceWith(host);
  else heading.after(host);
  const request = ++state.singleAnalysisDevicePageRequest;
  const pageSize = state.singleAnalysisDevicePageSize;
  let page;
  if (result.singleAnalysisId) {
    page = await database.singleAnalysisDevicesPage(result.singleAnalysisId, { offset: (requestedPage - 1) * pageSize, limit: pageSize });
  } else {
    const devices = Array.isArray(result.devices) ? result.devices : [];
    const pageCount = Math.max(1, Math.ceil(devices.length / pageSize));
    const pageNumber = Math.min(pageCount, Math.max(1, Math.floor(Number(requestedPage) || 1)));
    const offset = (pageNumber - 1) * pageSize;
    page = { rows: devices.slice(offset, offset + pageSize), total: result.summary.valid, offset, limit: pageSize, page: pageNumber, pageCount, hasPrevious: pageNumber > 1, hasNext: pageNumber < pageCount };
  }
  if (request !== state.singleAnalysisDevicePageRequest || !host.isConnected) return;
  state.singleAnalysisDevicePage = page.page;
  heading.textContent = `Распознанные устройства · показано ${Math.min(page.offset + page.rows.length, page.total).toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")}`;
  const columns = [["mac", "MAC"], ["manufacturer", "Производитель"], ["model", "Модель"], ["ip", "IP"], ["switchIp", "IP коммутатора"], ["room", "Помещение"], ["address", "Адрес"], ["sourceRows", "Строки"]];
  const rows = page.rows.map((device) => ({ ...device, address: device.address || device.physicalAddress || "", sourceRows: formatSingleFileSourceRows(device) }));
  const pager = page.pageCount > 1
    ? `<div class="action-row"><span class="muted">Страница ${page.page.toLocaleString("ru-RU")} из ${page.pageCount.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-single-analysis-device-page="${page.page - 1}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-single-analysis-device-page="${page.page + 1}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : "";
  host.innerHTML = rows.length
    ? `<div class="table-scroll"><table class="data-table"><thead><tr>${columns.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${rows.map((device) => `<tr>${columns.map(([field]) => `<td>${escapeHtml(Array.isArray(device[field]) ? device[field].join(", ") : device[field] || "—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${pager}`
    : '<p class="empty">Устройства с сильным идентификатором не найдены.</p>';
  host.querySelectorAll("[data-single-analysis-device-page]").forEach((button) => button.addEventListener("click", () => {
    renderSingleAnalysisDevices(result, Number(button.dataset.singleAnalysisDevicePage)).catch(showError);
  }));
}

async function renderSingleAnalysisHistory() {
  const history = state.singleAnalysisHistory;
  const result = await database.listSingleAnalyses({ query: history.query, page: history.page, limit: 25 });
  history.result = result;
  history.page = result.page;
  $("#singleAnalysisHistoryRows").innerHTML = result.rows.length
    ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Время</th><th>Файл</th><th>Устройств</th><th>Ошибок</th><th>Действия</th></tr></thead><tbody>${result.rows.map((item) => `<tr><td>${escapeHtml(new Date(item.processedAt).toLocaleString("ru-RU"))}</td><td>${escapeHtml(item.filename)}${item.sheetName ? `<br><span class="muted">${escapeHtml(item.sheetName)}</span>` : ""}</td><td>${Number(item.deviceCount).toLocaleString("ru-RU")}</td><td>${Number(item.diagnosticCounts.invalid + item.diagnosticCounts.invalidMacs + item.diagnosticCounts.ambiguous + item.diagnosticCounts.identityConflicts).toLocaleString("ru-RU")}</td><td><button class="button secondary" type="button" data-single-analysis-open="${escapeHtml(item.id)}">Открыть</button> <button class="button secondary" type="button" data-single-analysis-delete="${escapeHtml(item.id)}">Удалить</button></td></tr>`).join("")}</tbody></table></div>`
    : '<p class="empty">Сохранённых анализов не найдено.</p>';
  $("#singleAnalysisHistoryPageLabel").textContent = `${result.total.toLocaleString("ru-RU")} результатов · страница ${result.page} из ${result.pageCount}`;
  $("#previousSingleAnalysisHistoryPage").disabled = !result.hasPrevious;
  $("#nextSingleAnalysisHistoryPage").disabled = !result.hasNext;
}

async function openSingleAnalysisHistory(id) {
  const saved = await database.loadSingleAnalysis(id, { previewOnly: true });
  if (!saved) throw new Error("Сохранённый анализ больше не найден");
  state.singleFile = { file: null, table: null, mapping: saved.mapping, result: saved.result, sheets: [], sheetName: saved.sheetName };
  $("#singleFileStatus").textContent = `${saved.filename}${saved.sheetName ? ` · ${saved.sheetName}` : ""} · сохранён ${new Date(saved.processedAt).toLocaleString("ru-RU")}`;
  $("#singleSheetPicker").hidden = true;
  $("#singleMapping").replaceChildren();
  $("#runSingleAnalysisButton").disabled = true;
  $("#exportSingleCsvButton").disabled = false;
  $("#exportSingleJsonButton").disabled = false;
  $("#singleAnalysisPersistenceStatus").textContent = "Открыт ранее сохранённый локальный анализ. Его можно просмотреть и экспортировать.";
  renderSingleAnalysis(saved.result);
}

async function deleteSingleAnalysisHistory(id) {
  if (!globalThis.confirm("Удалить сохранённый анализ и все его блоки данных?")) return;
  await database.deleteSingleAnalysis(id);
  await renderSingleAnalysisHistory();
}

async function enrichStandaloneDevices(devices, signal, { progressStart = 55, progressEnd = 90, readOnly = false } = {}) {
  const activeSnapshotId = await database.getSetting("activeSnapshotId", "");
  const vendorDetectorSettings = normalizeVendorDetectorSettings(await database.getSetting("vendorDetectorSettings", DEFAULT_VENDOR_DETECTOR_SETTINGS));
  const historyEnrichmentSettings = normalizeHistoryEnrichmentSettings(await database.getSetting(
    "historyEnrichmentSettings", await database.getSetting("legacyAppSetting:historyEnrichment", DEFAULT_HISTORY_ENRICHMENT_SETTINGS),
  ));
  const ipEnrichmentSettings = normalizeIpEnrichmentSettings(await database.getSetting("ipEnrichmentSettings", DEFAULT_IP_ENRICHMENT_SETTINGS));
  const ipAddressMappings = ipEnrichmentSettings.enabled ? await database.ipAddressMappings() : [];
  const enrichmentFieldSettings = normalizeEnrichmentFieldSettings(await database.getSetting("enrichmentFieldSettings", DEFAULT_ENRICHMENT_FIELD_SETTINGS));
  const comparisonSettings = normalizeComparisonSettings(await database.getSetting("comparisonSettings", DEFAULT_COMPARISON_SETTINGS));
  const bundledOuiIndex = await loadBundledIeeeIndex();
  const result = await enrich({
    mainDevices: devices,
    ...(activeSnapshotId ? { loadPreviousIdentityIndex: (currentDevices) => database.buildPreviousFinalIdentityIndex(activeSnapshotId, currentDevices, "", { readOnly }) } : {}),
    loadOuiIndex: async (macs) => vendorDetectorSettings.enabled && vendorDetectorSettings.useOui3
      ? createOuiIndexOverlay(bundledOuiIndex, await database.ouiRulesForMacs(macs))
      : new Map(),
    loadKnownModels: (macs) => database.knownModelsForMacs(macs),
    loadMac5Models: (macs) => database.mac5ModelsForMacs(macs),
    loadLegacyVendorModelSuggestions: (macs) => database.legacyVendorModelSuggestionsForMacs(macs, {
      useMac5Match: historyEnrichmentSettings.useMac5Match,
      useOuiMatch: historyEnrichmentSettings.useOuiMatch,
    }),
    loadHistoricalAddressIndex: async (ips) => {
      const accumulator = createHistoricalAddressAccumulator();
      await database.forEachSwitchAddressEvidenceForIps(ips, (record) => accumulator.add(record));
      return accumulator.finish();
    },
    retainHistoricalAddressIndex: false,
    loadHistoricalRoomIndex: (ids, options) => loadHistoricalRoomIndexFromDatabase(database, ids, options),
    loadImportedSmartroomRoomIndex: (ids, options) => loadImportedRoomIndexFromDatabase(database, ids, options),
    ipAddressMappings,
    ipEnrichmentSettings: readOnly ? { ...ipEnrichmentSettings, overwrite: false } : ipEnrichmentSettings,
    vendorDetectorSettings,
    historyEnrichmentSettings: readOnly ? { ...historyEnrichmentSettings, priorityHistory: false } : historyEnrichmentSettings,
    enrichmentFieldSettings,
    comparisonSettings,
    restrictInferredAddresses: Boolean(await database.getSetting("switchAddressResetAt", 0)),
    signal,
    onProgress: readOnly ? undefined : (value, stage) => progress(progressStart + value * (progressEnd - progressStart) / 100, stage, "Обогащение одного файла"),
  });
  return result;
}

let filePreview = null;
const FILE_PREVIEW_COLUMNS = [
  ["mac", "MAC"], ["deviceId", "Device ID"], ["serial", "Серийный номер"], ["hostname", "Hostname"],
  ["manufacturer", "Производитель"], ["model", "Модель"], ["ip", "IP устройства"],
  ["switchIp", "IP коммутатора"], ["switchPort", "Порт"], ["room", "Помещение"],
];

function resetFilePreview() {
  const old = filePreview;
  filePreview = null;
  old?.controller.abort();
  old?.iterator?.return().catch(() => {});
  for (const id of ["filePreviewStatus", "filePreviewResults", "filePreviewMapping"]) $(`#${id}`).replaceChildren();
  for (const id of ["filePreviewSheetLabel", "filePreviewMappingDetails"]) $(`#${id}`).hidden = true;
  for (const id of ["filePreviewRun", "filePreviewNext", "filePreviewExportXlsx"]) $(`#${id}`).disabled = true;
}

async function prepareFilePreview(file, requestedSheet = "") {
  resetFilePreview();
  if (!file) return;
  const request = { file, controller: new AbortController(), iterator: null, offset: 0 };
  filePreview = request;
  $("#filePreviewStatus").textContent = "Распознаю колонки…";
  const preview = await readTablePreview(file, { maxRows: 50, sheetName: requestedSheet, signal: request.controller.signal });
  if (filePreview !== request) return;
  request.sheetName = preview.sheet || requestedSheet;
  request.headers = preview.headers;
  const sheets = preview.sheets || [];
  const mapping = detectSingleFileMapping(preview.headers, preview.rows);
  $("#filePreviewSheetLabel").hidden = sheets.length < 2;
  $("#filePreviewSheet").innerHTML = sheets.map((sheet) => `<option ${sheet === request.sheetName ? "selected" : ""}>${escapeHtml(sheet)}</option>`).join("");
  $("#filePreviewMappingDetails").hidden = false;
  $("#filePreviewMapping").innerHTML = SINGLE_FILE_FIELDS.map((field) => `<label>${escapeHtml(FIELD_LABELS[field] || field)}<select data-preview-field="${field}"><option value="">Не использовать</option>${preview.headers.map((header, index) => `<option value="${index}" ${mapping[field] === index ? "selected" : ""}>${escapeHtml(header || `Колонка ${index + 1}`)}</option>`).join("")}</select></label>`).join("");
  $("#filePreviewMappingDetails").open = hasSingleFileMappingConflicts(detectMappingReport(preview.headers, preview.rows, "single"));
  $("#filePreviewRun").disabled = false;
  $("#filePreviewExportXlsx").disabled = false;
  $("#filePreviewStatus").textContent = `${file.name} · проверьте сопоставление и запустите проверку.`;
}

function selectedFilePreviewMapping() {
  const mapping = Object.fromEntries([...$("#filePreviewMapping").querySelectorAll("[data-preview-field]")]
    .filter((select) => select.value !== "").map((select) => [select.dataset.previewField, Number(select.value)]));
  if (!["id", "deviceId", "serial", "mac", "mac2"].some((field) => Number.isInteger(mapping[field]))) {
    throw new Error("Выберите колонку MAC, внутреннего ID, Device ID или серийного номера.");
  }
  if (new Set(Object.values(mapping)).size !== Object.keys(mapping).length) throw new Error("Одна колонка не может быть назначена нескольким полям.");
  return mapping;
}

async function enrichFilePreviewRows(rows, mapping, signal) {
  const devices = rows.map((row) => mapRow(row, mapping, "Проверяемый файл"));
  const lookups = devices.map(filePreviewLookupDevice);
  const catalog = await database.inventoryCandidatesForDevices(lookups.filter(Boolean), { includeExactAliases: true });
  const matches = devices.map((device, index) => fillFromPreviewCatalog(device, catalog.get(lookups[index]?.id)?.records));
  const eligible = matches.filter((item, index) => lookups[index] && item.match !== "review").map((item) => item.device);
  if (eligible.length) await enrichStandaloneDevices(eligible, signal, { readOnly: true });
  return matches;
}

function filePreviewMatchLabel(match) {
  return match === "found" ? "Найдено" : match === "review" ? "Неоднозначно" : "Не найдено";
}

async function exportFilePreviewXlsx() {
  const request = filePreview;
  if (!request) return;
  const mapping = selectedFilePreviewMapping();
  const button = $("#filePreviewExportXlsx");
  button.disabled = true;
  try {
    const sheets = [{
      name: "Обогащённый файл",
      headings: [...request.headers, ...FILE_PREVIEW_COLUMNS.map(([, label]) => `Результат · ${label}`), "Результат · Полный адрес", "Совпадение в каталоге"],
      rows: (async function* () {
        const signal = request.controller.signal;
        const source = readTableRowBatches(request.file, { sheetName: request.sheetName, batchSize: 100, signal });
        for await (const rows of source) {
          const matches = await enrichFilePreviewRows(rows, mapping, signal);
          for (const [index, { device, match }] of matches.entries()) {
            yield [...request.headers.map((_, column) => rows[index][column] ?? ""),
              ...FILE_PREVIEW_COLUMNS.map(([field]) => device[field] || ""), fullRoomAddress(device), filePreviewMatchLabel(match)];
          }
        }
      })(),
    }];
    await downloadReadableStream("enriched-file.xlsx", createXlsxWorkbookStream(sheets),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Обогащённый файл Excel");
  } finally {
    if (filePreview === request) button.disabled = false;
  }
}

async function loadFilePreviewPage(restart = false) {
  const request = filePreview;
  if (!request || request.loading) return;
  if (restart) {
    const mapping = selectedFilePreviewMapping();
    await request.iterator?.return();
    if (filePreview !== request) return;
    request.iterator = readTableRowBatches(request.file, { sheetName: request.sheetName, batchSize: 100, signal: request.controller.signal });
    request.mapping = mapping;
    request.offset = 0;
  }
  request.loading = true;
  $("#filePreviewRun").disabled = $("#filePreviewNext").disabled = true;
  const status = $("#filePreviewStatus");
  status.textContent = "Читаю строки и ищу локальные совпадения…";
  try {
    const { value: rows, done } = await request.iterator.next();
    if (filePreview !== request) return;
    if (done) {
      status.textContent = `Файл прочитан. Проверено строк: ${request.offset.toLocaleString("ru-RU")}.`;
      return;
    }
    const matches = await enrichFilePreviewRows(rows, request.mapping, request.controller.signal);
    if (filePreview !== request) return;
    $("#filePreviewResults").innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr><th>Строка</th>${FILE_PREVIEW_COLUMNS.map(([, label]) => `<th>${label}</th>`).join("")}<th>Полный адрес</th><th>Совпадение в каталоге</th></tr></thead><tbody>${matches.map(({ device, match }, index) => `<tr><td>${request.offset + index + 2}</td>${FILE_PREVIEW_COLUMNS.map(([field]) => `<td title="${escapeHtml(device.fieldSources?.[field] || "")}">${escapeHtml(device[field] || "—")}</td>`).join("")}<td>${escapeHtml(fullRoomAddress(device))}</td><td>${filePreviewMatchLabel(match)}</td></tr>`).join("")}</tbody></table></div>`;
    status.textContent = `Строки ${request.offset + 2}–${request.offset + rows.length + 1}. Данные в базу не записаны.`;
    request.offset += rows.length;
    $("#filePreviewNext").disabled = false;
  } finally {
    request.loading = false;
    if (filePreview === request) $("#filePreviewRun").disabled = false;
  }
}

async function runSingleFileAnalysis() {
  clearError();
  const { table, file, mapping } = state.singleFile;
  if (!table || !file) throw new Error("Сначала выберите файл");
  const report = detectMappingReport(table.headers, table.rows, "single");
  if (hasSingleFileMappingConflicts(report) && !state.singleFile.mappingReviewed) {
    renderSingleMapping();
    throw new Error("Сначала проверьте неоднозначные варианты колонок и примените сопоставление");
  }
  const startedAt = performance.now();
  const revision = state.singleFileRevision;
  const controller = new AbortController();
  state.singleFileController?.abort();
  state.singleFileController = controller;
  $("#runSingleAnalysisButton").disabled = true;
  try {
    await runSingleFileAnalysisTask({ table, file, mapping, startedAt, revision, controller });
  } catch (error) {
    if (controller.signal.aborted && error?.name === "AbortError") {
      if (revision === state.singleFileRevision) finishProgress("Анализ отменён");
      return;
    }
    throw error;
  } finally {
    if (state.singleFileController === controller) state.singleFileController = null;
    if (revision === state.singleFileRevision) $("#runSingleAnalysisButton").disabled = !state.singleFile.file;
  }
}

async function runSingleFileAnalysisTask({ table, file, mapping, startedAt, revision, controller }) {
  progress(1, `Подготовка ${file.name}`, "Анализ одного файла");
  assertSourceFileCapacity(file);
  assertBrowserHeapCapacity(estimateSha256WorkingSetBytes([file]) * 2);
  const sourceDigest = await sha256File(file, {
    signal: controller.signal,
    onProgress: ({ bytesRead, totalBytes }) => progress(totalBytes ? bytesRead / totalBytes * 4 : 4, `Проверка исходного файла: ${bytesRead.toLocaleString("ru-RU")} / ${totalBytes.toLocaleString("ru-RU")} байт`, "Анализ одного файла"),
  });
  let result;
  let stagedDeviceStore = null;
  if (table.preview && supportsBoundedTableRows(file)) {
    const stageId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
    stagedDeviceStore = createSingleAnalysisDeviceStageStore(stageId);
    try {
      result = await analyzeSingleFileBatchesIntoStore(table.headers, readTableRowBatches(file, {
        sheetName: state.singleFile.sheetName,
        batchSize: 500,
        signal: controller.signal,
      }), {
        mapping,
        source: file.name,
        deviceStore: stagedDeviceStore,
        signal: controller.signal,
        onProgress: ({ rowsRead }) => {
          if (revision !== state.singleFileRevision) return;
          progress(Math.min(40, 2 + rowsRead / 1_000), `Обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Анализ одного файла");
        },
      });
      if (revision !== state.singleFileRevision) {
        await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
        return;
      }
      if (stagedDeviceStore.count) {
        const enriched = await enrichStandaloneDevices(stagedDeviceStore, controller.signal, { progressStart: 40, progressEnd: 58 });
        if (revision !== state.singleFileRevision) {
          await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
          return;
        }
        if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
        result.enrichmentDiagnostics = enriched.diagnostics;
        result.devices = await stagedDeviceStore.readPage(0, 20);
      } else result.enrichmentDiagnostics = { counts: {} };
      result.summary = await completeSingleFileStageSummary(stagedDeviceStore, result.summary, {
        signal: controller.signal,
        onProgress: (done) => progress(58 + done / Math.max(1, stagedDeviceStore.count) * 8, `Сводка: ${done.toLocaleString("ru-RU")} / ${stagedDeviceStore.count.toLocaleString("ru-RU")} устройств`, "Анализ одного файла"),
      });
    } catch (error) {
      await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
      throw error;
    }
    if (!stagedDeviceStore?.count) await database.clearAnalyticsAggregateQuery(stageId);
  } else if ((Array.isArray(table.rows) && table.rows.length) || table.rowsConsumed) {
    const stageId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
    stagedDeviceStore = createSingleAnalysisDeviceStageStore(stageId);
    try {
      const batches = !table.rowsConsumed && table.rows.length
        ? consumeStoredTableRows(table, { batchSize: 500 })
        : readTableRowBatches(file, { sheetName: state.singleFile.sheetName, batchSize: 500, signal: controller.signal });
      result = await analyzeSingleFileBatchesIntoStore(table.headers, batches, {
        mapping, source: file.name, deviceStore: stagedDeviceStore, signal: controller.signal,
        onProgress: ({ rowsRead }) => {
          if (revision === state.singleFileRevision) progress(Math.min(30, 2 + rowsRead / 1_000), `Обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Анализ одного файла");
        },
      });
      if (revision !== state.singleFileRevision) {
        await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
        return;
      }
      if (stagedDeviceStore.count) {
        const enriched = await enrichStandaloneDevices(stagedDeviceStore, controller.signal, { progressStart: 30, progressEnd: 68 });
        if (revision !== state.singleFileRevision) {
          await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
          return;
        }
        if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
        result.enrichmentDiagnostics = enriched.diagnostics;
        result.devices = await stagedDeviceStore.readPage(0, 20);
      } else result.enrichmentDiagnostics = { counts: {} };
      result.summary = await completeSingleFileStageSummary(stagedDeviceStore, result.summary, {
        signal: controller.signal,
        onProgress: (done) => progress(68 + done / Math.max(1, stagedDeviceStore.count) * 7, `Сводка: ${done.toLocaleString("ru-RU")} / ${stagedDeviceStore.count.toLocaleString("ru-RU")} устройств`, "Анализ одного файла"),
      });
    } catch (error) {
      await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
      throw error;
    }
    if (!stagedDeviceStore.count) await database.clearAnalyticsAggregateQuery(stageId);
  } else {
    result = analyzeSingleFile(table, { mapping, source: file.name });
    if (revision !== state.singleFileRevision) return;
    if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
    if (result.devices.length) {
      progress(30, "Проверка и обогащение устройств", "Анализ одного файла");
      const enriched = await enrichStandaloneDevices(result.devices, controller.signal, { progressStart: 30, progressEnd: 75 });
      if (revision !== state.singleFileRevision) return;
      if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
      result.devices = enriched.devices;
      result.enrichmentDiagnostics = enriched.diagnostics;
      Object.assign(result.summary, countSingleFileDeviceFields(result.devices));
    }
  }
  result.preview = result.devices.slice(0, 20).map((device) => ({ ...device, sourceRows: formatSingleFileSourceRows(device) }));
  state.singleFileController = null;
  state.singleFile.result = result;
  const processedAt = new Date().toISOString();
  renderSingleAnalysis(result);
  $("#exportSingleCsvButton").disabled = Boolean(stagedDeviceStore?.count);
  $("#exportSingleJsonButton").disabled = Boolean(stagedDeviceStore?.count);
  $("#runSingleAnalysisButton").disabled = false;
  $("#singleAnalysisPersistenceStatus").textContent = "Сохраняю результат в локальную историю анализов…";
  let stagedHistoryPlanId = "";
  let savedAnalysisRecord = null;
  let savedFinalSnapshot = null;
  try {
    const observationDate = fileObservationDate(file, table.workbookCreatedAt, table.workbookModifiedAt);
    const createdAt = observationDate.date || processedAt;
    const sourceKey = buildSourceKey({
      strategy: "NO_EXPANSION",
      files: { main: file },
      mappings: { main: mapping, smartroom: {}, ddio: {} },
      sourceDigests: { main: sourceDigest },
    });
    const stagedComparison = stagedDeviceStore?.count
      ? await prepareStagedInventoryComparison(stagedDeviceStore, createdAt, {
        signal: controller.signal,
        onProgress: (done) => progress(66 + done / Math.max(1, stagedDeviceStore.count) * 8, `Сравнение с Inventory: ${done.toLocaleString("ru-RU")} / ${stagedDeviceStore.count.toLocaleString("ru-RU")} устройств`, "Анализ одного файла"),
      }) : null;
    stagedHistoryPlanId = stagedComparison?.historyPlanId || "";
    if (stagedComparison) {
      result.devices = await stagedDeviceStore.readPage(0, 20);
      result.preview = result.devices.map((device) => ({ ...device, sourceRows: formatSingleFileSourceRows(device) }));
      state.singleFile.result = result;
      renderSingleAnalysis(result);
    }
    const comparison = stagedComparison ? null : await compareInventoryObservationFromDatabase(result.devices, createdAt);
    const savedAnalysis = await database.saveSingleAnalysis({ filename: file.name, sheetName: state.singleFile.sheetName, result, deviceStore: stagedDeviceStore?.count ? stagedDeviceStore : null, processedAt,
      onProgress: ({ completed, total, phase }) => progress(75 + (total ? completed / total : phase === "complete" ? 1 : 0) * 7, `Сохранение анализа: ${(completed || 0).toLocaleString("ru-RU")} / ${(total || 0).toLocaleString("ru-RU")} устройств`, "Анализ одного файла"),
    });
    savedAnalysisRecord = savedAnalysis;
    const previewDevices = result.devices.slice(0, 20);
    result.singleAnalysisId = savedAnalysis.id;
    result.devices = previewDevices;
    state.singleFile.result = result;
    $("#exportSingleCsvButton").disabled = false;
    $("#exportSingleJsonButton").disabled = false;
    let finalSnapshot;
    try {
      finalSnapshot = await database.saveFinal({
        name: `Single file: ${file.name}`,
        snapshotType: SINGLE_ANALYSIS_SNAPSHOT_TYPE,
        sourceKey,
        createdAt,
        processingTimeMs: Math.max(0, Math.round(performance.now() - startedAt)),
        ...(stagedDeviceStore?.count ? {
          stagedDeviceQueryId: stagedDeviceStore.queryId,
          stagedDeviceCount: stagedDeviceStore.count,
          historyPlanId: stagedComparison.historyPlanId,
          historyPlanEventCount: stagedComparison.historyPlanEventCount,
        } : { devices: result.devices, comparison }),
        diagnostics: {
          ...result.enrichmentDiagnostics,
          singleFile: result.diagnostics,
          ...(stagedComparison ? { historyComparison: stagedComparison.historyComparison } : {}),
        },
        sourceFiles: [{ role: "main", name: file.name, size: file.size, lastModified: file.lastModified || 0, date: fileObservationDate(file, table.workbookCreatedAt, table.workbookModifiedAt) }],
        originalFiles: [{ role: "main", file }],
        activate: false,
        updateInventory: true,
        consumeDevices: true,
        onProgress: ({ phase, completedDevices = 0, totalDevices = 0, completed = 0, total = 0 }) => {
          if (phase === "history") progress(82 + (total ? completed / total : 1) * 4, `История: ${completed.toLocaleString("ru-RU")} / ${total.toLocaleString("ru-RU")} событий`, "Анализ одного файла");
          else if (phase === "chunk" || phase === "complete") progress(86 + (totalDevices ? completedDevices / totalDevices : 1) * 13, `Сохранение снимок объединения: ${completedDevices.toLocaleString("ru-RU")} / ${totalDevices.toLocaleString("ru-RU")} устройств`, "Анализ одного файла");
        },
      });
    } finally {
      if (stagedComparison?.historyPlanId) await database.clearAnalyticsAggregateQuery(stagedComparison.historyPlanId).catch(() => {});
    }
    savedFinalSnapshot = finalSnapshot;
    result.finalSnapshotId = finalSnapshot.id;
    result.singleAnalysisId = savedAnalysis.id;
    result.devices = previewDevices;
    $("#exportSingleCsvButton").disabled = false;
    $("#exportSingleJsonButton").disabled = false;
    if (stagedDeviceStore?.count) await database.clearAnalyticsAggregateQuery(stagedDeviceStore.queryId);
    await database.attachSingleAnalysisSnapshot(savedAnalysis.id, finalSnapshot.id);
    state.singleFile.result = result;
    renderSingleAnalysis(result);
    $("#singleAnalysisPersistenceStatus").textContent = `Снимок одиночного анализа сохранён в локальную историю: ${finalSnapshot.name}${finalSnapshot.reused ? " · набор уже был сохранён" : ""}.`;
    sendAnalysisNotification("Анализ одного файла завершён", `Обработано устройств: ${finalSnapshot.deviceCount.toLocaleString("ru-RU")}.`, { snapshotId: finalSnapshot.id, fileName: file.name, deviceCount: finalSnapshot.deviceCount, processingTimeMs: Math.max(0, Math.round(performance.now() - startedAt)) });
    state.analytics = null;
    await refreshDatabaseState();
    if (!$("#singleAnalysisHistory").hidden) {
      state.singleAnalysisHistory.page = 1;
      await renderSingleAnalysisHistory();
    }
  } catch (error) {
    if (stagedHistoryPlanId) await database.clearAnalyticsAggregateQuery(stagedHistoryPlanId).catch(() => {});
    if (stagedDeviceStore?.count) await database.clearAnalyticsAggregateQuery(stagedDeviceStore.queryId).catch(() => {});
    if (savedAnalysisRecord) {
      result.singleAnalysisId = savedAnalysisRecord.id;
      state.singleFile.result = result;
      renderSingleAnalysis(result);
      $("#exportSingleCsvButton").disabled = false;
      $("#exportSingleJsonButton").disabled = false;
      const context = savedFinalSnapshot
        ? `снимок объединения сохранён, но завершающий шаг не выполнен: ${error.message}`
        : `Снимок снимок объединения не сохранён: ${error.message}`;
      $("#singleAnalysisPersistenceStatus").textContent = `Полный результат анализа сохранён в истории и доступен для экспорта. ${context}`;
    } else {
      $("#singleAnalysisPersistenceStatus").textContent = `Результат показан, но не сохранён в истории: ${error.message}`;
    }
  }
  finishProgress("Анализ завершён");
}

function renderFileCompareMapping(position) {
  const table = state.fileCompare.tables[position];
  const mapping = state.fileCompare.mappings[position];
  const host = $(`#compareFile${position}Mapping`);
  if (!table) { host.innerHTML = ""; return; }
  host.innerHTML = SINGLE_FILE_FIELDS.map((field) => `<label><span>${escapeHtml(FIELD_LABELS[field] || field)}</span><select data-compare-position="${position}" data-compare-field="${field}"><option value="">Не использовать</option>${table.headers.map((header, index) => `<option value="${index}" ${Number(mapping[field]) === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}</select></label>`).join("");
  host.querySelectorAll("[data-compare-field]").forEach((select) => select.addEventListener("change", () => {
    state.fileCompare.controller?.abort();
    state.fileCompare.controller = null;
    state.fileCompare.revision += 1;
    clearFileCompareResult().catch(showError);
    $("#runFileCompareButton").disabled = !state.fileCompare.tables.every(Boolean);
    const field = select.dataset.compareField;
    if (select.value === "") delete state.fileCompare.mappings[position][field];
    else state.fileCompare.mappings[position][field] = Number(select.value);
    state.fileCompare.result = null;
    state.fileCompare.page = 1;
    state.fileCompare.ambiguousPage = 1;
    $("#exportFileCompareCsvButton").disabled = true;
    $("#exportFileCompareJsonButton").disabled = true;
    $("#exportFileCompareXlsxButton").disabled = true;
    $("#exportFileCompareTxtButton").disabled = true;
    $("#fileCompareResult").classList.add("empty");
    $("#fileCompareResult").textContent = "Сопоставление изменено. Запустите сравнение повторно.";
  }));
}

async function handleCompareFile(position, file) {
  if (!file) return;
  state.fileCompare.controller?.abort();
  const revision = ++state.fileCompare.revision;
  const controller = new AbortController();
  state.fileCompare.controller = controller;
  clearError();
  state.fileCompare.files[position] = null;
  state.fileCompare.tables[position] = null;
  state.fileCompare.mappings[position] = null;
  $(`#compareFile${position}Status`).textContent = `Чтение ${file.name}…`;
  $(`#compareFile${position}Mapping`).innerHTML = "";
  $(`#compareFile${position}Mapping`).dataset.ready = "false";
  $("#runFileCompareButton").disabled = true;
  $("#exportFileCompareCsvButton").disabled = true;
  $("#exportFileCompareJsonButton").disabled = true;
  $("#exportFileCompareXlsxButton").disabled = true;
  $("#exportFileCompareTxtButton").disabled = true;
  $("#fileCompareResult").classList.add("empty");
  $("#fileCompareResult").textContent = "Загружается новый файл…";
  let table;
  try {
    await clearFileCompareResult();
    if (revision !== state.fileCompare.revision || controller.signal.aborted) return;
    progress(4, `Чтение ${file.name}`, "Сравнение двух файлов");
    table = supportsBoundedTableRows(file)
      ? await readTablePreview(file, { maxRows: 100, signal: controller.signal })
      : await readTable(file);
    if (revision !== state.fileCompare.revision || controller.signal.aborted) return;
  } catch (error) {
    if (revision !== state.fileCompare.revision || (controller.signal.aborted && error?.name === "AbortError")) return;
    throw error;
  } finally {
    if (state.fileCompare.controller === controller) state.fileCompare.controller = null;
  }
  state.fileCompare.files[position] = file;
  state.fileCompare.tables[position] = table;
  state.fileCompare.mappings[position] = detectSingleFileMapping(table.headers, table.rows);
  state.fileCompare.result = null;
  state.fileCompare.page = 1;
  state.fileCompare.ambiguousPage = 1;
  const rowSummary = table.preview ? `предпросмотр ${table.rows.length.toLocaleString("ru-RU")} строк; полный файл обрабатывается пакетами` : `${table.rowCount.toLocaleString("ru-RU")} строк`;
  $(`#compareFile${position}Status`).textContent = `${file.name} · ${rowSummary}`;
  $(`#compareFile${position}Mapping`).dataset.ready = "true";
  renderFileCompareMapping(position);
  $("#runFileCompareButton").disabled = !state.fileCompare.tables.every(Boolean);
  $("#exportFileCompareCsvButton").disabled = true;
  $("#exportFileCompareJsonButton").disabled = true;
  $("#exportFileCompareXlsxButton").disabled = true;
  $("#exportFileCompareTxtButton").disabled = true;
  $("#fileCompareResult").classList.add("empty");
  $("#fileCompareResult").textContent = "Проверьте оба сопоставления колонок и запустите сравнение.";
  finishProgress("Файл прочитан");
}

async function analyzeFileCompareInputIntoStage(position, { controller, stageStart = 0 } = {}) {
  const { files, tables, mappings } = state.fileCompare;
  const file = files[position];
  const table = tables[position];
  if (!file || !table) throw new Error("Выберите оба файла для сравнения");
  const stageId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
  const deviceStore = createSingleAnalysisDeviceStageStore(stageId);
  try {
    const batches = table.preview || table.rowsConsumed || !Array.isArray(table.rows)
      ? readTableRowBatches(file, {
        sheetName: table.sheet || "",
        batchSize: 500,
        signal: controller?.signal,
      })
      : consumeStoredTableRows(table, { batchSize: 500 });
    const result = await analyzeSingleFileBatchesIntoStore(table.headers, batches, {
      mapping: mappings[position], source: file.name, deviceStore, signal: controller?.signal,
      retainSourceRows: false, retainDiagnosticSamples: false, compactDevices: true,
      onProgress: ({ rowsRead }) => progress(Math.min(stageStart + 44, stageStart + rowsRead / 1_000),
        `${file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Сравнение двух файлов"),
    });
    return {
      fileName: file.name,
      summary: result.summary,
      devices: result.devices,
      diagnostics: result.diagnostics,
      deviceStore,
      stageId,
    };
  } catch (error) {
    await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
    throw error;
  }
}

async function clearFileCompareResult() {
  const result = state.fileCompare.result;
  state.fileCompare.result = null;
  result?.comparisonPlan?.clear?.();
  await result?.cleanup?.();
}

async function runFileCompare() {
  clearError();
  const { tables } = state.fileCompare;
  if (!tables.every(Boolean)) throw new Error("Выберите оба файла для сравнения");
  assertFilePairCapacity(state.fileCompare.files);
  const revision = state.fileCompare.revision;
  const controller = new AbortController();
  state.fileCompare.controller?.abort();
  state.fileCompare.controller = controller;
  $("#runFileCompareButton").disabled = true;
  const staged = [];
  let comparisonPlan = null;
  let retained = false;
  try {
    await clearFileCompareResult();
    const before = await analyzeFileCompareInputIntoStage(0, { controller, stageStart: 2 });
    staged.push(before);
    if (revision !== state.fileCompare.revision) return;
    if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
    const after = await analyzeFileCompareInputIntoStage(1, { controller, stageStart: 50 });
    staged.push(after);
    if (revision !== state.fileCompare.revision) return;
    if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
    comparisonPlan = await createStagedMultiFileComparisonPlan(before.deviceStore, after.deviceStore, new Date().toISOString(), { all: true }, { signal: controller.signal });
    if (revision !== state.fileCompare.revision) return;
    const analysis = {
      before, after, comparison: comparisonPlan, comparisonPlan,
      cleanup: async () => Promise.all(staged.map(({ stageId }) => database.clearAnalyticsAggregateQuery(stageId).catch(() => {}))),
    };
    state.fileCompare.result = analysis;
    retained = true;
    state.fileCompare.page = 1;
    state.fileCompare.ambiguousPage = 1;
    await renderFileCompareResult(analysis);
    $("#exportFileCompareCsvButton").disabled = false;
    $("#exportFileCompareJsonButton").disabled = false;
    $("#exportFileCompareXlsxButton").disabled = false;
    $("#exportFileCompareTxtButton").disabled = false;
    finishProgress("Сравнение завершено");
  } catch (error) {
    if (controller.signal.aborted && error?.name === "AbortError") {
      if (revision === state.fileCompare.revision) finishProgress("Сравнение отменено");
      return;
    }
    throw error;
  } finally {
    if (!retained) {
      comparisonPlan?.clear?.();
      await Promise.all(staged.map(({ stageId }) => database.clearAnalyticsAggregateQuery(stageId).catch(() => {})));
    }
    if (state.fileCompare.controller === controller) state.fileCompare.controller = null;
    if (revision === state.fileCompare.revision) $("#runFileCompareButton").disabled = !state.fileCompare.tables.every(Boolean);
  }
}

const FILE_COMPARE_PAGE_SIZES = [25, 50, 100, 250, 500, 1_000];

function fileComparisonPageControls(section, page, total, pageSize) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = Math.min(page * pageSize, total);
  if (pages < 2) return `<p class="muted">Показано ${start}–${end} из ${total.toLocaleString("ru-RU")}</p>`;
  return `<div class="button-row"><button class="button secondary" type="button" data-file-comparison-page="${section}" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Назад</button><span class="muted">Показано ${start.toLocaleString("ru-RU")}–${end.toLocaleString("ru-RU")} из ${total.toLocaleString("ru-RU")} · страница ${page} из ${pages}</span><button class="button secondary" type="button" data-file-comparison-page="${section}" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Дальше</button></div>`;
}

function requireFileComparisonPlan(analysis) {
  if (typeof analysis?.comparisonPlan?.eventsPage !== "function") throw new Error("План сравнения недоступен. Выполните сравнение файлов повторно");
  return analysis.comparisonPlan;
}

async function renderFileCompareResult(analysis) {
  const { before, after, comparison: result } = analysis;
  const files = state.fileCompare.files;
  const summary = [["Добавлено", result.addedCount ?? result.added.length], ["Отсутствует", result.absentCount ?? result.absent.length], ["Изменено", result.modifiedDeviceCount ?? result.modified.length], ["Без изменений", result.unchangedCount ?? result.unchanged.length], ["Неоднозначно", result.ambiguousCount ?? result.ambiguous.length]];
  const columns = fileComparisonColumns(state.ouiFormats);
  const pageSize = FILE_COMPARE_PAGE_SIZES.includes(state.fileCompare.pageSize) ? state.fileCompare.pageSize : 100;
  state.fileCompare.pageSize = pageSize;
  const pageRequests = [
    { key: "changed", statuses: ["Добавлено", "Отсутствует", "Изменено"], offset: (state.fileCompare.page - 1) * pageSize, limit: pageSize },
    { key: "ambiguous", statuses: ["Неоднозначно"], offset: (state.fileCompare.ambiguousPage - 1) * pageSize, limit: pageSize },
  ];
  const pages = await fileComparisonRowsPagesFromPlan(requireFileComparisonPlan(analysis), pageRequests, { ouiFormats: state.ouiFormats });
  if (state.fileCompare.result !== analysis) return;
  const changedPage = pages.changed;
  const pageSizeOptions = FILE_COMPARE_PAGE_SIZES.map((size) => `<option value="${size}" ${pageSize === size ? "selected" : ""}>${size.toLocaleString("ru-RU")}</option>`).join("");
  const pageSizeControl = `<label class="file-comparison-page-size">Строк на странице<select data-file-comparison-page-size>${pageSizeOptions}</select></label>`;
  const tableHtml = changedPage.total ? `<div class="table-scroll"><table class="data-table"><thead><tr>${columns.map(({ label }) => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${changedPage.rows.map((row) => `<tr>${columns.map(({ key }) => `<td>${escapeHtml(row[key] || "—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${fileComparisonPageControls("changed", state.fileCompare.page, changedPage.total, pageSize)}` : '<p class="muted">Подтверждённых изменений нет.</p>';
  const ambiguousPage = pages.ambiguous;
  const ambiguousHtml = ambiguousPage.total ? `<h3>Неоднозначные соответствия</h3><ul>${ambiguousPage.rows.map((row) => `<li>${escapeHtml(row.mac || row.deviceId || row.serial || "Устройство")}: кандидаты ${escapeHtml(row.changes)}</li>`).join("")}</ul>${fileComparisonPageControls("ambiguous", state.fileCompare.ambiguousPage, ambiguousPage.total, pageSize)}` : "";
  $("#fileCompareResult").classList.remove("empty");
  $("#fileCompareResult").innerHTML = `<p class="muted">${escapeHtml(files[0].name)} → ${escapeHtml(files[1].name)} · ${before.summary.valid} → ${after.summary.valid} уникальных устройств</p><div class="kpi-grid">${summary.map(([label, value]) => `<article class="kpi"><span>${label}</span><strong>${Number(value).toLocaleString("ru-RU")}</strong></article>`).join("")}</div>${pageSizeControl}${tableHtml}${ambiguousHtml}`;
}

async function* fileComparisonXlsxRows(analysis) {
  const rows = fileComparisonExportRowsFromPlan(requireFileComparisonPlan(analysis), state.ouiFormats);
  for await (const row of rows) yield fileComparisonColumns(state.ouiFormats).map(({ key }) => row[key]);
}

async function* fileComparisonTxtChunks(analysis) {
  const columns = fileComparisonColumns(state.ouiFormats);
  yield `\uFEFF${columns.map(({ label }) => tsvQuote(label)).join("\t")}`;
  const rows = fileComparisonExportRowsFromPlan(requireFileComparisonPlan(analysis), state.ouiFormats);
  for await (const row of rows) {
    yield `\r\n${columns.map(({ key }) => tsvQuote(row[key])).join("\t")}`;
  }
}

function streamFromAsyncIterable(iterable) {
  return readableTextStreamFromIterable(iterable);
}

function renderMultiMappings() {
  const host = $("#multiCompareMappings");
  const files = state.multiCompare.files;
  host.innerHTML = files.map((entry, index) => `<details class="panel" ${index === 0 ? "open" : ""}><summary>${escapeHtml(entry.file.name)} · ${entry.preview.rowCount === null ? "предпросмотр" : `${entry.preview.rowCount} строк`}</summary><button class="button secondary" type="button" data-remove-multi-file="${index}">Удалить файл</button><div class="mapping-grid">${SINGLE_FILE_FIELDS.map((field) => `<label><span>${escapeHtml(FIELD_LABELS[field] || field)}</span><select data-multi-position="${index}" data-multi-field="${field}"><option value="">Не использовать</option>${entry.preview.headers.map((header, column) => `<option value="${column}" ${Number(entry.mapping[field]) === column ? "selected" : ""}>${escapeHtml(header || `Колонка ${column + 1}`)}</option>`).join("")}</select></label>`).join("")}</div></details>`).join("");
  host.querySelectorAll("[data-multi-field]").forEach((select) => select.addEventListener("change", () => {
    const entry = files[Number(select.dataset.multiPosition)];
    const field = select.dataset.multiField;
    if (select.value === "") delete entry.mapping[field];
    else entry.mapping[field] = Number(select.value);
    state.multiCompare.currentResult = null;
    state.multiCompare.page = 1;
    $("#multiCompareResult").classList.add("empty");
    $("#multiCompareResult").textContent = "Сопоставление изменено. Рассчитайте выбранную пару повторно.";
  }));
  host.querySelectorAll("[data-remove-multi-file]").forEach((button) => button.addEventListener("click", () => {
    files.splice(Number(button.dataset.removeMultiFile), 1);
    state.multiCompare.pairs = files.length >= 2 ? pairwiseComparisonPairs(files.length) : [];
    state.multiCompare.currentResult = null;
    state.multiCompare.page = 1;
    renderMultiCompareState();
  }));
}

function renderMultiCompareState() {
  const { files, pairs } = state.multiCompare;
  renderMultiMappings();
  $("#multiCompareStatus").textContent = files.length
    ? `${files.length} файлов · ${pairs.length} направленных пар · сопоставление колонок задаётся отдельно для каждого файла`
    : "Файлы не выбраны.";
  const select = $("#multiComparePairSelect");
  const previous = select.value;
  select.innerHTML = pairs.map((pair) => `<option value="${escapeHtml(pair.id)}">${escapeHtml(files[pair.first].file.name)} ↔ ${escapeHtml(files[pair.second].file.name)}</option>`).join("");
  if (pairs.some((pair) => pair.id === previous)) select.value = previous;
  select.disabled = pairs.length === 0;
  $("#runMultiCompareButton").disabled = pairs.length === 0;
  $("#exportAllMultiCompareButton").disabled = pairs.length === 0;
  $("#exportAllMultiCompareCsvButton").disabled = pairs.length === 0;
  if (!pairs.length) {
    $("#multiCompareResult").classList.add("empty");
    $("#multiCompareResult").textContent = "Выберите не менее двух файлов.";
  }
}

async function handleMultiCompareFiles(fileList) {
  if (!fileList?.length) return;
  clearError();
  const current = state.multiCompare.files;
  const knownFileObjects = new Set(current.map(({ file }) => file));
  const additions = [...fileList].filter((file) => !knownFileObjects.has(file));
  if (current.length + additions.length > 10) throw new Error("Можно добавить не более 10 файлов");
  const prepared = [];
  for (let index = 0; index < additions.length; index += 1) {
    const file = additions[index];
    if (!supportsBoundedTableRows(file)) throw new Error(`Формат ${file.name} не поддерживается. Выберите CSV, TSV, TXT, JSON, XLSX, XLSM или XLS.`);
    progress((index + 1) / additions.length * 35, `Предпросмотр ${file.name}`, "Сравнение нескольких файлов");
    const preview = await readTablePreview(file, { maxRows: 100 });
    prepared.push({ file, preview, mapping: detectSingleFileMapping(preview.headers, preview.rows) });
  }
  await clearCurrentMultiCompareResult();
  state.multiCompare.files.push(...prepared);
  state.multiCompare.pairs = state.multiCompare.files.length >= 2 ? pairwiseComparisonPairs(state.multiCompare.files.length) : [];
  state.multiCompare.currentResult = null;
  state.multiCompare.page = 1;
  renderMultiCompareState();
  finishProgress("Предпросмотр файлов готов");
}

async function loadMultiComparePair(pair, { signal } = {}) {
  const files = [state.multiCompare.files[pair.first], state.multiCompare.files[pair.second]];
  const cache = await stageMultiCompareFiles(files, { signal });
  try {
    if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
    const result = await cache.loadPair({ first: 0, second: 1 });
    result.pair.first = pair.first;
    result.pair.second = pair.second;
    result.cleanup = cache.clear;
    return result;
  } catch (error) {
    await cache.clear();
    throw error;
  }
}

async function clearCurrentMultiCompareResult() {
  const result = state.multiCompare.currentResult;
  state.multiCompare.currentResult = null;
  result?.comparisonPlan?.clear?.();
  await result?.cleanup?.();
}

async function stageMultiCompareFiles(files, { signal } = {}) {
  const staged = [];
  const plans = new Set();
  const clear = async () => {
    for (const plan of plans) plan.clear?.();
    plans.clear();
    return Promise.all(staged.map(({ stageId }) => database.clearAnalyticsAggregateQuery(stageId).catch(() => {})));
  };
  try {
    for (let index = 0; index < files.length; index += 1) {
      if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
      const entry = files[index];
      const stageId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
      const deviceStore = createSingleAnalysisDeviceStageStore(stageId);
      staged.push({ stageId, deviceStore, summary: null, source: entry.file.name });
      const analysisOptions = {
        mapping: entry.mapping,
        source: entry.file.name,
        retainSourceRows: false,
        retainDiagnosticSamples: false,
        compactDevices: true,
      };
      if (!supportsBoundedTableRows(entry.file)) throw new Error(`Формат ${entry.file.name} нельзя безопасно сравнить пакетами`);
      const preview = entry.preview?.preview
        ? entry.preview
        : await readTablePreview(entry.file, { maxRows: 100 });
      const analysis = await analyzeSingleFileBatchesIntoStore(preview.headers, readTableRowBatches(entry.file, {
        batchSize: 500,
        signal,
        onProgress: ({ rowsRead }) => progress(2 + (index + Math.min(1, rowsRead / 100_000)) / files.length * 18,
          `${entry.file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Подготовка сравнения"),
      }), { ...analysisOptions, deviceStore, signal });
      staged[index] = { stageId, deviceStore, summary: analysis.summary, source: entry.file.name };
      progress(2 + (index + 1) / files.length * 18, `Подготовлен файл ${index + 1} из ${files.length}: ${entry.file.name}`, "Подготовка сравнения");
    }
    return {
      staged,
      async loadPair(pair) {
        if (signal?.aborted) throw new DOMException("Операция отменена", "AbortError");
        const first = staged[pair.first];
        const second = staged[pair.second];
        if (!first || !second) throw new Error("Пара сравнения ссылается на отсутствующий временный файл");
        const before = { summary: first.summary };
        const after = { summary: second.summary };
        const comparisonPlan = await createStagedMultiFileComparisonPlan(first.deviceStore, second.deviceStore, new Date().toISOString(), {
          mac: $("#multiFieldMac").checked,
          oui: $("#multiFieldOui").checked,
          vendor: $("#multiFieldVendor").checked,
          model: $("#multiFieldModel").checked,
          ip: $("#multiFieldIp").checked,
          address: $("#multiFieldAddress").checked,
          room: $("#multiFieldRoom").checked,
        }, { signal });
        plans.add(comparisonPlan);
        return {
          pair: { file1: first.source, file2: second.source, first: pair.first, second: pair.second },
          before,
          after,
          comparison: null,
          comparisonPlan,
        };
      },
      clear,
    };
  } catch (error) {
    await clear();
    throw error;
  }
}

async function runMultiCompareCancellable(title, action) {
  const controller = new AbortController();
  state.controller = controller;
  try {
    return await action(controller.signal);
  } catch (error) {
    if (controller.signal.aborted && error?.name === "AbortError") {
      finishProgress(`${title} отменено`);
      return null;
    }
    throw error;
  } finally {
    if (state.controller === controller) state.controller = null;
  }
}

const MULTI_COMPARE_PAGE_SIZES = [25, 50, 100, 250, 500, 1_000];

async function renderMultiCompareResult(result) {
  const renderSequence = (result.renderSequence || 0) + 1;
  result.renderSequence = renderSequence;
  const { comparison, before, after, pair } = result;
  const counts = result.comparisonPlan || comparison;
  const summaries = [["Только во втором", counts.addedCount ?? comparison.added.length], ["Только в первом", counts.absentCount ?? comparison.absent.length], ["Изменено", counts.modifiedDeviceCount ?? comparison.modified.length], ["Без изменений", counts.unchangedCount ?? comparison.unchanged.length], ["Неоднозначно", counts.ambiguousCount ?? comparison.ambiguous.length]];
  const pageSize = MULTI_COMPARE_PAGE_SIZES.includes(state.multiCompare.pageSize) ? state.multiCompare.pageSize : 100;
  state.multiCompare.pageSize = pageSize;
  const page = await multiFileComparisonRowsPageAsync(pair, result, { offset: (state.multiCompare.page - 1) * state.multiCompare.pageSize, limit: state.multiCompare.pageSize });
  if (state.multiCompare.currentResult !== result || result.renderSequence !== renderSequence) return;
  state.multiCompare.page = page.page;
  const fields = [["status", "Статус"], ["mac", "MAC"], ["before", "Было"], ["after", "Стало"], ["changes", "Изменения"]];
  const pageSizeOptions = MULTI_COMPARE_PAGE_SIZES.map((size) => `<option value="${size}" ${size === pageSize ? "selected" : ""}>${size.toLocaleString("ru-RU")}</option>`).join("");
  const pageSizeControl = `<label class="file-comparison-page-size">Строк на странице<select data-multi-compare-page-size>${pageSizeOptions}</select></label>`;
  $("#multiCompareResult").classList.remove("empty");
  const start = page.total ? page.offset + 1 : 0;
  const end = page.offset + page.rows.length;
  const pagination = page.pageCount > 1
    ? `<div class="action-row"><span class="muted">Показано ${start.toLocaleString("ru-RU")}–${end.toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")} · страница ${page.page} из ${page.pageCount}</span><button class="button secondary" type="button" data-multi-compare-page="${page.page - 1}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-multi-compare-page="${page.page + 1}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : page.total ? `<p class="muted">Строк: ${page.total.toLocaleString("ru-RU")}</p>` : "";
  $("#multiCompareResult").innerHTML = `<p>${escapeHtml(pair.file1)} → ${escapeHtml(pair.file2)} · ${before.summary.valid} → ${after.summary.valid} устройств</p><div class="kpi-grid">${summaries.map(([label, value]) => `<article class="kpi"><span>${label}</span><strong>${Number(value).toLocaleString("ru-RU")}</strong></article>`).join("")}</div>${pageSizeControl}${page.rows.length ? `<div class="table-scroll"><table class="data-table"><thead><tr>${fields.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${page.rows.map((row) => `<tr>${fields.map(([field]) => `<td>${escapeHtml(row[field])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${pagination}` : '<p class="empty">Данные совпадают; диагностик идентичности нет.</p>'}`;
}

async function runMultiCompareSelected() {
  const pair = state.multiCompare.pairs.find((item) => item.id === $("#multiComparePairSelect").value) || state.multiCompare.pairs[0];
  if (!pair) throw new Error("Добавьте не менее двух файлов");
  return runMultiCompareCancellable("Сравнение пары", async (signal) => {
    await clearCurrentMultiCompareResult();
    const result = await loadMultiComparePair(pair, { signal });
    state.multiCompare.currentResult = result;
    state.multiCompare.page = 1;
    await renderMultiCompareResult(result);
    finishProgress("Пара сравнена");
    return result;
  });
}

async function exportAllMultiComparePairsCsv() {
  const { pairs, files } = state.multiCompare;
  if (!pairs.length) throw new Error("Нет пар для сравнения");
  return runMultiCompareCancellable("Экспорт сравнений", async (signal) => {
    const filename = "multi-file-comparison.csv";
    const pickerRequest = typeof globalThis.showSaveFilePicker === "function" ? globalThis.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
    }) : null;
    const { fileHandle, cancelled } = await resolveSaveHandle(pickerRequest);
    if (cancelled) {
      finishProgress("Экспорт отменён");
      return null;
    }
    const cache = await stageMultiCompareFiles(files, { signal });
    try {
    const chunks = (async function* () {
      yield `\uFEFF${pairwiseCsvHeader()}`;
      for (let index = 0; index < pairs.length; index += 1) {
        if (signal.aborted) throw new DOMException("Операция отменена", "AbortError");
        const pair = pairs[index];
        progress(20 + index / pairs.length * 80, `Пара ${index + 1} из ${pairs.length}: ${files[pair.first].file.name} → ${files[pair.second].file.name}`, "Экспорт всех сравнений");
        const result = await cache.loadPair(pair);
        yield* pairwiseComparisonCsvChunksAsync(result.pair, result, { signal });
        result.comparisonPlan?.clear?.();
      }
    }());
    const stream = readableTextStreamFromIterable(chunks, { signal });
    const saved = await downloadReadableStream(filename, stream, "text/csv;charset=utf-8", "CSV сравнений", fileHandle);
    if (signal.aborted) throw new DOMException("Операция отменена", "AbortError");
    if (saved === "cancelled") {
      finishProgress("Экспорт отменён");
      return null;
    }
    finishProgress(`Экспортированы все ${pairs.length} пар`);
    } finally {
      await cache.clear();
    }
  });
}

async function exportAllMultiComparePairs() {
  const { pairs, files } = state.multiCompare;
  if (!pairs.length) throw new Error("Нет пар для сравнения");
  return runMultiCompareCancellable("Экспорт сравнений", async (signal) => {
    const filename = `multi-comparison-${new Date().toISOString().slice(0, 10)}.xlsx`;
    const pickerRequest = typeof globalThis.showSaveFilePicker === "function" ? globalThis.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: "Excel", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }],
    }) : null;
    const { fileHandle, cancelled } = await resolveSaveHandle(pickerRequest);
    if (cancelled) {
      finishProgress("Экспорт отменён");
      return null;
    }
    const cache = await stageMultiCompareFiles(files, { signal });
    try {
    const sheets = multiFileComparisonWorkbookSheets(pairs, files, (pair) => cache.loadPair(pair), { signal });
    const stream = createXlsxWorkbookStream(sheets);
    const saved = await downloadReadableStream(
      filename,
      stream,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "XLSX сравнений",
      fileHandle,
    );
    if (signal.aborted) throw new DOMException("Операция отменена", "AbortError");
    if (saved === "cancelled") {
      finishProgress("Экспорт отменён");
      return null;
    }
    finishProgress(`Экспортированы все ${pairs.length} пар в XLSX`);
    } finally {
      await cache.clear();
    }
  });
}

async function handleSourceFile(role, file) {
  if (!file) return;
  if (!WORKSPACE_SOURCE_ROLES.includes(role)) throw new Error("Неизвестная роль исходного файла");
  await readAndApplySourceFile(role, file, { beforeApply: async () => {
    await database.deleteWorkspaceSourceFileHandle(role);
    state.workspaceSourceHandles[role] = null;
    renderWorkspaceSourceHandleStatus(role, "Постоянный доступ не сохранён для этого файла.");
  } });
}

function renderWorkspaceCache(role, detail = "") {
  const supported = Boolean(optionalHostDatabaseExportHref(globalThis.location));
  const saveButton = document.querySelector(`[data-workspace-cache-save="${role}"]`);
  const select = document.querySelector(`[data-workspace-cache-select="${role}"]`);
  const restoreButton = document.querySelector(`[data-workspace-cache-restore="${role}"]`);
  const deleteButton = document.querySelector(`[data-workspace-cache-delete="${role}"]`);
  const status = document.querySelector(`[data-workspace-cache-status="${role}"]`);
  if (!saveButton || !select || !restoreButton || !deleteButton || !status) return;
  const entries = state.workspaceCacheFiles.filter((entry) => entry.role === role);
  const previousToken = select.value;
  saveButton.hidden = !supported;
  saveButton.disabled = !supported || !state.sourceFiles[role];
  select.hidden = !supported || entries.length === 0;
  select.innerHTML = entries.map((entry) => `<option value="${entry.token}">${escapeHtml(entry.name)} · ${(entry.size / 1024 / 1024).toFixed(1)} МиБ · ${escapeHtml(entry.createdAt || "")}</option>`).join("");
  if (entries.some((entry) => entry.token === previousToken)) select.value = previousToken;
  restoreButton.hidden = !supported || entries.length === 0;
  deleteButton.hidden = !supported || entries.length === 0;
  restoreButton.disabled = entries.length === 0;
  deleteButton.disabled = entries.length === 0;
  status.hidden = !supported;
  status.textContent = detail || (supported
    ? entries.length ? `Локальный кэш этого компьютера: ${entries.length} файл(а). Копирование выполняется только кнопкой; исходник остаётся в браузере.`
      : "Локальный кэш пуст. Сохранение исходника запускается вручную; файлы остаются на этом компьютере."
    : "Кэш исходников доступен только при запуске через локальный optional host.");
}

async function refreshWorkspaceCache() {
  if (!optionalHostDatabaseExportHref(globalThis.location)) return;
  const result = await listOptionalHostWorkspaceFiles();
  state.workspaceCacheFiles = result.files;
  for (const role of WORKSPACE_SOURCE_ROLES) renderWorkspaceCache(role);
}

async function saveWorkspaceCacheFile(role) {
  const file = state.sourceFiles[role];
  if (!file) throw new Error("Сначала выберите исходный файл для копирования");
  renderWorkspaceCache(role, `Сохранение ${file.name} в локальную папку…`);
  try {
    const metadata = await saveOptionalHostWorkspaceFile(file, role);
    state.workspaceCacheFiles = [metadata, ...state.workspaceCacheFiles.filter((item) => item.token !== metadata.token)];
    renderWorkspaceCache(role, `Копия ${metadata.name} сохранена в локальный кэш (${(metadata.size / 1024 / 1024).toFixed(1)} МиБ, SHA-256 ${metadata.sha256}).`);
  } catch (error) {
    renderWorkspaceCache(role, error.message || String(error));
    throw error;
  }
}

async function restoreWorkspaceCacheFile(role) {
  const select = document.querySelector(`[data-workspace-cache-select="${role}"]`);
  const metadata = state.workspaceCacheFiles.find((entry) => entry.token === select?.value);
  if (!metadata) throw new Error("Выберите сохранённый исходный файл");
  renderWorkspaceCache(role, `Восстановление ${metadata.name} из локального кэша…`);
  const file = await restoreOptionalHostWorkspaceFile(metadata);
  const digest = await sha256File(file);
  if (digest !== metadata.sha256) throw new Error("SHA-256 восстановленного файла не совпадает с локальным кэшем");
  await readAndApplySourceFile(role, file, { restored: true, restoredFrom: "локального кэша этого компьютера" });
  renderWorkspaceCache(role, `${file.name} восстановлен; SHA-256 совпадает. Проверьте сопоставление колонок перед запуском объединения.`);
}

async function deleteWorkspaceCacheFile(role) {
  const select = document.querySelector(`[data-workspace-cache-select="${role}"]`);
  const metadata = state.workspaceCacheFiles.find((entry) => entry.token === select?.value);
  if (!metadata) throw new Error("Выберите сохранённый исходный файл");
  await deleteOptionalHostWorkspaceFile(metadata.token);
  state.workspaceCacheFiles = state.workspaceCacheFiles.filter((entry) => entry.token !== metadata.token);
  renderWorkspaceCache(role, `Копия ${metadata.name} удалена из локального кэша.`);
}

function supportsWorkspaceSourceHandles() {
  return globalThis.isSecureContext !== false && typeof globalThis.showOpenFilePicker === "function";
}

function renderWorkspaceSourceHandleStatus(role, detail = "") {
  const button = document.querySelector(`[data-workspace-source-handle="${role}"]`);
  const status = $(`#${role}WorkspaceSourceStatus`);
  if (!button || !status) return;
  const supported = supportsWorkspaceSourceHandles();
  const record = state.workspaceSourceHandles[role];
  button.hidden = !supported;
  button.disabled = !supported;
  button.textContent = record?.handle
    ? record.permission === "granted" ? "Восстановить сохранённый файл" : "Разрешить доступ и восстановить"
    : "Выбрать с сохранением доступа";
  status.textContent = detail || (record?.handle
    ? `Сохранённый доступ: ${record.name || "файл"}. После перезапуска браузер может запросить разрешение.`
    : supported
      ? "Можно сохранить доступ к исходному файлу для восстановления после перезапуска. Путь к файлу не сохраняется."
      : "Постоянный доступ к файлу этим браузером не поддерживается; обычный выбор файла работает без изменений.");
}

async function readAndApplySourceFile(role, file, { restored = false, restoredFrom = "сохранённого снимка объединения", persisted = false, beforeApply = null } = {}) {
  clearError();
  progress(5, `Чтение ${file.name}`, "Импорт файла");
  const table = await readSourceTable(file);
  if (beforeApply) await beforeApply(file, table);
  setSourceTable(role, file, table, { restored, restoredFrom });
  if (persisted) renderWorkspaceSourceHandleStatus(role, `Файл восстановлен из рабочей области: ${file.name}. Сверьте сопоставления перед объединением.`);
  finishProgress("Файл прочитан");
}

async function restoreWorkspaceSourceHandles({ loadPermittedFiles = false } = {}) {
  const records = await database.workspaceSourceFileHandles();
  const byRole = new Map(records.map((record) => [record.role, record]));
  for (const role of WORKSPACE_SOURCE_ROLES) {
    const record = byRole.get(role) || null;
    state.workspaceSourceHandles[role] = record ? { ...record, permission: "unknown" } : null;
    if (!record) {
      renderWorkspaceSourceHandleStatus(role);
      continue;
    }
    const inspected = await inspectWorkspaceSourceHandle(record);
    state.workspaceSourceHandles[role] = { ...record, permission: inspected.permission };
    if (!inspected.file) {
      renderWorkspaceSourceHandleStatus(role, `${record.name}: ${inspected.error || "требуется разрешение"}. Нажмите кнопку, чтобы разрешить доступ.`);
      continue;
    }
    if (!workspaceSourceFileMatchesRecord(inspected.file, record)) {
      renderWorkspaceSourceHandleStatus(role, `${record.name}: файл изменился после сохранения. Нажмите кнопку, чтобы проверить и загрузить текущую версию.`);
      continue;
    }
    renderWorkspaceSourceHandleStatus(role, loadPermittedFiles
      ? `Восстанавливается ${record.name}…`
      : `Разрешение сохранено для ${record.name}; входной файл можно восстановить в инженерном режиме.`);
    if (loadPermittedFiles && isEngineerActive()) {
      try {
        await readAndApplySourceFile(role, inspected.file, { restored: true, restoredFrom: "рабочей области", persisted: true });
      } catch (error) {
        renderWorkspaceSourceHandleStatus(role, `${record.name}: не удалось восстановить файл. ${error.message || error}`);
      }
    }
  }
}

async function activateWorkspaceSourceHandle(role) {
  if (!isEngineerActive()) throw new Error("Восстановление исходников доступно только в инженерном режиме");
  const saved = state.workspaceSourceHandles[role];
  if (saved?.handle) {
    // Invoke requestPermission synchronously from this click before awaiting anything.
    const permission = await requestWorkspaceSourcePermission(saved.handle);
    state.workspaceSourceHandles[role] = { ...saved, permission };
    if (permission !== "granted") {
      renderWorkspaceSourceHandleStatus(role, `Браузер не выдал разрешение на чтение ${saved.name}. Разрешите доступ и повторите.`);
      return false;
    }
    const file = await saved.handle.getFile();
    if (!workspaceSourceFileMatchesRecord(file, saved)
      && !globalThis.confirm(`Файл «${saved.name}» изменился с момента сохранения. Загрузить его текущую версию?`)) return false;
    await readAndApplySourceFile(role, file, {
      restored: true,
      restoredFrom: "рабочей области",
      persisted: true,
      beforeApply: async () => {
        const record = await database.saveWorkspaceSourceFileHandle(role, saved.handle, file);
        state.workspaceSourceHandles[role] = { ...record, permission: "granted" };
      },
    });
    return true;
  }
  const picker = globalThis.showOpenFilePicker;
  if (!supportsWorkspaceSourceHandles() || typeof picker !== "function") {
    renderWorkspaceSourceHandleStatus(role, "Сохранение доступа не поддерживается. Выберите файл через обычное поле загрузки.");
    return false;
  }
  const pickerPromise = picker.call(globalThis, {
    multiple: false,
    types: [{ description: "Файл источника MAC Analyzer", accept: {
      "text/csv": [".csv"], "text/tab-separated-values": [".tsv"], "text/plain": [".txt"],
      "application/json": [".json"],
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
      "application/vnd.ms-excel.sheet.macroEnabled.12": [".xlsm"],
      "application/vnd.ms-excel": [".xls"],
    } }],
  });
  let handles;
  try { handles = await pickerPromise; }
  catch (error) { if (error?.name === "AbortError") return false; throw error; }
  const handle = handles?.[0];
  if (!handle || handle.kind !== "file") return false;
  const file = await handle.getFile();
  await readAndApplySourceFile(role, file, { beforeApply: async () => {
    const record = await database.saveWorkspaceSourceFileHandle(role, handle, file);
    state.workspaceSourceHandles[role] = { ...record, permission: "granted" };
  } });
  renderWorkspaceSourceHandleStatus(role, `Доступ к ${file.name} сохранён локально в этом профиле браузера.`);
  return true;
}

function supportsBatchDirectoryHandles() {
  return globalThis.isSecureContext !== false && typeof globalThis.showDirectoryPicker === "function";
}

function renderBatchDirectoryHandleStatus(role, detail = "") {
  const button = document.querySelector(`[data-batch-directory-handle="${role}"]`);
  const status = $(`#batch${role === "main" ? "Main" : role === "smartroom" ? "Smartroom" : "DdIo"}DirectoryStatus`);
  if (!button || !status) return;
  const supported = supportsBatchDirectoryHandles();
  const record = state.batchDirectoryHandles[role];
  button.hidden = !supported;
  button.disabled = !supported;
  button.textContent = record?.handle
    ? record.permission === "granted" ? "Восстановить сохранённую папку" : "Разрешить доступ и восстановить"
    : "Выбрать папку с сохранением доступа";
  status.textContent = detail || (record?.handle
    ? `Сохранённая папка: ${record.name}. После перезапуска браузер может запросить разрешение.`
    : supported
      ? "Можно восстановить список файлов из выбранной папки после перезапуска. Путь и содержимое не сохраняются."
      : "Постоянный доступ к папке не поддерживается; обычный выбор папки и drag-and-drop остаются доступны.");
}

async function handleBatchFileSelection(role, files, { append = false, page = null } = {}) {
  if (batchLaunchPending) throw new Error("Дождитесь завершения или отмены текущей массовой очереди перед сменой файлов");
  if (!BATCH_DIRECTORY_ROLES.includes(role)) throw new Error("Неизвестная роль папки массового объединения");
  batchSelectionPending += 1;
  refreshBatchValidation();
  try {
    await database.deleteWorkspaceBatchDirectoryHandle(role);
    state.batchDirectoryHandles[role] = null;
    setBatchFiles(role, files, { append, page });
    renderBatchDirectoryHandleStatus(role, "Сохранённый доступ к папке удалён: состав списка изменён вручную.");
  } finally { batchSelectionPending -= 1; refreshBatchValidation(); }
}

async function restoreWorkspaceBatchDirectories({ loadPermittedFiles = false } = {}) {
  const records = await database.workspaceBatchDirectoryHandles();
  const byRole = new Map(records.map((record) => [record.role, record]));
  for (const role of BATCH_DIRECTORY_ROLES) {
    const record = byRole.get(role) || null;
    state.batchDirectoryHandles[role] = record ? { ...record, permission: "unknown" } : null;
    if (!record) {
      renderBatchDirectoryHandleStatus(role);
      continue;
    }
    const inspected = await inspectBatchDirectoryHandle(record);
    state.batchDirectoryHandles[role] = { ...record, permission: inspected.permission };
    if (!inspected.handle) {
      renderBatchDirectoryHandleStatus(role, `${record.name}: ${inspected.error || "требуется разрешение"}. Нажмите кнопку для доступа.`);
      continue;
    }
    if (loadPermittedFiles && isEngineerActive() && !state.batch[role].length) {
      try {
        const files = await listBatchDirectoryFiles(inspected.handle);
        setBatchFiles(role, files);
        renderBatchDirectoryHandleStatus(role, `Восстановлена папка ${record.name}: ${files.length.toLocaleString("ru-RU")} файлов. Повторно сформируйте пары перед запуском.`);
      } catch (error) {
        renderBatchDirectoryHandleStatus(role, `${record.name}: не удалось прочитать папку. ${error.message || error}`);
      }
      continue;
    }
    const loadedFileCount = state.batch[role].length;
    renderBatchDirectoryHandleStatus(role, loadedFileCount
      ? `Восстановлена папка ${record.name}: ${loadedFileCount.toLocaleString("ru-RU")} файлов. Повторно сформируйте пары перед запуском.`
      : `Доступ к ${record.name} разрешён; список можно восстановить в инженерном режиме.`);
  }
}

async function activateWorkspaceBatchDirectory(role) {
  if (!isEngineerActive()) throw new Error("Восстановление папок очереди доступно только в инженерном режиме");
  if (!BATCH_DIRECTORY_ROLES.includes(role)) throw new Error("Неизвестная роль папки массового объединения");
  const saved = state.batchDirectoryHandles[role];
  if (saved?.handle) {
    const permission = await requestBatchDirectoryPermission(saved.handle);
    state.batchDirectoryHandles[role] = { ...saved, permission };
    if (permission !== "granted") {
      renderBatchDirectoryHandleStatus(role, `Браузер не выдал разрешение на чтение ${saved.name}. Разрешите доступ и повторите.`);
      return false;
    }
    const files = await listBatchDirectoryFiles(saved.handle);
    setBatchFiles(role, files);
    renderBatchDirectoryHandleStatus(role, `Восстановлена папка ${saved.name}: ${files.length.toLocaleString("ru-RU")} файлов. Повторно сформируйте пары перед запуском.`);
    return true;
  }
  const picker = globalThis.showDirectoryPicker;
  if (!supportsBatchDirectoryHandles() || typeof picker !== "function") {
    renderBatchDirectoryHandleStatus(role, "Сохранение доступа не поддерживается. Выберите папку через обычное поле.");
    return false;
  }
  const pickerPromise = picker.call(globalThis, { mode: "read" });
  let handle;
  try { handle = await pickerPromise; }
  catch (error) { if (error?.name === "AbortError") return false; throw error; }
  if (!handle || handle.kind !== "directory") return false;
  const files = await listBatchDirectoryFiles(handle);
  const record = await database.saveWorkspaceBatchDirectoryHandle(role, handle);
  state.batchDirectoryHandles[role] = { ...record, permission: "granted" };
  setBatchFiles(role, files);
  renderBatchDirectoryHandleStatus(role, `Доступ к папке ${record.name} сохранён локально: ${files.length.toLocaleString("ru-RU")} файлов.`);
  return true;
}

async function readSourceTable(file, { sheetName = "" } = {}) {
  return supportsBoundedTableRows(file)
    ? readTablePreview(file, { maxRows: 100, sheetName })
    : readTable(file, { sheetName });
}

function setSourceTable(role, file, table, { restored = false, restoredFrom = "сохранённого снимка объединения" } = {}) {
  state.sourceFiles[role] = file;
  state.sourceTables[role] = table;
  const detected = detectMappingReport(table.headers, table.rows, role).mapping;
  sourceExtraFields.delete(role);
  const restoredMapping = restoreSourceMapping(table.headers, state.sourceMappingPreferences[role], detected);
  const locationColumn = role === "smartroom" ? smartroomLocationIdColumn(table.headers) : -1;
  state.mappings[role] = allowedSourceMapping(role, locationColumn >= 0
    ? assignSourceMapping(restoredMapping, "smartroomId", locationColumn).mapping
    : restoredMapping);
  const rowSummary = table.preview
    ? `предпросмотр ${table.rows.length.toLocaleString("ru-RU")} строк; полный файл обработается потоком`
    : `${table.rowCount.toLocaleString("ru-RU")} строк`;
  $(`#${role}FileStatus`).textContent = `${file.name} · ${rowSummary}${restored ? ` · восстановлен из ${restoredFrom}` : ""}`;
  renderMapping(role);
  renderWorkspaceCache(role);
}

function renderLegacyWorkspaceSources() {
  const panel = $("#legacyWorkspaceRestorePanel");
  const select = $("#legacyWorkspaceSourceSelect");
  const status = $("#legacyWorkspaceSourceStatus");
  const rolePicker = $("#legacyWorkspaceRestoreRolePicker");
  const roleSelect = $("#legacyWorkspaceRestoreRoleSelect");
  if (!panel || !select || !status) return;
  const files = normalizeLegacyWorkspaceFiles(state.legacyWorkspaceSources);
  panel.hidden = files.length === 0;
  select.innerHTML = files.map((file, index) => {
    const role = legacyWorkspaceSourceRole(file.role);
    const roleLabel = { main: "Main", smartroom: "SmartRoom", ddio: "DDIO" }[role]
      || (file.role === "additional" ? "Дополнительный файл · назначьте роль" : "Источник");
    const date = file.createdAt ? ` · ${escapeHtml(file.createdAt)}` : "";
    const sheet = file.sheet ? ` · лист ${escapeHtml(file.sheet)}` : "";
    const rowCount = file.id.startsWith("pyqt-settings-") ? "число строк не сохранено" : `${file.rowCount.toLocaleString("ru-RU")} строк`;
    return `<option value="${index}">${escapeHtml(roleLabel)} · ${escapeHtml(file.name || "без имени")} · ${rowCount}${sheet}${date}</option>`;
  }).join("");
  const selected = files[Number(select.value) || 0];
  if (rolePicker && roleSelect) {
    rolePicker.hidden = selected?.role !== "additional";
    roleSelect.value = "";
  }
  status.textContent = files.length ? `Доступно сводок: ${files.length}. Сопоставления применяются только к выбранному файлу и только в пределах его колонок; дополнительные файлы требуют явного выбора роли.` : "В архиве нет сводок исходных файлов.";
}

async function restoreLegacyWorkspaceSource(index, file, roleOverride = "") {
  if (!file) return;
  const summary = state.legacyWorkspaceSources[Number(index)];
  const role = legacyWorkspaceSourceRole(summary?.role)
    || (summary?.role === "additional" && ["main", "smartroom", "ddio"].includes(roleOverride) ? roleOverride : "");
  if (!summary || !role) throw new Error("Выберите действительную сводку исходного файла");
  progress(5, `Чтение выбранного файла ${file.name}`, "Восстановление источника PyQt");
  try {
    assertSourceFileCapacity(file);
    const table = await readSourceTable(file, { sheetName: summary.sheet });
    const detected = detectMappingReport(table.headers, table.rows, role).mapping;
    const fallback = restoreSourceMapping(table.headers, state.sourceMappingPreferences[role], detected);
    const allowedFields = [...ROLE_FIELDS[role], ...state.inventoryColumnConfig.columns.filter(({ custom }) => custom).map(({ key }) => key)];
    const mapping = restoreLegacyWorkspaceMapping(summary, table.headers, allowedFields, fallback);
    if (summary.role === "additional") {
      const restoredRole = role === "main" ? "primary" : role;
      const updatedSources = state.legacyWorkspaceSources.map((source, sourceIndex) => sourceIndex === Number(index)
        ? { ...source, role: restoredRole }
        : source);
      await database.setSetting("legacyAppSetting:sourceFiles", normalizeLegacyWorkspaceFiles(updatedSources));
      state.legacyWorkspaceSources = updatedSources;
      renderLegacyWorkspaceSources();
    }
    setSourceTable(role, file, table, { restored: true });
    state.mappings[role] = allowedSourceMapping(role, mapping);
    renderMapping(role);
    $("#legacyWorkspaceSourceStatus").textContent = `Восстановлено в ${role.toUpperCase()}: ${file.name}. Сохранённые сопоставления применены в границах ${table.headers.length} колонок; проверьте их перед запуском.`;
    finishProgress("Источник PyQt восстановлен в объединение");
  } catch (error) {
    finishProgress("Источник PyQt не восстановлен");
    throw error;
  }
}

async function restoreOriginalSources(snapshotId, button) {
  if (!isEngineerActive()) throw new Error("Восстановление исходников доступно только в инженерном режиме");
  const currentFiles = ["main", "smartroom", "ddio"].map((role) => state.sourceFiles[role]).filter(Boolean);
  const currentSummary = currentFiles.map((file) => file.name || "без имени").join(", ");
  if (currentFiles.length && !globalThis.confirm(`Восстановленные файлы заменят текущие исходники для объединения (${currentSummary}). Продолжить?`)) return false;

  button.disabled = true;
  clearError();
  progress(5, "Подготовка исходных файлов из снимок объединения", "Восстановление исходников");
  try {
    const prepared = await prepareOriginalSourceRecovery(snapshotId, {
      database,
      isAuthorized: isEngineerActive,
      readTable: async (file, role) => {
        progress(10, `Чтение ${role.toUpperCase()}: ${file.name}`, "Восстановление исходников");
        assertSourceFileCapacity(file);
        return readSourceTable(file);
      },
      onProgress: ({ index, total }) => progress(10 + 80 * index / total, `Проверено файлов: ${index} из ${total}`, "Восстановление исходников"),
    });
    if (!isEngineerActive()) throw new Error("Инженерный сеанс завершился до применения файлов");
    const stagedByRole = new Map(prepared.map((item) => [item.role, item]));
    for (const role of ["main", "smartroom", "ddio"]) {
      $(`#${role}FileInput`).value = "";
      const staged = stagedByRole.get(role);
      if (staged) setSourceTable(role, staged.file, staged.table, { restored: true });
      else {
        state.sourceFiles[role] = null;
        state.sourceTables[role] = null;
        state.mappings[role] = {};
        $(`#${role}FileStatus`).textContent = "Не выбран";
        renderMapping(role);
      }
    }
    activateView("enrichment");
    finishProgress(`Восстановлено исходных файлов: ${prepared.length}`);
    return true;
  } catch (error) {
    finishProgress("Исходные файлы не восстановлены");
    throw error;
  } finally {
    button.disabled = false;
  }
}

async function executeEnrichment({ tables, mappings, files, name, strategy, progressRange = [0, 100], includeSwitchIpReport = false }) {
  const processingStartedAt = performance.now();
  if (files.smartroom && (!Number.isInteger(mappings.main?.mac) || !Number.isInteger(mappings.smartroom?.mac))) {
    throw new Error("Для объединения со SmartRoom выберите колонки основного MAC в Main и SmartRoom");
  }
  const [start, end] = progressRange;
  const sourceDigests = {};
  try {
    const entries = Object.entries(files).filter(([, file]) => file);
    for (const [, file] of entries) assertSourceFileCapacity(file);
    const hashWorkingSetBytes = estimateSha256WorkingSetBytes(entries.map(([, file]) => file));
    assertBrowserHeapCapacity(hashWorkingSetBytes * 2);
    const results = await Promise.allSettled(entries.map(async ([role, file], index) => {
      sourceDigests[role] = await sha256File(file, {
        signal: state.controller?.signal,
        onProgress: ({ bytesRead, totalBytes }) => {
          const roleProgress = totalBytes ? bytesRead / totalBytes : 1;
          const portion = (index + roleProgress) / Math.max(1, entries.length);
          progress(start + portion * Math.min(2, (end - start) * 0.02), `Проверка исходника ${role.toUpperCase()}: ${bytesRead.toLocaleString("ru-RU")} / ${totalBytes.toLocaleString("ru-RU")} байт`, "Объединение данных");
        },
      });
    }));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  } catch (error) {
    error.batchStage = "проверка исходных файлов";
    throw error;
  }
  const addressReset = await database.getSetting("switchAddressResetAt", 0);
  const sourceKey = buildSourceKey({ strategy, files, mappings, sourceDigests, mergeVersion: 3, addressReset });
  if (!includeSwitchIpReport) {
    const existing = await database.findSnapshotBySourceKey(sourceKey);
    if (existing) {
      state.controller?.signal.throwIfAborted();
      if (!await database.hasSnapshotChunkKeys(existing)) throw new Error("Сохранённый снимок неполон. Проверьте историю снимков.");
      const missing = Object.entries(files).filter(([role, file]) => file && !existing.originalFileRoles?.includes(role));
      if (missing.length) await database.saveOriginalFiles(existing.id, missing.map(([role, file]) => ({ role, file })));
      return { metadata: { ...existing, reused: true }, deviceCount: existing.deviceCount };
    }
  }
  const activeSnapshotId = await database.getSetting("activeSnapshotId", "");
  const vendorDetectorSettings = normalizeVendorDetectorSettings(await database.getSetting("vendorDetectorSettings", DEFAULT_VENDOR_DETECTOR_SETTINGS));
  const historyEnrichmentSettings = normalizeHistoryEnrichmentSettings(await database.getSetting(
    "historyEnrichmentSettings", await database.getSetting("legacyAppSetting:historyEnrichment", DEFAULT_HISTORY_ENRICHMENT_SETTINGS),
  ));
  const ipEnrichmentSettings = normalizeIpEnrichmentSettings(await database.getSetting("ipEnrichmentSettings", DEFAULT_IP_ENRICHMENT_SETTINGS));
  const ipAddressMappings = ipEnrichmentSettings.enabled ? await database.ipAddressMappings() : [];
  const enrichmentFieldSettings = normalizeEnrichmentFieldSettings(await database.getSetting("enrichmentFieldSettings", DEFAULT_ENRICHMENT_FIELD_SETTINGS));
  const comparisonSettings = normalizeComparisonSettings(await database.getSetting("comparisonSettings", DEFAULT_COMPARISON_SETTINGS));
  const bundledOuiIndex = await loadBundledIeeeIndex();
  const rowsFor = (role) => {
    const table = tables[role];
    const file = files[role];
    if (table?.preview && file && supportsBoundedTableRows(file)) {
      const stageStart = role === "main" ? 20 : role === "smartroom" ? 40 : 70;
      return readTableRowBatches(file, {
        sheetName: table.sheet,
        batchSize: 500,
        signal: state.controller?.signal,
        onProgress: ({ rowsRead = 0 } = {}) => {
          const phase = stageStart + Math.min(12, rowsRead / 5_000);
          progress(start + phase / 100 * (end - start), `Чтение ${role.toUpperCase()}: ${rowsRead.toLocaleString("ru-RU")} строк`, "Обогащение");
        },
      });
    }
    if (!table?.rowsConsumed && Array.isArray(table?.rows) && table.rows.length) return consumeStoredTableRows(table, { batchSize: 500 });
    if (table?.rowCount === 0 || !file) return [];
    return readTableRowBatches(file, {
      sheetName: table?.sheet || "",
      batchSize: 500,
      signal: state.controller?.signal,
      onProgress: ({ rowsRead = 0 } = {}) => {
        const stageStart = role === "main" ? 20 : role === "smartroom" ? 40 : 70;
        const phase = stageStart + Math.min(12, rowsRead / 5_000);
        progress(start + phase / 100 * (end - start), `Чтение ${role.toUpperCase()}: ${rowsRead.toLocaleString("ru-RU")} строк`, "Обогащение");
      },
    });
  };
  const stagedDeviceQueryId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
  const deviceStore = {
    queryId: stagedDeviceQueryId,
    count: 0,
    async appendPage(devices, { offset, total, identityEntries = new Map() }) {
      const appended = await database.appendFinalDeviceStageChunk(stagedDeviceQueryId, devices, { offset, total, identityEntries });
      this.count = offset + appended;
      return appended;
    },
    readPage: (offset, limit) => database.finalDeviceStagePage(stagedDeviceQueryId, { offset, limit }),
    readPositions: (positions) => database.finalDeviceStageDevicesAtPositions(stagedDeviceQueryId, positions),
    readIdentityEntries: (keys) => database.finalDeviceStageIdentityEntries(stagedDeviceQueryId, keys),
    appendDdIoEvidencePage: (index) => database.appendFinalDdIoEvidencePage(stagedDeviceQueryId, index),
    ddIoEvidenceForKeys: (macs, deviceIds) => database.finalDdIoEvidenceForKeys(stagedDeviceQueryId, macs, deviceIds),
    ddIoTargetIdentityKeys: (keys) => database.finalDeviceStageIdentityEntries(stagedDeviceQueryId, keys),
    writeIdentityEntries: (entries, maxPositionExclusive) => database.writeFinalDeviceStageIdentityEntries(
      stagedDeviceQueryId, entries, { maxPositionExclusive },
    ),
    appendCurrentRoomEvidencePage: (page) => database.appendFinalCurrentRoomEvidencePage(stagedDeviceQueryId, page),
    currentRoomEvidenceForIds: (keys) => database.finalCurrentRoomEvidenceForIds(stagedDeviceQueryId, keys),
    writePositions: (updates) => database.replaceFinalDeviceStageDevicesAtPositions(stagedDeviceQueryId, updates),
    writePage: (offset, devices) => database.replaceFinalDeviceStagePage(stagedDeviceQueryId, { offset, devices }),
    finalize: (total) => database.finalizeFinalDeviceStage(stagedDeviceQueryId, total),
  };
  const result = await enrich({
    mainRows: rowsFor("main"),
    smartroomRows: rowsFor("smartroom"),
    ddioRows: rowsFor("ddio"),
    mappings,
    strategy,
    smartroomExactMac: true,
    ...(activeSnapshotId ? { loadPreviousIdentityIndex: (currentDevices) => database.buildPreviousFinalIdentityIndex(activeSnapshotId, currentDevices) } : {}),
    ipAddressMappings,
    ipEnrichmentSettings,
    loadOuiIndex: async (macs) => vendorDetectorSettings.enabled && vendorDetectorSettings.useOui3
      ? createOuiIndexOverlay(bundledOuiIndex, await database.ouiRulesForMacs(macs))
      : new Map(),
    loadKnownModels: (macs) => database.knownModelsForMacs(macs),
    loadMac5Models: (macs) => database.mac5ModelsForMacs(macs),
    loadLegacyVendorModelSuggestions: (macs) => database.legacyVendorModelSuggestionsForMacs(macs, {
      useMac5Match: historyEnrichmentSettings.useMac5Match,
      useOuiMatch: historyEnrichmentSettings.useOuiMatch,
    }),
    loadHistoricalAddressIndex: async (ips) => {
      const accumulator = createHistoricalAddressAccumulator();
      await database.forEachSwitchAddressEvidenceForIps(ips, (record) => accumulator.add(record));
      return accumulator.finish();
    },
    retainHistoricalAddressIndex: false,
    loadHistoricalRoomIndex: (ids, options) => loadHistoricalRoomIndexFromDatabase(database, ids, options),
    loadImportedSmartroomRoomIndex: (ids, options) => loadImportedRoomIndexFromDatabase(database, ids, options),
    retainSmartroomRoomEvidence: includeSwitchIpReport,
    vendorDetectorSettings,
    historyEnrichmentSettings,
    enrichmentFieldSettings,
    comparisonSettings,
    restrictInferredAddresses: addressReset > 0,
    deviceStore,
    signal: state.controller?.signal,
    onProgress: (value, stage) => progress(start + value / 100 * (end - start), stage, "Обогащение"),
  }).catch(async (error) => {
    await database.clearAnalyticsAggregateQuery(stagedDeviceQueryId).catch(() => {});
    error.batchStage = "обработка данных";
    throw error;
  });
  let historicalSwitchChangeQueryId = "";
  let historicalSwitchChangeTotal = 0;
  const mainObservationDate = fileObservationDate(files.main, tables.main?.workbookCreatedAt, tables.main?.workbookModifiedAt);
  const createdAt = mainObservationDate.date || new Date().toISOString();
  let presentation = null;
  const historicalAddressSummary = includeSwitchIpReport ? createHistoricalAddressDeviceSummaryAccumulator() : null;
  const appliedSmartroomSummary = includeSwitchIpReport ? createAppliedSmartroomMappingSummaryAccumulator() : null;
  progress(start + 0.96 * (end - start), "Атомарное сохранение снимок объединения", "Обогащение");
  const finalDeviceCount = Number(result.deviceCount ?? result.devices.length);
  let historyPlan = null;
  let metadata;
  try {
    if (result.deviceStore !== deviceStore) {
      for (let offset = 0; offset < finalDeviceCount; offset += 500) {
        if (state.controller?.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
        const end = Math.min(finalDeviceCount, offset + 500);
        const page = result.devices.slice(offset, end);
        await database.appendFinalDeviceStageChunk(stagedDeviceQueryId, page, { offset, total: finalDeviceCount });
        page.length = 0;
        for (let index = offset; index < end; index += 1) result.devices[index] = null;
      }
      result.devices.length = 0;
    }
    if (includeSwitchIpReport) {
      await database.clearExpiredAnalyticsAggregateQueries("switch-ip-report:").catch(showError);
      historicalSwitchChangeQueryId = `switch-ip-report:${Date.now()}:${crypto.randomUUID()}`;
      try {
        const report = await compareSwitchIpHistoryInBatches(
          [],
          (page) => database.inventoryCandidatesForDevices(page),
          {
            deviceCount: finalDeviceCount,
            loadDevicePage: (offset, limit) => database.finalDeviceStagePage(stagedDeviceQueryId, { offset, limit }),
            onDevicePage: (page) => {
              historicalAddressSummary.add(page);
              appliedSmartroomSummary.add(page);
            },
            signal: state.controller?.signal,
            onChangesBatch: (changes, { total }) => database.appendSwitchIpReportChanges(
              historicalSwitchChangeQueryId,
              changes,
              { offset: total - changes.length },
            ),
          },
        );
        historicalSwitchChangeTotal = report.total;
        presentation = {
          historicalAddressSummary: historicalAddressSummary.finish(),
          appliedSmartroomSummary: appliedSmartroomSummary.finish(),
        };
      } catch (error) {
        await database.clearAnalyticsAggregateQuery(historicalSwitchChangeQueryId).catch(() => {});
        error.batchStage = "сверка IP коммутаторов с историей";
        throw error;
      }
    }
    historyPlan = await stageFinalHistoryPlan({
      snapshotId: activeSnapshotId,
      deviceCount: finalDeviceCount,
      loadDevicePage: (offset, limit) => database.finalDeviceStagePage(stagedDeviceQueryId, { offset, limit }),
      timestamp: createdAt,
      signal: state.controller?.signal,
      loadPreviousIdentityIndex: (snapshotId, currentDevices, signature) => database.buildPreviousFinalIdentityIndex(snapshotId, currentDevices, signature),
      visitPreviousChunks: (snapshotId, visit) => database.forEachSnapshotChunk(snapshotId, visit),
      verifyPreviousSnapshot: (snapshotId, signature) => database.assertSnapshotSignature(snapshotId, signature),
      appendEvents: (queryId, events, options) => database.appendFinalHistoryPlanEvents(queryId, events, options),
      clearEvents: (queryId) => database.clearAnalyticsAggregateQuery(queryId),
    });
    result.diagnostics.historyComparison = historyPlan.historyComparison;
    metadata = await database.saveFinal({
      name: name || `снимок объединения ${files.main.name}`,
      sourceKey,
      createdAt,
      processingTimeMs: Math.max(0, Math.round(performance.now() - processingStartedAt)),
      devices: [],
      stagedDeviceQueryId,
      stagedDeviceCount: finalDeviceCount,
      diagnostics: result.diagnostics,
      smartroomMacEvidence: result.smartroomMacEvidence,
      historyPlanId: historyPlan.queryId,
      historyPlanEventCount: historyPlan.eventCount,
      historyPlanBaselineId: activeSnapshotId,
      historyPlanBaselineSignature: historyPlan.snapshotSignature,
      expectedAddressReset: addressReset,
      consumeDevices: true,
      sourceFiles: Object.entries(files).filter(([, file]) => file).map(([role, file]) => ({ role, name: file.name, size: file.size, lastModified: file.lastModified || 0, date: fileObservationDate(file, tables[role]?.workbookCreatedAt, tables[role]?.workbookModifiedAt) })),
      originalFiles: Object.entries(files).filter(([, file]) => file).map(([role, file]) => ({ role, file })),
      signal: state.controller?.signal,
    }).catch(async (error) => {
      error.batchStage = "атомарное сохранение снимок объединения";
      if (historicalSwitchChangeQueryId) await database.clearAnalyticsAggregateQuery(historicalSwitchChangeQueryId).catch(() => {});
      throw error;
    });
  } finally {
    if (historyPlan?.queryId) await database.clearAnalyticsAggregateQuery(historyPlan.queryId).catch(() => {});
    await database.clearAnalyticsAggregateQuery(stagedDeviceQueryId).catch(() => {});
  }
  if (!metadata.reused) recordOperationDuration("enrichment", metadata.processingTimeMs);
  result.diagnostics.historyComparison = metadata.diagnostics?.historyComparison || null;
  // The saved Final is now the durable owner of the staged device records.
  if (!includeSwitchIpReport) {
    result.historicalAddressIndex = null;
    result.historicalRoomIndex = null;
    result.importedSmartroomRoomIndex = null;
  }
  sendAnalysisNotification("Объединение данных завершено", `Сохранён снимок объединения: ${finalDeviceCount.toLocaleString("ru-RU")} устройств.`, { snapshotId: metadata.id, fileName: Object.entries(files).filter(([, file]) => file).map(([role, file]) => role + ": " + file.name).join(", "), deviceCount: finalDeviceCount, processingTimeMs: metadata.processingTimeMs });
  return { ...result, presentation, metadata, historicalSwitchChangeQueryId, historicalSwitchChangeTotal };
}

function recordOperationDuration(operation, durationMs) {
  database.recordPerformanceMetric(operation, durationMs).catch(() => {});
}

async function renderPerformanceMetrics() {
  const status = $("#performanceMetricsStatus");
  const host = $("#performanceMetricsTable");
  if (!status || !host) return;
  status.textContent = "Чтение локальных метрик…";
  const rows = await database.performanceStatistics({ days: 7 });
  status.textContent = `${rows.reduce((sum, row) => sum + row.count, 0).toLocaleString("ru-RU")} операций за последние 7 дней`;
  host.innerHTML = rows.length
    ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Операция</th><th>Запусков</th><th>Среднее</th><th>Минимум</th><th>Максимум</th><th>Последний запуск</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(row.operation)}</td><td>${row.count.toLocaleString("ru-RU")}</td><td>${(row.averageMs / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} с</td><td>${(row.minMs / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} с</td><td>${(row.maxMs / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} с</td><td>${escapeHtml(new Date(row.latestAt).toLocaleString("ru-RU"))}</td></tr>`).join("")}</tbody></table></div>`
    : '<p class="empty">Метрик пока нет. Успешные обогащения и экспорты будут учитываться локально.</p>';
}

async function renderImportedDailyStatistics() {
  const status = $("#legacyDailyStatisticsStatus");
  const canvas = $("#legacyDailyStatisticsChart");
  const host = $("#legacyDailyStatisticsTable");
  if (!status || !canvas || !host) return;
  status.textContent = "Чтение импортированных сводок за 30 дней…";
  host.replaceChildren();
  const from = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const through = new Date().toISOString().slice(0, 10);
  const accumulator = createLegacyDailyStatisticsAccumulator({ fromDate: from, throughDate: through });
  let cursor = null;
  while (true) {
    const page = await database.legacyObservationPage({ kind: "daily_stats", cursor, limit: 100 });
    let outsideRange = false;
    for (const row of page.rows) {
      if (String(row.observedAt || "").slice(0, 10) < from) { outsideRange = true; break; }
      accumulator.add(row);
    }
    if (outsideRange || !page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
  }
  const rows = accumulator.finish();
  canvas.hidden = rows.length === 0;
  if (!rows.length) {
    status.textContent = "Импортированных дневных сводок за последние 30 дней нет.";
    host.innerHTML = '<p class="empty">Импортируйте SQLite-базу, содержащую daily_stats.</p>';
    return;
  }
  drawLegacyDailyStatistics(canvas, rows);
  status.textContent = `${rows.length.toLocaleString("ru-RU")} дней с импортированной статистикой · ${rows[0].date} — ${rows.at(-1).date}`;
  const columns = [
    ["date", "Дата"], ["totalDevices", "Всего устройств"], ["newDevices", "Новые устройства"],
    ["vendorsCount", "Производителей"], ["roomsCount", "Помещений"],
    ["devicesWithAddress", "С адресом"], ["devicesWithRoom", "С помещением"],
  ];
  host.innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr>${columns.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${columns.map(([field]) => `<td>${escapeHtml(row[field].toLocaleString("ru-RU"))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

async function renderApplicationLog() {
  const host = $("#applicationLogEntries");
  if (!host) return;
  const entries = await database.applicationLog();
  host.innerHTML = entries.length
    ? `<ul class="diagnostic-events">${[...entries].reverse().map((entry) => `<li><strong>${escapeHtml(entry.event)}</strong><span>${escapeHtml(entry.errorName || "—")} · ${escapeHtml(new Date(entry.timestamp).toLocaleString("ru-RU"))}</span></li>`).join("")}</ul>`
    : '<p class="empty">Событий приложения пока нет.</p>';
}

async function loadHistoricalAddressDetailsPage(candidateIps, offset = 0, limit = 100) {
  const page = await database.switchAddressEvidenceIpsPage(offset, limit, candidateIps);
  const accumulator = createHistoricalAddressAccumulator();
  await database.forEachSwitchAddressEvidenceForIps(page.ips, (record) => accumulator.add(record));
  return { ...page, rows: [...accumulator.finish().values()] };
}

function historicalAddressDetails(appliedCount, page) {
  if (!page?.total) return "";
  const end = Math.min(page.offset + page.ips.length, page.total);
  const rows = page.rows.map((item) => `<tr><td>${escapeHtml(item.switchIp)}</td><td>${item.status === "confirmed" ? "Подтверждено" : "Нужна проверка"}</td><td>${escapeHtml(item.address || item.alternatives.map((value) => value.address).join(" / ") || "—")}</td><td>${Math.round(item.confidence * 100)}%</td><td>${item.evidence.map((record) => `${escapeHtml(record.snapshotName)} · ${record.deviceCount} устройств`).join("<br>")}</td></tr>`).join("");
  const pager = page.total > page.limit
    ? `<div class="action-row"><span class="muted">Показано ${page.offset + 1}–${end} из ${page.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-historical-address-offset="${Math.max(0, page.offset - page.limit)}" ${page.offset > 0 ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-historical-address-offset="${page.offset + page.limit}" ${end < page.total ? "" : "disabled"}>Дальше</button></div>`
    : "";
  return `<div data-historical-address-details><details><summary>IP коммутатора → адрес по прошлым снимок объединения: применено ${appliedCount}, кандидатов ${page.total.toLocaleString("ru-RU")}</summary><div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>IP коммутатора</th><th>Решение</th><th>Адрес</th><th>Уверенность</th><th>Основания</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}</details></div>`;
}

function bindHistoricalAddressPager(container, appliedCount, candidateIps) {
  container?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-historical-address-offset]");
    if (!button || button.disabled) return;
    const nextOffset = Number(button.dataset.historicalAddressOffset);
    button.disabled = true;
    loadHistoricalAddressDetailsPage(candidateIps, nextOffset).then((page) => {
      if (!container.isConnected) return;
      const replacement = document.createElement("div");
      replacement.innerHTML = historicalAddressDetails(appliedCount, page);
      const nextContainer = replacement.firstElementChild;
      if (!nextContainer) return;
      container.replaceWith(nextContainer);
      bindHistoricalAddressPager(nextContainer, appliedCount, candidateIps);
    }).catch(showError);
  });
}

function bindMappingIndexPager(container, selector, dataKey, renderPage) {
  container?.addEventListener("click", (event) => {
    const button = event.target.closest(selector);
    if (!button || button.disabled) return;
    const offset = Math.max(0, Math.floor(Number(button.dataset[dataKey]) || 0));
    button.disabled = true;
    const replacement = document.createElement("div");
    replacement.innerHTML = renderPage(offset);
    const nextContainer = replacement.firstElementChild;
    if (!nextContainer) return;
    container.replaceWith(nextContainer);
    bindMappingIndexPager(nextContainer, selector, dataKey, renderPage);
  });
}

function historicalSmartroomDetails(index, appliedCount, offset = 0, expanded = false) {
  if (!index?.size) return "";
  const page = mappingIndexPage(index, { offset, limit: 100 });
  let rows = "";
  for (const item of page.rows) {
    rows += `<tr><td>${escapeHtml(item.smartroomId)}</td><td>${item.status === "confirmed" ? "Подтверждено" : "Нужна проверка"}</td><td>${escapeHtml(item.room || item.alternatives.map((value) => value.room).join(" / ") || "—")}</td><td>${escapeHtml(item.snapshotName)} · ${escapeHtml(item.createdAt)}</td><td>${item.sampleMacs.map(escapeHtml).join("<br>")}</td></tr>`;
  }
  const end = Math.min(page.offset + page.rows.length, page.total);
  const pager = page.total > page.limit
    ? `<div class="action-row"><span class="muted">Показано ${page.offset + 1}–${end} из ${page.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-historical-smartroom-page="${Math.max(0, page.offset - page.limit)}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-historical-smartroom-page="${page.offset + page.limit}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : "";
  return `<div data-historical-smartroom-details><details ${expanded ? "open" : ""}><summary>Smartroom ID → помещение по последнему успешному снимок объединения: применено ${appliedCount}, ID ${page.total.toLocaleString("ru-RU")}</summary><div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>Smartroom ID</th><th>Решение</th><th>Помещение</th><th>Источник снимок объединения</th><th>MAC примеры</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}</details></div>`;
}

function importedSmartroomDetails(index, appliedCount, offset = 0, expanded = false) {
  if (!index?.size) return "";
  const page = mappingIndexPage(index, { offset, limit: 100 });
  let rows = "";
  for (const item of page.rows) {
    rows += `<tr><td>${escapeHtml(item.smartroomId)}</td><td>${item.status === "confirmed" ? "Подтверждено" : "Конфликт · нужна проверка"}</td><td>${escapeHtml(item.room || item.alternatives.map((value) => value.room).join(" / ") || "—")}</td><td>${escapeHtml(item.source || "SQLite import")}</td><td>${escapeHtml(item.updatedAt || "—")}</td></tr>`;
  }
  const end = Math.min(page.offset + page.rows.length, page.total);
  const pager = page.total > page.limit
    ? `<div class="action-row"><span class="muted">Показано ${page.offset + 1}–${end} из ${page.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-imported-smartroom-page="${Math.max(0, page.offset - page.limit)}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-imported-smartroom-page="${page.offset + page.limit}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : "";
  return `<div data-imported-smartroom-details><details ${expanded ? "open" : ""}><summary>Импортированные SQLite-маппинги Smartroom: применено ${appliedCount}, требуется проверка ${page.reviewCount.toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")}</summary><div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>Smartroom ID</th><th>Решение</th><th>Помещение</th><th>Источник</th><th>Обновлено</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}</details></div>`;
}

function historicalSwitchChangeDetails(page) {
  if (!page.total) return "";
  const rows = page.rows.map((item) => `<tr><td>${escapeHtml(item.mac || item.id)}</td><td>${escapeHtml(item.previousIp)}</td><td>${escapeHtml(item.currentIp)}</td><td>${escapeHtml(item.deviceIp || "—")}</td><td>${escapeHtml(item.possibleIps.join(", ") || "—")}</td><td>${escapeHtml(item.identityConflicts.join(", ") || "—")}</td><td>${escapeHtml(item.lastSeen || "—")}</td></tr>`).join("");
  const pager = page.total > page.limit ? `<div class="action-row"><span class="muted">Показано ${page.offset + 1}–${Math.min(page.offset + page.rows.length, page.total)} из ${page.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-switch-ip-change-offset="${Math.max(0, page.offset - page.limit)}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-switch-ip-change-offset="${page.offset + page.limit}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Устройств: ${page.total.toLocaleString("ru-RU")}</p>`;
  return `<details open><summary>Изменения IP коммутатора по сохранённой истории: ${page.total.toLocaleString("ru-RU")}</summary><p class="notice">Сравнение выполнено с последним сохранённым состоянием устройства до записи этого снимок объединения. IP устройства и возможные IP из DDIO показаны отдельно; подсказки не меняют данные. Совпадения по Device ID, serial или MAC с другими конфликтующими сильными идентификаторами отмечены в последнем столбце.</p><div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>MAC</th><th>IP коммутатора ранее</th><th>IP коммутатора сейчас</th><th>IP устройства</th><th>Possible IPs (DDIO)</th><th>Несогласованные идентификаторы</th><th>Последнее наблюдение</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}</details>`;
}

async function loadSwitchIpChangeReportPage(host, offset) {
  const queryId = state.switchIpChangeQueryId;
  if (!queryId || !host) return;
  const request = ++state.switchIpChangePageRequest;
  const page = await database.switchIpReportChangesPage(queryId, { offset, limit: 100 });
  if (request !== state.switchIpChangePageRequest || queryId !== state.switchIpChangeQueryId || !host.isConnected) return;
  state.switchIpChangesOffset = page.offset;
  state.switchIpChangeTotal = page.total;
  host.innerHTML = historicalSwitchChangeDetails(page);
}

async function runEnrichment() {
  clearError();
  if (!state.sourceTables.main) throw new Error("Выберите основной файл");
  const mappingIssues = [
    ...batchMappingProblems("main", state.mappings.main, { rowCount: state.sourceTables.main.rowCount }),
    ...(state.sourceTables.smartroom && !Number.isInteger(state.mappings.main.mac) ? ["Main: выберите основной MAC"] : []),
    ...(state.sourceTables.smartroom && state.sourceTables.smartroom.rowCount !== 0 ? batchMappingProblems("smartroom", state.mappings.smartroom) : []),
    ...(state.sourceTables.ddio && state.sourceTables.ddio.rowCount !== 0 ? batchMappingProblems("ddio", state.mappings.ddio) : []),
  ];
  if (mappingIssues.length) throw new Error(`Проверьте сопоставление колонок:\n${mappingIssues.join("\n")}`);
  const roleLabels = { main: "Main", smartroom: "SmartRoom", ddio: "DDIO" };
  const mappingSummary = ["main", "smartroom", "ddio"]
    .filter((role) => state.sourceTables[role])
    .map((role) => {
      const table = state.sourceTables[role];
      const fields = Object.entries(state.mappings[role] || {}).filter(([, index]) => Number.isInteger(index))
        .map(([field, index]) => `${FIELD_LABELS[field] || field} → ${excelColumnLabel(index)} · ${text(table.headers[index]) || `Колонка ${index + 1}`}`);
      return `${roleLabels[role]} (${state.sourceFiles[role]?.name || "файл"}): ${fields.join("; ") || "нет выбранных колонок"}`;
    });
  if (!globalThis.confirm(`Проверьте сопоставление перед обогащением:\n\n${mappingSummary.join("\n")}\n\nЗапустить с этими настройками?`)) return;
  if (state.switchIpChangeQueryId) {
    const previousQueryId = state.switchIpChangeQueryId;
    state.switchIpChangeQueryId = "";
    state.switchIpChangePageRequest += 1;
    await database.clearAnalyticsAggregateQuery(previousQueryId).catch(showError);
  }
  const controller = new AbortController();
  state.controller = controller;
  const strategy = $("input[name='strategy']:checked").value;
  let result;
  try {
    result = await executeEnrichment({
      tables: state.sourceTables,
      mappings: state.mappings,
      files: state.sourceFiles,
      name: `снимок объединения ${state.sourceFiles.main.name}`,
      strategy,
      includeSwitchIpReport: true,
    });
  } catch (error) {
    if (controller.signal.aborted && error?.name === "AbortError") {
      finishProgress("Объединение отменено");
      return;
    }
    throw error;
  } finally {
    if (state.controller === controller) state.controller = null;
    $("#cancelProcessButton").disabled = false;
  }
  state.switchIpChangeQueryId = result.historicalSwitchChangeQueryId || "";
  state.switchIpChangeTotal = result.historicalSwitchChangeTotal || 0;
  state.switchIpChangesOffset = 0;
  state.switchIpChangePageRequest += 1;
  let switchIpChangePage = { rows: [], total: 0, offset: 0, limit: 100, hasPrevious: false, hasNext: false };
  if (state.switchIpChangeQueryId) {
    try { switchIpChangePage = await database.switchIpReportChangesPage(state.switchIpChangeQueryId, { limit: 100 }); }
    catch (error) { showError(error); }
  }
  $("#enrichmentSummary").classList.remove("empty");
  const { historicalAddressSummary, appliedSmartroomSummary } = result.presentation;
  const detectedVendors = (result.diagnostics.counts.vendorFromOui || 0)
    + (result.diagnostics.counts.vendorFromSimilarDevices || 0)
    + (result.diagnostics.counts.vendorFromText || 0);
  const detectedModels = (result.diagnostics.counts.modelFromKnownMac || 0)
    + (result.diagnostics.counts.modelFromMac5 || 0)
    + (result.diagnostics.counts.modelFromSimilarDevices || 0);
  const historicalAddressCandidates = historicalAddressSummary.candidateIps;
  const appliedHistoricalAddressIps = historicalAddressSummary.appliedCount;
  let historicalAddressPage = null;
  try { historicalAddressPage = await loadHistoricalAddressDetailsPage(historicalAddressCandidates); }
  catch (error) { showError(error); }
  $("#enrichmentSummary").innerHTML = `<h3>${result.metadata.reused ? "Этот набор файлов уже объединён" : "Снимок объединения успешно сохранён"}</h3><p>Main raw: <strong>${result.diagnostics.counts.mainRaw}</strong> · Main unique: <strong>${result.diagnostics.counts.mainUnique}</strong> · после SmartRoom: <strong>${result.diagnostics.counts.afterSmartroom}</strong> · DDIO IP: <strong>${result.diagnostics.counts.ddioMatchedIp}</strong> · адрес по IP из SmartRoom: <strong>${result.diagnostics.counts.currentSwitchAddressFilled || 0}</strong> · адрес из истории: <strong>${result.diagnostics.counts.historicalAddressFilled}</strong> · помещение по Smartroom ID из истории: <strong>${result.diagnostics.counts.historicalSmartroomRoomFilled}</strong> · снимок объединения: <strong>${result.diagnostics.counts.finalUnique}</strong></p><p>Автоопределение: производитель заполнен у <strong>${detectedVendors}</strong> устройств (OUI, текст или похожие MAC); модель — у <strong>${detectedModels}</strong> (локальная база, MAC5 или похожие MAC). Определение модели ограничено доступными локальными правилами и данными снимок объединения.</p><p>Несопоставленных: ${result.diagnostics.counts.unmatchedTotal ?? result.diagnostics.unmatched.length} (примеры ${result.diagnostics.unmatched.length}, пропущено ${result.diagnostics.counts.unmatchedTruncated || 0}) · конфликтов: ${result.diagnostics.counts.conflictsTotal ?? result.diagnostics.conflicts.length} (примеры ${result.diagnostics.conflicts.length}, пропущено ${result.diagnostics.counts.conflictsTruncated || 0}) · некорректных: ${result.diagnostics.counts.invalidTotal ?? result.diagnostics.invalid.length} (примеры ${result.diagnostics.invalid.length}, пропущено ${result.diagnostics.counts.invalidTruncated || 0})</p>${identityConflictDetails(result.diagnostics.conflicts, result.diagnostics.counts.identityConflictsTotal)}${finalHistoryComparisonDetails(result.diagnostics.historyComparison)}<div data-switch-ip-change-container>${historicalSwitchChangeDetails(switchIpChangePage)}</div>${historicalAddressDetails(appliedHistoricalAddressIps, historicalAddressPage)}${historicalSmartroomDetails(result.historicalRoomIndex, appliedSmartroomSummary.historicalCount)}${importedSmartroomDetails(result.importedSmartroomRoomIndex, appliedSmartroomSummary.importedCount)}`;
  const rekeyedIds = Number(result.diagnostics.counts.duplicateInternalIdsRekeyed) || 0;
  if (rekeyedIds) {
    const note = document.createElement("p");
    note.className = "notice";
    note.textContent = `Автоматически исправлены повторные внутренние ID: ${rekeyedIds}. Исходные значения сохранены для проверки.`;
    $("#enrichmentSummary h3").after(note);
  }
  bindHistoricalAddressPager($("#enrichmentSummary [data-historical-address-details]"), appliedHistoricalAddressIps, historicalAddressCandidates);
  bindMappingIndexPager(
    $("#enrichmentSummary [data-historical-smartroom-details]"),
    "[data-historical-smartroom-page]",
    "historicalSmartroomPage",
    (offset) => historicalSmartroomDetails(result.historicalRoomIndex, appliedSmartroomSummary.historicalCount, offset, true),
  );
  bindMappingIndexPager(
    $("#enrichmentSummary [data-imported-smartroom-details]"),
    "[data-imported-smartroom-page]",
    "importedSmartroomPage",
    (offset) => importedSmartroomDetails(result.importedSmartroomRoomIndex, appliedSmartroomSummary.importedCount, offset, true),
  );
  await refreshDatabaseState();
  finishProgress("снимок объединения сохранён");
}

function dashboardFilterSettingsFromControls() {
  return {
    query: $("#analyticsDashboardSearch").value,
    manufacturer: $("#analyticsDashboardManufacturer").value,
    room: $("#analyticsDashboardRoom").value,
    status: $("#analyticsDashboardStatus").value,
  };
}

function syncDashboardFilterControls(filters = state.analyticsDashboardSettings.filters) {
  const normalized = normalizeAnalyticsDashboardSettings({ filters }).filters;
  $("#analyticsDashboardSearch").value = normalized.query;
  $("#analyticsDashboardManufacturer").value = normalized.manufacturer;
  $("#analyticsDashboardRoom").value = normalized.room;
  $("#analyticsDashboardStatus").value = normalized.status;
}

function selectDashboardKpiStatus(key, analytics = state.analytics) {
  const status = dashboardStatusForKpi(key);
  if (!status || !analytics?.comparison) return;
  const requestId = (state.dashboardKpiRequest || 0) + 1;
  state.dashboardKpiRequest = requestId;
  const filters = { ...dashboardFilterSettingsFromControls(), status };
  $("#analyticsDashboardStatus").value = status;
  return saveAnalyticsDashboardSettings({ ...state.analyticsDashboardSettings, filters }).then(async () => {
    if (state.dashboardKpiRequest !== requestId) return null;
    await renderAnalytics(true);
    const selected = state.analytics;
    if (state.dashboardKpiRequest !== requestId || !selected || selected.dashboardFilters?.status !== status) return null;
    if (key === "modified") await showAnalyticsModificationPage(selected, 0, false, true);
    if (key === "absent") await showAnalyticsAbsencePage(selected, 0, true);
    if (key === "unchanged") await renderAnalyticsUnchangedPage(selected, 0, true);
    return selected;
  }).catch(showError);
}

async function showDashboardAggregateDialog(key, analytics) {
  const field = key === "manufacturers" ? "manufacturer" : "room";
  if (analytics?.dashboardFilters?.status !== "all") {
    await selectDashboardKpiStatus(key, analytics);
    analytics = state.analytics;
  }
  if (!analytics) return;
  const dialog = $("#detailsDialog");
  dialog.querySelector("[data-dialog-title]").textContent = field === "manufacturer" ? "Производители выбранного снимка объединения" : "Помещения выбранного снимка объединения";
  dialog.querySelector("[data-dialog-content]").innerHTML = '<p class="muted" role="status">Рассчитываю полный список…</p>';
  if (!dialog.open) dialog.showModal();
  let attempts = 0;
  while (state.analytics === analytics && !analytics.detailsReady && attempts < 1800) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    attempts += 1;
  }
  if (state.analytics !== analytics || !analytics.detailsReady) {
    dialog.querySelector("[data-dialog-content]").innerHTML = '<p class="empty">Детализация не рассчитана. Обновите аналитику и повторите открытие.</p>';
    return;
  }
  const queryId = analytics.dataset?.clusters?.queryId;
  if (queryId) {
    const detail = {
      field,
      analytics,
      queryId,
      metric: field === "manufacturer" ? "known-vendor" : "occupancy-room",
      limit: 100,
      pageCursors: [null],
      offset: 0,
      items: [],
    };
    state.dashboardAggregateDetail = detail;
    await loadDashboardAggregatePage(detail, 0);
    return;
  }
  const items = field === "manufacturer"
    ? (analytics.dataset?.charts?.vendors || analytics.vendors || [])
    : (analytics.dataset?.roomOccupancy?.rooms || []).map((item) => ({ label: item.label, value: item.count }));
  state.dashboardAggregateDetail = { field, items, offset: 0, analytics };
  dialog.querySelector("[data-dialog-content]").innerHTML = dashboardAggregateDialogContent(items, { field, offset: 0 });
}

async function loadDashboardAggregatePage(detail, pageIndex) {
  if (!detail?.queryId || !Number.isSafeInteger(pageIndex) || pageIndex < 0) return;
  const cursor = detail.pageCursors[pageIndex];
  if (pageIndex > 0 && !cursor) return;
  const requestId = (detail.requestId || 0) + 1;
  detail.requestId = requestId;
  const result = await database.analyticsAggregateRankedPage(detail.queryId, detail.metric, {
    after: cursor,
    limit: detail.limit,
  });
  if (detail.requestId !== requestId || state.dashboardAggregateDetail !== detail || state.analytics !== detail.analytics) return;
  detail.offset = pageIndex * detail.limit;
  detail.pageIndex = pageIndex;
  detail.total = result.total;
  detail.hasPrevious = pageIndex > 0;
  detail.hasNext = result.hasMore;
  detail.items = result.rows.map(({ value, count, data }) => ({
    label: data?.label || value,
    filterValue: detail.field === "room" && value.startsWith("location:") ? value : data?.label || value,
    value: count,
  }));
  detail.pageCursors[pageIndex + 1] = result.hasMore ? result.nextCursor : null;
  $("#detailsDialog [data-dialog-content]").innerHTML = dashboardAggregateDialogContent(detail.items, {
    field: detail.field,
    offset: detail.offset,
    limit: detail.limit,
    total: detail.total,
    hasPrevious: detail.hasPrevious,
    hasNext: detail.hasNext,
  });
}

async function showDashboardFleetDialog(analytics) {
  if (!analytics) return;
  const dialog = $("#detailsDialog");
  const content = dialog.querySelector("[data-dialog-content]");
  const showContent = (value) => {
    dialog.querySelector("[data-dialog-title]").textContent = "Динамика устройств по снимок объединения";
    content.innerHTML = value;
    if (!dialog.open) dialog.showModal();
  };
  if (!analytics.detailsReady) {
    showContent('<p class="muted" role="status">Считаю число уникальных MAC и динамику снимок объединения по полной истории…</p>');
    let attempts = 0;
    while (state.analytics && !state.analytics.detailsReady && attempts < 1800) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      attempts += 1;
    }
    analytics = state.analytics;
    if (!analytics?.detailsReady) {
      showContent('<p class="empty">Историю снимок объединения не удалось рассчитать. Проверьте статус аналитики и повторите открытие.</p>');
      return;
    }
  }
  const fleet = buildDashboardFleetSeries(analytics, state.analyticsSnapshotScope.snapshots, { snapshotsAscending: true });
  state.dashboardFleet = fleet;
  state.dashboardFleetOffset = 0;
  showContent(dashboardFleetDialogContent(fleet, { offset: 0 }));
}

async function showDashboardMainDevices(analytics, page = 1, open = true) {
  const requestId = (state.analyticsMainPageRequest || 0) + 1;
  state.analyticsMainPageRequest = requestId;
  const snapshot = analytics?.dashboardFilters?.status === "missing" ? analytics.previous : analytics?.current;
  if (!snapshot?.id) return;
  const result = await database.loadSnapshotMainMacPage(snapshot.id, {
    page, limit: 100, legacy: !Number.isSafeInteger(snapshot.mainUniqueMacs),
    filters: analytics.dashboardFilters, positionMask: analytics.unassignedPositionMask,
    positionValue: CURRENT_STATUS_MASK[analytics.dashboardFilters?.status] || 1,
  });
  if (state.analytics !== analytics || state.analyticsMainPageRequest !== requestId) return;
  await projectConfirmedAddresses(result.devices);
  if (state.analytics !== analytics || state.analyticsMainPageRequest !== requestId) return;
  const pagination = `<div class="action-row"><span>Уникальных MAC · ${result.total.toLocaleString("ru-RU")} · страница ${result.page} из ${result.pageCount}</span><button class="button secondary" data-dashboard-main-page="${result.page - 1}" ${result.page <= 1 ? "disabled" : ""}>Назад</button><button class="button secondary" data-dashboard-main-page="${result.page + 1}" ${result.page >= result.pageCount ? "disabled" : ""}>Дальше</button></div>`;
  const content = `<p>${escapeHtml(snapshot.name || "")}</p>${!Number.isSafeInteger(snapshot.mainUniqueMacs) ? '<p class="muted">Для старого снимка происхождение из Main не записано. Показаны уникальные MAC сохранённого результата.</p>' : ""}${pagination}${deviceTable(result.devices, { wrapAddresses: true })}${pagination}`;
  if (open) showDialog($("#detailsDialog"), "Устройства основного файла", content);
  else $("#detailsDialog [data-dialog-content]").innerHTML = content;
}

function dashboardDeviceCount(analytics) {
  const filters = analytics.dashboardFilters || {};
  return !filters.query && !filters.manufacturer && !filters.room
    && Number.isSafeInteger(analytics.current?.mainUniqueMacs)
    ? analytics.current.mainUniqueMacs : Number(analytics.dataset?.summary?.devices ?? analytics.kpis.devices);
}

function renderDashboardFilterOptions(devices = [], suppliedOptions = null) {
  const options = suppliedOptions || dashboardFilterOptions(devices);
  const filters = state.analyticsDashboardSettings.filters;
  const renderOptions = (rows, selected, allLabel) => {
    const values = new Set(rows);
    if (selected && !values.has(selected)) values.add(selected);
    const ordered = [...values].sort((left, right) => left.localeCompare(right, "ru", { sensitivity: "base" }) || left.localeCompare(right));
    return `<option value="">${allLabel}</option>${ordered.map((value) => {
      const locationFilter = allLabel === "Все помещения" && value.startsWith("location:");
      const label = locationFilter ? value.slice("location:".length).split("|").filter(Boolean).join(" · ") : value;
      return `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(label)}${locationFilter || rows.includes(value) ? "" : " (нет в выбранном снимке объединения)"}</option>`;
    }).join("")}`;
  };
  $("#analyticsDashboardManufacturer").innerHTML = renderOptions(options.manufacturers, filters.manufacturer, "Все производители");
  $("#analyticsDashboardRoom").innerHTML = renderOptions(options.rooms, filters.room, "Все помещения");
  syncDashboardFilterControls(filters);
}
function renderSnapshotSelectors() {
  const items = state.analyticsSnapshotScope.snapshots.map((snapshot) => ({ value: snapshot.id, label: `${snapshot.name} · ${snapshot.deviceCount}` }));
  const defaults = defaultSnapshotSelection(state.analyticsSnapshotScope.snapshots, { snapshotsAscending: true });
  const manual = state.pinnedDashboardPair;
  renderSelect($("#baseSnapshotSelect"), items, items.some(({ value }) => value === manual?.base) ? manual.base : defaults.baseId, "Нет базового снимка объединения");
  renderSelect($("#currentSnapshotSelect"), items, items.some(({ value }) => value === manual?.current) ? manual.current : defaults.currentId, "Нет текущего снимка объединения");
  $("#dashboardComparisonMode").value = state.analyticsDashboardSettings.comparisonMode || "snapshots";
  $("#dashboardComparisonDateFrom").value = state.analyticsDashboardSettings.comparisonDateFrom || "";
  $("#dashboardComparisonDateTo").value = state.analyticsDashboardSettings.comparisonDateTo || "";
  syncDashboardComparisonControls();
}

const analyticsIdleScheduler = createAnalyticsIdleScheduler({ onError: showError });

function invalidateAnalyticsRequests() {
  analyticsIdleScheduler.cancel();
  state.analyticsRequests.invalidate();
}

function scheduleIdleAnalytics(callback) {
  return analyticsIdleScheduler.schedule(callback);
}

async function loadTopologyAggregateNodes(queryId, switchRows, pageSize = 50) {
  return Promise.all(switchRows.map(async (row) => {
    const switchIp = row.value;
    const [ports, rooms] = await Promise.all([
      database.analyticsAggregateValuePage(queryId, `topology-port:${switchIp}`, { limit: pageSize }),
      database.analyticsAggregateValuePage(queryId, `topology-room:${switchIp}`, { limit: pageSize }),
    ]);
    return {
      switchIp,
      deviceCount: Number(row.count || 0),
      portCount: ports.total,
      ports: ports.rows.map((item) => ({ port: item.value, deviceCount: item.count })),
      portPageData: { page: 0, firstCursor: ports.firstCursor, nextCursor: ports.nextCursor, hasMore: ports.hasMore },
      rooms: rooms.rows.map((item) => item.value),
      roomCount: rooms.total,
      roomPageData: { page: 0, firstCursor: rooms.firstCursor, nextCursor: rooms.nextCursor, hasMore: rooms.hasMore },
      sampleMacs: [],
    };
  }));
}

function analyticsCacheScope(snapshots) {
  const sources = state.analyticsSnapshotScope.sources;
  const scope = snapshots.map((snapshot) => ({
    id: snapshot.id,
    archiveId: sources.get(snapshot.id)?.archiveId || "",
    signature: finalAnalyticsIndexSignature(snapshot),
  }));
  const archiveSources = scope.filter(({ archiveId }) => archiveId).map(({ id, archiveId }) => [id, archiveId]);
  const signature = JSON.stringify(["analytics-scope-v1", snapshotHistorySignature(snapshots, { snapshotsAscending: true }), archiveSources]);
  return { scope, signature };
}

async function calculateAnalyticsDetails(analytics, revision, metadata, force) {
  const loading = $("#analyticsLoadingStatus");
  const stage = (message) => { if (loading && state.analyticsRequests.isCurrent(revision)) loading.textContent = message; };
  if (!state.analyticsRequests.isCurrent(revision)) return null;
  const { signature: historySignature, scope } = analyticsCacheScope(metadata);
  stage("Подготовка истории выбранных снимков объединения…");
  const historyFilters = {
    query: analytics.dashboardFilters?.query || "",
    manufacturer: analytics.dashboardFilters?.manufacturer || "",
    room: analytics.dashboardFilters?.room || "",
  };
  let history = force ? null : await database.loadSnapshotHistoryCache(historySignature, historyFilters);
  if (!history) {
    stage("Агрегация истории снимков объединения по чанкам…");
    const visitHistoryChunks = async (snapshotId, visit, _snapshot, index) => {
      progress(index / Math.max(1, metadata.length) * 90, "Обработка истории снимков объединения " + (index + 1) + " из " + metadata.length, "Аналитика");
      await database.forEachSnapshotChunk(snapshotId, visit, {
        onProgress: ({ phase, index: chunkIndex, chunkCount, visitedDevices, deviceCount }) => {
          if (phase === "chunk-start") stage(`Чтение истории снимков объединения ${index + 1}/${metadata.length}, чанка ${chunkIndex + 1}/${chunkCount}: ${visitedDevices.toLocaleString("ru-RU")} из ${deviceCount.toLocaleString("ru-RU")}…`);
          else if (phase === "chunk-result") stage(`Ответ IndexedDB для истории снимков объединения ${index + 1}/${metadata.length}, чанка ${chunkIndex + 1}/${chunkCount} получен; обрабатываю…`);
          else if (phase === "chunk-ready") stage(`Обработка истории снимков объединения ${index + 1}/${metadata.length}, чанка ${chunkIndex + 1}/${chunkCount} (${visitedDevices.toLocaleString("ru-RU")} устройств)…`);
        },
      });
    };
    history = await aggregateSnapshotHistoryInWorker(metadata, visitHistoryChunks, {
      snapshotsAscending: true,
      isCurrent: () => state.analyticsRequests.isCurrent(revision),
      filters: historyFilters,
      onProgress: ({ phase, snapshot, snapshotIndex, snapshotCount, deviceCount, chunkIndex, chunkCount, error }) => {
        if (phase === "worker-start") stage(`Worker истории снимков объединения ${snapshotIndex + 1}/${snapshotCount}, чанк ${chunkIndex + 1}/${chunkCount}: обрабатывает ${deviceCount.toLocaleString("ru-RU")} устройств…`);
        if (phase === "chunk-complete") stage(`История снимков объединения ${snapshotIndex + 1}/${snapshotCount}: прочитано ${deviceCount} устройств из блока «${snapshot.name || snapshot.id}»…`);
        else if (phase === "worker-error") stage(error);
        else if (phase === "snapshot-complete") stage(`История снимков объединения: завершён снимок ${snapshotIndex + 1}/${snapshotCount} «${snapshot.name || snapshot.id}»…`);
        else if (phase === "finish-start") stage(`Завершение истории и сводок для ${snapshotCount} снимок объединения…`);
        else if (phase === "finish-complete") stage("История снимков объединения и сводки готовы…");
      },
    });
    if (!state.analyticsRequests.isCurrent(revision)) return null;
    if (!history) history = await aggregateSnapshotHistory(metadata, visitHistoryChunks, { filters: historyFilters, snapshotsAscending: true });
    if (!state.analyticsRequests.isCurrent(revision)) return null;
    await database.saveSnapshotHistoryCache(historySignature, history, historyFilters, { scope });
  }
  if (!state.analyticsRequests.isCurrent(revision)) return null;
  stage("Подготовка сводки выбранного снимка…");
  const matchesDashboard = createDashboardDeviceMatcher(analytics.dashboardFilters || {});
  const datasetSnapshotId = analytics.current?.id || "";
  const datasetCacheSnapshotId = datasetSnapshotId;
  const datasetCacheKey = `selected-final-dataset-v15:${JSON.stringify([datasetCacheSnapshotId, historyFilters, state.ipEnrichmentSettings.historicalAddress])}`;
  const cachedDataset = force ? null : await database.loadAnalyticsCache(datasetCacheKey, historySignature, 15);
  if (!state.analyticsRequests.isCurrent(revision)) return null;
  let dataset = cachedDataset?.snapshotId === datasetCacheSnapshotId ? cachedDataset.dataset : null;
  if (!dataset) {
    const clusterFields = ["vendor", "room", "switchIp"];
    const datasetArchiveId = scope.find(({ id }) => id === datasetSnapshotId)?.archiveId || "";
    const clusterQueryId = datasetSnapshotId
      ? `analytics-final-v2:${datasetCacheSnapshotId}:${JSON.stringify([historyFilters, datasetArchiveId, state.ipEnrichmentSettings.historicalAddress])}`
      : "";
    if (clusterQueryId) await database.clearAnalyticsAggregateQuery(clusterQueryId);
    const datasetCollector = createDatasetAnalyticsCollector({ includeTopologyDevices: false, includeTopologySummary: !clusterQueryId, includeClusters: !clusterQueryId, includeRankings: !clusterQueryId, countFinalRows: true, clusterFields });
    const uniqueDevice = createUniqueAnalyticsDeviceFilter();
    let rowsProcessed = 0;
    await feedAnalyticsDatasetRows({
      snapshotId: datasetSnapshotId,
      devices: datasetSnapshotId ? undefined : analytics.devices,
      visitChunks: (snapshotId, visit) => database.forEachSnapshotChunk(snapshotId, visit, {
        onProgress: ({ phase, index, chunkCount, visitedDevices, deviceCount }) => {
          if (phase === "chunk-start") stage(`Чтение чанка ${index + 1}/${chunkCount} снимка объединения: ${visitedDevices.toLocaleString("ru-RU")} из ${deviceCount.toLocaleString("ru-RU")}…`);
          else if (phase === "chunk-result") stage(`Ответ IndexedDB для чанка ${index + 1}/${chunkCount} получен; обрабатываю…`);
        },
      }),
      isCurrent: () => state.analyticsRequests.isCurrent(revision),
      accept: async (chunk) => {
        const sourceRows = chunk.filter(matchesDashboard);
        const selectedChunk = sourceRows.filter(uniqueDevice);
        const pendingRowsProcessed = rowsProcessed + sourceRows.length;
        rowsProcessed = pendingRowsProcessed;
        if (!selectedChunk.length) return;
        await projectConfirmedAddresses(selectedChunk);
        datasetCollector.accept(selectedChunk);
        if (clusterQueryId) {
          stage(`Сохранение агрегатов выбранного снимка: ${pendingRowsProcessed.toLocaleString("ru-RU")} из ${Number(analytics.kpis.devices ?? analytics.current?.deviceCount ?? 0).toLocaleString("ru-RU")} устройств…`);
          await database.mergeAnalyticsAggregateBatches(clusterQueryId, {
            cluster: collectClusterBuckets(selectedChunk, clusterFields),
            ...collectAnalyticsBuckets(selectedChunk),
            ...collectTopologyBuckets(selectedChunk),
          });
        }
        rowsProcessed = pendingRowsProcessed;
        stage(`Сводки выбранного снимка: ${rowsProcessed.toLocaleString("ru-RU")} из ${Number(analytics.kpis.devices ?? analytics.current?.deviceCount ?? 0).toLocaleString("ru-RU")} устройств сохранены…`);
      },
    });
    if (!state.analyticsRequests.isCurrent(revision)) {
      return null;
    }
    stage("Завершение рейтингов, комнат и топологии…");
    dataset = datasetCollector.finish();
    dataset.sourceRowCount = rowsProcessed;
    if (clusterQueryId) {
      const metricNames = ["vendor", "model", "smartroom", "switch", "occupancy-room", "unassigned-vendor", "unassigned-model"];
      const [page, ...metricResults] = await Promise.all([
        database.analyticsAggregatePage(clusterQueryId, "cluster", { limit: 50 }),
        ...metricNames.map(async (metric) => ({ metric, rows: await database.analyticsAggregateTop(clusterQueryId, metric, 50) })),
      ]);
      const pageItems = page.rows.map((row) => ({ ...row.data, id: row.value, count: row.count }));
      const tops = Object.fromEntries(metricResults.map(({ metric, rows }) => [metric, rows]));
      dataset.unassignedVendors = tops["unassigned-vendor"].map((row) => ({ label: row.data?.label || row.value, value: row.count }));
      dataset.unassignedModels = tops["unassigned-model"].map((row) => ({ label: row.data?.label || row.value, value: row.count }));
      const countMetrics = ["known-vendor", "model", "room-identity", "smartroom", "switch", "occupancy-room", ...ANALYTICS_DISTINCT_METRICS];
      const counts = Object.fromEntries(await Promise.all(countMetrics.map(async (metric) => [metric, await database.analyticsAggregateCount(clusterQueryId, metric)])));
      dataset.clusters = {
        ...dataset.clusters,
        fields: clusterFields,
        items: pageItems,
        pageItems,
        page: 0,
        pageTotal: page.total,
        pageHasMore: page.hasMore,
        nextCursor: page.nextCursor,
        queryId: clusterQueryId,
        summary: { clusters: page.total, devices: dataset.summary.devices, largestCluster: page.rows[0]?.count || 0 },
      };
      applyAnalyticsAggregateView(dataset, { tops, counts });
      const switchPage = await database.analyticsAggregateRankedPage(clusterQueryId, "topology-switch", { limit: 20 });
      const topologyNodes = await loadTopologyAggregateNodes(clusterQueryId, switchPage.rows, 50);
      dataset.topology = {
        ...dataset.topology,
        nodes: topologyNodes,
        pageItems: topologyNodes,
        page: 0,
        pageTotal: switchPage.total,
        pageHasMore: switchPage.hasMore,
        firstCursor: switchPage.firstCursor,
        nextCursor: switchPage.nextCursor,
        queryId: clusterQueryId,
        summary: {
          ...dataset.topology.summary,
          switches: switchPage.total,
          ports: await database.analyticsAggregateCount(clusterQueryId, "topology-port-total"),
        },
      };
      stage("Сохранение рассчитанной сводки Dashboard…");
    }
    if (datasetSnapshotId) await database.saveAnalyticsCache(datasetCacheKey, historySignature, { snapshotId: datasetCacheSnapshotId, dataset }, 15, {
      scope,
      onProgress: ({ phase }) => {
        const labels = {
          started: "Сохранение сводки: открыта транзакция…",
          "serialize-start": "Сохранение сводки: подготовка к IndexedDB…",
          "serialize-complete": "Сохранение сводки: данные подготовлены…",
          "put-complete": "Сохранение сводки: запись принята IndexedDB…",
          "transaction-complete": "Сохранение сводки: транзакция завершена…",
          complete: "Сводка Dashboard сохранена…",
        };
        if (labels[phase]) stage(labels[phase]);
      },
    });
  } else if (dataset.clusters?.queryId) {
    const page = await database.analyticsAggregatePage(dataset.clusters.queryId, "cluster", { limit: 50 });
    dataset.clusters.pageItems = page.rows.map((row) => ({ ...row.data, id: row.value, count: row.count }));
    dataset.clusters.page = 0;
    dataset.clusters.pageTotal = page.total;
    dataset.clusters.pageHasMore = page.hasMore;
    dataset.clusters.nextCursor = page.nextCursor;
  }
  const expectedDevices = Number(analytics.kpis.devices ?? analytics.current?.deviceCount ?? analytics.devices?.length ?? 0);
  if (dataset.sourceRowCount !== expectedDevices) throw new Error("Аналитика снимка объединения остановлена: число прочитанных устройств не совпало с метаданными снимка");
  delete analytics.comparison.statusClassifier;
  return {
    weekly: history.weekly,
    snapshotChanges: history.snapshotChanges,
    snapshotChangeDates: metadata.slice(1).map(({ createdAt }) => createdAt),
    totals: history.totals,
    churn: history.churn,
    history: history.history,
    dataset,
  };
}

function scheduleAnalyticsDetails(analytics, revision, metadata, force) {
  $("#analyticsLoadingStatus").hidden = false;
  return runAnalyticsInStages({
    calculatePair: async () => analytics,
    calculateDetails: (pair) => calculateAnalyticsDetails(pair, revision, metadata, force),
    isCurrent: () => state.analyticsRequests.isCurrent(revision) && state.analytics === analytics,
    paintSummary: paintAnalyticsSummary,
    paintDetails: (pair, details) => {
      Object.assign(pair, details, { detailsReady: true });
      paintAnalyticsDetails(pair);
      $("#analyticsLoadingStatus").hidden = true;
      finishProgress("Аналитика рассчитана");
      renderTemporalStatistics(false).catch((error) => {
        if (state.analytics !== pair) return;
        $("#temporalTable").textContent = error?.message || "Не удалось рассчитать статистику по времени.";
      });
    },
    schedule: scheduleIdleAnalytics,
    onError: (error) => {
      state.analyticsAutoRefreshing = false;
      $("#analyticsLoadingStatus").hidden = true;
      showAnalyticsFallback(error, analytics.fallbackAnalytics);
    },
  });
}

async function ensureDashboardComparisonIndex(metadata, baselineMetadata, isCurrent = () => true, onProgress = () => {}) {
  if (!baselineMetadata) return { snapshotId: "", signature: "", restoredFieldCount: 0, ambiguousMatchCount: 0 };
  const sources = state.analyticsSnapshotScope.sources;
  const indexFor = (snapshot) => {
    const archiveId = sources.get(snapshot.id)?.archiveId;
    const signature = finalAnalyticsIndexSignature(snapshot);
    return archiveId
      ? { id: `__mac_analyzer_archive_index__:${archiveId}:${snapshot.id}`, signature: JSON.stringify([archiveId, signature]) }
      : { id: snapshot.id, signature };
  };
  const baselineIndex = metadata.indexOf(baselineMetadata);
  const baseline = indexFor(baselineMetadata);
  if (baselineIndex <= 0) {
    if (!await database.hasFinalAnalyticsIndex(baseline.id, baseline.signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION)) {
      await database.saveFinalAnalyticsIndexFromSnapshot(
        baseline.id,
        baseline.signature,
        (visit) => database.forEachSnapshotChunk(baselineMetadata.id, visit),
        compactComparisonDevice,
        FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
      );
    }
    return { snapshotId: baseline.id, signature: baseline.signature, restoredFieldCount: 0, ambiguousMatchCount: 0 };
  }

  const historyMetadata = metadata.slice(0, baselineIndex);
  const indexedSnapshotId = `__mac_analyzer_comparison_backfill__:${baseline.id}`;
  const indexedSignature = JSON.stringify([
    "comparison-backfill-index",
    baseline.signature,
    historyMetadata.map((snapshot) => indexFor(snapshot).signature),
  ]);
  let indexMetadata = await database.finalAnalyticsIndexMetadata(indexedSnapshotId, indexedSignature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION);
  for (let historyIndex = 0; !indexMetadata && historyIndex < historyMetadata.length; historyIndex += 1) {
    const snapshot = historyMetadata[historyIndex];
    const { id, signature } = indexFor(snapshot);
    onProgress({ stage: "history-index", processed: historyIndex, total: historyMetadata.length, snapshot });
    if (!await database.hasFinalAnalyticsIndex(id, signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION)) {
      await database.saveFinalAnalyticsIndexFromSnapshot(
        id,
        signature,
        (visit) => database.forEachSnapshotChunk(snapshot.id, visit),
        compactComparisonDevice,
        FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
      );
    }
    if (!isCurrent()) return null;
    onProgress({ stage: "history-index", processed: historyIndex + 1, total: historyMetadata.length, snapshot });
  }

  if (!indexMetadata) {
    const backfillStats = { restoredFieldCount: 0, ambiguousMatchCount: 0 };
    let backfillChunks = 0;
    const historyDeviceCount = historyMetadata.reduce((total, snapshot) => total + Number(snapshot.deviceCount || 0), 0);
    // Reuse compact historical lookup results across baseline chunks only for a
    // deliberately bounded history window. Larger histories keep the streaming
    // per-token lookup path and do not retain indexes for every old Final.
    const historicalIdentityLookupCache = historyMetadata.length <= 32 && historyDeviceCount <= 50_000 ? new Map() : null;
    await database.saveFinalAnalyticsIndexFromSnapshot(
      indexedSnapshotId,
      indexedSignature,
      (visit) => database.forEachSnapshotChunk(baselineMetadata.id, async (sourceChunk) => {
        onProgress({ stage: "backfill-chunk", phase: "start", processed: backfillChunks, total: Number(baselineMetadata.chunkCount || 0), snapshot: baselineMetadata });
        for (const device of sourceChunk) trimComparisonDeviceInPlace(device);
        const restored = await backfillComparisonDevices(
          sourceChunk,
          historyMetadata,
          (snapshotId, snapshotVisit) => database.forEachSnapshotChunk(snapshotId, snapshotVisit),
          {
            inPlace: true,
            historySnapshotsAscending: true,
            resolveSnapshotIdentityIndex: (snapshot, devices) => {
              const { id, signature } = indexFor(snapshot);
              return database.buildFinalAnalyticsIdentityIndex(id, signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, devices, historicalIdentityLookupCache);
            },
            onProgress: (progress) => onProgress({ stage: "backfill-history", ...progress }),
          },
        );
        backfillStats.restoredFieldCount += restored.restoredFieldCount;
        backfillStats.ambiguousMatchCount += restored.diagnostics.length;
        trimComparisonBaseline(restored.devices);
        await visit(restored.devices);
        backfillChunks += 1;
        onProgress({ stage: "backfill-chunk", phase: "complete", processed: backfillChunks, total: Number(baselineMetadata.chunkCount || 0), snapshot: baselineMetadata });
      }),
      null,
      FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
      backfillStats,
    );
    indexMetadata = await database.finalAnalyticsIndexMetadata(indexedSnapshotId, indexedSignature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION);
  }
  return {
    snapshotId: indexedSnapshotId,
    signature: indexedSignature,
    restoredFieldCount: Number(indexMetadata?.restoredFieldCount || 0),
    ambiguousMatchCount: Number(indexMetadata?.ambiguousMatchCount || 0),
  };
}

function syncDashboardComparisonControls() {
  const periodMode = $("#dashboardComparisonMode")?.value === "period";
  $("#dashboardPeriodSelectionControls").hidden = !periodMode;
  $("#dashboardSnapshotSelectionControls").hidden = periodMode;
}

function createDashboardRoomChangeAccumulator(database) {
  const queryId = `dashboard-room-changes:${crypto.randomUUID()}`;
  const metric = "room-change-member";
  return {
    queryId,
    pagedRoomChanges: true,
    retainPagedResults: true,
    async writeOrderedBatch(rows) {
      const roomOrders = await database.ensureAnalyticsRoomOrders(queryId, rows.map(({ data }) => data?.descriptor?.key));
      const orderedRows = rows.map((row) => ({
        ...row,
        data: { ...row.data, roomOrder: roomOrders.get(row.data.descriptor.key) },
      }));
      await database.mergeUniqueAnalyticsAggregateBatch(queryId, metric, orderedRows);
    },
    async writeSummaryBatch(rows) {
      const metrics = {};
      for (const row of rows) {
        if (!metrics[row.metric]) metrics[row.metric] = [];
        const { metric: metricName, ...stored } = row;
        metrics[metricName].push(stored);
      }
      await database.mergeAnalyticsAggregateBatches(queryId, metrics);
    },
    writeRoomChangeDetails: (rows) => database.mergeAnalyticsAggregateBatches(queryId, { "room-change-details": rows }),
    writeRoomRosterPositions: (rows) => database.mergeAnalyticsAggregateBatches(queryId, { "room-change-roster": rows }),
    writeRoomSwitchVotes: (rows) => database.mergeAnalyticsAggregateBatches(queryId, { "room-switch-votes": rows }),
    writeRoomSwitchSummaries: (rows) => database.mergeAnalyticsAggregateBatches(queryId, { "room-switch-anomaly-summary": rows }),
    writeRoomLocationEvidence: (metric, rows) => database.mergeAnalyticsRoomLocationEvidence(queryId, metric, rows),
    roomLocationEvidence: (metric, keys) => database.analyticsRoomLocationEvidence(queryId, metric, keys),
    writeAnalyticsBatches: (metrics) => database.mergeAnalyticsAggregateBatches(queryId, metrics),
    analyticsMetricCount: (metric) => database.analyticsAggregateCount(queryId, metric),
    async forEachAnalyticsMetric(metric, visit) {
      let after = null;
      while (true) {
        const page = await database.analyticsAggregatePage(queryId, metric, { after, limit: 500 });
        if (page.rows.length) await visit(page.rows);
        if (!page.hasMore) return;
        if (!page.nextCursor) throw new Error(`Агрегат Dashboard ${metric} не вернул курсор следующей страницы`);
        after = page.nextCursor;
      }
    },
    async forEachRoomSwitchVotes(visit) {
      let after = null;
      while (true) {
        const page = await database.analyticsAggregateValuePage(queryId, "room-switch-votes", { after, limit: 500 });
        if (page.rows.length) await visit(page.rows);
        if (!page.hasMore) return;
        if (!page.nextCursor) throw new Error("Индекс switch-IP не вернул курсор следующей страницы");
        after = page.nextCursor;
      }
    },
    async forEach(visit) {
      let after = null;
      while (true) {
        const page = await database.analyticsAggregatePage(queryId, metric, { after, limit: 500 });
        if (page.rows.length) await visit(page.rows);
        if (!page.hasMore) return;
        if (!page.nextCursor) throw new Error("Индекс покрытия помещений не вернул курсор следующей страницы");
        after = page.nextCursor;
      }
    },
    clear: () => database.clearAnalyticsAggregateQuery(queryId),
  };
}

function clearDashboardRoomChangeIndex(index) {
  if (!index?.queryId) return Promise.resolve();
  return database.clearAnalyticsAggregateQuery(index.queryId).catch(() => {});
}

const mainMacLedgerJobs = new WeakMap();

function updateDashboardKnownMainMacs() {
  const scope = state.analyticsSnapshotScope;
  const running = mainMacLedgerJobs.get(scope);
  if (running) return running;
  const job = (async () => {
    const latest = scope.snapshots.at(-1);
    const catalog = new Map(state.snapshotMetadata.map((snapshot) => [snapshot.id, snapshot]));
    for (const snapshot of scope.snapshots) catalog.set(snapshot.id, snapshot);
    const snapshots = [...catalog.values()].reverse();
    const host = $("#dashboardKnownMainMacs");
    let latestCount = latest?.mainUniqueMacs ?? null;
    const paint = async (calculating) => {
      const historical = await database.knownMainMacCount();
      if (state.analyticsSnapshotScope !== scope) return;
      const number = (value) => value == null ? "—" : value.toLocaleString("ru-RU");
      host.textContent = `Устройства · все известные MAC / последний Main · ${number(historical)} / ${number(latestCount)}${calculating ? " · пополняю счётчик по сохранённой истории…" : ""}`;
    };
    await paint(snapshots.length > 0);
    let indexed = 0;
    for (let offset = 0; offset < snapshots.length; offset += 100) {
      if (state.analyticsSnapshotScope !== scope) return;
      const page = snapshots.slice(offset, offset + 100);
      const counts = await database.mainMacLedgerProgress(page);
      for (const [index, snapshot] of page.entries()) {
        if (state.analyticsSnapshotScope !== scope) return;
        try {
          const count = counts[index] ?? await database.indexMainMacSnapshot(snapshot);
          if (snapshot.id === latest?.id && latestCount == null && Number.isSafeInteger(count)) latestCount = count;
          if (counts[index] == null) indexed += 1;
          if (indexed && indexed % 5 === 0 && counts[index] == null) await paint(true);
        } catch (error) {
          if (error?.code !== "SNAPSHOT_INTEGRITY") throw error;
        }
      }
    }
    await paint(false);
  })();
  mainMacLedgerJobs.set(scope, job);
  job.catch(() => mainMacLedgerJobs.delete(scope));
  return job;
}

async function renderAnalytics(force = false) {
  analyticsIdleScheduler.cancel();
  updateDashboardKnownMainMacs().catch(showError);
  const fallbackAnalytics = usableAnalyticsFallback(state.analytics);
  $("#analyticsHistoryFallback").hidden = true;
  $("#analyticsHistoryFallback").textContent = "";
  if (!state.analyticsSnapshotScope.snapshots.length) {
    invalidateAnalyticsRequests();
    const previousRoomChangeIndex = state.analytics?.roomChangeIndex;
    state.analytics = null;
    $(".analytics-groups").hidden = true;
    $("#dashboardFleetTrend").hidden = true;
    setChartState($("#totalChart"), "Нет снимков для графика.");
    clearDashboardRoomChangeIndex(previousRoomChangeIndex);
    displayedDashboard = null;
    $("#analyticsKpis").textContent = state.analyticsSnapshotScope.hidden.size
      ? "Нет текущих снимков для аналитики. Подтяните архивы или выполните новое объединение."
      : "Сначала выполните обогащение.";
    $("#analyticsHistoryKpis").innerHTML = "";
    $("#datasetOverview").innerHTML = "";
    $("#dashboardDistinctPanel").hidden = true;
    $("#changeTable").innerHTML = "";
    $("#analyticsLoadingStatus").hidden = true;
    return;
  }
  if (state.analytics && !force) {
    const revision = state.analyticsRequests.begin();
    if (state.analytics.detailsReady) {
      paintAnalyticsDetails(state.analytics);
      return;
    }
    const cachedMetadata = state.analyticsSnapshotScope.snapshots;
    return scheduleAnalyticsDetails(state.analytics, revision, cachedMetadata, false);
  }
  const revision = state.analyticsRequests.begin();
  const metadata = state.analyticsSnapshotScope.snapshots;
  const historySignature = snapshotHistorySignature(metadata, { snapshotsAscending: true });
  const totals = buildSnapshotTotalSeries(metadata, { snapshotsAscending: true });
  const snapshotDates = metadata.map(({ createdAt }) => createdAt);
  $("#dashboardFleetTrend").hidden = false;
  drawFinalTotalsTrend($("#totalChart"), totals, snapshotDates);
  const pair = resolveDashboardSnapshotPair(metadata, {
    comparisonMode: $("#dashboardComparisonMode").value,
    comparisonDateFrom: $("#dashboardComparisonDateFrom").value,
    comparisonDateTo: $("#dashboardComparisonDateTo").value,
    baseSnapshotId: $("#baseSnapshotSelect").value,
    currentSnapshotId: $("#currentSnapshotSelect").value,
  });
  $("#baseSnapshotSelect").value = pair.baselineId;
  $("#currentSnapshotSelect").value = pair.comparisonId;
  const currentMetadata = metadata.find((item) => item.id === pair.comparisonId) || metadata.at(-1);
  const currentIndex = currentMetadata ? metadata.indexOf(currentMetadata) : -1;
  const previousMetadata = metadata.find((item) => item.id === pair.baselineId) || metadata[currentIndex - 1];
  const loadingStatus = $("#analyticsLoadingStatus");
  loadingStatus.hidden = false;
  loadingStatus.textContent = "Подготовка индекса сравнения…";
  const previousIndex = await ensureDashboardComparisonIndex(metadata, previousMetadata, () => state.analyticsRequests.isCurrent(revision), (progress) => {
    if (!state.analyticsRequests.isCurrent(revision)) return;
    if (progress.stage === "history-index") {
      loadingStatus.textContent = `Подготовка истории сравнения · ${progress.processed} из ${progress.total}: ${progress.snapshot?.name || progress.snapshot?.id || "снимок объединения"}`;
    } else if (progress.stage === "backfill-history") {
      loadingStatus.textContent = `Восстановление baseline по истории · снимок объединения ${progress.snapshotIndex} из ${progress.snapshotCount} · ${progress.phase === "complete" ? "завершён" : "обработка"} · ${Number(progress.deviceCount).toLocaleString("ru-RU")} устройств`;
    } else if (progress.stage === "backfill-chunk") {
      loadingStatus.textContent = `Подготовка baseline · блок ${progress.processed} из ${progress.total} ${progress.phase === "complete" ? "готов" : "обрабатывается"}`;
    }
  });
  if (!previousIndex) return;
  if (!state.analyticsRequests.isCurrent(revision)) return;
  const previous = { ...(previousMetadata || {}), devices: [], deviceCount: Number(previousMetadata?.deviceCount || 0) };
  const historyBackfill = {
    restoredFields: previousIndex.restoredFieldCount,
    ambiguousMatches: previousIndex.ambiguousMatchCount,
  };
  const dashboardFilters = state.analyticsDashboardSettings.filters;
  const deviceMatches = createDashboardDeviceMatcher(dashboardFilters);
  const dashboardIdentityLookupCache = new Map();
  const current = currentMetadata || { id: "", createdAt: "", deviceCount: 0, chunkCount: 0 };
  const builtAnalytics = await buildAnalyticsPairFromChunks(previous, current,
    (visit) => currentMetadata?.id
      ? database.forEachSnapshotChunk(currentMetadata.id, visit, {
        onProgress: ({ phase, index, chunkCount }) => {
          if (phase === "chunk-start") loadingStatus.textContent = `Чтение текущего снимка объединения · блок ${index + 1} из ${chunkCount}`;
          else if (phase === "chunk-ready") loadingStatus.textContent = `Обработка текущего снимка объединения · блок ${index + 1} из ${chunkCount}`;
        },
      })
      : Promise.resolve(current),
    {
      deviceMatches,
      dashboardStatus: dashboardFilters.status,
      includeAbsentPositionMask: dashboardFilters.status === "missing",
      includeCurrentStatusMask: dashboardFilters.status === "changed" || dashboardFilters.status === "unchanged",
      resolveIdentityChunk: previousIndex.snapshotId
        ? (chunk) => database.buildFinalAnalyticsIdentityIndex(previousIndex.snapshotId, previousIndex.signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, chunk, dashboardIdentityLookupCache)
        : null,
      visitPreviousChunks: previousIndex.snapshotId
        ? (visit) => database.forEachFinalAnalyticsIndexChunk(previousIndex.snapshotId, previousIndex.signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, visit)
        : null,
      previousDeviceCount: previous.deviceCount,
      releasePreviousDevices: true,
      roomChangeAccumulator: createDashboardRoomChangeAccumulator(database),
      isCurrent: () => state.analyticsRequests.isCurrent(revision),
      onProgress: ({ phase, pass, passes, label, processed, total }) => {
        const status = $("#analyticsLoadingStatus");
        status.hidden = false;
        status.textContent = phase === "start"
          ? `${label} · этап ${pass} из ${passes}…`
          : `${label} · этап ${pass} из ${passes}: ${Number(processed).toLocaleString("ru-RU")} из ${Number(total).toLocaleString("ru-RU")}`;
      },
    });
  if (!builtAnalytics) return;
  if (!state.analyticsRequests.isCurrent(revision)) {
    await clearDashboardRoomChangeIndex(builtAnalytics.roomChangeIndex);
    return;
  }
  const roomSnapshot = metadata.find(({ id }) => id === state.activeSnapshot?.id) || metadata.at(-1);
  let unassignedPage;
  try {
    unassignedPage = await database.loadSnapshotUnassignedRoomPage(roomSnapshot.id, { filters: dashboardFilters });
  } catch (error) {
    await clearDashboardRoomChangeIndex(builtAnalytics.roomChangeIndex);
    throw error;
  }
  if (!state.analyticsRequests.isCurrent(revision)) {
    await clearDashboardRoomChangeIndex(builtAnalytics.roomChangeIndex);
    return;
  }
  builtAnalytics.unassignedSnapshot = { id: roomSnapshot.id, name: roomSnapshot.name };
  builtAnalytics.unassignedPage = unassignedPage;
  builtAnalytics.kpis.withoutRoom = unassignedPage.total;
  const previousRoomChangeIndex = state.analytics?.roomChangeIndex;
  renderDashboardFilterOptions([], builtAnalytics.dashboardFilterOptions);
  // The pair summary keeps no current device projection; later details reread bounded Final chunks.
  const missingPositionMask = dashboardFilters.status === "missing" ? builtAnalytics.comparison.absentPositionMask : null;
  const currentStatusMask = dashboardFilters.status === "changed" || dashboardFilters.status === "unchanged" ? builtAnalytics.comparison.currentStatusMask : null;
  delete builtAnalytics.comparison.absentPositionMask;
  delete builtAnalytics.comparison.currentStatusMask;
  const analytics = releaseDashboardCurrentDevices(builtAnalytics);
  analytics.dashboardFilters = dashboardFilters;
  analytics.unassignedPositionMask = missingPositionMask || currentStatusMask;
  analytics.comparisonPairSignature = JSON.stringify([historySignature, previousMetadata?.id || "", currentMetadata?.id || "", dashboardFilters]);
  analytics.totals = totals;
  analytics.snapshotDates = snapshotDates;
  state.analyticsClusterPage = 0;
  state.analyticsClusterCursors = [null];
  state.analyticsTopologyPage = 0;
  state.analyticsTopologyPortPages = {};
  state.analyticsTopologyDevicePages = {};
  state.analyticsTopologyDevicePageData = {};
  state.analyticsTopologyUnassignedPage = 0;
  state.analyticsTopologyUnassignedPageData = null;
  state.analyticsRoomCoveragePages = {};
  state.analyticsRoomCoverageRequests.clear();
  state.analyticsRoomCoverageSnapshotId = currentMetadata?.id || "";
  state.analyticsRoomCoverageList = null;
  state.analyticsRoomCoverageListRequest += 1;
  analytics.historyBackfill = historyBackfill;
  analytics.fallbackAnalytics = fallbackAnalytics;
  analytics.detailsReady = false;
  state.analytics = analytics;
  if (previousRoomChangeIndex?.queryId !== analytics.roomChangeIndex?.queryId) {
    await clearDashboardRoomChangeIndex(previousRoomChangeIndex);
  }
  scheduleAnalyticsDetails(analytics, revision, metadata, force);
}

function showAnalyticsFallback(error, candidate = state.analytics) {
  const fallback = usableAnalyticsFallback(candidate);
  const status = $("#analyticsHistoryFallback");
  if (fallback) {
    state.analytics = fallback;
    paintAnalyticsDetails(fallback);
    status.textContent = "Обновление не удалось. Показан последний успешно рассчитанный полный Dashboard; повторите обновление после восстановления IndexedDB.";
  } else {
    status.textContent = "Полный Dashboard пока недоступен. Дождитесь восстановления IndexedDB и обновите аналитику.";
  }
  status.hidden = false;
  showError(error);
}

async function runDataQualityAnalysis() {
  if (!isEngineerActive()) throw new Error("Для проверки качества войдите в инженерный режим");
  const snapshotId = $("#currentSnapshotSelect").value || state.analytics?.current?.id || "";
  const snapshot = state.analyticsSnapshotScope.snapshots.find((item) => item.id === snapshotId);
  if (!snapshot) throw new Error("Выберите снимок объединения для анализа качества данных");
  const scope = state.analyticsSnapshotScope;
  const button = $("#runDataQualityButton");
  const status = $("#dataQualityStatus");
  const output = $("#dataQualityReport");
  const accumulator = createDataQualityAccumulator();
  let read = 0;
  button.disabled = true;
  output.replaceChildren();
  try {
    status.textContent = "Локальная проверка снимок объединения «" + (snapshot.name || snapshot.id) + "»…";
    await database.forEachSnapshotChunk(snapshot.id, (chunk) => {
      accumulator.accept(chunk);
      read += chunk.length;
      if (state.analyticsSnapshotScope !== scope) return false;
      status.textContent = "Проверено " + read.toLocaleString("ru-RU") + " из " + snapshot.deviceCount.toLocaleString("ru-RU") + " устройств…";
    });
    if (state.analyticsSnapshotScope !== scope) return;
    const report = accumulator.finish();
    const savedReport = await database.saveDataQualityReport(snapshot, report);
    const issueRows = report.issues.map((issue) => "<li><strong>" + escapeHtml(issue.title) + "</strong> · " + escapeHtml(issue.count.toLocaleString("ru-RU")) + " · " + escapeHtml(issue.severity) + "<br>" + escapeHtml(issue.recommendation) + "</li>").join("");
    const recommendations = report.recommendations.map((recommendation) => "<li>" + escapeHtml(recommendation) + "</li>").join("");
    const labels = { vendor: "Производитель", manufacturer: "Производитель", model: "Модель", address: "Адрес", ip: "IP устройства", room: "Помещение", switchIp: "IP коммутатора", switchPort: "Порт" };
    const coverageRows = Object.entries(report.fieldCoverage).map(([key, coverage]) => "<tr><th scope=\"row\">" + labels[key] + "</th><td>" + coverage.filled.toLocaleString("ru-RU") + " / " + coverage.total.toLocaleString("ru-RU") + "</td><td>" + coverage.percent.toFixed(1) + "%</td></tr>").join("");
    const parts = [
      "<h4>Final: " + escapeHtml(snapshot.name || snapshot.id) + "</h4>",
      "<p>Оценка качества: <strong>" + report.score.toLocaleString("ru-RU") + " / 100 · " + report.grade + "</strong></p>",
      "<p>Устройств: <strong>" + report.summary.devices.toLocaleString("ru-RU") + "</strong> · повторные MAC: <strong>" + report.summary.duplicates.toLocaleString("ru-RU") + "</strong> · заполненность: <strong>" + report.summary.completeness.toLocaleString("ru-RU") + "%</strong> · источников: <strong>" + report.summary.sources.toLocaleString("ru-RU") + "</strong></p>",
      report.issues.length ? "<h4>Обнаруженные проблемы</h4><ul>" + issueRows + "</ul>" : "<p class=\"notice\">" + (report.devices ? "Качество данных хорошее. Проблем не обнаружено." : "В выбранном снимке объединения нет устройств для проверки.") + "</p>",
      recommendations ? "<h4>Рекомендации</h4><ul>" + recommendations + "</ul>" : "",
      coverageRows ? "<div class=\"table-scroll\"><table class=\"data-table\"><caption>Заполненность полей полного снимок объединения</caption><thead><tr><th>Поле</th><th>Заполнено</th><th>Доля</th></tr></thead><tbody>" + coverageRows + "</tbody></table></div>" : "",
    ];
    output.innerHTML = parts.join("");
    status.textContent = "Проверка завершена и сохранена · " + report.devices.toLocaleString("ru-RU") + " устройств · " + report.issues.length.toLocaleString("ru-RU") + " проблем · " + new Date(savedReport.createdAt).toLocaleString("ru-RU");
    await renderDataQualityHistory(0);
    finishProgress("Локальный анализ качества данных завершён");
    return report;
  } finally {
    button.disabled = false;
  }
}

async function renderDataQualityHistory(offset = state.dataQualityHistoryOffset) {
  const host = $("#dataQualityHistory");
  if (!host) return;
  const requestId = ++state.dataQualityHistoryRequestId;
  const page = await database.dataQualityReportsPage({ offset, limit: 20, scope: state.analyticsSnapshotScope });
  if (requestId !== state.dataQualityHistoryRequestId) return;
  state.dataQualityHistoryOffset = page.offset;
  const panel = $("#dataQualityPanel");
  if (panel) panel.dataset.historyLoaded = "true";
  const status = $("#dataQualityHistoryStatus");
  const previous = $("#dataQualityHistoryPreviousButton");
  const next = $("#dataQualityHistoryNextButton");
  if (status) status.textContent = page.total
    ? `${(page.offset + 1).toLocaleString("ru-RU")}–${(page.offset + page.rows.length).toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")}`
    : "0 отчётов";
  if (previous) previous.disabled = !page.hasPrevious;
  if (next) next.disabled = !page.hasNext;
  if (!page.rows.length) {
    host.textContent = "Сохранённых отчётов пока нет.";
    return;
  }
  const rows = page.rows.map((record) => "<tr><td>" + escapeHtml(new Date(record.createdAt).toLocaleString("ru-RU")) + "</td><td>" + escapeHtml(record.snapshotName) + "</td><td>" + escapeHtml(record.score.toLocaleString("ru-RU") + " / 100") + "</td><td>" + escapeHtml(record.grade) + "</td><td>" + escapeHtml(record.report.summary?.devices?.toLocaleString("ru-RU") || "0") + "</td></tr>").join("");
  host.innerHTML = "<table class=\"data-table\"><caption>Отчёты качества " + escapeHtml((page.offset + 1).toLocaleString("ru-RU")) + "–" + escapeHtml((page.offset + page.rows.length).toLocaleString("ru-RU")) + " из " + escapeHtml(page.total.toLocaleString("ru-RU")) + "</caption><thead><tr><th>Дата</th><th>снимок объединения</th><th>Оценка</th><th>Класс</th><th>Устройства</th></tr></thead><tbody>" + rows + "</tbody></table>";
}

async function renderTemporalStatistics(force = false) {
  const period = $("#temporalPeriodSelect").value || "day";
  const rangeDays = Number($("#temporalRangeSelect").value || 30);
  const allSnapshots = state.analyticsSnapshotScope.snapshots;
  const { scope, signature } = analyticsCacheScope(allSnapshots);
  const snapshots = selectTemporalSnapshotWindow(allSnapshots, { rangeDays, snapshotsAscending: true });
  const historyFilters = {
    query: state.analyticsDashboardSettings.filters.query,
    manufacturer: state.analyticsDashboardSettings.filters.manufacturer,
    room: state.analyticsDashboardSettings.filters.room,
  };
  const filtersSignature = JSON.stringify(historyFilters);
  const windowSignature = JSON.stringify([signature, snapshots[0]?.id || "", snapshots.at(-1)?.id || "", filtersSignature]);
  const requestKey = JSON.stringify([state.temporalDataRevision, signature, filtersSignature, period, rangeDays, windowSignature, Boolean(force)]);
  return reuseInFlightRequest(state.temporalStatisticsRequests, requestKey, async () => {
  const revision = ++state.temporalRevision;
  if (state.temporalStatistics && state.temporalStatisticsWindowSignature === windowSignature && !force) return paintTemporalStatistics(state.temporalStatistics);
  state.temporalStatistics = null;
  state.temporalStatisticsWindowSignature = "";
  $("#temporalSummary").replaceChildren();
  $("#temporalChart").hidden = true;
  $("#temporalTable").classList.add("empty");
  $("#temporalTable").textContent = "Пересчёт статистики по выбранным фильтрам…";
  $("#exportTemporalCsvButton").disabled = true;
  const cacheKey = `temporal-${period}-${rangeDays}:${filtersSignature}`;
  const temporalLoading = $("#analyticsLoadingStatus");
  const temporalStage = (message) => {
    if (temporalLoading && !temporalLoading.hidden && message) temporalLoading.textContent = message;
  };
  if (!force) {
    temporalStage("Временная статистика: проверка локального кеша…");
    const cached = await database.loadAnalyticsCache(cacheKey, signature, 1);
    if (revision !== state.temporalRevision) return;
    if (cached?.windowSignature === windowSignature) {
      state.temporalStatistics = cached.result;
      state.temporalStatisticsWindowSignature = windowSignature;
      paintTemporalStatistics(cached.result);
      return;
    }
  }
  if (!snapshots.length) {
    $("#temporalSummary").innerHTML = "";
    $("#temporalChart").hidden = true;
    $("#temporalTable").classList.add("empty");
    $("#temporalTable").textContent = `За последние ${rangeDays} дней снимков объединения нет. В истории ${state.analyticsSnapshotScope.snapshots.length} снимков. Выберите больший диапазон.`;
    $("#exportTemporalCsvButton").disabled = true;
    state.temporalStatistics = null;
    state.temporalStatisticsWindowSignature = windowSignature;
    return;
  }
  // Every calculation has a unique query ID and removes its own disk-backed
  // scratch records in finally. Scanning the entire temporal scratch prefix
  // here made an otherwise bounded render block behind unrelated stale sets.
  temporalStage(`Временная статистика: подготовка ${snapshots.length} снимок объединения…`);
  const accumulator = new TemporalStatisticsAccumulator(period, {
    deviceMatches: historyFilters.query || historyFilters.manufacturer || historyFilters.room
      ? createDashboardDeviceMatcher(historyFilters)
      : null,
    macStore: database,
    queryId: `temporal:${crypto.randomUUID()}`,
    onStoreProgress: (phase, count) => {
      const labels = {
        opening: "открытие хранилища", transaction: "транзакция создана", queued: "запросы добавлены", committed: "транзакция завершена",
        "count-period": "подсчёт MAC периода", "compare-period": "сравнение MAC периодов", "compared-period": "сравнение периода завершено", "count-ever": "подсчёт уникальных MAC",
      };
      temporalStage(`Временная статистика: ${labels[phase] || phase}, ${count} MAC…`);
    },
  });
  try {
    for (let index = 0; index < snapshots.length; index += 1) {
      const snapshot = snapshots[index];
      temporalStage(`Временная статистика: чтение снимок объединения ${index + 1} из ${snapshots.length}…`);
      if (force) progress(index / snapshots.length * 92, `снимок объединения ${index + 1} из ${snapshots.length}`, "Статистика по времени");
      await accumulator.startSnapshot(snapshot);
      if (revision !== state.temporalRevision) return;
      const chunkCount = Math.max(1, Number(snapshot.chunkCount) || Math.ceil(Number(snapshot.deviceCount || 0) / 500));
      await database.forEachSnapshotChunk(snapshot.id, async (devices, chunkIndex) => {
        if (revision !== state.temporalRevision) return false;
        await accumulator.observeChunk(devices);
        const chunkNumber = chunkIndex + 1;
        const percent = ((index + chunkNumber / chunkCount) / snapshots.length) * 92;
        const detail = `снимок объединения ${index + 1} из ${snapshots.length}, блок ${chunkNumber} из ${chunkCount}`;
        if (force) progress(percent, detail, "Статистика по времени");
        if (temporalLoading && !temporalLoading.hidden && temporalLoading.textContent.startsWith("Временная статистика:")) {
          temporalLoading.textContent = `Временная статистика: ${detail} сохранён…`;
        }
        return true;
      }, {
        onProgress: ({ phase, index: chunkIndex, chunkCount, visitedDevices, deviceCount }) => {
          if (phase === "chunk-start") temporalStage(`Временная статистика: чтение блока ${chunkIndex + 1} из ${chunkCount}, снимок объединения ${index + 1}/${snapshots.length} (${visitedDevices}/${deviceCount})…`);
          else if (phase === "chunk-result") temporalStage(`Временная статистика: блок ${chunkIndex + 1} получен; подготовка MAC…`);
          else if (phase === "chunk-ready") temporalStage(`Временная статистика: запись MAC блока ${chunkIndex + 1} из ${chunkCount}…`);
        },
      });
      accumulator.endSnapshot();
      if (revision !== state.temporalRevision) return;
    }
    temporalStage("Временная статистика: сверка наборов MAC и подсчёт итогов…");
    const result = await accumulator.finish();
    if (revision !== state.temporalRevision) return;
    temporalStage("Временная статистика: сохранение локального кеша…");
    await database.saveAnalyticsCache(cacheKey, signature, { windowSignature, result }, 1, { scope });
    if (revision !== state.temporalRevision) return;
    state.temporalStatistics = result;
    state.temporalStatisticsWindowSignature = windowSignature;
    paintTemporalStatistics(result);
    if (force) finishProgress("Временная статистика рассчитана");
  } finally {
    temporalStage("Временная статистика: очистка временных MAC-индексов…");
    await accumulator.cleanup(({ phase, removed }) => temporalStage(phase === "start"
      ? `Временная статистика: очистка временных MAC-индексов · удалено ${Number(removed).toLocaleString("ru-RU")}`
      : `Временная статистика: удалено временных MAC-записей ${Number(removed).toLocaleString("ru-RU")}`));
  }
  });
}

function paintTemporalStatistics(result) {
  const { summary, periods } = result;
  const summaries = [
    ["Периодов", summary.periods], ["Снимков", summary.snapshots], ["Уникальных MAC", summary.uniqueMacs],
    ["Последний снимок", summary.latestDeviceCount], ["Максимум", summary.maxDevices],
  ];
  $("#temporalSummary").innerHTML = summaries.map(([label, value]) => `<article class="kpi"><span>${label}</span><strong>${Number(value).toLocaleString("ru-RU")}</strong></article>`).join("");
  const chart = $("#temporalChart");
  chart.hidden = false;
  drawBars(chart, periods.map((row) => ({ label: row.period, value: row.uniqueMacs })));
  $("#temporalTable").classList.remove("empty");
  const columns = [
    ["period", "Период"], ["snapshotCount", "Снимков"], ["latestDeviceCount", "Последний снимок"], ["maxDevices", "Максимум"],
    ["uniqueMacs", "Уникальных MAC"], ["added", "Новые MAC"], ["removed", "Исчезли MAC"], ["vendors", "Производителей"], ["rooms", "Помещений"],
  ];
  $("#temporalTable").innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr>${columns.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}<th>Источники</th><th>История запусков</th></tr></thead><tbody>${periods.map((row) => `<tr>${columns.map(([field]) => `<td>${escapeHtml(row[field])}</td>`).join("")}<td>${escapeHtml(row.sources.join("; ") || "—")}</td><td>${row.snapshots.map((snapshot) => `<div>${escapeHtml(snapshot.createdAt ? new Date(snapshot.createdAt).toLocaleString("ru-RU") : "Без даты")} · ${escapeHtml(snapshot.name || snapshot.id)} · ${snapshot.deviceCount} устройств · ${(snapshot.processingTimeMs / 1000).toFixed(2)} с</div>`).join("")}</td></tr>`).join("")}</tbody></table></div>`;
  $("#exportTemporalCsvButton").disabled = false;
}

function pagedComparisonMarkup(viewId, comparison, offset = 0) {
  return comparisonContent(comparison, { viewId, offset, limit: 100 });
}

function pagedComparisonContent(comparison) {
  state.comparisonViews.clear();
  const viewId = `comparison-${++state.comparisonViewSequence}`;
  state.comparisonViews.set(viewId, comparison);
  return pagedComparisonMarkup(viewId, comparison);
}

function loadMoreComparison(button) {
  const viewId = button.dataset.comparisonMore;
  const comparison = state.comparisonViews.get(viewId);
  const page = button.closest("[data-comparison-page]");
  if (!comparison || !page || page.dataset.comparisonPage !== viewId) {
    showError(new Error("Список изменений устарел. Пересчитайте аналитику."));
    return;
  }
  page.innerHTML = pagedComparisonMarkup(viewId, comparison, Number(button.dataset.nextOffset));
}

async function loadIdentityDiagnosticsMarkup(analytics, offset = 0) {
  if (!analytics?.current?.id) {
    const comparison = analytics?.comparison || {};
    const ambiguous = comparison.ambiguous || [];
    const identityConflicts = comparison.identityConflicts || [];
    return ambiguous.length || identityConflicts.length
      ? pagedComparisonContent({ modified: [], ambiguous, identityConflicts })
      : "";
  }
  const expected = Number(analytics?.comparison?.ambiguousCount || 0) + Number(analytics?.comparison?.identityConflictCount || 0);
  if (!expected) return "";
  const page = await loadDashboardComparisonPage(analytics, "identityDiagnostics", offset, 100);
  if (!page || state.analytics !== analytics) return "";
  if (page.total !== expected) throw new Error("Число диагностик идентичности не совпало с точным сравнением выбранных снимок объединения");
  return comparisonDiagnosticsPageContent(page);
}

function normalizeChangeReportSettings(settings = {}) {
  const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
  return {
    mode: settings.mode === "period" ? "period" : "snapshots",
    from: validDate(settings.from),
    to: validDate(settings.to),
  };
}

function defaultChangeReportRange() {
  const snapshots = state.analyticsSnapshotScope.snapshots;
  const latest = Date.parse((snapshots.find(({ id }) => id === state.activeSnapshot?.id) || snapshots.at(-1))?.createdAt || "");
  const end = Number.isFinite(latest) ? new Date(latest) : new Date();
  const start = new Date(end.getTime() - 29 * 86_400_000);
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

function applyChangeReportControls() {
  const period = state.changeReportSettings.mode === "period";
  $("#changeReportModeSelect").value = state.changeReportSettings.mode;
  $("#changeReportFrom").value = state.changeReportSettings.from;
  $("#changeReportTo").value = state.changeReportSettings.to;
  $("#changePeriodControls").hidden = !period;
  $("#changeSnapshotControls").hidden = period;
}

async function saveChangeReportSettings(settings) {
  state.changeReportSettings = normalizeChangeReportSettings(settings);
  await database.setSetting("changeReportSettings", state.changeReportSettings);
  applyChangeReportControls();
}

function periodHistoryFilters(category, settings = state.changeReportSettings, dashboardFilters = state.analyticsDashboardSettings.filters) {
  const filters = {
    from: settings.from,
    to: settings.to,
    query: dashboardFilters.query,
    manufacturer: dashboardFilters.manufacturer,
    room: dashboardFilters.room,
  };
  if (category === "critical") filters.severity = "critical";
  else if (category === "added") filters.type = "added";
  else if (category === "absent") filters.type = "absent";
  else if (category === "modified") filters.type = "modified";
  return filters;
}

async function renderPeriodChangeCategory(category = state.comparisonChangeCategory) {
  const settings = state.changeReportSettings;
  if (!settings.from || !settings.to) return;
  if (settings.from > settings.to) throw new Error("Начальная дата позже конечной");
  const dashboardFilters = normalizeAnalyticsDashboardSettings({ filters: state.analyticsDashboardSettings.filters }).filters;
  const signature = JSON.stringify([settings.from, settings.to, dashboardFilters.query, dashboardFilters.manufacturer, dashboardFilters.room, state.temporalDataRevision]);
  const view = state.periodChangePage;
  if (view.category !== category || state.periodChangeSummary?.signature !== signature) {
    state.periodChangePage = { category, cursor: null, previous: [], page: null, requestId: view.requestId };
  }
  const requestId = state.periodChangePage.requestId + 1;
  state.periodChangePage.requestId = requestId;
  try {
    if (state.periodChangeSummary?.signature !== signature) {
      const counts = await database.historyChangeCategoryCounts(periodHistoryFilters("", settings, dashboardFilters), { scope: state.analyticsSnapshotScope });
      if (requestId !== state.periodChangePage.requestId) return;
      state.periodChangeSummary = { signature, counts };
    }
    const current = state.periodChangePage;
    const page = await database.historySearchPage(periodHistoryFilters(category, settings, dashboardFilters), { cursor: current.cursor, limit: 100, scope: state.analyticsSnapshotScope });
    if (requestId !== state.periodChangePage.requestId) return;
    state.periodChangePage = { ...state.periodChangePage, page };
    const counts = state.periodChangeSummary.counts;
    const tabs = `<div class="change-category-tabs" role="tablist" aria-label="Категории изменений">${CHANGE_CATEGORIES.map((key) => `<button type="button" class="button secondary ${category === key ? "active-filter" : ""}" role="tab" aria-controls="analyticsChangeEventsPanel" aria-selected="${category === key}" tabindex="${category === key ? "0" : "-1"}" data-change-category="${key}">${CHANGE_CATEGORY_LABELS[key]} <strong>${counts[key].toLocaleString("ru-RU")}</strong></button>`).join("")}</div>`;
    const rows = page.rows.map((event) => {
      const type = normalizeChangeType(event.type);
      const oldValue = event.oldValue ?? event.before;
      const newValue = event.newValue ?? event.after;
      const fieldLabel = event.label || event.field || event.fieldLabel || "Устройство";
      const severity = isCriticalHistoryChange(type, event.field || event.label || event.fieldLabel, oldValue, newValue) ? "critical" : type === "added" ? "low" : "other";
      const eventLabel = type === "added" ? "Добавлено" : type === "absent" ? "Отсутствует" : "Изменено";
      const detail = `${fieldLabel}: ${oldValue || "—"} → ${newValue || "—"}`;
      const identity = event.mac || event.device?.mac || event.deviceId || event.device?.id || "—";
      return `<tr><td><span class="severity-badge severity-${severity}">${severity === "critical" ? "Критическое" : severity === "low" ? "Низкое" : "Другое"}</span></td><td>${eventLabel}</td><td>${escapeHtml(identity)}</td><td>${escapeHtml(event.device?.room || "—")}</td><td>${escapeHtml(detail)}</td><td>${escapeHtml(event.source || "История снимков объединения")}</td></tr>`;
    }).join("");
    const pageNumber = state.periodChangePage.previous.length + 1;
    const pager = page.total > 100 ? `<div class="action-row"><span class="muted">Страница ${pageNumber} · показано ${page.rows.length.toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-period-change-page="previous" ${state.periodChangePage.previous.length ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-period-change-page="next" ${page.hasMore ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Событий: ${page.total.toLocaleString("ru-RU")}</p>`;
    const body = rows ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>Важность</th><th>Тип</th><th>MAC / ID</th><th>Помещение</th><th>Изменение</th><th>Источник</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}` : '<p class="empty">За выбранный период событий в истории нет.</p><button type="button" class="button secondary" data-use-snapshot-change-report>Показать изменения между выбранными снимками</button>';
    const periodLabel = `<p class="muted">История за период ${settings.from} — ${settings.to} · ${page.total.toLocaleString("ru-RU")} событий</p>`;
    $("#changeTable").innerHTML = `${tabs}<div id="analyticsChangeEventsPanel" role="tabpanel" aria-label="${CHANGE_CATEGORY_LABELS[category]}">${periodLabel}${body}</div>`;
  } catch (error) {
    if (requestId === state.periodChangePage.requestId) throw error;
  }
}

async function renderAnalyticsUnchangedPage(analytics = state.analytics, offset = 0, dialog = false) {
  if (!analytics?.comparison) return;
  if (dialog) showDialog($("#detailsDialog"), "Без изменений", '<p class="muted" role="status">Сравнение выбранных снимок объединения…</p>');
  const result = await loadDashboardUnchangedPage(analytics, offset, 100);
  if (!result || state.analytics !== analytics) return;
  const expected = Number(analytics.comparison.unchangedCount || 0);
  if (result.total !== expected) throw new Error("Список без изменений не совпал со счётчиком выбранной пары снимок объединения");
  const rows = result.devices.map((device) => `<tr><td>${escapeHtml(device.mac || device.deviceId || device.serial || "—")}</td><td>${escapeHtml(device.manufacturer || "—")}</td><td>${escapeHtml(device.model || "—")}</td><td>${escapeHtml(device.room || "—")}</td><td>${escapeHtml(device.ip || "—")}</td></tr>`).join("");
  const pageAttribute = dialog ? "data-analytics-unchanged-page" : "data-unchanged-page";
  const pager = result.total > result.limit ? `<div class="action-row"><span class="muted">Показано ${Math.min(result.offset + result.devices.length, result.total).toLocaleString("ru-RU")} из ${result.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" ${pageAttribute}="${Math.max(0, result.offset - result.limit)}" ${result.offset ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" ${pageAttribute}="${result.offset + result.limit}" ${result.hasNext ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Устройств: ${result.total.toLocaleString("ru-RU")}</p>`;
  const body = rows ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>MAC / ID</th><th>Производитель</th><th>Модель</th><th>Помещение</th><th>IP</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}` : '<p class="empty">Неизменившихся устройств нет.</p>';
  if (dialog) $("#detailsDialog [data-dialog-content]").innerHTML = body;
  else $("#changeTable").innerHTML = `<h3>Без изменений</h3>${body}`;
}
async function renderAnalyticsModifiedDevicePage(analytics = state.analytics, offset = 0) {
  if (!analytics?.comparison) return;
  const result = await loadDashboardModifiedDevicePage(analytics, offset, 100);
  if (!result || state.analytics !== analytics) return;
  const expected = Number(analytics.comparison.modifiedDeviceCount || 0);
  if (result.total !== expected) throw new Error("Список изменённых устройств не совпал со счётчиком выбранной пары снимок объединения");
  const rows = result.devices.map((device) => `<tr><td>${escapeHtml(device.mac || device.deviceId || device.serial || device.id || "—")}</td><td>${escapeHtml(device.manufacturer || "—")}</td><td>${escapeHtml(device.model || "—")}</td><td>${escapeHtml(device.room || "—")}</td><td>${escapeHtml(device.ip || "—")}</td></tr>`).join("");
  const pager = result.total > result.limit ? `<div class="action-row"><span class="muted">Показано ${Math.min(result.offset + result.devices.length, result.total).toLocaleString("ru-RU")} из ${result.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-modified-device-page="${Math.max(0, result.offset - result.limit)}" ${result.offset ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-modified-device-page="${result.offset + result.limit}" ${result.hasNext ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Устройств: ${result.total.toLocaleString("ru-RU")}</p>`;
  const body = rows ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>MAC / ID</th><th>Производитель</th><th>Модель</th><th>Помещение</th><th>IP</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}` : '<p class="empty">Изменённых устройств нет.</p>';
  $("#changeTable").innerHTML = `<h3>Изменённые устройства</h3>${body}`;
}
async function renderAnalyticsStatusRoster(analytics = state.analytics, status = "all", offset = 0) {
  if (!analytics?.comparison || !["all", "changed", "missing", "unchanged"].includes(status)) return;
  const loaders = {
    all: loadDashboardDevicePage,
    changed: loadDashboardModifiedDevicePage,
    missing: loadDashboardAbsencePage,
    unchanged: loadDashboardUnchangedPage,
  };
  const result = await loaders[status](analytics, offset, 100);
  if (!result || state.analytics !== analytics) return;
  const expected = status === "all" ? Number(analytics.kpis.devices || 0)
    : status === "changed" ? Number(analytics.comparison.modifiedDeviceCount || 0)
      : status === "missing" ? Number(analytics.comparison.absentCount || 0)
        : Number(analytics.comparison.unchangedCount || 0);
  if (result.total !== expected) throw new Error(`Список статуса «${status}» не совпал с точным сравнением выбранной пары снимок объединения`);
  const labels = { all: "Все устройства", changed: "Изменённые устройства", missing: "Отсутствующие устройства", unchanged: "Без изменений" };
  const rows = result.devices.map((device) => `<tr><td>${escapeHtml(device.mac || device.deviceId || device.serial || device.id || "—")}</td><td>${escapeHtml(device.manufacturer || "—")}</td><td>${escapeHtml(device.model || "—")}</td><td>${escapeHtml(device.room || "—")}</td><td>${escapeHtml(device.ip || "—")}</td></tr>`).join("");
  const shownEnd = Math.min(result.offset + result.devices.length, result.total);
  const pager = result.total > result.limit ? `<div class="action-row"><span class="muted">Показано ${Math.min(result.offset + 1, result.total).toLocaleString("ru-RU")}–${shownEnd.toLocaleString("ru-RU")} из ${result.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-status-roster-page="${status}" data-page-offset="${Math.max(0, result.offset - result.limit)}" ${result.offset ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-status-roster-page="${status}" data-page-offset="${result.offset + result.limit}" ${result.hasNext ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Устройств: ${result.total.toLocaleString("ru-RU")}</p>`;
  const body = rows ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>MAC / ID</th><th>Производитель</th><th>Модель</th><th>Помещение</th><th>IP</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}` : '<p class="empty">Устройств с этим статусом нет.</p>';
  $("#dashboardStatusRoster").innerHTML = `<h3>${labels[status]}</h3>${body}`;
}
async function renderAnalyticsChangeCategories(comparison = state.analytics?.comparison, category, offset) {
  const analytics = state.analytics;
  const reportUsesPeriod = state.changeReportSettings.mode === "period";
  if (reportUsesPeriod) return renderPeriodChangeCategory(category ?? state.comparisonChangeCategory);
  if (!comparison) return;
  const defaultStatus = category === undefined && !reportUsesPeriod ? state.analyticsDashboardSettings.filters.status : "all";
  if (category === undefined && !reportUsesPeriod) {
    category = defaultStatus === "changed" ? "modified" : defaultStatus === "missing" ? "absent" : "all";
    offset = 0;
  }
  const requestedCategory = category ?? (!reportUsesPeriod && defaultStatus === "changed" ? "modified" : !reportUsesPeriod && defaultStatus === "missing" ? "absent" : state.comparisonChangeCategory);
  const selected = CHANGE_CATEGORIES.includes(requestedCategory) ? requestedCategory : "all";
  offset ??= state.comparisonChangeOffset;
  state.comparisonChangeCategory = selected;
  const counts = summarizeChangeCategories(comparison);
  if (["all", "critical", "modified"].includes(selected)) {
    const groupPage = await loadDashboardChangeGroupPage(analytics, selected, offset, 100);
    if (!groupPage || state.analytics !== analytics || state.comparisonChangeCategory !== selected) return;
    if (selected === "modified" && groupPage.totalEvents !== counts.modified) throw new Error("Группы изменений не совпали с точным количеством событий выбранной пары снимок объединения");
    state.comparisonChangeOffset = groupPage.offset;
    const tabList = '<div class="change-category-tabs" role="tablist" aria-label="Категории изменений">' + CHANGE_CATEGORIES.map((key) =>
      '<button type="button" class="button secondary ' + (selected === key ? "active-filter" : "") + '" role="tab" aria-controls="analyticsChangeEventsPanel" aria-selected="' + (selected === key) + '" tabindex="' + (selected === key ? "0" : "-1") + '" data-change-category="' + key + '">' + CHANGE_CATEGORY_LABELS[key] + ' <strong>' + counts[key].toLocaleString("ru-RU") + "</strong></button>"
    ).join("") + "</div>";
    const details = dashboardChangeDeviceGroupsContent(groupPage.groups);
    const pagination = groupPage.total > 100
      ? '<div class="action-row"><span class="muted">Устройства ' + Math.min(groupPage.offset + 1, groupPage.total).toLocaleString("ru-RU") + "–" + Math.min(groupPage.offset + groupPage.groups.length, groupPage.total).toLocaleString("ru-RU") + " из " + groupPage.total.toLocaleString("ru-RU") + " · событий " + groupPage.totalEvents.toLocaleString("ru-RU") + '</span><button class="button secondary" type="button" data-change-page="' + Math.max(0, groupPage.offset - groupPage.limit) + '" ' + (groupPage.hasPrevious ? "" : "disabled") + '>Назад</button><button class="button secondary" type="button" data-change-page="' + (groupPage.offset + groupPage.limit) + '" ' + (groupPage.hasNext ? "" : "disabled") + '>Дальше</button></div>'
      : '<p class="muted">Устройств: ' + groupPage.total.toLocaleString("ru-RU") + " · событий: " + groupPage.totalEvents.toLocaleString("ru-RU") + "</p>";
    const diagnostics = await loadIdentityDiagnosticsMarkup(analytics);
    if (state.analytics !== analytics || state.comparisonChangeCategory !== selected) return;
    const content = groupPage.groups.length
      ? '<div class="change-device-groups">' + details + "</div>" + pagination
      : '<p class="empty">В этой категории изменений нет.</p>';
    $("#changeTable").innerHTML = tabList + '<div id="analyticsChangeEventsPanel" role="tabpanel" aria-label="' + CHANGE_CATEGORY_LABELS[selected] + '">' + content + "</div>" + diagnostics;
    return;
  }
  const page = pageComparisonChanges(comparison, selected, { offset, limit: 100 });
  for (const type of ["added", "absent"]) {
    const offsetKey = type === "added" ? "additionOffset" : "absenceOffset";
    const missingOffsets = page.rows.filter((event) => event.type === type && !event.device).map((event) => event[offsetKey]);
    if (!missingOffsets.length || !analytics) continue;
    const firstOffset = Math.min(...missingOffsets);
    const loaded = type === "added"
      ? await loadDashboardAdditionPage(analytics, firstOffset, missingOffsets.length)
      : await loadDashboardAbsencePage(analytics, firstOffset, missingOffsets.length);
    if (!loaded || state.analytics !== analytics || state.comparisonChangeCategory !== selected) return;
    if (loaded.total !== counts[type]) throw new Error(`Страница ${type === "added" ? "добавленных" : "отсутствующих"} устройств не совпала со счётчиком журнала изменений`);
    page.rows = page.rows.map((event) => event.type === type && !event.device
      ? { ...event, device: loaded.devices[event[offsetKey] - firstOffset] || null }
      : event);
  }
  const modificationOffsetKey = selected === "critical" ? "criticalModificationOffset" : "modificationOffset";
  const missingModificationOffsets = page.rows
    .filter((event) => event.type === "modified" && !event.device && Number.isInteger(event[modificationOffsetKey]))
    .map((event) => event[modificationOffsetKey]);
  if (missingModificationOffsets.length && analytics) {
    const firstOffset = Math.min(...missingModificationOffsets);
    const criticalOnly = selected === "critical";
    const loaded = await loadDashboardModificationPage(analytics, firstOffset, missingModificationOffsets.length, { criticalOnly });
    if (!loaded || state.analytics !== analytics || state.comparisonChangeCategory !== selected) return;
    const expected = criticalOnly ? Math.max(0, counts.critical - counts.absent) : counts.modified;
    if (loaded.total !== expected) throw new Error("Страница изменений не совпала со счётчиком журнала изменений");
    const loadedByOffset = new Map(loaded.events.map((event) => [event.modificationOffset, event]));
    page.rows = page.rows.map((event) => {
      if (event.type !== "modified" || event.device || !Number.isInteger(event[modificationOffsetKey])) return event;
      const detail = loadedByOffset.get(event[modificationOffsetKey]);
      return detail ? { ...event, ...detail } : event;
    });
    if (selected === "modified") {
      page.rows = loaded.events;
      page.offset = loaded.offset;
      page.previousOffset = loaded.previousOffset;
      page.nextOffset = loaded.nextOffset;
      page.hasMore = loaded.hasNext;
    }
  }
  state.comparisonChangeOffset = page.offset;
  const tabList = `<div class="change-category-tabs" role="tablist" aria-label="Категории изменений">${CHANGE_CATEGORIES.map((key) => `<button type="button" class="button secondary ${selected === key ? "active-filter" : ""}" role="tab" aria-controls="analyticsChangeEventsPanel" aria-selected="${selected === key}" tabindex="${selected === key ? "0" : "-1"}" data-change-category="${key}">${CHANGE_CATEGORY_LABELS[key]} <strong>${counts[key].toLocaleString("ru-RU")}</strong></button>`).join("")}</div>`;
  const deviceGroups = dashboardChangeDeviceGroupsContent(page.rows);
  const pagination = page.total > 100 ? `<div class="action-row"><span class="muted">Показано ${Math.min(page.offset + page.rows.length, page.total).toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-change-page="${page.previousOffset ?? Math.max(0, page.offset - page.limit)}" ${page.offset ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-change-page="${page.nextOffset ?? page.offset + page.limit}" ${page.hasMore ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Событий: ${page.total.toLocaleString("ru-RU")}</p>`;
  const eventTable = page.rows.length
    ? `<div class="change-device-groups">${deviceGroups}</div>${pagination}`
    : '<p class="empty">В этой категории изменений нет.</p>';
  const diagnostics = await loadIdentityDiagnosticsMarkup(analytics);
  if (state.analytics !== analytics || state.comparisonChangeCategory !== selected) return;
  $("#changeTable").innerHTML = `${tabList}<div id="analyticsChangeEventsPanel" role="tabpanel" aria-label="${CHANGE_CATEGORY_LABELS[selected]}">${eventTable}</div>${diagnostics}`;
}

function openRoomAnomalyDialog(analytics) {
  const snapshotId = analytics.current?.id || "";
  state.analyticsRoomAnomalyAnalytics = analytics;
  if (state.analyticsRoomAnomalySnapshotId !== snapshotId) {
    state.analyticsRoomAnomalySnapshotId = snapshotId;
    state.analyticsRoomAnomalyPages = {};
    state.analyticsRoomAnomalyDistributionPages = {};
    state.analyticsRoomAnomalyDistributionRequests.clear();
  }
  state.analyticsRoomAnomalyList = { analytics, page: 1, cursors: [null], result: null, rooms: [], loading: true };
  showDialog($("#detailsDialog"), "Переговорные с разными IP коммутатора", '<p class="muted" role="status">Загрузка страницы помещений…</p>');
  loadRoomAnomalySummaryPage(analytics, 1).catch(showError);
}

function renderRoomAnomalyDialog(analytics) {
  const list = state.analyticsRoomAnomalyList;
  if (!list || list.analytics !== analytics || !list.result) return '<p class="muted" role="status">Загрузка страницы помещений…</p>';
  return roomAnomalyContent(
    list.rooms,
    state.analyticsRoomAnomalyPages,
    { page: list.page, total: list.result.total, hasPrevious: list.page > 1, hasNext: list.result.hasMore },
    state.analyticsRoomAnomalyDistributionPages,
  );
}

async function loadRoomAnomalySummaryPage(analytics, page) {
  const list = state.analyticsRoomAnomalyList;
  if (!list || list.analytics !== analytics) return;
  const cursor = list.cursors[page - 1] || null;
  const requestId = ++state.analyticsRoomAnomalyListRequest;
  list.page = page;
  list.result = null;
  list.rooms = [];
  list.loading = true;
  $("#detailsDialog [data-dialog-content]").innerHTML = '<p class="muted" role="status">Загрузка страницы помещений…</p>';
  try {
    let result;
    let rooms;
    if (analytics.roomSwitchAnomalyIndex?.queryId) {
      result = await database.analyticsAggregateRankedPage(
        analytics.roomSwitchAnomalyIndex.queryId,
        "room-switch-anomaly-summary",
        { after: cursor, limit: 50 },
      );
      rooms = result.rows.map(({ value, data }) => ({ ...data, key: value }));
      if (result.hasMore && result.nextCursor) list.cursors[page] = result.nextCursor;
    } else {
      rooms = analytics.roomSwitchAnomalies || [];
      const offset = (page - 1) * 50;
      result = { total: rooms.length, hasMore: offset + 50 < rooms.length };
      rooms = rooms.slice(offset, offset + 50);
    }
    if (state.analyticsRoomAnomalyListRequest !== requestId || state.analytics !== analytics) return;
    list.result = result;
    list.rooms = rooms;
    list.loading = false;
    $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomAnomalyDialog(analytics);
  } catch (error) {
    if (state.analyticsRoomAnomalyListRequest !== requestId || state.analytics !== analytics) return;
    list.loading = false;
    $("#detailsDialog [data-dialog-content]").innerHTML = `<p class="error" role="alert">${escapeHtml(error.message || "Не удалось загрузить помещения")}</p>`;
    throw error;
  }
}

async function loadRoomAnomalyPage(analytics, roomKey, page) {
  const snapshotId = analytics.current?.id;
  if (!snapshotId) throw new Error("Не выбран текущий снимок объединения для загрузки состава помещения");
  const current = state.analyticsRoomAnomalyPages[roomKey];
  if (current?.loading) return;
  state.analyticsRoomAnomalyPages[roomKey] = { ...current, loading: true };
  $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomAnomalyDialog(analytics);
  try {
    const result = await database.loadSnapshotRoomAnomalyPage(snapshotId, { roomKey, page, limit: 100, filters: analytics.dashboardFilters });
    const activeAnalytics = state.analyticsRoomAnomalyAnalytics || state.analytics;
    if (activeAnalytics?.current?.id !== snapshotId) return;
    state.analyticsRoomAnomalyPages[roomKey] = result;
    const roomPageKeys = Object.keys(state.analyticsRoomAnomalyPages);
    if (roomPageKeys.length > 10) delete state.analyticsRoomAnomalyPages[roomPageKeys[0]];
    $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomAnomalyDialog(activeAnalytics);
  } catch (error) {
    delete state.analyticsRoomAnomalyPages[roomKey];
    throw error;
  }
}

async function loadRoomSwitchDistributionPage(analytics, roomKey, page) {
  const index = analytics.roomSwitchAnomalyIndex?.queryId;
  if (!index) return;
  const pages = state.analyticsRoomAnomalyDistributionPages;
  const current = pages[roomKey] || { page: 1, cursors: [null], result: null, rows: [], loading: false };
  if (current.loading) return;
  const cursor = current.cursors[page - 1] || null;
  const requestId = (state.analyticsRoomAnomalyDistributionRequests.get(roomKey) || 0) + 1;
  state.analyticsRoomAnomalyDistributionRequests.set(roomKey, requestId);
  pages[roomKey] = { ...current, page, result: null, rows: [], loading: true };
  $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomAnomalyDialog(analytics);
  try {
    const prefix = `${encodeURIComponent(roomKey)}|`;
    const result = await database.analyticsAggregateValuePage(index, "room-switch-votes", { prefix, after: cursor, limit: 50 });
    const rows = result.rows.map(({ value, count }) => ({ switchIp: value.slice(prefix.length), count }));
    if (state.analyticsRoomAnomalyDistributionRequests.get(roomKey) !== requestId || state.analytics !== analytics) return;
    pages[roomKey] = { page, cursors: current.cursors, result, rows, loading: false };
    const pageKeys = Object.keys(pages);
    if (pageKeys.length > 10) delete pages[pageKeys[0]];
    if (result.hasMore && result.nextCursor) pages[roomKey].cursors[page] = result.nextCursor;
    $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomAnomalyDialog(analytics);
    state.analyticsRoomAnomalyDistributionRequests.delete(roomKey);
  } catch (error) {
    if (state.analyticsRoomAnomalyDistributionRequests.get(roomKey) !== requestId || state.analytics !== analytics) return;
    pages[roomKey] = { ...current, loading: false };
    $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomAnomalyDialog(analytics);
    state.analyticsRoomAnomalyDistributionRequests.delete(roomKey);
    throw error;
  }
}

function openRoomCoverageDialog(analytics, onlyAllChanged = false) {
  const snapshotId = analytics.current?.id || "";
  if (state.analyticsRoomCoverageSnapshotId !== snapshotId) {
    state.analyticsRoomCoverageSnapshotId = snapshotId;
    state.analyticsRoomCoveragePages = {};
    state.analyticsRoomCoverageRequests.clear();
  }
  state.analyticsRoomCoverageOnlyAllChanged = Boolean(onlyAllChanged);
  state.analyticsRoomCoverageList = { analytics, onlyAllChanged: Boolean(onlyAllChanged), page: 1, cursors: [null], result: null, rooms: [], loading: true };
  showDialog($("#detailsDialog"), onlyAllChanged ? "Изменилось всё оборудование" : "Помещения с изменениями", '<p class="muted" role="status">Загрузка страницы помещений…</p>');
  loadRoomCoverageSummaryPage(analytics, 1).catch(showError);
}

function renderRoomCoverageDialog(analytics) {
  const list = state.analyticsRoomCoverageList;
  if (!list || list.analytics !== analytics || !list.result) return '<p class="muted" role="status">Загрузка страницы помещений…</p>';
  return roomCoverageContent(
    list.rooms,
    list.onlyAllChanged,
    state.analyticsRoomCoveragePages,
    { page: list.page, total: list.result.total, hasPrevious: list.page > 1, hasNext: list.result.hasMore },
  );
}

async function loadRoomCoverageSummaryPage(analytics, page) {
  const list = state.analyticsRoomCoverageList;
  if (!list || list.analytics !== analytics) return;
  const pageSize = 50;
  const cursor = list.cursors[page - 1] || null;
  const requestId = ++state.analyticsRoomCoverageListRequest;
  list.page = page;
  list.result = null;
  list.rooms = [];
  list.loading = true;
  $("#detailsDialog [data-dialog-content]").innerHTML = '<p class="muted" role="status">Загрузка страницы помещений…</p>';
  try {
    let result;
    let rooms;
    if (analytics.roomChangeIndex?.queryId) {
      const metric = list.onlyAllChanged ? "room-change-summary-all" : "room-change-summary-changed";
      result = await database.analyticsAggregateValuePage(analytics.roomChangeIndex.queryId, metric, { after: cursor, limit: pageSize });
      rooms = result.rows.map(({ data }) => ({ ...data.descriptor, ...data }));
      if (result.hasMore && result.nextCursor) list.cursors[page] = result.nextCursor;
    } else {
      const filtered = (analytics.roomChanges || []).filter((room) => list.onlyAllChanged ? room.allChanged : room.changedCount);
      const offset = (page - 1) * pageSize;
      rooms = filtered.slice(offset, offset + pageSize);
      result = { total: filtered.length, hasMore: offset + rooms.length < filtered.length };
    }
    if (state.analyticsRoomCoverageListRequest !== requestId || state.analytics !== analytics) return;
    list.result = result;
    list.rooms = rooms;
    list.loading = false;
    $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomCoverageDialog(analytics);
  } catch (error) {
    if (state.analyticsRoomCoverageListRequest !== requestId || state.analytics !== analytics) return;
    list.loading = false;
    $("#detailsDialog [data-dialog-content]").innerHTML = `<p class="error" role="alert">${escapeHtml(error.message || "Не удалось загрузить помещения")}</p>`;
    throw error;
  }
}

async function loadRoomCoveragePage(analytics, roomKey, page) {
  const snapshotId = analytics.current?.id;
  if (!snapshotId) throw new Error("Не выбран текущий снимок объединения для состава помещения");
  const current = state.analyticsRoomCoveragePages[roomKey];
  if (current?.loading) return;
  const requestId = (state.analyticsRoomCoverageRequests.get(roomKey) || 0) + 1;
  state.analyticsRoomCoverageRequests.clear();
  state.analyticsRoomCoverageRequests.set(roomKey, requestId);
  state.analyticsRoomCoveragePages = { [roomKey]: { ...current, loading: true } };
  const render = () => renderRoomCoverageDialog(state.analytics);
  $("#detailsDialog [data-dialog-content]").innerHTML = render();
  try {
    const [result, changes] = await Promise.all([
      database.loadSnapshotRoomCoveragePage(snapshotId, { queryId: analytics.roomChangeIndex.queryId, roomKey, page, limit: 100 }),
      current?.changes || database.analyticsAggregateValuePage(analytics.roomChangeIndex.queryId, "room-change-details", { prefix: JSON.stringify(roomKey) + ":", limit: 25 }),
    ]);
    if (state.analytics !== analytics || state.analyticsRoomCoverageRequests.get(roomKey) !== requestId) return;
    const expected = state.analyticsRoomCoverageList?.analytics === analytics
      ? state.analyticsRoomCoverageList.rooms.find((room) => room.key === roomKey)?.rosterCount
      : analytics.roomChanges?.find((room) => room.key === roomKey)?.rosterCount;
    if (result.total !== Number(expected || 0)) throw new Error("Число устройств помещения не совпало с выбранным снимком объединения");
    state.analyticsRoomCoveragePages[roomKey] = { ...result, changes, previousChangeCursors: current?.previousChangeCursors || [], changeCursor: current?.changeCursor || null };
    $("#detailsDialog [data-dialog-content]").innerHTML = render();
  } catch (error) {
    if (state.analytics !== analytics || state.analyticsRoomCoverageRequests.get(roomKey) !== requestId) return;
    delete state.analyticsRoomCoveragePages[roomKey];
    $("#detailsDialog [data-dialog-content]").innerHTML = render();
    throw error;
  }
}

async function loadRoomCoverageChanges(analytics, roomKey, direction) {
  const room = state.analyticsRoomCoveragePages[roomKey];
  if (!room?.changes || room.loading) return;
  const { nextCursor } = room.changes;
  const previous = room.previousChangeCursors;
  const cursor = direction === "next" ? nextCursor : previous.at(-1);
  room.loading = true;
  try {
    const result = await database.analyticsAggregateValuePage(analytics.roomChangeIndex.queryId, "room-change-details", {
      prefix: JSON.stringify(roomKey) + ":", limit: 25,
      after: cursor || null,
    });
    if (state.analytics !== analytics || state.analyticsRoomCoveragePages[roomKey] !== room) return;
    if (direction === "next") previous.push(room.changeCursor);
    else previous.pop();
    room.changes = result;
    room.changeCursor = cursor;
    $("#detailsDialog [data-dialog-content]").innerHTML = renderRoomCoverageDialog(analytics);
  } finally { room.loading = false; }
}

async function showUnassignedAnalyticsPage(analytics, page = 1, open = false) {
  const snapshotId = analytics.unassignedSnapshot.id;
  const requestId = ++state.analyticsUnassignedDeviceRequest;
  const dialog = $("#detailsDialog");
  if (open) showDialog(dialog, "Устройства без помещения", '<p class="muted" role="status">Загрузка страницы устройств…</p>');
  const result = page === 1 ? analytics.unassignedPage : await database.loadSnapshotUnassignedRoomPage(snapshotId, {
    page, limit: 50, filters: analytics.dashboardFilters,
  });
  if (requestId !== state.analyticsUnassignedDeviceRequest || state.analytics !== analytics) return;
  await projectConfirmedAddresses(result.devices);
  if (requestId !== state.analyticsUnassignedDeviceRequest || state.analytics !== analytics) return;
  dialog.querySelector("[data-dialog-title]").textContent = "Устройства без помещения · " + analytics.unassignedSnapshot.name;
  dialog.querySelector("[data-dialog-content]").innerHTML = unassignedDevicesContent({
    devices: result.devices,
    count: result.total,
    vendors: result.vendors,
    models: result.models,
    page: result.page,
    pageCount: result.pageCount,
  });
  if (open && !dialog.open) dialog.showModal();
}

function deviceXlsxSheets(name, columns, iterator, total) {
  const sheetCount = Math.max(1, Math.ceil(total / MAX_SHEET_DATA_ROWS));
  return Array.from({ length: sheetCount }, (_, index) => {
    const start = index * MAX_SHEET_DATA_ROWS;
    const count = Math.min(MAX_SHEET_DATA_ROWS, total - start);
    return {
      name: index ? `${name} ${index + 1}` : name,
      headings: columns.map(({ label }) => label),
      rows: (async function* () {
        for (let offset = 0; offset < count; offset++) {
          const item = await iterator.next();
          if (item.done) throw new Error("Состав списка изменился во время выгрузки. Повторите экспорт.");
          yield columns.map(({ key, value }) => value ? value(item.value, start + offset + 1) : item.value[key]);
        }
        if (index === sheetCount - 1 && !(await iterator.next()).done) throw new Error("Состав списка изменился во время выгрузки. Повторите экспорт.");
      })(),
    };
  });
}

async function* projectDeviceExportPages(devices, project) {
  let page = [];
  for await (const device of devices) {
    page.push(device);
    if (page.length < 100) continue;
    await project(page);
    yield* page;
    page = [];
  }
  if (page.length) {
    await project(page);
    yield* page;
  }
}

async function exportUnassignedDevicesXlsx(analytics) {
  const rows = projectDeviceExportPages(database.iterateSnapshotUnassignedDevices(analytics.unassignedSnapshot.id, {
    filters: analytics.dashboardFilters,
  }), projectConfirmedAddresses);
  const sheets = deviceXlsxSheets("Без помещения", inventoryOutputColumns(), rows, analytics.unassignedPage.total);
  try {
    await downloadReadableStream("devices-without-room.xlsx", createXlsxWorkbookStream(sheets),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Устройства без помещения");
  } finally { await rows.return(); }
}

async function loadDashboardComparisonPage(analytics, kind, offset = 0, limit = 100, options = {}, sharedRequestId = null) {
  const requestId = sharedRequestId ?? ++state.analyticsComparisonDetailRequest;
  const isCurrent = () => state.analytics === analytics && (requestId === false || requestId === state.analyticsComparisonDetailRequest);
  const currentId = analytics.current?.id || "";
  const baselineId = analytics.previous?.id || "";
  const cacheKey = JSON.stringify([
    "comparison-page-v1",
    analytics.comparisonPairSignature || JSON.stringify([baselineId, currentId]),
    kind,
    Math.max(0, Math.floor(Number(offset) || 0)),
    Math.max(1, Math.min(500, Math.floor(Number(limit) || 100))),
    Object.entries(options).sort(([left], [right]) => left.localeCompare(right)),
  ]);
  const cachedPage = state.analyticsComparisonPageCache.get(cacheKey);
  if (cachedPage) return cachedPage;
  const cachePage = (result) => {
    if (result && isCurrent()) {
      state.analyticsComparisonPageCache.set(cacheKey, result);
    }
    return result;
  };
  if (!currentId) {
    if (kind === "identityDiagnostics") return cachePage({ rows: [], total: 0, ambiguousCount: 0, identityConflictCount: 0, offset, limit, hasPrevious: offset > 0, hasNext: false });
    const devices = kind === "allDevices" ? (analytics.current?.devices || analytics.devices || []) : analytics.comparison[kind] || [];
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    const size = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
    if (kind === "modified") {
      return cachePage(pageComparisonModificationEvents(analytics.comparison, { offset: start, limit: size, criticalOnly: options.criticalOnly }));
    }
    if (kind === "modifiedGroups") {
      return cachePage(pageComparisonModificationGroups(analytics.comparison, { offset: start, limit: size, criticalOnly: options.criticalOnly }));
    }
    return cachePage({ devices: devices.slice(start, start + size), total: devices.length, offset: start, limit: size, hasPrevious: start > 0, hasNext: start + size < devices.length });
  }
  if (kind === "allDevices") {
    const result = await compareFinalDevicePage(
      (visit) => database.forEachSnapshotChunk(currentId, visit),
      { offset, limit, deviceMatches: createDashboardDeviceMatcher(analytics.dashboardFilters || {}) },
    );
    if (!isCurrent()) return null;
    return cachePage(result);
  }
  if (!baselineId) {
    if (kind === "identityDiagnostics") return cachePage({ rows: [], total: 0, ambiguousCount: 0, identityConflictCount: 0, offset, limit, hasPrevious: offset > 0, hasNext: false });
    if (kind === "absent") return cachePage({ devices: [], total: 0, offset, limit, hasPrevious: offset > 0, hasNext: false });
    const comparePage = kind === "added" ? compareFinalAdditionPage : kind === "unchanged" ? compareFinalUnchangedPage : kind === "modifiedDevices" ? compareFinalModifiedDevicePage : kind === "allDevices" ? compareFinalDevicePage : kind === "modifiedGroups" ? compareFinalModificationDeviceGroupPage : compareFinalModificationEventPage;
    const result = await comparePage(
      [],
      (visit) => database.forEachSnapshotChunk(currentId, visit),
      { offset, limit, timestamp: analytics.comparison.timestamp, deviceMatches: createDashboardDeviceMatcher(analytics.dashboardFilters || {}), ...(["modified", "modifiedGroups"].includes(kind) ? options : {}) },
    );
    if (!isCurrent()) return null;
    return cachePage(result);
  }
  const metadata = state.analyticsSnapshotScope.snapshots;
  const baselineMetadata = metadata.find((snapshot) => snapshot.id === baselineId);
  if (!baselineMetadata) throw new Error("Базовый снимок объединения выбранной пары не найден");
  const baselineIndex = metadata.indexOf(baselineMetadata);
  const supportsIndexedIdentityPage = ["identityDiagnostics", "absent", "added", "unchanged", "modifiedDevices", "modified", "modifiedGroups"].includes(kind);
  if (supportsIndexedIdentityPage) {
    const comparisonIndex = await ensureDashboardComparisonIndex(metadata, baselineMetadata, () => isCurrent());
    if (!comparisonIndex) return null;
    if (!isCurrent()) return null;
    const resolveIdentityChunk = (chunk) => database.buildFinalAnalyticsIdentityIndex(
      comparisonIndex.snapshotId,
      comparisonIndex.signature,
      FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
      chunk.map(compactComparisonDevice),
    );
    const indexedComparePage = kind === "identityDiagnostics"
      ? compareFinalIdentityDiagnosticPage
      : kind === "added" ? compareFinalAdditionPage
      : kind === "modifiedDevices" ? compareFinalModifiedDevicePage
        : kind === "modifiedGroups" ? compareFinalModificationDeviceGroupPage
          : kind === "modified" ? compareFinalModificationEventPage
            : kind === "absent" ? compareFinalAbsencePage : compareFinalUnchangedPage;
    const result = await indexedComparePage([], (visit) => database.forEachSnapshotChunk(currentId, visit), {
      offset,
      limit,
      timestamp: analytics.comparison.timestamp,
      deviceMatches: createDashboardDeviceMatcher(analytics.dashboardFilters || {}),
      resolveIdentityChunk,
      ...(kind === "absent" ? {
        previousCount: Number(baselineMetadata.deviceCount),
        visitPreviousChunks: (visit) => database.forEachFinalAnalyticsIndexChunk(comparisonIndex.snapshotId, comparisonIndex.signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, visit),
      } : {}),
      ...(["modified", "modifiedGroups"].includes(kind) ? options : {}),
    });
    if (!isCurrent()) return null;
    if (kind === "identityDiagnostics"
      && (result.ambiguousCount !== Number(analytics.comparison.ambiguousCount || 0)
        || result.identityConflictCount !== Number(analytics.comparison.identityConflictCount || 0))) {
      throw new Error("Страница диагностики идентичности не совпала с точным сравнением выбранной пары снимок объединения");
    }
    return cachePage(result);
  }
  const signature = finalAnalyticsIndexSignature(baselineMetadata);
  let previousDevices = await database.loadFinalAnalyticsIndex(baselineId, signature, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION, compactComparisonDevice);
  if (!previousDevices) {
    previousDevices = [];
    await database.forEachSnapshotChunk(baselineId, (chunk) => {
      for (const device of chunk) previousDevices.push(trimComparisonDeviceInPlace(device));
    });
    if (!isCurrent()) return null;
    try {
      await database.saveFinalAnalyticsIndex(baselineId, signature, previousDevices, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION);
    } catch (error) {
      console.warn("Не удалось сохранить компактный индекс FinalAnalytics", error?.message || error);
    }
  }
  if (!isCurrent()) return null;
  if (baselineIndex > 0 && baselineId !== currentId) {
    const restored = await backfillComparisonDevices(
      previousDevices,
      metadata.slice(0, baselineIndex),
      (snapshotId, visit) => database.forEachSnapshotChunk(snapshotId, visit),
      { inPlace: true, historySnapshotsAscending: true },
    );
    previousDevices = restored.devices;
  }
  trimComparisonBaseline(previousDevices);
  if (!isCurrent()) return null;
  if (kind === "identityDiagnostics") {
    const result = await compareFinalIdentityDiagnosticPage(
      previousDevices,
      (visit) => database.forEachSnapshotChunk(currentId, visit),
      { offset, limit, timestamp: analytics.comparison.timestamp },
    );
    if (!isCurrent()) return null;
    if (result.ambiguousCount !== Number(analytics.comparison.ambiguousCount || 0)
      || result.identityConflictCount !== Number(analytics.comparison.identityConflictCount || 0)) {
      throw new Error("Страница диагностики идентичности не совпала с точным сравнением выбранной пары снимок объединения");
    }
    return cachePage(result);
  }
  const comparePage = kind === "added"
    ? compareFinalAdditionPage
    : kind === "allDevices" ? compareFinalDevicePage
      : kind === "modifiedDevices" ? compareFinalModifiedDevicePage
      : kind === "modifiedGroups" ? compareFinalModificationDeviceGroupPage
      : kind === "modified" ? compareFinalModificationEventPage : kind === "unchanged" ? compareFinalUnchangedPage : compareFinalAbsencePage;
  const result = await comparePage(
    previousDevices,
    (visit) => database.forEachSnapshotChunk(currentId, visit),
    { offset, limit, timestamp: analytics.comparison.timestamp, deviceMatches: createDashboardDeviceMatcher(analytics.dashboardFilters || {}), ...(["modified", "modifiedGroups"].includes(kind) ? options : {}) },
  );
  if (!isCurrent()) return null;
  return cachePage(result);
}

async function loadDashboardAbsencePage(analytics, offset = 0, limit = 100, sharedRequestId = null) {
  return loadDashboardComparisonPage(analytics, "absent", offset, limit, {}, sharedRequestId);
}

async function loadDashboardAdditionPage(analytics, offset = 0, limit = 100, sharedRequestId = null) {
  return loadDashboardComparisonPage(analytics, "added", offset, limit, {}, sharedRequestId);
}

async function loadDashboardUnchangedPage(analytics, offset = 0, limit = 100) {
  return loadDashboardComparisonPage(analytics, "unchanged", offset, limit);
}

async function loadDashboardModifiedDevicePage(analytics, offset = 0, limit = 100) {
  return loadDashboardComparisonPage(analytics, "modifiedDevices", offset, limit);
}

async function loadDashboardDevicePage(analytics, offset = 0, limit = 100) {
  return loadDashboardComparisonPage(analytics, "allDevices", offset, limit);
}

async function loadDashboardModificationPage(analytics, offset = 0, limit = 100, options = {}) {
  return loadDashboardComparisonPage(analytics, "modified", offset, limit, options);
}

async function loadDashboardModificationGroupPage(analytics, offset = 0, limit = 100, options = {}, sharedRequestId = null) {
  return loadDashboardComparisonPage(analytics, "modifiedGroups", offset, limit, options, sharedRequestId);
}

async function loadDashboardChangeGroupPage(analytics, category, offset = 0, limit = 100) {
  const requestId = ++state.analyticsComparisonDetailRequest;
  const comparison = analytics.comparison || {};
  const counts = summarizeChangeCategories(comparison);
  const addedCount = Math.max((comparison.added || []).length, Math.floor(Number(comparison.addedCount) || 0));
  const absentCount = Math.max((comparison.absent || []).length, Math.floor(Number(comparison.absentCount) || 0));
  const modifiedRows = comparison.modified || [];
  let modifiedCount = Number.isFinite(Number(comparison.modifiedDeviceCount))
    ? Math.max(0, Math.floor(Number(comparison.modifiedDeviceCount)))
    : modifiedRows.length;
  let criticalModifiedCount = Number.isFinite(Number(comparison.criticalModifiedDeviceCount))
    ? Math.max(0, Math.floor(Number(comparison.criticalModifiedDeviceCount)))
    : modifiedRows.reduce((count, row) => count + ((row.changes || []).some((change) => isCriticalHistoryChange("modified", change.field, change.oldValue, change.newValue)) ? 1 : 0), 0);
  if (analytics.current?.id && !modifiedRows.length && (!Number.isFinite(Number(comparison.modifiedDeviceCount)) || !Number.isFinite(Number(comparison.criticalModifiedDeviceCount)))) {
    const probe = await loadDashboardModificationGroupPage(analytics, 0, 1, { criticalOnly: category === "critical" }, requestId);
    if (!probe || state.analytics !== analytics || requestId !== state.analyticsComparisonDetailRequest) return null;
    if (!Number.isFinite(Number(comparison.modifiedDeviceCount)) && category !== "critical") modifiedCount = probe.total;
    if (!Number.isFinite(Number(comparison.criticalModifiedDeviceCount)) && category === "critical") criticalModifiedCount = probe.total;
  }
  const parts = category === "critical"
    ? [
      { kind: "absent", count: absentCount },
      { kind: "modifiedGroups", count: criticalModifiedCount, options: { criticalOnly: true } },
    ]
    : category === "modified"
      ? [{ kind: "modifiedGroups", count: modifiedCount, options: {} }]
      : [
      { kind: "added", count: addedCount },
      { kind: "absent", count: absentCount },
      { kind: "modifiedGroups", count: modifiedCount, options: {} },
    ];
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  const pageOffset = Math.max(0, Math.floor(Number(offset) || 0));
  const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
  const pageEnd = Math.min(total, pageOffset + pageSize);
  const groups = [];
  let eventPageCount = 0;
  for (const part of parts) {
    const partEnd = eventPageCount + part.count;
    const overlapStart = Math.max(pageOffset, eventPageCount);
    const overlapEnd = Math.min(pageEnd, partEnd);
    if (overlapStart < overlapEnd) {
      const localOffset = overlapStart - eventPageCount;
      const requested = overlapEnd - overlapStart;
      let result;
      if (part.kind === "added") result = await loadDashboardAdditionPage(analytics, localOffset, requested, requestId);
      else if (part.kind === "absent") result = await loadDashboardAbsencePage(analytics, localOffset, requested, requestId);
      else result = await loadDashboardModificationGroupPage(analytics, localOffset, requested, part.options, requestId);
      if (!result || state.analytics !== analytics || requestId !== state.analyticsComparisonDetailRequest) return null;
      if (result.total !== part.count) throw new Error("Страница групп устройств не совпала с точным сравнением выбранной пары снимок объединения");
      if (part.kind === "modifiedGroups") {
        const expectedEvents = category === "critical" ? Math.max(0, counts.critical - absentCount) : counts.modified;
        if (result.totalEvents !== expectedEvents) throw new Error("Группы изменений не совпали с точным количеством событий выбранной пары снимок объединения");
        groups.push(...result.groups);
      } else {
        const type = part.kind === "added" ? "added" : "absent";
        const severity = type === "added" ? "low" : "critical";
        groups.push(...result.devices.map((device) => ({ type, severity, device, changes: [] })));
      }
    }
    eventPageCount = partEnd;
  }
  const totalEvents = category === "critical" ? counts.critical : category === "modified" ? counts.modified : counts.all;
  return {
    groups,
    total,
    totalEvents,
    offset: pageOffset,
    limit: pageSize,
    hasPrevious: pageOffset > 0,
    hasNext: pageEnd < total,
  };
}

async function showAnalyticsAbsencePage(analytics, offset = 0, open = true) {
  const dialog = $("#detailsDialog");
  if (open) showDialog(dialog, "Отсутствующие устройства", '<p class="muted" role="status">Сравнение выбранных снимок объединения…</p>');
  const result = await loadDashboardAbsencePage(analytics, offset, 100);
  if (!result || state.analytics !== analytics) return;
  const expected = Number(analytics.comparison.absentCount ?? analytics.kpis.absent ?? 0);
  if (result.total !== expected) throw new Error("Число отсутствующих устройств не совпало с точным сравнением выбранных снимок объединения");
  dialog.querySelector("[data-dialog-title]").textContent = "Отсутствующие устройства";
  dialog.querySelector("[data-dialog-content]").innerHTML = absentDevicesPageContent(result);
}

function modifiedEventsContent(result, codecOnly = false) {
  const rows = result.events.map(({ device, change }) => `<tr><td>${escapeHtml(device?.mac || device?.deviceId || device?.serial || "—")}</td><td>${escapeHtml(fullRoomAddress(device))}</td><td>${escapeHtml(change?.label || change?.field || "Изменение")}</td><td>${escapeHtml(change?.oldValue || "—")}</td><td>${escapeHtml(change?.newValue || "—")}</td></tr>`).join("");
  const start = result.offset;
  const end = Math.min(result.total, start + result.events.length);
  const pager = result.total > result.limit ? `<div class="action-row"><span class="muted">Показано ${Math.min(start + result.events.length, result.total).toLocaleString("ru-RU")} из ${result.total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-analytics-modified-page="${result.previousOffset ?? Math.max(0, start - result.limit)}" data-modified-codec="${codecOnly}" ${start ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-analytics-modified-page="${result.nextOffset ?? start + result.limit}" data-modified-codec="${codecOnly}" ${result.hasNext ? "" : "disabled"}>Дальше</button></div>` : `<p class="muted">Событий: ${result.total.toLocaleString("ru-RU")}</p>`;
  const table = rows ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>MAC / ID</th><th>Помещение</th><th>Поле</th><th>Было</th><th>Стало</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}` : '<p class="empty">Подтверждённых изменений нет.</p>';
  const range = result.total ? `Показано ${start + 1}–${end} из ${result.total.toLocaleString("ru-RU")}` : "Событий: 0";
  return `<p class="muted">${codecOnly ? "Изменения видеоконференц-устройств" : "Подтверждённые изменения"} · ${range}</p>${table}`;
}

async function showAnalyticsModificationPage(analytics, offset = 0, codecOnly = false, open = true) {
  const dialog = $("#detailsDialog");
  const title = codecOnly ? "Изменения кодеков" : "Изменённые устройства";
  if (open) showDialog(dialog, title, '<p class="muted" role="status">Сравнение выбранных снимок объединения…</p>');
  if (!codecOnly) {
    const page = await loadDashboardChangeGroupPage(analytics, "modified", offset, 100);
    if (!page || state.analytics !== analytics) return;
    await projectConfirmedAddresses(page.groups.map(({ device }) => device));
    if (state.analytics !== analytics) return;
    const diagnostics = await loadIdentityDiagnosticsMarkup(analytics);
    if (state.analytics !== analytics) return;
    const cards = dashboardChangeDeviceGroupsContent(page.groups);
    const pager = page.hasPrevious || page.hasNext
      ? `<div class="action-row"><button class="button secondary" type="button" data-analytics-modified-page="${Math.max(0, page.offset - page.limit)}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-analytics-modified-page="${page.offset + page.limit}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>`
      : "";
    dialog.querySelector("[data-dialog-content]").innerHTML = `<p class="muted">Устройств: ${page.total.toLocaleString("ru-RU")} · изменений: ${page.totalEvents.toLocaleString("ru-RU")}</p>${cards ? `<div class="change-device-groups">${cards}</div>` : '<p class="empty">Подтверждённых изменений нет.</p>'}${pager}${diagnostics}`;
    return;
  }
  const result = await loadDashboardModificationPage(analytics, offset, 100, { deviceType: "video conference" });
  if (!result || state.analytics !== analytics) return;
  dialog.querySelector("[data-dialog-title]").textContent = title;
  dialog.querySelector("[data-dialog-content]").innerHTML = modifiedEventsContent(result, true);
}

function paintAnalyticsSummary(analytics) {
  displayedDashboard = analytics;
  paintHistoryBackfill(analytics);
  paintSelectedMainMacs(analytics);
  $("#dashboardDistinctPanel").hidden = false;
  $("#datasetOverview").textContent = "Подробная сводка выбранного снимка рассчитывается…";
  for (const selector of ["#vendorRanking", "#modelRanking", "#churnRanking", "#roomOccupancyRanking", "#clusterSummary", "#changeTable", "#dashboardStatusRoster"]) {
    const host = $(selector);
    if (host) host.replaceChildren();
  }
  for (const selector of ["#weeklyChart", "#presenceChart", "#pyqtFieldCoverageChart", "#pyqtVendorShareChart", "#pyqtVendorTopChart", "#pyqtRoomDistributionChart"]) {
    setChartState($(selector), "График рассчитывается…");
  }
  for (const selector of ["#dashboardStatusTotalsChart", "#dashboardStatusVendorsChart", "#dashboardStatusFieldsChart", "#dashboardStatusAbsentChart"]) {
    setChartState($(selector), "График рассчитывается…");
  }
  $("#dashboardStatusVendorScope").textContent = "";
  $("#roomOccupancyStatus").textContent = "Сводка выбранного снимка рассчитывается…";
  $("#analyticsReportPreview").textContent = "Сводка выбранного снимка рассчитывается…";
  $("#exportAnalyticsReportButton").disabled = true;
  drawFinalTotalsTrend($("#totalChart"), analytics.totals || [], analytics.snapshotDates);
  renderKpis($("#analyticsKpis"), analytics.kpis, {
    devices: async () => {
      const selected = await selectDashboardKpiStatus("devices", analytics);
      if (selected) return showDashboardMainDevices(selected).catch(showError);
    },
    modified: () => selectDashboardKpiStatus("modified", analytics),
    absent: () => selectDashboardKpiStatus("absent", analytics),
    unchanged: () => selectDashboardKpiStatus("unchanged", analytics),
    manufacturers: () => showDashboardAggregateDialog("manufacturers", analytics).catch(showError),
    rooms: () => showDashboardAggregateDialog("rooms", analytics).catch(showError),
    withoutRoom: () => showUnassignedAnalyticsPage(analytics, 1, true).catch(showError),
    changedRooms: () => openRoomCoverageDialog(analytics),
    allChangedRooms: () => openRoomCoverageDialog(analytics, true),
    switchAnomalyRooms: () => openRoomAnomalyDialog(analytics),
    codecChanges: () => showAnalyticsModificationPage(analytics, 0, true).catch(showError),
  }, activeDashboardWidgetKeys(), {
    devices: dashboardDeviceCount(analytics).toLocaleString("ru-RU"),
  });
  applyDashboardWidgetVisibility();
}

function drawDashboardStatusCharts(analytics) {
  if (!analytics?.detailsReady || !analytics.dataset) return;
  const model = buildAnalyticsDashboardExportModel(analytics, state.analyticsDashboardSettings);
  const canvasByKey = {
    "chart:totals": "#dashboardStatusTotalsChart",
    "chart:vendors": "#dashboardStatusVendorsChart",
    "chart:fields": "#dashboardStatusFieldsChart",
    "chart:absent-vendors": "#dashboardStatusAbsentChart",
  };
  for (const chart of model.charts) {
    if (chart.key === "chart:vendors") $("#dashboardStatusVendorScope").textContent = chart.summary;
    const canvas = $(canvasByKey[chart.key]);
    if (chart.key === "chart:totals") drawFinalTotalsTrend(canvas, analytics.totals, analytics.snapshotDates);
    else drawBars(canvas, chart.items, { horizontal: true, maxBars: 10, datasetLabel: chart.key === "chart:fields" ? "Изменений" : "Устройств" });
  }
}

function paintSelectedMainMacs(analytics) {
  const mainCount = analytics.current?.mainUniqueMacs;
  const legacyCount = analytics.detailsReady ? analytics.totals?.find((item) => item.id === analytics.current?.id)?.value : undefined;
  $("#analyticsHistoryKpis").innerHTML = [
    ["снимок объединения в истории", state.analyticsSnapshotScope.snapshots.length],
    ["Уникальных MAC в Main выбранного снимка объединения", mainCount],
    ...(!Number.isInteger(mainCount) && Number.isInteger(legacyCount) ? [["Уникальных MAC в старом снимок объединения · число из Main не сохранено", legacyCount]] : []),
  ].map(([label, value]) => `<article class="kpi"><span>${label}</span><strong>${Number.isInteger(value) ? value.toLocaleString("ru-RU") : "—"}</strong></article>`).join("");
  const filters = analytics.dashboardFilters || {};
  const filtered = Boolean(filters.query || filters.manufacturer || filters.room);
  const source = analytics.current?.sourceFiles?.main?.name || analytics.current?.name || "не выбран";
  $("#analyticsHistoryKpis").insertAdjacentHTML("beforeend", `<p class="analytics-scope-note">Основной файл / снимок: <strong>${escapeHtml(source)}</strong>. ${filtered ? 'Включены фильтры поиска, производителя или помещения. Для всего основного файла нажмите «Сбросить фильтры».' : "Показан весь выбранный снимок. История и другие снимки не прибавляются к числу устройств."} Статус сравнения ограничивает только график производителей выбранного статуса и соответствующий список. «Без помещения» показывает устройства с пустым полем «Помещение» в последнем успешном Final «${escapeHtml(analytics.unassignedSnapshot.name)}».</p>`);
}

function paintAnalyticsDetails(analytics) {
  $(".analytics-groups").hidden = false;
  if (isEngineerActive() && $("#dataQualityPanel").dataset.historyLoaded !== "true") {
    renderDataQualityHistory().catch(showError);
  }
  displayedDashboard = analytics;
  paintHistoryBackfill(analytics);
  paintSelectedMainMacs(analytics);
  renderKpis($("#analyticsKpis"), analytics.kpis, {
    devices: async () => {
      const selected = await selectDashboardKpiStatus("devices", analytics);
      if (selected) return showDashboardMainDevices(selected).catch(showError);
    },
    modified: () => selectDashboardKpiStatus("modified", analytics),
    absent: () => selectDashboardKpiStatus("absent", analytics),
    unchanged: () => selectDashboardKpiStatus("unchanged", analytics),
    manufacturers: () => showDashboardAggregateDialog("manufacturers", analytics).catch(showError),
    rooms: () => showDashboardAggregateDialog("rooms", analytics).catch(showError),
    withoutRoom: () => showUnassignedAnalyticsPage(analytics, 1, true).catch(showError),
    changedRooms: () => openRoomCoverageDialog(analytics),
    allChangedRooms: () => openRoomCoverageDialog(analytics, true),
    switchAnomalyRooms: () => openRoomAnomalyDialog(analytics),
    codecChanges: () => showAnalyticsModificationPage(analytics, 0, true).catch(showError),
  }, activeDashboardWidgetKeys(), {
    devices: dashboardDeviceCount(analytics).toLocaleString("ru-RU"),
    manufacturers: Number(analytics.dataset?.summary?.uniqueVendors ?? analytics.kpis.manufacturers).toLocaleString("ru-RU"),
    rooms: Number(analytics.dataset?.roomOccupancy?.uniqueRooms ?? analytics.dataset?.summary?.uniqueRooms ?? analytics.kpis.rooms).toLocaleString("ru-RU"),
    withoutRoom: analytics.kpis.withoutRoom.toLocaleString("ru-RU"),
  });
  drawWeekly($("#weeklyChart"), analytics.weekly);
  drawFinalChangeTrend($("#presenceChart"), analytics.snapshotChanges, analytics.snapshotChangeDates);
  drawFinalTotalsTrend($("#totalChart"), analytics.totals, analytics.snapshotDates);
  const vendorShareItems = pyqtVendorShareChartItems(analytics.dataset);
  const vendorChartColors = ["#187780", "#568f96", "#88afb1", "#426778", "#6f7f8e", "#acc4c4", "#284955", "#8d9ba4"];
  const vendorShareTotal = vendorShareItems.reduce((sum, item) => sum + item.value, 0);
  drawPie($("#pyqtVendorShareChart"), vendorShareItems, {
    datasetLabel: "Доля производителей",
    colors: vendorChartColors,
    afterLabel: ({ dataIndex }) => {
      const item = vendorShareItems[dataIndex];
      return `${vendorShareTotal ? (item.value / vendorShareTotal * 100).toFixed(1) : "0.0"}%`;
    },
  });
  const vendorTopItems = pyqtVendorTopChartItems(analytics.dataset);
  const vendorTopTotal = vendorTopItems.reduce((sum, item) => sum + item.value, 0);
  drawPie($("#pyqtVendorTopChart"), vendorTopItems, {
    datasetLabel: "Топ-10 производителей",
    colors: vendorChartColors,
    afterLabel: ({ dataIndex }) => {
      const item = vendorTopItems[dataIndex];
      return `${vendorTopTotal ? (item.value / vendorTopTotal * 100).toFixed(1) : "0.0"}%`;
    },
  });
  const roomDistributionItems = pyqtRoomDistributionChartItems(analytics.dataset);
  drawBars($("#pyqtRoomDistributionChart"), roomDistributionItems, { horizontal: true, datasetLabel: "Устройства по помещениям" });
  const fieldCoverageItems = pyqtFieldCoverageChartItems(analytics.dataset);
  drawBars($("#pyqtFieldCoverageChart"), fieldCoverageItems, {
    horizontal: true,
    maximum: 100,
    datasetLabel: "Устройств с заполненным полем, %",
    afterLabel: ({ dataIndex }) => {
      const field = fieldCoverageItems[dataIndex];
      const summary = analytics.dataset.summary;
      const distinct = field.label === "Производитель" ? summary.uniqueVendors : field.label === "Модель" ? summary.uniqueModels : undefined;
      return distinct === undefined ? `${field.filled.toLocaleString("ru-RU")} / ${field.total.toLocaleString("ru-RU")} устройств`
        : `Уникальных значений · ${distinct.toLocaleString("ru-RU")}`;
    },
  });
  renderRanked($("#vendorRanking"), analytics.dataset?.charts?.vendors || analytics.vendors, "Нет данных производителей");
  const selectedModels = analytics.dataset.charts.models;
  $("#modelRanking").innerHTML = selectedModels.length
    ? selectedModels.map((item) => `<button class="rank-row model-prefix-link" type="button" data-model-prefix-query="${escapeHtml(item.label)}"><span>${escapeHtml(item.label)}</span><strong>${Number(item.value).toLocaleString("ru-RU")}</strong></button>`).join("")
    : '<p class="empty">Нет данных моделей</p>';
  $("#modelRanking").onclick = (event) => {
    const button = event.target.closest("[data-model-prefix-query]");
    if (button) openModelPrefixAnalytics(button.dataset.modelPrefixQuery).catch(showError);
  };
  $("#churnRanking").innerHTML = analytics.churn.slice(0, 12).map((item) => `<button type="button" class="rank-row model-prefix-link" data-churn-open="${escapeHtml(item.mac)}"><span>${escapeHtml(item.mac)} · ${escapeHtml(item.model || item.vendor || "Устройство")}</span><strong>${Number(item.transitions)}</strong></button>`).join("") || '<p class="empty">Повторно исчезающих MAC нет.</p>';
  const openChurn = (query = "") => {
    let page = 1;
    showDialog($("#detailsDialog"), "MAC, которые исчезают и появляются", `<label>Поиск по MAC и данным устройства<input type="search" data-churn-search placeholder="MAC, модель, помещение, IP"></label><div class="table-scroll"><table class="data-table"><thead><tr><th>MAC</th><th>Производитель</th><th>Модель</th><th>IP</th><th>Помещение</th><th>Появлений</th><th>Исчезновений</th><th>Возвращений</th><th>Всего переходов</th></tr></thead><tbody data-churn-rows>${churnContent(analytics.churn, { query, page, pageSize: 100 })}</tbody></table></div>`);
    const search = $("#detailsDialog [data-churn-search]");
    const rows = $("#detailsDialog [data-churn-rows]");
    search.value = query;
    search.addEventListener("input", () => { page = 1; rows.innerHTML = churnContent(analytics.churn, { query: search.value, page, pageSize: 100 }); });
    rows.addEventListener("click", async (event) => {
      const pageButton = event.target.closest("[data-churn-page]");
      if (pageButton && !pageButton.disabled) {
        page = Number(pageButton.dataset.churnPage) || 1;
        rows.innerHTML = churnContent(analytics.churn, { query: search.value, page, pageSize: 100 });
        return;
      }
      const button = event.target.closest("[data-churn-transitions]");
      if (!button) return;
      const mac = button.dataset.churnTransitions;
      const row = Array.from(rows.querySelectorAll("[data-churn-transition-detail]"))
        .find((candidate) => candidate.dataset.churnTransitionDetail === mac);
      const content = row?.querySelector("td");
      if (!row || !content) return;
      if (row.dataset.loaded === "true") {
        row.hidden = !row.hidden;
        button.setAttribute("aria-expanded", String(!row.hidden));
        return;
      }
      button.disabled = true;
      const buttonLabel = button.textContent;
      button.textContent = "Загрузка…";
      try {
        const transitions = await collectPresenceTransitions(mac, state.analyticsSnapshotScope.snapshots, (snapshotId, visit) => database.forEachSnapshotChunk(snapshotId, visit), { filters: analytics.dashboardFilters || {}, snapshotsAscending: true });
        content.innerHTML = transitions.length
          ? `<details open><summary>Переходы: ${transitions.length.toLocaleString("ru-RU")}</summary><button type="button" class="button secondary" data-open-mac-dialog="${escapeHtml(mac)}">История MAC</button><ol class="churn-transition-events">${transitions.map((item) => `<li><details><summary><strong>${item.type === "absent" ? "Исчезновение" : "Возвращение"}</strong> · ${escapeHtml(item.date || "Дата не указана")} · ${escapeHtml(item.name || item.snapshotId || "снимок объединения")}</summary><p>Последний снимок с MAC · ${escapeHtml(item.lastSeen?.name || item.lastSeen?.snapshotId || "")} · ${escapeHtml(item.lastSeen?.date || "")}</p><div class="churn-transition-context">${item.before ? `<section><h4>Последние известные данные</h4>${deviceTable([item.before], { wrapAddresses: true })}</section>` : ""}${item.after ? `<section><h4>Данные при возвращении</h4>${deviceTable([item.after], { wrapAddresses: true })}</section>` : ""}</div></details></li>`).join("")}</ol></details>`
          : '<p class="empty">Переходы не найдены для текущих фильтров.</p>';
        row.dataset.loaded = "true";
        row.hidden = false;
        button.setAttribute("aria-expanded", "true");
      } catch (error) {
        content.textContent = error?.message || String(error);
        row.hidden = false;
      } finally {
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = buttonLabel;
        }
      }
    });
    if (query) rows.querySelector("[data-churn-transitions]")?.click();
  };
  $("#openChurnButton").onclick = () => openChurn();
  $("#churnRanking").onclick = (event) => {
    const button = event.target.closest("[data-churn-open]");
    if (button) openChurn(button.dataset.churnOpen);
  };
  renderAnalyticsStatusRoster(analytics, analytics.dashboardFilters.status).then(() => {
    if (state.analytics === analytics) return renderAnalyticsChangeCategories(analytics.comparison);
  }).catch(showError);
  applyDashboardWidgetVisibility();
  $("#dashboardDistinctPanel").hidden = false;
  $("#datasetOverview").innerHTML = renderOverview(analytics.dataset);
  const occupancy = analytics.dataset.roomOccupancy;
  $("#roomOccupancyStatus").textContent = `Распределено ${occupancy.assignedDevices.toLocaleString("ru-RU")} из ${analytics.dataset.summary.devices.toLocaleString("ru-RU")} (${occupancy.assignedPercent.toFixed(1)}%) · без помещения ${occupancy.unassignedDevices.toLocaleString("ru-RU")} · помещений ${occupancy.uniqueRooms.toLocaleString("ru-RU")} · среднее ${occupancy.averageDevicesPerRoom.toFixed(1)} устройства на помещение`;
  renderRanked($("#roomOccupancyRanking"), occupancy.rooms.map((item) => ({ label: `${item.label} · ${item.percentOfAssigned.toFixed(1)}% распределённых`, value: item.count })), "Нет данных о заполненных помещениях");
  analytics.datasetReportText = [
    `Выбранный Final · ${analytics.current?.name || "без названия"}`,
    `Уникальные MAC основного файла · ${analytics.current?.mainUniqueMacs ?? "не сохранено"}`,
    `Последний успешный Final · ${analytics.unassignedSnapshot.name} · без помещения ${analytics.kpis.withoutRoom.toLocaleString("ru-RU")}`,
    "", analytics.dataset.reportText,
  ].join("\n");
  $("#analyticsReportPreview").textContent = analytics.datasetReportText;
  $("#exportAnalyticsReportButton").disabled = !analytics.dataset.summary.devices;
  const clusterSummary = $("#clusterSummary");
  const clusteringSnapshotId = analytics.current?.id || "";
  if (pyqtClusteringSnapshotId !== clusteringSnapshotId) {
    pyqtClusteringController?.abort();
    pyqtClusteringController = null;
    pyqtClusteringSnapshotId = clusteringSnapshotId;
    const clusteringSummary = $("#pyqtClusteringSummary");
    clusteringSummary.hidden = true;
    clusteringSummary.textContent = "";
  }
  const clusteringButton = $("#runPyqtClusteringButton");
  clusteringButton.disabled = !clusteringSnapshotId || Number(analytics.current?.deviceCount || 0) < 3 || Boolean(pyqtClusteringController);
  clusterSummary.innerHTML = renderClusters(analytics.dataset, 50, state.analyticsClusterPage);
  clusterSummary.onclick = (event) => {
    const button = event.target.closest("[data-cluster-page]");
    if (!button || button.disabled) return;
    const page = Number(button.dataset.clusterPage) || 0;
    const clusters = analytics.dataset.clusters;
    if (!clusters.queryId) {
      state.analyticsClusterPage = page;
      clusters.pageItems = null;
      clusters.page = page;
      clusterSummary.innerHTML = renderClusters(analytics.dataset, 50, page);
      return;
    }
    const after = page > state.analyticsClusterPage ? clusters.nextCursor : state.analyticsClusterCursors[page];
    if (!after && page > 0) return;
    database.analyticsAggregatePage(clusters.queryId, "cluster", { after, limit: 50 }).then((result) => {
      if (state.analytics !== analytics) return;
      state.analyticsClusterPage = page;
      state.analyticsClusterCursors[page] = after || null;
      state.analyticsClusterCursors[page + 1] = result.nextCursor;
      clusters.pageItems = result.rows.map((row) => ({ ...row.data, id: row.value, count: row.count }));
      clusters.page = page;
      clusters.pageTotal = result.total;
      clusters.pageHasMore = result.hasMore;
      clusters.nextCursor = result.nextCursor;
      clusterSummary.innerHTML = renderClusters(analytics.dataset, 50, page);
    }).catch(showError);
  };
  const topologySummary = $("#topologySummary");
  const paintTopology = () => {
    const openSwitches = new Set([...topologySummary.querySelectorAll("details.local-topology-node[open]")].map((item) => item.dataset.topologyNode));
    const openPorts = new Set([...topologySummary.querySelectorAll("details.local-topology-port[open]")].map((item) => item.dataset.topologyPortDetail));
    topologySummary.innerHTML = renderTopology(
      analytics.dataset,
      20,
      state.analyticsTopologyPage,
      50,
      state.analyticsTopologyPortPages,
      state.analyticsTopologyDevicePages,
      state.analyticsTopologyUnassignedPage,
      state.analyticsTopologyDevicePageData,
      state.analyticsTopologyUnassignedPageData,
    );
    topologySummary.querySelectorAll("details.local-topology-node").forEach((item) => { item.open = openSwitches.has(item.dataset.topologyNode); });
    topologySummary.querySelectorAll("details.local-topology-port").forEach((item) => { item.open = openPorts.has(item.dataset.topologyPortDetail); });
  };
  const fetchTopologySwitchPage = async (page) => {
    const topology = analytics.dataset.topology;
    if (!topology.queryId || page < 0) return;
    const backwards = page < state.analyticsTopologyPage;
    const cursor = backwards ? topology.firstCursor : topology.nextCursor;
    if (!cursor && (backwards || page > 0)) return;
    const result = await database.analyticsAggregateRankedPage(topology.queryId, "topology-switch", {
      ...(backwards ? { before: cursor } : { after: cursor }),
      limit: 20,
    });
    if (state.analytics !== analytics) return;
    const nodes = await loadTopologyAggregateNodes(topology.queryId, result.rows, 50);
    if (state.analytics !== analytics) return;
    topology.nodes = nodes;
    topology.pageItems = nodes;
    topology.page = page;
    topology.pageTotal = result.total;
    topology.pageHasMore = result.hasMore;
    topology.firstCursor = result.firstCursor;
    topology.nextCursor = result.nextCursor;
    state.analyticsTopologyPage = page;
    state.analyticsTopologyPortPages = {};
    state.analyticsTopologyDevicePages = {};
    state.analyticsTopologyDevicePageData = {};
    paintTopology();
  };
  const fetchTopologyChildPage = async (switchIp, kind, page) => {
    const topology = analytics.dataset.topology;
    const node = topology.nodes.find((item) => item.switchIp === switchIp);
    if (!topology.queryId || !node || page < 0) return;
    const metric = kind === "ports" ? `topology-port:${switchIp}` : `topology-room:${switchIp}`;
    const current = kind === "ports" ? node.portPageData : node.roomPageData;
    if (!current) return;
    const backwards = page < current.page;
    const cursor = backwards ? current.firstCursor : current.nextCursor;
    if (!cursor && (backwards || page > 0)) return;
    const result = await database.analyticsAggregateValuePage(topology.queryId, metric, {
      ...(backwards ? { before: cursor } : { after: cursor }),
      limit: 50,
    });
    if (state.analytics !== analytics || !topology.nodes.includes(node)) return;
    if (kind === "ports") {
      node.ports = result.rows.map((item) => ({ port: item.value, deviceCount: item.count }));
      node.portPageData = { page, firstCursor: result.firstCursor, nextCursor: result.nextCursor, hasMore: result.hasMore };
      state.analyticsTopologyDevicePages = {};
      state.analyticsTopologyDevicePageData = {};
    } else {
      node.rooms = result.rows.map((item) => item.value);
      node.roomPageData = { page, firstCursor: result.firstCursor, nextCursor: result.nextCursor, hasMore: result.hasMore };
    }
    paintTopology();
  };
  const rememberTopologyPage = (target, key, value, limit = 50) => {
    delete target[key];
    target[key] = value;
    while (Object.keys(target).length > limit) delete target[Object.keys(target)[0]];
  };
  const fetchPortDevicePage = async (portKey, page) => {
    const snapshotId = analytics.current?.id;
    if (!snapshotId) return;
    const currentData = state.analyticsTopologyDevicePageData[portKey];
    if (currentData?.page === page) return;
    const [switchIp, switchPort] = JSON.parse(portKey);
    const result = await database.loadSnapshotDevicePage(snapshotId, { switchIp, switchPort, page: page + 1, limit: 50 });
    if (state.analytics !== analytics || state.analytics.current?.id !== snapshotId || state.analyticsTopologyDevicePages[portKey] !== page) return;
    rememberTopologyPage(state.analyticsTopologyDevicePageData, portKey, { page, devices: result.devices, total: result.total });
    paintTopology();
  };
  const fetchUnassignedPage = async (page) => {
    const snapshotId = analytics.current?.id;
    if (!snapshotId) return;
    if (state.analyticsTopologyUnassignedPageData?.page === page) return;
    const result = await database.loadSnapshotDevicePage(snapshotId, { unassigned: true, page: page + 1, limit: 50 });
    if (state.analytics !== analytics || state.analytics.current?.id !== snapshotId || state.analyticsTopologyUnassignedPage !== page) return;
    state.analyticsTopologyUnassignedPageData = { page, devices: result.devices, total: result.total };
    paintTopology();
  };
  paintTopology();
  topologySummary.onclick = (event) => {
    const switchButton = event.target.closest("[data-topology-switch-page]");
    if (switchButton && !switchButton.disabled) {
      fetchTopologySwitchPage(Number(switchButton.dataset.topologySwitchPage) || 0).catch(showError);
      return;
    }
    const portButton = event.target.closest("[data-topology-port-page]");
    if (portButton && !portButton.disabled) {
      fetchTopologyChildPage(portButton.dataset.topologySwitch, "ports", Number(portButton.dataset.topologyPortPage) || 0).catch(showError);
      return;
    }
    const roomButton = event.target.closest("[data-topology-room-page]");
    if (roomButton && !roomButton.disabled) {
      fetchTopologyChildPage(roomButton.dataset.topologySwitch, "rooms", Number(roomButton.dataset.topologyRoomPage) || 0).catch(showError);
      return;
    }
    const loadPortsButton = event.target.closest("[data-topology-load-ports]");
    if (loadPortsButton && !loadPortsButton.disabled) {
      fetchTopologyChildPage(loadPortsButton.dataset.topologyLoadPorts, "ports", 0).catch(showError);
      return;
    }
    const deviceButton = event.target.closest("[data-topology-device-page]");
    if (deviceButton && !deviceButton.disabled) {
      rememberTopologyPage(state.analyticsTopologyDevicePages, deviceButton.dataset.topologyPortKey, Number(deviceButton.dataset.topologyDevicePage) || 0);
      fetchPortDevicePage(deviceButton.dataset.topologyPortKey, state.analyticsTopologyDevicePages[deviceButton.dataset.topologyPortKey]).catch(showError);
      paintTopology();
      return;
    }
    const loadDeviceButton = event.target.closest("[data-topology-load-device-page]");
    if (loadDeviceButton && !loadDeviceButton.disabled) {
      const portKey = loadDeviceButton.dataset.topologyPortKey;
      const page = Number(loadDeviceButton.dataset.topologyLoadDevicePage) || 0;
      rememberTopologyPage(state.analyticsTopologyDevicePages, portKey, page);
      fetchPortDevicePage(portKey, page).catch(showError);
      return;
    }
    const unassignedButton = event.target.closest("[data-topology-unassigned-page]");
    if (unassignedButton && !unassignedButton.disabled) {
      state.analyticsTopologyUnassignedPage = Number(unassignedButton.dataset.topologyUnassignedPage) || 0;
      fetchUnassignedPage(state.analyticsTopologyUnassignedPage).catch(showError);
      paintTopology();
      return;
    }
    const loadUnassignedButton = event.target.closest("[data-topology-load-unassigned-page]");
    if (loadUnassignedButton && !loadUnassignedButton.disabled) {
      state.analyticsTopologyUnassignedPage = Number(loadUnassignedButton.dataset.topologyLoadUnassignedPage) || 0;
      fetchUnassignedPage(state.analyticsTopologyUnassignedPage).catch(showError);
    }
  };
  state.analyticsAutoRefreshing = false;
}

let pyqtClusteringController = null;
let pyqtClusteringSnapshotId = "";

async function runPyqtClustering(analytics) {
  const snapshotId = analytics?.current?.id;
  const deviceCount = Number(analytics?.current?.deviceCount || 0);
  const status = $("#pyqtClusteringSummary");
  const button = $("#runPyqtClusteringButton");
  if (!snapshotId || !Number.isSafeInteger(deviceCount) || deviceCount < 3) {
    status.hidden = false;
    status.textContent = "Для кластеризации нужны минимум три устройства в выбранном снимке объединения.";
    return;
  }
  pyqtClusteringController?.abort();
  const controller = new AbortController();
  pyqtClusteringController = controller;
  pyqtClusteringSnapshotId = snapshotId;
  const stillCurrent = () => !controller.signal.aborted && state.analytics === analytics && analytics.current?.id === snapshotId;
  status.hidden = false;
  status.textContent = "Проверка доступной памяти…";
  button.disabled = true;
  button.textContent = "Кластеризация…";
  try {
    // Float32 input and float64 standardized rows coexist, with two label
    // buffers possible during Lloyd convergence and one distance per device.
    assertBrowserHeapCapacity(deviceCount * 112 + 1024 * 1024);
    const features = new Float32Array(deviceCount * 8);
    let position = 0;
    status.textContent = `Чтение признаков: 0 из ${deviceCount.toLocaleString("ru-RU")}…`;
    await database.forEachSnapshotChunk(snapshotId, (devices) => {
      if (!stillCurrent()) throw new DOMException("Анализ изменился", "AbortError");
      for (const device of devices) {
        if (position >= deviceCount) throw new Error("Кластеризация остановлена: записей в снимок объединения больше метаданных");
        writePyqtDeviceFeatures(device, features, position * 8);
        position += 1;
      }
      status.textContent = `Чтение признаков: ${position.toLocaleString("ru-RU")} из ${deviceCount.toLocaleString("ru-RU")}…`;
    }, { onProgress: ({ phase, visitedDevices }) => {
      if (phase === "chunk-start") status.textContent = `Чтение признаков: ${Number(visitedDevices || 0).toLocaleString("ru-RU")} из ${deviceCount.toLocaleString("ru-RU")}…`;
    } });
    if (!stillCurrent()) return;
    if (position !== deviceCount) throw new Error(`Кластеризация остановлена: прочитано ${position} из ${deviceCount} устройств`);
    status.textContent = `Стандартизация восьми признаков: ${position.toLocaleString("ru-RU")} устройств…`;
    const result = await clusterPyqtFeatureRows(features, {
      clusters: 3,
      restarts: 10,
      maxIterations: 300,
      seed: 42,
      signal: controller.signal,
      onProgress: ({ stage, iteration, restart, restarts }) => {
        if (!stillCurrent()) controller.abort();
        if (stage === "restart") status.textContent = `K-means: перезапуск ${restart} из ${restarts}…`;
        else status.textContent = `K-means: итерация ${iteration}…`;
      },
    });
    if (!stillCurrent()) return;
    if (result.status !== "ok") {
      status.textContent = "Для кластеризации нужны минимум три устройства.";
      return;
    }
    const compacted = compactPyqtClusterLabels(result.labels);
    const clusters = Array.from({ length: compacted.clusterCount }, () => ({ count: 0, vendors: new Set(), rooms: new Set(), switches: new Set() }));
    position = 0;
    status.textContent = "Сводка кластеров: повторное чтение выбранного снимка объединения…";
    await database.forEachSnapshotChunk(snapshotId, (devices) => {
      if (!stillCurrent()) throw new DOMException("Анализ изменился", "AbortError");
      for (const device of devices) {
        const cluster = clusters[compacted.labels[position++]];
        if (!cluster) continue;
        cluster.count += 1;
        const addTopValue = (set, value) => {
          const normalized = text(value);
          if (normalized && !["unknown", "не указано"].includes(normalized.toLocaleLowerCase()) && set.size < 3) set.add(normalized);
        };
        addTopValue(cluster.vendors, device.vendor || device.manufacturer);
        addTopValue(cluster.rooms, device.room);
        addTopValue(cluster.switches, device.switchIp || device.switch_ip);
      }
      status.textContent = `Сводка кластеров: ${position.toLocaleString("ru-RU")} из ${deviceCount.toLocaleString("ru-RU")}…`;
    });
    if (!stillCurrent()) return;
    if (position !== deviceCount) throw new Error(`Сводка кластеров остановлена: повторно прочитано ${position} из ${deviceCount} устройств`);
    const examples = (values) => [...values].map((value) => escapeHtml(value)).join(", ");
    status.innerHTML = `<strong>K-means по 8 признакам · ${deviceCount.toLocaleString("ru-RU")} устройств · ${result.clusterCount} кластера</strong><ol>${clusters.map((cluster, index) => `<li><strong>Кластер ${index + 1}:</strong> ${cluster.count.toLocaleString("ru-RU")} устройств${cluster.vendors.size ? `<br>Производители: ${examples(cluster.vendors)}` : ""}${cluster.rooms.size ? `<br>Помещения: ${examples(cluster.rooms)}` : ""}${cluster.switches.size ? `<br>Коммутаторы: ${examples(cluster.switches)}` : ""}</li>`).join("")}</ol><small>Локальный K-means++ · StandardScaler · 10 запусков · seed 42</small>`;
  } catch (error) {
    if (error?.name === "AbortError") {
      if (state.analytics === analytics) status.textContent = "Кластеризация отменена.";
      else { status.hidden = true; status.textContent = ""; }
    } else {
      status.textContent = `Ошибка кластеризации: ${error?.message || String(error)}`;
      showError(error);
    }
  } finally {
    if (pyqtClusteringController === controller) pyqtClusteringController = null;
    if (state.analytics === analytics) {
      button.disabled = !snapshotId || deviceCount < 3;
      button.textContent = "Кластеризация устройств";
    }
  }
}

function paintHistoryBackfill(analytics) {
  const status = $("#analyticsHistoryFallback");
  const restored = Number(analytics.historyBackfill?.restoredFields || 0);
  const ambiguous = Number(analytics.historyBackfill?.ambiguousMatches || 0);
  status.hidden = !restored && !ambiguous;
  status.textContent = status.hidden ? "" : `Базовый снимок объединения: восстановлено исторических значений ${restored.toLocaleString("ru-RU")}; неоднозначных совпадений оставлено без переноса: ${ambiguous.toLocaleString("ru-RU")}.`;
}

async function renderMacOptions(query = $("#macHistorySearch").value) {
  const requestId = ++macHistoryOptionsRequest;
  const search = String(query || "").trim();
  const macs = await database.inventoryMacSuggestions(search, 100);
  if (requestId !== macHistoryOptionsRequest || $("#macHistorySearch").value.trim() !== search) return;
  const options = $("#macHistoryOptions");
  options.replaceChildren(...macs.map((mac) => {
    const option = document.createElement("option");
    option.value = mac;
    return option;
  }));
}

async function initializeHistoryLog() {
  if (state.historyLog.initializing) return state.historyLog.initializing;
  const initializing = (async () => {
    const storedColumns = await database.getSetting("historyLogColumns", null);
    const storedWidths = await database.getSetting("historyLogColumnWidths", null);
    state.historyLog.columns = normalizedHistoryLogColumns(storedColumns);
    state.historyLog.columnWidths = normalizedHistoryLogColumnWidths(storedWidths);
    if (!Object.values(state.historyLog.filters).some((value) => String(value || "").trim())) {
      state.historyLog.filters = defaultHistoryLogFilters();
      for (const [name, value] of Object.entries(state.historyLog.filters)) {
        $("#historyLogFilters").elements.namedItem(name).value = value;
      }
    }
    $("#historyLogColumns").innerHTML = historyLogColumnControls(state.historyLog.columns, state.historyLog.columnWidths);
    await loadHistoryLog({ filters: state.historyLog.filters, cursor: null, previous: [] });
    state.historyLog.initialized = true;
  })();
  state.historyLog.initializing = initializing;
  try {
    await initializing;
  } finally {
    if (state.historyLog.initializing === initializing) state.historyLog.initializing = null;
  }
}

function setVendorDetectorControlsEnabled(enabled) {
  for (const selector of ["#vendorOuiEnabled", "#vendorMac5Enabled", "#vendorTextEnabled", "#vendorInferenceEnabled", "#vendorInferenceThreshold"]) {
    $(selector).disabled = !enabled;
  }
}

function applyVendorDetectorSettings(settings) {
  state.vendorDetectorSettings = normalizeVendorDetectorSettings(settings);
  $("#vendorDetectorEnabled").checked = state.vendorDetectorSettings.enabled;
  $("#vendorOuiEnabled").checked = state.vendorDetectorSettings.useOui3;
  $("#vendorMac5Enabled").checked = state.vendorDetectorSettings.useMac5;
  $("#vendorTextEnabled").checked = state.vendorDetectorSettings.useText;
  $("#vendorInferenceEnabled").checked = state.vendorDetectorSettings.useInference;
  setVendorDetectorControlsEnabled(state.vendorDetectorSettings.enabled);
  const percent = Math.round(state.vendorDetectorSettings.confidenceThreshold * 100);
  $("#vendorInferenceThreshold").value = String(percent);
  $("#vendorInferenceThresholdLabel").textContent = `${percent}%`;
}

function applyHistoryEnrichmentSettings(settings) {
  state.historyEnrichmentSettings = normalizeHistoryEnrichmentSettings(settings);
  $("#historyEnrichmentEnabled").checked = state.historyEnrichmentSettings.enabled;
  $("#historyEnrichmentPriority").checked = state.historyEnrichmentSettings.priorityHistory;
  $("#historyEnrichmentPrecedenceProfile").value = state.historyEnrichmentSettings.precedenceProfile;
  $("#historyEnrichmentOui").checked = state.historyEnrichmentSettings.useOuiMatch;
  $("#historyEnrichmentMac5").checked = state.historyEnrichmentSettings.useMac5Match;
}

function applyIpEnrichmentSettings(settings) {
  state.ipEnrichmentSettings = normalizeIpEnrichmentSettings(settings);
  $("#ipEnrichmentEnabled").checked = state.ipEnrichmentSettings.enabled;
  $("#ipEnrichmentPartial").checked = state.ipEnrichmentSettings.partialMatch;
  $("#ipEnrichmentOverwrite").checked = state.ipEnrichmentSettings.overwrite;
  $("#ipHistoricalAddressEnabled").checked = state.ipEnrichmentSettings.historicalAddress;
}

function applyEnrichmentFieldSettings(settings) {
  state.enrichmentFieldSettings = normalizeEnrichmentFieldSettings(settings);
  $$("[data-enrichment-field]").forEach((input) => {
    input.checked = state.enrichmentFieldSettings[input.dataset.enrichmentField];
  });
}

function applyComparisonSettings(settings) {
  state.comparisonSettings = normalizeComparisonSettings(settings);
  $$("[data-comparison-field]").forEach((input) => {
    input.checked = state.comparisonSettings.fields[input.dataset.comparisonField];
  });
  const threshold = $("#comparisonThreshold");
  if (threshold) threshold.value = String(state.comparisonSettings.threshold);
  const value = $("#comparisonThresholdValue");
  if (value) value.textContent = `${state.comparisonSettings.threshold}%`;
}

function applyOuiFormatSettings(settings) {
  state.ouiFormats = normalizeOuiFormats(settings);
  $$("[data-oui-format]").forEach((input) => {
    input.checked = state.ouiFormats[input.dataset.ouiFormat];
  });
}

async function saveOuiFormatSettings() {
  const settings = normalizeOuiFormats(Object.fromEntries(
    $$("[data-oui-format]").map((input) => [input.dataset.ouiFormat, input.checked]),
  ));
  await database.setSetting("ouiFormats", settings);
  applyOuiFormatSettings(settings);
  if (state.fileCompare.result?.comparison) renderFileCompareResult(state.fileCompare.result).catch(showError);
}

async function saveEnrichmentFieldSettings() {
  const settings = normalizeEnrichmentFieldSettings(Object.fromEntries(
    $$("[data-enrichment-field]").map((input) => [input.dataset.enrichmentField, input.checked]),
  ));
  await database.setSetting("enrichmentFieldSettings", settings);
  applyEnrichmentFieldSettings(settings);
  $("#enrichmentFieldSettingsStatus").textContent = "Поля слияния сохранены в этой базе браузера.";
}

async function saveComparisonSettings() {
  const settings = normalizeComparisonSettings({
    fields: Object.fromEntries($$("[data-comparison-field]").map((input) => [input.dataset.comparisonField, input.checked])),
    threshold: Number($("#comparisonThreshold")?.value),
  });
  await database.setSetting("comparisonSettings", settings);
  applyComparisonSettings(settings);
  $("#comparisonSettingsStatus").textContent = "Настройки сравнения сохранены в этой базе браузера.";
}

async function saveVendorDetectorSettings() {
  const settings = normalizeVendorDetectorSettings({
    enabled: $("#vendorDetectorEnabled").checked,
    useOui3: $("#vendorOuiEnabled").checked,
    useMac5: $("#vendorMac5Enabled").checked,
    useText: $("#vendorTextEnabled").checked,
    useInference: $("#vendorInferenceEnabled").checked,
    confidenceThreshold: Number($("#vendorInferenceThreshold").value) / 100,
  });
  await database.setSetting("vendorDetectorSettings", settings);
  applyVendorDetectorSettings(settings);
  $("#vendorInferenceStatus").textContent = "Настройки OUI, MAC5 и локального автоопределения сохранены. Они применятся при следующем объединении.";
}

async function saveHistoryEnrichmentSettings() {
  const settings = normalizeHistoryEnrichmentSettings({
    enabled: $("#historyEnrichmentEnabled").checked,
    priorityHistory: $("#historyEnrichmentPriority").checked,
    precedenceProfile: $("#historyEnrichmentPrecedenceProfile").value,
    useOuiMatch: $("#historyEnrichmentOui").checked,
    useMac5Match: $("#historyEnrichmentMac5").checked,
  });
  await database.setSetting("historyEnrichmentSettings", settings);
  applyHistoryEnrichmentSettings(settings);
  $("#historyEnrichmentStatus").textContent = "Настройки сохранены в этой базе браузера и применятся при следующем объединении.";
}

async function saveIpEnrichmentSettings() {
  const settings = normalizeIpEnrichmentSettings({
    enabled: $("#ipEnrichmentEnabled").checked,
    partialMatch: $("#ipEnrichmentPartial").checked,
    overwrite: $("#ipEnrichmentOverwrite").checked,
    historicalAddress: $("#ipHistoricalAddressEnabled").checked,
  });
  await database.setSetting("ipEnrichmentSettings", settings);
  applyIpEnrichmentSettings(settings);
  $("#ipEnrichmentStatus").textContent = "Настройки сохранены локально и применятся при следующем объединении.";
}

async function inventorySearchExportMatcher(query) {
  const mac = exactMacSearchQuery(query);
  if (!mac) return (device, search) => !search || matchesDeviceSearch(device, search);
  if ($("#showInventoryMacCandidates").checked) return (device) => {
    let matched = false;
    visitDeviceMacAddresses(device, (candidate) => { if (candidate === mac) matched = true; });
    return matched;
  };
  const result = await database.searchInventory({ query, pageSize: 1 });
  return (device) => device.id === result.items[0]?.id;
}

async function exportSearchCsv() {
  const columns = visibleInventoryColumns(state.inventoryColumnConfig);
  const query = keyText(state.search);
  const iterable = inventorySearchCsvChunks({
    readPage: ({ afterId, limit }) => database.inventoryPage({ afterId, limit }),
    query,
    columns,
    matches: await inventorySearchExportMatcher(query),
    cellText: (device, key, rowNumber) => inventoryCellText(device, key, rowNumber),
    pageSize: 500,
    chunkRows: 500,
  });
  const mime = "text/csv;charset=utf-8";
  const stream = readableTextStreamFromIterable(iterable);
  await downloadReadableStream("devices.csv", stream, mime, "Inventory CSV");
}

async function exportSearchXlsx() {
  const button = $("#exportSearchXlsxButton");
  const query = keyText(state.search);
  const columns = visibleInventoryColumns(state.inventoryColumnConfig);
  const result = await createInventorySearchXlsxSheets(database, {
    query,
    matches: await inventorySearchExportMatcher(query),
    columns,
    onProgress: (exported, total) => { button.textContent = `Excel · ${exported.toLocaleString("ru-RU")} / ${total.toLocaleString("ru-RU")}`; },
  });
  const validation = new globalThis.TransformStream({
    async flush() {
      if (result.exported !== result.total) throw new Error(`Экспортировано ${result.exported} из ${result.total} строк поиска. Повторите экспорт.`);
    },
  });
  await downloadReadableStream("devices-search.xlsx", createXlsxWorkbookStream(result.sheets).pipeThrough(validation), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Поиск Inventory Excel");
  button.textContent = `Excel · ${result.exported.toLocaleString("ru-RU")}`;
  globalThis.setTimeout(() => { if (button.isConnected) button.textContent = "Excel / XLSX"; }, 4_000);
}

async function exportMainOnlyXlsx() {
  const filename = "main-only-unique-macs.xlsx";
  const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const description = "Уникальные MAC только в файлах от сетевиков";
  const button = $("#exportMainOnlyXlsxButton");
  const handleRequest = requestReadableStreamFileHandle({ suggestedName: filename, description, mimeType, extension: ".xlsx" });
  const queryId = `main-only-export:${Date.now()}:${crypto.randomUUID()}`;
  button.disabled = true;
  try {
    const { fileHandle, cancelled } = await resolveSaveHandle(handleRequest);
    if (cancelled) return;
    await database.clearExpiredAnalyticsAggregateQueries("main-only-export:");
    const catalog = await database.analyticsSnapshotCatalog(state.snapshotMetadata, {
      includeArchives: true, selectedArchiveIds: state.analyticsArchiveFileIds,
    });
    const available = new Map(state.snapshotMetadata.map((snapshot) => [snapshot.id, snapshot]));
    for (const snapshot of catalog.snapshots) available.set(snapshot.id, snapshot);
    const total = await database.buildMainOnlyExportIndex(queryId, [...available.values()], catalog.sources, (done, count) => {
      button.textContent = `Файлы от сетевиков · ${done} / ${count}`;
    });
    const columns = inventoryOutputColumns();
    if (!columns.some(({ key }) => key === "mac")) columns.unshift({ key: "mac", label: "MAC" });
    columns.push({ key: "mainSnapshot", label: "Последний снимок с MAC" }, { key: "mainObservedAt", label: "Дата наблюдения" });
    const rows = database.iterateMainOnlyExportDevices(queryId);
    try {
      const sheets = deviceXlsxSheets("MAC только в Main", columns, rows, total);
      await downloadReadableStream(filename, createXlsxWorkbookStream(sheets), mimeType, description, fileHandle);
    } finally { await rows.return(); }
  } finally {
    try { await database.clearAnalyticsAggregateQuery(queryId); }
    finally {
      button.textContent = "Уникальные MAC только в Main · XLSX";
      button.disabled = false;
    }
  }
}

async function projectConfirmedAddresses(devices) {
  if (!state.ipEnrichmentSettings.historicalAddress) return;
  const ips = new Set(devices.filter((device) => device && (!text(device.address) || isFloorOnlyAddress(device.address)) && (!text(device.physicalAddress) || isFloorOnlyAddress(device.physicalAddress))).map((device) => normalizeIp(device.switchIp)).filter(Boolean));
  if (!ips.size) return;
  const accumulator = createHistoricalAddressAccumulator();
  await database.forEachSwitchAddressEvidenceForIps([...ips], (record) => accumulator.add(record));
  const index = accumulator.finish();
  for (const device of devices) if (device && device.switchAddressEvidenceConflict !== true) applyHistoricalAddress(device, index, { rejectConflicts: true });
}

async function projectTimelineAddresses(events) {
  const copies = new Map();
  for (const event of events) for (const device of [event.before, event.after]) {
    if (device) copies.set(device, { switchIp: device.switchIp, address: device.address, physicalAddress: device.physicalAddress });
  }
  await projectConfirmedAddresses([...copies.values()]);
  return events.map((event) => {
    const withSuggestion = (device) => {
      const suggestion = copies.get(device);
      return suggestion?.addressConfidence === undefined ? device : { ...device, inferredAddress: suggestion.address };
    };
    return { ...event, before: withSuggestion(event.before), after: withSuggestion(event.after) };
  });
}

async function openMacHistory({ includeOptionalHostHistory = false, dialogMac = "" } = {}) {
  const mac = normalizeMac(dialogMac || $("#macHistorySearch").value);
  if (!mac) throw new Error("Введите корректный MAC-адрес");
  const queryProperty = dialogMac ? "dialogMacTimelineQueryId" : "activeMacTimelineQueryId";
  const previousQueryId = state[queryProperty];
  const queryId = `mac-timeline:${globalThis.crypto.randomUUID()}`;
  state[queryProperty] = queryId;
  const dialog = dialogMac ? $("#macHistoryDialog") : null;
  if (dialog) showDialog(dialog, `История MAC · ${mac}`, '<div data-mac-dialog-summary></div><div data-mac-dialog-timeline role="region" aria-label="Снимки MAC"><p role="status">Загрузка истории…</p></div>');
  const isCurrent = () => state[queryProperty] === queryId && (!dialog || dialog.open);
  const orderedSnapshots = state.analyticsSnapshotScope.snapshots;
  const pendingRows = [];
  const pendingSnapshots = [];
  const pendingLookups = [];
  const pendingCandidates = [];
  const stats = { eventCount: 0, appearanceCount: 0, movementCount: 0, firstTimestamp: null, lastTimestamp: null };
  let sequence = 0;
  const sortableEventKey = (event) => {
    sequence += 1;
    const parsed = Date.parse(event?.date || event?.timestamp || event?.createdAt || "");
    const timestamp = Number.isFinite(parsed) ? parsed + 8_640_000_000_000_000 : 18_000_000_000_000_000;
    return `${String(timestamp).padStart(17, "0")}:${String(sequence).padStart(16, "0")}`;
  };
  const isAppearance = (event) => !event.historyOnly && ["first", "present", "changed", "observation", "ambiguous"].includes(event.status);
  const timeline = createMacTimelineAccumulator(mac, {
    dedupeStableEventIds: false,
    retainEvents: false,
    retainHistoryIndex: false,
    retainSnapshotMetadata: false,
    onEvent: (event) => {
      const key = sortableEventKey(event);
      pendingRows.push({ key, event });
      const snapshotId = String(event.snapshotId || "");
      if (snapshotId && !event.historyOnly) {
        pendingLookups.push({ metric: "snapshot-event", value: snapshotId, data: {
          status: event.status,
          eventKey: key,
          candidateCount: Number(event.candidateCount) || (event.candidates || []).length,
          ...(event.status === "ambiguous" ? { candidates: (event.candidates || []).map((candidate) => ({ id: candidate.id || "", mac: candidate.mac || "" })) } : {}),
        } });
        if (event.status === "first" || event.status === "absent") {
          pendingLookups.push({ metric: "snapshot-status", value: JSON.stringify([snapshotId, event.status]), data: {} });
        }
        for (const [changeIndex, change] of (event.changes || []).entries()) {
          const lookupKey = macTimelineHistoryLookupKey(snapshotId, change.field, change.oldValue, change.newValue);
          if (lookupKey) pendingLookups.push({ metric: "change", value: lookupKey, data: { eventKey: key, changeIndex } });
        }
      }
      stats.eventCount += 1;
      if (isAppearance(event)) {
        stats.appearanceCount += 1;
        const timestamp = Date.parse(event.date || "");
        if (Number.isFinite(timestamp)) {
          stats.firstTimestamp = stats.firstTimestamp === null ? timestamp : Math.min(stats.firstTimestamp, timestamp);
          stats.lastTimestamp = stats.lastTimestamp === null ? timestamp : Math.max(stats.lastTimestamp, timestamp);
        }
      }
      stats.movementCount += Array.isArray(event.changes) ? event.changes.length : 0;
      return key;
    },
  });
  const flushTimelineBuffers = async () => {
    while (pendingRows.length || pendingSnapshots.length || pendingLookups.length || pendingCandidates.length) {
      const rows = pendingRows.splice(0, 500);
      const snapshots = pendingSnapshots.splice(0, 500);
      const lookups = pendingLookups.splice(0, 500);
      const candidates = pendingCandidates.splice(0, 500);
      await database.appendMacTimelinePage(queryId, rows, { snapshots, lookups, candidates });
    }
  };
  try {
    if (previousQueryId) await database.clearMacTimelineQuery(previousQueryId);
    await database.clearExpiredMacTimelineQueries();
    for (const metadata of orderedSnapshots) {
      if (!isCurrent()) { await database.clearMacTimelineQuery(queryId); return; }
      pendingSnapshots.push({ id: metadata.id, data: { name: metadata.name || metadata.id, createdAt: metadata.createdAt || "" } });
      let matchCount = 0;
      let firstMatch = null;
      const previewCandidates = [];
      await database.forEachSnapshotChunk(metadata.id, async (devices) => {
        for (const device of devices) {
          if (!deviceContainsNormalizedMac(device, mac)) continue;
          matchCount += 1;
          if (previewCandidates.length < 10) previewCandidates.push(compactMacTimelineDevice(device));
          if (matchCount === 1) {
            firstMatch = device;
            continue;
          }
          const candidate = (item) => compactMacTimelineDevice(item);
          if (matchCount === 2) pendingCandidates.push({ snapshotId: metadata.id, index: 0, data: candidate(firstMatch) });
          pendingCandidates.push({ snapshotId: metadata.id, index: matchCount - 1, data: candidate(device) });
          if (pendingCandidates.length >= 500) await flushTimelineBuffers();
        }
      });
      timeline.addSnapshot(metadata, matchCount > 1 ? previewCandidates : firstMatch ? [firstMatch] : [], { matchCount, candidatesInScratch: matchCount > 1 });
      if (pendingRows.length >= 400 || pendingSnapshots.length >= 500 || pendingLookups.length >= 400 || pendingCandidates.length >= 400) await flushTimelineBuffers();
    }
    await flushTimelineBuffers();
    await database.forEachMacHistoryPage(mac, async (page) => {
      for (const item of page) {
        if (String(item?.type || "").toLowerCase() !== "modified") continue;
        const lookupKey = macTimelineHistoryLookupKey(item.snapshotId, item.field, item.oldValue, item.newValue);
        const attached = await database.macTimelineAttachHistoryEvent(queryId, lookupKey, item.id);
        if (attached) continue;
        const context = await database.macTimelineSnapshotContext(queryId, item.snapshotId, { deviceId: item.deviceId });
        const event = createMacTimelineStandaloneHistoryEvent(item, context.snapshot, context.eventLookup ? { ...context.eventLookup, ...(context.event ? { after: context.event.after, candidates: context.event.candidates } : {}), ...(context.candidate ? { candidates: [context.candidate] } : {}) } : null);
        if (event) timeline.addEvent(event);
      }
      await flushTimelineBuffers();
    }, { scope: state.analyticsSnapshotScope });
    let legacyCursor = null;
    do {
      const page = await database.legacyObservationPage({ mac, cursor: legacyCursor, limit: 500 });
      for (const observation of page.rows) {
        const event = legacyObservationTimelineEvent(observation);
        if (event) timeline.addEvent(event);
      }
      await flushTimelineBuffers();
      legacyCursor = page.nextCursor;
      if (!page.hasMore) break;
    } while (legacyCursor);
    let hostHistoryCount = 0;
    if (includeOptionalHostHistory) {
      const status = $("#optionalHostMacHistoryStatus");
      status.textContent = "Читаю страницы History выбранного MAC из SQLite optional host…";
      let cursor = 0;
      let total = 0;
      let hasMore = true;
      while (hasMore) {
        const page = await listOptionalHostHistoryForMac(mac, { after: cursor, limit: 250 });
        total = page.total;
        for (const item of page.events) {
          if (item.payloadOmitted) continue;
          const snapshotId = item.sourceFinalId;
          const source = `SQLite optional host${item.source ? ` · ${item.source}` : ""}`;
          const device = { ...item, id: item.internalDeviceId || "", mac: item.mac || mac };
          if (item.eventType === "modified") {
            const historyItem = {
              id: `optional-host-${item.id}`,
              snapshotId,
              timestamp: item.observedAt,
              type: "modified",
              deviceId: item.internalDeviceId || "",
              mac: item.mac || mac,
              source,
              field: item.field,
              oldValue: item.fromValue,
              newValue: item.toValue,
              device,
            };
            const lookupKey = macTimelineHistoryLookupKey(snapshotId, historyItem.field, historyItem.oldValue, historyItem.newValue);
            const attached = await database.macTimelineAttachHistoryEvent(queryId, lookupKey, historyItem.id);
            if (!attached) {
              const context = await database.macTimelineSnapshotContext(queryId, snapshotId, { deviceId: historyItem.deviceId });
              const event = createMacTimelineStandaloneHistoryEvent(historyItem, context.snapshot, context.eventLookup ? { ...context.eventLookup, ...(context.event ? { after: context.event.after, candidates: context.event.candidates } : {}), ...(context.candidate ? { candidates: [context.candidate] } : {}) } : null);
              if (event) timeline.addEvent(event);
            }
            hostHistoryCount += 1;
            continue;
          }
          const expectedStatus = item.eventType === "added" ? "first" : "absent";
          if (!await database.macTimelineHasSnapshotStatus(queryId, snapshotId, expectedStatus)) {
            timeline.addEvent({
              date: item.observedAt,
              snapshotId,
              snapshotName: `SQLite · ${snapshotId}`,
              status: "observation",
              observationKind: `optional-host-${item.eventType}`,
              source,
              historyOnly: true,
              ...(item.eventType === "absent" ? { before: device } : { after: device }),
              changes: [],
            });
          }
          await database.macTimelineAddSnapshotStatus(queryId, snapshotId, expectedStatus);
          hostHistoryCount += 1;
        }
        await flushTimelineBuffers();
        if (page.nextCursor === null) {
          hasMore = false;
          continue;
        }
        if (page.nextCursor <= cursor) throw new Error("Курсор History optional host не продвинулся");
        cursor = page.nextCursor;
      }
      status.textContent = `History optional host: ${hostHistoryCount.toLocaleString("ru-RU")} событий из ${total.toLocaleString("ru-RU")}; данные показаны вместе с историей браузера.`;
    }
    await database.finalizeMacTimelineQuery(queryId);
    if (!isCurrent()) {
      await database.clearMacTimelineQuery(queryId);
      return;
    }
    const summary = await database.macTimelineSummary(queryId, stats);
    if (isCurrent()) renderMacHistory(queryId, summary, { dialog, isCurrent });
    finishProgress("Хронология построена");
  } catch (error) {
    const reportError = isCurrent();
    if (state[queryProperty] === queryId) state[queryProperty] = "";
    await database.clearMacTimelineQuery(queryId).catch(() => {});
    if (reportError) {
      if (dialog) dialog.querySelector("[data-mac-dialog-timeline]").textContent = error.message || "Не удалось открыть историю";
      throw error;
    }
  }
}

function renderMacHistory(queryId, summary, { dialog, isCurrent }) {
  const timeline = dialog?.querySelector("[data-mac-dialog-timeline]") || $("#macTimeline");
  const summaryHost = dialog?.querySelector("[data-mac-dialog-summary]") || $("#macTimelineSummary");
  const appearancesPanel = $("#macAppearancesPanel");
  let timelinePage = 1;
  let appearancePage = 1;
  let timelineRequest = 0;
  let appearanceRequest = 0;
  summaryHost.innerHTML = macTimelineSummaryStatsContent(summary);
  summaryHost.hidden = summary.eventCount === 0;
  const pageSize = 12;
  const renderTimelinePage = async () => {
    const requestId = ++timelineRequest;
    const page = await database.macTimelinePage(queryId, { page: timelinePage, limit: pageSize });
    const events = await projectTimelineAddresses(page.rows);
    if (requestId !== timelineRequest || !isCurrent()) return;
    timeline.innerHTML = macTimelineContent(events, { page: timelinePage, pageSize, alreadyOrdered: true, total: page.total, prePaged: true, previousEvent: page.previous });
  };
  renderTimelinePage().catch(showError);
  timeline.classList.toggle("empty", summary.eventCount === 0);
  timeline.onclick = (event) => {
    const candidateButton = event.target.closest("[data-mac-candidate-load]");
    if (candidateButton && !candidateButton.disabled) {
      candidateButton.disabled = true;
      const offset = Number(candidateButton.dataset.offset) || 0;
      database.macTimelineCandidatePage(queryId, candidateButton.dataset.macCandidateLoad, { offset, limit: 100 }).then((page) => {
        if (!isCurrent()) return;
        const block = candidateButton.closest(".mac-timeline-candidates");
        const list = block?.querySelector("ul");
        if (!block || !list) return;
        list.insertAdjacentHTML("beforeend", macTimelineCandidateRowsContent(page.rows).html);
        const loaded = offset + page.rows.length;
        if (page.hasMore) {
          candidateButton.dataset.offset = String(loaded);
          candidateButton.textContent = `Загрузить ещё · ${loaded.toLocaleString("ru-RU")} из ${page.total.toLocaleString("ru-RU")}`;
          candidateButton.disabled = false;
        } else candidateButton.remove();
      }).catch((error) => {
        candidateButton.disabled = false;
        showError(error);
      });
      return;
    }
    const button = event.target.closest("[data-mac-timeline-page]");
    if (!button || button.disabled) return;
    timelinePage = Number(button.dataset.macTimelinePage) || 1;
    renderTimelinePage().catch(showError);
  };
  if (dialog) return;
  $("#macAppearancesPanel").hidden = summary.appearanceCount === 0;
  const renderAppearancePage = async () => {
    const requestId = ++appearanceRequest;
    const page = await database.macTimelinePage(queryId, { page: appearancePage, limit: 100, appearances: true });
    const events = await projectTimelineAddresses(page.rows);
    if (requestId !== appearanceRequest || !isCurrent()) return;
    $("#macAppearancesTable").innerHTML = macTimelineAppearancesContent(events, { page: appearancePage, pageSize: 100, total: page.total, prePaged: true });
  };
  renderAppearancePage().catch(showError);
  appearancesPanel.onclick = (event) => {
    const button = event.target.closest("[data-mac-appearance-page]");
    if (!button || button.disabled) return;
    appearancePage = Number(button.dataset.macAppearancePage) || 1;
    renderAppearancePage().catch(showError);
  };
}

async function loadHistoryLog({ filters = state.historyLog.filters, cursor = null, previous = state.historyLog.previous } = {}) {
  const dataRevision = state.temporalDataRevision;
  const requestId = state.historyLog.requestId + 1;
  state.historyLog.requestId = requestId;
  $("#historyLogStatus").textContent = "Загружается журнал изменений…";
  const page = await database.historySearchPage(filters, { cursor, limit: 100 });
  if (requestId !== state.historyLog.requestId) return;
  if (dataRevision !== state.temporalDataRevision) {
    return loadHistoryLog({ filters, cursor: null, previous: [] });
  }
  state.historyLog = { ...state.historyLog, filters, cursor, previous, page, requestId, loaded: true, loadedRevision: dataRevision };
  const results = $("#historyLogResults");
  results.classList.toggle("empty", page.rows.length === 0);
  results.innerHTML = historyLogContent(page.rows, state.historyLog.columns, state.historyLog.selectedIds, state.historyLog.columnWidths, isEngineerActive());
  const pageNumber = previous.length + 1;
  $("#historyLogStatus").textContent = `${page.total.toLocaleString("ru-RU")} событий · страница ${pageNumber} · показано ${page.rows.length.toLocaleString("ru-RU")} · отмечено ${state.historyLog.selectedIds.size.toLocaleString("ru-RU")}`;
  $("#historyLogPreviousButton").disabled = previous.length === 0;
  $("#historyLogNextButton").disabled = !page.hasMore;
  $("#deleteHistoryEventsButton").disabled = state.historyLog.selectedIds.size === 0;
  $("#deleteFilteredHistoryEventsButton").disabled = page.total === 0;
}

function searchHistoryLog() {
  const filters = Object.fromEntries(new globalThis.FormData($("#historyLogFilters")).entries());
  state.historyLog.selectedIds.clear();
  return loadHistoryLog({ filters, cursor: null, previous: [] });
}

async function buildHistoryDateSummary({ after = null, append = false } = {}) {
  const status = $("#historyDateSummaryStatus");
  const results = $("#historyDateSummaryResults");
  let queryId = state.historyDateSummary.queryId;
  if (!append || !queryId) {
    status.textContent = "Подсчитывается полный журнал…";
    results.replaceChildren();
    if (queryId) await database.clearAnalyticsAggregateQuery(queryId).catch(() => {});
    queryId = `history-date-summary:${crypto.randomUUID()}`;
    state.historyDateSummary = { queryId, cursor: null, hasMore: false };
    const filters = Object.fromEntries(new globalThis.FormData($("#historyLogFilters")).entries());
    await database.historyDateRangeSummary(filters, { queryId });
  }
  const page = await database.historyDateSummaryPage(queryId, { after: after ?? state.historyDateSummary.cursor, limit: 100 });
  const macs = await database.analyticsAggregateTop(queryId, "mac", 50, "ru", { tieBreak: "firstObserved" });
  const html = historyDateSummaryHtml(page.rows, macs);
  if (append) {
    const body = results.querySelector(".history-date-rows tbody");
    const rows = page.rows.map((row) => `<tr><td>${escapeHtml(row.date)}</td><td>${row.total.toLocaleString("ru-RU")}</td><td>${Number(row.added || 0).toLocaleString("ru-RU")}</td><td>${Number(row.removed || 0).toLocaleString("ru-RU")}</td><td>${Number(row.modified || 0).toLocaleString("ru-RU")}</td></tr>`).join("");
    body?.insertAdjacentHTML("beforeend", rows);
  }
  else results.innerHTML = html;
  state.historyDateSummary = { queryId, cursor: page.nextCursor, hasMore: page.hasMore };
  $("#historyDateSummaryNextButton").disabled = !page.hasMore;
  status.textContent = `Сводка готова · показано дат: ${page.rows.length.toLocaleString("ru-RU")} на этой странице · MAC в топе: ${macs.length.toLocaleString("ru-RU")}`;
}

async function exportHistoryDateRange() {
  const status = $("#historyDateSummaryStatus");
  const filters = Object.fromEntries(new globalThis.FormData($("#historyLogFilters")).entries());
  const filename = `history-changes-${new Date().toISOString().slice(0, 10)}.xlsx`;
  status.textContent = "Формируется XLSX полного журнала за выбранный период…";
  const workbook = createXlsxWorkbookStream(historyExportSheets(database, filters));
  const result = await downloadReadableStream(
    filename,
    workbook,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "История Excel",
  );
  status.textContent = result === "cancelled" ? "Экспорт истории изменений отменён." : "Экспорт истории изменений завершён.";
}

function nextHistoryLogPage() {
  const current = state.historyLog;
  if (!current.page?.hasMore) return;
  return loadHistoryLog({ filters: current.filters, cursor: current.page.nextCursor, previous: [...current.previous, current.cursor] });
}

function previousHistoryLogPage() {
  const current = state.historyLog;
  if (!current.previous.length) return;
  const previous = [...current.previous];
  const cursor = previous.pop() ?? null;
  return loadHistoryLog({ filters: current.filters, cursor, previous });
}

async function loadLegacyObservationLog({ filters = state.legacyObservationLog.filters, cursor = null, previous = state.legacyObservationLog.previous } = {}) {
  const requestId = state.legacyObservationLog.requestId + 1;
  state.legacyObservationLog.requestId = requestId;
  $("#legacyObservationStatus").textContent = "Загружаются импортированные наблюдения…";
  const page = await database.legacyObservationSearchPage(filters, { cursor, limit: 100 });
  const taskIds = page.rows.filter((row) => row.kind === "scheduled_tasks").map((row) => String(row.payload?.id || "")).filter(Boolean);
  const queueSummaries = await database.legacyTaskQueueSummaries(taskIds);
  if (requestId !== state.legacyObservationLog.requestId) return;
  state.legacyObservationLog = { ...state.legacyObservationLog, filters, cursor, previous, page, queueSummaries, requestId };
  $("#legacyObservationResults").classList.toggle("empty", page.rows.length === 0);
  $("#legacyObservationResults").innerHTML = legacyObservationLogContent(page.rows, state.legacyObservationLog.selectedIds, queueSummaries, isEngineerActive());
  const kinds = Object.entries(page.byKind).map(([kind, count]) => `${kind}: ${count.toLocaleString("ru-RU")}`).join(" · ");
  const summary = page.summary || {};
  const distinct = `MAC: ${Number(summary.uniqueMacs || 0).toLocaleString("ru-RU")} · производителей: ${Number(summary.vendors || 0).toLocaleString("ru-RU")} · моделей: ${Number(summary.models || 0).toLocaleString("ru-RU")} · помещений: ${Number(summary.rooms || 0).toLocaleString("ru-RU")} · источников: ${Number(summary.sources || 0).toLocaleString("ru-RU")}`;
  $("#legacyObservationStatus").textContent = `${page.total.toLocaleString("ru-RU")} записей · страница ${previous.length + 1} · показано ${page.rows.length.toLocaleString("ru-RU")} · отмечено ${state.legacyObservationLog.selectedIds.size.toLocaleString("ru-RU")} · ${kinds} · ${distinct}`;
  $("#legacyObservationPreviousButton").disabled = previous.length === 0;
  $("#legacyObservationNextButton").disabled = !page.hasMore;
  $("#deleteLegacyObservationsButton").disabled = state.legacyObservationLog.selectedIds.size === 0;
  $("#deleteFilteredLegacyObservationsButton").disabled = page.total === 0 || !legacyObservationFiltersActive(filters);
}

function legacyObservationFiltersActive(filters = {}) {
  return ["kind", "mac", "source", "vendor", "model", "room", "from", "to"].some((key) => String(filters[key] || "").trim());
}

function searchLegacyObservations() {
  const filters = Object.fromEntries(new globalThis.FormData($("#legacyObservationFilters")).entries());
  state.legacyObservationLog.selectedIds.clear();
  return loadLegacyObservationLog({ filters, cursor: null, previous: [] });
}

function showImportedApiCache() {
  const form = $("#legacyObservationFilters");
  form.elements.namedItem("kind").value = "vendor_model_history";
  form.elements.namedItem("source").value = "SQLite API cache";
  for (const name of ["mac", "vendor", "model", "room", "from", "to"]) form.elements.namedItem(name).value = "";
  return searchLegacyObservations();
}

function nextLegacyObservationPage() {
  const current = state.legacyObservationLog;
  if (!current.page?.hasMore) return;
  return loadLegacyObservationLog({ filters: current.filters, cursor: current.page.nextCursor, previous: [...current.previous, current.cursor] });
}

function previousLegacyObservationPage() {
  const current = state.legacyObservationLog;
  if (!current.previous.length) return;
  const previous = [...current.previous];
  const cursor = previous.pop() ?? null;
  return loadLegacyObservationLog({ filters: current.filters, cursor, previous });
}

async function deleteSelectedLegacyObservations() {
  const ids = [...state.legacyObservationLog.selectedIds];
  if (!ids.length) return;
  if (!globalThis.confirm(`Удалить ${ids.length.toLocaleString("ru-RU")} отмеченных импортированных записей? Снимки снимок объединения и события истории не затрагиваются.`)) return;
  const deleted = await database.deleteLegacyObservations(ids);
  state.legacyObservationLog.selectedIds.clear();
  const current = state.legacyObservationLog;
  await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
  $("#legacyObservationStatus").textContent += ` · удалено записей: ${deleted.toLocaleString("ru-RU")}`;
}

async function deleteFilteredLegacyObservations() {
  const current = state.legacyObservationLog;
  const total = Number(current.page?.total || 0);
  if (!total || !legacyObservationFiltersActive(current.filters)) return;
  if (!globalThis.confirm(`Удалить все ${total.toLocaleString("ru-RU")} записи по активному фильтру? Данные снимок объединения и события History не затрагиваются.`)) return;
  const deleted = await database.deleteLegacyObservationsByFilters(current.filters);
  current.selectedIds.clear();
  await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
  $("#legacyObservationStatus").textContent += ` · удалено записей: ${deleted.toLocaleString("ru-RU")}`;
}

async function deleteSelectedHistoryEvents() {
  const selected = [...state.historyLog.selectedIds];
  if (!selected.length) return;
  if (!globalThis.confirm(`Удалить ${selected.length.toLocaleString("ru-RU")} отмеченных событий истории? снимок объединения и Inventory не удаляются.`)) return;
  const ids = selected.map((id) => /^\d+$/.test(id) ? Number(id) : id);
  const deleted = await database.deleteHistoryEvents(ids);
  state.historyLog.selectedIds.clear();
  const current = state.historyLog;
  await loadHistoryLog({ filters: current.filters, cursor: current.cursor, previous: current.previous });
  $("#historyLogStatus").textContent += ` · удалено событий: ${deleted.toLocaleString("ru-RU")}`;
}

async function deleteFilteredHistoryEvents() {
  const current = state.historyLog;
  const total = Number(current.page?.total || 0);
  if (!total) return;
  if (!globalThis.confirm(`Удалить все ${total.toLocaleString("ru-RU")} событий по текущим фильтрам? снимок объединения и Inventory не удаляются.`)) return;
  const deleted = await database.deleteHistoryEventsByFilters(current.filters);
  current.selectedIds.clear();
  await loadHistoryLog({ filters: current.filters, cursor: null, previous: [] });
  $("#historyLogStatus").textContent += ` · удалено событий: ${deleted.toLocaleString("ru-RU")}`;
}

async function saveHistoryLogColumns() {
  const selected = [...$("#historyLogColumns").querySelectorAll("[data-history-log-column]:checked")].map((input) => input.value);
  state.historyLog.columns = normalizedHistoryLogColumns(selected);
  await database.setSetting("historyLogColumns", state.historyLog.columns);
  $("#historyLogColumns").innerHTML = historyLogColumnControls(state.historyLog.columns, state.historyLog.columnWidths);
  if (state.historyLog.page) {
    $("#historyLogResults").innerHTML = historyLogContent(state.historyLog.page.rows, state.historyLog.columns, state.historyLog.selectedIds, state.historyLog.columnWidths, isEngineerActive());
  }
}

async function saveHistoryLogColumnWidths(widths = null) {
  const requested = widths || Object.fromEntries([...$("#historyLogColumns").querySelectorAll("[data-history-log-width]")]
    .map((input) => [input.dataset.historyLogWidth, input.value]));
  state.historyLog.columnWidths = normalizedHistoryLogColumnWidths(requested);
  await database.setSetting("historyLogColumnWidths", state.historyLog.columnWidths);
  $("#historyLogColumns").innerHTML = historyLogColumnControls(state.historyLog.columns, state.historyLog.columnWidths);
  if (state.historyLog.page) {
    $("#historyLogResults").innerHTML = historyLogContent(state.historyLog.page.rows, state.historyLog.columns, state.historyLog.selectedIds, state.historyLog.columnWidths, isEngineerActive());
  }
}

async function resetHistoryLogColumnWidths() {
  state.historyLog.columnWidths = defaultHistoryLogColumnWidths();
  await database.setSetting("historyLogColumnWidths", state.historyLog.columnWidths);
  $("#historyLogColumns").innerHTML = historyLogColumnControls(state.historyLog.columns, state.historyLog.columnWidths);
  if (state.historyLog.page) {
    $("#historyLogResults").innerHTML = historyLogContent(state.historyLog.page.rows, state.historyLog.columns, state.historyLog.selectedIds, state.historyLog.columnWidths, isEngineerActive());
  }
}

async function optimizeHistoryLogColumnWidths() {
  const requestId = state.historyLog.requestId;
  const dataRevision = state.temporalDataRevision;
  const filters = { ...state.historyLog.filters };
  const columns = [...state.historyLog.columns];
  const optimizer = createHistoryLogColumnWidthOptimizer(columns);
  await database.forEachHistorySearch(filters, (row) => {
    if (requestId !== state.historyLog.requestId || dataRevision !== state.temporalDataRevision
      || columns.length !== state.historyLog.columns.length
      || columns.some((key, index) => key !== state.historyLog.columns[index])) {
      const error = new Error("Подбор ширины отменён: фильтр или данные истории изменились.");
      error.name = "AbortError";
      throw error;
    }
    optimizer.add(row);
  });
  if (requestId !== state.historyLog.requestId || dataRevision !== state.temporalDataRevision
    || columns.some((key, index) => key !== state.historyLog.columns[index]) || columns.length !== state.historyLog.columns.length) return;
  state.historyLog.columnWidths = optimizer.finish();
  await saveHistoryLogColumnWidths(state.historyLog.columnWidths);
}

function roomDevices() {
  return state.roomCatalog;
}

function cascadeRoomFilters(changed = "") {
  const values = {
    businessUnit: $("#businessUnitFilter").value,
    city: $("#cityFilter").value,
    site: $("#siteFilter").value,
    floor: $("#floorFilter").value,
    room: $("#roomFilter").value,
  };
  const initialSignature = roomFilterSignature(state.roomCatalogRevision, values);
  if (!changed && state.roomFilterCascadeSignature === initialSignature) return;
  const order = ROOM_FILTER_FIELDS;
  const changedIndex = order.indexOf(changed);
  if (changedIndex >= 0) order.slice(changedIndex + 1).forEach((field) => { values[field] = ""; });
  const initialValues = { ...values };
  const cascadeOptions = roomFilterCascadeOptions(roomDevices(), initialValues, order);
  order.forEach((field, index) => {
    const ancestors = order.slice(0, index);
    const select = $(`#${field === "businessUnit" ? "businessUnit" : field}Filter`);
    const ancestorsChanged = ancestors.some((ancestor) => values[ancestor] !== initialValues[ancestor]);
    const options = ancestorsChanged
      ? roomFilterOptions(roomDevices(), field, values, ancestors)
      : cascadeOptions[field];
    values[field] = uniqueRoomFilterSelection(options, values[field]);
    renderSelect(select, options, values[field], `Все: ${FIELD_LABELS[field] || field}`);
    values[field] = select.value;
  });
  state.roomFilterCascadeSignature = roomFilterSignature(state.roomCatalogRevision, values);
}

async function initializeRoomFilters() {
  const revision = state.roomCatalogRevision;
  if (!state.roomCatalog.length && state.analyticsSnapshotScope.snapshots.length) {
    const catalog = await cachedRoomCatalogLoad(state, async () => {
      const rooms = new Map();
      for (const snapshot of state.analyticsSnapshotScope.snapshots) {
        await database.forEachSnapshotChunk(snapshot.id, (devices) => addRoomCatalogDevices(rooms, devices));
        if (revision !== state.roomCatalogRevision) return null;
      }
      return reconcileRoomCatalog([...rooms.values()]);
    });
    if (!publishRoomCatalogForRevision(state, revision, catalog)) return;
    if (!state.roomCatalog.length && !state.analyticsSnapshotScope.snapshots.length) return;
  }
  if (revision !== state.roomCatalogRevision) return;
  cascadeRoomFilters();
}

function selectedRoomKey() {
  const query = keyText($("#roomSearch").value);
  const filters = ROOM_FILTER_FIELDS;
  const selected = Object.fromEntries(filters.map((field) => [field, $( `#${field === "businessUnit" ? "businessUnit" : field}Filter`).value]));
  const matches = roomDevices().filter((item) => matchesRoomFilters(item, selected, filters)
    && (!query || matchesDeviceSearch(item, query)));
  const candidates = $("#roomSearchResults");
  if (matches.length === 1) return matches[0].key;
  candidates.innerHTML = matches.length ? `<label>Найдено помещений ${matches.length.toLocaleString("ru-RU")}<select id="roomSearchChoice"></select></label>` : '<p class="muted">Подходящих помещений нет.</p>';
  const choice = $("#roomSearchChoice");
  if (choice) renderSelect(choice, matches.map((room) => ({ value: room.key, label: fullRoomAddress(room) + (room.smartroomId ? " · " + room.smartroomId : "") })), "", "Выберите помещение");
  return "";
}

function roomTimelineMatch(device, key, room = {}) {
  if (locationKey(device) === key) return true;
  if (!key?.startsWith("sr:") || device.smartroomId || !room.room) return false;
  return roomHistoryFallbackKey(device) === roomHistoryFallbackKey(room);
}

async function forEachRoomDeviceBatch(snapshotId, key, room, visit, shouldContinue = () => true) {
  if (typeof visit !== "function") throw new TypeError("Для обработки помещения нужен обработчик блока");
  let completed = true;
  await database.forEachSnapshotRoomChunk(snapshotId, key, room, async (chunk, chunkIndex) => {
    if (!shouldContinue()) { completed = false; return false; }
    const devices = compactRoomHistoryChunkInPlace(chunk, (device) => roomTimelineMatch(device, key, room));
    if (devices.length && await visit(devices, chunkIndex) === false) { completed = false; return false; }
    return shouldContinue();
  });
  return completed && shouldContinue();
}

function comparisonPageRanges(order, page, pageSize = 20) {
  const totals = order.map(([key, count]) => ({ key, count: Math.max(0, Number(count) || 0) }));
  const total = totals.reduce((sum, item) => sum + item.count, 0);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.max(1, Math.min(pageCount, Math.floor(Number(page) || 1)));
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(total, start + pageSize);
  let categoryStart = 0;
  const ranges = {};
  for (const { key, count } of totals) {
    const from = Math.min(count, Math.max(0, start - categoryStart));
    const to = Math.min(count, Math.max(0, end - categoryStart));
    ranges[key] = { offset: from, limit: Math.max(0, to - from) };
    categoryStart += count;
  }
  return { page: currentPage, pageCount, total, ranges };
}

function roomTimelineComparisonPage(counts, rows, previousName, pages = {}) {
  const changes = comparisonPageRanges([
    ["modified", counts.modified],
    ["ambiguous", counts.ambiguous],
    ["identityConflicts", counts.identityConflicts],
  ], pages.changes);
  const added = comparisonPageRanges([["added", counts.added]], pages.added);
  const absent = comparisonPageRanges([["absent", counts.absent]], pages.absent);
  const changeRows = changes.ranges;
  const addedRange = added.ranges.added;
  const absentRange = absent.ranges.absent;
  return {
    pageData: true,
    pageOffsets: {
      modified: changeRows.modified.offset,
      ambiguous: changeRows.ambiguous.offset,
      identityConflicts: changeRows.identityConflicts.offset,
      added: addedRange.offset,
      absent: absentRange.offset,
    },
    previousName,
    added: rows.added,
    absent: rows.absent,
    modified: rows.modified,
    ambiguous: rows.ambiguous,
    identityConflicts: rows.identityConflicts,
    unchanged: [],
    addedCount: counts.added,
    absentCount: counts.absent,
    modifiedCount: counts.modified,
    unchangedCount: counts.unchanged,
    ambiguousCount: counts.ambiguous,
    identityConflictCount: counts.identityConflicts,
    changePage: changes.page,
    changePageCount: changes.pageCount,
    changeTotal: changes.total,
    addedPage: added.page,
    addedPageCount: added.pageCount,
    absentPage: absent.page,
    absentPageCount: absent.pageCount,
  };
}

async function buildNextRoomHistoryIndex(snapshot, key, currentIndex, previousKnownIndex, usedPositions, preservedPositions, isCurrent, scope, revision) {
  const snapshotId = `__${scope}_known__:${crypto.randomUUID()}`;
  const signature = JSON.stringify([`${scope}-known`, snapshot.id, finalAnalyticsIndexSignature(snapshot), key, revision]);
  let deviceCount = 0;
  try {
    await database.saveFinalAnalyticsIndexFromSnapshot(snapshotId, signature, async (visit) => {
      let page = [];
      const append = async (device) => {
        page.push(device);
        deviceCount += 1;
        if (page.length === 500) {
          await visit(page);
          page = [];
        }
      };
      await database.forEachFinalAnalyticsIndexChunk(
        currentIndex.snapshotId,
        currentIndex.signature,
        FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
        async (devices) => {
          for (const device of devices) await append(device);
        },
      );
      if (previousKnownIndex) {
        await database.forEachFinalAnalyticsIndexChunk(
          previousKnownIndex.snapshotId,
          previousKnownIndex.signature,
          FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
          async (devices, chunkIndex) => {
            const start = chunkIndex * 500;
            for (let index = 0; index < devices.length; index += 1) {
              const position = start + index;
              const used = (usedPositions[position >> 3] & (1 << (position & 7))) !== 0;
              const preserve = (preservedPositions[position >> 3] & (1 << (position & 7))) !== 0;
              if (!used || preserve) await append(devices[index]);
            }
          },
        );
      }
      if (!isCurrent()) throw new DOMException("Обновление накопленной истории помещения отменено", "AbortError");
      if (page.length) await visit(page);
      return { id: snapshotId, deviceCount, chunkCount: Math.ceil(deviceCount / 500) };
    }, null, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION);
    return { snapshotId, signature, deviceCount };
  } catch (error) {
    await database.invalidateFinalAnalyticsIndex(snapshotId).catch(() => {});
    throw error;
  }
}

async function scanRoomTimelineSnapshot(snapshot, key, room, previousIndex, knownIndex, revision, {
  retainKnownDevices = true,
  retainCurrentIndex = false,
  captureRanges = null,
  rosterRange = null,
  includeComparison = true,
  isCurrent = () => revision === state.roomTimelineRevision,
  indexScope = "room-timeline",
} = {}) {
  if (retainKnownDevices && !retainCurrentIndex) throw new Error("Для накопленного состояния нужен сохранённый индекс текущего помещения");
  const usedPositions = knownIndex ? new Uint8Array(Math.ceil(knownIndex.deviceCount / 8)) : new Uint8Array(0);
  const preservedPositions = knownIndex ? new Uint8Array(Math.ceil(knownIndex.deviceCount / 8)) : new Uint8Array(0);
  const rows = { added: [], absent: [], modified: [], ambiguous: [], identityConflicts: [] };
  const positions = { added: 0, absent: 0, modified: 0, ambiguous: 0, identityConflicts: 0 };
  const collect = (type, row) => {
    if (!captureRanges) return;
    const position = positions[type]++;
    const range = captureRanges[type];
    if (range && position >= range.offset && position < range.offset + range.limit) rows[type].push(row);
  };
  const summary = includeComparison && previousIndex
    ? createFinalComparisonSummary([], snapshot.createdAt, {
      previousCount: previousIndex.deviceCount,
      includeChangeLocations: false,
      onAdded: (device) => collect("added", device),
      onAbsent: (device) => collect("absent", device),
      onModified: (row) => collect("modified", row),
      onAmbiguous: (item) => collect("ambiguous", item),
      onIdentityConflict: (item) => collect("identityConflicts", item),
    })
    : null;
  const rosterRows = [];
  let deviceCount = 0;
  let ambiguousHistoryMatches = 0;
  const scratchId = retainCurrentIndex ? `__${indexScope}_baseline__:${crypto.randomUUID()}` : "";
  const signature = retainCurrentIndex
    ? JSON.stringify([`${indexScope}-baseline`, snapshot.id, finalAnalyticsIndexSignature(snapshot), key, revision])
    : "";
  const scan = async (writePage = null) => {
    let page = [];
    const completed = await forEachRoomDeviceBatch(snapshot.id, key, room, async (devices) => {
      let carried;
      if (knownIndex) {
        const knownCandidates = await database.buildFinalAnalyticsIdentityIndex(
          knownIndex.snapshotId,
          knownIndex.signature,
          FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
          devices,
        );
        if (!knownCandidates) throw new Error("Не удалось построить индекс накопленной истории помещения");
        carried = carryForwardRoomHistoryPage(knownCandidates, usedPositions, devices, preservedPositions);
      } else carried = { devices, diagnosticCount: 0 };
      ambiguousHistoryMatches += carried.diagnosticCount;
      const batchStart = deviceCount;
      deviceCount += carried.devices.length;
      if (rosterRange) {
        const start = Math.max(0, rosterRange.offset - batchStart);
        const end = Math.min(carried.devices.length, rosterRange.offset + rosterRange.limit - batchStart);
        for (let index = start; index < end; index += 1) rosterRows.push(carried.devices[index]);
      }
      if (summary && previousIndex) {
        const identityIndex = await database.buildFinalAnalyticsIdentityIndex(
          previousIndex.snapshotId,
          previousIndex.signature,
          FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
          carried.devices,
        );
        if (!identityIndex) throw new Error("Не удалось построить индекс предыдущего roster помещения");
        summary.observeChunk(carried.devices, identityIndex);
      }
      if (writePage) for (const device of carried.devices) {
        page.push(device);
        if (page.length === 500) {
          await writePage(page);
          page = [];
        }
      }
    }, isCurrent);
    if (!completed || !isCurrent()) return false;
    if (writePage && page.length) await writePage(page);
    return true;
  };
  let completed;
  if (retainCurrentIndex) {
    try {
      await database.saveFinalAnalyticsIndexFromSnapshot(scratchId, signature, async (writePage) => {
        completed = await scan(writePage);
        if (!completed) throw new DOMException("Построение хронологии помещения отменено", "AbortError");
        return { id: scratchId, deviceCount, chunkCount: Math.ceil(deviceCount / 500) };
      }, null, FINAL_ANALYTICS_INDEX_SCHEMA_VERSION);
    } catch (error) {
      await database.invalidateFinalAnalyticsIndex(scratchId).catch(() => {});
      if (!isCurrent()) return null;
      throw error;
    }
  } else {
    completed = await scan();
  }
  if (!completed || !isCurrent()) {
    if (retainCurrentIndex) await database.invalidateFinalAnalyticsIndex(scratchId).catch(() => {});
    return null;
  }
  if (summary && previousIndex) {
    try {
      let previousPosition = 0;
      await database.forEachFinalAnalyticsIndexChunk(
        previousIndex.snapshotId,
        previousIndex.signature,
        FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
        (devices) => {
          summary.observePreviousChunk(devices, previousPosition);
          previousPosition += devices.length;
        },
      );
    } catch (error) {
      if (retainCurrentIndex) await database.invalidateFinalAnalyticsIndex(scratchId).catch(() => {});
      if (!isCurrent()) return null;
      throw error;
    }
  }
  let nextKnownIndex = null;
  if (retainKnownDevices) {
    try {
      nextKnownIndex = await buildNextRoomHistoryIndex(
        snapshot,
        key,
        { snapshotId: scratchId, signature, deviceCount },
        knownIndex,
        usedPositions,
        preservedPositions,
        isCurrent,
        indexScope,
        revision,
      );
    } catch (error) {
      await database.invalidateFinalAnalyticsIndex(scratchId).catch(() => {});
      if (!isCurrent()) return null;
      throw error;
    }
  }
  if (!isCurrent()) {
    if (retainCurrentIndex) await database.invalidateFinalAnalyticsIndex(scratchId).catch(() => {});
    if (nextKnownIndex) await database.invalidateFinalAnalyticsIndex(nextKnownIndex.snapshotId).catch(() => {});
    return null;
  }
  return {
    counts: summary?.finish({ streamedPrevious: Boolean(previousIndex) }) || null,
    rows,
    rosterRows,
    deviceCount,
    currentIndex: retainCurrentIndex ? { snapshotId: scratchId, signature, deviceCount } : null,
    knownIndex: nextKnownIndex,
    ambiguousHistoryMatches,
  };
}

function roomPairComparisonPage(counts, rows, requestedPage = 1) {
  const page = comparisonPageRanges([
    ["added", counts.added],
    ["absent", counts.absent],
    ["modified", counts.modified],
    ["ambiguous", counts.ambiguous],
  ], requestedPage);
  return {
    pageData: true,
    page: page.page,
    pageCount: page.pageCount,
    totalRows: page.total,
    added: rows.added,
    absent: rows.absent,
    modified: rows.modified,
    ambiguous: rows.ambiguous,
    unchanged: [],
    addedCount: counts.added,
    absentCount: counts.absent,
    modifiedCount: counts.modified,
    unchangedCount: counts.unchanged,
    ambiguousCount: counts.ambiguous,
    identityConflictCount: counts.identityConflicts,
  };
}

async function buildRoomPairBaselineIndex(snapshot, key, room, knownIndex, pair) {
  const revision = `${pair.baseSnapshot.id}:${pair.currentSnapshot.id}`;
  const scanned = await scanRoomTimelineSnapshot(snapshot, key, room, null, knownIndex, revision, {
    retainKnownDevices: true,
    retainCurrentIndex: true,
    includeComparison: false,
    isCurrent: () => state.roomPair === pair,
    indexScope: "room-pair",
  });
  if (!scanned || state.roomPair !== pair) return null;
  return {
    currentIndex: scanned.currentIndex,
    knownIndex: scanned.knownIndex,
    ambiguousHistoryMatches: scanned.ambiguousHistoryMatches,
  };
}

async function scanRoomPairComparison(snapshot, key, room, baselineIndex, knownIndex, pair, captureRanges = null) {
  const usedPositions = new Uint8Array(Math.ceil(knownIndex.deviceCount / 8));
  const preservedPositions = new Uint8Array(Math.ceil(knownIndex.deviceCount / 8));
  const rows = { added: [], absent: [], modified: [], ambiguous: [] };
  const positions = { added: 0, absent: 0, modified: 0, ambiguous: 0 };
  const collect = (type, row) => {
    if (!captureRanges) return;
    const position = positions[type]++;
    const range = captureRanges[type];
    if (position >= range.offset && position < range.offset + range.limit) rows[type].push(row);
  };
  const summary = createFinalComparisonSummary([], snapshot.createdAt, {
    previousCount: baselineIndex.deviceCount,
    includeChangeLocations: false,
    ...(captureRanges ? {
      onAdded: (device) => collect("added", device),
      onAbsent: (device) => collect("absent", device),
      onModified: (row) => collect("modified", row),
      onAmbiguous: (item) => collect("ambiguous", item),
    } : {}),
  });
  let ambiguousHistoryMatches = 0;
  const completed = await forEachRoomDeviceBatch(snapshot.id, key, room, async (devices) => {
    const knownCandidates = await database.buildFinalAnalyticsIdentityIndex(
      knownIndex.snapshotId,
      knownIndex.signature,
      FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
      devices,
    );
    if (!knownCandidates) throw new Error("Не удалось построить индекс накопленной истории помещения");
    const carried = carryForwardRoomHistoryPage(knownCandidates, usedPositions, devices, preservedPositions);
    ambiguousHistoryMatches += carried.diagnosticCount;
    const identityIndex = await database.buildFinalAnalyticsIdentityIndex(
      baselineIndex.snapshotId,
      baselineIndex.signature,
      FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
      carried.devices,
    );
    if (!identityIndex) throw new Error("Не удалось построить индекс базового roster помещения");
    summary.observeChunk(carried.devices, identityIndex);
  }, () => state.roomPair === pair);
  if (!completed || state.roomPair !== pair) return null;
  let previousPosition = 0;
  await database.forEachFinalAnalyticsIndexChunk(
    baselineIndex.snapshotId,
    baselineIndex.signature,
    FINAL_ANALYTICS_INDEX_SCHEMA_VERSION,
    (devices) => {
      summary.observePreviousChunk(devices, previousPosition);
      previousPosition += devices.length;
    },
  );
  return { counts: summary.finish({ streamedPrevious: true }), rows, ambiguousHistoryMatches };
}

async function showRoomTimeline(roomKey = "", room = {}) {
  if (!roomKey) await initializeRoomFilters();
  const key = roomKey || $("#roomSearchChoice")?.value || selectedRoomKey();
  if (!key) return;
  room = { ...roomDevices().find((device) => device.key === key), ...room };
  const revision = ++state.roomTimelineRevision;
  const timeline = $("#roomTimeline");
  timeline.classList.remove("empty");
  timeline.innerHTML = '<p class="muted" role="status">Собираю хронологию помещения…</p>';
  state.roomTimelineSnapshotIds = [];
  state.roomTimelineEntries = [];
  state.roomTimelineIndexPage = 1;
  state.roomTimelineSelectedId = "";
  state.roomTimelineRoom = room;
  state.roomTimelineKey = key;
  state.roomTimelinePages = {};
  state.roomTimelineDiagnostics = 0;
  let previous = null;
  let knownRoomIndex = null;
  let ambiguousHistoryMatches = 0;
  const snapshots = state.analyticsSnapshotScope.snapshots;
  let latestObservation = null;
  try {
    for (let snapshotIndex = 0; snapshotIndex < snapshots.length; snapshotIndex += 1) {
      const snapshot = snapshots[snapshotIndex];
      const isLatest = snapshotIndex === snapshots.length - 1;
      const scanned = await scanRoomTimelineSnapshot(snapshot, key, room, previous?.index || null, knownRoomIndex, revision, {
        retainKnownDevices: !isLatest,
        retainCurrentIndex: !isLatest,
        ...(isLatest ? {
          captureRanges: { added: { offset: 0, limit: 20 }, absent: { offset: 0, limit: 20 }, modified: { offset: 0, limit: 20 }, ambiguous: { offset: 0, limit: 20 }, identityConflicts: { offset: 0, limit: 20 } },
          rosterRange: { offset: 0, limit: 20 },
        } : {}),
      });
      if (!scanned || revision !== state.roomTimelineRevision) return;
      ambiguousHistoryMatches += scanned.ambiguousHistoryMatches;
      const previousSnapshot = previous?.snapshot || null;
      const previousIndex = previous?.index || null;
      const previousKnownIndex = knownRoomIndex;
      previous = scanned.currentIndex ? { snapshot, index: scanned.currentIndex } : null;
      knownRoomIndex = scanned.knownIndex;
      if (previousIndex) await database.invalidateFinalAnalyticsIndex(previousIndex.snapshotId);
      if (previousKnownIndex) await database.invalidateFinalAnalyticsIndex(previousKnownIndex.snapshotId);
      if (revision !== state.roomTimelineRevision) return;
      state.roomTimelineEntries.push({
        id: snapshot.id, name: snapshot.name, createdAt: snapshot.createdAt, devices: scanned.deviceCount,
        added: scanned.counts?.added, absent: scanned.counts?.absent, modified: scanned.counts?.modified,
      });
      if (isLatest) {
        latestObservation = {
          snapshot, devices: scanned.rosterRows,
          comparison: scanned.counts ? roomTimelineComparisonPage(scanned.counts, scanned.rows, previousSnapshot?.name || "снимок объединения") : null,
          roster: { pageData: true, page: 1, total: scanned.deviceCount },
        };
      }
      state.roomTimelineSnapshotIds.push(snapshot.id);
    }
  } finally {
    if (previous?.index) await database.invalidateFinalAnalyticsIndex(previous.index.snapshotId);
    if (knownRoomIndex) await database.invalidateFinalAnalyticsIndex(knownRoomIndex.snapshotId);
  }
  if (revision !== state.roomTimelineRevision) return;
  state.roomTimelineDiagnostics = ambiguousHistoryMatches;
  if (!latestObservation) {
    timeline.textContent = "Нет сохранённых снимок объединения для хронологии.";
    finishProgress("Нет данных для хронологии");
    return;
  }
  timeline.innerHTML = '<div id="roomTimelineIndex"></div><div id="roomTimelineObservation" aria-live="polite"></div>';
  state.roomTimelineSelectedId = latestObservation.snapshot.id;
  renderRoomTimeline();
  paintRoomTimelineObservation(latestObservation);
  finishProgress("Хронология помещения построена");
}

function renderRoomTimeline() {
  const notice = state.roomTimelineDiagnostics
    ? `<p class="notice">Для ${state.roomTimelineDiagnostics.toLocaleString("ru-RU")} неоднозначных исторических совпадений значения не переносились.</p>`
    : "";
  $("#roomTimelineIndex").innerHTML = notice + roomTimelineIndexContent(
    state.roomTimelineRoom, state.roomTimelineEntries, state.roomTimelineIndexPage, state.roomTimelineSelectedId,
  );
}

function paintRoomTimelineObservation(observation) {
  $("#roomTimelineObservation").innerHTML = roomTimelineObservationContent(
    observation.snapshot, observation.devices, observation.comparison, state.roomTimelineRoom,
    state.roomTimelinePages[observation.snapshot.id], observation.roster,
  );
}

async function openRoomTimelineObservation(snapshotId) {
  if (!state.roomTimelineSnapshotIds.includes(snapshotId) || snapshotId === state.roomTimelineSelectedId) return;
  const revision = ++state.roomTimelineRevision;
  state.roomTimelineSelectedId = snapshotId;
  state.roomTimelinePages = {};
  $("#roomTimelineObservation").innerHTML = '<p class="muted" role="status">Загружаю выбранный снимок…</p>';
  renderRoomTimeline();
  $("#roomTimelineIndex [aria-current=true]")?.focus({ preventScroll: true });
  try {
    const observation = await loadRoomTimelineObservation(snapshotId);
    if (observation && revision === state.roomTimelineRevision) paintRoomTimelineObservation(observation);
  } catch (error) {
    if (revision !== state.roomTimelineRevision) return;
    state.roomTimelineSelectedId = "";
    $("#roomTimelineObservation").textContent = "Снимок не загружен. Выберите дату повторно.";
    renderRoomTimeline();
    throw error;
  }
}

async function loadRoomTimelineObservation(snapshotId) {
  const revision = state.roomTimelineRevision;
  const key = state.roomTimelineKey;
  const room = state.roomTimelineRoom;
  let previous = null;
  let knownRoomIndex = null;
  let ambiguousMatches = 0;
  try {
    for (const snapshot of state.analyticsSnapshotScope.snapshots) {
      if (snapshot.id === snapshotId) {
        const pages = state.roomTimelinePages[snapshotId] || {};
        const firstPage = ["roster", "changes", "added", "absent"].every((section) =>
          Math.max(1, Math.floor(Number(pages[section]) || 1)) === 1);
        const countPass = await scanRoomTimelineSnapshot(snapshot, key, room, previous?.index || null, knownRoomIndex, revision, {
          retainKnownDevices: false,
          retainCurrentIndex: false,
          includeComparison: true,
          ...(firstPage ? {
            captureRanges: {
              modified: { offset: 0, limit: 20 },
              ambiguous: { offset: 0, limit: 20 },
              identityConflicts: { offset: 0, limit: 20 },
              added: { offset: 0, limit: 20 },
              absent: { offset: 0, limit: 20 },
            },
            rosterRange: { offset: 0, limit: 20 },
          } : {}),
        });
        if (!countPass || revision !== state.roomTimelineRevision) return null;
        ambiguousMatches += countPass.ambiguousHistoryMatches;
        if (firstPage) {
          return {
            snapshot,
            devices: countPass.rosterRows,
            comparison: countPass.counts
              ? roomTimelineComparisonPage(countPass.counts, countPass.rows, previous?.snapshot.name || "снимок объединения", pages)
              : null,
            roster: { pageData: true, page: 1, total: countPass.deviceCount },
            ambiguousMatches,
          };
        }
        const changes = comparisonPageRanges([
          ["modified", countPass.counts?.modified || 0],
          ["ambiguous", countPass.counts?.ambiguous || 0],
          ["identityConflicts", countPass.counts?.identityConflicts || 0],
        ], pages.changes);
        const added = comparisonPageRanges([["added", countPass.counts?.added || 0]], pages.added);
        const absent = comparisonPageRanges([["absent", countPass.counts?.absent || 0]], pages.absent);
        const rosterPage = Math.max(1, Math.min(Math.max(1, Math.ceil(countPass.deviceCount / 20)), Number(pages.roster) || 1));
        const detailPass = await scanRoomTimelineSnapshot(snapshot, key, room, previous?.index || null, knownRoomIndex, revision, {
          retainKnownDevices: false,
          retainCurrentIndex: false,
          captureRanges: {
            ...changes.ranges,
            ...added.ranges,
            ...absent.ranges,
          },
          rosterRange: { offset: (rosterPage - 1) * 20, limit: 20 },
          includeComparison: true,
        });
        if (!detailPass || revision !== state.roomTimelineRevision) return null;
        const countFields = ["added", "absent", "modified", "unchanged", "ambiguous", "identityConflicts"];
        if (countFields.some((field) => countPass.counts?.[field] !== detailPass.counts?.[field])) {
          throw new Error("Снимок помещения изменился во время загрузки страницы; повторите операцию");
        }
        const comparison = detailPass.counts
          ? roomTimelineComparisonPage(detailPass.counts, detailPass.rows, previous?.snapshot.name || "снимок объединения", pages)
          : null;
        return {
          snapshot,
          devices: detailPass.rosterRows,
          comparison,
          roster: { pageData: true, page: rosterPage, total: detailPass.deviceCount },
          ambiguousMatches,
        };
      }
      const historical = await scanRoomTimelineSnapshot(snapshot, key, room, previous?.index || null, knownRoomIndex, revision, {
        retainKnownDevices: true,
        retainCurrentIndex: true,
        includeComparison: false,
      });
      if (!historical || revision !== state.roomTimelineRevision) return null;
      ambiguousMatches += historical.ambiguousHistoryMatches;
      const previousIndex = previous?.index || null;
      const previousKnownIndex = knownRoomIndex;
      previous = { snapshot, index: historical.currentIndex };
      knownRoomIndex = historical.knownIndex;
      if (previousIndex) await database.invalidateFinalAnalyticsIndex(previousIndex.snapshotId);
      if (previousKnownIndex) await database.invalidateFinalAnalyticsIndex(previousKnownIndex.snapshotId);
    }
    return null;
  } finally {
    if (previous?.index) await database.invalidateFinalAnalyticsIndex(previous.index.snapshotId);
    if (knownRoomIndex) await database.invalidateFinalAnalyticsIndex(knownRoomIndex.snapshotId);
  }
}

async function updateRoomTimelinePage(snapshotId, section, page) {
  if (state.roomTimelineSelectedId !== snapshotId || !["roster", "changes", "added", "absent"].includes(section)) return;
  const revision = ++state.roomTimelineRevision;
  state.roomTimelinePages[snapshotId] ||= {};
  state.roomTimelinePages[snapshotId][section] = page;
  const observation = await loadRoomTimelineObservation(snapshotId);
  if (observation && revision === state.roomTimelineRevision) paintRoomTimelineObservation(observation);
}

async function compareLatestRoomFinals() {
  await initializeRoomFilters();
  const key = $("#roomSearchChoice")?.value || selectedRoomKey();
  if (!key) return;
  const room = roomDevices().find((device) => device.key === key) || {};
  const snapshots = state.analyticsSnapshotScope.snapshots;
  if (snapshots.length < 2) throw new Error("Для сравнения помещения нужны минимум два снимок объединения");
  state.roomPair = { key, room, baseSnapshot: snapshots.at(-2), currentSnapshot: snapshots.at(-1) };
  state.roomPairPage = 1;
  await renderRoomPairComparison();
  finishProgress("Сравнение двух последних снимок объединения для помещения готово");
}

async function loadRoomPairComparison(pair, requestedPage = 1) {
  if (!pair) return null;
  const { key, room, baseSnapshot, currentSnapshot } = pair;
  const snapshots = state.analyticsSnapshotScope.snapshots;
  const baseIndex = snapshots.findIndex((snapshot) => snapshot.id === baseSnapshot.id);
  const currentIndex = snapshots.findIndex((snapshot) => snapshot.id === currentSnapshot.id);
  if (baseIndex < 0 || currentIndex < 0) throw new Error("Снимки для сравнения помещения больше недоступны");
  let previousSnapshotIndex = null;
  let knownRoomIndex = null;
  let baselineIndex = null;
  let ambiguousHistoryMatches = 0;
  try {
    for (let index = 0; index <= baseIndex; index += 1) {
      const snapshot = snapshots[index];
      const previousCurrentIndex = previousSnapshotIndex;
      const previousKnownIndex = knownRoomIndex;
      const scanned = await buildRoomPairBaselineIndex(snapshot, key, room, knownRoomIndex, pair);
      if (!scanned || state.roomPair !== pair) return null;
      ambiguousHistoryMatches += scanned.ambiguousHistoryMatches;
      previousSnapshotIndex = scanned.currentIndex;
      knownRoomIndex = scanned.knownIndex;
      if (index === baseIndex) baselineIndex = scanned.currentIndex;
      if (previousCurrentIndex) await database.invalidateFinalAnalyticsIndex(previousCurrentIndex.snapshotId);
      if (previousKnownIndex) await database.invalidateFinalAnalyticsIndex(previousKnownIndex.snapshotId);
    }
    if (!baselineIndex || !knownRoomIndex) throw new Error("Не удалось подготовить roster базового помещения");
    const countPass = await scanRoomPairComparison(currentSnapshot, key, room, baselineIndex, knownRoomIndex, pair);
    if (!countPass) return null;
    ambiguousHistoryMatches += countPass.ambiguousHistoryMatches;
    const page = comparisonPageRanges([
      ["added", countPass.counts.added],
      ["absent", countPass.counts.absent],
      ["modified", countPass.counts.modified],
      ["ambiguous", countPass.counts.ambiguous],
    ], requestedPage);
    const detailPass = await scanRoomPairComparison(currentSnapshot, key, room, baselineIndex, knownRoomIndex, pair, page.ranges);
    if (!detailPass) return null;
    const expected = countPass.counts;
    const actual = detailPass.counts;
    if (["added", "absent", "modified", "unchanged", "ambiguous", "identityConflicts"].some((field) => expected[field] !== actual[field])) {
      throw new Error("Снимки помещения изменились во время постраничного сравнения; повторите операцию");
    }
    return {
      comparison: roomPairComparisonPage(actual, detailPass.rows, page.page),
      baseSnapshot,
      currentSnapshot,
      ambiguousHistoryMatches,
    };
  } finally {
    if (baselineIndex) await database.invalidateFinalAnalyticsIndex(baselineIndex.snapshotId);
    if (previousSnapshotIndex && previousSnapshotIndex.snapshotId !== baselineIndex?.snapshotId) {
      await database.invalidateFinalAnalyticsIndex(previousSnapshotIndex.snapshotId);
    }
    if (knownRoomIndex) await database.invalidateFinalAnalyticsIndex(knownRoomIndex.snapshotId);
  }
}

async function renderRoomPairComparison() {
  const host = $("#roomFinalComparison");
  host.classList.remove("empty");
  if (!state.roomPair) return;
  const pair = state.roomPair;
  const data = await loadRoomPairComparison(pair, state.roomPairPage);
  if (!data || state.roomPair !== pair) return;
  const { comparison, baseSnapshot, currentSnapshot, ambiguousHistoryMatches } = data;
  host.innerHTML = roomPairComparisonContent(comparison, baseSnapshot, currentSnapshot, state.roomPairPage)
    + (ambiguousHistoryMatches ? `<p class="notice">Значения не переносились для ${ambiguousHistoryMatches.toLocaleString("ru-RU")} неоднозначных исторических совпадений.</p>` : "");
}

async function showAllChangedRooms() {
  await renderAnalytics(true);
  openRoomCoverageDialog(state.analytics, true);
}

function batchSourceSelect(pair, pairIndex, role) {
  const entries = state.batch.entries[role];
  const selected = pair[role]?.id || "";
  return `<select class="batch-source-select" data-batch-pair-source="${role}" data-batch-pair-index="${pairIndex}"><option value="">Не использовать</option>${entries.map((entry) => `<option value="${escapeHtml(entry.id)}" ${entry.id === selected ? "selected" : ""}>${escapeHtml(entry.relativePath || batchSourceFileRelativePath(entry.file))} · ${escapeHtml(entry.date.date.slice(0, 10) || "Дата неизвестна")}${entry.error ? " · ОШИБКА" : ""}</option>`).join("")}</select>`;
}

function batchFileDisplayName(file) {
  return batchSourceFileRelativePath(file) || "без имени";
}

function batchEntryDisplayName(entry) {
  return entry?.relativePath || batchFileDisplayName(entry?.file);
}

function batchMappingEditor(entry) {
  if (!entry) return '<p class="muted">Источник для этой пары не выбран.</p>';
  if (entry.error) return `<p class="batch-validation error">${escapeHtml(batchEntryDisplayName(entry))}: ${escapeHtml(entry.error)}</p>`;
  const customColumns = state.inventoryColumnConfig.columns.filter(({ custom }) => custom);
  const fields = [...ROLE_FIELDS[entry.role], ...customColumns.map(({ key }) => key)];
  return `<div class="batch-mapping"><h4>${escapeHtml(batchEntryDisplayName(entry))}</h4><p class="muted">${entry.rowCount === null ? "Предпросмотр первых строк" : `${entry.rowCount.toLocaleString("ru-RU")} строк`} · дата ${escapeHtml(entry.date.date.slice(0, 10) || "не определена")}</p><div class="mapping-grid">${fields.map((field) => {
    const label = customColumns.find(({ key }) => key === field)?.label || FIELD_LABELS[field] || field;
    return `<label><span>${escapeHtml(label)}</span><select data-batch-entry-id="${escapeHtml(entry.id)}" data-batch-entry-role="${entry.role}" data-batch-mapping-field="${field}"><option value="">Не использовать</option>${entry.headers.map((header, index) => `<option value="${index}" ${Number(entry.mapping[field]) === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}</select></label>`;
  }).join("")}</div></div>`;
}

function refreshBatchValidation() {
  document.querySelectorAll('#batchView input[type="file"], #previewBatchButton, #batchPairingMode, #batchPairTolerance, #batchFailurePolicy, #batchPreview input, #batchPreview select, #batchPreview button').forEach((control) => { control.disabled = batchLaunchPending; });
  document.querySelectorAll('#batchPreview .mapping-extra-fields select').forEach((control) => { control.disabled = batchLaunchPending || !control.closest('details').querySelector('[data-include-extra-fields]')?.checked; });
  state.batch.pairs.forEach(renderBatchPairStatus);
  $("#runBatchButton").disabled = batchLaunchPending || batchSelectionPending > 0 || !state.batch.main.length;
}

function renderBatchPairStatus(pair, index) {
  const element = $(`[data-batch-problems="${index}"]`);
  if (!element) return;
  const problems = pair.status === "ready" && !pair.queueMessage ? batchPairProblems(pair) : [];
  const failed = ["error", "cancelled"].includes(pair.status);
  element.className = `batch-validation ${problems.length || failed ? "error" : "ok"}`;
  const labels = {
    completed: "Снимок объединения сохранён",
    reused: "Ранее сохранённый снимок объединения использован повторно",
    processing: "Обрабатывается",
    skipped: "Цикл отключён пользователем",
  };
  element.textContent = problems.join("; ") || pair.errorMessage || pair.queueMessage || labels[pair.status] || "Колонки готовы";
}

function renderBatchPreview() {
  const host = $("#batchPreview");
  host.classList.remove("empty");
  if (!state.batch.pairs.length) {
    host.innerHTML = '<p class="empty">В папке Main нет поддерживаемых файлов.</p>';
    return;
  }
  const previouslyRendered = host.querySelector("[data-batch-pair-details]");
  const openPairs = new Set([...host.querySelectorAll("[data-batch-pair-details][open]")].map((details) => details.dataset.batchPairDetails));
  const unmatched = unmatchedBatchEntries(state.batch.pairs, state.batch.entries);
  host.innerHTML = `<p class="notice"><strong>Принцип:</strong> каждый включённый Main создаёт один снимок объединения. SmartRoom/DDIO назначаются не более чем одному Main. Выберите одинаковую календарную дату либо ближайшую дату с допуском. Файлы без достоверной даты остаются неназначенными. Можно отключить цикл, переназначить источники и увидеть неназначенные файлы до запуска.</p>${unmatched.length ? `<p class="batch-validation error">Без пары (${unmatched.length}): ${unmatched.map((entry) => escapeHtml(`${entry.role}: ${batchEntryDisplayName(entry)}`)).join(" · ")}</p>` : ""}<div class="table-scroll"><table class="data-table batch-table"><thead><tr><th>Цикл</th><th>№</th><th>Дата</th><th>Main</th><th>SmartRoom</th><th>DDIO</th></tr></thead><tbody>${state.batch.pairs.map((pair, index) => `<tr><td><input type="checkbox" aria-label="Включить цикл ${index + 1}" data-batch-pair-enabled="${index}" ${pair.enabled !== false ? "checked" : ""}></td><td>${index + 1}</td><td>${escapeHtml(pair.date.date.slice(0, 10) || "Дата неизвестна")}</td><td>${escapeHtml(batchEntryDisplayName(pair.main))}</td><td>${batchSourceSelect(pair, index, "smartroom")}</td><td>${batchSourceSelect(pair, index, "ddio")}</td></tr><tr class="batch-details-row"><td colspan="6"><details data-batch-pair-details="${escapeHtml(pair.main.id)}" ${openPairs.has(pair.main.id) || (!previouslyRendered && index === 0) ? "open" : ""}><summary>Проверить и изменить сопоставление колонок</summary><p data-batch-problems="${index}"></p><div class="batch-mapping-grid">${batchMappingEditor(pair.main)}${batchMappingEditor(pair.smartroom)}${batchMappingEditor(pair.ddio)}</div><label class="batch-review"><input type="checkbox" data-batch-pair-reviewed="${index}" ${pair.reviewed ? "checked" : ""}>Я проверил файлы и mapping этой пары</label></details></td></tr>`).join("")}</tbody></table></div>`;
  host.insertAdjacentHTML("afterbegin", '<button type="button" class="button secondary" data-review-valid-batch>Подтвердить все корректные пары</button>');
  host.querySelector("[data-review-valid-batch]").addEventListener("click", () => {
    for (const pair of state.batch.pairs) if (!batchPairProblems(pair).length) pair.reviewed = true;
    renderBatchPreview();
  });
  for (const panel of host.querySelectorAll(".batch-mapping")) {
    const control = panel.querySelector('[data-batch-entry-role]');
    const role = control?.dataset.batchEntryRole;
    const entry = state.batch.entries[role]?.find((item) => item.id === control.dataset.batchEntryId);
    if (entry && ["main", "smartroom"].includes(role)) collapseSourceMapping(panel, "[data-batch-mapping-field]", "batchMappingField", role === "main" ? MAIN_PRIMARY_FIELDS : SMARTROOM_DEFAULT_FIELDS, role === "main" ? "Main" : "SmartRoom", entry.includeExtras === true, (enabled) => {
      entry.includeExtras = enabled;
      entry.mapping = effectiveMergeMapping(role, entry.mapping, enabled);
      for (const pair of state.batch.pairs) if ([pair.main, pair.smartroom].includes(entry)) pair.reviewed = false;
      renderBatchPreview();
    });
  }
  host.querySelectorAll("[data-batch-pair-source]").forEach((select) => select.addEventListener("change", () => {
    reassignBatchSource(state.batch.pairs, state.batch.entries, Number(select.dataset.batchPairIndex), select.dataset.batchPairSource, select.value);
    renderBatchPreview();
  }));
  host.querySelectorAll("[data-batch-mapping-field]").forEach((select) => select.addEventListener("change", () => {
    const entry = state.batch.entries[select.dataset.batchEntryRole].find((item) => item.id === select.dataset.batchEntryId);
    if (!entry) return;
    const assigned = assignSourceMapping(entry.mapping, select.dataset.batchMappingField, select.value);
    entry.mapping = assigned.mapping;
    if (assigned.replaced.length) $("#batchStartStatus").textContent = `Колонка переназначена из: ${assigned.replaced.map((field) => FIELD_LABELS[field] || field).join(", ")}`;
    const pair = state.batch.pairs.find((item) => [item.main, item.smartroom, item.ddio].some((source) => source?.id === entry.id));
    if (pair) pair.reviewed = false;
    const editor = select.closest(".batch-details-row");
    for (const control of editor.querySelectorAll("[data-batch-mapping-field]")) {
      if (control.dataset.batchEntryId !== entry.id) continue;
      control.value = entry.mapping[control.dataset.batchMappingField] ?? "";
    }
    editor.querySelector("[data-batch-pair-reviewed]").checked = false;
    refreshBatchValidation();
  }));
  host.querySelectorAll("[data-batch-pair-reviewed]").forEach((input) => input.addEventListener("change", () => {
    state.batch.pairs[Number(input.dataset.batchPairReviewed)].reviewed = input.checked;
    refreshBatchValidation();
  }));
  host.querySelectorAll("[data-batch-pair-enabled]").forEach((input) => input.addEventListener("change", () => {
    state.batch.pairs[Number(input.dataset.batchPairEnabled)].enabled = input.checked;
    refreshBatchValidation();
  }));
  refreshBatchValidation();
}

function rebuildBatchPairs() {
  const previous = new Map(state.batch.pairs.map((pair) => [pair.main.id, pair.enabled !== false]));
  state.batch.pairs = pairBatchEntries(state.batch.entries.main, state.batch.entries.smartroom, state.batch.entries.ddio, state.batch.pairing);
  state.batch.pairs.forEach((pair) => { pair.enabled = previous.get(pair.main.id) ?? true; });
  renderBatchPreview();
}

async function scanWindowsBatchFolderDates() {
  const button = $("#scanBatchWindowsDatesButton");
  const status = $("#batchWindowsDatesStatus");
  const paths = {
    main: $("#batchWindowsMainPath").value.trim(),
    smartroom: $("#batchWindowsSmartroomPath").value.trim(),
    ddio: $("#batchWindowsDdIoPath").value.trim(),
  };
  button.disabled = true;
  status.textContent = "Локальный host читает метаданные выбранных папок…";
  try {
    const result = await scanOptionalHostBatchFolders(paths, { locationLike: globalThis.location });
    const matches = matchBatchFileMetadata(state.batch, result.files);
    let filesystemDateCount = 0;
    for (const match of matches.matches) {
      if (setFileObservationDateOverride(match.file, { date: match.metadata.date, source: match.metadata.dateSource })) filesystemDateCount += 1;
    }
    for (const role of ["main", "smartroom", "ddio"]) {
      for (const entry of state.batch.entries[role]) {
        entry.date = fileObservationDate(entry.file, entry.workbookCreatedAt, entry.workbookModifiedAt);
      }
    }
    if (state.batch.entries.main.length) rebuildBatchPairs();
    const scanned = result.files.length;
    const filenameOrWorkbookDates = matches.matchedCount - filesystemDateCount;
    status.textContent = `Просканировано ${scanned.toLocaleString("ru-RU")} файлов локально; сопоставлено с выбранными: ${matches.matchedCount.toLocaleString("ru-RU")}; применено дат файловой системы: ${filesystemDateCount.toLocaleString("ru-RU")}; уже определено по имени/XLSX: ${filenameOrWorkbookDates.toLocaleString("ru-RU")}; не найдено среди выбранных: ${matches.unmatchedCount.toLocaleString("ru-RU")}; неоднозначных совпадений: ${matches.ambiguousCount.toLocaleString("ru-RU")}. Содержимое файлов не читалось.`;
  } finally {
    button.disabled = false;
  }
}

async function pairBatchFiles() {
  clearError();
  const total = ["main", "smartroom", "ddio"].reduce((sum, role) => sum + state.batch[role].length, 0);
  if (!state.batch.main.length) throw new Error("Выберите папку с основными файлами");
  let prepared = 0;
  for (const role of ["main", "smartroom", "ddio"]) {
    state.batch.entries[role] = await prepareBatchEntries(state.batch[role], role, ({ file }) => {
      progress(5 + prepared / Math.max(1, total) * 80, `Чтение заголовков: ${batchFileDisplayName(file)}`, "Подготовка массового обогащения");
      prepared += 1;
    });
  }
  rebuildBatchPairs();
  const broken = state.batch.pairs.filter((pair) => batchPairProblems(pair).length).length;
  finishProgress(`Сформировано ${state.batch.pairs.length} пар${broken ? ` · требуют проверки: ${broken}` : ""}`);
  return state.batch.pairs;
}

function renderBatchSourceFiles(role) {
  const hostId = role === "main" ? "batchMainFiles" : role === "smartroom" ? "batchSmartroomFiles" : "batchDdIoFiles";
  const host = $(`#${hostId}`);
  if (!host) return;
  const page = batchFileListPage(state.batch[role], state.batch.filePages[role]);
  state.batch.filePages[role] = page.page;
  if (!page.total) {
    host.replaceChildren();
    return;
  }
  host.innerHTML = `<ul class="batch-source-file-items">${page.items.map(({ file, index }) => { const label = batchFileDisplayName(file); return `<li><span class="batch-source-file-name" title="${escapeHtml(label)}">${escapeHtml(label)}</span><button class="button secondary" type="button" data-batch-file-remove-role="${role}" data-batch-file-remove-index="${index}" aria-label="Удалить ${escapeHtml(label)}">Удалить</button></li>`; }).join("")}</ul>${page.pages > 1 ? `<div class="batch-source-file-pager"><button class="button secondary" type="button" data-batch-file-page="previous" data-batch-file-role="${role}" ${page.page <= 1 ? "disabled" : ""}>Назад</button><span class="muted">${page.first}–${page.last} из ${page.total}</span><button class="button secondary" type="button" data-batch-file-page="next" data-batch-file-role="${role}" ${page.page >= page.pages ? "disabled" : ""}>Дальше</button></div>` : `<p class="muted">Файлов: ${page.total}</p>`}`;
  host.querySelectorAll("[data-batch-file-remove-role]").forEach((button) => button.addEventListener("click", () => {
    const index = Number(button.dataset.batchFileRemoveIndex);
    const pageNumber = state.batch.filePages[role];
    handleBatchFileSelection(role, removeBatchFileAt(state.batch[role], index), { page: pageNumber }).catch(showError);
  }));
  host.querySelectorAll("[data-batch-file-page]").forEach((button) => button.addEventListener("click", () => {
    state.batch.filePages[role] += button.dataset.batchFilePage === "next" ? 1 : -1;
    renderBatchSourceFiles(role);
  }));
}

function setBatchFiles(role, files, { append = false, page = null } = {}) {
  if (batchLaunchPending) throw new Error("Нельзя менять состав файлов во время запуска массовой очереди");
  if (!["main", "smartroom", "ddio"].includes(role)) throw new Error("Неизвестная роль файлов массового объединения");
  const accepted = compactSupportedBatchFiles(files);
  state.batch[role] = append ? [...state.batch[role], ...accepted] : accepted;
  state.batch.filePages[role] = append
    ? Math.max(1, Math.ceil(state.batch[role].length / BATCH_FILE_LIST_PAGE_SIZE))
    : Number.isInteger(page) && page > 0 ? page : 1;
  const statusId = role === "main" ? "batchMainStatus" : role === "smartroom" ? "batchSmartroomStatus" : "batchDdIoStatus";
  $(`#${statusId}`).textContent = `${state.batch[role].length} файлов`;
  renderBatchSourceFiles(role);
  state.batch.entries[role] = [];
  state.batch.pairs = [];
  $("#runBatchButton").disabled = batchLaunchPending || batchSelectionPending > 0 || !state.batch.main.length;
  $("#batchPreview").classList.add("empty");
  $("#batchPreview").textContent = "Файлы выбраны. Нажмите «Запустить очередь»: пары сформируются автоматически. Для предварительной настройки используйте «Сформировать пары».";
}

async function startSelectedBatch() {
  if (!state.batch.pairs.length) await pairBatchFiles();
  for (const pair of state.batch.pairs) for (const role of ["main", "smartroom"]) {
    const entry = pair[role];
    if (entry && entry.includeExtras !== true) { entry.includeExtras = false; entry.mapping = effectiveMergeMapping(role, entry.mapping); }
  }
  renderBatchPreview();
  const plan = batchStartPlan(state.batch.pairs, { smartroom: state.batch.smartroom.length, ddio: state.batch.ddio.length });
  if (plan.problems.length) throw new Error(plan.problems.slice(0, 20).join("\n") + (plan.problems.length > 20 ? `\nЕщё ошибок: ${plan.problems.length - 20}. Подробности доступны в сформированных парах.` : ""));
  const missing = Object.entries(plan.missingSources).filter(([, count]) => count > 0)
    .map(([role, count]) => `${role === "smartroom" ? "SmartRoom" : "DDIO"}: не назначен в ${count} циклах`).join("\n");
  if (plan.needsReview || missing) {
    const message = `Запустить ${plan.enabledCount} циклов массового объединения?\n\nПроверьте файлы и сопоставление колонок в сформированных парах.\n${missing ? `\nВнимание: выбранные источники не назначены всем циклам:\n${missing}\nТакие циклы выполнятся без этих источников.\n` : ""}\nПодтвердить показанные пары и запустить очередь?`;
    if (!globalThis.confirm(message)) { $("#batchStartStatus").textContent = "Запуск отменён. Пары оставлены для проверки."; return; }
    for (const pair of state.batch.pairs) if (pair.enabled !== false) pair.reviewed = true;
    renderBatchPreview();
  }
  return runBatch();
}

async function runBatch(pairs = state.batch.pairs, strategy = $("input[name='strategy']:checked").value, failurePolicy = state.batch.failurePolicy) {
  const problems = batchQueueProblems(pairs);
  if (problems.length) throw new Error(problems[0]);
  state.controller = new AbortController();
  const total = pairs.filter((pair) => pair.enabled !== false).length;
  const counts = { completed: 0, reused: 0, error: 0, cancelled: 0 };
  const queueStatus = $(pairs === state.batch.pairs ? "#batchStartStatus" : "#scheduledBatchStatus");
  const renderPair = (pair, index) => { if (pairs === state.batch.pairs) renderBatchPairStatus(pair, index); };
  const reportQueue = (stage) => {
    const successful = counts.completed + counts.reused;
    queueStatus.textContent = `${stage} · успешно ${successful} из ${total} (новых ${counts.completed}, повторно ${counts.reused}) · не объединено ${total - successful} (ошибок ${counts.error}, отменено ${counts.cancelled}) · отключено ${pairs.length - total}`;
  };
  reportQueue("Подготовка очереди");
  let runningNumber = 0;
  const result = await runBatchQueue(pairs, async (pair, index) => {
    const entries = { main: pair.main, smartroom: pair.smartroom, ddio: pair.ddio };
    const files = {};
    const tables = {};
    const mappings = {};
    let stage = "чтение файлов";
    try {
      for (const role of ["main", "smartroom", "ddio"]) {
        const entry = entries[role];
        if (!entry) continue;
        stage = `чтение ${role} «${batchEntryDisplayName(entry)}»`;
        progress(index / pairs.length * 100, `Пара ${index + 1}/${pairs.length}: ${stage}`, "Массовое объединение данных");
        files[role] = entry.file;
        if (supportsBoundedTableRows(entry.file)) {
          tables[role] = {
            headers: entry.headers,
            rows: entry.previewRows,
            rowCount: entry.rowCount,
            preview: true,
            sheet: entry.sheet,
            workbookCreatedAt: entry.workbookCreatedAt,
            workbookModifiedAt: entry.workbookModifiedAt,
          };
        } else {
          tables[role] = await readTable(entry.file);
        }
        mappings[role] = effectiveMergeMapping(role, entry.mapping, entry.includeExtras === true);
      }
      stage = "объединение Main, SmartRoom и DDIO";
      const start = index / pairs.length * 100;
      const end = (index + 1) / pairs.length * 100;
      return await executeEnrichment({ tables, mappings, files, name: `снимок объединения ${pair.main.file.name}`, strategy, progressRange: [start, end] });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error?.batchStage) throw error;
      const wrapped = new Error(message, { cause: error });
      wrapped.name = error?.name || "Error";
      wrapped.batchStage = stage;
      throw wrapped;
    }
  }, {
    failurePolicy,
    onStart: (pair, index) => {
      runningNumber += 1;
      reportQueue(`Цикл ${runningNumber} из ${total}`);
      progress(index / pairs.length * 100, `Пара ${index + 1}/${pairs.length}: подготовка`, "Массовое объединение данных");
      renderPair(pair, index);
    },
    onComplete: (pair, index) => {
      counts[pair.status] += 1;
      renderPair(pair, index);
      reportQueue(`Обработан цикл ${runningNumber} из ${total}`);
    },
    onQueueState: renderPair,
    onError: (error, pair, index) => {
      const stage = error?.batchStage || "обработка пары";
      const message = error instanceof Error ? error.message : String(error);
      counts[pair.status] += 1;
      reportQueue(`Обработан цикл ${runningNumber} из ${total}`);
      return `Пара №${index + 1}, Main «${batchEntryDisplayName(pair.main)}», этап «${stage}»: ${message}`;
    },
  });
  state.analytics = null;
  if (counts.completed) await refreshDatabaseState({ verifyFinalIntegrity: "keys" });
  const stoppedMessage = result.stopped ? ` · остановлена после ошибки пары №${result.failedPairIndex}` : "";
  const cancelMessage = result.cancelled ? " · обработка отменена" : "";
  reportQueue(`Очередь завершена${stoppedMessage}${cancelMessage}`);
  finishProgress(`Очередь завершена: ${result.completed} снимок объединения сохранено${result.errors.length ? ` · ошибок: ${result.errors.length}` : ""}${stoppedMessage}${cancelMessage}`);
  const queueErrors = result.errors.map(({ message }) => message);
  if (result.observerErrors.length) {
    queueErrors.push(`Не удалось обновить статус очереди (${result.observerErrors.map(({ phase, pairIndex }) => `пара №${pairIndex}, ${phase}`).join("; ")}). Результаты сохранённых снимок объединения не затронуты.`);
  }
  if (queueErrors.length) showError(queueErrors.join("\n"));
  return result;
}

function cloneBatchEntry(entry) {
  if (!entry) return null;
  return {
    ...entry,
    headers: [...(entry.headers || [])],
    previewRows: [...(entry.previewRows || [])],
    mapping: { ...(entry.mapping || {}) },
  };
}

function stopScheduledBatch(message = "Планировщик остановлен.") {
  for (const scheduled of state.scheduledBatches.values()) scheduled.scheduler.stop({ notify: false });
  state.scheduledBatches.clear();
  const status = $("#scheduledBatchStatus");
  const stop = $("#stopScheduledBatchButton");
  if (status) status.textContent = message;
  if (stop) stop.disabled = true;
  renderScheduledBatches();
}

function renderScheduledBatches() {
  const list = $("#scheduledBatchList");
  const status = $("#scheduledBatchStatus");
  const stop = $("#stopScheduledBatchButton");
  if (!list) return;
  const schedules = [...state.scheduledBatches.values()];
  list.innerHTML = schedules.map((schedule) => {
    const lastResult = schedule.lastStatus?.lastResult;
    const outcome = lastResult
      ? `Последний запуск: снимок объединения ${lastResult.completed} · ошибок ${lastResult.errorCount}${lastResult.stopped ? ` · остановка после пары ${lastResult.failedPairIndex}` : ""}`
      : schedule.lastStatus?.lastError ? `Ошибка: ${schedule.lastStatus.lastError.message || schedule.lastStatus.lastError}` : "Ожидает запуска";
    const nextAt = schedule.lastStatus?.nextAt ? ` · следующий запуск ${schedule.lastStatus.nextAt.toLocaleString("ru-RU")}` : "";
    const inactive = ["complete", "stopped"].includes(schedule.lastStatus?.phase);
    const phase = schedule.lastStatus?.phase === "running" ? "Выполняется" : schedule.lastStatus?.phase === "complete" ? "Однократно завершено" : schedule.lastStatus?.phase === "stopped" ? "Остановлено" : "Активно";
    return `<article class="scheduled-batch-item"><div><strong>${escapeHtml(schedule.name)}</strong><p class="muted">${phase} · пар: ${schedule.pairs.length}${nextAt}<br>${escapeHtml(outcome)}</p></div><div class="action-row"><button class="button secondary" type="button" data-schedule-stop="${escapeHtml(schedule.id)}" ${inactive ? "disabled" : ""}>Остановить</button><button class="button danger" type="button" data-schedule-delete="${escapeHtml(schedule.id)}">Удалить</button></div></article>`;
  }).join("");
  if (!schedules.length) list.innerHTML = '<p class="muted">Сохранённых расписаний нет.</p>';
  if (status && schedules.length) status.textContent = `Расписаний: ${schedules.length}. Они работают, пока открыта эта страница и действует инженерная сессия.`;
  if (stop) stop.disabled = schedules.length === 0;
}

function removeScheduledBatch(scheduleId, message = "Расписание удалено.") {
  const schedule = state.scheduledBatches.get(scheduleId);
  if (!schedule) return;
  schedule.scheduler.stop({ notify: false });
  state.scheduledBatches.delete(scheduleId);
  const status = $("#scheduledBatchStatus");
  if (status) status.textContent = message;
  renderScheduledBatches();
}

function scheduleBatch() {
  if (!isEngineerActive()) throw new Error("Для планирования массового объединения войдите в инженерный режим");
  const problems = batchQueueProblems(state.batch.pairs);
  if (problems.length) throw new Error(problems[0]);
  const name = normalizeScheduleName($("#batchScheduleName").value, [...state.scheduledBatches.values()].map((schedule) => schedule.name));
  const mode = $("#batchScheduleMode").value;
  const intervalMinutes = mode === "interval" ? Number($("#batchScheduleInterval").value) : null;
  const [hour, minute] = $("#batchScheduleTime").value.split(":").map(Number);
  if (intervalMinutes === null) nextLocalExecution(hour, minute);
  else nextIntervalExecution(intervalMinutes);
  const pairs = state.batch.pairs.map((pair) => ({
    ...pair,
    main: cloneBatchEntry(pair.main),
    smartroom: cloneBatchEntry(pair.smartroom),
    ddio: cloneBatchEntry(pair.ddio),
    status: "ready",
    result: null,
    errorMessage: "",
  }));
  const schedule = {
    pairs,
    strategy: $("input[name='strategy']:checked").value,
    failurePolicy: state.batch.failurePolicy,
    intervalMinutes,
    repeatDaily: $("#batchScheduleDaily").checked,
    id: crypto.randomUUID(),
    name,
    scheduler: null,
    lastStatus: null,
  };
  schedule.scheduler = createDailyScheduler({
    run: async ({ runs }) => {
      if (state.scheduledBatches.get(schedule.id) !== schedule) return null;
      if (!isEngineerActive()) {
        stopScheduledBatch("Планировщик остановлен: инженерная сессия завершилась.");
        return null;
      }
      const result = await scheduledBatchQueue.enqueue(() => {
        if (state.scheduledBatches.get(schedule.id) !== schedule || !isEngineerActive()) return null;
        $("#scheduledBatchStatus").textContent = `Выполняется расписание «${schedule.name}» · запуск ${runs}…`;
        return runBatch(schedule.pairs, schedule.strategy, schedule.failurePolicy);
      });
      if (!result) return null;
      return { completed: result.completed, errorCount: result.errors.length, stopped: result.stopped, failedPairIndex: result.failedPairIndex };
    },
    onStatus: (status) => {
      if (state.scheduledBatches.get(schedule.id) !== schedule) return;
      schedule.lastStatus = status;
      renderScheduledBatches();
      if (status.lastError) showError(status.lastError);
    },
  });
  state.scheduledBatches.set(schedule.id, schedule);
  renderScheduledBatches();
  schedule.scheduler.start({ hour, minute, repeatDaily: schedule.repeatDaily, intervalMinutes: schedule.intervalMinutes });
}

async function exportInventoryXlsx() {
  const status = $("#inventoryExportStatus");
  const filename = `mac-analyzer-inventory-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const handleRequest = requestReadableStreamFileHandle({
    suggestedName: filename,
    description: "Excel workbook",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: ".xlsx",
  });
  const { fileHandle, cancelled } = await resolveSaveHandle(handleRequest);
  if (cancelled) {
    status.textContent = "Экспорт Inventory отменён.";
    return;
  }
  const inventoryExport = await createInventoryXlsxSheets(database, {
    columns: visibleInventoryColumns(state.inventoryColumnConfig),
    onProgress: (exported, total) => { status.textContent = `Формирование XLSX: ${exported.toLocaleString("ru-RU")} из ${total.toLocaleString("ru-RU")}`; },
  });
  status.textContent = `Подготовка XLSX: ${inventoryExport.total.toLocaleString("ru-RU")} устройств`;
  const validation = new globalThis.TransformStream({
    async flush() {
      const finalCount = await database.inventoryCount();
      const exported = inventoryExport.exported;
      if (finalCount !== inventoryExport.total || exported !== inventoryExport.total) {
        throw new Error(`Inventory изменился во время экспорта: было ${inventoryExport.total}, выгружено ${exported}, стало ${finalCount}. Повторите экспорт.`);
      }
    },
  });
  await downloadReadableStream(filename, createXlsxWorkbookStream(inventoryExport.sheets).pipeThrough(validation), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Inventory Excel", fileHandle);
  const exported = inventoryExport.exported;
  status.textContent = `Экспортировано устройств: ${exported.toLocaleString("ru-RU")} · листов: ${inventoryExport.sheets.length}`;
}

async function exportDatabase() {
  progress(5, "Чтение локальной базы", "Экспорт базы");
  const filename = `mac-analyzer-next-${new Date().toISOString().slice(0, 10)}.madb.json`;
  const button = $("#exportDatabaseButton");
  const status = $("#portableArchiveStatus");
  button.disabled = true;
  status.textContent = "Создание переносимого архива…";
  let result;
  try {
    result = await downloadReadableStream(filename, portableDatabaseArchiveStream(), "application/json", "База MAC Analyzer Next в JSON", null, { streamToDiskOnly: true });
  } catch (error) {
    status.textContent = "Не удалось записать архив.";
    finishProgress("Экспорт базы не выполнен");
    throw error;
  } finally { button.disabled = false; }
  finishProgress(result === "cancelled" ? "Экспорт базы отменён" : "База JSON записана потоково на диск");
  status.textContent = result === "cancelled" ? "Создание архива отменено." : "";
  if (result === "saved") recordArchiveReceipt("Переносимый архив Next записан на диск");
}

function recordArchiveReceipt(message) {
  const receipt = `${message} · ${new Date().toLocaleString("ru-RU")}`;
  $("#lastArchiveReceipt").textContent = receipt;
  try { globalThis.localStorage.setItem("last-archive:" + database.name, receipt); } catch { /* The current session still shows the receipt. */ }
}

async function uploadActiveFinalToOptionalHost() {
  const button = $("#optionalHostSnapshotUploadButton");
  const status = $("#optionalHostSnapshotUploadStatus");
  if (!optionalHostDatabaseExportHref(globalThis.location)) throw new Error("Копирование снимок объединения доступно только через локальный optional host");
  const metadata = await database.activeSnapshotMetadata();
  if (!metadata) throw new Error("Нет целого активного снимка объединения для копирования");
  button.disabled = true;
  status.textContent = `Потоковая передача снимок объединения «${metadata.name}»: ${Number(metadata.deviceCount).toLocaleString("ru-RU")} устройств…`;
  try {
    const result = await uploadFinalSnapshotToOptionalHost(metadata, database.iterateSnapshotDevices(metadata.id));
    status.textContent = `снимок объединения «${metadata.name}» сохранён; передача событий History…`;
    const history = await uploadSnapshotHistoryToOptionalHost(
      metadata.id,
      database.iterateSnapshotHistoryEvents(metadata.id),
    );
    const finalStatus = result.alreadyExists ? "снимок объединения уже скопирован без изменений" : "снимок объединения добавлен";
    status.textContent = `${finalStatus}: ${Number(result.deviceCount).toLocaleString("ru-RU")} устройств · History: ${history.insertedCount.toLocaleString("ru-RU")} новых, ${history.duplicateCount.toLocaleString("ru-RU")} уже были в SQLite · SHA-256 ${result.signature}`;
    return { ...result, history };
  } finally {
    button.disabled = !state.activeSnapshot;
  }
}

async function uploadInventoryToOptionalHostUi() {
  const button = $("#optionalHostInventoryUploadButton");
  const status = $("#optionalHostInventoryUploadStatus");
  if (!optionalHostDatabaseExportHref(globalThis.location)) throw new Error("Копирование Inventory доступно только через локальный optional host");
  button.disabled = true;
  status.textContent = `Чтение накопительного Inventory: ${Number(state.inventoryTotal || 0).toLocaleString("ru-RU")} устройств…`;
  try {
    const result = await uploadInventoryToOptionalHost(database.iterateInventoryPages({ pageSize: 250 }), {
      onProgress: ({ deviceCount, savedCount, rejectedCount, conflictCount }) => {
        status.textContent = `Inventory: передано ${deviceCount.toLocaleString("ru-RU")} · сохранено ${savedCount.toLocaleString("ru-RU")} · отклонено ${rejectedCount.toLocaleString("ru-RU")} · диагностик ${conflictCount.toLocaleString("ru-RU")}`;
      },
    });
    status.textContent = `Inventory обработан: сохранено ${result.savedCount.toLocaleString("ru-RU")} · отклонено ${result.rejectedCount.toLocaleString("ru-RU")} · диагностик ${result.conflictCount.toLocaleString("ru-RU")}${result.conflictCount ? ` · примеры: ${result.conflicts.slice(0, 5).map((item) => item.internalDeviceId || item.reason).join(", ")}${result.conflictsTruncated ? " (показаны не все)" : ""}` : ""}. Счётчики observationCount сохранены.`;
    return result;
  } finally {
    button.disabled = Number(state.inventoryTotal || 0) === 0;
  }
}

function renderOptionalHostDatabaseSearch(results) {
  const rows = results.map((item) => {
    const mac = normalizeMac(item.mac);
    const type = item.type === "device" ? "Устройство" : item.type === "vendorModel" ? "Производитель / модель" : "IP-маппинг";
    const title = mac
      ? '<button class="link-button" type="button" data-optional-host-search-mac="' + escapeHtml(mac) + '">' + escapeHtml(item.title || mac) + "</button>"
      : escapeHtml(item.title || "—");
    return "<tr><td>" + escapeHtml(type) + "</td><td>" + title + "</td><td>" + escapeHtml(mac || "—")
      + "</td><td>" + escapeHtml(item.subtitle || "—") + "</td><td>" + escapeHtml(item.source || "—")
      + "</td><td>" + escapeHtml(item.updatedAt || "—") + "</td></tr>";
  }).join("");
  $("#optionalHostDatabaseSearchResults").innerHTML = rows
    ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Тип</th><th>Запись</th><th>MAC</th><th>Описание</th><th>Источник</th><th>Дата</th></tr></thead><tbody>' + rows + "</tbody></table></div>"
    : '<p class="empty">Совпадений в копии SQLite optional host нет.</p>';
}

async function runOptionalHostDatabaseSearch(event) {
  event?.preventDefault();
  const form = $("#optionalHostDatabaseSearchForm");
  const button = $("#optionalHostDatabaseSearchButton");
  const status = $("#optionalHostDatabaseSearchStatus");
  const query = form.elements.query.value.trim();
  button.disabled = true;
  status.textContent = query ? "Поиск в отдельной копии SQLite optional host…" : "Загрузка последних записей из копии SQLite optional host…";
  try {
    const result = await searchOptionalHostDatabase(query, { limit: 100 });
    renderOptionalHostDatabaseSearch(result.results);
    status.textContent = "Показано строк: " + result.count.toLocaleString("ru-RU")
      + " · предел запроса: 100 · база: отдельная SQLite-копия optional host.";
  } catch (error) {
    status.textContent = error.message || String(error);
    $("#optionalHostDatabaseSearchResults").innerHTML = "";
  } finally {
    button.disabled = false;
  }
}

async function renderOptionalHostSnapshots({ after = optionalHostSnapshotPage.after } = {}) {
  const list = $("#optionalHostSnapshotsList");
  const status = $("#optionalHostSnapshotsStatus");
  if (!list || !status) return null;
  status.textContent = "Загрузка списка снимок объединения из локального optional host…";
  try {
    const page = await listOptionalHostSnapshots({ after, limit: 50 });
    optionalHostSnapshotPage.after = after;
    optionalHostSnapshotPage.items = page.snapshots;
    const visibleIds = new Set(page.snapshots.map((snapshot) => snapshot.id));
    optionalHostSnapshotPage.selected = new Set([...optionalHostSnapshotPage.selected].filter((id) => visibleIds.has(id)));
    const rows = page.snapshots.map((snapshot) => {
      const createdAt = snapshot.createdAt ? new Date(snapshot.createdAt) : null;
      const date = createdAt && Number.isFinite(createdAt.getTime()) ? createdAt.toLocaleString("ru-RU") : snapshot.createdAt || "—";
      const checked = optionalHostSnapshotPage.selected.has(snapshot.id) ? " checked" : "";
      return `<tr><td><input type="checkbox" data-optional-host-snapshot-select="${escapeHtml(snapshot.id)}" aria-label="Выбрать снимок объединения ${escapeHtml(snapshot.name)}"${checked}></td><td>${escapeHtml(snapshot.name)}</td><td>${escapeHtml(date)}</td><td>${snapshot.deviceCount.toLocaleString("ru-RU")}</td><td>${escapeHtml(snapshot.source || "—")}</td><td><button class="button secondary" type="button" data-optional-host-snapshot-delete="${escapeHtml(snapshot.id)}" data-snapshot-name="${escapeHtml(snapshot.name)}">Удалить копию</button></td></tr>`;
    }).join("");
    const previous = optionalHostSnapshotPage.previous.length > 0;
    const hasNext = typeof page.nextCursor === "string" && page.nextCursor.length > 0;
    const controls = previous || hasNext
      ? `<div class="action-row"><button class="button secondary" type="button" data-optional-host-snapshot-page="previous" ${previous ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-optional-host-snapshot-page="next" data-page-cursor="${escapeHtml(page.nextCursor || "")}" ${hasNext ? "" : "disabled"}>Дальше</button></div>`
      : "";
    list.innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr><th><input type="checkbox" data-optional-host-snapshot-select-page aria-label="Выбрать все снимки объединения на этой странице"></th><th>снимок объединения</th><th>Дата</th><th>Устройств</th><th>Источник</th><th>Действие</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="empty">Копий снимок объединения в SQLite optional host нет.</td></tr>'}</tbody></table></div><div class="action-row"><button class="button danger" type="button" data-optional-host-snapshot-delete-selected ${optionalHostSnapshotPage.selected.size ? "" : "disabled"}>Удалить отмеченные копии (${optionalHostSnapshotPage.selected.size.toLocaleString("ru-RU")})</button></div>${controls}`;
    updateOptionalHostSnapshotSelectionUi();
    const start = page.snapshots.length ? optionalHostSnapshotPage.previous.length * 50 + 1 : 0;
    const end = page.snapshots.length ? Math.min(start + page.snapshots.length - 1, page.total) : 0;
    status.textContent = page.total
      ? `Всего ${page.total.toLocaleString("ru-RU")} копий · эта страница ${start.toLocaleString("ru-RU")}–${end.toLocaleString("ru-RU")}`
      : "Сохранённых снимок объединения-копий нет.";
    return page;
  } catch (error) {
    status.textContent = error.message || String(error);
    throw error;
  }
}

function updateOptionalHostSnapshotSelectionUi() {
  const list = $("#optionalHostSnapshotsList");
  if (!list) return;
  const deleteButton = list.querySelector("[data-optional-host-snapshot-delete-selected]");
  if (deleteButton) {
    deleteButton.disabled = optionalHostSnapshotPage.selected.size === 0;
    deleteButton.textContent = `Удалить отмеченные копии (${optionalHostSnapshotPage.selected.size.toLocaleString("ru-RU")})`;
  }
  const selectPage = list.querySelector("[data-optional-host-snapshot-select-page]");
  if (selectPage) {
    const selectedCount = optionalHostSnapshotPage.items.filter(({ id }) => optionalHostSnapshotPage.selected.has(id)).length;
    selectPage.checked = optionalHostSnapshotPage.items.length > 0 && selectedCount === optionalHostSnapshotPage.items.length;
    selectPage.indeterminate = selectedCount > 0 && selectedCount < optionalHostSnapshotPage.items.length;
  }
}

async function deleteSelectedOptionalHostSnapshots(button) {
  const selected = optionalHostSnapshotPage.items.filter(({ id }) => optionalHostSnapshotPage.selected.has(id));
  if (!selected.length) return;
  const names = selected.map(({ name }) => `• ${name}`).join("\n");
  if (!globalThis.confirm(`Удалить ${selected.length} отмеченных снимок объединения из SQLite optional host и их связанные History? Каждый снимок объединения удаляется отдельной транзакцией. Inventory, другие снимок объединения и данные IndexedDB сохранятся.\n\n${names}`)) return;
  button.disabled = true;
  const status = $("#optionalHostSnapshotsStatus");
  try {
    const result = await deleteOptionalHostSnapshots(selected.map(({ id }) => id), {
      onProgress: ({ deleted, failed, total }) => {
        status.textContent = `Удаление из SQLite · обработано ${deleted + failed} из ${total} · удалено ${deleted} · ошибок ${failed}`;
      },
    });
    result.deletedIds.forEach((id) => optionalHostSnapshotPage.selected.delete(id));
    await renderOptionalHostSnapshots();
    const failedNames = result.failures.map(({ snapshotId, message }) => {
      const snapshot = selected.find(({ id }) => id === snapshotId);
      return `${snapshot?.name || snapshotId}: ${message}`;
    });
    status.textContent = failedNames.length
      ? `Удалено ${result.deletedIds.length} из ${selected.length}. Не удалены: ${failedNames.join("; ")}`
      : `Удалены ${result.deletedIds.length} отмеченных снимок объединения и связанные события History. Inventory сохранён.`;
  } finally {
    button.disabled = optionalHostSnapshotPage.selected.size === 0;
  }
}

async function deleteOptionalHostSnapshotFromUi(button) {
  const snapshotId = button?.dataset.optionalHostSnapshotDelete || "";
  const name = button?.dataset.snapshotName || snapshotId;
  if (!snapshotId || !globalThis.confirm(`Удалить копию снимок объединения «${name}» и связанную с ней History из SQLite optional host? Inventory, другие снимок объединения и данные IndexedDB сохранятся.`)) return;
  button.disabled = true;
  const status = $("#optionalHostSnapshotsStatus");
  status.textContent = `Удаление копии «${name}» из SQLite…`;
  try {
    const result = await deleteOptionalHostSnapshot(snapshotId);
    optionalHostSnapshotPage.selected.delete(snapshotId);
    await renderOptionalHostSnapshots();
    status.textContent = `Удалена копия «${name}» и ${result.deletedHistoryCount.toLocaleString("ru-RU")} связанных событий History. Inventory и остальные снимки сохранены.`;
  } catch (error) {
    status.textContent = error.message || String(error);
    throw error;
  } finally {
    button.disabled = false;
  }
}

async function exportReferenceArchive() {
  progress(5, "Потоковая выгрузка снимок объединения, Inventory и истории", "Экспорт MAC Analyzer Pro");
  const archiveStream = database.exportReferenceArchiveStream();
  const filename = `mac-analyzer-${new Date().toISOString().slice(0, 10)}.macarchive.json`;
  const result = await downloadReadableStream(filename, archiveStream, "application/json", "Архив MAC Analyzer Pro");
  if (result === "cancelled") finishProgress("Экспорт архива отменён");
  else {
    const message = result === "saved" ? "Совместимый архив MAC Analyzer Pro записан на диск" : "Совместимый архив MAC Analyzer Pro передан в загрузки";
    recordArchiveReceipt(message);
    finishProgress(message);
  }
}

async function importDatabase(file, { separateProfile = false } = {}) {
  if (!file) return;
  if (file.size > MAX_PORTABLE_ARCHIVE_BYTES) throw new Error("Архив больше допустимого размера 4 ГиБ");
  const header = await inspectPortableArchiveHeader(file, { stopAfterHeader: true });
  if (separateProfile || header.sourceFormat === "mac-analyzer-full-json") {
    const confirmed = separateProfile || globalThis.confirm(
      "Архив MAC Analyzer Pro заменяет рабочую базу в исходной программе. Next откроет его в отдельной базе-профиле, сохранив текущую базу без изменений. Чтобы вернуться к текущим данным, используйте кнопку «Назад» или откройте исходную ссылку приложения. Продолжить?",
    );
    if (!confirmed) return false;
    const profileName = `mac-analyzer-pro-next-profile-${crypto.randomUUID()}`;
    const profileDatabase = new Database(profileName);
    try {
      await importPortableArchiveFile(file, { targetDatabase: profileDatabase, header });
    } catch (error) {
      profileDatabase.connection?.close();
      try { await deleteIndexedDatabase(profileName); } catch { /* A failed disposable profile is never activated. */ }
      throw error;
    }
    profileDatabase.connection?.close();
    const profileUrl = new URL(globalThis.location.href);
    profileUrl.searchParams.set("returnDb", database.name);
    profileUrl.searchParams.set("db", profileName);
    globalThis.location.assign(profileUrl.href);
    return true;
  }
  await importPortableArchiveFile(file, { header });
  state.analytics = null;
  await database.recoverActiveSnapshot();
  await refreshDatabaseState({ synchronizeArchive: false, verifyFinalIntegrity: "keys" });
  await restoreLegacyTaskSchedulers();
  startFinalAutoSave();
  finishProgress("База импортирована");
  synchronizeDataDirectoryArchive()?.catch(showError);
}

function disconnectDatabaseProfile() {
  const url = new URL(globalThis.location.href);
  const returnDb = new globalThis.URLSearchParams({ db: url.searchParams.get("returnDb") || "" });
  const previous = databaseNameFromSearch(returnDb.toString());
  url.searchParams.delete("returnDb");
  if (previous !== "mac-analyzer-pro-next" && previous !== database.name) url.searchParams.set("db", previous);
  else url.searchParams.delete("db");
  cancelActiveProcess();
  state.dataDirectoryController?.abort();
  database.connection?.close();
  globalThis.location.assign(url.href);
}

async function importLegacySQLite(file, walFile = null) {
  if (!file) return;
  if (!isEngineerActive()) throw new Error("Импорт SQLite доступен только в активном инженерном сеансе");
  $("#sqliteImportStatus").textContent = `Подготовка ${file.name || "SQLite-файла"}…`;
  const result = await importLegacySQLiteFile(file, database, {
    walFile,
    onProgress: ({ collection, table, recordsRead, recordsProcessed, totalRecords, bytesRead, totalBytes, stage, counting, transactionPending }) => {
      const status = stage === "copying"
        ? "Потоковая проверка и сохранение исходной SQLite"
        : stage === "mapping"
          ? counting
            ? `Подсчёт строк для точного прогресса: ${table || collection}`
            : `Сопоставление ${table || collection}: ${Number(recordsProcessed || 0).toLocaleString("ru-RU")}${Number(totalRecords) > 0 ? ` из ${Number(totalRecords).toLocaleString("ru-RU")}` : " обработано"} строк`
        : stage === "restoring"
          ? `${transactionPending ? "Запись партии" : "Восстановление"} ${collection}: ${Number(recordsProcessed || 0).toLocaleString("ru-RU")}${Number(totalRecords) > 0 ? ` из ${Number(totalRecords).toLocaleString("ru-RU")}` : " обработано"}${transactionPending ? "; фиксация транзакции ожидается" : ""}`
          : stage === "validating"
            ? `Проверка ссылок и полноты: ${Number(recordsProcessed || 0).toLocaleString("ru-RU")} записей подготовлено`
          : stage === "staging"
            ? `Подготовка ${collection}: ${Number(recordsProcessed || 0).toLocaleString("ru-RU")} записей`
            : `${collection}: ${Number(recordsRead || 0).toLocaleString("ru-RU")} записей`;
      $("#sqliteImportStatus").textContent = status;
      const stageProgress = sqliteImportStageProgress({ stage, bytesRead, totalBytes, recordsProcessed, totalRecords });
      const stageName = stage === "restoring" && collection
        ? `Импорт SQLite · ${collection}`
        : stage === "mapping" && (table || collection)
          ? `Импорт SQLite · ${counting ? "подсчёт строк" : "сопоставление"} · ${table || collection}`
        : stage === "validating" ? "Импорт SQLite · проверка" : "Импорт SQLite";
      progress(stageProgress.value, status, stageName, stageProgress.label);
    },
  });
  state.analytics = null;
  await refreshDatabaseState();
  await renderLegacyAutosaveRestoreList();
  await restoreLegacyTaskSchedulers();
  const imported = Object.entries(result.imported || {}).map(([key, count]) => `${key}: ${Number(count).toLocaleString("ru-RU")}`).join(", ") || "нет записей";
  const skipped = result.skippedTables?.length
    ? `; пропущены: ${result.skippedTables.map(({ table, reason }) => reason ? `${table} (${reason})` : table).join("; ")}`
    : "";
  const skippedRows = Object.entries(result.skippedRows || {}).filter(([, count]) => Number(count) > 0);
  const skippedRowSummary = skippedRows.length
    ? `; пропущены строки: ${skippedRows.map(([table, count]) => `${table}: ${Number(count).toLocaleString("ru-RU")}`).join(", ")}`
    : "";
  const reconciliation = result.identityReconciliation;
  const reconciliationSummary = reconciliation
    ? `; Inventory: объединено совпадающих идентичностей ${Number(reconciliation.linked || 0).toLocaleString("ru-RU")}, неоднозначных ${Number(reconciliation.ambiguous || 0).toLocaleString("ru-RU")}, конфликтных ${Number(reconciliation.conflicts || 0).toLocaleString("ru-RU")}`
    : "";
  const sourceWarnings = result.sourceWarnings?.length ? `; предупреждения: ${result.sourceWarnings.join("; ")}` : "";
  const summary = `SQLite проверена (${result.integrity}) и объединена: ${imported}${reconciliationSummary}${skipped}${skippedRowSummary}${sourceWarnings}`;
  $("#sqliteImportStatus").textContent = summary;
  finishProgress(summary);
}

async function importLegacyPyQtSettings(file) {
  if (!file) return;
  if (!isEngineerActive()) throw new Error("Перенос настроек PyQt доступен только в активном инженерном сеансе");
  if (file.size > LEGACY_PYQT_SETTINGS_MAX_BYTES) throw new Error("Файл настроек больше допустимого размера 1 МиБ");
  const raw = JSON.parse(await file.text());
  const hasLegacyIpMappingFile = typeof raw?.ip_address_mapping_file === "string" && Boolean(raw.ip_address_mapping_file.trim());
  const migration = normalizeLegacyPyQtSettings(raw);
  const records = Object.entries(migration.settings).map(([key, value]) => ({ key, value }));
  let restoredFileSources = null;
  if (migration.fileSources.length) {
    const savedSources = normalizeLegacyWorkspaceFiles(await database.getSetting("legacyAppSetting:sourceFiles", []));
    const mergedSources = new Map(savedSources.map((source) => [source.id, source]));
    for (const source of migration.fileSources) mergedSources.set(source.id, source);
    restoredFileSources = normalizeLegacyWorkspaceFiles([...mergedSources.values()]);
    records.push({ key: "legacyAppSetting:sourceFiles", value: restoredFileSources });
  }
  await database.setSettings(records);
  if (restoredFileSources) {
    state.legacyWorkspaceSources = restoredFileSources;
    renderLegacyWorkspaceSources();
  }
  const settings = migration.settings;
  if (settings.theme) {
    applyTheme(settings.theme);
    try { globalThis.localStorage?.setItem("mac-analyzer-theme", settings.theme); } catch { /* IndexedDB remains the persistent source. */ }
  }
  if (settings.vendorDetectorSettings) applyVendorDetectorSettings(settings.vendorDetectorSettings);
  if (settings.externalVendorApiSettings) {
    applyExternalVendorApiSettings(settings.externalVendorApiSettings, state.externalVendorApiProviders);
    const apiStatus = $("#externalVendorApiStatus");
    if (apiStatus) apiStatus.textContent = `Провайдер ${settings.externalVendorApiSettings.provider} перенесён из PyQt; внешний API выключен. Нажмите «Сохранить настройки», чтобы сохранить выбор в optional host.`;
  }
  if (settings.historyEnrichmentSettings) applyHistoryEnrichmentSettings(settings.historyEnrichmentSettings);
  if (settings.ipEnrichmentSettings) applyIpEnrichmentSettings(settings.ipEnrichmentSettings);
  if (settings.enrichmentFieldSettings) {
    applyEnrichmentFieldSettings(settings.enrichmentFieldSettings);
  }
  if (settings.comparisonSettings) applyComparisonSettings(settings.comparisonSettings);
  if (settings.ouiFormats) applyOuiFormatSettings(settings.ouiFormats);
  if (settings.enrichmentStrategy) {
    const strategy = document.querySelector(`input[name="strategy"][value="${settings.enrichmentStrategy}"]`);
    if (strategy) strategy.checked = true;
  }
  if (settings.inventoryColumnConfig) {
    state.inventoryColumnConfig = normalizeInventoryColumnConfig(settings.inventoryColumnConfig);
    state.inventoryColumnConfigLoaded = true;
    renderInventoryColumnManager();
    await renderDeviceTable();
  }
  const applied = migration.applied.join(", ");
  const ignored = migration.ignored.length ? ` Пропущены неподдерживаемые/опасные поля: ${migration.ignored.join(", ")}.` : "";
  $("#reselectPyQtIpMappingButton").hidden = !hasLegacyIpMappingFile;
  const mappingFileNote = hasLegacyIpMappingFile
    ? " Файл IP→адрес, указанный в PyQt-настройках, нужно выбрать вручную; его абсолютный путь не сохраняется."
    : "";
  $("#pyqtSettingsImportStatus").textContent = `Перенесены совместимые локальные настройки (${applied}). Путь к файлу настроек не сохраняется.${mappingFileNote}${ignored}`;
}

async function importPortableArchiveFile(file, { targetDatabase = database, header: knownHeader = null, preserveActiveSnapshot = false, reportProgress = true, signal } = {}) {
  if (file.size > MAX_PORTABLE_ARCHIVE_BYTES) throw new Error("Архив больше допустимого размера 4 ГиБ");
  const header = knownHeader || await inspectPortableArchiveHeader(file, { stopAfterHeader: true, signal });
  let lastProgressUpdate = 0;
  const report = (stage, collection, count, total = 0) => {
    const now = performance.now();
    if (now - lastProgressUpdate < 150) return;
    lastProgressUpdate = now;
    const suffix = total ? ` из ${total.toLocaleString("ru-RU")}` : "";
    progress(null, `${collection ? `${collection} · ` : ""}${count.toLocaleString("ru-RU")}${suffix}`, "Импорт базы", stage);
  };
  if (reportProgress) progress(null, "Проверка и потоковое чтение файла…", "Импорт базы", "Чтение");
  await targetDatabase.importArchiveEvents(header, readPortableArchiveEvents(file, {
    sourceFormat: header.sourceFormat || "",
    signal,
    ...(reportProgress ? { onProgress: ({ collection, recordsRead }) => report("Чтение", collection, recordsRead) } : {}),
  }), {
    preserveActiveSnapshot,
    signal,
    ...(reportProgress ? { onProgress: ({ stage, collection, recordsProcessed, totalRecords }) => {
      if (stage === "validating") report("Проверка", collection, recordsProcessed, totalRecords);
      if (stage === "restoring") report("Запись в базу", collection, recordsProcessed, totalRecords);
    } } : {}),
  });
  if (targetDatabase !== database) return header;
  state.legacyWorkspaceSources = normalizeLegacyWorkspaceFiles(await targetDatabase.getSetting("legacyAppSetting:sourceFiles", []));
  renderLegacyWorkspaceSources();
  const historySettings = await database.getSetting("historyEnrichmentSettings", await database.getSetting("legacyAppSetting:historyEnrichment", null));
  if (historySettings) applyHistoryEnrichmentSettings(historySettings);
  const ipSettings = await database.getSetting("ipEnrichmentSettings", null);
  if (ipSettings) applyIpEnrichmentSettings(ipSettings);
}

async function setAnalyticsArchiveFiles(files) {
  const input = $("#analyticsArchiveFiles");
  const clear = $("#clearAnalyticsArchiveFiles");
  const local = $("#includeArchivedSnapshotsButton");
  const status = $("#archiveAnalyticsStatus");
  const previous = state.analyticsArchiveFileIds;
  const selected = [];
  input.disabled = clear.disabled = local.disabled = true;
  let applied = false;
  try {
    for (const [index, file] of files.entries()) {
      if (file.size > MAX_PORTABLE_ARCHIVE_BYTES) throw new Error(`Архив «${file.name}» больше 4 ГиБ`);
      status.textContent = `Чтение ${index + 1} из ${files.length} · ${file.name}`;
      const header = await inspectPortableArchiveHeader(file, { stopAfterHeader: true });
      const archive = await database.importArchiveEvents(header, readPortableArchiveEvents(file, {
        sourceFormat: header.sourceFormat || "",
        analyticsOnly: true,
      }), { analyticsPreviewName: file.name });
      selected.push(archive.id);
    }
    await database.setSetting("analyticsAttachedArchiveIds", selected);
    state.analyticsArchiveFileIds = selected;
    await refreshAnalyticsSnapshotScope(false);
    applied = true;
    if ($(".nav-button.active")?.dataset.view === "analytics") await renderAnalytics(false);
  } catch (error) {
    if (!applied) {
      state.analyticsArchiveFileIds = previous;
      await database.setSetting("analyticsAttachedArchiveIds", previous);
    }
    status.textContent = error?.message || "Не удалось подключить файлы архивов.";
    throw error;
  } finally {
    const disconnected = applied ? previous : selected;
    await Promise.allSettled(disconnected.map((id) => database.deleteLocalArchive(id)));
    input.value = "";
    input.disabled = clear.disabled = local.disabled = false;
  }
}

async function saveSelectedArchiveFile() {
  const dates = { from: $("#archiveSnapshotFrom").value, to: $("#archiveSnapshotTo").value };
  const ids = selectArchiveSnapshotIds(state.snapshotMetadata, state.analyticsSnapshotScope.archivedIds, dates);
  if (!ids.length) throw new Error("В выбранном периоде нет новых снимков для архивирования");
  const name = $("#localArchiveName").value.trim() || `Final-${dates.from || dates.to || new Date().toISOString().slice(0, 10)}`;
  const filename = `${name.replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 100)}.madb.json`;
  const { fileHandle, cancelled } = await resolveSaveHandle(requestReadableStreamFileHandle({
    suggestedName: filename, description: "Архив снимков MAC Analyzer Next", extension: ".madb.json",
  }));
  if (cancelled) {
    $("#localArchiveStatus").textContent = "Сохранение отменено.";
    return;
  }
  if (!fileHandle) throw new Error("Для записи архива на диск откройте программу в Chrome или Edge");
  const stream = database.exportSnapshotArchiveStream(ids);
  await saveReadableStreamToFile(stream, { fileHandle });
  const savedName = fileHandle.name || filename;
  await database.markExternalSnapshotArchive(savedName, ids);
  await refreshAnalyticsSnapshotScope(false);
  recordArchiveReceipt(`Архив «${savedName}» записан на диск`);
  $("#localArchiveStatus").textContent = `Сохранён архив «${savedName}» · снимков ${ids.length.toLocaleString("ru-RU")}.`;
  $("#localArchiveName").value = "";
  synchronizeDataDirectoryArchive()?.catch(showError);
}

let mainAbsenceCache = null;

async function openMainAbsenceDialog() {
  const scope = state.analyticsSnapshotScope;
  const dialog = $("#detailsDialog");
  showDialog(dialog, "Отсутствие в файлах от сетевиков", `
    <form class="toolbar main-absence-toolbar" data-main-absence-period>
      <label>С даты<input name="from" type="date"></label>
      <label>По дату<input name="to" type="date"></label>
      <label>Пропусков подряд больше<input name="moreThan" type="number" min="0" step="1" value="${MAIN_MAC_ABSENCE_WINDOW - 1}" required></label>
      <button class="button primary" type="submit">Рассчитать</button>
    </form>
    <p class="muted">Отчёт показывает, кого не было подряд к концу выбранного периода. Пропуски считаются внутри периода. Если даты пустые, берётся вся доступная история.</p>
    <div data-main-absence-result aria-live="polite"></div>`);
  const form = dialog.querySelector("[data-main-absence-period]");
  const target = dialog.querySelector("[data-main-absence-result]");
  let generation = 0;
  const load = async () => {
    const revision = ++generation;
    const current = () => dialog.open && state.analyticsSnapshotScope === scope && form.isConnected && revision === generation;
    const period = { from: form.elements.from.value, to: form.elements.to.value, moreThan: form.elements.moreThan.value };
    const signature = JSON.stringify(period);
    target.innerHTML = '<p data-main-absence-progress role="status">Проверяю файлы от сетевиков…</p>';
    const progressElement = target.firstElementChild;
    let report = mainAbsenceCache?.scope === scope && mainAbsenceCache.signature === signature ? mainAbsenceCache.report : null;
    if (!report) {
      report = await mainMacAbsenceReport(scope.snapshots, (id, visit) => database.forEachSnapshotChunk(id, visit), {
        ...period, isCurrent: current,
        onProgress: (processed, total) => { progressElement.textContent = `Проверено снимков · ${processed} из ${total}`; },
      });
      if (!report || !current()) return;
      mainAbsenceCache = { scope, signature, report };
    }
    const comments = await database.mainMacComments();
    if (current()) renderMainAbsenceReport(target, report, scope, period, comments);
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    load().catch((error) => { target.textContent = error.message; });
  });
  await load();
}

function renderMainAbsenceReport(target, report, scope, period, comments) {
  const incompleteRecent = report.unknown.filter(({ recent }) => recent);
  if (!report.sufficient || incompleteRecent.length) {
    target.textContent = incompleteRecent.length
      ? `Не подтверждён состав MAC для ${incompleteRecent.length} из последних ${report.minimumMisses} файлов. Подтяните архивы с исходными данными.`
      : `Доступно файлов · ${report.available}. Для этого порога нужны ${report.minimumMisses} файлов в периоде и хотя бы один более ранний файл с наблюдением.`;
    return;
  }
  target.innerHTML = `
    ${report.unknown.length ? '<p class="notice">Есть файлы с неподтверждённым составом. Знак ≥ показывает подтверждённый минимум пропусков.</p>' : ""}
    <form class="toolbar main-absence-toolbar" data-main-absence-filters>
      <label>Поиск<input name="query" type="search" data-main-absence-search placeholder="MAC, модель, IP, адрес, помещение"></label>
      <label>Производитель<input name="manufacturer" type="search"></label>
      <label>Модель<input name="model" type="search"></label>
      <label>IP коммутатора<input name="switchIp" type="search"></label>
      <label>Помещение<select name="room"><option value="">Все</option><option value="assigned">С помещением</option><option value="unassigned">Без помещения</option></select></label>
      <button type="reset" class="button secondary">Сбросить фильтры</button>
    </form>
    <div class="action-row"><p data-main-absence-total></p><button type="button" class="button secondary" data-main-absence-export>Выгрузить XLSX</button></div>
    <div class="table-scroll"><table class="data-table">
      <thead><tr><th>MAC</th><th>Устройство</th><th>IP устройства</th><th>IP коммутатора</th><th>Адрес</th><th>Помещение</th><th>Последний файл с MAC</th><th>Первый пропуск в периоде</th><th>Нет подряд</th><th>Наблюдений</th><th>Комментарий</th></tr></thead>
      <tbody data-main-absence-rows></tbody></table></div>
    <div class="action-row"><button type="button" class="button secondary" data-main-absence-prev>Назад</button><button type="button" class="button secondary" data-main-absence-next>Дальше</button></div>`;
  const filtersForm = target.querySelector("[data-main-absence-filters]");
  const filters = () => Object.fromEntries(new globalThis.FormData(filtersForm));
  const rows = target.querySelector("[data-main-absence-rows]");
  const previous = target.querySelector("[data-main-absence-prev]");
  const next = target.querySelector("[data-main-absence-next]");
  const exportButton = target.querySelector("[data-main-absence-export]");
  const pageSize = 100;
  let offset = 0;
  let matches = report.rows;
  const paint = () => {
    const selected = matches.slice(offset, offset + pageSize);
    target.querySelector("[data-main-absence-total]").textContent = `Нет в ${report.minimumMisses.toLocaleString("ru-RU")} и более файлах подряд · ${report.rows.length.toLocaleString("ru-RU")}. ${selected.length ? `Показано ${offset + 1}–${offset + selected.length} из ${matches.length.toLocaleString("ru-RU")}.` : "По фильтрам устройств нет."}`;
    rows.innerHTML = selected.map((device, position) => {
      const description = [device.manufacturer || device.vendor, device.model, device.deviceType].filter(Boolean).join(" · ");
      const seenAt = device.lastSeen ? new Date(device.lastSeen).toLocaleString("ru-RU") : "—";
      const missedAt = device.firstMissing?.createdAt ? new Date(device.firstMissing.createdAt).toLocaleString("ru-RU") : "—";
      return `<tr><td><button class="link-button" type="button" data-main-absence-detail="${offset + position}" aria-expanded="false">${escapeHtml(device.mac)}</button></td><td>${escapeHtml(description || "—")}</td><td>${escapeHtml(device.ip || "—")}</td><td>${escapeHtml(device.switchIp || "—")}</td><td class="churn-location">${escapeHtml(device.address || device.physicalAddress || "—")}</td><td>${escapeHtml(device.room || "—")}</td><td>${escapeHtml(seenAt)}<br>${escapeHtml(device.snapshotName || "")}</td><td>${escapeHtml(missedAt)}<br>${escapeHtml(device.firstMissing?.name || "")}</td><td>${device.streakIsLowerBound ? "≥ " : ""}${device.missingSnapshots}</td><td>${device.appearances}</td><td data-main-absence-comment>${escapeHtml(comments.get(device.mac) || "—")}</td></tr><tr hidden><td colspan="11"></td></tr>`;
    }).join("");
    previous.disabled = offset === 0;
    next.disabled = offset + pageSize >= matches.length;
    exportButton.disabled = !matches.length;
  };
  const refine = () => {
    offset = 0;
    matches = report.rows.filter(mainAbsenceDeviceMatcher(filters()));
    paint();
  };
  filtersForm.addEventListener("input", refine);
  filtersForm.addEventListener("submit", (event) => event.preventDefault());
  filtersForm.addEventListener("reset", () => globalThis.setTimeout(refine, 0));
  previous.addEventListener("click", () => { offset -= pageSize; paint(); });
  next.addEventListener("click", () => { offset += pageSize; paint(); });
  exportButton.addEventListener("click", () => (async () => {
    const sheets = mainAbsenceExportSheets(matches, new Map(comments), { ...period, filters: filters(), incompleteHistory: report.unknown.length > 0 });
    await downloadReadableStream(`absent-main-mac-${period.to || new Date().toISOString().slice(0, 10)}.xlsx`, createXlsxWorkbookStream(sheets),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Отчёт по отсутствующим MAC");
  })().catch(showError));
  rows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-main-absence-detail]");
    if (!button) return;
    const row = button.closest("tr");
    const detail = row.nextElementSibling;
    const device = matches[Number(button.dataset.mainAbsenceDetail)];
    detail.hidden = !detail.hidden;
    button.setAttribute("aria-expanded", String(!detail.hidden));
    if (detail.hidden || detail.dataset.loaded) return;
    const cell = detail.firstElementChild;
    cell.innerHTML = `<form class="toolbar" data-main-absence-note><label>Комментарий<textarea name="comment" maxlength="1000">${escapeHtml(comments.get(device.mac) || "")}</textarea></label><button class="button secondary" type="submit">Сохранить комментарий</button><span data-main-absence-note-status role="status"></span></form><div data-main-absence-original>Чтение последней записи из Main…</div>`;
    const note = cell.querySelector("[data-main-absence-note]");
    const originalHost = cell.querySelector("[data-main-absence-original]");
    detail.dataset.loaded = "true";
    note.addEventListener("submit", (submit) => {
      submit.preventDefault();
      const save = note.querySelector("button");
      save.disabled = true;
      database.saveMainMacComment(device.mac, note.elements.comment.value).then((value) => {
        comments.set(device.mac, value);
        row.querySelector("[data-main-absence-comment]").textContent = value || "—";
        note.querySelector("[data-main-absence-note-status]").textContent = "Сохранён";
      }).catch(showError).finally(() => { save.disabled = false; });
    });
    let found = false;
    database.forEachSnapshotChunk(device.snapshotId, (chunk) => {
      if (!detail.isConnected || scope !== state.analyticsSnapshotScope) return false;
      const original = chunk.find((row) => (row.mainMacs || [row.mac]).some((mac) => normalizeMac(mac) === device.mac)
        && (row.source === "Main" || row.sources?.includes("Main") || row.mainMacs?.length));
      if (!original) return;
      originalHost.innerHTML = `<button type="button" class="button secondary" data-open-mac-dialog="${escapeHtml(device.mac)}">Хронология MAC</button>${deviceTable([{ ...original, mac: device.mac }], { columnConfig: state.inventoryColumnConfig, wrapAddresses: true })}`;
      found = true;
      return false;
    }).then(() => {
      if (!found) originalHost.textContent = "Последняя запись устройства недоступна.";
    }).catch(showError);
  });
  paint();
}

function deleteIndexedDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error("Не удалось очистить незавершённую базу профиля"));
    request.onblocked = () => reject(new Error("Очистка незавершённой базы профиля отложена: её использует другая вкладка"));
  });
}

async function prepareOuiImport(file) {
  if (!file) return;
  const table = supportsBoundedTableRows(file) ? await readTablePreview(file, { maxRows: 100 }) : await readTable(file);
  const suggested = detectOuiColumns(table.headers);
  state.ouiImport = { file, table, ...suggested };
  const panel = $("#ouiImportPanel");
  const options = (selected) => `<option value="">Выберите колонку</option>${table.headers.map((header, index) => `<option value="${index}" ${selected === index ? "selected" : ""}>${escapeHtml(`${excelColumnLabel(index)} · ${header || `Колонка ${index + 1}`}`)}</option>`).join("")}`;
  panel.innerHTML = `<p>Файл: ${escapeHtml(file.name)} · выберите префикс и производителя.</p><div class="mapping-grid"><label><span>Префикс / Assignment</span><select id="ouiPrefixColumn">${options(suggested.prefixIndex)}</select></label><label><span>Производитель / Organization</span><select id="ouiVendorColumn">${options(suggested.vendorIndex)}</select></label></div><button id="confirmOuiImportButton" class="button primary" type="button">Импортировать OUI</button>`;
  panel.hidden = false;
  const confirm = $("#confirmOuiImportButton");
  const update = () => {
    const prefixIndex = Number($("#ouiPrefixColumn").value);
    const vendorIndex = Number($("#ouiVendorColumn").value);
    confirm.disabled = $("#ouiPrefixColumn").value === "" || $("#ouiVendorColumn").value === ""
      || prefixIndex === vendorIndex;
  };
  panel.querySelectorAll("select").forEach((select) => select.addEventListener("change", update));
  confirm.addEventListener("click", () => importOui(file, {
    prefixIndex: Number($("#ouiPrefixColumn").value),
    vendorIndex: Number($("#ouiVendorColumn").value),
  }).catch(showError));
  update();
}

async function importOui(file, columns) {
  if (state.ouiImportController) return;
  const controller = new AbortController();
  state.ouiImportController = controller;
  const confirmButton = $("#confirmOuiImportButton");
  if (confirmButton) confirmButton.disabled = true;
  const streamingTable = supportsBoundedTableRows(file);
  const prepared = state.ouiImport?.file === file ? state.ouiImport : null;
  let imported = 0;
  let rowsRead = 0;
  try {
    const table = prepared?.table || (streamingTable ? await readTablePreview(file, { maxRows: 100 }) : await readTable(file));
    if (!Number.isInteger(columns?.prefixIndex) || columns.prefixIndex < 0 || columns.prefixIndex >= table.headers.length
      || !Number.isInteger(columns?.vendorIndex) || columns.vendorIndex < 0 || columns.vendorIndex >= table.headers.length
      || columns.prefixIndex === columns.vendorIndex) throw new Error("Выберите разные колонки префикса и производителя");
    if (streamingTable) {
      for await (const rows of readTableRowBatches(file, { batchSize: 500, signal: controller.signal })) {
        const records = ouiRecords({ headers: table.headers, rows }, columns);
        if (records.length) {
          await database.importOui(records);
          imported += records.length;
        }
        rowsRead += rows.length;
        progress(Math.min(95, rowsRead / 5000), `Обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Импорт OUI");
      }
    } else {
      if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
      const records = ouiRecords(table, columns);
      await database.importOui(records);
      imported = records.length;
      rowsRead = table.rows.length;
    }
    if (controller.signal.aborted) throw new DOMException("Операция отменена", "AbortError");
    await database.setSetting("ouiSource", file.name);
    await synchronizeDataDirectoryArchive();
    $("#ouiStatus").textContent = `Импортировано ${imported.toLocaleString("ru-RU")} префиксов`;
    $("#ouiImportPanel").hidden = true;
    $("#ouiImportPanel").replaceChildren();
    state.ouiImport = null;
    finishProgress("OUI импортирован");
  } catch (error) {
    if (error?.name !== "AbortError") throw error;
    const detail = `Импорт отменён после ${rowsRead.toLocaleString("ru-RU")} строк; сохранено ${imported.toLocaleString("ru-RU")} префиксов. Повторите импорт файла, чтобы продолжить.`;
    $("#ouiStatus").textContent = detail;
    finishProgress(detail);
  } finally {
    if (state.ouiImportController === controller) state.ouiImportController = null;
    if (confirmButton) confirmButton.disabled = false;
  }
}

async function importOptionalHostOuiReference() {
  if (state.ouiImportController) return;
  const controller = new AbortController();
  state.ouiImportController = controller;
  const button = $("#importOptionalHostOuiButton");
  const status = $("#optionalHostOuiImportStatus");
  button.disabled = true;
  status.hidden = false;
  try {
    const result = await importOptionalHostOuiReferenceIntoDatabase(database, {
      signal: controller.signal,
      onProgress: ({ received, total, imported }) => {
        status.textContent = `Получено ${received.toLocaleString("ru-RU")} из ${total.toLocaleString("ru-RU")} префиксов; добавлено или обновлено ${imported.toLocaleString("ru-RU")}.`;
      },
    });
    await database.setSetting("ouiSource", "SQLite optional host");
    await synchronizeDataDirectoryArchive();
    status.textContent = `Перенесено ${result.imported.toLocaleString("ru-RU")} OUI-префиксов из ${result.received.toLocaleString("ru-RU")}. Существующие пользовательские и выученные правила сохранены.`;
  } catch (error) {
    if (error?.name !== "AbortError") {
      status.textContent = `${error?.message || String(error)} Уже перенесённые пакеты сохранены; повторите импорт для продолжения.`;
      throw error;
    }
  } finally {
    if (state.ouiImportController === controller) state.ouiImportController = null;
    button.disabled = false;
  }
}

async function loadBundledIeeeIndex() {
  if (ieeeOuiIndex) return ieeeOuiIndex;
  const registry = await loadBundledIeeeRegistry();
  ieeeOuiIndex = buildIeeeRegistryIndex(registry);
  const status = ieeeRegistryStatus(registry);
  const coverage = Object.entries(status.counts).map(([type, count]) => `${type}: ${Number(count).toLocaleString("ru-RU")}`).join(" · ");
  $("#ouiStatus").textContent = `IEEE ${status.generatedAt.slice(0, 10)} · ${status.total.toLocaleString("ru-RU")} назначений (${coverage})`;
  return ieeeOuiIndex;
}

function renderIeeeCidCatalog(registry = bundledIeeeRegistry) {
  const table = $("#ieeeCidCatalogTable");
  if (!table || !registry) return;
  const result = ieeeCidCatalogPage(registry, ieeeCidCatalogState);
  table.innerHTML = result.rows.length
    ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>CID Assignment</th><th>Организация</th></tr></thead><tbody>${result.rows.map(([prefix, organization]) => `<tr><td><code>${escapeHtml(prefix)}</code></td><td>${escapeHtml(organization)}</td></tr>`).join("")}</tbody></table></div>`
    : '<p class="empty">Назначения CID не найдены.</p>';
  $("#ieeeCidCatalogStatus").textContent = `Найдено ${result.total.toLocaleString("ru-RU")} из ${registry.catalog.CID.length.toLocaleString("ru-RU")} назначений · страница ${result.page} из ${result.pageCount} · обновлено ${registry.metadata.generatedAt.slice(0, 10)}.`;
  $("#ieeeCidPreviousButton").disabled = result.page <= 1;
  $("#ieeeCidNextButton").disabled = result.page >= result.pageCount;
}

async function loadBundledIeeeRegistry() {
  if (bundledIeeeRegistry) return bundledIeeeRegistry;
  let registry = globalThis.__MAC_ANALYZER_IEEE_REGISTRY__;
  if (!registry) {
    const response = await fetch("assets/ieee-vendor-registry.json");
    if (!response.ok) throw new Error(`Не удалось загрузить IEEE справочник: HTTP ${response.status}`);
    registry = await response.json();
  }
  validateIeeeRegistry(registry);
  bundledIeeeRegistry = registry;
  return bundledIeeeRegistry;
}

function ouiRecords(table, columns = detectOuiColumns(table.headers)) {
  const prefixIndex = columns.prefixIndex >= 0 ? columns.prefixIndex : 0;
  const vendorIndex = columns.vendorIndex >= 0 ? columns.vendorIndex : 1;
  return table.rows.map((row) => ({
    prefix: normalizeOuiPrefix(row[prefixIndex >= 0 ? prefixIndex : 0]),
    vendor: text(row[vendorIndex >= 0 ? vendorIndex : 1]),
  })).filter((item) => item.prefix && item.vendor);
}

async function ensureBundledOui({ reportProgress = true } = {}) {
  const registry = await loadBundledIeeeRegistry();
  renderIeeeCidCatalog(registry);
  const version = `${registry.metadata.generatedAt}:all-assignment-lengths-v1`;
  const previousVersion = await database.getSetting("bundledOuiVersion", "");
  if (previousVersion === version) return;
  const currentOuiSource = await database.getSetting("ouiSource", "");
  const overwriteSources = ["Встроенный IEEE OUI"];
  if (previousVersion === "2026.10" && currentOuiSource === "Встроенный IEEE OUI") {
    overwriteSources.push("Пользовательский справочник");
  }
  const legacySeedMatches = previousVersion === LEGACY_OUI_SEED_VERSION && currentOuiSource !== "Встроенный IEEE OUI"
    ? legacyOuiSeedMatchMap()
    : null;
  if (reportProgress) progress(2, "Первичная загрузка встроенного OUI", "Инициализация");
  let imported = 0;
  for (const records of ieeeOuiRecordBatches(registry, { batchSize: 500 })) {
    imported += await database.importOui(records, { overwriteSources, legacySeedMatches });
  }
  await database.setSetting("bundledOuiVersion", version);
  if (!currentOuiSource) await database.setSetting("ouiSource", "Встроенный IEEE OUI");
  $("#ouiStatus").textContent = `Встроенный OUI: ${imported.toLocaleString("ru-RU")} префиксов`;
}

function renderSnapshotList() {
  const current = state.uploadHistory;
  const snapshots = current.results === null ? state.snapshotMetadata : current.results;
  const result = selectUploadHistoryPage(snapshots, { ...current, query: current.results === null ? current.query : "", snapshotsAscending: current.results === null, snapshotsDescending: current.results !== null, snapshotsCanonical: current.results === null && state.snapshotMetadataCanonical });
  if (current.results !== null) {
    result.rows = result.rows.map((snapshot) => ({
      ...snapshot,
      matchingDeviceCount: current.resultMatchingDeviceCounts.get(snapshot.id) ?? null,
    }));
  }
  const formatDate = (value) => {
    const date = new Date(value || "");
    return Number.isNaN(date.getTime()) ? "Без даты" : date.toLocaleString("ru-RU");
  };
  $("#snapshotList").innerHTML = result.rows.length
    ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Выбрать</th><th>Дата</th><th>снимок объединения</th><th>Файлы-источники</th><th>Устройств</th><th>Совпадений</th><th>Время</th><th>Действие</th></tr></thead><tbody>${result.rows.map((snapshot) => {
      const sourceRoles = (snapshot.originalFileRoles || []).filter((role) => ["main", "smartroom", "ddio"].includes(role));
      const sourceDownloads = sourceRoles.map((role) => `<button class="button secondary" type="button" data-download-original="${escapeHtml(snapshot.id)}" data-original-role="${escapeHtml(role)}">${escapeHtml(role.toUpperCase())}</button>`).join(" ");
      const restoreSources = isEngineerActive() && sourceRoles.length
        ? `<button class="button secondary" type="button" data-restore-originals="${escapeHtml(snapshot.id)}">Восстановить исходники в объединение</button>`
        : "";
      return `<tr><td><input type="checkbox" aria-label="Выбрать снимок объединения ${escapeHtml(snapshot.name || snapshot.id)} для удаления" data-select-final="${escapeHtml(snapshot.id)}" ${current.selectedIds.has(snapshot.id) ? "checked" : ""}></td><td>${escapeHtml(formatDate(snapshot.createdAt))}</td><td>${escapeHtml(snapshot.name || snapshot.id)}</td><td>${escapeHtml(snapshotSourceNames(snapshot).join(", ") || "—")}</td><td>${Number(snapshot.deviceCount || 0).toLocaleString("ru-RU")}</td><td>${snapshot.matchingDeviceCount == null ? "—" : Number(snapshot.matchingDeviceCount).toLocaleString("ru-RU")}</td><td>${(Math.max(0, Number(snapshot.processingTimeMs || 0)) / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} с</td><td><button class="button secondary" type="button" data-open-final="${escapeHtml(snapshot.id)}">Открыть</button>${sourceDownloads ? `<div class="action-row">${sourceDownloads}</div>${restoreSources}` : ""}</td></tr>`;
    }).join("")}</tbody></table></div>`
    : '<p class="empty">По выбранным условиям успешных загрузок нет.</p>';
  const scope = current.results === null ? "загрузок" : "совпавших снимок объединения";
  $("#snapshotHistoryStatus").textContent = `${result.total.toLocaleString("ru-RU")} ${scope} · страница ${result.page} из ${result.pageCount}`;
  $("#deleteSelectedFinalsButton").disabled = state.historyDeletionPending || !current.selectedIds.size;
  $("#deleteSelectedFinalsButton").textContent = `Удалить отмеченные снимок объединения (${current.selectedIds.size})`;
  $("#clearFinalHistoryButton").disabled = state.historyDeletionPending || state.snapshotMetadata.length === 0;
  $("#snapshotHistoryPreviousButton").disabled = !result.hasPrevious;
  $("#snapshotHistoryNextButton").disabled = !result.hasNext;
}

async function deleteFinalHistory(all = false) {
  const selected = state.uploadHistory.selectedIds;
  const targets = state.snapshotMetadata.filter((snapshot) => all || selected.has(snapshot.id));
  if (state.historyDeletionPending || !targets.length) return;
  const total = targets.length.toLocaleString("ru-RU");
  if (!globalThis.confirm(`Удалить снимки объединения (${total}), их историю, исходные файлы и аналитические индексы? Inventory, правила и настройки сохранятся.`)) return;
  const status = $("#snapshotDeletionStatus");
  state.historyDeletionPending = true;
  $("#deleteSelectedFinalsButton").disabled = $("#clearFinalHistoryButton").disabled = true;
  let committed = false;
  try {
    for (let offset = 0; offset < targets.length; offset += 100) {
      status.textContent = `Проверка накопленных MAC перед удалением · ${offset} из ${total}…`;
      const page = targets.slice(offset, offset + 100);
      const counts = await database.mainMacLedgerProgress(page);
      for (const [index, snapshot] of page.entries()) {
        if (counts[index] != null) continue;
        status.textContent = `Сохранение накопленных MAC · снимок ${offset + index + 1} из ${total}…`;
        try { await database.indexMainMacSnapshot(snapshot); }
        catch (error) { if (error?.code !== "SNAPSHOT_INTEGRITY") throw error; }
      }
    }
    const onProgress = ({ phase, deleted }) => {
      status.textContent = phase === "committing"
        ? `Ожидание записи изменений в базу · ${deleted} снимков…`
        : `Удаление истории · ${deleted} из ${total} снимков поставлено на удаление…`;
    };
    const options = { onProgress };
    const result = all ? await database.deleteFinalSnapshots(options)
      : await database.deleteSnapshots(targets.map(({ id }) => id), options);
    committed = true;
    const confirmation = `${all ? "История снимков объединения очищена" : "Отмеченные снимки удалены"} · удалено ${result.deleted.toLocaleString("ru-RU")}. Inventory, правила и настройки сохранены.`;
    status.textContent = confirmation;
    selected.clear();
    state.uploadHistory.results = null;
    state.uploadHistory.page = 1;
    await refreshDatabaseState({ synchronizeArchive: false, verifyFinalIntegrity: "keys" });
    if (state.dataDirectoryArchiveWritable) {
      status.textContent = `${confirmation} Обновление архива в папке…`;
      await synchronizeDataDirectoryArchive();
      status.textContent = state.dataDirectoryWriteFailed ? `${confirmation} Обновление архива не выполнено.` : confirmation;
    }
  } catch (error) {
    status.textContent = committed ? "Снимки удалены. Не удалось завершить обновление экрана." : "Удаление истории не завершено.";
    throw error;
  } finally {
    state.historyDeletionPending = false;
    renderSnapshotList();
  }
}

async function searchUploadHistory(values = state.uploadHistory) {
  const current = state.uploadHistory;
  const requestId = current.requestId + 1;
  current.requestId = requestId;
  current.query = String(values.query || "").trim();
  current.from = values.from || "";
  current.to = values.to || "";
  current.vendor = String(values.vendor || "").trim();
  current.model = String(values.model || "").trim();
  current.room = String(values.room || "").trim();
  current.page = 1;
  current.results = null;
  const query = current.query.toLocaleLowerCase("ru-RU");
  const deviceFilters = { vendor: current.vendor, model: current.model, room: current.room };
  if (!query && !current.vendor && !current.model && !current.room) {
    renderSnapshotList();
    return;
  }
  const candidateFilters = { from: current.from, to: current.to, snapshotsAscending: true, snapshotsCanonical: state.snapshotMetadataCanonical };
  const candidates = uploadHistorySnapshotCandidates(state.snapshotMetadata, candidateFilters);
  const candidateCount = countUploadHistorySnapshotCandidates(state.snapshotMetadata, candidateFilters);
  const matched = [];
  const matchingDeviceCounts = new Map();
  $("#snapshotHistoryStatus").textContent = `Поиск по снимкам: 0 из ${candidateCount}…`;
  try {
    let index = 0;
    for (const snapshot of candidates) {
      if (requestId !== current.requestId) return;
      const metadataText = [snapshot.name, snapshot.id, snapshot.sourceKey, ...snapshotSourceNames(snapshot)].join(" ").toLocaleLowerCase("ru-RU");
      const metadataMatchesQuery = Boolean(query && metadataText.includes(query));
      if (metadataMatchesQuery && !current.vendor && !current.model && !current.room) {
        matched.push(snapshot);
      } else {
        let matchingDeviceCount = 0;
        await database.forEachSnapshotChunk(snapshot.id, (devices) => {
          for (const device of devices) {
            if (snapshotDeviceMatchesHistorySearch(device, query, deviceFilters, { metadataMatchesQuery })) matchingDeviceCount += 1;
          }
        });
        if (matchingDeviceCount) {
          matched.push(snapshot);
          matchingDeviceCounts.set(snapshot.id, matchingDeviceCount);
        }
      }
      index += 1;
      if (index % 5 === 0 || index === candidateCount) {
        $("#snapshotHistoryStatus").textContent = `Поиск по снимкам: ${index} из ${candidateCount} · найдено ${matched.length}…`;
        await new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
      }
    }
    if (requestId !== current.requestId) return;
    current.results = matched;
    current.resultMatchingDeviceCounts = matchingDeviceCounts;
    renderSnapshotList();
  } catch (error) {
    if (requestId === current.requestId) {
      showError(error);
      $("#snapshotHistoryStatus").textContent = `Поиск остановлен: ${error.message || error}`;
    }
  }
}

async function openFinalSnapshotPage(snapshotId, page = 1) {
  await loadInventoryColumnConfig();
  const pageSize = 100;
  const result = await database.loadSnapshotPage(snapshotId, { page, limit: pageSize });
  state.snapshotDetail = { id: snapshotId, page: result.page };
  const metadata = result.metadata;
  const content = `<p class="muted">${Number(result.total).toLocaleString("ru-RU")} устройств · ${escapeHtml(new Date(metadata.createdAt || "").toLocaleString("ru-RU"))} · ${escapeHtml(snapshotSourceNames(metadata).join(", ") || "источник не указан")}</p><p class="muted">Страница ${result.page} из ${result.pageCount}</p>${result.devices.length ? deviceTable(result.devices, { columnConfig: state.inventoryColumnConfig, rowNumberOffset: (result.page - 1) * pageSize }) : '<p class="empty">В этом снимке объединения нет устройств.</p>'}<div class="action-row"><button class="button secondary" type="button" data-final-detail-page="${Math.max(1, result.page - 1)}" ${result.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-final-detail-page="${Math.min(result.pageCount, result.page + 1)}" ${result.hasNext ? "" : "disabled"}>Дальше</button></div>`;
  showDialog($("#detailsDialog"), `снимок объединения: ${metadata.name || metadata.id}`, content);
}

function renderSavedFinalSearchResults(rows) {
  const container = $("#savedFinalSearchResults");
  if (!rows.length) {
    container.innerHTML = '<p class="empty">В сохранённых снимок объединения совпадений не найдено.</p>';
    return;
  }
  const dateText = (value) => {
    const date = new Date(value || "");
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ru-RU");
  };
  container.innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr><th>MAC / ID</th><th>Производитель</th><th>Модель</th><th>IP</th><th>Помещение</th><th>Адрес</th><th>снимок объединения</th><th>Дата</th></tr></thead><tbody>${rows.map((row) => `<tr><td><button class="link-button" type="button" data-saved-final-snapshot="${escapeHtml(row.snapshotId)}" data-saved-final-index="${row.deviceIndex}">${escapeHtml(row.macFormatted)}</button></td><td>${escapeHtml(row.manufacturer || "—")}</td><td>${escapeHtml(row.model || "—")}</td><td>${escapeHtml(row.ip || "—")}</td><td>${escapeHtml(row.room || "—")}</td><td>${escapeHtml(row.address || row.physicalAddress || "—")}</td><td>${escapeHtml(row.snapshotName)}</td><td>${escapeHtml(dateText(row.snapshotCreatedAt))}</td></tr>`).join("")}</tbody></table></div>`;
}

async function runSavedFinalSearch() {
  const panel = $("#savedFinalSearchPanel");
  const status = $("#savedFinalSearchStatus");
  const cancelButton = $("#cancelSavedFinalSearchButton");
  const query = text($("#globalSearch").value);
  panel.hidden = false;
  if (!query) {
    status.textContent = "Введите MAC, IP, производителя, модель, помещение или другое поле в строку поиска выше.";
    $("#globalSearch").focus();
    return;
  }
  savedFinalSearchController?.abort();
  const controller = new globalThis.AbortController();
  savedFinalSearchController = controller;
  cancelButton.disabled = false;
  $("#savedFinalSearchResults").innerHTML = "";
  status.textContent = `Поиск «${query}» по ${state.snapshotMetadata.length.toLocaleString("ru-RU")} сохранённым снимок объединения…`;
  try {
    const result = await searchSavedFinalSnapshots(query, {
      snapshots: state.snapshotMetadata,
      iterateSnapshotDevices: (snapshotId) => database.iterateSnapshotDevices(snapshotId),
      limit: 100,
      signal: controller.signal,
      onProgress: ({ snapshot, snapshots, scanned, matches }) => {
        if (savedFinalSearchController !== controller) return;
        status.textContent = `Проверено снимок объединения: ${snapshot.toLocaleString("ru-RU")} из ${snapshots.toLocaleString("ru-RU")} · устройств: ${scanned.toLocaleString("ru-RU")} · найдено: ${matches.toLocaleString("ru-RU")}`;
      },
    });
    if (savedFinalSearchController !== controller) return;
    renderSavedFinalSearchResults(result.rows);
    status.textContent = `Найдено уникальных MAC: ${result.rows.length.toLocaleString("ru-RU")} · прочитано строк по всем снимкам: ${result.scanned.toLocaleString("ru-RU")} · снимков: ${result.snapshotsScanned.toLocaleString("ru-RU")}${result.truncated ? " · показаны первые 100, есть другие совпадения" : ""}.`;
  } catch (error) {
    if (savedFinalSearchController !== controller) return;
    if (error?.name === "AbortError") status.textContent = "Поиск по сохранённым снимкам объединения отменён.";
    else {
      status.textContent = `Поиск не завершён: ${error?.message || error}`;
      showError(error);
    }
  } finally {
    if (savedFinalSearchController === controller) {
      savedFinalSearchController = null;
      cancelButton.disabled = true;
    }
  }
}

function renderVendorModelHistory() {
  const current = state.vendorModelHistory;
  const host = $("#vendorModelHistoryTable");
  const previous = $("#vendorModelHistoryPreviousButton");
  const next = $("#vendorModelHistoryNextButton");
  $("#exportVendorModelHistoryButton").disabled = !current.data || current.loading;
  if (!current.data) {
    host.innerHTML = '<p class="empty">Постройте историю, чтобы просмотреть агрегаты по сохранённым снимкам объединения и импортированным наблюдениям.</p>';
    previous.disabled = true;
    next.disabled = true;
    $("#deleteImportedHistoryLoadsButton").hidden = true;
    $("#deleteImportedHistoryLoadsButton").disabled = true;
    return;
  }
  const result = selectVendorModelHistoryPage(current.data, current);
  const columns = current.kind === "loads"
    ? [["source", "Источник / файл"], ["records", "Устройств / записей"], ["newVendorsAdded", "Новых производителей"], ["newModelsAdded", "Новых моделей"], ["enrichedFromHistory", "Обогащено из истории"], ["vendors", "Производители"], ["models", "Модели"], ["lastSeen", "Последняя запись"], ["actions", "Действие"]]
    : current.kind === "models"
    ? [["prefix", "MAC5"], ["model", "Модель"], ["occurrences", "Наблюдений"], ["snapshots", "снимок объединения"], ["importedObservations", "Импортировано"], ["sources", "Источники"], ["firstSeen", "Первое появление"], ["lastSeen", "Последнее появление"]]
    : [["oui", "OUI"], ["vendor", "Производитель"], ["occurrences", "Наблюдений"], ["snapshots", "снимок объединения"], ["importedObservations", "Импортировано"], ["sources", "Источники"], ["firstSeen", "Первое появление"], ["lastSeen", "Последнее появление"]];
  const formatDate = (value) => {
    const date = new Date(value || "");
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ru-RU");
  };
  const renderCell = (row, key) => {
    if (key === "actions") {
      if (!row.importedLoadId) return "<td>—</td>";
      return `<td><button class="button danger" type="button" data-delete-imported-history-load="${escapeHtml(row.importedLoadId)}" ${current.loading ? "disabled" : ""}>Удалить</button></td>`;
    }
    const value = ["firstSeen", "lastSeen"].includes(key) ? formatDate(row[key])
      : Array.isArray(row[key]) ? row[key].join("; ")
        : Number.isFinite(row[key]) ? Number(row[key]).toLocaleString("ru-RU") : row[key];
    return `<td>${escapeHtml(value)}</td>`;
  };
  host.innerHTML = result.rows.length
    ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr>${columns.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${result.rows.map((row) => `<tr>${columns.map(([key]) => renderCell(row, key)).join("")}</tr>`).join("")}</tbody></table></div>`
    : '<p class="empty">По выбранным условиям записей нет.</p>';
  const stats = current.data.statistics;
  $("#vendorModelHistoryStatus").textContent = `${stats.totalSnapshots.toLocaleString("ru-RU")} снимок объединения · ${Number(stats.importedObservations || 0).toLocaleString("ru-RU")} импортированных наблюдений · ${Number(stats.importedLoads || 0).toLocaleString("ru-RU")} импортированных загрузок · ${Number(stats.mappingRules || 0).toLocaleString("ru-RU")} правил · ${stats.loadRecords.toLocaleString("ru-RU")} источников загрузок · ${stats.ouiVendorRecords.toLocaleString("ru-RU")} OUI/производитель · ${stats.mac5ModelRecords.toLocaleString("ru-RU")} MAC5/модель · найдено ${result.total.toLocaleString("ru-RU")} · страница ${result.page} из ${result.pageCount}`;
  previous.disabled = !result.hasPrevious || current.loading;
  next.disabled = !result.hasNext || current.loading;
  $("#deleteImportedHistoryLoadsButton").hidden = current.kind !== "loads";
  $("#deleteImportedHistoryLoadsButton").disabled = !Number(stats.importedLoads) || current.loading;
}

async function deleteImportedHistoryLoad(id) {
  const current = state.vendorModelHistory;
  const load = current.data?.loads?.find((item) => item.importedLoadId === id);
  if (!load || !globalThis.confirm(`Удалить импортированную загрузку «${load.source}» из истории? снимок объединения и события History не затрагиваются.`)) return;
  const deleted = await database.deleteLegacyObservations([id]);
  if (!deleted) throw new Error("Запись импорта уже отсутствует в локальной базе");
  await rebuildVendorModelHistory();
  $("#vendorModelHistoryStatus").textContent += ` · удалено загрузок: ${deleted.toLocaleString("ru-RU")}`;
}

async function deleteImportedHistoryLoads() {
  const count = Number(state.vendorModelHistory.data?.statistics?.importedLoads || 0);
  if (!count || !globalThis.confirm(`Удалить все ${count.toLocaleString("ru-RU")} импортированные записи истории загрузок? снимок объединения, Inventory и события History не затрагиваются.`)) return;
  const status = $("#vendorModelHistoryStatus");
  const button = $("#deleteImportedHistoryLoadsButton");
  button.disabled = true;
  status.textContent = `Удаление импортированной истории · ${count.toLocaleString("ru-RU")} записей…`;
  try {
    const deleted = await database.deleteLegacyObservationsByFilters({ kind: "history_loads" });
    await rebuildVendorModelHistory();
    status.textContent += ` · удалено загрузок: ${deleted.toLocaleString("ru-RU")}`;
  } catch (error) {
    status.textContent = "Не удалось очистить импортированную историю.";
    button.disabled = false;
    throw error;
  }
}

async function rebuildVendorModelHistory() {
  const current = state.vendorModelHistory;
  if (current.loading) return;
  current.loading = true;
  $("#rebuildVendorModelHistoryButton").disabled = true;
  $("#vendorModelHistoryStatus").textContent = `Обработка снимок объединения: 0 из ${state.snapshotMetadata.length}…`;
  renderVendorModelHistory();
  let accumulator = null;
  try {
    accumulator = new VendorModelHistoryAccumulator();
    let processed = 0;
    for (const snapshot of state.snapshotMetadata) {
      accumulator.beginSnapshot(snapshot);
      await database.forEachSnapshotChunk(snapshot.id, (devices) => {
        for (const device of devices) accumulator.addDevice(device);
      });
      accumulator.endSnapshot();
      processed += 1;
      $("#vendorModelHistoryStatus").textContent = `Обработано снимок объединения: ${processed} из ${state.snapshotMetadata.length}…`;
    }
    let importedRows = 0;
    for (const kind of ["vendor_model_history", "mac_history", "resolved_device_history"]) {
      let importedCursor = null;
      let importedPage;
      do {
        importedPage = await database.legacyObservationPage({ kind, cursor: importedCursor, limit: 250 });
        for (const observation of importedPage.rows) accumulator.addObservation(observation);
        importedRows += importedPage.rows.length;
        importedCursor = importedPage.nextCursor;
        if (importedPage.hasMore) $("#vendorModelHistoryStatus").textContent = `Обработано импортированных наблюдений (${kind}): ${importedRows.toLocaleString("ru-RU")}…`;
      } while (importedPage.hasMore);
    }
    let loadCursor = null;
    let loadPage;
    let importedLoads = 0;
    do {
      loadPage = await database.legacyObservationPage({ kind: "history_loads", cursor: loadCursor, limit: 250 });
      for (const observation of loadPage.rows) accumulator.addObservation(observation);
      importedLoads += loadPage.rows.length;
      loadCursor = loadPage.nextCursor;
      if (loadPage.hasMore) $("#vendorModelHistoryStatus").textContent = `Обработано импортированных загрузок: ${importedLoads.toLocaleString("ru-RU")}…`;
    } while (loadPage.hasMore);
    let ouiCursor = "";
    let ouiPage;
    do {
      ouiPage = await database.ouiPage({ afterPrefix: ouiCursor, limit: 250 });
      for (const rule of ouiPage.rows) accumulator.addMappingRule({ kind: "vendor", prefix: rule.prefix, value: rule.vendor, source: rule.source, occurrences: rule.occurrences, firstSeen: rule.firstSeen, lastSeen: rule.lastSeen, updatedAt: rule.updatedAt });
      ouiCursor = ouiPage.nextCursor || "";
      if (ouiPage.hasMore) $("#vendorModelHistoryStatus").textContent = `Обработано OUI-правил: ${accumulator.totalMappingRules.toLocaleString("ru-RU")}…`;
    } while (ouiPage.hasMore);
    let modelCursor = "";
    let modelPage;
    do {
      modelPage = await database.mac5ModelPage({ afterPrefix: modelCursor, limit: 250 });
      for (const rule of modelPage.rows) accumulator.addMappingRule({ kind: "model", prefix: rule.prefix, value: rule.model, source: rule.source, occurrences: rule.occurrences, firstSeen: rule.firstSeen, lastSeen: rule.lastSeen, updatedAt: rule.updatedAt });
      modelCursor = modelPage.nextCursor || "";
      if (modelPage.hasMore) $("#vendorModelHistoryStatus").textContent = `Обработано OUI/MAC правил: ${accumulator.totalMappingRules.toLocaleString("ru-RU")}…`;
    } while (modelPage.hasMore);
    current.data = accumulator.result({ consume: true });
    accumulator.clear();
    accumulator = null;
    current.page = 1;
    renderVendorModelHistory();
  } catch (error) {
    showError(error);
    $("#vendorModelHistoryStatus").textContent = `Не удалось построить историю: ${error.message || error}`;
  } finally {
    accumulator?.clear();
    current.loading = false;
    $("#rebuildVendorModelHistoryButton").disabled = false;
    renderVendorModelHistory();
  }
}

async function learnVendorModelRules() {
  const button = $("#learnVendorModelButton");
  if (button.disabled) return;
  const snapshots = state.snapshotMetadata;
  const learner = createVendorModelRuleLearner({
    minimumCount: Number($("#vendorModelLearnMinCount").value) || 2,
    sourceFilter: $("#vendorModelLearnSource").value,
  });
  button.disabled = true;
  $("#vendorModelLearnStatus").textContent = `Чтение ${snapshots.length} снимок объединения из IndexedDB…`;
  try {
    let processed = 0;
    for (const snapshot of snapshots) {
      await database.forEachSnapshotChunk(snapshot.id, (devices) => {
        for (const device of devices) learner.add(device, snapshot);
      });
      processed += 1;
      $("#vendorModelLearnStatus").textContent = `Обработано снимок объединения: ${processed} из ${snapshots.length}…`;
    }
    const suggestions = learner.result();
    const saved = await database.saveLearnedVendorModelRules(suggestions);
    const applied = state.activeSnapshot
      ? await database.applyVendorModelRulesToActiveSnapshot()
      : { vendorsFilled: 0, modelsFilled: 0 };
    if (applied.vendorsFilled || applied.modelsFilled) {
      state.vendorModelHistory.data = null;
      await refreshDatabaseState();
    } else {
      await synchronizeDataDirectoryArchive();
    }
    $("#vendorModelLearnStatus").textContent = `Проверено устройств: ${suggestions.scannedDevices.toLocaleString("ru-RU")} · найдено правил: производителей ${suggestions.vendors.length}, моделей ${suggestions.models.length} · добавлено: производителей ${saved.vendors}, моделей ${saved.models} · активный снимок объединения дополнен: производителей ${applied.vendorsFilled}, моделей ${applied.modelsFilled}.`;
    state.mac5Rules.cursor = null;
    state.mac5Rules.previous = [];
    await renderMac5RuleList();
  } catch (error) {
    $("#vendorModelLearnStatus").textContent = `Не удалось обучить правила: ${error.message || error}`;
    showError(error);
  } finally {
    button.disabled = false;
  }
}

function exportVendorModelHistory() {
  const current = state.vendorModelHistory;
  if (!current.data) return;
  const columns = current.kind === "loads"
    ? [["source", "Источник / файл"], ["records", "Устройств / записей"], ["newVendorsAdded", "Новых производителей"], ["newModelsAdded", "Новых моделей"], ["enrichedFromHistory", "Обогащено из истории"], ["vendors", "Производители"], ["models", "Модели"], ["lastSeen", "Последняя запись"]]
    : current.kind === "models"
    ? [["prefix", "MAC5"], ["model", "Модель"], ["occurrences", "Наблюдений"], ["snapshots", "снимок объединения"], ["importedObservations", "Импортировано"], ["sources", "Источники"], ["firstSeen", "Первое появление"], ["lastSeen", "Последнее появление"]]
    : [["oui", "OUI"], ["vendor", "Производитель"], ["occurrences", "Наблюдений"], ["snapshots", "снимок объединения"], ["importedObservations", "Импортировано"], ["sources", "Источники"], ["firstSeen", "Первое появление"], ["lastSeen", "Последнее появление"]];
  const filename = `vendor-model-history-${current.kind}.csv`;
  const mime = "text/csv;charset=utf-8";
  const stream = readableTextStreamFromIterable(vendorModelHistoryCsvChunks(current.data, { kind: current.kind, query: current.query, columns }));
  let pickerPromise;
  if (typeof globalThis.showSaveFilePicker === "function") pickerPromise = globalThis.showSaveFilePicker({
    suggestedName: filename,
    types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
  });
  if (pickerPromise) {
    (async () => {
      const handle = await pickerPromise;
      await writeReadableStreamToWritable(stream, await handle.createWritable());
    })().catch((error) => { if (error?.name !== "AbortError") showError(error); });
    return;
  }
  new globalThis.Response(stream, { headers: { "Content-Type": mime } }).blob()
    .then((blob) => download(filename, blob, mime))
    .catch(showError);
}

async function renderMac5RuleList() {
  const current = state.mac5Rules;
  const requestId = ++current.requestId;
  const page = await database.mac5ModelPage({ afterPrefix: current.cursor, query: current.query, limit: 100 });
  if (requestId !== current.requestId) return;
  current.page = page;
  const container = $("#mac5ModelRules");
  container.innerHTML = page.rows.length
    ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>Префикс MAC</th><th>Модель</th><th>Наблюдений</th><th>Источник</th><th>Действие</th></tr></thead><tbody>${page.rows.map((rule) => `<tr><td>${escapeHtml(rule.prefix)}</td><td>${escapeHtml(rule.model)}</td><td>${rule.observations == null ? "—" : Number(rule.observations).toLocaleString("ru-RU")}</td><td>${escapeHtml(rule.source || "Пользовательское правило")}</td><td><button type="button" class="button secondary" data-delete-mac5="${escapeHtml(rule.prefix)}">Удалить</button></td></tr>`).join("")}</tbody></table></div>`
    : `<p class="empty">${current.query ? "Правила по этому запросу не найдены." : "Пользовательские правила не добавлены. Встроенные правила применяются автоматически."}</p>`;
  $("#mac5ModelRuleStatus").textContent = page.rows.length
    ? `Показано ${page.rows.length} правил${page.hasMore ? "; есть следующая страница" : ""}.`
    : "Нет правил для отображения.";
  $("#mac5ModelRulePrevious").disabled = current.previous.length === 0;
  $("#mac5ModelRuleNext").disabled = !page.hasMore;
  container.querySelectorAll("[data-delete-mac5]").forEach((button) => button.addEventListener("click", async () => {
    try {
      await database.deleteMac5Model(button.dataset.deleteMac5);
      await synchronizeDataDirectoryArchive();
      current.cursor = null;
      current.previous = [];
      await renderMac5RuleList();
    } catch (error) { showError(error); }
  }));
}

async function openModelPrefixAnalytics(model) {
  const customRules = await database.mac5ModelsMatchingModel(model);
  const snapshot = state.analytics?.current?.id ? state.analytics.current : state.activeSnapshot;
  const collector = createModelPrefixAnalyticsCollector(model, customRules);
  if (snapshot?.id) await database.forEachSnapshotChunk(snapshot.id, (chunk) => collector.accept(chunk));
  const result = collector.finish();
  const savedFinals = (async function* savedFinalSnapshotPages() {
    let afterId = "";
    while (true) {
      const page = await database.snapshotMetadataPage({ afterId, limit: 500, includeDiagnostics: false });
      for (const item of page.rows) {
        if (isFinalSnapshot(item) && !String(item.id).startsWith("legacy-sqlite-")) yield item;
      }
      if (!page.hasMore) return;
      if (!page.nextCursor || page.nextCursor === afterId) throw new Error("Постраничное чтение снимок объединения для MAC5 не продвинуло курсор");
      afterId = page.nextCursor;
    }
  }());
  const occurrences = result.prefixes.length
    ? await countMac5Occurrences(
      result.prefixes,
      savedFinals,
      (id, visit) => database.forEachSnapshotChunk(id, visit),
      (cursor) => database.legacyObservationPage({ kind: "mac_history", cursor, limit: 500 }),
    )
    : new Map();
  result.prefixes = result.prefixes.map((item) => ({ ...item, occurrences: occurrences.get(item.prefix) || 0 }));
  state.modelPrefixAnalytics = result;
  showDialog($("#detailsDialog"), `Префиксы MAC для модели ${result.model}`, modelPrefixAnalyticsContent(result));
}

async function exportModelPrefixAnalyticsXlsx() {
  const result = state.modelPrefixAnalytics;
  if (!result) throw new Error("Сначала откройте префиксы модели");
  const stream = createXlsxWorkbookStream(modelPrefixAnalyticsXlsxSheets(result));
  const safeModel = String(result.model || "model").replace(/[^\p{L}\p{N}-]+/gu, "_").slice(0, 80) || "model";
  await downloadReadableStream(
    `model-prefixes-${safeModel}.xlsx`,
    stream,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Префиксы модели Excel",
  );
}

async function resetFiles() {
  await database.deleteWorkspaceSourceFileHandles();
  state.sourceTables = { main: null, smartroom: null, ddio: null };
  state.sourceFiles = { main: null, smartroom: null, ddio: null };
  state.mappings = { main: {}, smartroom: {}, ddio: {} };
  state.workspaceSourceHandles = { main: null, smartroom: null, ddio: null };
  for (const role of ["main", "smartroom", "ddio"]) {
    $(`#${role}FileInput`).value = "";
    $(`#${role}FileStatus`).textContent = "Не выбран";
    renderWorkspaceSourceHandleStatus(role, "Сохранённый доступ к исходному файлу удалён.");
    renderMapping(role);
  }
}

async function runSystemDiagnostics() {
  const button = $("#runDiagnosticsButton");
  const status = $("#diagnosticsStatus");
  const results = $("#diagnosticsResults");
  button.disabled = true;
  results.replaceChildren();
  status.textContent = "Проверка локального хранилища…";
  try {
    const report = await runBrowserDiagnostics({
      database,
      directoryPermission: state.dataDirectoryPermission,
      onProgress: ({ completed, total, snapshot }) => {
        status.textContent = `Проверено снимков: ${completed}/${total} · ${snapshot}`;
      },
    });
    const checks = [...report.checks];
    if (optionalHostDatabaseExportHref(globalThis.location)) {
      try {
        const hostReport = await loadOptionalHostDiagnostics({ locationLike: globalThis.location });
        if (hostReport) checks.push(...hostReport.checks);
      } catch (error) {
        checks.push({ id: "optional-host", title: "Optional host", status: "warning", detail: error.message });
      }
    }
    const passed = checks.filter((item) => item.status === "ok").length;
    const warnings = checks.filter((item) => item.status === "warning").length;
    const errors = checks.filter((item) => item.status === "error").length;
    status.textContent = `Проверка завершена · исправно: ${passed} · предупреждения: ${warnings} · ошибки: ${errors}`;
    results.innerHTML = checks.map((item) => `<li class="diagnostic-${escapeHtml(item.status)}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail)}</span></li>`).join("");
  } catch (error) {
    status.textContent = `Диагностика не завершилась: ${error.message}`;
    results.replaceChildren();
  } finally {
    button.disabled = false;
  }
}

function currentTheme() {
  return document.body.classList.contains("dark") ? "dark" : "light";
}

function applyTheme(theme) {
  const selected = isThemeChoice(theme) ? theme : "light";
  document.body.classList.toggle("dark", selected === "dark");
  $("#themeButton").setAttribute("aria-label", `Текущая тема: ${selected === "dark" ? "тёмная" : "светлая"}. Выбрать тему`);
  $("#themeButton").title = `Текущая тема: ${selected === "dark" ? "тёмная" : "светлая"}`;
  $("meta[name='theme-color']").content = selected === "dark" ? "#111827" : "#0b7285";
  $$("[data-theme-choice]").forEach((button) => {
    const active = button.dataset.themeChoice === selected;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (state.analytics?.detailsReady) drawDashboardStatusCharts(state.analytics);
}

function openThemeDialog() {
  applyTheme(currentTheme());
  $("#themeDialogStatus").textContent = "Выбранная тема действует сразу и сохраняется в этом браузере.";
  $("#themeDialog").showModal();
  $("#themeDialog").querySelector(`[data-theme-choice="${currentTheme()}"]`)?.focus();
}

async function selectTheme(theme) {
  if (!isThemeChoice(theme)) return;
  applyTheme(theme);
  $("#themeDialogStatus").textContent = `Применена ${theme === "dark" ? "тёмная" : "светлая"} тема.`;
  try { globalThis.localStorage?.setItem("mac-analyzer-theme", theme); } catch { /* IndexedDB remains the persistent source. */ }
  await database.setSetting("theme", theme);
  await synchronizeDataDirectoryArchive();
}

function selectDashboardSettingsTab(index, focus = false) {
  const tabs = $$("#analyticsDashboardSettingsDialog [role='tab']");
  const safeIndex = Math.max(0, Math.min(tabs.length - 1, index));
  tabs.forEach((tab, tabIndex) => {
    const selected = tabIndex === safeIndex;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute("aria-controls"));
    panel.hidden = !selected;
  });
  if (focus) tabs[safeIndex]?.focus();
}

async function exportAnalyticsDashboardPng() {
  const model = buildAnalyticsDashboardExportModel(state.analytics, state.analyticsDashboardSettings);
  const { kpis, charts, distinctValues } = model;
  const canvas = document.createElement("canvas");
  canvas.width = model.width;
  canvas.height = model.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Браузер не предоставил Canvas 2D для PNG-экспорта");
  const computed = getComputedStyle(document.body);
  const color = (name, fallback) => computed.getPropertyValue(name).trim() || fallback;
  const colors = {
    background: color("--bg", "#f4f7f8"), surface: color("--surface", "#fff"),
    text: color("--text", "#172326"), muted: color("--muted", "#66777b"),
    grid: color("--border", "#d6e0e2"), axis: color("--muted", "#66777b"),
    positive: color("--primary", "#087f8c"), negative: color("--danger", "#c92a2a"),
    blue: color("--primary-dark", "#2667a8"),
  };
  context.fillStyle = colors.background;
  context.fillRect(0, 0, model.width, model.height);
  context.fillStyle = colors.text;
  context.font = "700 31px Segoe UI, sans-serif";
  context.fillText("MAC Analyzer Pro · Dashboard", 80, 60);
  context.fillStyle = colors.muted;
  context.font = "16px Segoe UI, sans-serif";
  const snapshotLabel = state.analytics.current?.name || state.analytics.current?.id || "Текущий набор снимок объединения";
  context.fillText(`Снимок: ${snapshotLabel} · Экспорт ${new Date().toLocaleString("ru-RU")}`, 80, 92, 1840);
  const cardGap = 12;
  const cardWidth = (1840 - cardGap * 5) / 6;
  kpis.forEach((kpi, index) => {
    const x = 80 + index * (cardWidth + cardGap);
    context.fillStyle = colors.surface;
    context.fillRect(x, 120, cardWidth, 142);
    context.strokeStyle = colors.grid;
    context.strokeRect(x, 120, cardWidth, 142);
    context.fillStyle = colors.muted;
    context.font = "14px Segoe UI, sans-serif";
    context.fillText(kpi.label, x + 14, 151, cardWidth - 28);
    context.fillStyle = colors.text;
    context.font = "700 33px Segoe UI, sans-serif";
    context.fillText(formatDashboardExportKpiValue(kpi.value), x + 14, 211, cardWidth - 28);
  });
  const chartRows = Math.ceil(charts.length / 2);
  const chartGap = 35;
  if (distinctValues.length) {
    const columnWidth = 1840 / distinctValues.length;
    for (const [index, { label, value }] of distinctValues.entries()) {
      const x = 80 + columnWidth * index;
      context.fillStyle = colors.muted;
      context.font = "14px Segoe UI, sans-serif";
      context.fillText(label, x + 12, 290, columnWidth - 24);
      context.fillStyle = colors.text;
      context.font = "700 20px Segoe UI, sans-serif";
      context.fillText(formatDashboardExportKpiValue(value), x + 12, 317, columnWidth - 24);
    }
  }
  const chartTop = distinctValues.length ? 343 : 300;
  const chartBottom = 40;
  const chartHeight = Math.min(405, (model.height - chartTop - chartBottom - chartGap * Math.max(0, chartRows - 1)) / Math.max(1, chartRows));
  charts.forEach((chart, index) => {
    const x = index % 2 === 0 ? 80 : 1020;
    const y = chartTop + Math.floor(index / 2) * (chartHeight + chartGap);
    const width = 900;
    const height = chartHeight;
    context.fillStyle = colors.surface;
    context.fillRect(x, y, width, height);
    context.strokeStyle = colors.grid;
    context.strokeRect(x, y, width, height);
    drawDashboardExportChart(context, chart, x, y, width, height, colors);
  });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Не удалось создать PNG Dashboard");
  download(`analytics-dashboard-${new Date().toISOString().slice(0, 10)}.png`, blob, "image/png");
}

async function exportAnalyticsDashboardXlsx() {
  const button = $("#exportAnalyticsXlsxButton");
  button.disabled = true;
  const originalLabel = button.textContent;
  button.textContent = "Формирование XLSX…";
  try {
  const filename = `analytics-dashboard-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const summarySheets = analyticsSummaryXlsxSheets(state.analytics, (queryId, metric, options) => database.analyticsAggregateRankedPage(queryId, metric, options));
  const sheets = [...summarySheets, ...analyticsDashboardXlsxSheets(state.analytics, state.analyticsDashboardSettings)];
  const stream = createXlsxWorkbookStream(sheets);
  await downloadReadableStream(
    filename,
    stream,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Аналитика Excel",
  );
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

async function exportAnalyticsDashboardHtml() {
  const createdAt = new Date();
  const filename = `analytics-dashboard-${createdAt.toISOString().slice(0, 10)}.html`;
  const mime = "text/html;charset=utf-8";
  const chunks = analyticsDashboardHtmlChunks(state.analytics, createdAt, state.analyticsDashboardSettings);
  await downloadReadableStream(filename, readableTextStreamFromIterable(chunks), mime, "Dashboard HTML");
}

function exportActiveFinal(format) {
  const snapshot = state.activeSnapshot;
  if (!snapshot) return Promise.reject(new Error("Нет активного снимка объединения"));
  const definitions = {
    csv: { filename: "final.csv", description: "CSV", extension: ".csv", mime: "text/csv;charset=utf-8", operation: "export_csv", stream: writeSnapshotCsv },
    xlsx: { filename: "final.xlsx", description: "Excel", extension: ".xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", operation: "export_xlsx" },
    txt: { filename: "final.txt", description: "TXT", extension: ".txt", mime: "text/plain;charset=utf-8", operation: "export_txt", stream: writeSnapshotText },
    json: { filename: "final.json", description: "JSON", extension: ".json", mime: "application/json", operation: "export_json", stream: writeSnapshotJson },
    yaml: { filename: "final.yaml", description: "YAML", extension: ".yaml", mime: "application/yaml;charset=utf-8", operation: "export_yaml", stream: writeSnapshotYaml },
    html: { filename: "final.html", description: "HTML", extension: ".html", mime: "text/html;charset=utf-8", operation: "export_html", stream: writeSnapshotHtml },
  };
  const definition = definitions[format];
  if (!definition) return Promise.reject(new Error(`Неизвестный формат экспорта: ${format}`));
  const startedAt = performance.now();
  const visitChunks = (id, visit) => database.forEachSnapshotChunk(id, visit);
  const columns = format === "xlsx"
    ? inventoryOutputColumns()
    : format === "csv" || format === "txt" || format === "html"
      ? TABLE_COLUMNS.map(([key, label]) => ({ key, label }))
      : null;
  const handleRequest = requestReadableStreamFileHandle({
    suggestedName: definition.filename,
    description: definition.description,
    mimeType: definition.mime.split(";")[0],
    extension: definition.extension,
  });
  return (async () => {
    const { fileHandle, cancelled } = await resolveSaveHandle(handleRequest);
    if (cancelled) return;
    if (format === "xlsx") {
      const sheets = createSnapshotXlsxSheets(database, snapshot, columns);
      await downloadReadableStream(definition.filename, createXlsxWorkbookStream(sheets), definition.mime, definition.description, fileHandle);
    } else {
      const saved = await downloadTextWriterExport(definition.filename, definition.mime, definition.description,
        (writable) => columns
          ? definition.stream(snapshot, visitChunks, columns, writable)
          : definition.stream(snapshot, visitChunks, writable),
        { fileHandle, pickerResolved: true });
      if (saved === "cancelled") return;
    }
    recordOperationDuration(definition.operation, performance.now() - startedAt);
  })().catch((error) => { if (error?.name !== "AbortError") throw error; });
}

async function exportTopologyHtml() {
  const analytics = state.analytics;
  if (!analytics?.dataset || !analytics.current?.id) throw new Error("Сначала рассчитайте аналитику");
  return downloadTextWriterExport("topology.html", "text/html;charset=utf-8", "HTML", (writable) =>
    writeTopologyHtml(analytics.current, (id, visit) => database.forEachSnapshotChunk(id, visit), analytics.dataset.topology.summary, writable));
}

async function exportAnalyticsClustersCsv() {
  const dataset = state.analytics?.dataset;
  if (!dataset) throw new Error("Сначала рассчитайте аналитику");
  const clusters = dataset.clusters || {};
  const fields = clusters.fields || ["vendor", "room", "switchIp"];
  return downloadTextWriterExport("clusters.csv", "text/csv;charset=utf-8", "CSV", (writable) =>
    writeClustersCsv(fields, async (visit) => {
      if (!clusters.queryId) {
        const rows = clusters.items || [];
        await visit(rows.map((row) => ({ value: row.id, count: row.count, data: row })));
        return;
      }
      let after = null;
      while (true) {
        const page = await database.analyticsAggregatePage(clusters.queryId, "cluster", { after, limit: 500 });
        await visit(page.rows);
        if (!page.hasMore) break;
        after = page.nextCursor;
      }
    }, writable));
}

async function exportJsonFile(filename, valueOrFactory) {
  try {
    return await downloadTextWriterExport(filename, "application/json;charset=utf-8", "JSON", async (writable) => {
      const value = await (typeof valueOrFactory === "function" ? valueOrFactory() : valueOrFactory);
      await writePrettyJson(value, writable);
    });
  } catch (error) {
    if (error?.name !== "AbortError") throw error;
  }
}

function bindEvents() {
  // Keep error recovery available even if a later UI binding fails during bootstrap.
  bindErrorBannerDismiss($("#errorBanner"));
  $("#openFleetHistoryButton").addEventListener("click", () => showDashboardFleetDialog(state.analytics).catch(showError));
  $("#openMainAbsenceButton").addEventListener("click", () => openMainAbsenceDialog().catch(showError));
  $("#analyticsArchiveFiles").addEventListener("change", (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length) setAnalyticsArchiveFiles(files).catch(showError);
  });
  $("#clearAnalyticsArchiveFiles").addEventListener("click", () => setAnalyticsArchiveFiles([]).catch(showError));
  $("#includeArchivedSnapshotsButton").addEventListener("click", () => (async () => {
    const button = $("#includeArchivedSnapshotsButton");
    const status = $("#archiveAnalyticsStatus");
    button.disabled = true;
    const enabled = !state.showArchivedSnapshots;
    status.textContent = enabled ? "Чтение каталога архивов…" : "Обновление списка снимков…";
    try {
      const applied = await refreshAnalyticsSnapshotScope(enabled, ({ archiveCount, name }) => {
        status.textContent = `Архив ${archiveCount} · ${name}`;
      });
      if (applied && $(".nav-button.active")?.dataset.view === "analytics") await renderAnalytics(false);
    } catch (error) {
      status.textContent = "Не удалось обновить список архивных снимков.";
      throw error;
    } finally { button.disabled = false; }
  })().catch(showError));
  const reportPreviewError = (error) => {
    if (error?.name !== "AbortError") $("#filePreviewStatus").textContent = error?.message || "Не удалось проверить файл.";
  };
  $("#filePreviewInput").addEventListener("change", (event) => prepareFilePreview(event.target.files[0]).catch(reportPreviewError));
  $("#filePreviewSheet").addEventListener("change", (event) => prepareFilePreview(filePreview?.file, event.target.value).catch(reportPreviewError));
  $("#filePreviewRun").addEventListener("click", () => loadFilePreviewPage(true).catch(reportPreviewError));
  $("#filePreviewExportXlsx").addEventListener("click", () => exportFilePreviewXlsx().catch(reportPreviewError));
  $("#filePreviewNext").addEventListener("click", () => loadFilePreviewPage().catch(reportPreviewError));
  $("#filePreviewReset").addEventListener("click", () => { resetFilePreview(); $("#filePreviewInput").value = ""; });
  const macDialog = $("#macHistoryDialog");
  macDialog.querySelector("[data-dialog-close]").addEventListener("click", () => macDialog.close());
  macDialog.addEventListener("close", () => {
    if (macDialog.open) return;
    const queryId = state.dialogMacTimelineQueryId;
    state.dialogMacTimelineQueryId = "";
    if (queryId) database.clearMacTimelineQuery(queryId).catch(() => {});
  });
  document.addEventListener("dblclick", (event) => {
    if (event.target.closest?.("button, a, input, select, textarea, summary")) return;
    const row = event.target.closest?.("#analyticsView [data-device-context-row], #detailsDialog [data-device-context-row]");
    const mac = row ? contextDeviceFromRow(row).mac : "";
    if (normalizeMac(mac)) openMacHistory({ dialogMac: mac }).catch(showError);
  });
  document.addEventListener("click", (event) => {
    const historyButton = event.target.closest?.("[data-open-mac-dialog]");
    if (historyButton) openMacHistory({ dialogMac: historyButton.dataset.openMacDialog }).catch(showError);
    const dataButton = event.target.closest?.("[data-data-section]");
    if (dataButton) document.getElementById(dataButton.dataset.dataSection)?.scrollIntoView({ block: "start" });
  });
  $$(".analytics-chart-details").forEach((section) => section.addEventListener("toggle", () => {
    if (section.open && state.analytics?.detailsReady && section.querySelector(".dashboard-status-charts")) drawDashboardStatusCharts(state.analytics);
  }));
  bindInventoryColumnResizing();
  const optionalHostDatabaseExport = $("#optionalHostDatabaseExportLink");
  const optionalHostDatabaseExportPath = optionalHostDatabaseExportHref(globalThis.location);
  $("#batchWindowsCreationTime").hidden = !optionalHostDatabaseExportPath;
  if (optionalHostDatabaseExport && optionalHostDatabaseExportPath) {
    optionalHostDatabaseExport.href = optionalHostDatabaseExportPath;
    optionalHostDatabaseExport.hidden = false;
    $("#optionalHostWorkspaceBackupButton").hidden = false;
    $("#optionalHostWorkspaceRestoreLabel").hidden = false;
    $("#optionalHostWorkspaceBackupStatus").hidden = false;
    $("#optionalHostWorkspaceBackupNote").hidden = false;
    $("#optionalHostDatabaseSearchPanel").hidden = false;
    $("#optionalHostDatabaseExportNote").hidden = false;
    $("#optionalHostDatabaseRestoreLabel").hidden = false;
    $("#optionalHostDatabaseRestoreNote").hidden = false;
    $("#optionalHostDatabaseMaintenancePanel").hidden = false;
    $("#importOptionalHostOuiButton").hidden = false;
    $("#optionalHostSnapshotUploadButton").hidden = false;
    $("#optionalHostSnapshotUploadNote").hidden = false;
    $("#optionalHostInventoryUploadButton").hidden = false;
    $("#optionalHostInventoryUploadNote").hidden = false;
    $("#loadOptionalHostSnapshotsButton").hidden = false;
    $("#loadOptionalHostMacHistoryButton").hidden = false;
  }
  globalThis.addEventListener("pagehide", handleAppPageHide);
  globalThis.addEventListener("pageshow", handleAppPageShow);
  renderEngineeringMode();
  $("#engineeringModeButton").addEventListener("click", openEngineeringModeDialog);
  $("#engineeringModeDialog").querySelector("[data-engineering-close]").addEventListener("click", () => $("#engineeringModeDialog").close());
  $("#engineeringModeForm").addEventListener("submit", (event) => submitEngineeringLogin(event).catch(showError));
  $("#vendorInferenceThreshold").addEventListener("input", (event) => { $("#vendorInferenceThresholdLabel").textContent = `${event.currentTarget.value}%`; });
  $("#vendorDetectorEnabled").addEventListener("change", (event) => setVendorDetectorControlsEnabled(event.currentTarget.checked));
  $("#saveVendorInferenceSettingsButton").addEventListener("click", () => saveVendorDetectorSettings().catch(showError));
  $("#saveExternalVendorApiSettings").addEventListener("click", () => saveExternalVendorApiSettingsFromForm().catch(showError));
  $("#testExternalVendorApi").addEventListener("click", () => testExternalVendorApiFromForm().catch((error) => {
    $("#externalVendorApiStatus").textContent = error.message;
  }));
  $("#runExternalVendorEnrichment").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await enrichActiveFinalWithExternalVendorApi();
    } catch (error) {
      $("#externalVendorApiStatus").textContent = error.message;
      showError(error);
    } finally {
      button.disabled = false;
    }
  });
  $("#refreshExternalVendorCache").addEventListener("click", () => refreshExternalVendorCacheStatus());
  $("#clearExternalVendorCache").addEventListener("click", () => clearExternalVendorApiCache().catch(showError));
  $("#saveHistoryEnrichmentSettingsButton").addEventListener("click", () => saveHistoryEnrichmentSettings().catch(showError));
  $("#saveIpEnrichmentSettingsButton").addEventListener("click", () => saveIpEnrichmentSettings().catch(showError));
  $("#analyticsSettingsButton").addEventListener("click", () => {
    selectDashboardSettingsTab(0);
    $("#analyticsDashboardSettingsDialog").showModal();
  });
  const dashboardSettingsTabs = $$("#analyticsDashboardSettingsDialog [role='tab']");
  dashboardSettingsTabs.forEach((tab, index) => tab.addEventListener("click", () => selectDashboardSettingsTab(index)));
  $("#analyticsDashboardSettingsDialog [role='tablist']").addEventListener("keydown", (event) => {
    const currentIndex = dashboardSettingsTabs.indexOf(event.target.closest("[role='tab']"));
    if (currentIndex < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? dashboardSettingsTabs.length - 1
      : (currentIndex + (event.key === "ArrowRight" ? 1 : dashboardSettingsTabs.length - 1)) % dashboardSettingsTabs.length;
    selectDashboardSettingsTab(nextIndex, true);
  });
  $("#analyticsDashboardSettingsDialog").querySelector("[data-dashboard-settings-close]").addEventListener("click", () => $("#analyticsDashboardSettingsDialog").close());
  $("#analyticsDashboardSettingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    saveAnalyticsDashboardSettings({
      autoRefresh: $("#analyticsAutoRefreshEnabled").checked,
      refreshIntervalSeconds: $("#analyticsRefreshIntervalSeconds").value,
      comparisonMode: state.analyticsDashboardSettings.comparisonMode,
      comparisonDateFrom: state.analyticsDashboardSettings.comparisonDateFrom,
      comparisonDateTo: state.analyticsDashboardSettings.comparisonDateTo,
      filters: state.analyticsDashboardSettings.filters,
      widgets: Object.fromEntries($$("[data-dashboard-widget-setting]").map((input) => [input.dataset.dashboardWidgetSetting, input.checked])),
    }).then(() => $("#analyticsDashboardSettingsDialog").close()).catch(showError);
  });
  $("#resetAnalyticsDashboardSettingsButton").addEventListener("click", () => saveAnalyticsDashboardSettings(DEFAULT_ANALYTICS_DASHBOARD_SETTINGS).catch(showError));
  document.addEventListener("click", (event) => {
    guardEngineeringClick(event, {
      expireSession: expireEngineeringSessionIfNeeded,
      isEngineerActive,
      canAccessView,
    });
  }, true);
  for (const eventName of ["change", "input", "submit"]) {
    document.addEventListener(eventName, (event) => {
      expireEngineeringSessionIfNeeded();
      if (isEngineerActive()) return;
      if (isEngineeringOnlyInputTarget(event.target)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (isRestrictedEngineeringViewTarget(event.target, canAccessView)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }
  document.addEventListener("visibilitychange", () => {
    expireEngineeringSessionIfNeeded();
    if (document.visibilityState === "visible") {
      requestFinalAutoSaveIfDue();
      refreshSharedDataDirectory().catch(showError);
    }
  });
  globalThis.addEventListener("focus", () => {
    expireEngineeringSessionIfNeeded();
    refreshSharedDataDirectory().catch(showError);
  });
  state.sharedFolderTimer = globalThis.setInterval(() => refreshSharedDataDirectory().catch(showError), SHARED_FOLDER_POLL_MS);
  document.addEventListener("keydown", handleGlobalShortcut);
  document.addEventListener("contextmenu", (event) => {
    const row = event.target.closest("[data-device-context-row]");
    if (!row || row.closest("#deviceTable")) return;
    event.preventDefault();
    selectContextTableRow(row);
    const device = contextDeviceFromRow(row);
    const deviceId = device.id || device.mac || device.deviceId || device.serial || device.hostname || "table-device";
    showDeviceContextMenu(deviceId, event.clientX, event.clientY, { device, row });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "F10" || !event.shiftKey) return;
    const row = event.target.closest?.("[data-device-context-row]");
    if (!row || row.closest("#deviceTable")) return;
    event.preventDefault();
    selectContextTableRow(row);
    const device = contextDeviceFromRow(row);
    const deviceId = device.id || device.mac || device.deviceId || device.serial || device.hostname || "table-device";
    showDeviceContextMenu(deviceId, row.getBoundingClientRect().left, row.getBoundingClientRect().bottom, { device, row });
  });
  document.addEventListener("click", (event) => {
    const row = event.target.closest?.("[data-device-context-row]");
    if (row && !row.closest("#deviceTable")) selectContextTableRow(row);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest?.("[data-device-context-row]");
    if (!row || row.closest("#deviceTable") || (event.target !== row && event.target.closest("a, button, input, select, textarea"))) return;
    event.preventDefault();
    selectContextTableRow(row);
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-comparison-more]");
    if (button) loadMoreComparison(button);
    const diagnosticPage = event.target.closest("[data-comparison-diagnostic-page]");
    if (diagnosticPage && state.analytics) {
      const analytics = state.analytics;
      const offset = Number(diagnosticPage.dataset.comparisonDiagnosticPage) || 0;
      loadIdentityDiagnosticsMarkup(analytics, offset).then((markup) => {
        const section = diagnosticPage.closest("[data-comparison-diagnostics]");
        if (markup && section && state.analytics === analytics) section.outerHTML = markup;
      }).catch(showError);
    }
    const switchIpChangePage = event.target.closest("[data-switch-ip-change-offset]");
    if (switchIpChangePage && !switchIpChangePage.disabled) {
      const host = switchIpChangePage.closest("[data-switch-ip-change-container]");
      if (host) loadSwitchIpChangeReportPage(host, Number(switchIpChangePage.dataset.switchIpChangeOffset) || 0).catch(showError);
    }
    const modifiedPage = event.target.closest("[data-analytics-modified-page]");
    if (modifiedPage && state.analytics) showAnalyticsModificationPage(
      state.analytics,
      Number(modifiedPage.dataset.analyticsModifiedPage) || 0,
      modifiedPage.dataset.modifiedCodec === "true",
      false,
    ).catch(showError);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest("#deviceContextMenu")) hideDeviceContextMenu();
  });
  $("#deviceContextMenu").addEventListener("click", (event) => {
    const action = event.target.closest("[data-device-action]");
    if (action) runDeviceContextAction(action.dataset.deviceAction, $("#deviceContextMenu").dataset.deviceId).catch(showError);
  });
  $("#deviceContextMenu").addEventListener("keydown", (event) => {
    const items = [...$("#deviceContextMenu").querySelectorAll("[role=menuitem]")];
    const index = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
    }
  });
  $("#clearDeviceSelectionButton").addEventListener("click", () => {
    clearDeviceSelection();
    renderDeviceTable().catch(showError);
  });
  $$(".nav-button").forEach((button) => button.addEventListener("click", () => activateView(button.dataset.view)));
  $("#themeButton").addEventListener("click", openThemeDialog);
  $("#themeDialog").querySelector("[data-theme-close]").addEventListener("click", () => $("#themeDialog").close());
  $("#themeDialog").querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.addEventListener("click", () => selectTheme(button.dataset.themeChoice).catch(showError));
  });
  $("#runDiagnosticsButton").addEventListener("click", () => runSystemDiagnostics());
  $("#refreshPerformanceMetricsButton").addEventListener("click", () => renderPerformanceMetrics().catch(showError));
  $("#refreshLegacyDailyStatisticsButton").addEventListener("click", () => renderImportedDailyStatistics().catch(showError));
  $("#refreshApplicationLogButton").addEventListener("click", () => renderApplicationLog().catch(showError));
  $("#chooseDataDirectoryButton").addEventListener("click", () => chooseDataDirectory().catch(showError));
  $("#chooseSharedDataDirectoryButton").addEventListener("click", () => chooseDataDirectory("reader").catch(showError));
  $("#refreshSharedDataDirectoryButton").addEventListener("click", () => refreshSharedDataDirectory({ manual: true }).catch(showError));
  $("#disconnectDataDirectoryButton").addEventListener("click", () => disconnectDataDirectory().catch(showError));
  $("#dataDirectoryButton").addEventListener("click", () => reauthorizeDataDirectory().catch(showError));
  const inventoryColumnDialog = $("#inventoryColumnManagerDialog");
  const inventoryColumnToggle = $("#toggleInventoryColumnManager");
  inventoryColumnDialog.addEventListener("close", () => inventoryColumnToggle.setAttribute("aria-expanded", "false"));
  inventoryColumnToggle.addEventListener("click", () => {
    if (inventoryColumnDialog.open) inventoryColumnDialog.close();
    else openInventoryColumnManagerDialog(inventoryColumnDialog, $("#inventoryCustomColumnLabel"), inventoryColumnToggle);
  });
  inventoryColumnDialog.querySelector("[data-inventory-columns-close]").addEventListener("click", () => inventoryColumnDialog.close());
  $("#inventoryColumnSettings").addEventListener("change", (event) => {
    const { columnVisible, columnLabel, columnWidth } = event.target.dataset;
    const key = columnVisible || columnLabel || columnWidth;
    if (!key) return;
    const patch = columnVisible ? { visible: event.target.checked }
      : columnLabel ? { label: event.target.value }
        : { width: event.target.value };
    saveInventoryColumnConfig(updateInventoryColumn(state.inventoryColumnConfig, key, patch)).catch(showError);
  });
  $("#inventoryColumnSettings").addEventListener("click", (event) => {
    const removeButton = event.target.closest("[data-column-remove]");
    if (removeButton) {
      saveInventoryColumnConfig(removeCustomInventoryColumn(state.inventoryColumnConfig, removeButton.dataset.columnRemove)).then(() => {
        $("#inventoryColumnStatus").textContent = "Пользовательский столбец удалён. Сохранённые значения в данных устройства остаются без изменений.";
      }).catch(showError);
      return;
    }
    const button = event.target.closest("[data-column-move]");
    if (!button || button.disabled) return;
    saveInventoryColumnConfig(moveInventoryColumn(state.inventoryColumnConfig, button.dataset.columnMove, Number(button.dataset.direction))).catch(showError);
  });
  $("#inventoryCustomColumnForm").addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const config = addCustomInventoryColumn(state.inventoryColumnConfig, $("#inventoryCustomColumnLabel").value);
      saveInventoryColumnConfig(config).then(() => {
        $("#inventoryCustomColumnLabel").value = "";
        $("#inventoryColumnStatus").textContent = "Добавлено пользовательское поле. Значения редактируются в ячейках таблицы.";
      }).catch(showError);
    } catch (error) { showError(error); }
  });
  $("#optimizeInventoryColumnsButton").addEventListener("click", () => optimizeInventoryColumns().catch(showError));
  $("#resetInventoryColumnsButton").addEventListener("click", () => resetInventoryColumnConfig().catch(showError));
  let searchTimer = 0;
  $("#searchSavedFinalsButton").addEventListener("click", () => runSavedFinalSearch().catch(showError));
  $("#cancelSavedFinalSearchButton").addEventListener("click", () => savedFinalSearchController?.abort());
  $("#savedFinalSearchResults").addEventListener("click", (event) => {
    const button = event.target.closest("[data-saved-final-snapshot]");
    if (!button) return;
    const page = Math.floor(Number(button.dataset.savedFinalIndex || 0) / 100) + 1;
    openFinalSnapshotPage(button.dataset.savedFinalSnapshot, page).catch(showError);
  });
  $("#globalSearch").addEventListener("input", (event) => {
    if (state.search !== event.target.value) clearDeviceSelection();
    state.search = event.target.value;
    state.page = 1;
    scheduleWorkspaceStateSave();
    globalThis.clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderDeviceTable().catch(showError), 180);
  });
  $("#pageSizeSelect").addEventListener("change", (event) => { state.pageSize = Number(event.target.value); state.page = 1; scheduleWorkspaceStateSave(); renderDeviceTable().catch(showError); });
  $("#previousPageButton").addEventListener("click", () => { state.page -= 1; scheduleWorkspaceStateSave(); renderDeviceTable().catch(showError); });
  $("#nextPageButton").addEventListener("click", () => { state.page += 1; scheduleWorkspaceStateSave(); renderDeviceTable().catch(showError); });
  $("#showInventoryMacCandidates").addEventListener("change", () => { state.page = 1; renderDeviceTable().catch(showError); });
  $("#globalSearch").addEventListener("input", () => { $("#showInventoryMacCandidates").checked = false; });
  $("#exportSearchCsvButton").addEventListener("click", () => exportSearchCsv().catch(showError));
  $("#exportSearchFinalXlsxButton").addEventListener("click", () => exportActiveFinal("xlsx").catch(showError));
  $("#exportMainOnlyXlsxButton").addEventListener("click", () => exportMainOnlyXlsx().catch(showError));
  $("#exportSearchXlsxButton").addEventListener("click", () => {
    const button = $("#exportSearchXlsxButton");
    button.disabled = true;
    exportSearchXlsx().catch(showError).finally(() => { button.disabled = false; });
  });
  $("#mac5ModelForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const prefix = $("#mac5ModelPrefix").value;
      const model = $("#mac5ModelName").value;
      await database.saveMac5Model(prefix, model);
      await synchronizeDataDirectoryArchive();
      $("#mac5ModelPrefix").value = "";
      $("#mac5ModelName").value = "";
      $("#mac5ModelRuleFilter [name='query']").value = "";
      state.mac5Rules.query = "";
      state.mac5Rules.cursor = null;
      state.mac5Rules.previous = [];
      await renderMac5RuleList();
      finishProgress("Правило модели сохранено");
    } catch (error) { showError(error); }
  });
  $("#modelPrefixSearchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    openModelPrefixAnalytics($("#modelPrefixSearch").value).catch(showError);
  });
  $("#mac5ModelRuleFilter").addEventListener("submit", (event) => {
    event.preventDefault();
    state.mac5Rules.query = $("#mac5ModelRuleFilter [name='query']").value;
    state.mac5Rules.cursor = null;
    state.mac5Rules.previous = [];
    renderMac5RuleList().catch(showError);
  });
  $("#mac5ModelRuleClear").addEventListener("click", () => {
    $("#mac5ModelRuleFilter [name='query']").value = "";
    state.mac5Rules.query = "";
    state.mac5Rules.cursor = null;
    state.mac5Rules.previous = [];
    renderMac5RuleList().catch(showError);
  });
  $("#mac5ModelRuleNext").addEventListener("click", () => {
    const next = state.mac5Rules.page?.nextCursor;
    if (!next) return;
    state.mac5Rules.previous.push(state.mac5Rules.cursor);
    state.mac5Rules.cursor = next;
    renderMac5RuleList().catch(showError);
  });
  $("#mac5ModelRulePrevious").addEventListener("click", () => {
    if (!state.mac5Rules.previous.length) return;
    state.mac5Rules.cursor = state.mac5Rules.previous.pop();
    renderMac5RuleList().catch(showError);
  });

  for (const role of ["main", "smartroom", "ddio"]) {
    $(`#${role}FileInput`).addEventListener("change", (event) => {
      const file = event.target.files[0];
      event.target.value = "";
      handleSourceFile(role, file).catch(showError);
    });
    bindSourceFileDrop($(`[data-source-file-drop="${role}"]`), $(`#${role}FileStatus`), (file) => handleSourceFile(role, file).catch(showError));
  }
  document.querySelectorAll("[data-workspace-source-handle]").forEach((button) => {
    button.addEventListener("click", () => activateWorkspaceSourceHandle(button.dataset.workspaceSourceHandle).catch(showError));
  });
  for (const role of WORKSPACE_SOURCE_ROLES) {
    renderWorkspaceCache(role);
    document.querySelector(`[data-workspace-cache-save="${role}"]`)?.addEventListener("click", () => saveWorkspaceCacheFile(role).catch(showError));
    document.querySelector(`[data-workspace-cache-restore="${role}"]`)?.addEventListener("click", () => restoreWorkspaceCacheFile(role).catch(showError));
    document.querySelector(`[data-workspace-cache-delete="${role}"]`)?.addEventListener("click", () => deleteWorkspaceCacheFile(role).catch(showError));
    document.querySelector(`[data-workspace-cache-select="${role}"]`)?.addEventListener("change", () => renderWorkspaceCache(role));
  }
  if (optionalHostDatabaseExportHref(globalThis.location)) refreshWorkspaceCache().catch((error) => {
    for (const role of WORKSPACE_SOURCE_ROLES) renderWorkspaceCache(role, error.message || String(error));
  });
  $("#legacyWorkspaceSourceSelect").addEventListener("change", (event) => {
    const summary = state.legacyWorkspaceSources[Number(event.target.value)];
    const role = legacyWorkspaceSourceRole(summary?.role);
    $("#legacyWorkspaceRestoreRolePicker").hidden = summary?.role !== "additional";
    $("#legacyWorkspaceRestoreRoleSelect").value = "";
    const rowCount = summary?.id.startsWith("pyqt-settings-") ? "число строк не сохранено" : `${summary?.rowCount.toLocaleString("ru-RU")} строк`;
    $("#legacyWorkspaceSourceStatus").textContent = summary
      ? `Сводка ${summary.name || "без имени"}${role ? ` · ${role.toUpperCase()}` : ""} · ${rowCount}.${summary.role === "additional" ? " Выберите роль файла." : " Теперь укажите исходный файл."}`
      : "";
  });
  $("#legacyWorkspaceSourceInput").addEventListener("change", (event) => {
    restoreLegacyWorkspaceSource($("#legacyWorkspaceSourceSelect").value, event.target.files[0], $("#legacyWorkspaceRestoreRoleSelect").value).catch((error) => {
      $("#legacyWorkspaceSourceStatus").textContent = "Файл не восстановлен. Подробности доступны в сообщении об ошибке.";
      showError(error);
    }).finally(() => { event.target.value = ""; });
  });
  $("#legacyWorkspaceSourceInput").closest("label").addEventListener("click", (event) => {
    const summary = state.legacyWorkspaceSources[Number($("#legacyWorkspaceSourceSelect").value)];
    if (summary?.role === "additional" && !$("#legacyWorkspaceRestoreRoleSelect").value) {
      event.preventDefault();
      $("#legacyWorkspaceSourceStatus").textContent = "Сначала назначьте дополнительному файлу роль Main, SmartRoom или DDIO.";
    }
  });
  $("#singleFileInput").addEventListener("change", (event) => handleSingleFile(event.target.files[0]).catch(showError));
  $("#singleSheetSelect").addEventListener("change", (event) => handleSingleFile(state.singleFile.file, event.target.value).catch(showError));
  $("#runSingleAnalysisButton").addEventListener("click", () => runSingleFileAnalysis().catch((error) => {
    if (error?.name === "AbortError") return;
    $("#runSingleAnalysisButton").disabled = false;
    showError(error);
  }));
  $("#exportSingleCsvButton").addEventListener("click", () => {
    clearError();
    exportSingleAnalysisCsv().catch((error) => { if (error?.name !== "AbortError") showError(error); });
  });
  $("#exportSingleJsonButton").addEventListener("click", () => {
    clearError();
    if (!state.singleFile.result) return showError(new Error("Сначала запустите анализ"));
    exportJsonFile("single-file-analysis.json", () => singleAnalysisJsonPayload(state.singleFile.result)).catch(showError);
  });
  $("#toggleSingleAnalysisHistoryButton").addEventListener("click", () => {
    const panel = $("#singleAnalysisHistory");
    panel.hidden = !panel.hidden;
    if (!panel.hidden) renderSingleAnalysisHistory().catch(showError);
  });
  $("#singleAnalysisHistoryForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.singleAnalysisHistory.query = $("#singleAnalysisHistoryQuery").value;
    state.singleAnalysisHistory.page = 1;
    renderSingleAnalysisHistory().catch(showError);
  });
  $("#previousSingleAnalysisHistoryPage").addEventListener("click", () => {
    state.singleAnalysisHistory.page = Math.max(1, state.singleAnalysisHistory.page - 1);
    renderSingleAnalysisHistory().catch(showError);
  });
  $("#nextSingleAnalysisHistoryPage").addEventListener("click", () => {
    state.singleAnalysisHistory.page += 1;
    renderSingleAnalysisHistory().catch(showError);
  });
  $("#singleAnalysisHistoryRows").addEventListener("click", (event) => {
    const open = event.target.closest("[data-single-analysis-open]");
    const remove = event.target.closest("[data-single-analysis-delete]");
    if (open) openSingleAnalysisHistory(open.dataset.singleAnalysisOpen).catch(showError);
    else if (remove) deleteSingleAnalysisHistory(remove.dataset.singleAnalysisDelete).catch(showError);
  });
  for (const position of [0, 1]) $(`#compareFile${position}Input`).addEventListener("change", (event) => handleCompareFile(position, event.target.files[0]).catch(showError));
  $("#runFileCompareButton").addEventListener("click", () => runFileCompare().catch((error) => {
    if (error?.name === "AbortError") return;
    $("#runFileCompareButton").disabled = false;
    showError(error);
  }));
  $("#exportFileCompareCsvButton").addEventListener("click", async () => {
    clearError();
    const analysis = state.fileCompare.result;
    if (!analysis) return showError(new Error("Сначала выполните сравнение"));
    try {
      const filename = "file-comparison.csv";
      let pickerPromise;
      if (typeof globalThis.showSaveFilePicker === "function") pickerPromise = globalThis.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
      });
      const csvChunks = fileComparisonCsvChunksFromPlan(requireFileComparisonPlan(analysis), state.ouiFormats);
      const stream = streamFromAsyncIterable(csvChunks);
      if (pickerPromise) {
        const handle = await pickerPromise;
        await writeReadableStreamToWritable(stream, await handle.createWritable());
      } else {
        const blob = await new globalThis.Response(stream).blob();
        download(filename, blob, "text/csv;charset=utf-8");
      }
    } catch (error) { if (error?.name !== "AbortError") showError(error); }
  });
  $("#exportFileCompareJsonButton").addEventListener("click", async () => {
    clearError();
    const analysis = state.fileCompare.result;
    if (!analysis) return showError(new Error("Сначала выполните сравнение"));
    const revision = state.fileCompare.revision;
    const controller = new AbortController();
    state.fileCompare.controller?.abort();
    state.fileCompare.controller = controller;
    $("#exportFileCompareJsonButton").disabled = true;
    try {
      progress(2, "Подготовка потокового JSON", "Экспорт сравнения файлов");
      await exportJsonFile("file-comparison.json", () => fileComparisonJsonFromPlan(requireFileComparisonPlan(analysis), { signal: controller.signal }));
      if (revision === state.fileCompare.revision) finishProgress("Экспорт JSON завершён");
    } catch (error) {
      if (error?.name === "AbortError") {
        if (revision === state.fileCompare.revision) finishProgress("Экспорт JSON отменён");
      } else showError(error);
    } finally {
      if (state.fileCompare.controller === controller) state.fileCompare.controller = null;
      if (revision === state.fileCompare.revision) $("#exportFileCompareJsonButton").disabled = !state.fileCompare.result;
    }
  });
  $("#exportFileCompareXlsxButton").addEventListener("click", async () => {
    clearError();
    const analysis = state.fileCompare.result;
    if (!analysis) return showError(new Error("Сначала выполните сравнение"));
    try {
      const filename = "file-comparison.xlsx";
      let pickerPromise;
      if (typeof globalThis.showSaveFilePicker === "function") pickerPromise = globalThis.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "Excel", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }],
      });
      const workbook = createXlsxWorkbookStream([{ name: "Сравнение", headings: fileComparisonColumns(state.ouiFormats).map(({ label }) => label), rows: fileComparisonXlsxRows(analysis) }]);
      if (pickerPromise) await writeReadableStreamToWritable(workbook, await (await pickerPromise).createWritable());
      else download(filename, await new globalThis.Response(workbook).blob(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    } catch (error) { showError(error); }
  });
  $("#exportFileCompareTxtButton").addEventListener("click", async () => {
    clearError();
    const analysis = state.fileCompare.result;
    if (!analysis) return showError(new Error("Сначала выполните сравнение"));
    try {
      const filename = "file-comparison.txt";
      let pickerPromise;
      if (typeof globalThis.showSaveFilePicker === "function") pickerPromise = globalThis.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "TXT", accept: { "text/plain": [".txt"] } }],
      });
      const stream = streamFromAsyncIterable(fileComparisonTxtChunks(analysis));
      if (pickerPromise) await writeReadableStreamToWritable(stream, await (await pickerPromise).createWritable());
      else download(filename, await new globalThis.Response(stream).blob(), "text/plain;charset=utf-8");
    } catch (error) { showError(error); }
  });
  $("#fileCompareResult").addEventListener("click", (event) => {
    const button = event.target.closest("[data-file-comparison-page]");
    if (!button || !state.fileCompare.result) return;
    const pageKey = button.dataset.fileComparisonPage === "ambiguous" ? "ambiguousPage" : "page";
    state.fileCompare[pageKey] = Math.max(1, Number(button.dataset.page) || 1);
    button.disabled = true;
    renderFileCompareResult(state.fileCompare.result).catch(showError);
  });
  $("#fileCompareResult").addEventListener("change", (event) => {
    if (!event.target.matches("[data-file-comparison-page-size]") || !state.fileCompare.result) return;
    const pageSize = Number(event.target.value);
    if (!FILE_COMPARE_PAGE_SIZES.includes(pageSize)) return;
    state.fileCompare.pageSize = pageSize;
    state.fileCompare.page = 1;
    state.fileCompare.ambiguousPage = 1;
    renderFileCompareResult(state.fileCompare.result).catch(showError);
  });
  $("#multiCompareFilesInput").addEventListener("change", (event) => {
    handleMultiCompareFiles(event.target.files).catch(showError);
    event.target.value = "";
  });
  $("#multiCompareResult").addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-multi-compare-page]");
    if (!button || !state.multiCompare.currentResult) return;
    const requestedPage = Math.floor(Number(button.dataset.multiComparePage) || 1);
    state.multiCompare.page = Math.max(1, requestedPage);
    renderMultiCompareResult(state.multiCompare.currentResult).catch(showError);
  });
  $("#multiCompareResult").addEventListener("change", (event) => {
    if (!event.target.matches("[data-multi-compare-page-size]") || !state.multiCompare.currentResult) return;
    const pageSize = Number(event.target.value);
    if (!MULTI_COMPARE_PAGE_SIZES.includes(pageSize)) return;
    state.multiCompare.pageSize = pageSize;
    state.multiCompare.page = 1;
    renderMultiCompareResult(state.multiCompare.currentResult).catch(showError);
  });
  $("#clearMultiCompareButton").addEventListener("click", () => {
    clearCurrentMultiCompareResult().catch(showError);
    state.multiCompare = { files: [], pairs: [], currentResult: null, page: 1, pageSize: 100 };
    $("#multiCompareFilesInput").value = "";
    renderMultiCompareState();
  });
  $("#runMultiCompareButton").addEventListener("click", () => runMultiCompareSelected().catch(showError));
  $("#exportAllMultiCompareButton").addEventListener("click", () => exportAllMultiComparePairs().catch((error) => { if (error?.name !== "AbortError") showError(error); }));
  $("#exportAllMultiCompareCsvButton").addEventListener("click", () => exportAllMultiComparePairsCsv().catch(showError));
  $("#multiComparePairSelect").addEventListener("change", () => {
    clearCurrentMultiCompareResult().catch(showError);
    state.multiCompare.page = 1;
    $("#multiCompareResult").classList.add("empty");
    $("#multiCompareResult").textContent = "Выбрана другая пара. Нажмите «Рассчитать пару».";
  });
  ["multiFieldMac", "multiFieldOui", "multiFieldVendor", "multiFieldModel", "multiFieldIp", "multiFieldAddress", "multiFieldRoom"].forEach((id) => $(`#${id}`).addEventListener("change", () => {
    clearCurrentMultiCompareResult().catch(showError);
    state.multiCompare.page = 1;
    $("#multiCompareResult").classList.add("empty");
    $("#multiCompareResult").textContent = "Поля сравнения изменены. Рассчитайте пару повторно.";
  }));
  $("#runEnrichmentButton").addEventListener("click", () => runEnrichment().catch(showError));
  $("#queueCurrentSourceFilesButton").addEventListener("click", () => queueCurrentSourceFiles().catch(showError));
  $("#resetFilesButton").addEventListener("click", () => resetFiles().catch(showError));
  $("#cancelProcessButton").addEventListener("click", cancelActiveProcess);

  $("#refreshAnalyticsButton").addEventListener("click", () => renderAnalytics(true).catch((error) => showAnalyticsFallback(error, state.analytics)));
  $("#runDataQualityButton").addEventListener("click", () => runDataQualityAnalysis().catch(showError));
  $("#dataQualityHistoryPreviousButton").addEventListener("click", () => renderDataQualityHistory(Math.max(0, state.dataQualityHistoryOffset - 20)).catch(showError));
  $("#dataQualityHistoryNextButton").addEventListener("click", () => renderDataQualityHistory(state.dataQualityHistoryOffset + 20).catch(showError));
  $("#exportAnalyticsPngButton").addEventListener("click", () => exportAnalyticsDashboardPng().catch(showError));
  $("#exportAnalyticsXlsxButton").addEventListener("click", () => exportAnalyticsDashboardXlsx().catch((error) => { if (error?.name !== "AbortError") showError(error); }));
  $("#exportAnalyticsHtmlButton").addEventListener("click", () => exportAnalyticsDashboardHtml().catch((error) => { if (error?.name !== "AbortError") showError(error); }));
  $("#refreshTemporalButton").addEventListener("click", () => renderTemporalStatistics(true).catch(showError));
  $("#temporalPeriodSelect").addEventListener("change", () => { state.temporalStatistics = null; renderTemporalStatistics().catch(showError); });
  $("#temporalRangeSelect").addEventListener("change", () => { state.temporalStatistics = null; renderTemporalStatistics().catch(showError); });
  $("#exportTemporalCsvButton").addEventListener("click", () => {
    if (!state.temporalStatistics) return showError(new Error("Сначала рассчитайте временную статистику"));
    const filename = "temporal-statistics.csv";
    const mime = "text/csv;charset=utf-8";
    const stream = readableTextStreamFromIterable((function* () {
      yield "\uFEFF";
      yield* temporalStatisticsCsvChunks(state.temporalStatistics);
    })());
    let pickerPromise;
    if (typeof globalThis.showSaveFilePicker === "function") pickerPromise = globalThis.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
    });
    if (pickerPromise) {
      (async () => {
        const handle = await pickerPromise;
        await writeReadableStreamToWritable(stream, await handle.createWritable());
      })().catch((error) => { if (error?.name !== "AbortError") showError(error); });
      return;
    }
    new globalThis.Response(stream, { headers: { "Content-Type": mime } }).blob()
      .then((blob) => download(filename, blob, mime))
      .catch(showError);
  });
$("#dashboardComparisonMode").addEventListener("change", syncDashboardComparisonControls);
  $("#applyAnalyticsDashboardFiltersButton").addEventListener("click", () => {
    saveAnalyticsDashboardSettings({ ...state.analyticsDashboardSettings, filters: dashboardFilterSettingsFromControls() })
      .then(() => renderAnalytics(true)).catch((error) => showAnalyticsFallback(error, state.analytics));
  });
  $("#resetAnalyticsDashboardFiltersButton").addEventListener("click", () => {
    saveAnalyticsDashboardSettings({ ...state.analyticsDashboardSettings, filters: { query: "", manufacturer: "", room: "", status: "all" } })
      .then(() => renderAnalytics(true)).catch((error) => showAnalyticsFallback(error, state.analytics));
  });
  $("#applyDashboardPeriodButton").addEventListener("click", () => {
    saveAnalyticsDashboardSettings({ ...state.analyticsDashboardSettings, comparisonMode: "period", comparisonDateFrom: $("#dashboardComparisonDateFrom").value, comparisonDateTo: $("#dashboardComparisonDateTo").value })
      .then(() => renderAnalytics(true)).catch((error) => showAnalyticsFallback(error, state.analytics));
  });
  $("#applyComparisonButton").addEventListener("click", () => {
    state.pinnedDashboardPair = { base: $("#baseSnapshotSelect").value, current: $("#currentSnapshotSelect").value };
    saveAnalyticsDashboardSettings({ ...state.analyticsDashboardSettings, comparisonMode: "snapshots" })
      .then(() => renderAnalytics(true)).catch((error) => showAnalyticsFallback(error, state.analytics));
  });
  $("#exportClustersButton").addEventListener("click", () => exportAnalyticsClustersCsv().catch((error) => { if (error?.name !== "AbortError") showError(error); }));
  $("#analyticsBugReportButton").addEventListener("click", () => showAnalyticsBugReport().catch(showError));
  $("#runPyqtClusteringButton").addEventListener("click", () => runPyqtClustering(state.analytics).catch(showError));
  $("#exportTopologyButton").addEventListener("click", () => exportTopologyHtml().catch((error) => { if (error?.name !== "AbortError") showError(error); }));
  $("#exportAnalyticsSvgButton").addEventListener("click", () => {
    if (!state.analytics?.dataset) return showError(new Error("Сначала рассчитайте аналитику"));
    download("analytics.svg", chartsSvg(state.analytics.dataset), "image/svg+xml;charset=utf-8");
  });
  $("#exportAnalyticsReportButton").addEventListener("click", () => {
    if (!state.analytics?.dataset?.summary.devices) return showError(new Error("Сначала рассчитайте аналитику полного снимок объединения"));
    download(`analytics_report_${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}.txt`, state.analytics.datasetReportText, "text/plain;charset=utf-8");
  });
  $("#openMacHistoryButton").addEventListener("click", () => openMacHistory().catch(showError));
  $("#loadOptionalHostMacHistoryButton").addEventListener("click", () => openMacHistory({ includeOptionalHostHistory: true }).catch(showError));
  $("#changeTable").addEventListener("click", (event) => {
    if (event.target.closest("[data-use-snapshot-change-report]")) {
      const select = $("#changeReportModeSelect");
      select.value = "snapshots";
      select.dispatchEvent(new globalThis.Event("change"));
      return;
    }
    const unchangedPage = event.target.closest("[data-unchanged-page]");
    if (unchangedPage && !unchangedPage.disabled) return renderAnalyticsUnchangedPage(state.analytics, Number(unchangedPage.dataset.unchangedPage) || 0).catch(showError);
    const modifiedDevicePage = event.target.closest("[data-modified-device-page]");
    if (modifiedDevicePage && !modifiedDevicePage.disabled) return renderAnalyticsModifiedDevicePage(state.analytics, Number(modifiedDevicePage.dataset.modifiedDevicePage) || 0).catch(showError);
    const tab = event.target.closest("[data-change-category]");
    if (tab) return renderAnalyticsChangeCategories(state.analytics?.comparison, tab.dataset.changeCategory, 0)?.catch(showError);
    const periodPage = event.target.closest("[data-period-change-page]");
    if (periodPage && !periodPage.disabled) {
      const page = state.periodChangePage;
      if (periodPage.dataset.periodChangePage === "next" && page.page?.nextCursor) {
        page.previous.push(page.cursor);
        page.cursor = page.page.nextCursor;
      } else if (periodPage.dataset.periodChangePage === "previous" && page.previous.length) {
        page.cursor = page.previous.pop();
      }
      renderPeriodChangeCategory(page.category).catch(showError);
      return;
    }
    const page = event.target.closest("[data-change-page]");
    if (page && !page.disabled) renderAnalyticsChangeCategories(state.analytics?.comparison, state.comparisonChangeCategory, Number(page.dataset.changePage))?.catch(showError);
  });
  $("#dashboardStatusRoster").addEventListener("click", (event) => {
    const page = event.target.closest("[data-status-roster-page]");
    if (page && !page.disabled) renderAnalyticsStatusRoster(state.analytics, page.dataset.statusRosterPage, Number(page.dataset.pageOffset) || 0).catch(showError);
  });
  $("#changeTable").addEventListener("keydown", (event) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    const active = event.target.closest("[data-change-category]");
    if (!active) return;
    event.preventDefault();
    const index = CHANGE_CATEGORIES.indexOf(active.dataset.changeCategory);
    const next = event.key === "Home" ? 0 : event.key === "End" ? CHANGE_CATEGORIES.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : CHANGE_CATEGORIES.length - 1)) % CHANGE_CATEGORIES.length;
    renderAnalyticsChangeCategories(state.analytics?.comparison, CHANGE_CATEGORIES[next], 0)?.catch(showError);
    $("#changeTable [data-change-category]")?.focus();
  });
  $("#changeReportModeSelect").addEventListener("change", async (event) => {
    let settings = normalizeChangeReportSettings({ ...state.changeReportSettings, mode: event.target.value });
    if (settings.mode === "period" && (!settings.from || !settings.to)) settings = { ...settings, ...defaultChangeReportRange() };
    state.periodChangeSummary = null;
    state.periodChangePage = { category: "all", cursor: null, previous: [], page: null, requestId: state.periodChangePage.requestId + 1 };
    try {
      await saveChangeReportSettings(settings);
      if (state.analytics) renderAnalyticsChangeCategories(state.analytics.comparison, state.comparisonChangeCategory, 0)?.catch(showError);
    } catch (error) { showError(error); }
  });
  $("#applyChangeReportButton").addEventListener("click", async () => {
    const settings = normalizeChangeReportSettings({ mode: "period", from: $("#changeReportFrom").value, to: $("#changeReportTo").value });
    if (!settings.from || !settings.to) return showError(new Error("Выберите обе даты периода"));
    if (settings.from > settings.to) return showError(new Error("Начальная дата позже конечной"));
    state.periodChangeSummary = null;
    state.periodChangePage = { category: "all", cursor: null, previous: [], page: null, requestId: state.periodChangePage.requestId + 1 };
    try {
      await saveChangeReportSettings(settings);
      if (state.analytics) renderAnalyticsChangeCategories(state.analytics.comparison, state.comparisonChangeCategory, 0)?.catch(showError);
    } catch (error) { showError(error); }
  });
  $("#macHistorySearch").addEventListener("input", (event) => {
    globalThis.clearTimeout(macHistoryOptionsTimer);
    const query = event.currentTarget.value;
    if (query.replace(/[^0-9a-f]/gi, "").length < 2) {
      macHistoryOptionsRequest += 1;
      $("#macHistoryOptions").replaceChildren();
      return;
    }
    macHistoryOptionsTimer = globalThis.setTimeout(() => renderMacOptions(query).catch(showError), 120);
  });
  $("#macHistorySearch").addEventListener("keydown", (event) => { if (event.key === "Enter") openMacHistory().catch(showError); });
  $("#historyLogFilters").addEventListener("submit", (event) => { event.preventDefault(); searchHistoryLog().catch(showError); });
  $("#buildHistoryDateSummaryButton").addEventListener("click", () => buildHistoryDateSummary().catch(showError));
  $("#exportHistoryDateRangeButton").addEventListener("click", () => exportHistoryDateRange().catch((error) => { if (error?.name !== "AbortError") showError(error); }));
  $("#historyDateSummaryNextButton").addEventListener("click", () => buildHistoryDateSummary({ after: state.historyDateSummary.cursor, append: true }).catch(showError));
  $("#historyDateSummaryResults").addEventListener("click", (event) => {
    openHistoryFromDateSummary(event, {
      activateHistory: () => activateView("history"),
      macInput: $("#macHistorySearch"),
      openHistory: () => openMacHistory(),
      onError: showError,
    });
  });
  $("#legacyObservationFilters").addEventListener("submit", (event) => { event.preventDefault(); searchLegacyObservations().catch(showError); });
  $("#legacyTaskCreateForm").addEventListener("submit", (event) => createLegacyTaskFromForm(event).catch(showError));
  $("#legacyTaskQueueFilePicker").addEventListener("change", (event) => appendLegacyFilesFromPicker(event).catch(showError));
  $("#showImportedApiCacheButton").addEventListener("click", () => showImportedApiCache().catch(showError));
  $("#legacyObservationNextButton").addEventListener("click", () => nextLegacyObservationPage()?.catch(showError));
  $("#legacyObservationPreviousButton").addEventListener("click", () => previousLegacyObservationPage()?.catch(showError));
  $("#legacyObservationResults").addEventListener("click", (event) => {
    const runButton = event.target.closest("[data-run-legacy-task]");
    if (runButton) runLegacyScheduledTask(runButton.dataset.runLegacyTask, runButton).catch(showError);
    const toggleButton = event.target.closest("[data-toggle-legacy-task]");
    if (toggleButton) toggleLegacyScheduledTask(toggleButton.dataset.toggleLegacyTask, toggleButton).catch(showError);
    const addFilesButton = event.target.closest("[data-add-legacy-task-files]");
    if (addFilesButton) {
      state.legacyObservationLog.queueTaskId = addFilesButton.dataset.addLegacyTaskFiles || "";
      $("#legacyTaskQueueFilePicker").click();
    }
    const button = event.target.closest("[data-download-legacy-task-file]");
    if (button) downloadLegacyTaskFile(button.dataset.downloadLegacyTaskFile, button).catch(showError);
  });
  $("#legacyObservationResults").addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-legacy-observation-select]");
    if (!checkbox) return;
    if (checkbox.checked) state.legacyObservationLog.selectedIds.add(checkbox.dataset.legacyObservationSelect);
    else state.legacyObservationLog.selectedIds.delete(checkbox.dataset.legacyObservationSelect);
    const current = state.legacyObservationLog;
    const selected = current.selectedIds.size;
    const kinds = Object.entries(current.page?.byKind || {}).map(([kind, count]) => `${kind}: ${count.toLocaleString("ru-RU")}`).join(" · ");
    const summary = current.page?.summary || {};
    const distinct = `MAC: ${Number(summary.uniqueMacs || 0).toLocaleString("ru-RU")} · производителей: ${Number(summary.vendors || 0).toLocaleString("ru-RU")} · моделей: ${Number(summary.models || 0).toLocaleString("ru-RU")} · помещений: ${Number(summary.rooms || 0).toLocaleString("ru-RU")} · источников: ${Number(summary.sources || 0).toLocaleString("ru-RU")}`;
    $("#legacyObservationStatus").textContent = `${Number(current.page?.total || 0).toLocaleString("ru-RU")} записей · страница ${current.previous.length + 1} · показано ${current.page?.rows.length || 0} · отмечено ${selected.toLocaleString("ru-RU")} · ${kinds} · ${distinct}`;
    $("#deleteLegacyObservationsButton").disabled = selected === 0;
  });
  $("#deleteLegacyObservationsButton").addEventListener("click", () => deleteSelectedLegacyObservations().catch(showError));
  $("#deleteFilteredLegacyObservationsButton").addEventListener("click", () => deleteFilteredLegacyObservations().catch(showError));
  $("#historyLogNextButton").addEventListener("click", () => nextHistoryLogPage()?.catch(showError));
  $("#historyLogPreviousButton").addEventListener("click", () => previousHistoryLogPage()?.catch(showError));
  $("#snapshotHistoryFilters").addEventListener("submit", (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new globalThis.FormData(event.currentTarget).entries());
    searchUploadHistory(values).catch(showError);
  });
  $("#snapshotHistoryPreviousButton").addEventListener("click", () => {
    state.uploadHistory.page = Math.max(1, state.uploadHistory.page - 1);
    renderSnapshotList();
  });
  $("#snapshotHistoryNextButton").addEventListener("click", () => {
    state.uploadHistory.page += 1;
    renderSnapshotList();
  });
  $("#snapshotList").addEventListener("click", (event) => {
    const restoreButton = event.target.closest("[data-restore-originals]");
    if (restoreButton) {
      restoreOriginalSources(restoreButton.dataset.restoreOriginals, restoreButton).catch(showError);
      return;
    }
    const originalButton = event.target.closest("[data-download-original]");
    if (originalButton) {
      downloadOriginalSource(originalButton.dataset.downloadOriginal, originalButton.dataset.originalRole, originalButton).catch(showError);
      return;
    }
    const button = event.target.closest("[data-open-final]");
    if (button) openFinalSnapshotPage(button.dataset.openFinal).catch(showError);
  });
  $("#snapshotList").addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-select-final]");
    if (!checkbox) return;
    if (checkbox.checked) state.uploadHistory.selectedIds.add(checkbox.dataset.selectFinal);
    else state.uploadHistory.selectedIds.delete(checkbox.dataset.selectFinal);
    renderSnapshotList();
  });
  $("#deleteSelectedFinalsButton").addEventListener("click", () => deleteFinalHistory().catch(showError));
  $("#clearFinalHistoryButton").addEventListener("click", () => deleteFinalHistory(true).catch(showError));
  $("#rebuildVendorModelHistoryButton").addEventListener("click", () => rebuildVendorModelHistory());
  $("#deleteImportedHistoryLoadsButton").addEventListener("click", () => deleteImportedHistoryLoads().catch(showError));
  $("#learnVendorModelButton").addEventListener("click", () => learnVendorModelRules());
  $("#exportVendorModelHistoryButton").addEventListener("click", exportVendorModelHistory);
  $("#vendorModelHistoryTable").addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete-imported-history-load]");
    if (button) deleteImportedHistoryLoad(button.dataset.deleteImportedHistoryLoad).catch(showError);
  });
  $("#vendorModelHistoryFilters").addEventListener("submit", (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new globalThis.FormData(event.currentTarget));
    state.vendorModelHistory.kind = ["models", "loads"].includes(values.kind) ? values.kind : "vendors";
    state.vendorModelHistory.query = values.query || "";
    state.vendorModelHistory.page = 1;
    renderVendorModelHistory();
  });
  $("#vendorModelHistoryPreviousButton").addEventListener("click", () => {
    state.vendorModelHistory.page = Math.max(1, state.vendorModelHistory.page - 1);
    renderVendorModelHistory();
  });
  $("#vendorModelHistoryNextButton").addEventListener("click", () => {
    state.vendorModelHistory.page += 1;
    renderVendorModelHistory();
  });
  $("#historyLogColumns").addEventListener("change", (event) => {
    if (event.target.matches("[data-history-log-column]")) saveHistoryLogColumns().catch(showError);
    else if (event.target.matches("[data-history-log-width]")) saveHistoryLogColumnWidths().catch(showError);
  });
  $("#historyLogColumns").addEventListener("click", (event) => {
    if (event.target.closest("[data-history-log-width-optimize]")) optimizeHistoryLogColumnWidths().catch((error) => { if (error?.name !== "AbortError") showError(error); });
    else if (event.target.closest("[data-history-log-width-reset]")) resetHistoryLogColumnWidths().catch(showError);
  });
  $("#collapseHistoryLogGroupsButton").addEventListener("click", () => setHistoryLogGroupsOpen($("#historyLogResults"), false));
  $("#expandHistoryLogGroupsButton").addEventListener("click", () => setHistoryLogGroupsOpen($("#historyLogResults"), true));
  $("#historyLogResults").addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-history-event-select]");
    if (!checkbox) return;
    if (checkbox.checked) state.historyLog.selectedIds.add(checkbox.dataset.historyEventSelect);
    else state.historyLog.selectedIds.delete(checkbox.dataset.historyEventSelect);
    const selected = state.historyLog.selectedIds.size;
    $("#historyLogStatus").textContent = `${state.historyLog.page.total.toLocaleString("ru-RU")} событий · страница ${state.historyLog.previous.length + 1} · показано ${state.historyLog.page.rows.length.toLocaleString("ru-RU")} · отмечено ${selected.toLocaleString("ru-RU")}`;
    $("#deleteHistoryEventsButton").disabled = selected === 0;
  });
  $("#historyLogResults").addEventListener("dblclick", (event) => {
    if (event.target.closest("input, button, a, summary")) return;
    const row = event.target.closest("[data-history-event-row]");
    if (!row) return;
    openMacHistory({ dialogMac: row.dataset.historyEventMac }).catch(showError);
  });
  $("#deleteHistoryEventsButton").addEventListener("click", () => deleteSelectedHistoryEvents().catch(showError));
  $("#deleteFilteredHistoryEventsButton").addEventListener("click", () => deleteFilteredHistoryEvents().catch(showError));

  ["businessUnit", "city", "site", "floor", "room"].forEach((field) => $(`#${field === "businessUnit" ? "businessUnit" : field}Filter`).addEventListener("change", () => { $("#roomSearchResults").replaceChildren(); cascadeRoomFilters(field); }));
  $("#roomSearch").addEventListener("input", () => $("#roomSearchResults").replaceChildren());
  $("#roomSearch").addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); showRoomTimeline().catch(showError); }
  });
  $("#showRoomButton").addEventListener("click", () => showRoomTimeline().catch(showError));
  $("#compareRoomFinalsButton").addEventListener("click", () => compareLatestRoomFinals().catch(showError));
  $("#showAllChangedRoomButton").addEventListener("click", () => showAllChangedRooms().catch(showError));
  $("#roomTimeline").addEventListener("click", (event) => {
    const entry = event.target.closest("[data-room-timeline-open]");
    if (entry) return openRoomTimelineObservation(entry.dataset.roomTimelineOpen).catch(showError);
    const indexPage = event.target.closest("[data-room-timeline-index-page]");
    if (indexPage) {
      state.roomTimelineIndexPage = Number(indexPage.dataset.page) || 1;
      renderRoomTimeline();
      return;
    }
    const button = event.target.closest("[data-room-timeline-snapshot]");
    if (!button) return;
    const snapshotId = button.dataset.roomTimelineSnapshot;
    const section = button.dataset.roomTimelineSection;
    if (!snapshotId || !["roster", "changes", "added", "absent"].includes(section)) return;
    button.disabled = true;
    updateRoomTimelinePage(snapshotId, section, Number(button.dataset.page) || 1).catch(showError).finally(() => { button.disabled = false; });
  });
  $("#roomFinalComparison").addEventListener("click", (event) => {
    const button = event.target.closest("[data-room-pair-page]");
    if (!button || !state.roomPair) return;
    state.roomPairPage = Number(button.dataset.page) || 1;
    button.disabled = true;
    renderRoomPairComparison().catch(showError);
  });

  for (const role of ["Main", "Smartroom", "DdIo"]) {
    $(`#batch${role}Input`).addEventListener("change", (event) => {
      const key = role === "Main" ? "main" : role === "Smartroom" ? "smartroom" : "ddio";
      const files = [...event.target.files];
      event.target.value = "";
      handleBatchFileSelection(key, files).catch(showError);
    });
    const key = role === "Main" ? "main" : role === "Smartroom" ? "smartroom" : "ddio";
    $(`#batch${role}FolderInput`).addEventListener("change", (event) => {
      const files = [...event.target.files];
      event.target.value = "";
      handleBatchFileSelection(key, files).catch(showError);
    });
    bindSourceFilesDrop($(`[data-batch-file-drop="${key}"]`), $(`#batch${role}Status`), (files) => handleBatchFileSelection(key, files, { append: true }).catch(showError));
  }
  document.querySelectorAll("[data-batch-directory-handle]").forEach((button) => {
    button.addEventListener("click", () => activateWorkspaceBatchDirectory(button.dataset.batchDirectoryHandle).catch(showError));
  });
  $("#previewBatchButton").addEventListener("click", () => pairBatchFiles().catch(showError));
  $("#scanBatchWindowsDatesButton").addEventListener("click", () => scanWindowsBatchFolderDates().catch(showError));
  $("#runBatchButton").addEventListener("click", () => {
    clearError();
    if (batchLaunchPending) return;
    batchLaunchPending = true;
    refreshBatchValidation();
    $("#batchStartStatus").textContent = "Подготовка очереди…";
    scheduledBatchQueue.enqueue(() => startSelectedBatch()).catch((error) => {
      $("#batchStartStatus").textContent = error?.message || "Не удалось запустить очередь";
      showError(error);
    }).finally(() => { batchLaunchPending = false; refreshBatchValidation(); });
  });
  $("#batchFailurePolicy").addEventListener("change", () => {
    state.batch.failurePolicy = $("#batchFailurePolicy").value;
  });
  $("#scheduleBatchButton").addEventListener("click", () => {
    try { scheduleBatch(); } catch (error) { showError(error); }
  });
  $("#batchScheduleMode").addEventListener("change", () => {
    const intervalMode = $("#batchScheduleMode").value === "interval";
    $("#batchScheduleTimeLabel").hidden = intervalMode;
    $("#batchScheduleIntervalLabel").hidden = !intervalMode;
    $("#batchScheduleDailyText").textContent = intervalMode ? "Повторять с этим интервалом" : "Повторять ежедневно";
  });
  $("#stopScheduledBatchButton").addEventListener("click", () => stopScheduledBatch());
  $("#scheduledBatchList").addEventListener("click", (event) => {
    const stopButton = event.target.closest("[data-schedule-stop]");
    if (stopButton) {
      const schedule = state.scheduledBatches.get(stopButton.dataset.scheduleStop);
      schedule?.scheduler.stop();
      if (schedule) {
        schedule.lastStatus = { ...schedule.lastStatus, phase: "stopped", nextAt: null };
        renderScheduledBatches();
      }
      return;
    }
    const deleteButton = event.target.closest("[data-schedule-delete]");
    if (deleteButton) removeScheduledBatch(deleteButton.dataset.scheduleDelete);
  });
  $("#batchPairingMode").addEventListener("change", () => {
    state.batch.pairing = normalizeBatchPairing({ ...state.batch.pairing, mode: $("#batchPairingMode").value });
    if (state.batch.entries.main.length) rebuildBatchPairs();
  });
  $("#batchPairTolerance").addEventListener("change", () => {
    const value = Number($("#batchPairTolerance").value);
    state.batch.pairing = normalizeBatchPairing({ ...state.batch.pairing, toleranceHours: value });
    $("#batchPairTolerance").value = String(state.batch.pairing.toleranceHours);
    if (state.batch.pairs.length) {
      rebuildBatchPairs();
    }
  });

  for (const format of ["csv", "xlsx", "txt", "json", "yaml", "html"]) {
    $(`#exportFinal${format[0].toUpperCase()}${format.slice(1)}Button`).addEventListener("click", () => exportActiveFinal(format).catch(showError));
  }
  $("#exportFinalPdfButton").addEventListener("click", () => (async () => {
    if (!state.activeSnapshot) return showError(new Error("Нет активного снимка объединения"));
    const button = $("#exportFinalPdfButton");
    const startedAt = performance.now();
    button.disabled = true;
    try {
      const blob = await createSnapshotPdfBlob(state.activeSnapshot, (id, visit) => database.forEachSnapshotChunk(id, visit), inventoryOutputColumns(), {
        onProgress: ({ exported, total }) => {
          button.textContent = exported ? `Формирование PDF · ${exported.toLocaleString("ru-RU")} / ${total.toLocaleString("ru-RU")}` : "Формирование PDF…";
        },
      });
      download(`mac-analyzer-final-${new Date().toISOString().slice(0, 10)}.pdf`, blob, "application/pdf");
      recordOperationDuration("export_pdf", performance.now() - startedAt);
    } finally {
      button.disabled = false;
      button.textContent = "PDF (.pdf)";
    }
  })().catch(showError));
  $("#exportInventoryXlsxButton").addEventListener("click", () => (async () => {
    const button = $("#exportInventoryXlsxButton");
    button.disabled = true;
    const startedAt = performance.now();
    try { await exportInventoryXlsx(); recordOperationDuration("export_xlsx", performance.now() - startedAt); }
    finally { button.disabled = false; }
  })().catch(showError));
  try { $("#lastArchiveReceipt").textContent = globalThis.localStorage.getItem("last-archive:" + database.name) || ""; } catch { /* Storage may be disabled. */ }
  $("#exportDatabaseButton").addEventListener("click", () => exportDatabase().catch(showError));
  $("#optionalHostSnapshotUploadButton").addEventListener("click", () => uploadActiveFinalToOptionalHost().catch((error) => {
    $("#optionalHostSnapshotUploadStatus").textContent = error.message || String(error);
    showError(error);
  }));
  $("#optionalHostInventoryUploadButton").addEventListener("click", () => uploadInventoryToOptionalHostUi().catch((error) => {
    $("#optionalHostInventoryUploadStatus").textContent = error.message || String(error);
    showError(error);
  }));
  $("#optionalHostDatabaseSearchForm").addEventListener("submit", (event) => runOptionalHostDatabaseSearch(event).catch(showError));
  $("#optionalHostDatabaseSearchResults").addEventListener("click", (event) => {
    const button = event.target.closest("[data-optional-host-search-mac]");
    if (!button) return;
    activateView("history");
    $("#macHistorySearch").value = button.dataset.optionalHostSearchMac;
    openMacHistory({ includeOptionalHostHistory: true }).catch(showError);
  });
  $("#loadOptionalHostSnapshotsButton").addEventListener("click", () => {
    optionalHostSnapshotPage.after = "";
    optionalHostSnapshotPage.previous = [];
    renderOptionalHostSnapshots({ after: "" }).catch(showError);
  });
  $("#optionalHostSnapshotsList").addEventListener("click", (event) => {
    const deleteSelected = event.target.closest("[data-optional-host-snapshot-delete-selected]");
    if (deleteSelected) {
      deleteSelectedOptionalHostSnapshots(deleteSelected).catch(showError);
      return;
    }
    const remove = event.target.closest("[data-optional-host-snapshot-delete]");
    if (remove) {
      deleteOptionalHostSnapshotFromUi(remove).catch(showError);
      return;
    }
    const page = event.target.closest("[data-optional-host-snapshot-page]");
    if (!page || page.disabled) return;
    const direction = page.dataset.optionalHostSnapshotPage;
    if (direction === "previous") {
      optionalHostSnapshotPage.after = optionalHostSnapshotPage.previous.pop() || "";
    } else {
      optionalHostSnapshotPage.previous.push(optionalHostSnapshotPage.after);
      optionalHostSnapshotPage.after = page.dataset.pageCursor || "";
    }
    renderOptionalHostSnapshots().catch(showError);
  });
  $("#optionalHostSnapshotsList").addEventListener("change", (event) => {
    const selectPage = event.target.closest("[data-optional-host-snapshot-select-page]");
    if (selectPage) {
      for (const { id } of optionalHostSnapshotPage.items) {
        if (selectPage.checked) optionalHostSnapshotPage.selected.add(id);
        else optionalHostSnapshotPage.selected.delete(id);
      }
    } else {
      const select = event.target.closest("[data-optional-host-snapshot-select]");
      if (!select) return;
      if (select.checked) optionalHostSnapshotPage.selected.add(select.dataset.optionalHostSnapshotSelect);
      else optionalHostSnapshotPage.selected.delete(select.dataset.optionalHostSnapshotSelect);
    }
    updateOptionalHostSnapshotSelectionUi();
  });
  for (const channel of ["email", "telegram", "slack"]) {
    const label = channel[0].toUpperCase() + channel.slice(1);
    $("#saveNotification" + label).addEventListener("click", () => saveNotificationApiChannel(channel).catch(showError));
    $("#testNotification" + label).addEventListener("click", () => testNotificationApiChannel(channel).catch(showError));
  }
  $("#exportReferenceArchiveButton").addEventListener("click", () => exportReferenceArchive().catch(showError));
  $("#importDatabaseInput").addEventListener("change", (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    importDatabase(file).catch(showError).finally(() => { input.value = ""; });
  });
  $("#openDatabaseProfileInput").addEventListener("change", (event) => {
    const input = event.currentTarget;
    input.disabled = true;
    importDatabase(input.files?.[0], { separateProfile: true }).catch(showError).finally(() => {
      input.value = "";
      input.disabled = false;
    });
  });
  const disconnectProfileButton = $("#disconnectDatabaseProfileButton");
  disconnectProfileButton.hidden = !database.name.startsWith("mac-analyzer-pro-next-profile-");
  disconnectProfileButton.addEventListener("click", disconnectDatabaseProfile);
  $("#importSqliteDatabaseInput").addEventListener("change", (event) => {
    try {
      const { file, walFile } = resolveLegacySQLiteFileSelection(event.target.files);
      importLegacySQLite(file, walFile).catch(showError);
    } catch (error) {
      showError(error);
    } finally {
      event.target.value = "";
    }
  });
  $("#optionalHostDatabaseRestoreInput").addEventListener("change", (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const status = $("#optionalHostDatabaseRestoreStatus");
    status.textContent = `Проверка ${file.name || "SQLite-файла"}…`;
    uploadSQLiteBackupToOptionalHost(file)
      .then((result) => {
        const bytes = Number(result.bytes);
        const size = Number.isSafeInteger(bytes) && bytes >= 0 ? ` (${bytes.toLocaleString("ru-RU")} байт)` : "";
        status.textContent = `Целостная SQLite-копия сохранена отдельно${size}; активная база не изменена.`;
      })
      .catch((error) => {
        status.textContent = error.message;
        showError(error);
      })
      .finally(() => { input.value = ""; });
  });
  $("#optionalHostDatabaseMaintenanceButton").addEventListener("click", async () => {
    const vacuum = $("#optionalHostDatabaseVacuum").checked;
    if (vacuum && !globalThis.confirm("VACUUM перепишет страницы SQLite-копии optional host, чтобы освободить неиспользуемое место. Записи снимок объединения, History и Inventory сохраняются. Продолжить?")) return;
    const button = $("#optionalHostDatabaseMaintenanceButton");
    const status = $("#optionalHostDatabaseMaintenanceStatus");
    button.disabled = true;
    status.textContent = "Проверка целостности и обслуживание базы…";
    try {
      const result = await runOptionalHostDatabaseMaintenance({ integrity: true, optimize: true, vacuum });
      const before = result.before.sizeBytes.toLocaleString("ru-RU");
      const after = result.after.sizeBytes.toLocaleString("ru-RU");
      status.textContent = `Проверка целостности: ${result.afterIntegrity}; PRAGMA optimize выполнен; ${result.vacuumed ? "VACUUM выполнен" : "VACUUM не запускался"}. SQLite-копия: ${before} → ${after} байт; освобождено ${result.reclaimedBytes.toLocaleString("ru-RU")} байт. IndexedDB и активный снимок объединения не изменены.`;
    } catch (error) {
      status.textContent = error.message || String(error);
      showError(error);
    } finally {
      button.disabled = false;
    }
  });
  $("#importPyQtSettingsInput").addEventListener("change", (event) => importLegacyPyQtSettings(event.target.files[0]).catch(showError).finally(() => { event.target.value = ""; }));
  $("#importPyQtNotificationConfigButton").addEventListener("click", () => $("#importPyQtNotificationConfigInput").click());
  $("#importPyQtNotificationConfigInput").addEventListener("change", (event) => importLegacyPyQtNotificationConfig(event.target.files[0]).catch(showError).finally(() => { event.target.value = ""; }));
  $("#reselectPyQtIpMappingButton").addEventListener("click", () => $("#importIpMappingsInput").click());
  $$("[data-enrichment-field]").forEach((input) => {
    input.addEventListener("change", () => saveEnrichmentFieldSettings().catch(showError));
  });
  $$("[data-comparison-field]").forEach((input) => {
    input.addEventListener("change", () => saveComparisonSettings().catch(showError));
  });
  $("#comparisonThreshold")?.addEventListener("input", () => {
    $("#comparisonThresholdValue").textContent = `${$("#comparisonThreshold").value}%`;
  });
  $("#comparisonThreshold")?.addEventListener("change", () => saveComparisonSettings().catch(showError));
  $$("[data-oui-format]").forEach((input) => {
    input.addEventListener("change", () => saveOuiFormatSettings().catch(showError));
  });
  for (const [selector, checked] of [["[data-oui-formats-all]", true], ["[data-oui-formats-none]", false]]) {
    $$(selector).forEach((button) => button.addEventListener("click", () => {
      $$("[data-oui-format]").forEach((input) => { input.checked = checked; });
      saveOuiFormatSettings().catch(showError);
    }));
  }
  document.addEventListener("change", (event) => {
    if (event.target.matches?.('input[name="strategy"]')) database.setSetting("enrichmentStrategy", event.target.value).catch(showError);
  });
  $("#saveWorkspaceStateButton").addEventListener("click", () => saveWorkspaceStateNow().catch(showError));
  $("#restoreWorkspaceStateButton").addEventListener("click", () => restoreWorkspaceStateNow().catch(showError));
  $("#deleteWorkspaceStateButton").addEventListener("click", () => deleteWorkspaceState().catch(showError));
  $("#optionalHostWorkspaceBackupButton").addEventListener("click", () => downloadWorkspaceStateBackup().catch((error) => {
    $("#optionalHostWorkspaceBackupStatus").textContent = error.message;
    showError(error);
  }));
  $("#optionalHostWorkspaceRestoreInput").addEventListener("change", (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    restoreWorkspaceStateBackup(file).catch((error) => {
      $("#optionalHostWorkspaceBackupStatus").textContent = error.message;
      showError(error);
    }).finally(() => { input.value = ""; });
  });
  $("#localArchiveForm").addEventListener("submit", (event) => (async () => {
    event.preventDefault();
    const archiveAndHide = $("#archiveAndHideButton");
    const hideFromAnalytics = event.submitter === archiveAndHide;
    const buttons = [$("#saveLocalArchiveButton"), archiveAndHide];
    if (buttons.some((button) => button.disabled)) return;
    buttons.forEach((button) => { button.disabled = true; });
    $("#localArchiveStatus").textContent = "Проверка и сохранение базы порциями…";
    try {
      if (hideFromAnalytics) {
        await saveSelectedArchiveFile();
        await renderLocalArchiveList();
        return;
      }
      await bundledOuiInitialization;
      await saveWorkspaceStateNow();
      const archive = await database.createLocalArchive($("#localArchiveName").value, {
        ...portableDatabaseArchiveOptions(),
        onProgress: ({ stage, recordCount }) => {
          const label = stage === "verify" ? "Проверка целостности архива" : "Сохранение архива";
          $("#localArchiveStatus").textContent = `${label} · ${recordCount.toLocaleString("ru-RU")} записей…`;
        },
      });
      await refreshAnalyticsSnapshotScope();
      recordArchiveReceipt(`Локальный архив «${archive.name}» создан в браузере`);
      $("#localArchiveName").value = "";
      $("#localArchiveStatus").textContent = `Сохранён архив «${archive.name}» · снимков ${archive.snapshotCount}, записей ${archive.recordCount.toLocaleString("ru-RU")}.`;
    } catch (error) {
      $("#localArchiveStatus").textContent = "Не удалось завершить сохранение архива.";
      throw error;
    } finally { buttons.forEach((button) => { button.disabled = false; }); }
    await renderLocalArchiveList();
  })().catch(showError));
  $("#ouiFileInput").addEventListener("change", (event) => prepareOuiImport(event.target.files[0]).catch(showError).finally(() => { event.target.value = ""; }));
  $("#importOptionalHostOuiButton").addEventListener("click", () => importOptionalHostOuiReference().catch(showError));
  $("#ieeeCidSearchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    ieeeCidCatalogState.query = $("#ieeeCidQuery").value;
    ieeeCidCatalogState.page = 1;
    renderIeeeCidCatalog();
  });
  $("#ieeeCidPreviousButton").addEventListener("click", () => {
    ieeeCidCatalogState.page = Math.max(1, ieeeCidCatalogState.page - 1);
    renderIeeeCidCatalog();
  });
  $("#ieeeCidNextButton").addEventListener("click", () => {
    ieeeCidCatalogState.page += 1;
    renderIeeeCidCatalog();
  });
  $("#addIpMappingButton").addEventListener("click", () => (async () => {
    if (!normalizeIp($("#ipMappingSwitchInput").value) || !text($("#ipMappingAddressInput").value)) throw new Error("Введите корректный IP коммутатора и физический адрес");
    const saved = await database.mergeIpAddressMappings([{
      switchIp: $("#ipMappingSwitchInput").value,
      address: $("#ipMappingAddressInput").value,
      source: "Ручное правило",
    }]);
    await synchronizeDataDirectoryArchive();
    $("#ipMappingSwitchInput").value = "";
    $("#ipMappingAddressInput").value = "";
    $("#ipMappingStatus").textContent = `Сохранено правил: ${saved.length}`;
    await renderIpMappings();
  })().catch(showError));
  $("#detectIpMappingsButton").addEventListener("click", () => (async () => {
    const addressReset = await database.getSetting("switchAddressResetAt", 0);
    if (addressReset && sourceKeyAddressReset(state.activeSnapshot?.sourceKey) !== addressReset) {
      $("#ipMappingStatus").textContent = "После сброса объедините исходные файлы заново, чтобы автоопределить адреса по свежим данным.";
      return;
    }
    const current = await database.ipAddressMappings();
    const detector = createIpMappingDetector(current);
    if (state.activeSnapshot?.id) await database.forEachSnapshotChunk(state.activeSnapshot.id, (chunk) => detector.accept(chunk));
    const detected = detector.finish();
    const saved = await database.mergeIpAddressMappings(detected, { overwriteExisting: false, expectedAddressReset: addressReset });
    await synchronizeDataDirectoryArchive();
    $("#ipMappingStatus").textContent = `Добавлено однозначных правил: ${detected.length}; всего: ${saved.length}. Неоднозначные IP оставлены без правила.`;
    await renderIpMappings();
  })().catch(showError));
  $("#clearIpMappingsButton").addEventListener("click", () => (async () => {
    const button = $("#clearIpMappingsButton");
    if (button.disabled || !globalThis.confirm("Удалить все правила IP коммутатора → физический адрес и накопленные наблюдения для автоопределения? Сохранённые снимки и Inventory останутся доступны.")) return;
    const status = $("#ipMappingStatus");
    button.disabled = true;
    status.textContent = "Очищаются правила и наблюдения…";
    try {
      await database.clearSwitchAddressMappings();
      state.analytics = null;
      state.ipMappingImport = null;
      $("#ipMappingImportPanel").hidden = true;
      await renderIpMappings();
      status.textContent = "Правила и наблюдения удалены. Новые адреса будут определяться при следующем объединении.";
      await synchronizeDataDirectoryArchive();
    } finally {
      button.disabled = false;
    }
  })().catch(showError));
  $("#applyIpMappingsButton").addEventListener("click", () => (async () => {
    const result = await database.applyIpAddressMappingsToActiveSnapshot();
    state.analytics = null;
    await refreshDatabaseState();
    $("#ipMappingStatus").textContent = `снимок объединения ${result.snapshotId}: заполнено адресов ${result.filled}. ID и дата снимка сохранены.`;
  })().catch(showError));
  $("#exportIpMappingsButton").addEventListener("click", () => database.ipAddressMappings().then((mappings) => download("ip-address-mappings.csv", ipMappingsCsv(mappings), "text/csv;charset=utf-8")).catch(showError));
  $("#exportIpMappingsJsonButton").addEventListener("click", () => database.ipAddressMappings().then((mappings) => download("ip-address-mappings.json", ipMappingsJson(mappings), "application/json;charset=utf-8")).catch(showError));
  $("#exportIpMappingsXlsxButton").addEventListener("click", () => database.ipAddressMappings()
    .then((mappings) => new globalThis.Response(createXlsxWorkbookStream(ipMappingsXlsxSheets(mappings)), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
    }).blob())
    .then((blob) => download("ip-address-mappings.xlsx", blob, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
    .catch(showError));
  $("#importIpMappingsInput").addEventListener("change", (event) => prepareIpMappingImport(event.target.files[0]).catch(showError).finally(() => { event.target.value = ""; }));
  $("#detailsDialog").addEventListener("close", () => {
    if (!$("#detailsDialog").open) {
      state.deviceAnalyticsRequestId += 1;
      state.analyticsRoomAnomalyAnalytics = null;
      state.analyticsRoomAnomalyList = null;
      state.analyticsRoomAnomalyListRequest += 1;
      state.analyticsRoomAnomalyDistributionRequests.clear();
    }
  });
  $("#detailsDialog [data-dialog-close]").addEventListener("click", () => $("#detailsDialog").close());
  $("#detailsDialog [data-dialog-content]").addEventListener("click", (event) => {
    const searchResultAction = event.target.closest("[data-search-result-action]");
    if (searchResultAction) {
      const device = state.inventory.find((item) => String(item.id) === String(searchResultAction.dataset.deviceId));
      if (!device) return showError(new Error("Устройство больше не найдено в текущем результате поиска"));
      if (searchResultAction.dataset.searchResultAction === "history") {
        $("#detailsDialog").close();
        openMacHistory({ dialogMac: device.mac }).catch(showError);
      } else {
        openDeviceAnalytics(device).catch(showError);
      }
      return;
    }
    const aggregatePage = event.target.closest("[data-dashboard-aggregate-page]");
    if (aggregatePage && state.dashboardAggregateDetail) {
      const detail = state.dashboardAggregateDetail;
      if (detail.queryId) {
        const pageIndex = Math.floor((Number(aggregatePage.dataset.dashboardAggregatePage) || 0) / detail.limit);
        loadDashboardAggregatePage(detail, pageIndex).catch(showError);
        return;
      }
      detail.offset = Number(aggregatePage.dataset.dashboardAggregatePage) || 0;
      $("#detailsDialog [data-dialog-content]").innerHTML = dashboardAggregateDialogContent(detail.items, detail);
      return;
    }
    const aggregateFilter = event.target.closest("[data-dashboard-aggregate-filter]");
    if (aggregateFilter && state.dashboardAggregateDetail) {
      const detail = state.dashboardAggregateDetail;
      if (state.analytics !== detail.analytics) return;
      const filters = { ...state.analyticsDashboardSettings.filters, [detail.field]: aggregateFilter.dataset.dashboardAggregateValue };
      state.dashboardAggregateDetail = null;
      $("#detailsDialog").close();
      saveAnalyticsDashboardSettings({ ...state.analyticsDashboardSettings, filters })
        .then(() => renderAnalytics(true)).catch(showError);
      return;
    }
    const unchangedPage = event.target.closest("[data-analytics-unchanged-page]");
    if (unchangedPage && !unchangedPage.disabled && state.analytics) {
      renderAnalyticsUnchangedPage(state.analytics, Number(unchangedPage.dataset.analyticsUnchangedPage) || 0, true).catch(showError);
      return;
    }
    const mainPageButton = event.target.closest("[data-dashboard-main-page]");
    if (mainPageButton && !mainPageButton.disabled && state.analytics) {
      showDashboardMainDevices(state.analytics, Number(mainPageButton.dataset.dashboardMainPage) || 1, false).catch(showError);
      return;
    }
    const fleetPageButton = event.target.closest("[data-dashboard-fleet-page]");
    if (fleetPageButton && state.dashboardFleet) {
      state.dashboardFleetOffset = Number(fleetPageButton.dataset.dashboardFleetPage) || 0;
      $("#detailsDialog [data-dialog-content]").innerHTML = dashboardFleetDialogContent(state.dashboardFleet, { offset: state.dashboardFleetOffset });
      return;
    }
    const absentPageButton = event.target.closest("[data-analytics-absence-page]");
    if (absentPageButton && state.analytics) {
      showAnalyticsAbsencePage(state.analytics, Number(absentPageButton.dataset.analyticsAbsencePage) || 0, false).catch(showError);
      return;
    }
    const unassignedExportButton = event.target.closest("[data-unassigned-device-export]");
    if (unassignedExportButton && state.analytics) {
      unassignedExportButton.disabled = true;
      exportUnassignedDevicesXlsx(state.analytics).catch(showError).finally(() => { unassignedExportButton.disabled = false; });
      return;
    }
    const unassignedPageButton = event.target.closest("[data-unassigned-device-page]");
    if (unassignedPageButton && state.analytics) {
      showUnassignedAnalyticsPage(state.analytics, Number(unassignedPageButton.dataset.unassignedDevicePage) || 1).catch(showError);
      return;
    }
    const roomCoverageListPageButton = event.target.closest("[data-room-coverage-list-page]");
    if (roomCoverageListPageButton && state.analytics && !roomCoverageListPageButton.disabled) {
      const current = state.analyticsRoomCoverageList?.page || 1;
      const next = current + (roomCoverageListPageButton.dataset.roomCoverageListPage === "next" ? 1 : -1);
      loadRoomCoverageSummaryPage(state.analytics, Math.max(1, next)).catch(showError);
      return;
    }
    const roomChangesButton = event.target.closest("[data-room-coverage-changes]");
    if (roomChangesButton) {
      loadRoomCoverageChanges(state.analytics, roomChangesButton.dataset.roomCoverageChanges, roomChangesButton.dataset.direction).catch(showError);
      return;
    }
    const roomCoveragePageButton = event.target.closest("[data-room-coverage-page]");
    if (roomCoveragePageButton && state.analytics) {
      loadRoomCoveragePage(
        state.analytics,
        roomCoveragePageButton.dataset.roomCoveragePage,
        Number(roomCoveragePageButton.dataset.page) || 1,
      ).catch(showError);
      return;
    }
    const roomAnomalyButton = event.target.closest("[data-room-anomaly-page]");
    const roomAnomalyAnalytics = state.analyticsRoomAnomalyAnalytics || state.analytics;
    if (roomAnomalyButton && roomAnomalyAnalytics) {
      loadRoomAnomalyPage(roomAnomalyAnalytics, roomAnomalyButton.dataset.roomAnomalyPage, Number(roomAnomalyButton.dataset.page) || 1).catch(showError);
      return;
    }
    const roomAnomalyListPage = event.target.closest("[data-room-anomaly-list-page]");
    if (roomAnomalyListPage && roomAnomalyAnalytics && !roomAnomalyListPage.disabled) {
      const current = state.analyticsRoomAnomalyList?.page || 1;
      const next = current + (roomAnomalyListPage.dataset.roomAnomalyListPage === "next" ? 1 : -1);
      loadRoomAnomalySummaryPage(roomAnomalyAnalytics, Math.max(1, next)).catch(showError);
      return;
    }
    const roomAnomalyDistributionButton = event.target.closest("[data-room-anomaly-distribution]");
    if (roomAnomalyDistributionButton && roomAnomalyAnalytics) {
      const roomKey = roomAnomalyDistributionButton.dataset.roomAnomalyDistribution;
      const current = state.analyticsRoomAnomalyDistributionPages[roomKey];
      const next = current?.page || 1;
      loadRoomSwitchDistributionPage(roomAnomalyAnalytics, roomKey, next).catch(showError);
      return;
    }
    const roomAnomalyDistributionPage = event.target.closest("[data-room-anomaly-distribution-page]");
    if (roomAnomalyDistributionPage && roomAnomalyAnalytics && !roomAnomalyDistributionPage.disabled) {
      const roomKey = roomAnomalyDistributionPage.dataset.roomKey;
      const current = state.analyticsRoomAnomalyDistributionPages[roomKey]?.page || 1;
      const next = current + (roomAnomalyDistributionPage.dataset.roomAnomalyDistributionPage === "next" ? 1 : -1);
      loadRoomSwitchDistributionPage(roomAnomalyAnalytics, roomKey, Math.max(1, next)).catch(showError);
      return;
    }
    const finalPageButton = event.target.closest("[data-final-detail-page]");
    if (finalPageButton && state.snapshotDetail.id) {
      openFinalSnapshotPage(state.snapshotDetail.id, Number(finalPageButton.dataset.finalDetailPage)).catch(showError);
      return;
    }
    if (event.target.closest("[data-export-device-analytics]")) {
      if (!state.deviceAnalytics) return showError(new Error("Сначала откройте аналитику устройства"));
      exportDeviceAnalytics().catch(showError);
      return;
    }
    if (event.target.closest("[data-export-device-analytics-txt]")) {
      try { exportDeviceAnalyticsTxt(); } catch (error) { showError(error); }
      return;
    }
    if (event.target.closest("[data-export-device-analytics-xlsx]")) {
      exportDeviceAnalyticsXlsx().catch(showError);
      return;
    }
    if (event.target.closest("[data-export-model-prefix-analytics-xlsx]")) {
      exportModelPrefixAnalyticsXlsx().catch(showError);
      return;
    }
    const moreHistoryButton = event.target.closest("[data-load-device-history]");
    if (moreHistoryButton) {
      moreHistoryButton.disabled = true;
      loadMoreDeviceHistory().catch(showError);
      return;
    }
    if (event.target.closest("[data-delete-device-history]")) {
      deleteDeviceHistory().catch(showError);
      return;
    }
    if (event.target.closest("[data-open-device-timeline]")) {
      const mac = state.deviceAnalytics?.device?.mac;
      if (!normalizeMac(mac)) return showError(new Error("У устройства нет MAC для построения хронологии"));
      openMacHistory({ dialogMac: mac }).catch(showError);
      return;
    }
    const roomButton = event.target.closest("[data-open-room-history]");
    if (roomButton) {
      const room = JSON.parse(roomButton.dataset.openRoomHistory);
      $("#detailsDialog").close();
      activateView("rooms");
      $("#roomSearch").value = "";
      $("#roomSearchResults").replaceChildren();
      const selectors = { businessUnit: "businessUnitFilter", city: "cityFilter", site: "siteFilter", floor: "floorFilter", room: "roomFilter" };
      for (const [field, id] of Object.entries(selectors)) {
        const select = $(`#${id}`);
        if ([...select.options].some((option) => option.value === room[field])) select.value = room[field];
        cascadeRoomFilters(field);
      }
      showRoomTimeline(room.key, room).catch(showError);
      return;
    }
    const link = event.target.closest("[data-search-mac]");
    if (!link) return;
    event.preventDefault();
    $("#showInventoryMacCandidates").checked = false;
    state.search = link.dataset.searchMac;
    state.page = 1;
    $("#globalSearch").value = state.search;
    $("#detailsDialog").close();
    activateView("search");
    renderDeviceTable().catch(showError);
  });
}

async function downloadOriginalSource(snapshotId, role, button) {
  button.disabled = true;
  try {
    const original = await database.getOriginalFile(snapshotId, role);
    if (!original) throw new Error(`Оригинал ${role.toUpperCase()} для этого снимок объединения отсутствует в IndexedDB`);
    const safeName = String(original.name || `${role}-source`).replace(/[\\/:*?"<>|]+/g, "_").slice(0, 180) || `${role}-source`;
    download(safeName, original.blob, original.type || "application/octet-stream");
  } finally {
    button.disabled = false;
  }
}

async function createLegacyTaskFromForm(event) {
  event.preventDefault();
  if (!isEngineerActive()) throw new Error("Создание расписания доступно только в активном инженерном сеансе");
  const form = event.currentTarget;
  const values = Object.fromEntries(new globalThis.FormData(form).entries());
  const task = await database.createLegacyScheduledTask({ name: values.name, intervalMinutes: Number(values.intervalMinutes), enabled: true });
  form.reset();
  form.elements.intervalMinutes.value = "1440";
  const current = state.legacyObservationLog;
  await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
  $("#legacyObservationStatus").textContent = `Создано расписание «${task.payload.name}». Добавьте файлы в таблице расписаний.`;
  await restoreLegacyTaskSchedulers();
}

async function queueCurrentSourceFiles() {
  if (!isEngineerActive()) throw new Error("Управление очередью доступно только в активном инженерном сеансе");
  const files = ["main", "smartroom", "ddio"].map((role) => state.sourceFiles[role]).filter(Boolean);
  if (!files.length) throw new Error("Сначала выберите Main, SmartRoom или DDIO файл для объединения");
  const tasks = await database.legacyObservationSearchPage({ kind: "scheduled_tasks" }, { limit: 1 });
  const task = tasks.rows[0];
  if (!task) throw new Error("Сначала создайте расписание в разделе «Массовое объединение данных»");
  if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; файлы не добавлены в очередь");
  const result = await database.appendLegacyTaskQueueFiles(task.id, files);
  const current = state.legacyObservationLog;
  await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
  $("#legacyObservationStatus").textContent = `В очередь «${task.payload.name || ""}» добавлено текущих файлов: ${result.queued}${result.invalid.length ? ` · пропущено: ${result.invalid.join(", ")}` : ""}`;
  await restoreLegacyTaskSchedulers();
}

async function appendLegacyFilesFromPicker(event) {
  const input = event.currentTarget;
  if (!isEngineerActive()) {
    input.value = "";
    throw new Error("Добавление файлов в очередь доступно только в активном инженерном сеансе");
  }
  const taskRecordId = state.legacyObservationLog.queueTaskId;
  state.legacyObservationLog.queueTaskId = "";
  const files = Array.from(input.files || []);
  input.value = "";
  if (!taskRecordId || !files.length) return;
  if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; файлы не добавлены в очередь");
  const result = await database.appendLegacyTaskQueueFiles(taskRecordId, files);
  const current = state.legacyObservationLog;
  await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
  const rejected = result.invalid.length ? ` · пропущено: ${result.invalid.join(", ")}` : "";
  $("#legacyObservationStatus").textContent = `В очередь добавлено файлов: ${result.queued}${rejected}. Файлы хранятся локально в этом браузере.`;
  await restoreLegacyTaskSchedulers();
}

async function legacyTaskQueueBlob(queued, { onProgress = () => {} } = {}) {
  if (queued?.contentAvailable && typeof queued.contentBase64 === "string") {
    const file = createBoundedBase64FileView(queued.contentBase64, { name: queued.filename });
    const blob = await new globalThis.Response(file.slice(0, file.size).stream(), {
      headers: { "Content-Type": "application/octet-stream" },
    }).blob();
    if (blob.size !== file.size) throw new Error("Размер восстановленного файла очереди не совпадает");
    return { filename: queued.filename, blob };
  }
  const local = await database.legacyTaskQueueLocalFile(queued?.id || "");
  if (local) {
    assertSourceFileCapacity(local.blob);
    assertBrowserHeapCapacity(local.blob.size * 2);
    return local;
  }
  const source = await database.legacySqliteSourceForTask(queued?.taskId || "");
  if (!source) throw new Error("Файл отсутствует в переносимом архиве и исходная SQLite-база недоступна в этом браузере");
  const restored = await readLegacyTaskQueueFileFromSQLite(source, queued, {
    beforeRead: (bytes) => assertBrowserHeapCapacity(bytes * 2),
    onProgress,
  });
  return restored;
}

async function downloadLegacyTaskFile(id, button) {
  if (!isEngineerActive()) throw new Error("Доступ к файлам очереди доступен только в активном инженерном сеансе");
  button.disabled = true;
  try {
    const file = await database.legacyTaskQueueFileContent(id);
    if (!file) throw new Error("Запись файла очереди не найдена");
    const restored = await legacyTaskQueueBlob(file);
    if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; скачивание отменено");
    const filename = String(restored.filename || "queued-file").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 180) || "queued-file";
    download(filename, restored.blob);
  } finally {
    button.disabled = false;
  }
}

async function analyzeLegacyTaskFile(file) {
  if (!isEngineerActive()) throw new Error("Запуск задачи доступен только в активном инженерном сеансе");
  assertSourceFileCapacity(file);
  assertBrowserHeapCapacity(estimateSha256WorkingSetBytes([file]) * 2);
  const startedAt = performance.now();
  const controller = new AbortController();
  progress(1, `Проверка ${file.name}`, "Фоновый анализ");
  const sourceDigest = await sha256File(file, {
    signal: controller.signal,
    onProgress: ({ bytesRead, totalBytes }) => progress(totalBytes ? bytesRead / totalBytes * 4 : 4, `Проверка файла: ${bytesRead.toLocaleString("ru-RU")} / ${totalBytes.toLocaleString("ru-RU")} байт`, "Фоновый анализ"),
  });
  const sheets = await listXlsxSheets(file);
  const sheetName = sheets[0] || "";
  const table = supportsBoundedTableRows(file)
    ? await readTablePreview(file, { maxRows: 100, sheetName })
    : await readTable(file, { sheetName });
  const mapping = detectSingleFileMapping(table.headers, table.rows);
  let stagedDeviceStore = null;
  let stagedHistoryPlanId = "";
  let result;
  try {
  if (table.preview && supportsBoundedTableRows(file)) {
    const stageId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
    stagedDeviceStore = createSingleAnalysisDeviceStageStore(stageId);
    result = await analyzeSingleFileBatchesIntoStore(table.headers, readTableRowBatches(file, {
      sheetName, batchSize: 500, signal: controller.signal,
      onProgress: ({ rowsRead }) => progress(Math.min(35, 4 + rowsRead / 1_000), `${file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Фоновый анализ"),
    }), { mapping, source: file.name, deviceStore: stagedDeviceStore, signal: controller.signal,
      onProgress: ({ rowsRead }) => progress(Math.min(35, 4 + rowsRead / 1_000), `${file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Фоновый анализ"),
    });
    if (stagedDeviceStore.count) {
      const enriched = await enrichStandaloneDevices(stagedDeviceStore, controller.signal, { progressStart: 35, progressEnd: 65 });
      result.enrichmentDiagnostics = enriched.diagnostics;
    } else result.enrichmentDiagnostics = { counts: {} };
    result.summary = await completeSingleFileStageSummary(stagedDeviceStore, result.summary, {
      signal: controller.signal,
      onProgress: (done) => progress(65 + done / Math.max(1, stagedDeviceStore.count) * 8, `Сводка: ${done.toLocaleString("ru-RU")} / ${stagedDeviceStore.count.toLocaleString("ru-RU")} устройств`, "Фоновый анализ"),
    });
    result.devices = await stagedDeviceStore.readPage(0, 20);
  } else if ((Array.isArray(table.rows) && table.rows.length) || table.rowsConsumed) {
    const stageId = `final-device-stage:${Date.now()}:${crypto.randomUUID()}`;
    stagedDeviceStore = createSingleAnalysisDeviceStageStore(stageId);
    try {
      const batches = !table.rowsConsumed && table.rows.length
        ? consumeStoredTableRows(table, { batchSize: 500 })
        : readTableRowBatches(file, { sheetName, batchSize: 500, signal: controller.signal });
      result = await analyzeSingleFileBatchesIntoStore(table.headers, batches, {
        mapping, source: file.name, deviceStore: stagedDeviceStore, signal: controller.signal,
        onProgress: ({ rowsRead }) => progress(Math.min(35, 4 + rowsRead / 1_000), `${file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Фоновый анализ"),
      });
      if (stagedDeviceStore.count) {
        const enriched = await enrichStandaloneDevices(stagedDeviceStore, controller.signal, { progressStart: 35, progressEnd: 65 });
        result.enrichmentDiagnostics = enriched.diagnostics;
        result.devices = await stagedDeviceStore.readPage(0, 20);
      } else result.enrichmentDiagnostics = { counts: {} };
      result.summary = await completeSingleFileStageSummary(stagedDeviceStore, result.summary, {
        signal: controller.signal,
        onProgress: (done) => progress(65 + done / Math.max(1, stagedDeviceStore.count) * 8, `Сводка: ${done.toLocaleString("ru-RU")} / ${stagedDeviceStore.count.toLocaleString("ru-RU")} устройств`, "Фоновый анализ"),
      });
    } catch (error) {
      await database.clearAnalyticsAggregateQuery(stageId).catch(() => {});
      throw error;
    }
    if (!stagedDeviceStore.count) await database.clearAnalyticsAggregateQuery(stageId);
  } else {
    result = table.preview
      ? await analyzeSingleFileBatches(table.headers, readTableRowBatches(file, {
        sheetName, batchSize: 500, signal: controller.signal,
        onProgress: ({ rowsRead }) => progress(Math.min(35, 4 + rowsRead / 1_000), `${file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Фоновый анализ"),
      }), { mapping, source: file.name, onProgress: ({ rowsRead }) => progress(Math.min(35, 4 + rowsRead / 1_000), `${file.name}: обработано ${rowsRead.toLocaleString("ru-RU")} строк`, "Фоновый анализ") })
      : analyzeSingleFile(table, { mapping, source: file.name });
    if (result.devices.length) {
      const enriched = await enrichStandaloneDevices(result.devices, controller.signal, { progressStart: 35, progressEnd: 65 });
      result.devices = enriched.devices;
      result.enrichmentDiagnostics = enriched.diagnostics;
      Object.assign(result.summary, countSingleFileDeviceFields(result.devices));
    }
  }
  if (!isEngineerActive()) throw new Error("Инженерный сеанс завершился до сохранения результата задачи");
  const processedAt = new Date().toISOString();
  const observationDate = fileObservationDate(file, table.workbookCreatedAt, table.workbookModifiedAt);
  const createdAt = observationDate.date || processedAt;
  const sourceKey = buildSourceKey({ strategy: "NO_EXPANSION", files: { main: file }, mappings: { main: mapping, smartroom: {}, ddio: {} }, sourceDigests: { main: sourceDigest } });
  let finalSnapshotId = "";
  const stagedComparison = stagedDeviceStore?.count
    ? await prepareStagedInventoryComparison(stagedDeviceStore, createdAt, {
      signal: controller.signal,
      onProgress: (done) => progress(73 + done / Math.max(1, stagedDeviceStore.count) * 8, `Inventory: ${done.toLocaleString("ru-RU")} / ${stagedDeviceStore.count.toLocaleString("ru-RU")} устройств`, "Фоновый анализ"),
    })
    : null;
  stagedHistoryPlanId = stagedComparison?.historyPlanId || "";
  if (stagedDeviceStore?.count) result.devices = await stagedDeviceStore.readPage(0, 20);
  if (!isEngineerActive()) throw new Error("Инженерный сеанс завершился до сохранения результата задачи");
  const savedAnalysis = await database.saveSingleAnalysis({
    filename: file.name, sheetName, result, deviceStore: stagedDeviceStore?.count ? stagedDeviceStore : null, processedAt,
    onProgress: ({ completed, total, phase }) => progress(81 + (total ? completed / total : phase === "complete" ? 1 : 0) * 4, `Сохранение анализа: ${(completed || 0).toLocaleString("ru-RU")} / ${(total || 0).toLocaleString("ru-RU")} устройств`, "Фоновый анализ"),
  });
  const previewDevices = result.devices.slice(0, 20);
  try {
  if (stagedDeviceStore?.count || result.devices.length) {
    const comparison = stagedDeviceStore?.count ? null : await compareInventoryObservationFromDatabase(result.devices, createdAt);
    if (!isEngineerActive()) throw new Error("Инженерная сессия завершилась до сохранения результата задачи");
    const finalSnapshot = await database.saveFinal({
      name: `Scheduled task: ${file.name}`, snapshotType: SINGLE_ANALYSIS_SNAPSHOT_TYPE, sourceKey, createdAt,
      processingTimeMs: Math.max(0, Math.round(performance.now() - startedAt)),
      ...(stagedDeviceStore?.count ? {
        stagedDeviceQueryId: stagedDeviceStore.queryId,
        stagedDeviceCount: stagedDeviceStore.count,
        historyPlanId: stagedComparison.historyPlanId,
        historyPlanEventCount: stagedComparison.historyPlanEventCount,
      } : { devices: result.devices, comparison }),
      diagnostics: { ...result.enrichmentDiagnostics, singleFile: result.diagnostics, ...(stagedComparison ? { historyComparison: stagedComparison.historyComparison } : {}) },
      sourceFiles: [{ role: "main", name: file.name, size: file.size, lastModified: file.lastModified || 0, date: observationDate }],
      originalFiles: [{ role: "main", file }],
      activate: false,
      updateInventory: true,
      consumeDevices: true,
      onProgress: ({ phase, completedDevices = 0, totalDevices = 0, completed = 0, total = 0 }) => {
        if (phase === "history") progress(85 + (total ? completed / total : 1) * 3, `History: ${completed.toLocaleString("ru-RU")} / ${total.toLocaleString("ru-RU")} событий`, "Фоновый анализ");
        else if (phase === "chunk" || phase === "complete") progress(88 + (totalDevices ? completedDevices / totalDevices : 1) * 11, `снимок объединения: ${completedDevices.toLocaleString("ru-RU")} / ${totalDevices.toLocaleString("ru-RU")} устройств`, "Фоновый анализ");
      },
    });
    finalSnapshotId = finalSnapshot.id;
  }
  } catch (error) {
    if (savedAnalysis) await database.deleteSingleAnalysis(savedAnalysis.id).catch(() => {});
    throw error;
  }
  if (!isEngineerActive()) throw new Error("Инженерная сессия завершилась до сохранения результата задачи");
  if (finalSnapshotId) await database.attachSingleAnalysisSnapshot(savedAnalysis.id, finalSnapshotId);
  result.singleAnalysisId = savedAnalysis.id;
  result.devices = previewDevices;
  progress(100, `Завершён анализ ${file.name}`, "Фоновый анализ");
  return { processedAt, finalSnapshotId, analysis: result };
  } finally {
    if (stagedHistoryPlanId) await database.clearAnalyticsAggregateQuery(stagedHistoryPlanId).catch(() => {});
    if (stagedDeviceStore?.count) await database.clearAnalyticsAggregateQuery(stagedDeviceStore.queryId).catch(() => {});
  }
}

async function runLegacyScheduledTask(id, button = null, { scheduled = false } = {}) {
  if (!isEngineerActive()) throw new Error("Запуск задачи доступен только в активном инженерном сеансе");
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    const summary = await scheduledBatchQueue.enqueue(async () => {
      if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; запуск задачи отменён");
      const task = await database.legacyScheduledTask(id);
      if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; запуск задачи отменён");
      if (!task) {
        state.legacyTaskSchedulers.get(id)?.stop({ notify: false });
        state.legacyTaskSchedulers.delete(id);
        throw new Error("Импортированное расписание не найдено");
      }
      if (scheduled && !task.payload.enabled) throw new Error("Расписание выключено");
      const summary = await runLegacyTaskQueue(String(task.payload.id || id), {
        loadPage: (taskId, options) => database.legacyTaskQueuePage(taskId, options),
        updateItem: (itemId, patch) => {
          if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; состояние очереди не изменено");
          return database.updateLegacyTaskQueueFile(itemId, patch);
        },
        processItem: async (item) => {
          if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; обработка очереди остановлена");
          const queued = await database.legacyTaskQueueFileContent(item.id);
          if (!queued || queued.taskId !== String(task.payload.id || id)) throw new Error("Файл отсутствует в переносимом архиве или не относится к этому расписанию");
          const retainedBase64 = queued.contentAvailable && typeof queued.contentBase64 === "string";
          const restored = retainedBase64 ? null : await legacyTaskQueueBlob(queued, { onProgress: ({ readChars, totalChars }) => { $("#legacyObservationStatus").textContent = `Чтение ${queued.filename}: ${Math.round(readChars / totalChars * 100)}% из исходной SQLite-базы`; } });
          const filename = String(restored?.filename || queued.filename || "queued-file.csv").replace(/[\\/:*?\"<>|]+/g, "_").slice(0, 180) || "queued-file.csv";
          let file;
          if (retainedBase64) {
            file = createBoundedBase64FileView(queued.contentBase64, { name: filename, lastModified: Date.now() });
          } else file = new globalThis.File([restored.blob], filename, { lastModified: Date.now() });
          const result = await analyzeLegacyTaskFile(file);
          return {
            processedAt: result.processedAt,
            result: { processedAt: result.processedAt, finalSnapshotId: result.finalSnapshotId, valid: result.analysis.summary.valid, invalid: result.analysis.summary.invalid },
          };
        },
        onProgress: ({ processed, done, errors, filename }) => {
          $("#legacyObservationStatus").textContent = `Расписание «${task.payload.name || ""}»: ${filename} · обработано ${processed}, успешно ${done}, ошибок ${errors}`;
        },
      });
      if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; результат очереди не сохранён");
      const lastRunAt = new Date().toISOString();
      const nextRunAt = new Date(Date.now() + Math.max(1, Number(task.payload.intervalMinutes) || 1) * 60_000).toISOString();
      if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; результат очереди не сохранён");
      await database.updateLegacyScheduledTaskRun(id, lastRunAt, nextRunAt);
      if (!scheduled) state.legacyTaskSchedulers.get(id)?.start({ intervalMinutes: Math.max(1, Number(task.payload.intervalMinutes) || 1), repeatDaily: true, firstRunAt: nextRunAt });
      state.analytics = null;
      await refreshDatabaseState();
      return summary;
    });
    const current = state.legacyObservationLog;
    await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
    $("#legacyObservationStatus").textContent += ` · задача выполнена: ${summary.processed} файлов, успешно ${summary.done}, ошибок ${summary.errors}`;
  } finally {
    if (button) button.disabled = false;
  }
}

async function toggleLegacyScheduledTask(id, button) {
  if (!isEngineerActive()) throw new Error("Управление расписанием доступно только в активном инженерном сеансе");
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    const task = await database.legacyScheduledTask(id);
    if (!isEngineerActive()) throw new Error("Инженерная сессия завершена; расписание не изменено");
    if (!task) throw new Error("Импортированное расписание не найдено");
    const enabled = !Boolean(task.payload.enabled);
    if (!await database.updateLegacyScheduledTaskEnabled(id, enabled)) throw new Error("Не удалось сохранить состояние расписания");
    if (!enabled) {
      state.legacyTaskSchedulers.get(id)?.stop({ notify: false });
      state.legacyTaskSchedulers.delete(id);
    } else {
      await restoreLegacyTaskSchedulers();
    }
    const current = state.legacyObservationLog;
    await loadLegacyObservationLog({ filters: current.filters, cursor: null, previous: [] });
  } finally {
    if (button) button.disabled = false;
  }
}

async function restoreLegacyTaskSchedulers() {
  if (!isEngineerActive()) {
    for (const scheduler of state.legacyTaskSchedulers.values()) scheduler.stop({ notify: false });
    state.legacyTaskSchedulers.clear();
    return 0;
  }
  let restored = 0;
  let cursor = null;
  do {
    const page = await database.legacyObservationSearchPage({ kind: "scheduled_tasks" }, { cursor, limit: 100 });
    if (!isEngineerActive()) {
      for (const scheduler of state.legacyTaskSchedulers.values()) scheduler.stop({ notify: false });
      state.legacyTaskSchedulers.clear();
      return restored;
    }
    for (const task of page.rows) {
      if (!isEngineerActive()) break;
      const id = String(task.id || "");
      const taskId = String(task.payload?.id || "");
      if (!id || !taskId || !task.payload?.enabled || state.legacyTaskSchedulers.has(id)) continue;
      let queueCursor = null;
      let runnable = false;
      const sqliteSource = await database.legacySqliteSourceForTask(taskId);
      if (!isEngineerActive()) break;
      do {
        const queuePage = await database.legacyTaskQueuePage(taskId, { after: queueCursor, limit: 20 });
        if (!isEngineerActive()) break;
        for (const item of queuePage.rows) {
          if (!isEngineerActive()) break;
          if (item.payload?.contentAvailable || (sqliteSource && item.payload?.contentRetainedInSourceDatabase)) { runnable = true; break; }
          if (await database.legacyTaskQueueLocalFile(item.id)) { runnable = true; break; }
        }
        if (!isEngineerActive()) break;
        if (runnable) break;
        if (!queuePage.hasMore) break;
        queueCursor = queuePage.nextCursor;
      } while (queueCursor);
      if (!isEngineerActive()) break;
      if (!runnable) continue;
      if (!isEngineerActive()) break;
      const scheduler = createDailyScheduler({
        run: () => runLegacyScheduledTask(id, null, { scheduled: true }),
        onStatus: ({ phase, nextAt }) => {
          $("#legacyObservationStatus").textContent = `Расписание «${task.payload.name || ""}»: ${phase}${nextAt ? ` · следующий запуск ${nextAt.toLocaleString("ru-RU")}` : ""}`;
        },
      });
      state.legacyTaskSchedulers.set(id, scheduler);
      restored += 1;
      const parsedNext = Date.parse(task.payload.nextRunAt || "");
      const firstRunAt = Number.isFinite(parsedNext) ? new Date(parsedNext) : new Date();
      scheduler.start({ intervalMinutes: Math.max(1, Number(task.payload.intervalMinutes) || 1), repeatDaily: true, firstRunAt });
    }
    if (!page.hasMore) break;
    cursor = page.nextCursor;
  } while (cursor);
  if (!isEngineerActive()) {
    for (const scheduler of state.legacyTaskSchedulers.values()) scheduler.stop({ notify: false });
    state.legacyTaskSchedulers.clear();
    return 0;
  }
  if (restored) $("#databaseStatus").textContent += ` · активных legacy-расписаний: ${restored} (работают, пока страница открыта)`;
}

async function bootstrap() {
  bindEvents();
  initializeVirtualTables(document);
  installTableSorter(document);
  const cachedStatus = readDatabaseStatusCache();
  if (cachedStatus) {
    $("#databaseStatus").textContent = `${cachedStatus.snapshotCount} снимок объединения · ${cachedStatus.activeFinalCount.toLocaleString("ru-RU")} в активном снимке объединения · последний сохранённый счётчик`;
  }
  await database.open();
  initializeOptionalHostConnection();
  await loadExternalVendorApiSettings();
  await loadNotificationApiSettings();
  await initializeEngineeringMode();
  await restoreWorkspaceState();
  await loadAnalyticsDashboardSettings();
  const cachedArchiveIds = await database.getSetting("analyticsAttachedArchiveIds", []);
  state.analyticsArchiveFileIds = await database.availableAnalyticsArchiveIds(cachedArchiveIds);
  state.sourceMappingPreferences = normalizeSourceMappingPreferences(await database.getSetting("sourceMappingPreferences", {}));
  await restoreWorkspaceSourceHandles().catch(showError);
  await restoreWorkspaceBatchDirectories().catch(showError);
  state.legacyWorkspaceSources = normalizeLegacyWorkspaceFiles(await database.getSetting("legacyAppSetting:sourceFiles", []));
  renderLegacyWorkspaceSources();
  const savedVendorDetectorSettings = await database.getSetting("vendorDetectorSettings", null);
  const importedVendorDetectorSettings = savedVendorDetectorSettings
    ? null
    : legacyVendorDetectorSettings(await database.getSetting("legacyAppSetting:vendor_detector", null));
  state.vendorDetectorSettings = normalizeVendorDetectorSettings(savedVendorDetectorSettings || importedVendorDetectorSettings || DEFAULT_VENDOR_DETECTOR_SETTINGS);
  if (importedVendorDetectorSettings) await database.setSetting("vendorDetectorSettings", importedVendorDetectorSettings);
  applyVendorDetectorSettings(state.vendorDetectorSettings);
  const savedHistoryEnrichmentSettings = await database.getSetting("historyEnrichmentSettings", null);
  const importedHistoryEnrichmentSettings = savedHistoryEnrichmentSettings
    ? null : await database.getSetting("legacyAppSetting:historyEnrichment", null);
  state.historyEnrichmentSettings = normalizeHistoryEnrichmentSettings(
    savedHistoryEnrichmentSettings || importedHistoryEnrichmentSettings || DEFAULT_HISTORY_ENRICHMENT_SETTINGS,
  );
  if (importedHistoryEnrichmentSettings) await database.setSetting("historyEnrichmentSettings", state.historyEnrichmentSettings);
  applyHistoryEnrichmentSettings(state.historyEnrichmentSettings);
  state.ipEnrichmentSettings = normalizeIpEnrichmentSettings(await database.getSetting("ipEnrichmentSettings", DEFAULT_IP_ENRICHMENT_SETTINGS));
  applyIpEnrichmentSettings(state.ipEnrichmentSettings);
  const savedEnrichmentStrategy = await database.getSetting("enrichmentStrategy", "NO_EXPANSION");
  const strategyInput = document.querySelector('input[name="strategy"][value="NO_EXPANSION"]');
  if (strategyInput) strategyInput.checked = true;
  if (savedEnrichmentStrategy !== "NO_EXPANSION") await database.setSetting("enrichmentStrategy", "NO_EXPANSION");
  applyEnrichmentFieldSettings(await database.getSetting("enrichmentFieldSettings", DEFAULT_ENRICHMENT_FIELD_SETTINGS));
  applyComparisonSettings(await database.getSetting("comparisonSettings", DEFAULT_COMPARISON_SETTINGS));
  applyOuiFormatSettings(await database.getSetting("ouiFormats", DEFAULT_OUI_FORMATS));
  state.changeReportSettings = normalizeChangeReportSettings(await database.getSetting("changeReportSettings", {}));
  if (state.changeReportSettings.mode === "period" && (!state.changeReportSettings.from || !state.changeReportSettings.to)) {
    state.changeReportSettings = { ...state.changeReportSettings, ...defaultChangeReportRange() };
    await database.setSetting("changeReportSettings", state.changeReportSettings);
  }
  applyChangeReportControls();
  const finalRecovery = await database.recoverActiveSnapshot();
  let localTheme = "";
  try { localTheme = globalThis.localStorage?.getItem("mac-analyzer-theme") || ""; } catch { /* Use IndexedDB or the system preference. */ }
  const databaseTheme = await database.getSetting("theme", "");
  const importedLegacyTheme = legacyThemeChoice(await database.getSetting("legacyAppSetting:theme", ""));
  applyTheme(resolveThemeChoice(databaseTheme, localTheme, importedLegacyTheme
    ? importedLegacyTheme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches));
  await refreshDatabaseState({ synchronizeArchive: false, verifyFinalIntegrity: "keys", startup: true });
  if (finalRecovery.recovered && finalRecovery.snapshotId) {
    $("#databaseStatus").textContent += " · активный снимок объединения восстановлен";
  } else if (finalRecovery.unavailable) {
    $("#databaseStatus").textContent += " · активный снимок объединения недоступен";
  }
  $("#progressPanel").hidden = true;
  const requestedView = location.hash.slice(1);
  const allowedViews = workspaceStateOptions().views;
  const initial = allowedViews.includes(requestedView) ? requestedView : state.workspaceView;
  const initialView = $(`#${initial}View`) && canAccessView(initial, isEngineerActive()) ? initial : "search";
  initializeLazyTabs($$(".view"), initialView);
  activateView(initialView);
  document.documentElement.dataset.appReady = "true";
  bundledOuiInitialization = Promise.all([ensureBundledOui({ reportProgress: false }), loadBundledIeeeIndex()]);
  bundledOuiInitialization.catch(showError);
  const maintenance = async () => {
    if (await restoreDataDirectoryArchive({ skipUnchanged: true })) {
      await refreshDatabaseState({ synchronizeArchive: false, verifyFinalIntegrity: "keys", startup: true });
    }
    await renderMacOptions();
    await renderIpMappings();
    await renderLocalArchiveList(true);
    await refreshDataDirectoryControls();
    await restoreLegacyTaskSchedulers();
    await database.clearExpiredAnalyticsAggregateQueries("switch-ip-report:");
    await database.clearExpiredAnalyticsAggregateQueries("final-device-stage:", Date.now() - 60 * 60 * 1000);
  };
  globalThis.setTimeout(() => maintenance().catch(showError), 0);
}

function initializeOptionalHostConnection() {
  const status = $("#optionalHostConnectionStatus");
  if (!status || !optionalHostDatabaseExportHref(globalThis.location)) return;
  status.hidden = false;
  status.textContent = "SQLite optional host: подключение…";
  loadOptionalHostDatabaseConnection().then((connection) => {
    if (!connection) return;
    status.dataset.connection = connection.healthy ? "connected" : "warning";
    status.textContent = connection.healthy
      ? `SQLite optional host: подключена · снимок объединения ${connection.finalCount.toLocaleString("ru-RU")} · Inventory ${connection.inventoryCount.toLocaleString("ru-RU")}`
      : "SQLite optional host: подключена, требуется проверка базы";
  }).catch(() => {
    status.dataset.connection = "unavailable";
    status.textContent = "SQLite optional host: нет связи";
  });
}

bootstrap().catch(showError);

export { executeEnrichment, pairBatchFiles };

