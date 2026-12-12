/* Dependency-free designed PDF export used by the Citizen and Veterinary portals.
 * Builds a small, valid PDF with a branded header, summary cards, status tiles,
 * a registry table, advisory notes and page footers. No browser print dialog. */

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 42;
const CONTENT_W = PAGE_W - MARGIN * 2;

const C = {
  green: [0.058, 0.286, 0.227],
  greenDark: [0.031, 0.196, 0.157],
  greenSoft: [0.925, 0.965, 0.945],
  amber: [0.913, 0.659, 0.298],
  sand: [0.976, 0.965, 0.941],
  ink: [0.086, 0.118, 0.157],
  mute: [0.365, 0.408, 0.463],
  line: [0.853, 0.871, 0.886],
  soft: [0.973, 0.978, 0.984],
  white: [1, 1, 1],
  rust: [0.658, 0.263, 0.122],
  rustSoft: [0.984, 0.918, 0.878],
  mint: [0.714, 0.933, 0.843],
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad(value) {
  return String(value).padStart(2, "0");
}

function stamp(date = new Date()) {
  const ymd = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return {
    ymd,
    time,
    id: `PS-DR-${ymd}-${time}`,
    display: `${pad(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())} IST`,
  };
}

function safeText(value) {
  return String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2713\u2714]/g, "")
    .replace(/\u2022/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x20-\x7E]/g, "?");
}

function pdfString(value) {
  return safeText(value)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function rgb(color) {
  return `${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)}`;
}

function charWidth(ch, size, bold) {
  if (ch === " ") return size * 0.28;
  if (/[ilI.,:;'!|`]/.test(ch)) return size * 0.25;
  if (/[mMW@%]/.test(ch)) return size * (bold ? 0.88 : 0.83);
  if (/[A-Z0-9]/.test(ch)) return size * (bold ? 0.64 : 0.6);
  if (/[a-z]/.test(ch)) return size * (bold ? 0.56 : 0.52);
  return size * 0.55;
}

function measure(value, size, bold = false) {
  let total = 0;
  for (const ch of safeText(value)) total += charWidth(ch, size, bold);
  return total;
}

function wrapText(value, maxWidth, size, bold = false) {
  const paragraphs = String(value ?? "").split("\n");
  const lines = [];
  paragraphs.forEach((paragraph) => {
    const words = safeText(paragraph).split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      return;
    }
    let line = "";
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate, size, bold) <= maxWidth) {
        line = candidate;
        return;
      }
      if (line) {
        lines.push(line);
        line = "";
      }
      if (measure(word, size, bold) <= maxWidth) {
        line = word;
        return;
      }
      let chunk = "";
      for (const ch of word) {
        if (chunk && measure(chunk + ch, size, bold) > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      line = chunk;
    });
    if (line) lines.push(line);
  });
  return lines.length ? lines : [""];
}

class PdfPage {
  constructor() {
    this.ops = [];
  }

  rect(x, yTop, width, height, fill, stroke, strokeWidth = 0.6) {
    const y = PAGE_H - yTop - height;
    this.ops.push("q", `${rgb(fill)} rg`, `${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`);
    if (stroke) {
      this.ops.push(`${rgb(stroke)} RG`, `${strokeWidth.toFixed(2)} w`, `${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`);
    }
    this.ops.push("Q");
  }

  line(x1, yTop1, x2, yTop2, stroke, strokeWidth = 0.7) {
    this.ops.push("q", `${rgb(stroke)} RG`, `${strokeWidth.toFixed(2)} w`, `${x1.toFixed(2)} ${(PAGE_H - yTop1).toFixed(2)} m`, `${x2.toFixed(2)} ${(PAGE_H - yTop2).toFixed(2)} l S`, "Q");
  }

  text(x, yTop, value, options = {}) {
    const {
      size = 10,
      bold = false,
      fill = C.ink,
      maxWidth,
      align = "left",
      lineHeight = size * 1.38,
    } = options;
    const lines = maxWidth ? wrapText(value, maxWidth, size, bold) : safeText(value).split("\n");
    lines.forEach((line, index) => {
      const width = measure(line, size, bold);
      let xPos = x;
      if (align === "right") xPos = x - width;
      if (align === "center") xPos = x - width / 2;
      const baseline = PAGE_H - yTop - size - index * lineHeight;
      this.ops.push(
        "BT",
        `/${bold ? "F2" : "F1"} ${size.toFixed(2)} Tf`,
        `${rgb(fill)} rg`,
        `${xPos.toFixed(2)} ${baseline.toFixed(2)} Td`,
        `(${pdfString(line)}) Tj`,
        "ET"
      );
    });
    return yTop + Math.max(1, lines.length) * lineHeight;
  }
}

