"use client";

import { jsPDF } from "jspdf";
import { Button } from "@/components/ui/button";

export type InvoiceCharge = {
  date: string;
  description: string;
  sacCode: string;
  quantity: string;
  rate: string;
  amount: string;
};

export type InvoiceFolioData = {
  number: string;
  invoiceDate: string;
  guestName: string;
  companyName: string;
  guestAddress: string;
  guestGstin: string;
  guestPhoneEmail: string;
  nationalityId: string;
  bookingReference: string;
  roomType: string;
  guestCount: string;
  checkIn: string;
  checkOut: string;
  totalNights: string;
  charges: InvoiceCharge[];
  subtotal: string;
  corporateDiscount: string;
  netTaxableValue: string;
  cgst: string;
  sgst: string;
  gstOnFood: string;
  roundOff: string;
  grandTotal: string;
  advancePaid: string;
  balanceDue: string;
  amountInWords: string;
  paymentMode: string;
  paymentAmount: string;
  transactionId: string;
  paymentReference: string;
  paymentStatus: string;
  termsAndConditions?: string;
  footerText?: string;
  hotelName?: string;
  hotelAddress?: string;
  hotelContact?: string;
  hotelGstin?: string;
  sacCode?: string;
};

const defaultHotelDetails = {
  name: "Hotel Property",
  address: "",
  contact: "",
  gstin: "",
  sacCode: "996311",
};

const page = {
  width: 210,
  height: 297,
  margin: 14,
  contentWidth: 182,
};

