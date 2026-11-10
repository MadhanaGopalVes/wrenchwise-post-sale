const maximumExpandedWorkbookBytes = 25 * 1024 * 1024;
const maximumWorkbookEntries = 1_000;

function readUint16(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32(bytes: Uint8Array, offset: number) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function endOfCentralDirectory(bytes: Uint8Array) {
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65_557); offset -= 1) {
    if (readUint32(bytes, offset) === 0x06054b50) return offset;
  }
  return -1;
}

/** Rejects malformed, macro-enabled, and highly expanded OOXML archives before ExcelJS parses them. */
export function isSafeXlsxWorkbook(bytes: Uint8Array) {
  if (bytes.length < 22 || readUint32(bytes, 0) !== 0x04034b50) return false;
  const end = endOfCentralDirectory(bytes);
  if (end < 0) return false;
  const entryCount = readUint16(bytes, end + 10);
  const directorySize = readUint32(bytes, end + 12);
  let offset = readUint32(bytes, end + 16);
  if (!entryCount || entryCount > maximumWorkbookEntries || offset + directorySize > end) return false;

  let expandedBytes = 0;
  let hasContentTypes = false;
  let hasWorkbook = false;
  for (let entry = 0; entry < entryCount; entry += 1) {
    if (offset + 46 > end || readUint32(bytes, offset) !== 0x02014b50) return false;
    const nameLength = readUint16(bytes, offset + 28);
    const extraLength = readUint16(bytes, offset + 30);
    const commentLength = readUint16(bytes, offset + 32);
    const nameEnd = offset + 46 + nameLength;
    if (nameEnd > end) return false;
    const name = Buffer.from(bytes.subarray(offset + 46, nameEnd)).toString("utf8").toLowerCase();
    if (!name || name.startsWith("/") || name.split("/").includes("..") || name.includes("vbaproject.bin")) return false;
    expandedBytes += readUint32(bytes, offset + 24);
    if (expandedBytes > maximumExpandedWorkbookBytes) return false;
    hasContentTypes ||= name === "[content_types].xml";
    hasWorkbook ||= name === "xl/workbook.xml";
    offset = nameEnd + extraLength + commentLength;
  }
  return hasContentTypes && hasWorkbook;
}

export function assertSafeXlsxWorkbook(bytes: Uint8Array) {
  if (!isSafeXlsxWorkbook(bytes)) throw new Error("Workbook must be a safe, non-macro .xlsx file up to 25 MB when expanded.");
}