function drawHeader(page, doc, compact) {
  const bandHeight = compact ? 78 : 116;
  page.rect(0, 0, PAGE_W, bandHeight, C.greenDark);
  page.rect(0, bandHeight, PAGE_W, 4, C.amber);

  const logoY = compact ? 20 : 26;
  page.rect(MARGIN, logoY, 34, 34, C.white);
  page.text(MARGIN + 17, logoY + 10, "PS", { size: 12, bold: true, fill: C.greenDark, align: "center" });

  const textX = MARGIN + 44;
  page.text(textX, logoY + 1, "PASHUSAHAY", { size: 9, bold: true, fill: C.mint });
  page.text(textX, logoY + 16, doc.title, { size: compact ? 14 : 17, bold: true, fill: C.white, maxWidth: 310 });
  if (!compact) {
    page.text(textX, logoY + 43, doc.subtitle, { size: 8.6, fill: C.mint, maxWidth: 350 });
  }

  page.text(PAGE_W - MARGIN, logoY + 2, doc.reportId, { size: 8.2, bold: true, fill: C.white, align: "right" });
  page.text(PAGE_W - MARGIN, logoY + 17, doc.generatedAt, { size: 8, fill: C.mint, align: "right" });

  const pillW = 76;
  page.rect(PAGE_W - MARGIN - pillW, logoY + 31, pillW, 15, C.amber);
  page.text(PAGE_W - MARGIN - pillW / 2, logoY + 35, doc.badge || "OFFICIAL EXPORT", { size: 6.8, bold: true, fill: C.greenDark, align: "center" });
}

function drawSectionTitle(page, label, y, aside = "") {
  page.rect(MARGIN, y, 3, 12, C.amber);
  page.text(MARGIN + 10, y - 1, label, { size: 10.5, bold: true, fill: C.green });
  if (aside) {
    page.text(PAGE_W - MARGIN, y, aside, { size: 8, fill: C.mute, align: "right" });
  }
  page.line(MARGIN, y + 18, PAGE_W - MARGIN, y + 18, C.line, 0.7);
  return y + 25;
}

function drawInfoCards(page, identity, yTop, identityLabel = "CITIZEN / UNIT") {
  const gap = 9;
  const cardW = (CONTENT_W - gap) / 2;
  const fields = [
    [identityLabel, identity.name],
    ["REGISTERED ID", identity.id],
    ["JURISDICTION", identity.jurisdiction],
    ["HELPLINE", identity.helpline],
  ];
  fields.forEach(([label, value], index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = MARGIN + col * (cardW + gap);
    const y = yTop + row * 52;
    page.rect(x, y, cardW, 45, C.soft, C.line);
    page.text(x + 10, y + 7, label, { size: 7.2, bold: true, fill: C.mute });
    page.text(x + 10, y + 20, value, { size: 10, bold: true, fill: C.ink, maxWidth: cardW - 20 });
  });
  return yTop + 105;
}

function drawStatTiles(page, stats, yTop) {
  const gap = 8;
  const tileW = (CONTENT_W - gap * 3) / 4;
  stats.forEach(([value, label], index) => {
    const x = MARGIN + index * (tileW + gap);
    page.rect(x, yTop, tileW, 56, C.greenSoft, C.line);
    page.rect(x, yTop, tileW, 3, C.green);
    page.text(x + tileW / 2, yTop + 10, String(value), { size: 19, bold: true, fill: C.green, align: "center" });
    page.text(x + tileW / 2, yTop + 37, label, { size: 7.2, bold: true, fill: C.mute, align: "center" });
  });
  return yTop + 64;
}