function printableText(value: string) {
  return value.replace(/₹/g, "INR ").replace(/[—–]/g, "-").replace(/[·•]/g, "|");
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripTagsToLines(html: string): string[] {
  return decodeHtmlEntities(
    html
      .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function parseRichTextLines(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return stripTagsToLines(raw);
}

function parseTermsRows(raw?: string): [string, string][] {
  if (!raw || !raw.trim()) return [];

  const rows: [string, string][] = [];
  const listPattern = /<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = listPattern.exec(raw)) !== null) {
    const before = raw.slice(lastIndex, match.index);
    for (const line of stripTagsToLines(before)) {
      rows.push(["", line]);
    }

    const listType = match[1].toLowerCase();
    const listBody = match[2];
    const itemPattern = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let itemMatch: RegExpExecArray | null;
    let orderIndex = 1;
    let matchedItem = false;

    while ((itemMatch = itemPattern.exec(listBody)) !== null) {
      matchedItem = true;
      const text = stripTagsToLines(itemMatch[1]).join(" ").trim();
      if (!text) continue;
      rows.push([listType === "ul" ? "•" : `${orderIndex}.`, text]);
      orderIndex += 1;
    }

    if (!matchedItem) {
      for (const line of stripTagsToLines(listBody)) {
        rows.push([listType === "ul" ? "•" : `${orderIndex}.`, line]);
        orderIndex += 1;
      }
    }

    lastIndex = listPattern.lastIndex;
  }

  const after = raw.slice(lastIndex);
  for (const line of stripTagsToLines(after)) {
    rows.push(["", line]);
  }

  return rows;
}

function drawDetailsPanel(
  pdf: jsPDF,
  x: number,
  y: number,
  width: number,
  title: string,
  rows: [string, string][],
) {
  const isTermsPanel = title === "Terms & Conditions";
  const labelWidth = isTermsPanel ? 7 : 27;
  const preparedRows = rows.map(([label, value]) => {
    const valueIndent = isTermsPanel && label === "" ? 3 : labelWidth;
    const lines = pdf.splitTextToSize(printableText(value || "-"), width - valueIndent - 5);
    return { label, valueIndent, lines, height: Math.max(4.8, lines.length * 3.8) + 0.4 };
  });
  const panelHeight = 9 + preparedRows.reduce((total, row) => total + row.height, 0);

  pdf.setDrawColor(211, 220, 230);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(x, y, width, panelHeight, 2, 2, "S");
  pdf.setFillColor(239, 243, 248);
  pdf.roundedRect(x, y, width, 8, 2, 2, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(34, 57, 82);
  pdf.text(printableText(title).toUpperCase(), x + 3, y + 6);

  let rowY = y + 12;
  for (const row of preparedRows) {
    if (row.label === "•") {
      pdf.setFillColor(34, 40, 49);
      pdf.circle(x + 4, rowY - 1, 0.65, "F");
    } else if (row.label) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(99, 110, 123);
      pdf.text(printableText(row.label), x + 3, rowY);
    }
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(34, 40, 49);
    pdf.text(row.lines, x + row.valueIndent, rowY);
    rowY += row.height;
  }

  return panelHeight;
}

function drawChargeTableHeader(pdf: jsPDF, y: number) {
  const widths = [18, 55, 18, 28, 28, 35];
  const headings = ["Date", "Description", "SAC", "Qty / Nights", "Rate (INR)", "Amount (INR)"];
  let x = page.margin;

  pdf.setFillColor(239, 243, 248);
  pdf.setDrawColor(211, 220, 230);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  pdf.setTextColor(34, 57, 82);

  headings.forEach((heading, index) => {
    pdf.rect(x, y, widths[index], 8, "FD");
    const alignRight = index >= 4;
    pdf.text(heading, alignRight ? x + widths[index] - 2 : x + 2, y + 5.2, {
      align: alignRight ? "right" : "left",
    });
    x += widths[index];
  });

  return y + 8;
}

export function createInvoicePdf(invoice: InvoiceFolioData) {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const center = page.width / 2;
  let y = 16;

  const resolvedHotelName = invoice.hotelName?.trim() || defaultHotelDetails.name;
  const resolvedHotelAddress = invoice.hotelAddress?.trim() || defaultHotelDetails.address;
  const resolvedHotelContact = invoice.hotelContact?.trim() || defaultHotelDetails.contact;
  const resolvedHotelGstin = invoice.hotelGstin?.trim() || defaultHotelDetails.gstin;
  const resolvedSacCode = invoice.sacCode?.trim() || defaultHotelDetails.sacCode;
  const monogram = resolvedHotelName.charAt(0).toUpperCase() || "H";

  pdf.setDrawColor(36, 83, 128);
  pdf.setLineWidth(0.6);
  pdf.circle(center, y + 3, 5, "S");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(36, 83, 128);
  pdf.text(monogram, center, y + 6.5, { align: "center" });

  y += 14;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  pdf.setTextColor(34, 40, 49);
  pdf.text(printableText(resolvedHotelName), center, y, { align: "center" });
  y += 5;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(99, 110, 123);
  if (resolvedHotelAddress) {
    pdf.text(printableText(resolvedHotelAddress), center, y, { align: "center" });
    y += 4;
  }
  if (resolvedHotelContact) {
    pdf.text(printableText(resolvedHotelContact), center, y, { align: "center" });
    y += 4;
  }
  const taxMeta = [
    resolvedHotelGstin ? `GSTIN: ${resolvedHotelGstin}` : null,
    resolvedSacCode ? `SAC: ${resolvedSacCode}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  if (taxMeta) {
    pdf.text(taxMeta, center, y, { align: "center" });
    y += 5;
  }

  pdf.setDrawColor(36, 83, 128);
  pdf.setLineWidth(0.7);
  pdf.line(page.margin, y, page.width - page.margin, y);
  y += 5;

  const panelGap = 5;
  const panelWidth = (page.contentWidth - panelGap) / 2;
  const guestPanelHeight = drawDetailsPanel(pdf, page.margin, y, panelWidth, "Guest Details", [
    ["Guest Name", invoice.guestName],
    ["Company", invoice.companyName],
    ["Address", invoice.guestAddress],
    ["Guest GSTIN", invoice.guestGstin],
    ["Phone / Email", invoice.guestPhoneEmail],
    ["Nationality / ID", invoice.nationalityId],
  ]);
  const bookingPanelHeight = drawDetailsPanel(
    pdf,
    page.margin + panelWidth + panelGap,
    y,
    panelWidth,
    "Invoice & Booking Details",
    [
      ["Invoice No.", invoice.number],
      ["Invoice Date", invoice.invoiceDate],
      ["Booking / Res ID", invoice.bookingReference],
      ["Room Type", invoice.roomType],
      ["No. of Guests", invoice.guestCount],
      ["Check-in", invoice.checkIn],
      ["Check-out", invoice.checkOut],
      ["Total Nights", invoice.totalNights],
    ],
  );
  y += Math.max(guestPanelHeight, bookingPanelHeight) + 6;

  pdf.setFillColor(36, 83, 128);
  pdf.roundedRect(page.margin, y, page.contentWidth, 8, 2, 2, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(255, 255, 255);
  pdf.text("ITEMIZED CHARGES", page.margin + 3, y + 5.3);
  y = drawChargeTableHeader(pdf, y + 8);

  const columnWidths = [18, 55, 18, 28, 28, 35];
  for (const charge of invoice.charges) {
    const values = [
      charge.date,
      charge.description,
      charge.sacCode,
      charge.quantity,
      charge.rate,
      charge.amount,
    ];
    const wrapped = values.map((value, index) =>
      pdf.splitTextToSize(printableText(value), columnWidths[index] - 4),
    );
    const rowHeight = Math.max(9, ...wrapped.map((lines) => lines.length * 4 + 3));

    if (y + rowHeight > page.height - 55) {
      pdf.addPage();
      y = 16;
      y = drawChargeTableHeader(pdf, y);
    }

    let x = page.margin;
    pdf.setDrawColor(211, 220, 230);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(34, 40, 49);
    wrapped.forEach((lines, index) => {
      pdf.rect(x, y, columnWidths[index], rowHeight, "S");
      const alignRight = index >= 4;
      pdf.text(lines, alignRight ? x + columnWidths[index] - 2 : x + 2, y + 4.5, {
        align: alignRight ? "right" : "left",
      });
      x += columnWidths[index];
    });
    y += rowHeight;
  }

  const totals = [
    ["Subtotal (Taxable Value)", invoice.subtotal],
    ["Corporate Discount", invoice.corporateDiscount],
    ["Net Taxable Value", invoice.netTaxableValue],
    ["CGST", invoice.cgst],
    ["SGST", invoice.sgst],
    ["GST on Food & Beverage", invoice.gstOnFood],
    ["Round Off", invoice.roundOff],
    ["Grand Total", invoice.grandTotal],
    ["Less: Advance Paid", invoice.advancePaid],
    ["Net Balance Payable / Paid", invoice.balanceDue],
  ];
  const totalsHeight = totals.length * 4.5;
  if (y + totalsHeight + 48 > page.height - page.margin) {
    pdf.addPage();
    y = 16;
  }
  y += 4;

  const totalsX = page.width - page.margin - 99;
  const totalsWidth = 99;
  totals.forEach(([label, value]) => {
    const emphasized = label === "Grand Total" || label === "Net Balance Payable / Paid";
    pdf.setDrawColor(225, 230, 236);
    pdf.line(totalsX, y + 0.8, totalsX + totalsWidth, y + 0.8);
    pdf.setFont("helvetica", emphasized ? "bold" : "normal");
    pdf.setFontSize(7.2);
    pdf.setTextColor(34, 40, 49);
    pdf.text(printableText(label), totalsX + 2, y + 3.8);
    pdf.text(printableText(value), totalsX + totalsWidth - 2, y + 3.8, { align: "right" });
    y += 4.5;
  });

  y += 4;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(34, 40, 49);
  pdf.text("Amount in Words:", page.margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.text(
    pdf.splitTextToSize(printableText(invoice.amountInWords), page.contentWidth - 29),
    page.margin + 29,
    y,
  );
  y += 6;

  const infoGap = 5;
  const infoWidth = (page.contentWidth - infoGap) / 2;
  const paymentHeight = drawDetailsPanel(pdf, page.margin, y, infoWidth, "Payment Information", [
    ["Payment Mode", invoice.paymentMode],
    ["Amount Received", invoice.paymentAmount],
    ["Transaction ID", invoice.transactionId],
    ["Reference", invoice.paymentReference],
    ["Status", invoice.paymentStatus],
  ]);
  const parsedTerms = parseTermsRows(invoice.termsAndConditions);
  const termsRows: [string, string][] =
    parsedTerms.length > 0
      ? parsedTerms
      : [
          ["1.", "Please retain this invoice for your records."],
          ["2.", "All disputes are subject to local jurisdiction."],
        ];
  const termsHeight = drawDetailsPanel(
    pdf,
    page.margin + infoWidth + infoGap,
    y,
    infoWidth,
    "Terms & Conditions",
    termsRows,
  );
  y += Math.max(paymentHeight, termsHeight) + 8;

  if (y + 16 > page.height - page.margin) {
    pdf.addPage();
    y = 30;
  }
  const signatureWidth = 68;
  const rightSignatureX = page.width - page.margin - signatureWidth;
  pdf.setDrawColor(99, 110, 123);
  pdf.line(page.margin, y, page.margin + signatureWidth, y);
  pdf.line(rightSignatureX, y, rightSignatureX + signatureWidth, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(70, 78, 88);
  pdf.text("Guest Signature", page.margin, y + 4);
  pdf.text(`For ${printableText(resolvedHotelName)} - Authorized Signatory`, rightSignatureX, y + 4);

  const footerLines = parseRichTextLines(invoice.footerText);
  if (footerLines.length > 0) {
    const footerY = y + 11;
    if (footerY < page.height - 6) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(99, 110, 123);
      pdf.text(printableText(footerLines.join(" | ")), center, footerY, {
        align: "center",
        maxWidth: page.contentWidth,
      });
    }
  }

  return pdf.output("blob");
}

export function downloadInvoicePdf(invoice: InvoiceFolioData) {
  try {
    const pdfBlob = createInvoicePdf(invoice);
    const pdfUrl = URL.createObjectURL(pdfBlob);
    const anchor = document.createElement("a");
    anchor.href = pdfUrl;
    anchor.download = `${invoice.number.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(pdfUrl), 10_000);
  } catch (error) {
    console.error("Unable to download invoice PDF.", error);
    window.alert("Unable to generate the invoice PDF. Please try again.");
  }
}

export function printInvoicePdf(invoice: InvoiceFolioData) {
  try {
    const pdfBlob = createInvoicePdf(invoice);
    const pdfUrl = URL.createObjectURL(pdfBlob);
    const frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    frame.src = pdfUrl;
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        window.open(pdfUrl, "_blank");
      }
      setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(pdfUrl);
      }, 60_000);
    };
    document.body.appendChild(frame);
  } catch (error) {
    console.error("Unable to print invoice PDF.", error);
    window.alert("Unable to print the invoice PDF. Please try again.");
  }
}

