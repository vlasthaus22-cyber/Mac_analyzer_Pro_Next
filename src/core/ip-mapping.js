import { csvQuote } from "./csv-cell.js";
import { addressLocationParts, canCompletePhysicalAddress, isFloorOnlyAddress, keyText, normalizeIp, text } from "./normalize.js";

export const CURRENT_SWITCH_ADDRESS_SOURCE = "SmartRoom · точный IP коммутатора";

export function observeCurrentSwitchAddress(index, rawIp, rawAddress) {
  const ip = normalizeIp(rawIp);
  const address = text(rawAddress);
  if (!ip || !address || isFloorOnlyAddress(address)) return;
  if (!index.has(ip)) index.set(ip, address);
  else if (keyText(index.get(ip)) !== keyText(address)) index.set(ip, "");
}

export function applyCurrentSwitchAddress(device, index) {
  const address = index.get(normalizeIp(device.switchIp));
  if (!canApplySwitchAddress(device, address)) return false;
  device.address = address;
  device.fieldSources ||= {};
  device.fieldSources.address = CURRENT_SWITCH_ADDRESS_SOURCE;
  return true;
}

export function canApplySwitchAddress(device, address) {
  if (!address || device.switchAddressEvidenceConflict || device.switchAddressInferenceBlocked
    || !canCompletePhysicalAddress(device.address, address)
    || (text(device.physicalAddress) && !canCompletePhysicalAddress(device.physicalAddress, address))) return false;
  const location = addressLocationParts(address);
  return !["city", "site", "floor"].some((field) => keyText(device[field]) && keyText(location[field])
    && keyText(device[field]) !== keyText(location[field]));
}

export const DEFAULT_IP_ENRICHMENT_SETTINGS = Object.freeze({
  enabled: true,
  partialMatch: true,
  overwrite: false,
  historicalAddress: true,
});

export function normalizeIpEnrichmentSettings(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    enabled: typeof source.enabled === "boolean" ? source.enabled : DEFAULT_IP_ENRICHMENT_SETTINGS.enabled,
    partialMatch: typeof (source.partialMatch ?? source.partial_match) === "boolean"
      ? source.partialMatch ?? source.partial_match : DEFAULT_IP_ENRICHMENT_SETTINGS.partialMatch,
    overwrite: typeof (source.overwrite ?? source.overwriteExisting ?? source.overwrite_existing) === "boolean"
      ? source.overwrite ?? source.overwriteExisting ?? source.overwrite_existing : DEFAULT_IP_ENRICHMENT_SETTINGS.overwrite,
    historicalAddress: typeof (source.historicalAddress ?? source.auto_detect_address_by_ip) === "boolean"
      ? source.historicalAddress ?? source.auto_detect_address_by_ip : DEFAULT_IP_ENRICHMENT_SETTINGS.historicalAddress,
  };
}

export function detectIpMappingColumns(headers = [], rows = []) {
  let switchIndex = headers.findIndex((header) => /switch|nas.?ip|ip коммутатора/i.test(String(header || "")));
  if (switchIndex < 0) {
    const scores = headers.map((_, columnIndex) => {
      const values = rows.slice(0, 20).map((row) => text(row?.[columnIndex])).filter(Boolean);
      const matches = values.filter((value) => normalizeIp(value)).length;
      return { columnIndex, ratio: values.length ? matches / values.length : 0 };
    }).filter(({ ratio }) => ratio > 0.3).sort((left, right) => right.ratio - left.ratio);
    if (scores.length && (scores.length === 1 || scores[0].ratio > scores[1].ratio)) {
      switchIndex = scores[0].columnIndex;
    }
  }
  return {
    switchIndex,
    addressIndex: headers.findIndex((header) => /address|адрес|location|место|building/i.test(String(header || ""))),
  };
}

export function createIpMappingAccumulator() {
  let byIp = new Map();
  function accept(record) {
    const switchIp = normalizeIp(record?.switchIp);
    const address = text(record?.address);
    if (!switchIp || !address || /^(unknown|none|не указано)$/i.test(address)) return false;
    const existing = byIp.get(switchIp);
    if (existing && !isFloorOnlyAddress(existing.address) && isFloorOnlyAddress(address)) return false;
    byIp.set(switchIp, { switchIp, address, source: text(record.source) || "Ручное правило" });
    return true;
  }
  function acceptMany(records = []) {
    for (const record of records) accept(record);
  }
  function finish() {
    return [...finishMap().values()];
  }
  function finishMap() {
    const result = byIp;
    byIp = new Map();
    return result;
  }
  return Object.freeze({ accept, acceptMany, finish, finishMap });
}

