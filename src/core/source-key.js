export function buildSourceKey({ strategy, files = {}, mappings = {}, sourceDigests = {}, mergeVersion, addressReset } = {}) {
  const sources = Object.entries(files).filter(([, file]) => file).map(([role, file]) => ({
    role,
    name: String(file.name || ""),
    size: Number(file.size || 0),
    lastModified: Number(file.lastModified || 0),
    sha256: String(sourceDigests[role] || ""),
  }));
  return JSON.stringify({ strategy: String(strategy || ""), sources, mappings, ...(mergeVersion ? { mergeVersion } : {}), ...(addressReset ? { addressReset } : {}) });
}

export function sourceKeyAddressReset(sourceKey) {
  try { return Number(JSON.parse(sourceKey)?.addressReset) || 0; } catch { return 0; }
}
