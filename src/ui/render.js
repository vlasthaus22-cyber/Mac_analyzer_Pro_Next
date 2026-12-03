import { csvQuote } from "../core/csv-cell.js";
import { formatWeekRangeLabel } from "../core/analytics.js";
import { isCriticalHistoryChange } from "../core/change-categories.js";
import { identityTokens } from "../core/identity.js";
import { inventoryCellText, visibleInventoryColumns } from "../core/inventory-columns.js";
import { firstMac, keyText, normalizeMac, text } from "../core/normalize.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const IDENTITY_CANDIDATE_FIELDS = Object.freeze([
  ["id", "Внутренний ID"], ["deviceId", "Device ID"], ["serial", "Серийный номер"],
  ["mac", "MAC"], ["alternateMacs", "Дополнительные MAC"], ["hostname", "Hostname"],
  ["manufacturer", "Производитель"], ["model", "Модель"], ["room", "Помещение"], ["address", "Адрес"],
]);

export function identityCandidateComparisonMarkup(incoming, candidates = [], { incomingLabel = "Новая запись" } = {}) {
  const candidateValue = (device, field) => {
    const value = device?.[field];
    const normalized = Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value ?? "").trim();
    return normalized.length > 300 ? `${normalized.slice(0, 300)}… (показана часть)` : normalized;
  };
  const identityLabel = (device) => IDENTITY_CANDIDATE_FIELDS.slice(0, 4).map(([field]) => candidateValue(device, field)).filter(Boolean).join(" · ");
  return candidates.map((candidate, index) => {
    const candidateIdentity = identityLabel(candidate) || `Кандидат ${index + 1}`;
    const evidenceRows = IDENTITY_CANDIDATE_FIELDS.map(([field, label]) => {
      const incomingValue = candidateValue(incoming, field);
      const candidateFieldValue = candidateValue(candidate, field);
      if (!incomingValue && !candidateFieldValue) return "";
      return `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(incomingValue || "—")}</td><td>${escapeHtml(candidateFieldValue || "—")}</td></tr>`;
    }).filter(Boolean).join("");
    return `<details class="identity-candidate"><summary>${escapeHtml(candidateIdentity)}</summary><div class="table-scroll"><table class="data-table"><thead><tr><th>Поле</th><th>${escapeHtml(incomingLabel)}</th><th>Кандидат</th></tr></thead><tbody>${evidenceRows}</tbody></table></div></details>`;
  }).join("");
}

export function identityConflictDetails(conflicts = [], totalCount = null) {
  const identityConflicts = conflicts.filter((item) => item.field === "identity");
  if (!identityConflicts.length) return "";
  const preview = identityConflicts.slice(0, 20);
  const total = Number.isFinite(Number(totalCount)) ? Math.max(identityConflicts.length, Number(totalCount)) : identityConflicts.length;
  const overflow = preview.some((item) => item.overflow === true);
  return `<details class="notice"><summary>Конфликты идентификаторов: ${total.toLocaleString("ru-RU")}</summary><p>Для сопоставления выбран сильнейший идентификатор; проверьте конфликтующие значения. Показаны первые ${preview.length} из ${total.toLocaleString("ru-RU")}.</p>${overflow ? "<p>Для некоторых конфликтов список альтернатив ограничен; в диагностике отмечено переполнение.</p>" : ""}<div class="table-scroll"><table class="data-table"><thead><tr><th>Источник</th><th>Строка</th><th>Выбрано</th><th>Конфликтующее значение</th></tr></thead><tbody>${preview.map((item) => `<tr><td>${escapeHtml(item.source || "—")}</td><td>${escapeHtml(item.row || "—")}</td><td>${escapeHtml(item.selected || "—")}</td><td>${escapeHtml(item.alternative || "—")}${item.overflow ? " <strong>· список сокращён</strong>" : ""}</td></tr>`).join("")}</tbody></table></div></details>`;
}

export function finalHistoryComparisonDetails(summary = null) {
  const ambiguousCount = Math.max(0, Number(summary?.ambiguousCount) || 0);
  const identityConflictCount = Math.max(0, Number(summary?.identityConflictCount) || 0);
  if (!ambiguousCount && !identityConflictCount) return "";
  const samples = Array.isArray(summary?.diagnosticSamples) ? summary.diagnosticSamples.slice(0, 20) : [];
  const truncated = Math.max(0, Number(summary?.diagnosticSamplesTruncated) || 0);
  const sampleRows = samples.map((sample) => {
    const type = sample.type === "identity-conflict" ? "Конфликт сильных идентификаторов" : "Неоднозначное совпадение";
    const related = Array.isArray(sample.alternatives) ? sample.alternatives : Array.isArray(sample.candidates) ? sample.candidates : [];
    const relatedText = `${related.join(", ") || "—"}${Number(sample.alternativesTruncated ?? sample.candidatesTruncated) > 0 ? ` · ещё ${Number(sample.alternativesTruncated ?? sample.candidatesTruncated).toLocaleString("ru-RU")}` : ""}`;
    return `<tr><td>${escapeHtml(type)}</td><td>${escapeHtml(sample.identity || "—")}</td><td>${escapeHtml(relatedText)}</td></tr>`;
  }).join("");
  const details = sampleRows
    ? `<details><summary>Примеры unresolved identity: ${samples.length.toLocaleString("ru-RU")}${truncated ? ` · ещё ${truncated.toLocaleString("ru-RU")} не показано` : ""}</summary><div class="table-scroll"><table class="data-table"><thead><tr><th>Диагностика</th><th>Текущая запись</th><th>Кандидаты Previous снимок объединения</th></tr></thead><tbody>${sampleRows}</tbody></table></div></details>`
    : "";
  return `<section class="notice"><p>Сверка с предыдущим снимком объединения: неоднозначных идентичностей ${ambiguousCount.toLocaleString("ru-RU")}, конфликтов сильных идентификаторов ${identityConflictCount.toLocaleString("ru-RU")}. Эти строки не создали ложные события добавления или отсутствия.</p>${details}</section>`;
}

export function excelColumnLabel(index) {
  if (!Number.isInteger(index) || index < 0) return "";
  let value = index + 1;
  let label = "";
  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(65 + value % 26) + label;
    value = Math.floor(value / 26);
  }
  return label;
}

export function download(name, content, type = "application/octet-stream") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csv(rows, columns) {
  return [columns.map((column) => csvQuote(column.label)).join(";"), ...rows.map((row) => columns.map((column) => csvQuote(row[column.key])).join(";"))].join("\r\n");
}

export function renderSelect(select, items, selected = "", emptyLabel = "Выберите") {
  select.innerHTML = `<option value="">${escapeHtml(emptyLabel)}</option>${items.map((item) => {
    const value = typeof item === "string" ? item : item.value;
    const label = typeof item === "string" ? item : item.label;
    return `<option value="${escapeHtml(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(label)}</option>`;
  }).join("")}`;
}

export function paginationSummary({ page = 1, pages = 1, items = [], total = 0 } = {}) {
  return `Страница ${Number(page).toLocaleString("ru-RU")} из ${Number(pages).toLocaleString("ru-RU")} · на странице ${items.length.toLocaleString("ru-RU")} · всего найдено ${Number(total).toLocaleString("ru-RU")}`;
}

export const HISTORY_LOG_COLUMNS = Object.freeze([
  { key: "timestamp", label: "Дата и время" },
  { key: "type", label: "Тип" },
  { key: "field", label: "Поле" },
  { key: "oldValue", label: "Было" },
  { key: "newValue", label: "Стало" },
  { key: "source", label: "Источник" },
  { key: "manufacturer", label: "Производитель" },
  { key: "model", label: "Модель" },
  { key: "address", label: "Адрес" },
  { key: "room", label: "Помещение" },
  { key: "mac", label: "MAC" },
]);

const HISTORY_LOG_DEFAULT_WIDTHS = Object.freeze({
  timestamp: 165, type: 110, field: 150, oldValue: 250, newValue: 250, source: 150,
  manufacturer: 170, model: 150, address: 170, room: 130, mac: 170,
});

export function defaultHistoryLogColumnWidths() {
  return { ...HISTORY_LOG_DEFAULT_WIDTHS };
}

export function normalizedHistoryLogColumns(value) {
  const permitted = new Set(HISTORY_LOG_COLUMNS.map(({ key }) => key));
  const selected = Array.isArray(value) ? [...new Set(value.filter((key) => permitted.has(key)))] : [];
  return selected.length ? HISTORY_LOG_COLUMNS.filter(({ key }) => selected.includes(key)).map(({ key }) => key)
    : HISTORY_LOG_COLUMNS.map(({ key }) => key);
}

export function normalizedHistoryLogColumnWidths(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return Object.fromEntries(HISTORY_LOG_COLUMNS.map(({ key }) => {
    const parsed = Number(source[key]);
    return [key, Number.isFinite(parsed) && parsed > 0
      ? Math.max(80, Math.min(600, Math.round(parsed)))
      : HISTORY_LOG_DEFAULT_WIDTHS[key]];
  }));
}

function historyLogDisplayValue(row = {}, key) {
  const device = row.device || {};
  return ({
    timestamp: row.timestamp || row.createdAt || "",
    type: row.type || "modified",
    field: row.label || row.field || "—",
    oldValue: row.oldValue ?? row.before ?? "—",
    newValue: row.newValue ?? row.after ?? "—",
    source: row.source || "—",
    manufacturer: device.manufacturer || device.vendor || "—",
    model: device.model || "—",
    address: device.address || device.physicalAddress || "—",
    room: device.room || "—",
    mac: firstMac(row.mac, device.mac, device.macFormatted, device.mac_formatted) || "—",
  })[key] ?? "";
}

export function createHistoryLogColumnWidthOptimizer(selectedColumns = HISTORY_LOG_COLUMNS.map(({ key }) => key)) {
  const selected = new Set(normalizedHistoryLogColumns(selectedColumns));
  const longest = Object.fromEntries(HISTORY_LOG_COLUMNS.map(({ key, label }) => [key, label.length]));
  let finished = false;
  return {
    add(row) {
      if (finished) throw new Error("Подбор ширины истории уже завершён");
      for (const key of selected) longest[key] = Math.max(longest[key], String(historyLogDisplayValue(row, key) ?? "").length);
    },
    finish() {
      finished = true;
      const widths = defaultHistoryLogColumnWidths();
      for (const key of selected) widths[key] = Math.max(80, Math.min(600, Math.ceil(longest[key] * 8 + 36)));
      return widths;
    },
  };
}

export function optimizedHistoryLogColumnWidths(rows = [], selectedColumns = HISTORY_LOG_COLUMNS.map(({ key }) => key)) {
  const optimizer = createHistoryLogColumnWidthOptimizer(selectedColumns);
  for (const row of rows) optimizer.add(row);
  return optimizer.finish();
}

export function historyLogColumnControls(selected = HISTORY_LOG_COLUMNS.map(({ key }) => key), widths = null) {
  const visible = new Set(normalizedHistoryLogColumns(selected));
  const columnWidths = normalizedHistoryLogColumnWidths(widths);
  return `<button class="button secondary" type="button" data-history-log-width-optimize>Автоширина</button><button class="button secondary" type="button" data-history-log-width-reset>Сбросить ширину</button>${HISTORY_LOG_COLUMNS.map(({ key, label }) => `<label><input type="checkbox" name="columns" value="${key}" data-history-log-column ${visible.has(key) ? "checked" : ""}> ${escapeHtml(label)}<input type="number" min="80" max="600" step="10" aria-label="Ширина столбца ${escapeHtml(label)}, пикселей" data-history-log-width="${key}" value="${columnWidths[key]}"></label>`).join("")}`;
}

export function historyLogContent(rows = [], selectedColumns = HISTORY_LOG_COLUMNS.map(({ key }) => key), selectedIds = new Set(), widths = null, canManage = false) {
  if (!rows.length) return '<p class="empty">По выбранным условиям событий нет.</p>';
  const columns = normalizedHistoryLogColumns(selectedColumns).map((key) => HISTORY_LOG_COLUMNS.find((column) => column.key === key));
  const columnWidths = normalizedHistoryLogColumnWidths(widths);
  const groups = new Map();
  for (const row of rows) {
    const device = row.device || {};
    const mac = firstMac(row.mac, device.mac, device.macFormatted, device.mac_formatted) || "MAC не указан";
    if (!groups.has(mac)) groups.set(mac, []);
    groups.get(mac).push({ row, device });
  }
  const macCell = (row, device) => {
    const mac = escapeHtml(firstMac(row.mac, device.mac, device.macFormatted, device.mac_formatted) || "—");
    const field = String(row.field || "");
    const label = String(row.label || "");
    const isSwitchIpChange = field === "switchIp" || /IP коммутатора/i.test(label);
    const possibleIps = [...new Set([...(Array.isArray(row.possibleIps) ? row.possibleIps : []), ...(Array.isArray(device.possibleIps) ? device.possibleIps : [])].map((value) => String(value || "").trim()).filter(Boolean))];
    if (!isSwitchIpChange || !possibleIps.length) return mac;
    const note = `В DDIO указаны возможные IP: ${possibleIps.join(", ")}${row.possibleIpsTruncated || device.possibleIpsTruncated ? ", список не полный" : ""}. Это подсказка для IP коммутатора, она не изменяет подтверждённый IP устройства.`;
    return `${mac} <abbr class="ddio-ip-marker" title="${escapeHtml(note)}" aria-label="${escapeHtml(note)}">?</abbr>`;
  };
  const selectionColumn = canManage ? '<col style="width:44px">' : "";
  const selectionHeader = canManage ? '<th aria-label="Выбор"></th>' : "";
  return [...groups].map(([mac, events]) => `<details class="panel history-log-group" open><summary>${escapeHtml(mac)} · ${events.length.toLocaleString("ru-RU")} событий</summary><div class="table-scroll"><table class="data-table history-log-table" data-virtual-scroll="true"><colgroup>${selectionColumn}${columns.map(({ key }) => `<col data-history-log-column-width="${key}" style="width:${columnWidths[key]}px">`).join("")}</colgroup><thead><tr>${selectionHeader}${columns.map(({ label, key }) => `<th data-history-log-column-width="${key}">${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${events.map(({ row, device }) => {
    const deviceId = device.internalDeviceId || device.deviceId || row.deviceId || mac;
    return `<tr data-device-context-row data-device-id="${escapeHtml(deviceId)}" data-history-event-row data-history-event-mac="${escapeHtml(mac)}" tabindex="0" aria-label="Контекстные действия для ${escapeHtml(mac)}">${canManage ? `<td><input type="checkbox" data-history-event-select="${escapeHtml(String(row.id))}" aria-label="Выбрать событие ${escapeHtml(String(row.id))}" ${selectedIds.has(String(row.id)) ? "checked" : ""}></td>` : ""}${columns.map(({ key }) => {
      const value = key === "mac" ? mac : String(historyLogDisplayValue({ ...row, device }, key) ?? "");
      return `<td data-history-log-column-width="${key}" data-device-field="${key}" data-device-field-value="${escapeHtml(value)}">${key === "mac" ? macCell(row, device) : escapeHtml(value)}</td>`;
    }).join("")}</tr>`;
  }).join("")}</tbody></table></div></details>`).join("");
}

