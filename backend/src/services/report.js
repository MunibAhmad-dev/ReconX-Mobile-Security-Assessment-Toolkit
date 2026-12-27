import PDFDocument from 'pdfkit';

const COLOR = { critical: '#DC2626', high: '#D97706', medium: '#A16207', low: '#0284C7', info: '#64748B' };
const scoreColor = (s) => (s >= 80 ? '#16A34A' : s >= 60 ? '#D97706' : '#DC2626');
const date = (iso) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
/** The built-in PDF fonts only know Latin-1. */
const latin = (t) => String(t).replace(/→/g, '->').replace(/…/g, '...').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x09\x0A\x20-\xFF]/g, '?');

function headline(scan) {
  const { critical, high } = scan.counts;
  if (critical) return 'Urgent: at least one problem can be abused right now.';
  if (high) return 'Important problems were found. Plan the fixes soon.';
  if (scan.findings.length) return 'No serious problems. A few improvements are recommended.';
  return 'No problems were found by the selected checks.';
}

/** Writes the PDF report to a stream (the HTTP response). */
export function writePdf(scan, stream, { brand = 'ReconX' } = {}) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true, info: { Title: `Security report ${scan.number}`, Author: brand } });
  doc.pipe(stream);
  const width = doc.page.width - 100;
  const text = (t, x, y, o) => doc.text(latin(t), x, y, o);
  const space = (h) => { if (doc.y + h > doc.page.height - 70) doc.addPage(); };
  const title = (t) => { space(90); doc.moveDown(1).font('Helvetica-Bold').fontSize(15).fillColor('#0F172A'); text(t, 50); doc.moveDown(0.4); };

  // Cover band
  doc.rect(0, 0, doc.page.width, 190).fill('#0B0D12');
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#FFFFFF');
  if (brand === 'ReconX') doc.text('Recon', 50, 48, { continued: true }).fillColor('#3B82F6').text('X');
  else text(brand, 50, 48, { width: 340, height: 26, ellipsis: true });
  doc.fontSize(24).fillColor('#FFFFFF'); text(scan.host, 50, 92, { width: 340, height: 30, ellipsis: true });
  doc.font('Helvetica').fontSize(10).fillColor('#9AA3B2'); text(`Security assessment ${scan.number}\n${date(scan.createdAt)}`, 50, 130);
  doc.circle(485, 95, 44).lineWidth(7).stroke(scoreColor(scan.score));
  doc.font('Helvetica-Bold').fontSize(27).fillColor('#FFFFFF').text(String(scan.score), 441, 78, { width: 88, align: 'center' });
  doc.fontSize(10).fillColor('#9AA3B2').text(`Grade ${scan.grade}`, 441, 106, { width: 88, align: 'center' });

  doc.x = 50; doc.y = 205;
  title('Summary');
  doc.font('Helvetica').fontSize(11).fillColor('#334155'); text(headline(scan), 50, undefined, { width });
  doc.moveDown(0.8);
  let y = doc.y;
  Object.entries(scan.counts).filter(([s]) => s !== 'info').forEach(([severity, n], i) => {
    const x = 50 + i * (width / 4);
    doc.lineWidth(1).roundedRect(x, y, width / 4 - 10, 48, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
    doc.font('Helvetica-Bold').fontSize(18).fillColor(COLOR[severity]).text(String(n), x + 12, y + 8);
    doc.font('Helvetica').fontSize(9).fillColor('#64748B').text(severity.toUpperCase(), x + 12, y + 30);
  });
  doc.y = y + 58;

  title('Score by area');
  for (const c of scan.categories ?? []) {
    space(22); y = doc.y;
    doc.font('Helvetica').fontSize(10).fillColor('#334155').text(latin(c.name), 50, y, { width: 130 });
    doc.roundedRect(190, y + 2, 260, 7, 3).fill('#E2E8F0');
    if (c.score) doc.roundedRect(190, y + 2, Math.max(7, 2.6 * c.score), 7, 3).fill(scoreColor(c.score));
    doc.fillColor('#334155').text(`${c.score} / 100`, 460, y);
    doc.y = y + 20;
  }

  title(`Findings (${scan.findings.length})`);
  if (!scan.findings.length) { doc.font('Helvetica').fontSize(11).fillColor('#334155'); text('Nothing to fix.', 50); }
  scan.findings.forEach((f, i) => {
    space(130); y = doc.y;
    doc.rect(50, y, 3, 16).fill(COLOR[f.severity]);
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0F172A'); text(`${i + 1}. ${f.title}`, 62, y + 2, { width: width - 90 });
    const after = doc.y;
    doc.fontSize(9).fillColor(COLOR[f.severity]).text(f.severity.toUpperCase(), 465, y + 4, { width: 80, align: 'right' });
    doc.y = after + 2;
    doc.font('Helvetica').fontSize(8.5).fillColor('#64748B'); text(`${f.category} | ${f.affected} | ${f.reference}`, 62, undefined, { width: width - 12 });
    const part = (label, value, font = 'Helvetica', size = 10) => {
      if (!value) return;
      space(40);
      doc.moveDown(0.4).font('Helvetica-Bold').fontSize(9).fillColor('#475569'); text(label, 62);
      doc.font(font).fontSize(size).fillColor('#334155'); text(value, 62, undefined, { width: width - 12 });
    };
    part('Why it matters', f.detail);
    part('Evidence', f.evidence, 'Courier', 8.5);
    part('Known vulnerabilities', (f.vulnerabilities ?? []).map(describe).join('\n'), 'Helvetica', 9);
    part('Fix', f.recommendation);
    const [kind, code] = Object.entries(f.fixes ?? {})[0] ?? [];
    part(kind && `Example (${kind})`, code, 'Courier', 8.5);
    doc.moveDown(1.1);
  });

  title('OWASP Top 10:2025');
  for (const o of scan.owasp) {
    space(18); y = doc.y;
    const [label, color] = { issues: [`${o.findings} to fix`, COLOR.high], clear: ['No problems seen', '#16A34A'], manual: ['Needs a manual test', COLOR.info] }[o.status];
    doc.font('Helvetica').fontSize(10).fillColor('#334155').text(`${o.id}  ${o.name}`, 50, y, { width: 330 });
    doc.fillColor(color).text(label, 390, y, { width: 155, align: 'right' });
    doc.y = y + 17;
  }

  title('Scope and limits');
  doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
  text(`Checks run: ${scan.steps.filter((s) => s.status === 'done').map((s) => s.title).join(', ')}. ` +
    `${scan.requests} requests were sent to the target. The user confirmed authorization before starting. ` +
    'This is an automated configuration review, not a full penetration test: a high score does not prove the site is secure.', 50, undefined, { width });

  const { start, count } = doc.bufferedPageRange();
  for (let p = start; p < start + count; p++) {
    doc.switchToPage(p);
    doc.page.margins.bottom = 0; // writing in the margin must not add a page
    doc.font('Helvetica').fontSize(8).fillColor('#94A3B8').text(latin(`${brand} ${scan.number} | Confidential | Page ${p + 1} of ${count}`), 50, doc.page.height - 36, { width, align: 'center' });
  }
  doc.end();
}