export function normalizeIpMappings(records = []) {
  const accumulator = createIpMappingAccumulator();
  accumulator.acceptMany(records);
  return accumulator.finish();
}

export function createIpMappingIndex(records = [], { partialMatch = false } = {}) {
  const exact = new Map(normalizeIpMappings(records).map((item) => [item.switchIp, item]));
  const partial = new Map();
  if (partialMatch) {
    for (const item of exact.values()) {
      const octets = item.switchIp.split(".");
      if (octets.length !== 4) continue;
      const subnet = `${octets[0]}.${octets[1]}.${octets[2]}`;
      if (!partial.has(subnet)) partial.set(subnet, item);
      else if (partial.get(subnet)?.address !== item.address) partial.set(subnet, null);
    }
    for (const [subnet, mapping] of partial) if (!mapping) partial.delete(subnet);
  }
  return Object.freeze({ exact, partial });
}

export function applyIpMapping(device, mappings, settings = { enabled: true, partialMatch: false, overwrite: false }) {
  const normalizedSettings = normalizeIpEnrichmentSettings(settings);
  if (!normalizedSettings.enabled) return false;
  const switchIp = normalizeIp(device?.switchIp);
  if (!switchIp) return false;
  const index = mappings?.exact instanceof Map ? mappings : null;
  const exactMatch = index ? index.exact.has(switchIp) : mappings?.has(switchIp) === true;
  const mapping = index
    ? index.exact.get(switchIp) || (normalizedSettings.partialMatch ? index.partial.get(switchIp.split(".").slice(0, 3).join(".")) : null)
    : mappings?.get(switchIp);
  if (!mapping || isFloorOnlyAddress(mapping.address)) return false;
  if (!normalizedSettings.overwrite && (!canCompletePhysicalAddress(device.address, mapping.address) || (text(device.address) && !exactMatch))) return false;
  if (text(device.physicalAddress) && !isFloorOnlyAddress(device.physicalAddress) && !text(device.address)) return false;
  device.address = mapping.address;
  device.fieldSources ||= {};
  device.fieldSources.address = mapping.source || "IP mapping";
  if (!exactMatch) device.fieldSources.address += " (частичное совпадение /24)";
  return true;
}

export function isObservedSwitchAddress(device, field = "address") {
  const source = text(device?.fieldSources?.[field]);
  return !device?.switchAddressEvidenceConflict && (!source || source === "Main" || source === "SmartRoom");
}

export function createIpMappingDetector(existing = []) {
  const known = new Map(normalizeIpMappings(existing).map((item) => [item.switchIp, item]));
  const candidates = new Map();
  function accept(devices = []) {
    for (const device of Array.isArray(devices) ? devices : []) {
      const switchIp = normalizeIp(device?.switchIp);
      const address = text(device?.address);
      if (!switchIp || !address || !isObservedSwitchAddress(device) || isFloorOnlyAddress(address) || /^(unknown|none|не указано)$/i.test(address)) continue;
      if (!candidates.has(switchIp)) candidates.set(switchIp, new Set());
      candidates.get(switchIp).add(address);
    }
  }
  function finish() {
    const detected = [];
    for (const [switchIp, addresses] of candidates) {
      if (known.has(switchIp) || addresses.size !== 1) continue;
      detected.push({ switchIp, address: [...addresses][0], source: "Автоопределение из активного Final" });
    }
    return detected;
  }
  return Object.freeze({ accept, finish });
}

export function detectIpMappingsFromDevices(devices = [], existing = []) {
  const detector = createIpMappingDetector(existing);
  detector.accept(devices);
  return detector.finish();
}

export function ipMappingsCsv(records = []) {
  return `\uFEFF${["switchIp", "address", "source"].map(csvQuote).join(",")}\r\n${normalizeIpMappings(records).map((item) => [item.switchIp, item.address, item.source].map(csvQuote).join(",")).join("\r\n")}`;
}

export function ipMappingsJson(records = []) {
  return `${JSON.stringify(normalizeIpMappings(records).map(({ switchIp, address }) => ({ "IP контроллера": switchIp, "Физический адрес": address })), null, 2)}\n`;
}

export function ipMappingsXlsxSheets(records = []) {
  const mappings = normalizeIpMappings(records);
  return [{
    name: "IP_Address_Mapping",
    headings: ["IP контроллера", "Физический адрес"],
    rows: (async function* rows() {
      for (const { switchIp, address } of mappings) yield [switchIp, address];
    })(),
  }];
}