export function setHistoryLogGroupsOpen(container, open) {
  const groups = container?.querySelectorAll?.(".history-log-group") || [];
  for (const group of groups) group.open = Boolean(open);
  return groups.length;
}

export function legacyObservationLogContent(rows = [], selectedIds = new Set(), queueSummaries = new Map(), canManage = false) {
  if (!rows.length) return '<p class="empty">По выбранным условиям записей нет.</p>';
  const payloadValue = (observation, names) => {
    const payload = observation?.payload && typeof observation.payload === "object" ? observation.payload : {};
    const sources = [payload, payload.decodedPayload, payload.device, payload.current_state].filter((value) => value && typeof value === "object");
    for (const source of sources) for (const name of names) if (source[name] !== null && source[name] !== undefined && String(source[name]).trim()) return source[name];
    return "";
  };
  const cell = (value) => escapeHtml(value || "—");
  return `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr>${canManage ? "<th></th>" : ""}<th>Дата</th><th>Таблица</th><th>Задача / файл</th><th>Состояние</th><th>Детали</th><th>Действия</th><th>MAC</th><th>Производитель</th><th>Модель</th><th>IP</th><th>Адрес</th><th>Помещение</th><th>Коммутатор</th><th>Источник</th></tr></thead><tbody>${rows.map((item) => {
    const id = String(item.id || "");
    const label = ({ mac_history: "MAC history", resolved_device_history: "Resolved device history", vendor_model_history: "Vendor/model history", app_logs: "Журнал приложения", history_loads: "История загрузок", analysis_history: "История анализа", performance_metrics: "Производительность", daily_stats: "Daily statistics", exports: "История экспорта", scheduled_tasks: "Scheduled tasks", task_file_queue: "Task file queue" })[item.kind] || item.kind;
    const rawName = payloadValue(item, ["name", "filename"]);
    const name = ["history_loads", "analysis_history", "exports"].includes(item.kind)
      ? String(rawName || "").split(/[\\/]/).filter(Boolean).at(-1) || ""
      : rawName;
    const status = payloadValue(item, ["status"])
      || (item.kind === "exports" ? payloadValue(item, ["formatType"]) : "")
      || (item.kind === "scheduled_tasks" ? (Boolean(payloadValue(item, ["enabled"])) ? "Включено" : "Выключено") : "");
    const queueResult = payloadValue(item, ["result"]);
    const queueResultSummary = queueResult && typeof queueResult === "object" && Number.isFinite(Number(queueResult.valid))
      ? ` · устройств: ${Number(queueResult.valid)}; строк с ошибками: ${Number(queueResult.invalid) || 0}` : "";
    const taskQueueSummary = item.kind === "scheduled_tasks" ? queueSummaries.get(String(payloadValue(item, ["id"]) || "")) : null;
    const taskQueueSummaryText = taskQueueSummary
      ? ` · очередь: ${Number(taskQueueSummary.pending || 0).toLocaleString("ru-RU")} ждёт / ${Number(taskQueueSummary.done || 0).toLocaleString("ru-RU")} готово / ${Number(taskQueueSummary.error || 0).toLocaleString("ru-RU")} ошибок`
      : "";
    const importedCount = (names) => Math.max(0, Number(payloadValue(item, names)) || 0).toLocaleString("ru-RU");
    const importedSeconds = (names) => {
      const value = Number(payloadValue(item, names));
      return Number.isFinite(value) && value >= 0 ? `${value.toFixed(2)} сек.` : "—";
    };
    const details = item.kind === "app_logs"
      ? `Действие: ${payloadValue(item, ["action"]) || "Другое действие"}`
      : item.kind === "exports"
      ? `Устройств: ${importedCount(["devicesCount"])} · формат: ${payloadValue(item, ["formatType"]) || "—"} · пользователь: ${payloadValue(item, ["user"]) || "—"}${payloadValue(item, ["notes"]) ? ` · примечание: ${payloadValue(item, ["notes"])}` : ""}`
      : item.kind === "history_loads"
      ? `Устройств: ${importedCount(["devicesCount"])} · новых производителей: ${importedCount(["newVendorsAdded"])} · новых моделей: ${importedCount(["newModelsAdded"])} · обогащено из истории: ${importedCount(["enrichedFromHistory"])}`
      : item.kind === "analysis_history"
        ? `Устройств: ${importedCount(["devicesCount"])} · стратегия: ${payloadValue(item, ["strategy"]) || "—"} · время: ${importedSeconds(["processingTime"])}`
        : item.kind === "performance_metrics"
          ? `Операция: ${payloadValue(item, ["operation"]) || "—"} · длительность: ${importedCount(["durationMs"])} мс`
          : item.kind === "daily_stats"
      ? `Устройства: ${payloadValue(item, ["totalDevices"]) || 0} · новые: ${payloadValue(item, ["newDevices"]) || 0} · производителей: ${payloadValue(item, ["vendorsCount"]) || 0} · помещений: ${payloadValue(item, ["roomsCount"]) || 0} · с адресом: ${payloadValue(item, ["devicesWithAddress"]) || 0} · с помещением: ${payloadValue(item, ["devicesWithRoom"]) || 0}`
      : item.kind === "scheduled_tasks"
      ? `Каждые ${payloadValue(item, ["intervalMinutes"]) || "—"} мин. · последний запуск: ${payloadValue(item, ["lastRunAt"]) || "ещё не было"} · следующий запуск: ${payloadValue(item, ["nextRunAt"]) || "—"}${taskQueueSummaryText}`
      : item.kind === "task_file_queue"
        ? `Задача ${payloadValue(item, ["taskId"]) || "—"} · ${Boolean(payloadValue(item, ["contentAvailable"])) ? "файл можно скачать из архива" : Boolean(payloadValue(item, ["contentRetainedInSourceDatabase"])) ? "файл читается из сохранённой SQLite базы" : Boolean(payloadValue(item, ["contentRetainedLocally"])) ? "файл хранится локально в этом браузере" : "байты файла недоступны"}${payloadValue(item, ["error"]) ? ` · ошибка: ${payloadValue(item, ["error"])}` : ""}${queueResultSummary}`
        : "";
    const actions = !canManage ? "" : item.kind === "scheduled_tasks"
      ? `<button class="button secondary" type="button" data-run-legacy-task="${escapeHtml(id)}">Запустить очередь</button><button class="button secondary" type="button" data-toggle-legacy-task="${escapeHtml(id)}">${Boolean(payloadValue(item, ["enabled"])) ? "Выключить" : "Включить"}</button><button class="button secondary" type="button" data-add-legacy-task-files="${escapeHtml(id)}">Добавить файлы</button>`
      : item.kind === "task_file_queue" && (Boolean(payloadValue(item, ["contentAvailable"])) || Boolean(payloadValue(item, ["contentRetainedInSourceDatabase"])) || Boolean(payloadValue(item, ["contentRetainedLocally"])))
        ? `<button class="button secondary" type="button" data-download-legacy-task-file="${escapeHtml(id)}">Скачать файл</button>` : "";
    const sourceValue = payloadValue(item, ["source", "source_file"]) || item.source || payloadValue(item, ["filename"]);
    const source = ["history_loads", "analysis_history", "exports"].includes(item.kind)
      ? String(sourceValue || "").split(/[\\/]/).filter(Boolean).at(-1) || ""
      : sourceValue;
    return `<tr>${canManage ? `<td><input type="checkbox" data-legacy-observation-select="${escapeHtml(id)}" aria-label="Выбрать запись ${escapeHtml(id)}" ${selectedIds.has(id) ? "checked" : ""}></td>` : ""}<td>${cell(item.observedAt)}</td><td>${cell(label)}</td><td>${cell(name)}</td><td>${cell(status)}</td><td>${cell(details)}</td><td>${actions}</td><td>${cell(item.mac)}</td><td>${cell(payloadValue(item, ["vendor", "manufacturer"]))}</td><td>${cell(payloadValue(item, ["model", "device_model"]))}</td><td>${cell(payloadValue(item, ["ip", "ip_address"]))}</td><td>${cell(payloadValue(item, ["address", "physical_address"]))}</td><td>${cell(payloadValue(item, ["room", "room_name"]))}</td><td>${cell(payloadValue(item, ["switch_ip", "switchIp"]))}</td><td>${cell(source)}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

export function renderKpis(container, kpis, actions = {}, visibleWidgetKeys = null, displayValues = {}) {
  const definitions = [
    ["devices", "Устройства"],
    ["modified", "Изменённые"],
    ["absent", "Отсутствуют"],
    ["unchanged", "Без изменений"],
    ["manufacturers", "Производители"],
    ["rooms", "Помещения"],
    ["withoutRoom", "Без помещения"],
    ["changedRooms", "Помещения с изменениями"],
    ["allChangedRooms", "Изменилось всё оборудование"],
    ["switchAnomalyRooms", "Разные IP коммутатора", "NEW"],
    ["codecChanges", "Изменения кодеков"],
  ];
  container.innerHTML = definitions.map(([key, label, badge]) => visibleWidgetKeys?.get(`kpi:${key}`) === false ? "" : `
    <button class="kpi" type="button" data-kpi="${key}" data-dashboard-widget-kpi="kpi:${key}">
      <span>${escapeHtml(label)} ${badge ? `<b class="new-badge">${badge}</b>` : ""}</span>
      <strong>${escapeHtml(displayValues[key] ?? Number(kpis[key] || 0).toLocaleString("ru-RU"))}</strong>
    </button>`).join("");
  container.onclick = (event) => {
    const key = event.target.closest("[data-kpi]")?.dataset.kpi;
    if (key && actions[key]) actions[key]();
  };
}

export function dashboardFleetDialogContent(fleet, { offset = 0, limit = 100 } = {}) {
  const series = Array.isArray(fleet?.series) ? fleet.series : [];
  const start = Math.max(0, Math.min(series.length, Math.floor(Number(offset) || 0)));
  const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
  const rows = series.slice(start, start + pageSize);
  const body = rows.map((item) => `<tr><td>${escapeHtml(item.date ? item.date.replace("T", " ").slice(0, 19) : "—")}</td><td>${escapeHtml(item.name)}</td><td>${Number(item.count).toLocaleString("ru-RU")}</td><td>${item.delta === null ? "—" : `<span class="${item.delta < 0 ? "negative-delta" : "positive-delta"}">${item.delta > 0 ? "+" : ""}${Number(item.delta).toLocaleString("ru-RU")}</span>`}</td></tr>`).join("");
  const end = Math.min(series.length, start + rows.length);
  const pager = series.length > pageSize
    ? `<div class="action-row"><span class="muted">Показано ${start + 1}–${end} из ${series.length.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-dashboard-fleet-page="${Math.max(0, start - pageSize)}" ${start ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-dashboard-fleet-page="${start + pageSize}" ${end < series.length ? "" : "disabled"}>Дальше</button></div>`
    : `<p class="muted">Выгрузок: ${series.length.toLocaleString("ru-RU")}</p>`;
  return `<div class="kpi-grid"><article class="kpi"><span>Уникальных MAC во всех снимках объединения</span><strong>${Number(fleet?.uniqueMacs || 0).toLocaleString("ru-RU")}</strong></article><article class="kpi"><span>Устройств в последнем снимке объединения</span><strong>${Number(fleet?.latestCount || 0).toLocaleString("ru-RU")}</strong></article></div><p class="muted">Число устройств в таблице указано отдельно для каждого Final.</p><div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>Дата</th><th>снимок объединения</th><th>Устройств</th><th>Изменение к предыдущему</th></tr></thead><tbody>${body || '<tr><td colspan="4" class="empty">Сохранённых снимок объединения пока нет.</td></tr>'}</tbody></table></div>${series.length ? pager : ""}`;
}

export function renderRanked(container, items, empty = "Нет данных") {
  container.innerHTML = items.length
    ? items.map((item) => `<div class="rank-row"><span>${escapeHtml(item.label)}</span><strong>${Number(item.value).toLocaleString("ru-RU")}</strong></div>`).join("")
    : `<p class="empty">${escapeHtml(empty)}</p>`;
}

export function dashboardAggregateDialogContent(items = [], { field, offset = 0, limit = 100, total: requestedTotal = null, hasPrevious: requestedPrevious = null, hasNext: requestedNext = null } = {}) {
  const rows = Array.isArray(items) ? items : [];
  const pageSize = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
  const pagedTotal = Number(requestedTotal);
  const remotePage = requestedTotal !== null && Number.isSafeInteger(pagedTotal) && pagedTotal >= 0;
  const start = remotePage
    ? Math.max(0, Math.floor(Number(offset) || 0))
    : Math.max(0, Math.min(rows.length, Math.floor(Number(offset) || 0)));
  const page = remotePage ? rows.slice(0, pageSize) : rows.slice(start, start + pageSize);
  const total = remotePage ? pagedTotal : rows.length;
  const end = start + page.length;
  const body = page.map((item) => `<tr><td><button class="link-button" type="button" data-dashboard-aggregate-filter="${escapeHtml(field)}" data-dashboard-aggregate-value="${escapeHtml(item.filterValue ?? item.label)}">${escapeHtml(item.label || "Не указано")}</button></td><td>${Number(item.value ?? item.count ?? 0).toLocaleString("ru-RU")}</td></tr>`).join("");
  const hasPrevious = remotePage ? Boolean(requestedPrevious) : start > 0;
  const hasNext = remotePage ? Boolean(requestedNext) : end < total;
  const pager = hasPrevious || hasNext
    ? `<nav class="table-pagination" aria-label="Страницы списка"><span>${start + 1}–${end} из ${total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-dashboard-aggregate-page="${Math.max(0, start - pageSize)}" ${hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-dashboard-aggregate-page="${start + pageSize}" ${hasNext ? "" : "disabled"}>Дальше</button></nav>`
    : `<p class="muted">Всего: ${total.toLocaleString("ru-RU")}</p>`;
  return `${rows.length ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>${field === "manufacturer" ? "Производитель" : "Помещение"}</th><th>Устройств</th></tr></thead><tbody>${body}</tbody></table></div>${pager}` : '<p class="empty">Нет данных для выбранного статуса и фильтров.</p>'}`;
}

export function dashboardChangeDeviceGroups(events = []) {
  const groups = new Map();
  for (const [index, event] of events.entries()) {
    const device = event?.device || {};
    const identity = identityTokens(device).find((token) => token.strong)?.key || "";
    const key = `${event?.type || "modified"}:${identity || `event-${index}`}`;
    let group = groups.get(key);
    if (!group) {
      group = { type: event?.type || "modified", severity: event?.severity || "other", device, before: event?.before, changes: [], source: event?.source || "" };
      groups.set(key, group);
    }
    if (event?.severity === "critical") group.severity = "critical";
    const changes = Array.isArray(event?.changes) ? event.changes : event?.change ? [event.change] : [];
    for (const change of changes) {
      const critical = isCriticalHistoryChange(event?.type, change.field, change.oldValue, change.newValue);
      const severity = critical ? "critical" : change.severity === "low" || event?.severity === "low" ? "low" : "other";
      group.changes.push({ ...change, severity, source: change.source || event.source || device.fieldSources?.[change.field] || group.source });
    }
    if (!changes.length && event?.source && !group.source) group.source = event.source;
  }
  return [...groups.values()];
}

export function fullRoomAddress(location = {}) {
  const path = text(location.locationPath);
  if (path) {
    const normalized = keyText(path);
    const extra = [location.address, location.physicalAddress, location.room].map(text)
      .filter((value, index, values) => value && !normalized.includes(keyText(value)) && values.indexOf(value) === index);
    return [path, ...extra].join(" · ");
  }
  const seen = new Set();
  const parts = [];
  const address = text(location.address || location.physicalAddress);
  const addressParts = keyText(address).replace(/(?:^|, )г\.\s*/gu, "").split(",").map((part) => part.trim());
  for (const field of ["businessUnit", "city", "site", "address", "physicalAddress", "floor", "room"]) {
    const value = text(location[field]);
    const key = keyText(value);
    if (!key || seen.has(key)) continue;
    if (["businessUnit", "city", "site", "floor"].includes(field) && addressParts.join(", ").includes(key)) continue;
    seen.add(key);
    parts.push(value);
  }
  return parts.join(" · ") || text(location.locationPath) || "Адрес не указан";
}

export function dashboardChangeDeviceGroupsContent(events = []) {
  const labels = { added: "Добавлено", absent: "Отсутствует", modified: "Изменено" };
  const severityLabels = { critical: "Критическое", low: "Низкое", other: "Другое" };
  const cards = dashboardChangeDeviceGroups(events).map((group) => {
    const { device, before, type, severity, changes, source } = group;
    const identity = device.mac || device.deviceId || device.serial || device.id || "Устройство без идентификатора";
    const model = [device.manufacturer, device.model].filter(Boolean).join(" · ");
    const detailRows = changes.map((change) => {
      const field = change.label || change.field || "Изменение";
      const before = change.oldValue ?? "—";
      const after = change.newValue ?? "—";
      const origin = change.source ? `<small class="muted">Источник: ${escapeHtml(change.source)}</small>` : "";
      return `<tr><th scope="row">${escapeHtml(field)} ${origin}</th><td>${escapeHtml(before)}</td><td>${escapeHtml(after)}</td><td><span class="severity-badge severity-${isSafeSeverity(change.severity) ? change.severity : severity}">${escapeHtml(severityLabels[change.severity] || severityLabels[severity] || severityLabels.other)}</span></td></tr>`;
    }).join("");
    const fallback = type === "added" ? "Устройство добавлено" : type === "absent" ? "Устройство отсутствует в текущем снимке объединения" : `Источник: ${escapeHtml(source || "История снимков объединения")}`;
    const beforeLocation = before ? fullRoomAddress(before) : "";
    const afterLocation = fullRoomAddress(device);
    const locationChange = beforeLocation && beforeLocation !== afterLocation ? `<p>Было: ${escapeHtml(beforeLocation)}<br>Стало: ${escapeHtml(afterLocation)}</p>` : "";
    const history = normalizeMac(device.mac) ? `<button class="button secondary" type="button" data-open-mac-dialog="${escapeHtml(device.mac)}">История MAC</button>` : "";
    return `<details class="change-device-group"><summary class="change-device-columns"><span class="change-device-identity"><strong>${escapeHtml(identity)}</strong>${model ? `<small class="muted">${escapeHtml(model)}</small>` : ""}</span><span>${escapeHtml(fullRoomAddress(device))}</span><span>${escapeHtml(labels[type] || labels.modified)}<small><span class="severity-badge severity-${isSafeSeverity(severity) ? severity : "other"}">${escapeHtml(severityLabels[severity] || severityLabels.other)}</span></small></span><span class="change-device-count">${changes.length.toLocaleString("ru-RU")}</span></summary>${locationChange}${detailRows ? `<div class="table-scroll"><table class="data-table change-device-fields"><thead><tr><th>Поле</th><th>Было</th><th>Стало</th><th>Важность</th></tr></thead><tbody>${detailRows}</tbody></table></div>` : `<p>${fallback}</p>`}${history}</details>`;
  }).join("");
  return cards ? `<div class="change-device-columns change-device-heading" aria-hidden="true"><span>Устройство</span><span>Полный адрес</span><span>Статус</span><span>Полей</span></div>${cards}` : "";
}

function isSafeSeverity(value) {
  return value === "critical" || value === "low" || value === "other";
}

export function churnContent(items = [], { query = "", page = 1, pageSize = 100 } = {}) {
  const needle = String(query).trim().toLocaleLowerCase("ru-RU");
  const matches = (item) => !needle || [item.mac, item.macFormatted, item.vendor, item.model, item.ip, item.room, item.address, item.smartroomId]
    .some((value) => String(value ?? "").toLocaleLowerCase("ru-RU").includes(needle));
  let total = 0;
  for (const item of items) if (matches(item)) total += 1;
  if (!total) return '<tr><td colspan="9" class="empty">MAC с исчезновением и последующим возвращением не найдены.</td></tr>';
  const size = Math.max(1, Math.min(100, Number(pageSize) || 100));
  const pages = Math.max(1, Math.ceil(total / size));
  const currentPage = Math.max(1, Math.min(pages, Number(page) || 1));
  const start = (currentPage - 1) * size;
  const end = Math.min(total, start + size);
  const rows = [];
  let matched = 0;
  for (const item of items) {
    if (!matches(item)) continue;
    if (matched >= start && matched < end) {
      const normalizedMac = firstMac(item.mac, item.macFormatted);
      const displayMac = normalizedMac || item.macFormatted || item.mac || "MAC не указан";
      const mac = escapeHtml(displayMac);
      rows.push(`<tr><td><button class="link-button" type="button" aria-expanded="false" data-churn-transitions="${mac}">${escapeHtml(displayMac)}</button></td><td>${escapeHtml(item.vendor || "—")}</td><td>${escapeHtml(item.model || "—")}</td><td>${escapeHtml(item.ip || "—")}</td><td class="churn-location">${escapeHtml(fullRoomAddress(item))}</td><td>${Number(item.present || 0)}</td><td>${Number(item.disappearances || 0)}</td><td>${Number(item.reappearances || 0)}</td><td><strong>${Number(item.transitionCount || 0)}</strong></td></tr><tr data-churn-transition-detail="${mac}" hidden><td colspan="9" class="churn-transition-detail"></td></tr>`);
    }
    matched += 1;
    if (matched >= end) break;
  }
  rows.push(`<tr class="summary-row"><td colspan="9"><div class="button-row"><span class="muted">Устройства ${start + 1}–${end} из ${total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-churn-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>Назад</button><span class="muted">Страница ${currentPage} из ${pages}</span><button class="button secondary" type="button" data-churn-page="${currentPage + 1}" ${currentPage >= pages ? "disabled" : ""}>Дальше</button></div></td></tr>`);
  return rows.join("");
}

export function modelPrefixAnalyticsContent(result) {
  const metrics = result?.metrics || {};
  const prefixes = result?.prefixes || [];
  return `<p class="muted">Правила определения модели по точному имени или совпадению по названию. Число вхождений подсчитано по всем сохранённым снимкам объединения.</p><div class="action-row"><button class="button secondary" type="button" data-export-model-prefix-analytics-xlsx>Экспорт префиксов XLSX</button></div>
    <div class="kpi-grid"><article class="kpi"><span>Префиксов</span><strong>${Number(metrics.prefixes || 0).toLocaleString("ru-RU")}</strong></article><article class="kpi"><span>Устройств в выбранном снимке объединения</span><strong>${Number(metrics.matchedDevices || 0).toLocaleString("ru-RU")}</strong></article><article class="kpi"><span>Производителей</span><strong>${Number(metrics.vendors || 0).toLocaleString("ru-RU")}</strong></article></div>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>Префикс MAC</th><th>Форматированный</th><th>Модель</th><th>Источник</th><th>Количество вхождений</th></tr></thead><tbody>${prefixes.length
      ? prefixes.map((item) => `<tr><td>${escapeHtml(item.prefix)}</td><td>${escapeHtml(item.formattedPrefix)}</td><td>${escapeHtml(item.model)}</td><td>${escapeHtml(item.source)}</td><td>${Number(item.occurrences || 0).toLocaleString("ru-RU")}</td></tr>`).join("")
      : '<tr><td colspan="5" class="empty">Префиксы для этой модели не найдены.</td></tr>'}</tbody></table></div>`;
}

const chartInstances = new WeakMap();
const chartTables = new WeakMap();
const chartNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const displayChartNumber = (value) => chartNumber.format(value);

function showChartTable(canvas, labels, datasets, dates, plotted = labels.length) {
  const frame = canvas.parentElement;
  const document = canvas.ownerDocument;
  if (!document || !frame?.classList.contains("chart-frame")) return;
  let details = chartTables.get(canvas);
  if (!details) {
    details = document.createElement("details");
    details.className = "chart-data";
    details.dataset.chartData = canvas.id;
    const summary = document.createElement("summary");
    summary.textContent = "Данные таблицей";
    const content = document.createElement("div");
    details.append(summary, content);
    frame.parentElement.append(details);
    chartTables.set(canvas, details);
  }
  const content = details.lastElementChild;
  details.firstElementChild.textContent = plotted < labels.length
    ? `Все значения (${labels.length.toLocaleString("ru-RU")}) · на графике ${plotted}`
    : "Данные таблицей";
  const pageSize = 50;
  let page = 0;
  const paint = () => {
    const start = page * pageSize;
    const end = Math.min(start + pageSize, labels.length);
    const rows = labels.slice(start, end).map((label, offset) => {
      const index = start + offset;
      const date = dates?.[index];
      return `<tr><th scope="row">${escapeHtml(label)}</th>${dates ? `<td>${escapeHtml(formatChartDate(date, true))}</td>` : ""}${datasets.map(({ data }) => `<td>${displayChartNumber(data[index])}</td>`).join("")}</tr>`;
    }).join("");
    content.innerHTML = `<div class="table-scroll"><table class="data-table"><thead><tr><th scope="col">Подпись</th>${dates ? '<th scope="col">Дата снимка</th>' : ""}${datasets.map(({ label }) => `<th scope="col">${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
    if (labels.length <= pageSize) return;
    const controls = document.createElement("div");
    controls.className = "action-row chart-data-pages";
    const makeButton = (text, step, disabled) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button secondary";
      button.textContent = text;
      button.disabled = disabled;
      button.onclick = () => { page += step; paint(); };
      return button;
    };
    const status = document.createElement("span");
    status.textContent = `${start + 1}–${end} из ${labels.length}`;
    status.setAttribute("role", "status");
    controls.append(makeButton("Назад", -1, start === 0), status, makeButton("Дальше", 1, end === labels.length));
    content.append(controls);
  };
  details.ontoggle = () => { if (details.open && !content.hasChildNodes()) paint(); };
  details.hidden = false;
  content.replaceChildren();
  if (details.open) paint();
}

export function setChartState(canvas, message = "", error = false) {
  if (!canvas) return;
  if (message) {
    chartInstances.get(canvas)?.destroy?.();
    chartInstances.delete(canvas);
    globalThis.Chart?.getChart?.(canvas)?.destroy?.();
    const details = chartTables.get(canvas);
    if (details) {
      details.hidden = true;
      details.ontoggle = null;
      details.lastElementChild.replaceChildren();
    }
  }
  const parent = canvas.parentElement;
  const container = parent?.classList?.contains("chart-frame") ? parent.parentElement : parent;
  const state = container?.querySelector?.(`[data-chart-state="${canvas.id}"]`);
  canvas.hidden = Boolean(message);
  if (state) {
    state.hidden = !message;
    state.textContent = message;
    state.classList?.toggle("error", error);
  }
}

export function drawBars(canvas, items, { positive, negative, label = "value", datasetLabel = "Значение", afterLabel, maximum, horizontal = false, maxBars = Infinity } = {}) {
  if (!canvas) return false;
  if (!Array.isArray(items)) {
    setChartState(canvas, "Ошибка: данные графика имеют неверный формат.", true);
    return false;
  }
  if (!items.length) {
    setChartState(canvas, "Нет данных для построения графика.");
    return false;
  }
  const rows = items.map((item, index) => {
    const value = Number(item?.[label] ?? item?.value);
    const title = String(item?.label ?? `Запись ${index + 1}`).trim();
    return title && Number.isFinite(value) ? { label: title, value } : null;
  });
  if (rows.some((row) => !row)) {
    setChartState(canvas, "Ошибка: график содержит пустые подписи или нечисловые значения.", true);
    return false;
  }
  const ChartConstructor = globalThis.Chart;
  if (typeof ChartConstructor !== "function") {
    setChartState(canvas, "Ошибка: библиотека Chart.js не загружена.", true);
    return false;
  }
  let context;
  try {
    context = canvas.getContext?.("2d");
    if (!context) throw new Error("Canvas 2D недоступен");
    chartInstances.get(canvas)?.destroy?.();
    ChartConstructor.getChart?.(canvas)?.destroy?.();
    setChartState(canvas);
    const theme = chartThemeColors();
    const plotted = rows.slice(0, maxBars);
    const colors = plotted.map(({ value }) => value < 0 ? negative || theme.danger : positive || theme.primary);
    const compact = Boolean(canvas.closest?.("#analyticsView"));
    const rowHeight = compact ? 25 : 38;
    const minimumHeight = compact ? 155 : 260;
    canvas.parentElement?.style?.setProperty("--chart-height", horizontal ? `${Math.max(minimumHeight, Math.min(compact ? 325 : 640, 45 + plotted.length * rowHeight))}px` : "");
    const categories = {
      ticks: { color: theme.text, maxRotation: 0, autoSkip: true, maxTicksLimit: horizontal ? 12 : 7, callback: horizontal && !compact ? wrappedChartTick : compactChartTick },
      grid: { display: false },
    };
    const values = {
      beginAtZero: true,
      ...(Number.isFinite(maximum) && maximum > 0 ? { max: maximum } : {}),
      ticks: { precision: 0, color: theme.muted, maxTicksLimit: 6, callback: displayChartNumber },
      grid: { color: theme.border },
    };
    const chart = new ChartConstructor(context, {
      type: "bar",
      data: {
        labels: plotted.map((row) => row.label),
        datasets: [{ label: datasetLabel, data: plotted.map((row) => row.value), backgroundColor: colors, borderRadius: 4, maxBarThickness: 20 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        indexAxis: horizontal ? "y" : "x",
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: ({ raw }) => `${datasetLabel} · ${displayChartNumber(raw)}`, afterLabel } } },
        scales: horizontal ? { x: values, y: categories } : { x: categories, y: values },
      },
    });
    chartInstances.set(canvas, chart);
    showChartTable(canvas, rows.map((row) => row.label), [{ label: datasetLabel, data: rows.map((row) => row.value) }], undefined, plotted.length);
    return true;
  } catch (error) {
    chartInstances.get(canvas)?.destroy?.();
    setChartState(canvas, `Не удалось построить график: ${error.message || error}`, true);
    return false;
  }
}

export function drawPie(canvas, items, { datasetLabel = "Устройства", afterLabel, colors = ["#087f8c", "#2667a8", "#2f855a", "#805ad5", "#dd6b20", "#c53030", "#319795", "#718096"] } = {}) {
  if (!canvas) return false;
  if (!Array.isArray(items)) {
    setChartState(canvas, "Ошибка: данные графика имеют неверный формат.", true);
    return false;
  }
  const rows = items.map((item, index) => {
    const value = Number(item?.value);
    const title = String(item?.label ?? `Запись ${index + 1}`).trim();
    return title && Number.isFinite(value) && value >= 0 ? { label: title, value } : null;
  });
  if (!rows.length || rows.some((row) => !row) || rows.every((row) => row.value === 0)) {
    setChartState(canvas, rows.length ? "Нет положительных значений для построения диаграммы." : "Нет данных для построения диаграммы.", rows.some((row) => !row));
    return false;
  }
  const ChartConstructor = globalThis.Chart;
  if (typeof ChartConstructor !== "function") {
    setChartState(canvas, "Ошибка: библиотека Chart.js не загружена.", true);
    return false;
  }
  try {
    const context = canvas.getContext?.("2d");
    if (!context) throw new Error("Canvas 2D недоступен");
    chartInstances.get(canvas)?.destroy?.();
    ChartConstructor.getChart?.(canvas)?.destroy?.();
    setChartState(canvas);
    const palette = Array.isArray(colors) && colors.length ? colors : ["#087f8c"];
    const chart = new ChartConstructor(context, {
      type: "pie",
      data: {
        labels: rows.map((row) => row.label),
        datasets: [{ label: datasetLabel, data: rows.map((row) => row.value), backgroundColor: rows.map((_, index) => palette[index % palette.length]), borderWidth: 1 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { position: "bottom", labels: { color: chartThemeColors().text, usePointStyle: true, boxWidth: 9, padding: 12, font: { size: 12 } } },
          ...(typeof afterLabel === "function" ? { tooltip: { callbacks: { afterLabel } } } : {}),
        },
      },
    });
    chartInstances.set(canvas, chart);
    showChartTable(canvas, rows.map((row) => row.label), [{ label: datasetLabel, data: rows.map((row) => row.value) }]);
    return true;
  } catch (error) {
    chartInstances.get(canvas)?.destroy?.();
    setChartState(canvas, `Не удалось построить диаграмму: ${error.message || error}`, true);
    return false;
  }
}

function chartThemeColors() {
  const defaults = { text: "#172326", muted: "#66777b", border: "#d6e0e2", primary: "#087f8c", danger: "#c92a2a" };
  try {
    const style = globalThis.getComputedStyle?.(globalThis.document?.body);
    if (!style) return defaults;
    const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
    return {
      text: read("--text", defaults.text),
      muted: read("--muted", defaults.muted),
      border: read("--border", defaults.border),
      primary: read("--primary", defaults.primary),
      danger: read("--danger", defaults.danger),
    };
  } catch {
    return defaults;
  }
}

function compactChartTick(value) {
  const label = String(this.getLabelForValue(value));
  return formatChartDate(label) || (label.length > 24 ? label.slice(0, 23) + "…" : label);
}

function wrappedChartTick(value) {
  const label = String(this.getLabelForValue(value));
  if (label.length <= 24) return label;
  const split = label.lastIndexOf(" ", 24);
  const firstLineEnd = split > 0 ? split : 24;
  const remainder = label.slice(firstLineEnd).trimStart();
  return [label.slice(0, firstLineEnd), remainder.length > 24 ? remainder.slice(0, 23) + "…" : remainder];
}

function formatChartDate(value, full = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(String(value || ""));
  if (!match) return "";
  const [, year, month, day] = match;
  return full ? `${day}.${month}.${year}` : `${day}.${month}.${year.slice(-2)}`;
}

function drawLineChart(canvas, labels, datasets, title = "", chartType = "line", dates) {
  if (!canvas) return false;
  if (Array.isArray(labels) && !labels.length) {
    setChartState(canvas, "Нет данных для построения графика.");
    return false;
  }
  if (!Array.isArray(labels) || !labels.length || !Array.isArray(datasets) || !datasets.length
    || datasets.some((dataset) => !String(dataset?.label || "").trim() || !Array.isArray(dataset.data)
      || dataset.data.length !== labels.length || dataset.data.some((value) => !Number.isFinite(Number(value))))) {
    setChartState(canvas, "Ошибка: данные графика имеют неверный формат.", true);
    return false;
  }
  const ChartConstructor = globalThis.Chart;
  if (typeof ChartConstructor !== "function") {
    setChartState(canvas, "Ошибка: библиотека Chart.js не загружена.", true);
    return false;
  }
  try {
    const context = canvas.getContext?.("2d");
    if (!context) throw new Error("Canvas 2D недоступен");
    chartInstances.get(canvas)?.destroy?.();
    ChartConstructor.getChart?.(canvas)?.destroy?.();
    setChartState(canvas);
    const colors = chartThemeColors();
    const chart = new ChartConstructor(context, {
      type: chartType,
      data: {
        labels,
        datasets: datasets.map((dataset) => ({
          type: dataset.type || chartType,
          label: dataset.label,
          data: dataset.data,
          borderColor: dataset.color || (dataset.tone === "danger" ? colors.danger : colors.primary),
          backgroundColor: dataset.backgroundColor || dataset.color || (dataset.tone === "danger" ? colors.danger : colors.primary),
          borderWidth: (dataset.type || chartType) === "line" ? 2 : 0,
          borderRadius: 4,
          maxBarThickness: 24,
          pointRadius: (dataset.type || chartType) === "line" && labels.length <= 30 ? 3 : 0,
          tension: 0,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: datasets.length > 1, labels: { color: colors.text } },
          title: { display: Boolean(title), text: title, color: colors.text },
          tooltip: { callbacks: {
            afterTitle: ([item]) => formatChartDate(dates?.[item?.dataIndex], true),
            label: ({ dataset, raw }) => `${dataset.label} · ${displayChartNumber(raw)}`,
          } },
        },
        scales: {
          x: { ticks: { color: colors.muted, maxRotation: 0, maxTicksLimit: 8, callback(value) { return formatChartDate(dates?.[value]) || compactChartTick.call(this, value); } }, grid: { display: false } },
          y: { beginAtZero: chartType === "bar" || labels.length === 1, ticks: { precision: 0, color: colors.muted, maxTicksLimit: 6, callback: displayChartNumber }, grid: { color: colors.border } },
        },
      },
    });
    chartInstances.set(canvas, chart);
    showChartTable(canvas, labels, datasets, dates);
    return true;
  } catch (error) {
    chartInstances.get(canvas)?.destroy?.();
    setChartState(canvas, `Не удалось построить график: ${error.message || error}`, true);
    return false;
  }
}

export function drawFinalChangeTrend(canvas, items = [], dates) {
  const rows = Array.isArray(items) ? items : [];
  return drawLineChart(canvas, rows.map((item) => String(item?.label || "Без даты")), [
    { label: "Добавлено", data: rows.map((item) => Number(item?.added || 0)) },
    { label: "Отсутствовало", data: rows.map((item) => Number(item?.absent || 0)), tone: "danger" },
  ], "", "bar", dates);
}

export function drawFinalTotalsTrend(canvas, items = [], dates) {
  const rows = Array.isArray(items) ? items : [];
  const previous = Number(rows.at(-2)?.value || 0);
  const current = Number(rows.at(-1)?.value || 0);
  const percentage = previous ? ((current - previous) / previous) * 100 : 0;
  const title = rows.length < 2
    ? `Устройств: ${current.toLocaleString("ru-RU")}`
    : `Было ${previous.toLocaleString("ru-RU")}, стало ${current.toLocaleString("ru-RU")}${previous ? ` (${percentage >= 0 ? "+" : ""}${percentage.toFixed(1)}%)` : ""}`;
  return drawLineChart(canvas, rows.map((item) => String(item?.label || "Без даты")), [
    { label: "Устройств", data: rows.map((item) => Number(item?.value || 0)) },
  ], title, "line", dates);
}

export function drawLegacyDailyStatistics(canvas, rows = []) {
  const items = Array.isArray(rows) ? rows : [];
  return drawLineChart(canvas, items.map((row) => String(row?.date || "Без даты")), [
    { label: "Всего устройств", type: "line", data: items.map((row) => Number(row?.totalDevices || 0)) },
    { label: "Новых устройств", data: items.map((row) => Number(row?.newDevices || 0)), tone: "danger", backgroundColor: "rgba(201,42,42,0.5)" },
  ], "Импортированная статистика SQLite · последние 30 дней", "bar");
}

export function drawWeekly(canvas, items) {
  if (!Array.isArray(items)) return drawBars(canvas, items);
  return drawBars(canvas, items.map((item) => ({ label: formatWeekRangeLabel(item?.label), value: item?.modified })), {
    datasetLabel: "Изменений",
    afterLabel: ({ dataIndex }) => {
      const row = items[dataIndex];
      return `Переговорных: ${Number(row?.rooms || 0).toLocaleString("ru-RU")} · MAC-адресов: ${Number(row?.macs || 0).toLocaleString("ru-RU")}`;
    },
  });
}

export function showDialog(dialog, title, content) {
  dialog.querySelector("[data-dialog-title]").textContent = title;
  dialog.querySelector("[data-dialog-content]").innerHTML = content;
  if (!dialog.open) dialog.showModal();
}

export const DEVICE_COLUMNS = Object.freeze([
  ["mac", "MAC"],
  ["ip", "IP устройства"],
  ["switchIp", "IP коммутатора"],
  ["switchPort", "Порт"],
  ["manufacturer", "Производитель"],
  ["model", "Модель"],
  ["deviceType", "Тип"],
  ["hostname", "Hostname"],
  ["serial", "Serial"],
  ["deviceId", "Device ID"],
  ["smartroomId", "Smartroom ID"],
  ["room", "Помещение"],
  ["address", "Адрес"],
  ["authenticationTime", "Время аутентификации"],
  ["source", "Источник"],
]);

export function deviceTable(devices, { anomaly = false, columnConfig = null, rowNumberOffset = 0, wrapAddresses = !columnConfig } = {}) {
  const columns = columnConfig
    ? visibleInventoryColumns(columnConfig).map(({ key, label, width }) => ({ key, label, width, value: (device, index) => inventoryCellText(device, key, Math.max(0, Number(rowNumberOffset) || 0) + index + 1) }))
    : DEVICE_COLUMNS.map(([key, label]) => ({ key, label, value: (device) => device[key] || "—" }));
  const columnGroup = columnConfig ? `<colgroup>${anomaly ? '<col style="width:120px">' : ""}${columns.map(({ width }) => `<col style="width:${width}px">`).join("")}</colgroup>` : "";
  const resizeHandle = (key, label, width, index) => columnConfig
    ? `<span class="column-resize-handle" role="separator" aria-orientation="vertical" aria-valuemin="70" aria-valuemax="600" aria-valuenow="${width}" tabindex="0" aria-label="Изменить ширину столбца ${escapeHtml(label)}" title="Изменить ширину столбца" data-inventory-column-resize="${escapeHtml(key)}" data-column-index="${index + Number(anomaly)}"></span>`
    : "";
  return `<div class="table-scroll"><table class="data-table${columnConfig ? " inventory-data-table" : ""}${wrapAddresses ? " readable-address-table" : ""}"${wrapAddresses ? "" : ' data-virtual-scroll="true"'}>${columnGroup}<thead><tr>${anomaly ? "<th>Статус</th>" : ""}${columns.map(({ key, label, width }, index) => `<th data-device-column="${escapeHtml(key)}">${escapeHtml(label)}${resizeHandle(key, label, width, index)}</th>`).join("")}</tr></thead><tbody>${devices.map((device, index) => `<tr data-device-context-row data-device-id="${escapeHtml(device.id || "")}" tabindex="0" aria-label="Контекстные действия для ${escapeHtml(device.mac || device.deviceId || device.serial || "устройства")}" class="${device.anomaly ? "danger-row" : ""}">${anomaly ? `<td>${device.anomaly ? "Отклонение" : escapeHtml(device.anomalyStatus || "Основной")}</td>` : ""}${columns.map(({ key, value }) => {
    const cell = value(device, index);
    return `<td title="${escapeHtml(cell || "—")}" data-device-field="${escapeHtml(key)}">${key === "mac" && anomaly && device.mac ? `<a href="#search" data-search-mac="${escapeHtml(device.mac)}">${escapeHtml(cell || "—")}</a>` : escapeHtml(cell || "—")}</td>`;
  }).join("")}</tr>`).join("")}</tbody></table></div>`;
}

export function unassignedDevicesContent({ devices = [], count = devices.length, vendors = [], models = [], page = 1, pageCount = 1 } = {}) {
  const ranking = (title, items) => `<section class="detail-section"><h3>${escapeHtml(title)}</h3>${items.length
    ? `<ul class="ranked-list">${items.map((item) => `<li><span>${escapeHtml(item.label)}</span><strong>${Number(item.value).toLocaleString("ru-RU")}</strong></li>`).join("")}</ul>`
    : '<p class="empty">Нет данных</p>'}</section>`;
  const pagination = pageCount > 1
    ? `<div class="action-row"><span class="muted">Страница ${Number(page).toLocaleString("ru-RU")} из ${Number(pageCount).toLocaleString("ru-RU")} · показано ${devices.length.toLocaleString("ru-RU")} из ${Number(count).toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-unassigned-device-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Назад</button><button class="button secondary" type="button" data-unassigned-device-page="${page + 1}" ${page >= pageCount ? "disabled" : ""}>Дальше</button></div>`
    : "";
  return `<p class="detail-count">Устройств без помещения: <strong>${Number(count).toLocaleString("ru-RU")}</strong></p>
    <div class="action-row"><button class="button secondary" type="button" data-unassigned-device-export ${count ? "" : "disabled"}>Скачать XLSX</button></div>
    <div class="detail-grid">${ranking("Производители", vendors)}${ranking("Модели", models)}</div>
    <h3>Список устройств</h3>${devices.length ? deviceTable(devices, { wrapAddresses: true }) : '<p class="empty">Устройств без помещения нет.</p>'}${pagination}`;
}

export function absentDevicesPageContent({ devices = [], total = 0, offset = 0, limit = 100 } = {}) {
  const count = Math.max(0, Number(total) || 0);
  const start = Math.max(0, Number(offset) || 0);
  const pageSize = Math.max(1, Number(limit) || 100);
  const end = Math.min(start + devices.length, count);
  const pagination = count > pageSize
    ? `<p class="muted">Показано ${count ? (start + 1).toLocaleString("ru-RU") : 0}–${end.toLocaleString("ru-RU")} из ${count.toLocaleString("ru-RU")}</p><div class="action-row"><button class="button secondary" type="button" data-analytics-absence-page="${Math.max(0, start - pageSize)}" ${start <= 0 ? "disabled" : ""}>Назад</button><button class="button secondary" type="button" data-analytics-absence-page="${start + pageSize}" ${end >= count ? "disabled" : ""}>Дальше</button></div>`
    : `<p class="muted">Устройств: ${count.toLocaleString("ru-RU")}</p>`;
  return `<p class="detail-count">Отсутствующие устройства: <strong>${count.toLocaleString("ru-RU")}</strong></p>${devices.length ? deviceTable(devices) : '<p class="empty">Отсутствующих устройств нет.</p>'}${pagination}`;
}

export function roomCoverageContent(rooms, onlyAllChanged = false, pages = {}, listPage = null) {
  const filtered = onlyAllChanged ? rooms.filter((room) => room.allChanged) : rooms.filter((room) => room.changedCount);
  if (!filtered.length) return '<p class="empty">Подходящих помещений нет.</p>';
  const pageSize = 50;
  const start = listPage ? (Number(listPage.page) - 1) * pageSize : 0;
  const listPagination = listPage && Number(listPage.total) > pageSize
    ? `<p class="muted">Помещения ${Math.max(1, start + 1).toLocaleString("ru-RU")}–${Math.min(start + filtered.length, Number(listPage.total)).toLocaleString("ru-RU")} из ${Number(listPage.total).toLocaleString("ru-RU")}</p><div class="action-row"><button class="button secondary" type="button" data-room-coverage-list-page="previous" ${listPage.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-room-coverage-list-page="next" ${listPage.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : listPage ? `<p class="muted">Помещений: ${Number(listPage.total).toLocaleString("ru-RU")}</p>` : "";
  return `${listPagination}${filtered.map((room) => {
    const details = {
      key: room.key,
      smartroomId: room.smartroomId,
      businessUnit: room.businessUnit,
      city: room.city,
      site: room.site,
      floor: room.floor,
      room: room.room,
      address: room.address,
    };
    const page = pages[room.key];
    const roster = page?.devices;
    const rosterContent = Array.isArray(roster)
      ? `<p class="muted">Состав снимка объединения · страница ${Number(page.page).toLocaleString("ru-RU")} из ${Number(page.pageCount).toLocaleString("ru-RU")} · ${Number(page.total).toLocaleString("ru-RU")} устройств</p>${roomPageControls(page.page, page.total, 100, `data-room-coverage-page="${escapeHtml(room.key)}"`)}${deviceTable(roster)}`
      : `<button class="button secondary" type="button" data-room-coverage-page="${escapeHtml(room.key)}" data-page="1" ${page?.loading ? "disabled" : ""}>${page?.loading ? "Загрузка состава…" : `Загрузить состав снимка объединения · ${Number(room.rosterCount || 0).toLocaleString("ru-RU")} устройств`}</button>`;
    const changes = page?.changes;
    const changeDetails = changes?.rows.length ? `<h4>Что изменилось</h4>${dashboardChangeDeviceGroupsContent(changes.rows.map(({ data }) => data))}<div class="action-row">${page.previousChangeCursors?.length ? `<button type="button" class="button secondary" data-room-coverage-changes="${escapeHtml(room.key)}" data-direction="previous">Ранее</button>` : ""}${changes.hasMore ? `<button type="button" class="button secondary" data-room-coverage-changes="${escapeHtml(room.key)}" data-direction="next">Дальше</button>` : ""}</div>` : "";
    return `<details class="room-card" ${page?.loading || Array.isArray(roster) ? "open" : ""}><summary><strong>${escapeHtml(fullRoomAddress(room))}</strong><span>${room.changedCount}/${room.deviceCount} изменено</span></summary>
      <button class="button secondary" type="button" data-open-room-history="${escapeHtml(JSON.stringify(details))}">Открыть хронологию помещения</button>
      ${changeDetails}${rosterContent}</details>`;
  }).join("")}${listPagination}`;
}

function roomPageControls(page, total, pageSize, attributes = "") {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (pageCount < 2) return "";
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return `<p class="muted">Строки ${first.toLocaleString("ru-RU")}–${last.toLocaleString("ru-RU")} из ${total.toLocaleString("ru-RU")}</p><div class="action-row"><button class="button secondary" type="button" ${attributes} data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Назад</button><button class="button secondary" type="button" ${attributes} data-page="${page + 1}" ${page >= pageCount ? "disabled" : ""}>Дальше</button></div>`;
}

export function roomTimelineIndexContent(room, entries, page, selectedId) {
  const pageSize = 10;
  const offset = (page - 1) * pageSize;
  const first = entries.length - offset - 1;
  const rows = [];
  for (let index = first; index >= Math.max(0, first - pageSize + 1); index -= 1) {
    const { id, name, createdAt, devices, added, absent, modified } = entries[index];
    const date = new Date(createdAt);
    const label = Number.isFinite(date.getTime()) ? date.toLocaleString("ru-RU") : "Без даты";
    rows.push(`<tr><th scope="row"><button class="link-button" type="button" data-room-timeline-open="${escapeHtml(id)}"${id === selectedId ? ' aria-current="true"' : ""}>${escapeHtml(label)}</button><small class="muted">${escapeHtml(name || "снимок объединения")}</small></th><td>${devices}</td><td>${added ?? "—"}</td><td>${absent ?? "—"}</td><td>${modified ?? "—"}</td></tr>`);
  }
  return `<h3>${escapeHtml(fullRoomAddress(room))}</h3><p class="muted">Снимков: ${entries.length.toLocaleString("ru-RU")}. Выберите дату, чтобы открыть состав помещения и изменения.</p>
    <div class="table-scroll"><table class="data-table room-timeline-index"><thead><tr><th>Дата и выгрузка</th><th>Устройств</th><th>Добавлено</th><th>Отсутствует</th><th>Изменено</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>
    ${roomPageControls(page, entries.length, pageSize, 'data-room-timeline-index-page')}`;
}

export function roomTimelineObservationContent(snapshot, devices, comparison = null, room = {}, pages = {}, rosterOptions = {}) {
  const snapshotId = String(snapshot.id || "");
  const pageData = Boolean(comparison?.pageData);
  const count = (key, rows) => Number.isSafeInteger(comparison?.[key]) ? comparison[key] : rows?.length || 0;
  const validPage = (page, total) => Math.max(1, Math.min(Math.max(1, Math.ceil(total / 20)), Number(page) || 1));
  const rosterTotal = Number.isSafeInteger(rosterOptions.total) ? rosterOptions.total : devices.length;
  const rosterPage = validPage(rosterOptions.pageData ? rosterOptions.page : pages.roster, rosterTotal);
  const modifiedCount = count("modifiedCount", comparison?.modified);
  const ambiguousCount = count("ambiguousCount", comparison?.ambiguous);
  const identityConflictCount = count("identityConflictCount", comparison?.identityConflicts);
  const addedCount = count("addedCount", comparison?.added);
  const absentCount = count("absentCount", comparison?.absent);
  const unchangedCount = count("unchangedCount", comparison?.unchanged);
  const changeCount = modifiedCount + ambiguousCount + identityConflictCount;
  const changesPage = validPage(pages.changes, changeCount);
  const addedPage = validPage(pageData ? comparison.addedPage : pages.added, addedCount);
  const absentPage = validPage(pageData ? comparison.absentPage : pages.absent, absentCount);
  const rosterStart = (rosterPage - 1) * 20;
  const changesStart = (changesPage - 1) * 20;
  const roster = rosterOptions.pageData ? devices : devices.slice(rosterStart, rosterStart + 20);
  const title = fullRoomAddress(room);
  const time = new Date(snapshot.createdAt).toLocaleString("ru-RU");
  const transitionSummary = comparison
    ? `<p>Сравнение с ${escapeHtml(comparison.previousName)}: изменено ${modifiedCount}, добавлено ${addedCount}, отсутствует ${absentCount}, без изменений ${unchangedCount}, неоднозначно ${ambiguousCount}.</p>
      ${changeCount ? `<h4>Изменения и диагностика идентичности</h4>${comparisonContent({ ...comparison, absent: [], absentCount: 0 }, { offset: changesStart, limit: 20, viewId: `room-${snapshotId}`, showMore: false })}${roomPageControls(changesPage, changeCount, 20, `data-room-timeline-snapshot="${escapeHtml(snapshotId)}" data-room-timeline-section="changes"`)}` : ""}
      ${addedCount ? `<details ${pages.added ? "open" : ""}><summary>Добавлены (${addedCount})</summary>${deviceTable(pageData ? comparison.added : comparison.added.slice((addedPage - 1) * 20, addedPage * 20))}${roomPageControls(addedPage, addedCount, 20, `data-room-timeline-snapshot="${escapeHtml(snapshotId)}" data-room-timeline-section="added"`)}</details>` : ""}
      ${absentCount ? `<details ${pages.absent ? "open" : ""}><summary>Отсутствуют (${absentCount})</summary>${deviceTable(pageData ? comparison.absent : comparison.absent.slice((absentPage - 1) * 20, absentPage * 20))}${roomPageControls(absentPage, absentCount, 20, `data-room-timeline-snapshot="${escapeHtml(snapshotId)}" data-room-timeline-section="absent"`)}</details>` : ""}`
    : '<p>Первый сохранённый снимок объединения для выбранной комнаты.</p>';
  return `<article class="room-card" data-room-timeline-id="${escapeHtml(snapshotId)}"><h3>${escapeHtml(snapshot.name || "снимок объединения")}</h3>${title ? `<p>${escapeHtml(title)}</p>` : ""}<p>${rosterTotal.toLocaleString("ru-RU")} устройств · ${escapeHtml(time)}</p>
    ${transitionSummary}<h4>Состав комнаты в этом снимке объединения</h4>${rosterTotal ? `${roomPageControls(rosterPage, rosterTotal, 20, `data-room-timeline-snapshot="${escapeHtml(snapshotId)}" data-room-timeline-section="roster"`)}${deviceTable(roster)}` : '<p class="empty">Помещение отсутствует в этом снимке объединения.</p>'}</article>`;
}

export function roomPairComparisonContent(comparison, baseSnapshot, currentSnapshot, requestedPage = 1) {
  const pageData = Boolean(comparison.pageData);
  const added = comparison.added || [];
  const absent = comparison.absent || [];
  const modified = comparison.modified || [];
  const ambiguous = comparison.ambiguous || [];
  const unchanged = comparison.unchanged || [];
  const addedCount = Number.isSafeInteger(comparison.addedCount) ? comparison.addedCount : added.length;
  const absentCount = Number.isSafeInteger(comparison.absentCount) ? comparison.absentCount : absent.length;
  const modifiedCount = Number.isSafeInteger(comparison.modifiedCount) ? comparison.modifiedCount : modified.length;
  const unchangedCount = Number.isSafeInteger(comparison.unchangedCount) ? comparison.unchangedCount : unchanged.length;
  const ambiguousCount = Number.isSafeInteger(comparison.ambiguousCount) ? comparison.ambiguousCount : ambiguous.length;
  const comparedDeviceCount = addedCount + absentCount + modifiedCount + unchangedCount;
  const allChanged = comparedDeviceCount > 0 && unchangedCount === 0 && ambiguousCount === 0;
  const allChangedStatus = ambiguousCount
    ? `Не подтверждено · неоднозначных: ${ambiguousCount.toLocaleString("ru-RU")}`
    : comparedDeviceCount === 0 ? "Нет данных" : allChanged ? "Да" : "Нет";
  const dateLabel = (snapshot) => `${escapeHtml(snapshot?.name || "снимок объединения")} · ${escapeHtml(snapshot?.createdAt ? new Date(snapshot.createdAt).toLocaleString("ru-RU") : "Без даты")}`;
  const rows = [
    ...added.map((device) => ({ status: "Добавлено", before: null, after: device, changes: [] })),
    ...absent.map((device) => ({ status: "Отсутствует", before: device, after: null, changes: [] })),
    ...modified.map((row) => ({ status: "Изменено", before: row.before, after: row.after, changes: row.changes || [] })),
    ...ambiguous.map((row) => ({ status: "Неоднозначно", before: null, after: row.after, changes: [], candidates: row.candidates || [] })),
  ];
  const pageSize = 20;
  const totalRows = Number.isSafeInteger(comparison.totalRows) ? comparison.totalRows : rows.length;
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = pageData ? comparison.page : Math.max(1, Math.min(pageCount, Number(requestedPage) || 1));
  const pageRows = pageData ? rows : rows.slice((page - 1) * pageSize, page * pageSize);
  const table = totalRows
    ? `${roomPageControls(page, totalRows, pageSize, 'data-room-pair-page')}<div class="table-scroll"><table class="data-table"><thead><tr><th>Статус</th><th>Устройство</th><th>Smartroom ID</th><th>Помещение</th><th>Подтверждённые изменения</th><th>Кандидаты</th></tr></thead><tbody>${pageRows.map((row) => {
      const device = row.after || row.before || {};
      const identity = device.mac || device.deviceId || device.serial || device.id || "Без идентификатора";
      const changes = row.changes.map((change) => `${change.label || change.field}: ${change.oldValue ?? change.before ?? "—"} → ${change.newValue ?? change.after ?? "—"}`).join("; ");
      const candidates = (row.candidates || []).map((candidate) => candidate.mac || candidate.deviceId || candidate.serial || candidate.id || "Без идентификатора").join(", ");
      return `<tr><td>${escapeHtml(row.status)}</td><td>${escapeHtml(identity)}</td><td>${escapeHtml(device.smartroomId || "—")}</td><td>${escapeHtml(device.room || device.address || "—")}</td><td>${escapeHtml(changes || "—")}</td><td>${escapeHtml(candidates || "—")}</td></tr>`;
    }).join("")}</tbody></table></div>`
    : '<p class="empty">Подтверждённых изменений и неоднозначных совпадений нет.</p>';
  return `<p class="muted">${dateLabel(baseSnapshot)} → ${dateLabel(currentSnapshot)}</p><div class="kpi-grid"><article class="kpi"><span>Изменилось всё оборудование</span><strong>${escapeHtml(allChangedStatus)}</strong></article><article class="kpi"><span>Добавлено</span><strong>${addedCount}</strong></article><article class="kpi"><span>Отсутствует</span><strong>${absentCount}</strong></article><article class="kpi"><span>Изменено</span><strong>${modifiedCount}</strong></article><article class="kpi"><span>Без изменений</span><strong>${unchangedCount}</strong></article><article class="kpi"><span>Неоднозначно</span><strong>${ambiguousCount}</strong></article></div>${table}`;
}

export function roomAnomalyContent(anomalies, pages = {}, listPage = null, distributionPages = {}) {
  if (!anomalies.length) return '<p class="empty">Отклонений IP коммутатора не найдено.</p>';
  const pageSize = 50;
  const start = listPage ? (Number(listPage.page) - 1) * pageSize : 0;
  const listPagination = listPage && Number(listPage.total) > pageSize
    ? `<p class="muted">Помещения с отклонениями ${Math.max(1, start + 1).toLocaleString("ru-RU")}–${Math.min(start + anomalies.length, Number(listPage.total)).toLocaleString("ru-RU")} из ${Number(listPage.total).toLocaleString("ru-RU")}</p><div class="action-row"><button class="button secondary" type="button" data-room-anomaly-list-page="previous" ${listPage.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-room-anomaly-list-page="next" ${listPage.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : listPage ? `<p class="muted">Помещений с отклонениями: ${Number(listPage.total).toLocaleString("ru-RU")}</p>` : "";
  const cards = anomalies.map((room) => {
    const page = pages[room.key];
    const hasPage = Array.isArray(page?.devices);
    const pageSummary = hasPage
      ? `<p class="muted">Устройства ${((page.page - 1) * 100 + 1).toLocaleString("ru-RU")}–${Math.min(page.page * 100, page.total).toLocaleString("ru-RU")} из ${Number(page.total).toLocaleString("ru-RU")}</p>
        <div class="button-row"><button class="button secondary" type="button" data-room-anomaly-page="${escapeHtml(room.key)}" data-page="${page.page - 1}" ${page.page <= 1 || page.loading ? "disabled" : ""}>Назад</button><button class="button secondary" type="button" data-room-anomaly-page="${escapeHtml(room.key)}" data-page="${page.page + 1}" ${!page.hasNext || page.loading ? "disabled" : ""}>Дальше</button></div>`
      : `<button class="button secondary" type="button" data-room-anomaly-page="${escapeHtml(room.key)}" data-page="1" ${page?.loading ? "disabled" : ""}>${page?.loading ? "Загрузка состава…" : `Загрузить полный состав · ${Number(room.deviceCount).toLocaleString("ru-RU")} устройств`}</button>`;
    const devices = hasPage ? page.devices.map((device) => {
      const switchIp = String(device.switchIp || device.switch_ip || "").trim();
      const dominantIp = String(room.dominantIp || "").trim();
      const anomaly = Boolean(switchIp && dominantIp && switchIp !== dominantIp);
      return {
        ...device,
        anomaly,
        anomalyStatus: switchIp ? (anomaly ? "Отклонение" : "Основной") : "IP не указан",
      };
    }) : [];
    const distribution = distributionPages[room.key];
    const switchDistribution = room.switches
      ? `<p>Распределение IP: ${Object.entries(room.switches).map(([ip, count]) => `<span>${escapeHtml(ip)} — ${Number(count)}</span>`).join(" · ")}</p>`
      : distribution?.result
        ? `<div class="room-switch-distribution"><p class="muted">IP ${((distribution.page - 1) * pageSize + 1).toLocaleString("ru-RU")}–${Math.min(distribution.page * pageSize, distribution.result.total).toLocaleString("ru-RU")} из ${distribution.result.total.toLocaleString("ru-RU")}</p><ul>${distribution.rows.map(({ switchIp, count }) => `<li>${escapeHtml(switchIp === "missing" ? "IP не указан" : switchIp)} — ${Number(count).toLocaleString("ru-RU")}</li>`).join("")}</ul><div class="action-row"><button class="button secondary" type="button" data-room-anomaly-distribution-page="previous" data-room-key="${escapeHtml(room.key)}" ${distribution.page <= 1 || distribution.loading ? "disabled" : ""}>Назад</button><button class="button secondary" type="button" data-room-anomaly-distribution-page="next" data-room-key="${escapeHtml(room.key)}" ${!distribution.result.hasMore || distribution.loading ? "disabled" : ""}>Дальше</button></div></div>`
        : `<button class="button secondary" type="button" data-room-anomaly-distribution="${escapeHtml(room.key)}" ${distribution?.loading ? "disabled" : ""}>${distribution?.loading ? "Загрузка распределения…" : `Показать распределение ${Number(room.switchCount).toLocaleString("ru-RU")} IP`}</button>`;
    return `
    <details class="room-card">
      <summary>
        <strong>${escapeHtml(room.room)}</strong>
        <span>${escapeHtml(room.smartroomId || "Нет Smartroom ID")}</span>
        <span>${Number(room.deviceCount).toLocaleString("ru-RU")} устройств · ${room.switchCount} IP · ${room.deviationCount} отклонений · ${Number(room.missingSwitchDevices || 0).toLocaleString("ru-RU")} без IP коммутатора</span>
      </summary>
      <p>${escapeHtml([room.businessUnit, room.city, room.site, room.floor, room.address].filter(Boolean).join(", "))}</p>
      <p>Основной IP коммутатора: <strong>${escapeHtml(room.dominantIp)}</strong></p>
      ${switchDistribution}
      ${hasPage ? `${deviceTable(devices, { anomaly: true })}${pageSummary}` : pageSummary}
    </details>`;
  }).join("");
  return `${listPagination}${cards}${listPagination}`;
}

const MAC_TIMELINE_FIELDS = Object.freeze([
  ["id", "Внутренний ID"], ["mac", "MAC"], ["alternateMacs", "Дополнительные MAC"],
  ["ip", "IP устройства"], ["switchIp", "IP коммутатора"], ["switchPort", "Порт коммутатора"],
  ["manufacturer", "Производитель"], ["model", "Модель"], ["deviceType", "Тип устройства"],
  ["hostname", "Hostname"], ["serial", "Серийный номер"], ["deviceId", "Device ID"],
  ["deviceName", "Название устройства"], ["smartroomId", "Smartroom ID"],
  ["businessUnit", "ТБ"], ["city", "Город"], ["site", "Площадка"], ["floor", "Этаж"],
  ["room", "Помещение"], ["address", "Адрес"], ["physicalAddress", "Физический адрес"],
  ["locationPath", "Полный путь помещения"],
  ["authenticationTime", "Время аутентификации"], ["observedAt", "Время наблюдения"],
  ["source", "Источник"], ["sources", "Источники"], ["fieldSources", "Источники полей"],
  ["possibleIps", "Возможные IP"], ["possibleIpsTruncated", "Есть другие IP"],
  ["alternateMacsTruncated", "Есть другие MAC"], ["conflicts", "Конфликты"], ["conflictsTruncated", "Есть другие конфликты"],
]);

function timelineValue(value) {
  if (typeof value === "boolean") return value ? "Да" : "Нет";
  if (Array.isArray(value)) return value.length ? value.map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join(", ") : "—";
  if (value && typeof value === "object") return JSON.stringify(value);
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function formatUtcTimelineDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Дата не указана";
  return `${new Intl.DateTimeFormat("ru-RU", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date)} UTC`;
}

function timelineTimestamp(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function chronologicalMacEvents(events) {
  const timestamp = (event) => timelineTimestamp(event.date) ?? Number.MAX_SAFE_INTEGER;
  let previous = timestamp(events[0]);
  for (let index = 1; index < events.length; index += 1) {
    const current = timestamp(events[index]);
    if (current < previous) return [...events].sort((left, right) => timestamp(left) - timestamp(right));
    previous = current;
  }
  return events;
}

function formatTimelineDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return "—";
  const seconds = Math.floor(milliseconds / 1000);
  if (seconds < 60) return `${seconds} сек.`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} мин.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч ${minutes % 60} мин.`;
  const days = Math.floor(hours / 24);
  return `${days} дн. ${hours % 24} ч`;
}

export function macTimelineCandidateRowsContent(candidates = []) {
  const rows = Array.isArray(candidates) ? candidates : [];
  return {
    count: rows.length,
    html: rows.map((device) => `<li><details><summary>${escapeHtml([device.mac, device.deviceId, device.serial, device.hostname].filter(Boolean).join(" · ") || "Без различимых идентификаторов")}</summary><dl class="mac-timeline-context">${MAC_TIMELINE_FIELDS.map(([field, label]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(timelineValue(device[field]))}</dd></div>`).join("")}</dl></details></li>`).join(""),
  };
}

export function macTimelineContent(events = [], { page = 1, pageSize = 100, alreadyOrdered = false, total = events.length, prePaged = false, previousEvent = null } = {}) {
  const totalEvents = Math.max(0, Number(total) || 0);
  if (!totalEvents) return '<p class="empty">MAC не найден в снимках.</p>';
  const ordered = alreadyOrdered ? events : chronologicalMacEvents(events);
  const size = Math.max(1, Math.min(100, Number(pageSize) || 100));
  const pages = Math.max(1, Math.ceil(totalEvents / size));
  const currentPage = Math.max(1, Math.min(pages, Number(page) || 1));
  const start = (currentPage - 1) * size;
  const pageEvents = prePaged ? ordered : ordered.slice(start, start + size);
  const end = Math.min(totalEvents, start + pageEvents.length);
  let previousTimestamp = prePaged
    ? timelineTimestamp(previousEvent?.date)
    : start > 0 ? timelineTimestamp(ordered[start - 1].date) : null;
  const cards = pageEvents.map((event) => {
    const currentTimestamp = timelineTimestamp(event.date);
    const interval = previousTimestamp !== null && currentTimestamp !== null
      ? `<small class="timeline-duration">Интервал: ${escapeHtml(formatTimelineDuration(Math.abs(currentTimestamp - previousTimestamp)))}</small>`
      : "";
    if (currentTimestamp !== null) previousTimestamp = currentTimestamp;
    if (event.status === "ambiguous") {
      const candidateRows = macTimelineCandidateRowsContent(event.candidates || []);
      const candidateCount = Math.max(candidateRows.count, Number(event.candidateCount) || 0);
      const candidateList = candidateCount > candidateRows.count && event.snapshotId
        ? `<div class="mac-timeline-candidates" data-mac-candidate-snapshot="${escapeHtml(event.snapshotId)}"><ul>${candidateRows.html}</ul><button class="button secondary" type="button" data-mac-candidate-load="${escapeHtml(event.snapshotId)}" data-offset="${candidateRows.count}">Загрузить кандидатов · ${candidateRows.count.toLocaleString("ru-RU")} из ${candidateCount.toLocaleString("ru-RU")}</button></div>`
        : `<ul>${candidateRows.html}</ul>`;
      return `<article class="timeline-card mac-timeline-item mac-timeline-ambiguous"><p class="eyebrow">${escapeHtml(formatUtcTimelineDate(event.date))}</p>${interval}<p>${escapeHtml(event.snapshotName || event.snapshotId || "")}</p><h3>Неоднозначно: MAC найден у нескольких устройств · кандидатов: ${candidateCount.toLocaleString("ru-RU")}</h3><p class="muted">Раскройте кандидатов, чтобы сравнить идентификаторы, адреса и модели.</p>${candidateList}</article>`;
    }
    const device = event.after || event.before || {};
    const changesList = Array.isArray(event.changes) ? event.changes : [];
    const changed = new Set(changesList.map((item) => item.field));
    const title = event.observationKind === "optional-host-added" ? "Появление · SQLite optional host"
      : event.observationKind === "optional-host-absent" ? "Отсутствие · SQLite optional host"
        : event.status === "observation" ? "Наблюдение SQLite" : event.historyOnly ? "Изменение из журнала" : event.returned ? "Повторное появление после отсутствия" : event.status === "first" ? "Первое появление" : event.status === "changed" ? "Изменение" : event.status === "absent" ? "Отсутствует" : "Без изменений";
    const tone = event.status === "observation" ? "observed" : event.status === "first" ? "added" : event.status === "absent" ? "removed" : event.status === "changed" ? "changed" : "snapshot";
    const details = MAC_TIMELINE_FIELDS.map(([field, label]) => `<div class="${changed.has(field) ? "mac-context-changed" : ""}"><dt>${escapeHtml(label)}</dt><dd class="${changed.has(field) ? "changed-value" : ""}">${escapeHtml(timelineValue(device[field]))}</dd></div>`).join("");
    const changes = changesList.length ? `<div class="mac-timeline-change-list">${changesList.map((item) => `<p><strong>${escapeHtml(item.label || item.field || "Изменение")}</strong>: <span class="mac-value-before">${escapeHtml(item.oldValue || "Не заполнено")}</span> → <span class="mac-value-after">${escapeHtml(item.newValue || "Не заполнено")}</span>${item.historyEventIds?.length ? ` <small>· сохранённых событий: ${item.historyEventIds.length}</small>` : ""}</p>`).join("")}</div>` : "";
    const finalComparison = (event.status === "changed" || event.returned) && event.before && event.after
      ? `<details class="timeline-final-comparison"><summary>Сравнить снимок объединения: «${escapeHtml(event.previousSnapshotName || "снимок объединения")}» → «${escapeHtml(event.snapshotName || "снимок объединения")}»</summary><div class="timeline-final-comparison-grid"><section><h4>Было в предыдущем снимке объединения «${escapeHtml(event.previousSnapshotName || "снимок объединения")}»</h4><dl>${MAC_TIMELINE_FIELDS.map(([field, label]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(timelineValue(event.before[field]))}</dd>`).join("")}</dl></section><section><h4>Стало в новом снимке объединения «${escapeHtml(event.snapshotName || "снимок объединения")}»</h4><dl>${MAC_TIMELINE_FIELDS.map(([field, label]) => `<dt>${escapeHtml(label)}</dt><dd class="${changed.has(field) ? "changed-value" : ""}">${escapeHtml(timelineValue(event.after[field]))}</dd>`).join("")}</dl></section></div></details>`
      : "";
    const finalLabels = [event.snapshotName ? `снимок объединения: ${event.snapshotName}` : "", event.source || ""].filter(Boolean).map(escapeHtml).join(" · ") || "Источник не указан";
    const inferredAddress = device.inferredAddress ? `<p class="muted">Адрес по истории IP коммутатора: ${escapeHtml(device.inferredAddress)}</p>` : "";
    return `<details class="timeline-card mac-timeline-item mac-timeline-${tone}"><summary title="Открыть полную информацию о событии"><span class="mac-timeline-marker" aria-hidden="true"></span><span class="mac-timeline-card"><header><time datetime="${escapeHtml(event.date || "")}">${escapeHtml(formatUtcTimelineDate(event.date))}</time>${interval}<span class="mac-event-badge">${escapeHtml(title)}</span></header><div class="mac-timeline-title"><strong>${escapeHtml(device.mac || device.hostname || "Событие")}</strong><span>${finalLabels}</span></div>${inferredAddress}${changes}</span></summary><div class="mac-timeline-details"><strong>Полная информация</strong>${finalComparison}<dl class="mac-timeline-context">${details}</dl></div></details>`;
  }).join("");
  if (pages === 1) return cards;
  return `${cards}<div class="button-row mac-timeline-pagination"><span class="muted">События ${start + 1}–${end} из ${totalEvents.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-mac-timeline-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>Назад</button><span class="muted">Страница ${currentPage} из ${pages}</span><button class="button secondary" type="button" data-mac-timeline-page="${currentPage + 1}" ${currentPage >= pages ? "disabled" : ""}>Дальше</button></div>`;
}

export function macTimelineSummaryStatsContent(stats = {}) {
  const eventCount = Math.max(0, Number(stats.eventCount) || 0);
  if (!eventCount) return "";
  const firstTimestamp = Number.isFinite(stats.firstTimestamp) ? stats.firstTimestamp : null;
  const lastTimestamp = Number.isFinite(stats.lastTimestamp) ? stats.lastTimestamp : null;
  const metrics = [
    ["Событий", eventCount],
    ["Выгрузок", Math.max(0, Number(stats.appearanceCount) || 0)],
    ["Изменений", Math.max(0, Number(stats.movementCount) || 0)],
    ["Источников", Math.max(0, Number(stats.sourceCount) || 0)],
    ["Первое появление", firstTimestamp !== null ? formatUtcTimelineDate(new Date(firstTimestamp).toISOString()) : "—"],
    ["Последнее появление", lastTimestamp !== null ? formatUtcTimelineDate(new Date(lastTimestamp).toISOString()) : "—"],
  ];
  return `<div class="kpi-grid mac-timeline-summary" aria-label="Сводка истории MAC">${metrics.map(([label, value]) => `<article class="kpi"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`).join("")}</div>`;
}

export function macTimelineSummaryContent(events = [], { alreadyOrdered = false } = {}) {
  if (!events.length) return "";
  const ordered = alreadyOrdered ? events : chronologicalMacEvents(events);
  const appearances = ordered.filter((event) => !event.historyOnly && ["first", "present", "changed", "observation", "ambiguous"].includes(event.status));
  const sources = new Set(ordered.filter((event) => event.status !== "absent")
    .map((event) => String(event.source || event.snapshotName || "").trim()).filter(Boolean));
  const movementCount = ordered.reduce((sum, event) => sum + (Array.isArray(event.changes) ? event.changes.length : 0), 0);
  let firstTimestamp = null;
  let lastTimestamp = null;
  for (const event of appearances) {
    const timestamp = timelineTimestamp(event.date);
    if (timestamp === null) continue;
    if (firstTimestamp === null) firstTimestamp = timestamp;
    lastTimestamp = timestamp;
  }
  const metrics = [
    ["Событий", ordered.length],
    ["Выгрузок", appearances.length],
    ["Изменений", movementCount],
    ["Источников", sources.size],
    ["Первое появление", firstTimestamp !== null ? formatUtcTimelineDate(new Date(firstTimestamp).toISOString()) : "—"],
    ["Последнее появление", lastTimestamp !== null ? formatUtcTimelineDate(new Date(lastTimestamp).toISOString()) : "—"],
  ];
  return `<div class="kpi-grid mac-timeline-summary" aria-label="Сводка истории MAC">${metrics.map(([label, value]) => `<article class="kpi"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`).join("")}</div>`;
}

export function macTimelineAppearancesContent(events = [], { page = 1, pageSize = 100, total: providedTotal = null, prePaged = false } = {}) {
  const size = Math.max(1, Math.min(100, Number(pageSize) || 100));
  let total = 0;
  if (prePaged) total = Math.max(0, Number(providedTotal) || 0);
  else for (const event of events) if (!event.historyOnly && ["first", "present", "changed", "observation", "ambiguous"].includes(event.status)) total += 1;
  if (!total) return '<p class="empty">История появлений MAC пока пуста.</p>';
  const pages = Math.max(1, Math.ceil(total / size));
  const currentPage = Math.max(1, Math.min(pages, Number(page) || 1));
  const start = (currentPage - 1) * size;
  const pageLimitEnd = start + size;
  let pageEvents;
  if (prePaged) pageEvents = events;
  else {
    pageEvents = [];
    let appearanceIndex = 0;
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index];
      if (event.historyOnly || !["first", "present", "changed", "observation", "ambiguous"].includes(event.status)) continue;
      if (appearanceIndex >= start && appearanceIndex < pageLimitEnd) pageEvents.push(event);
      appearanceIndex += 1;
    }
  }
  const end = Math.min(total, start + (prePaged ? pageEvents.length : size));
  const rows = pageEvents.map((event) => {
    const device = event.after || event.device || {};
    const source = event.snapshotName || event.source || "Выгрузка";
    if (event.status === "ambiguous") return `<tr><td>${escapeHtml(formatUtcTimelineDate(event.date))}</td><td>${escapeHtml(source)}</td><td colspan="6">MAC найден у нескольких устройств · кандидатов ${Number(event.candidateCount || event.candidates?.length || 0)}. Полные данные кандидатов доступны в карточке хронологии.</td></tr>`;
    const address = device.address || device.physicalAddress || (device.inferredAddress ? `${device.inferredAddress} (по IP коммутатора)` : "—");
    return `<tr><td>${escapeHtml(formatUtcTimelineDate(event.date))}</td><td>${escapeHtml(source)}</td><td>${escapeHtml(device.manufacturer || device.vendor || "—")}</td><td>${escapeHtml(device.model || "—")}</td><td>${escapeHtml(device.ip || "—")}</td><td>${escapeHtml(address)}</td><td>${escapeHtml(device.room || "—")}</td><td>${escapeHtml(device.smartroomId || "—")}</td></tr>`;
  }).join("");
  return `<p class="muted">Появления ${start + 1}–${end} из ${total.toLocaleString("ru-RU")}</p><div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>Дата</th><th>Выгрузка</th><th>Производитель</th><th>Модель</th><th>IP</th><th>Адрес</th><th>Помещение</th><th>Smartroom ID</th></tr></thead><tbody>${rows}</tbody></table></div><div class="button-row"><button class="button secondary" type="button" data-mac-appearance-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>Назад</button><span class="muted">Страница ${currentPage} из ${pages}</span><button class="button secondary" type="button" data-mac-appearance-page="${currentPage + 1}" ${currentPage >= pages ? "disabled" : ""}>Дальше</button></div>`;
}

export function comparisonContent(comparison, { offset = 0, limit = 100, viewId = "", showMore = Boolean(viewId) } = {}) {
  const modified = Array.isArray(comparison.modified) ? comparison.modified : [];
  const ambiguousRows = Array.isArray(comparison.ambiguous) ? comparison.ambiguous : [];
  const identityConflicts = Array.isArray(comparison.identityConflicts) ? comparison.identityConflicts : [];
  const absent = Array.isArray(comparison.absent) ? comparison.absent : [];
  const pageData = Boolean(comparison.pageData);
  const modifiedTotal = Number.isSafeInteger(comparison.modifiedCount) ? comparison.modifiedCount : modified.length;
  const ambiguousTotal = Number.isSafeInteger(comparison.ambiguousCount) ? comparison.ambiguousCount : ambiguousRows.length;
  const identityConflictTotal = Number.isSafeInteger(comparison.identityConflictCount) ? comparison.identityConflictCount : identityConflicts.length;
  const absentTotal = Number.isSafeInteger(comparison.absentCount) ? comparison.absentCount : absent.length;
  const total = modifiedTotal + ambiguousTotal + identityConflictTotal + absentTotal;
  const pageSize = viewId ? Math.max(1, Math.min(100, Number(limit) || 100)) : Math.max(1, total);
  const pageOffset = Math.max(0, Math.min(total, Number(offset) || 0));
  const modifiedStart = pageData ? Number(comparison.pageOffsets?.modified || 0) : Math.min(pageOffset, modifiedTotal);
  const modifiedEnd = modifiedStart + (pageData ? modified.length : Math.max(0, Math.min(modifiedTotal, pageOffset + pageSize) - modifiedStart));
  const modifiedPage = pageData ? modified : modified.slice(modifiedStart, modifiedEnd);
  const ambiguousStart = pageData ? Number(comparison.pageOffsets?.ambiguous || 0) : Math.max(0, pageOffset - modifiedTotal);
  const ambiguousPage = pageData ? ambiguousRows : ambiguousRows.slice(ambiguousStart, Math.max(ambiguousStart, pageOffset + pageSize - modifiedTotal));
  const identityConflictStart = pageData ? Number(comparison.pageOffsets?.identityConflicts || 0) : Math.max(0, pageOffset - modifiedTotal - ambiguousTotal);
  const identityConflictPage = pageData ? identityConflicts : identityConflicts.slice(identityConflictStart, Math.max(identityConflictStart, pageOffset + pageSize - modifiedTotal - ambiguousTotal));
  const absentStart = pageData ? Number(comparison.pageOffsets?.absent || 0) : Math.max(0, pageOffset - modifiedTotal - ambiguousTotal - identityConflictTotal);
  const absentPage = pageData ? absent : absent.slice(absentStart, Math.max(absentStart, pageOffset + pageSize - modifiedTotal - ambiguousTotal - identityConflictTotal));
  const changes = modifiedPage.flatMap((device) => (device.changes || []).map((change) => ({ ...change, mac: device.after?.mac, room: device.after?.room })));
  const changeTable = changes.length
    ? `<div class="table-scroll"><table class="data-table" data-virtual-scroll="true"><thead><tr><th>MAC</th><th>Помещение</th><th>Поле</th><th>Было</th><th>Стало</th></tr></thead><tbody>${changes.map((row) => `<tr><td>${escapeHtml(row.mac)}</td><td>${escapeHtml(row.room)}</td><td>${escapeHtml(row.label)}</td><td>${escapeHtml(row.oldValue)}</td><td>${escapeHtml(row.newValue)}</td></tr>`).join("")}</tbody></table></div>`
    : "";
  const ambiguousSummary = viewId
    ? `Неоднозначные соответствия · показано ${ambiguousStart + 1}–${ambiguousStart + ambiguousPage.length} из ${ambiguousTotal}`
    : `Неоднозначные соответствия (${ambiguousTotal})`;
  const ambiguous = ambiguousPage.length
    ? `<details open><summary>${ambiguousSummary}</summary><ul>${ambiguousPage.map((item) => {
      const candidates = item.candidates || [];
      const identity = IDENTITY_CANDIDATE_FIELDS.slice(0, 4).map(([field]) => {
        const value = item.after?.[field];
        const normalized = Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value ?? "").trim();
        return normalized.length > 300 ? `${normalized.slice(0, 300)}… (показана часть)` : normalized;
      }).filter(Boolean).join(" · ");
      return `<li><strong>${escapeHtml(identity || "Устройство")}</strong><p class="muted">Соответствие не выбрано: проверьте различия между исходной записью и кандидатами.</p>${identityCandidateComparisonMarkup(item.after, candidates) || "Кандидаты не найдены"}</li>`;
    }).join("")}</ul></details>`
    : "";
  const identityConflictSummary = viewId
    ? `Конфликты вторичных идентификаторов · показано ${identityConflictStart + 1}–${identityConflictStart + identityConflictPage.length} из ${identityConflictTotal}`
    : `Конфликты вторичных идентификаторов (${identityConflictTotal})`;
  const identityConflictMarkup = identityConflictPage.length
    ? `<details open><summary>${identityConflictSummary}</summary><ul>${identityConflictPage.map((item) => {
      const describe = (device) => [device?.id, device?.deviceId, device?.serial, device?.mac].filter(Boolean).join(" · ") || "Без сильного идентификатора";
      return `<li>${escapeHtml(describe(item.after || item.selected))} — выбран: ${escapeHtml(describe(item.selected))}; конфликтующий alias: ${escapeHtml(describe(item.alternative))}</li>`;
    }).join("")}</ul></details>`
    : "";
  const absentSummary = viewId
    ? `Отсутствующие устройства · показано ${absentStart + 1}–${absentStart + absentPage.length} из ${absentTotal}`
    : `Отсутствующие устройства (${absentTotal})`;
  const absentMarkup = absentPage.length
    ? `<details open><summary>${absentSummary}</summary>${deviceTable(absentPage)}</details>`
    : "";
  const nextOffset = pageOffset + pageSize;
  const more = nextOffset < total && viewId && showMore
    ? `<button class="button secondary" type="button" data-comparison-more="${escapeHtml(viewId)}" data-next-offset="${nextOffset}">Показать следующие ${Math.min(pageSize, total - nextOffset)} из ${total - nextOffset} устройств</button>`
    : "";
  const summary = total && viewId
    ? `<p class="detail-count">Изменения, отсутствующие устройства и диагностика идентичности: <strong>${total.toLocaleString("ru-RU")}</strong> · показано ${Math.min(pageOffset + pageSize, total).toLocaleString("ru-RU")} из ${total.toLocaleString("ru-RU")}</p>`
    : "";
  const empty = total ? "" : '<p class="empty">Подтверждённых изменений нет.</p>';
  return `<section ${viewId ? `data-comparison-page="${escapeHtml(viewId)}"` : ""}>${summary}${changeTable}${ambiguous}${identityConflictMarkup}${absentMarkup}${empty}${more}</section>`;
}

export function comparisonDiagnosticsPageContent(page) {
  const rows = Array.isArray(page?.rows) ? page.rows : [];
  const total = Math.max(0, Number(page?.total) || 0);
  const offset = Math.max(0, Number(page?.offset) || 0);
  const limit = Math.max(1, Number(page?.limit) || 100);
  const rendered = rows.map(({ type, row }) => {
    if (type === "ambiguous") {
      const candidates = row.candidates || [];
      const identity = IDENTITY_CANDIDATE_FIELDS.slice(0, 4).map(([field]) => {
        const value = row.after?.[field];
        const normalized = Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value ?? "").trim();
        return normalized.length > 300 ? `${normalized.slice(0, 300)}… (показана часть)` : normalized;
      }).filter(Boolean).join(" · ");
      return `<li><strong>${escapeHtml(identity || "Устройство")}</strong><p class="muted">Соответствие не выбрано: проверьте различия между исходной записью и кандидатами.</p>${identityCandidateComparisonMarkup(row.after, candidates) || "Кандидаты не найдены"}</li>`;
    }
    const describe = (device) => [device?.id, device?.deviceId, device?.serial, device?.mac].filter(Boolean).join(" · ") || "Без сильного идентификатора";
    return `<li>${escapeHtml(describe(row.after || row.selected))} — выбран: ${escapeHtml(describe(row.selected))}; конфликтующий alias: ${escapeHtml(describe(row.alternative))}</li>`;
  }).join("");
  if (!total) return "";
  const shownEnd = Math.min(total, offset + rows.length);
  const pager = total > limit
    ? `<div class="action-row"><span class="muted">Диагностика идентичности ${offset + 1}–${shownEnd} из ${total.toLocaleString("ru-RU")}</span><button class="button secondary" type="button" data-comparison-diagnostic-page="${Math.max(0, offset - limit)}" ${page.hasPrevious ? "" : "disabled"}>Назад</button><button class="button secondary" type="button" data-comparison-diagnostic-page="${offset + limit}" ${page.hasNext ? "" : "disabled"}>Дальше</button></div>`
    : `<p class="muted">Диагностика идентичности: ${total.toLocaleString("ru-RU")}</p>`;
  return `<section data-comparison-diagnostics><details open><summary>Неоднозначности и конфликты идентичности · ${total.toLocaleString("ru-RU")}</summary><ul>${rendered}</ul>${pager}</details></section>`;
}
