import { jsPDF } from 'jspdf';

export interface PdfReportOptions {
  title: string;
  subtitle?: string;
  location?: string;
  sections: Array<{
    heading: string;
    rows: Array<[string, string]>;
  }>;
  notes?: string[];
}

export function downloadPdfReport(opts: PdfReportOptions, filename = 'farm-assist-report.pdf') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  let y = 52;
  const maxWidth = 507;

  // Monochrome header
  doc.setFillColor(15, 15, 15);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('FARM-ASSIST AI', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Empowering Farmers With Smart Solutions!', margin, 52);
  doc.text(new Date().toLocaleString(), 595 - margin, 52, { align: 'right' });

  y = 104;
  doc.setTextColor(15, 15, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(opts.title, margin, y);
  y += 18;

  if (opts.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    doc.text(opts.subtitle, margin, y);
    y += 16;
  }
  if (opts.location) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(22, 163, 74);
    doc.text(`Location: ${opts.location}`, margin, y);
    y += 18;
  }

  for (const section of opts.sections) {
    if (y > 740) {
      doc.addPage();
      y = 50;
    }
    doc.setDrawColor(220, 220, 220);
    doc.line(margin, y, margin + maxWidth, y);
    y += 18;
    doc.setTextColor(15, 15, 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(section.heading, margin, y);
    y += 16;

    doc.setFontSize(10);
    for (const [k, v] of section.rows) {
      if (y > 760) {
        doc.addPage();
        y = 50;
      }
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(55, 65, 81);
      doc.text(`${k}:`, margin, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 15, 15);
      const wrapped = doc.splitTextToSize(String(v), maxWidth - 150);
      doc.text(wrapped, margin + 150, y);
      y += Math.max(15, wrapped.length * 13);
    }
    y += 8;
  }

  if (opts.notes && opts.notes.length > 0) {
    if (y > 720) {
      doc.addPage();
      y = 50;
    }
    doc.setDrawColor(220, 220, 220);
    doc.line(margin, y, margin + maxWidth, y);
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Recommendations & Notes', margin, y);
    y += 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const note of opts.notes) {
      const wrapped = doc.splitTextToSize(`• ${note}`, maxWidth);
      if (y + wrapped.length * 12 > 770) {
        doc.addPage();
        y = 50;
      }
      doc.text(wrapped, margin, y);
      y += wrapped.length * 13;
    }
  }

  doc.setFontSize(8.5);
  doc.setTextColor(120, 120, 120);
  doc.text('Farm-Assist – Smart Technology for Smarter Farming. Verify critical decisions with local agronomists.', margin, 815);

  doc.save(filename);
}