/** "CVE-2021-41773 (critical, used in attacks, 99% likely within 30 days)" */
function describe(v) {
  const likely = v.epss >= 0.01 ? `${v.epss > 0.99 ? 'over 99' : Math.round(v.epss * 100)}% likely to be used within 30 days` : null;
  return `${v.id} (${[v.severity, v.exploited && 'used in real attacks', likely].filter(Boolean).join(', ')})`;
}

/** A leading =, +, - or @ would run as a formula in a spreadsheet, so it is defused. */
const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
export const toCsv = (scan) => [
  ['Severity', 'Title', 'Category', 'Affected', 'Reference', 'Evidence', 'Fix', 'Status', 'Note'],
  ...scan.findings.map((f) => [f.severity, f.title, f.category, f.affected, f.reference, f.evidence, f.recommendation, f.status, f.note]),
].map((row) => row.map(cell).join(',')).join('\r\n');

const LEVELS = ['critical', 'high', 'medium', 'low'];

/** Pass or fail for build pipelines. Findings marked as reviewed are ignored. */
export function gate(scan, { fail_on: failOn, min_score: minScore }) {
  const blocking = scan.findings.filter((f) => !f.reviewed && LEVELS.slice(0, LEVELS.indexOf(failOn) + 1).includes(f.severity));
  const finished = scan.status === 'complete';
  return {
    status: scan.status, score: scan.score, passed: finished && !blocking.length && scan.score >= minScore,
    blocking: blocking.map((f) => ({ id: f.id, title: f.title, severity: f.severity })),
  };
}

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Read-only web page for a shared link. All values are escaped; no scripts are used. */
export const sharedPage = (scan) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ReconX report · ${esc(scan.host)}</title><style>
body{margin:0;background:#0b0d12;color:#e2e8f0;font:16px/1.6 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:40px 20px}
b.x{color:#3b82f6}h1{font-size:30px;margin:24px 0 0;overflow-wrap:anywhere}.muted{color:#9aa3b2;font-size:14px}.top{display:flex;justify-content:space-between;align-items:center;gap:20px}
.score{font-size:44px;font-weight:800;text-align:right;line-height:1.1}.card{background:#14171e;border:1px solid #252a35;border-radius:16px;padding:18px 20px;margin:14px 0}
.sev{float:right;font-size:12px;font-weight:700;text-transform:uppercase}h2{font-size:20px;margin:32px 0 6px}h3{margin:0;font-size:17px}
pre{background:#0b0d12;border-radius:10px;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}p{margin:8px 0}
</style></head><body><main><b>Recon<b class="x">X</b></b><div class="top"><div><h1>${esc(scan.host)}</h1>
<div class="muted">${esc(scan.number)} · ${esc(date(scan.createdAt))}</div></div><div class="score" style="color:${scoreColor(scan.score)}">${esc(scan.score)}<div class="muted">Grade ${esc(scan.grade)}</div></div></div>
<p>${esc(headline(scan))}</p><h2>Findings (${scan.findings.length})</h2>${scan.findings.map((f) => `<section class="card"><span class="sev" style="color:${COLOR[f.severity]}">${esc(f.severity)}</span><h3>${esc(f.title)}</h3>
<div class="muted">${esc(f.category)} · ${esc(f.affected)}</div><p>${esc(f.detail)}</p><pre>${esc(f.evidence)}</pre><p><b>Fix:</b> ${esc(f.recommendation)}</p></section>`).join('')}
<p class="muted">Automated configuration review of an authorized target. This link expires automatically.</p></main></body></html>`;
