import zlib from "node:zlib";

function decodePdfStringLiteral(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (!next) break;
    i += 1;
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "(" || next === ")" || next === "\\") out += next;
    else if (/[0-7]/.test(next)) {
      const oct = raw.slice(i, i + 3).match(/^[0-7]{1,3}/)?.[0] ?? next;
      out += String.fromCharCode(parseInt(oct, 8));
      i += oct.length - 1;
    } else {
      out += next;
    }
  }
  return out;
}

function decodeHexPdfString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  if (clean.length < 2) return "";
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  const buf = Buffer.from(padded, "hex");
  // UTF-16BE BOM check
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let text = "";
    for (let i = 2; i + 1 < buf.length; i += 2) {
      text += String.fromCharCode((buf[i]! << 8) | buf[i + 1]!);
    }
    return text;
  }
  return buf.toString("latin1");
}

function extractOperatorsFromContentStream(streamText: string): string {
  const parts: string[] = [];
  const textBlocks = streamText.match(/BT[\s\S]*?ET/g) ?? [streamText];

  for (const block of textBlocks) {
    const tokenRegex = /\(((?:\\.|[^\\()])*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ|<([0-9a-fA-F\s]+)>\s*Tj/g;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(block)) !== null) {
      if (match[1] !== undefined) {
        parts.push(decodePdfStringLiteral(match[1]));
      } else if (match[2] !== undefined) {
        const innerRegex = /\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>/g;
        let inner: RegExpExecArray | null;
        let line = "";
        while ((inner = innerRegex.exec(match[2])) !== null) {
          if (inner[1] !== undefined) line += decodePdfStringLiteral(inner[1]);
          else if (inner[2] !== undefined) line += decodeHexPdfString(inner[2]);
        }
        if (line) parts.push(line);
      } else if (match[3] !== undefined) {
        parts.push(decodeHexPdfString(match[3]));
      }
    }
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Extracts readable text from a PDF buffer.
 * shortcut: pure-Node FlateDecode BT/ET parser handles standard text PDFs without custom ToUnicode CMap/OCR; swap with pdf-parse or pymupdf worker when external packages are available.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  if (!buffer.subarray(0, 5).toString("ascii").startsWith("%PDF-")) {
    throw new Error("Invalid PDF header");
  }

  const rawLatin = buffer.toString("latin1");
  const chunks: string[] = [];
  const streamRegex = /(<<[\s\S]*?>>)\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;

  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const dict = match[1] ?? "";
    const rawStream = match[2] ?? "";
    const streamBytes = Buffer.from(rawStream, "latin1");

    let decoded: string;
    if (/\/FlateDecode\b/.test(dict)) {
      try {
        decoded = zlib.inflateSync(streamBytes).toString("latin1");
      } catch {
        continue;
      }
    } else if (/\/Filter\b/.test(dict)) {
      continue;
    } else {
      decoded = rawStream;
    }

    const extracted = extractOperatorsFromContentStream(decoded);
    if (extracted.length > 0) {
      chunks.push(extracted);
    }
  }

  const text = chunks.join("\n").trim();
  if (!text) {
    throw new Error(
      "No extractable text found in PDF (document may be scanned or image-only)",
    );
  }
  return text;
}