function normalizeCase(item, index) {
  const source = item || {};
  const animal = source.animal || source.title || (source.species ? `${source.species}${source.breed ? ` / ${source.breed}` : ""}` : "Animal case");
  const note = source.note || source.dx || source.where || "Registered welfare incident";
  const place = source.place || source.where || source.owner || "Kolkata jurisdiction";
  const near = source.near || source.foot || source.by || "Ward 1-28 grid";
  const when = source.when || source.visit || source.status || "Recent report";
  const src = source.src || "Citizen portal";
  return {
    id: source.id || source.tag || `CASE-${index + 1}`,
    animal,
    note,
    place,
    near,
    when,
    src,
    displayAnimal: `${animal} - ${note}`,
    displayPlace: `${place} - ${near}`,
    displayWhen: `${when} - ${src}`,
    status: source.status || (source.next ? "Clinical follow-up" : "Reported"),
  };
}

function normalizeAdvisory(item) {
  if (Array.isArray(item)) return { title: item[0] || "", body: item[1] || "" };
  if (typeof item === "string") return { title: "", body: item };
  return { title: item?.title || "", body: item?.body || "" };
}

function statusColor(status) {
  if (/resolved|released|stable|closed|verified/i.test(status)) return C.green;
  if (/progress|active|dispatch|transit|treatment|urgent|critical/i.test(status)) return C.rust;
  return C.green;
}

function buildCaseLayout(item, columns) {
  const cells = columns.map((column) => {
    const text = String(item[column.key] || "-");
    return { ...column, lines: wrapText(text, column.width - 14, 8.1, column.key === "id") };
  });
  const maxLines = Math.max(...cells.map((cell) => cell.lines.length));
  return { cells, height: Math.max(36, maxLines * 11 + 14) };
}

function drawTableHeader(page, yTop, columns) {
  page.rect(MARGIN, yTop, CONTENT_W, 23, C.green);
  let x = MARGIN;
  columns.forEach((column) => {
    page.text(x + 7, yTop + 7, column.label, { size: 7.3, bold: true, fill: C.white });
    x += column.width;
  });
  return yTop + 23;
}

function drawCaseRow(page, yTop, item, layout, index, columns) {
  page.rect(MARGIN, yTop, CONTENT_W, layout.height, index % 2 ? C.white : C.soft);
  page.line(MARGIN, yTop + layout.height, PAGE_W - MARGIN, yTop + layout.height, C.line, 0.5);

  let x = MARGIN;
  layout.cells.forEach((cell) => {
    if (cell.key === "status") {
      const tone = statusColor(item.status);
      cell.lines.forEach((line, lineIndex) => {
        page.text(x + 7, yTop + 7 + lineIndex * 11, line, { size: 8.1, bold: true, fill: tone, maxWidth: cell.width - 14 });
      });
    } else {
      cell.lines.forEach((line, lineIndex) => {
        page.text(x + 7, yTop + 7 + lineIndex * 11, line, { size: 8.1, bold: cell.key === "id", fill: cell.key === "id" ? C.green : C.ink, maxWidth: cell.width - 14 });
      });
    }
    x += cell.width;
  });
  columns.slice(0, -1).forEach((column, columnIndex) => {
    const sepX = MARGIN + columns.slice(0, columnIndex + 1).reduce((sum, col) => sum + col.width, 0);
    page.line(sepX, yTop, sepX, yTop + layout.height, C.line, 0.4);
  });
}

function drawAdvisory(page, yTop, advisory, index) {
  const numberW = 18;
  page.rect(MARGIN, yTop, numberW, 18, C.green);
  page.text(MARGIN + numberW / 2, yTop + 4, String(index + 1), { size: 8.5, bold: true, fill: C.white, align: "center" });

  let x = MARGIN + numberW + 10;
  let y = yTop;
  if (advisory.title) {
    page.text(x, y, advisory.title, { size: 8.8, bold: true, fill: C.green, maxWidth: CONTENT_W - numberW - 12 });
    y += 13;
  }
  y = page.text(x, y, advisory.body, { size: 8.2, fill: C.ink, maxWidth: CONTENT_W - numberW - 12, lineHeight: 11 });
  return y + 6;
}

