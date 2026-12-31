import type { jsPDF as JsPDF } from 'jspdf';
import type { CompanySettings, Quotation } from '../types';
import { formatDateIST, formatDateTimeIST, formatINRText, formatThickness, formatWeight } from './format';

export const ESTIMATE_STAMP = 'ESTIMATE – SUBJECT TO FINAL CONFIRMATION';
export const PRICE_DISCLAIMER =
  'Prices are indicative and based on the current material rate. GST and applicable charges are excluded. Final quotation is confirmed by our sales team.';
export const RUNNING_METER_NOTE = 'Prices are per running meter, excluding GST. Final quote is confirmed on call.';

export interface QuotationPdfInput {
  quotation: Quotation;
  company: CompanySettings;
  /** Optional data URL (PNG/JPEG) of the uploaded company logo. */
  logoDataUrl?: string | null;
}

const NAVY: [number, number, number] = [10, 26, 51];
const NAVY_2: [number, number, number] = [22, 50, 98];
const ORANGE: [number, number, number] = [242, 107, 29];
const STEEL: [number, number, number] = [114, 129, 150];
const LIGHT: [number, number, number] = [236, 239, 243];
const TEXT: [number, number, number] = [30, 38, 52];

/** Vector "perforated tray" brand mark used when no logo has been uploaded. */
function drawBrandMark(doc: JsPDF, x: number, y: number, size: number) {
  doc.setFillColor(...ORANGE);
  doc.roundedRect(x, y, size, size, 1.6, 1.6, 'F');
  // U-shaped tray profile
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(size * 0.07);
  const p = size * 0.22;
  doc.lines(
    [
      [0, size - 2 * p],
      [size - 2 * p, 0],
      [0, -(size - 2 * p)],
    ],
    x + p,
    y + p,
    [1, 1],
    'S',
    false,
  );
  // perforations
  doc.setFillColor(255, 255, 255);
  const r = size * 0.045;
  for (let i = 0; i < 3; i++) {
    doc.circle(x + p + (size - 2 * p) * (0.25 + i * 0.25), y + size - p - size * 0.14, r, 'F');
  }
}