function openInvoicePdf(invoice: InvoiceFolioData) {
  const popup = window.open("", "_blank", "popup,width=1200,height=900");
  if (!popup) {
    downloadInvoicePdf(invoice);
    return;
  }

  let pdfBlob: Blob;
  try {
    pdfBlob = createInvoicePdf(invoice);
  } catch (error) {
    popup.close();
    console.error("Unable to generate invoice PDF.", error);
    window.alert("Unable to generate the invoice PDF. Please try again.");
    return;
  }

  const pdfUrl = URL.createObjectURL(pdfBlob);
  popup.opener = null;
  popup.document.documentElement.lang = "en";
  popup.document.head.replaceChildren();

  const title = popup.document.createElement("title");
  title.textContent = `Invoice ${invoice.number}`;
  const viewport = popup.document.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  const style = popup.document.createElement("style");
  style.textContent = `
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; }
    body { display: flex; flex-direction: column; background: #343a40; color: #fff; font: 14px Arial, sans-serif; }
    .toolbar { min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 18px; background: #20252b; }
    .toolbar-title { font-weight: 600; }
    .toolbar-actions { display: flex; gap: 8px; }
    .toolbar-btn { border: 1px solid rgba(255,255,255,0.22); background: #2f3640; color: #fff; padding: 6px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; text-decoration: none; }
    .toolbar-btn:hover { background: #3d4652; }
    .viewer { min-height: 0; flex: 1; }
    .viewer iframe { width: 100%; height: 100%; border: 0; }
    @media print { .toolbar { display: none; } .viewer { height: 100vh; } }
  `;
  popup.document.head.append(viewport, title, style);

  const toolbar = popup.document.createElement("header");
  toolbar.className = "toolbar";
  const heading = popup.document.createElement("span");
  heading.className = "toolbar-title";
  heading.textContent = `${invoice.hotelName?.trim() || defaultHotelDetails.name} - Invoice ${invoice.number}`;

  const actions = popup.document.createElement("div");
  actions.className = "toolbar-actions";

  const printBtn = popup.document.createElement("button");
  printBtn.type = "button";
  printBtn.className = "toolbar-btn";
  printBtn.textContent = "Print";

  const downloadLink = popup.document.createElement("a");
  downloadLink.className = "toolbar-btn";
  downloadLink.href = pdfUrl;
  downloadLink.download = `${invoice.number.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  downloadLink.textContent = "Download PDF";

  actions.append(printBtn, downloadLink);

  const viewer = popup.document.createElement("main");
  viewer.className = "viewer";
  const frame = popup.document.createElement("iframe");
  frame.title = `Invoice PDF ${invoice.number}`;
  frame.src = `${pdfUrl}#view=Fit&zoom=page-fit`;
  viewer.append(frame);

  printBtn.addEventListener("click", () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  });

  popup.addEventListener("beforeunload", () => URL.revokeObjectURL(pdfUrl), { once: true });

  toolbar.append(heading, actions);
  popup.document.body.replaceChildren(toolbar, viewer);
}

export function InvoiceFolioButton({
  invoice,
  showAllActions = false,
}: {
  invoice: InvoiceFolioData;
  showAllActions?: boolean;
}) {
  if (!showAllActions) {
    return (
      <div className="inline-flex items-center gap-gutter-xs">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-9 font-label text-label-md"
          aria-label={`View invoice ${invoice.number}`}
          onClick={() => openInvoicePdf(invoice)}
        >
          View
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-9 font-label text-label-md"
          aria-label={`Download invoice ${invoice.number} as PDF`}
          onClick={() => downloadInvoicePdf(invoice)}
        >
          PDF
        </Button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-gutter-xs">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-9 font-label text-label-md"
        aria-label={`View invoice ${invoice.number}`}
        onClick={() => openInvoicePdf(invoice)}
      >
        View
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-9 font-label text-label-md"
        aria-label={`Print invoice ${invoice.number}`}
        onClick={() => printInvoicePdf(invoice)}
      >
        Print
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-9 font-label text-label-md"
        aria-label={`Download invoice ${invoice.number} as PDF`}
        onClick={() => downloadInvoicePdf(invoice)}
      >
        Download PDF
      </Button>
    </div>
  );
}