function finalizePdf(pages) {
  const pageStart = 3;
  const contentStart = pageStart + pages.length;
  const fontRegular = contentStart + pages.length;
  const fontBold = fontRegular + 1;
  const objects = new Array(fontBold + 1);

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageStart + i} 0 R`).join(" ")}] /Count ${pages.length} >>`;

  pages.forEach((page, index) => {
    objects[pageStart + index] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentStart + index} 0 R >>`;
    const stream = page.ops.join("\n");
    objects[contentStart + index] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  objects[fontRegular] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[fontBold] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return pdf;
}

export function buildDesignedRegistryPdf(options = {}) {
  const now = stamp();
  const identity = {
    name: "Citizen User",
    id: "Not provided",
    jurisdiction: "Kolkata Municipal Corp (Wards 1-28)",
    helpline: "1962 / 033-2286-1000",
    ...(options.identity || {}),
  };
  const cases = (options.cases || []).map(normalizeCase);
  const advisories = (options.advisories || []).map(normalizeAdvisory);
  const doc = {
    title: options.title || "DAILY CITIZEN REGISTRY",
    subtitle: options.subtitle || "Citizen welfare incident report snapshot - Kolkata Municipal Corporation",
    badge: options.badge || "OFFICIAL EXPORT",
    reportId: options.reportId || now.id,
    generatedAt: now.display,
  };

  const active = cases.filter((item) => /progress|active|dispatch|transit|treatment|urgent|critical/i.test(item.status)).length;
  const care = cases.filter((item) => /care|stable|shelter|observation|follow-up/i.test(item.status)).length;
  const resolved = cases.filter((item) => /resolved|released|closed/i.test(item.status)).length;
  const stats = [
    [cases.length, "TOTAL REPORTS"],
    [active, "ACTIVE"],
    [care + resolved, "IN CARE / CLOSED"],
    [advisories.length, "ADVISORY NOTES"],
  ];

  const columns = [
    { key: "id", label: "CASE ID", width: 94 },
    { key: "displayAnimal", label: "ANIMAL / CONDITION", width: 126 },
    { key: "displayPlace", label: "LOCATION", width: 108 },
    { key: "displayWhen", label: "REPORTED", width: 76 },
    { key: "status", label: "STATUS", width: 107 },
  ];

  const pages = [];
  let page = new PdfPage();
  pages.push(page);
  drawHeader(page, doc, false);

  let y = drawInfoCards(page, identity, 138, options.identityLabel);
  y = drawStatTiles(page, stats, y);
  y += 8;
  y = drawSectionTitle(page, "CASE REGISTRY", y, `${cases.length} record${cases.length === 1 ? "" : "s"}`);
  y = drawTableHeader(page, y, columns);

  const nextPage = () => {
    page = new PdfPage();
    pages.push(page);
    drawHeader(page, doc, true);
    y = 101;
  };

  cases.forEach((item, index) => {
    const layout = buildCaseLayout(item, columns);
    if (y + layout.height > PAGE_H - 62) {
      nextPage();
      y = drawTableHeader(page, y, columns);
    }
    drawCaseRow(page, y, item, layout, index, columns);
    y += layout.height;
  });

  if (advisories.length) {
    if (y + 92 > PAGE_H - 62) nextPage();
    y += 10;
    y = drawSectionTitle(page, "PUBLIC ADVISORY NOTES", y, `${advisories.length} notices`);
    advisories.forEach((advisory, index) => {
      const advisoryHeight = 24 + wrapText(`${advisory.title} ${advisory.body}`, CONTENT_W - 30, 8.2).length * 11;
      if (y + advisoryHeight > PAGE_H - 62) {
        nextPage();
        y = drawSectionTitle(page, "PUBLIC ADVISORY NOTES (CONT.)", y, "");
      }
      y = drawAdvisory(page, y, advisory, index);
    });
  }

  pages.forEach((exportPage, index) => {
    exportPage.line(MARGIN, PAGE_H - 45, PAGE_W - MARGIN, PAGE_H - 45, C.line, 0.7);
    exportPage.text(MARGIN, PAGE_H - 39, options.footerLeft || "PashuSahay - Citizen Services Division | Generated from local registry snapshot", { size: 7.2, fill: C.mute });
    exportPage.text(PAGE_W - MARGIN, PAGE_H - 39, `Page ${index + 1} of ${pages.length}  |  ${doc.reportId}`, { size: 7.2, fill: C.mute, align: "right" });
  });

  return finalizePdf(pages);
}

export function downloadDesignedRegistryPdf(options = {}) {
  const now = stamp();
  const pdf = buildDesignedRegistryPdf(options);
  const rawName = options.filename || `PashuSahay_Citizen_Daily_Registry_${now.ymd}_${now.time}.pdf`;
  const filename = safeText(rawName).replace(/[^A-Za-z0-9._-]/g, "_");
  try {
    const blob = new Blob([pdf], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (error) {
    return false;
  }
}