export async function buildQuotationPdf({ quotation: q, company, logoDataUrl }: QuotationPdfInput): Promise<JsPDF> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = ((autoTableModule as any).autoTable ?? (autoTableModule as any).default) as (
    doc: JsPDF,
    opts: Record<string, unknown>,
  ) => void;

  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;

  doc.setProperties({
    title: `${q.quotation_number} - Product Price Estimate`,
    subject: 'Primeline Trays product price estimate',
    author: company.company_name,
    creator: company.company_name,
  });

  // ---- Header band ----------------------------------------------------------
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 40, 'F');
  doc.setFillColor(...NAVY_2);
  doc.rect(0, 36, W, 4, 'F');
  doc.setFillColor(...ORANGE);
  doc.rect(0, 40, W, 1.4, 'F');

  let textX = M;
  let logoDrawn = false;
  if (logoDataUrl) {
    try {
      const props = doc.getImageProperties(logoDataUrl);
      const h = 18;
      const w = Math.min(40, (props.width / props.height) * h);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(M - 1.5, 9.5, w + 3, h + 3, 1.5, 1.5, 'F');
      doc.addImage(logoDataUrl, props.fileType || 'PNG', M, 11, w, h);
      textX = M + w + 6;
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn) {
    drawBrandMark(doc, M, 10, 18);
    textX = M + 24;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text((company.company_name || 'SSD Engineers').toUpperCase(), textX, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(186, 195, 207);
  doc.text('PERFORATED CABLE TRAY MANUFACTURER', textX, 25);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...ORANGE);
  doc.text('PRODUCT PRICE ESTIMATE', W - M, 18, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(q.quotation_number, W - M, 24.5, { align: 'right' });
  doc.setTextColor(186, 195, 207);
  doc.text(formatDateIST(q.created_at), W - M, 29.5, { align: 'right' });

  // ---- Stamp ----------------------------------------------------------------
  let y = 49;
  doc.setDrawColor(...ORANGE);
  doc.setFillColor(255, 245, 237);
  doc.setLineWidth(0.4);
  doc.roundedRect(M, y, W - 2 * M, 9, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(177, 65, 16);
  doc.text(ESTIMATE_STAMP, W / 2, y + 6, { align: 'center' });

  // ---- Customer + quotation info -------------------------------------------
  y += 15;
  const colW = (W - 2 * M - 6) / 2;
  const boxH = 34;
  const infoBox = (x: number, title: string, rows: [string, string][]) => {
    doc.setFillColor(...LIGHT);
    doc.roundedRect(x, y, colW, boxH, 1.5, 1.5, 'F');
    doc.setFillColor(...NAVY);
    doc.rect(x, y, 1.4, boxH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...STEEL);
    doc.text(title, x + 5, y + 6);
    let ry = y + 12;
    rows.forEach(([k, v]) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...STEEL);
      doc.text(k, x + 5, ry);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...TEXT);
      const val = doc.splitTextToSize(v || '-', colW - 34)[0] as string;
      doc.text(val, x + 30, ry);
      ry += 5.4;
    });
  };
  infoBox(M, 'CUSTOMER DETAILS', [
    ['Name', q.customer_name],
    ['Phone', q.customer_phone],
    ['Email', q.customer_email ?? '-'],
    ['Company', q.customer_company ?? '-'],
  ]);
  infoBox(M + colW + 6, 'ESTIMATE DETAILS', [
    ['Estimate No.', q.quotation_number],
    ['Date', formatDateTimeIST(q.created_at)],
    ['Pricing', 'Product-wise per kg'],
    ['Products', `${q.items.length} item(s)`],
  ]);

  // ---- Items table ------------------------------------------------------------
  y += boxH + 7;
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [['#', 'Product', 'Dimensions (W × H)', 'Thickness', 'Weight (kg)', 'Price (Rs./kg)', 'Subtotal (Rs.)']],
    body: q.items.map((it, i) => [
      String(i + 1),
      it.material ? `${it.product_name} (${it.material})` : it.product_name || 'Perforated Cable Tray',
      `${it.width_mm} × ${it.height_mm} mm`,
      `${formatThickness(it.thickness_mm)} mm`,
      formatWeight(it.weight_kg),
      formatINRText(it.rate_per_kg).replace('Rs. ', ''),
      formatINRText(it.subtotal).replace('Rs. ', ''),
    ]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.4, textColor: TEXT, lineColor: [217, 222, 229], lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [246, 248, 250] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      2: { fontStyle: 'bold' },
      3: { halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });
  y = ((doc as any).lastAutoTable?.finalY ?? y) + 6;

  // ---- Totals -------------------------------------------------------------------
  if (y > H - 85) {
    doc.addPage();
    y = 20;
  }
  const tW = 86;
  const tX = W - M - tW;
  doc.setFillColor(...LIGHT);
  doc.roundedRect(tX, y, tW, 26, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...STEEL);
  doc.text('Total Weight', tX + 5, y + 7);
  doc.text('Products Selected', tX + 5, y + 12.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...TEXT);
  doc.text(`${formatWeight(q.total_weight_kg)} kg`, tX + tW - 5, y + 7, { align: 'right' });
  doc.text(`${q.items.length} item(s)`, tX + tW - 5, y + 12.5, { align: 'right' });
  doc.setFillColor(...NAVY);
  doc.roundedRect(tX, y + 16, tW, 10, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text('ESTIMATED GRAND TOTAL', tX + 5, y + 22.4);
  doc.setFontSize(11);
  doc.setTextColor(255, 190, 140);
  doc.text(formatINRText(q.grand_total), tX + tW - 5, y + 22.6, { align: 'right' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(...STEEL);
  doc.text('Excluding GST and applicable charges.', tX + tW, y + 31, { align: 'right' });

  // calculation note (left of totals)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...STEEL);
  const calc = doc.splitTextToSize(
    `Calculation: Estimated subtotal = Weight (kg) × Rate per kg. ${q.items.length} product line(s).`,
    W - 2 * M - tW - 8,
  );
  doc.text(calc, M, y + 6);

  // ---- Disclaimer ---------------------------------------------------------------
  y += 38;
  doc.setDrawColor(217, 222, 229);
  doc.setLineWidth(0.3);
  const disc = doc.splitTextToSize(PRICE_DISCLAIMER, W - 2 * M - 10);
  const disc2 = doc.splitTextToSize(RUNNING_METER_NOTE, W - 2 * M - 10);
  const dH = 10 + (disc.length + disc2.length) * 4.2;
  doc.roundedRect(M, y, W - 2 * M, dH, 1.5, 1.5, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text('PRICING DISCLAIMER', M + 5, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...TEXT);
  doc.text(disc, M + 5, y + 11);
  doc.setTextColor(...STEEL);
  doc.text(disc2, M + 5, y + 11 + disc.length * 4.2);

  // ---- Footer (every page) ----------------------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFillColor(...NAVY);
    doc.rect(0, H - 22, W, 22, 'F');
    doc.setFillColor(...ORANGE);
    doc.rect(0, H - 22, W, 0.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(company.company_name.toUpperCase(), M, H - 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(186, 195, 207);
    const contact = [
      `Phone: ${company.phone}`,
      `WhatsApp: ${company.whatsapp_number}`,
      company.email ? `Email: ${company.email}` : null,
    ]
      .filter(Boolean)
      .join('   |   ');
    doc.text(contact, M, H - 10.5);
    if (company.address) {
      doc.text(doc.splitTextToSize(company.address, W - 2 * M - 30)[0] as string, M, H - 6);
    }
    doc.text(`Page ${i} of ${pages}`, W - M, H - 6, { align: 'right' });
  }

  return doc;
}

export async function downloadQuotationPdf(input: QuotationPdfInput): Promise<void> {
  const doc = await buildQuotationPdf(input);
  const slug = (input.company.company_name || 'SSD-Engineers').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  doc.save(`${input.quotation.quotation_number}-${slug}-Estimate.pdf`);
}

/** Loads an image URL as a data URL for embedding in the PDF (returns null on failure / CORS). */
export async function loadImageAsDataUrl(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!/image\/(png|jpe?g)/.test(blob.type)) return null; // jsPDF supports PNG/JPEG reliably
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
