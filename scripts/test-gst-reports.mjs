#!/usr/bin/env node
import assert from "node:assert/strict";
import {
  computeGstChecksum,
  validateGstin,
  financialYearLabel,
  allocateGstInvoiceNumber,
  calculateGstInvoice,
  amountInWordsIndian,
  renderGstInvoiceHtml,
} from "../apps/desktop/src/lib/gst.ts";
import { computeOwnerReport, reportToCsv } from "../apps/desktop/src/lib/reports.ts";

// 1. GSTIN checksum & format validation
const validBase = "36AABCU9603R1Z";
const chk = computeGstChecksum(validBase);
const validGstin = validBase + chk;
const ok = validateGstin(validGstin);
assert.equal(ok.valid, true, "valid GSTIN should pass");
assert.equal(ok.stateCode, "36");
assert.equal(ok.stateName, "Telangana");

// Bad checksum rejected
const wrongChar = chk === "0" ? "1" : "0";
assert.equal(validateGstin(validBase + wrongChar).valid, false, "bad checksum must fail");
// Bad length & unknown state rejected
assert.equal(validateGstin("36AABCU9603R1").valid, false);
assert.equal(validateGstin("99AABCU9603R1Z" + computeGstChecksum("99AABCU9603R1Z")).valid, false);

// 2. FY numbering (Apr-Mar, sequential, no gaps)
assert.equal(financialYearLabel(new Date(2027, 0, 2)), "2026-27");  // Jan 2, 2027
assert.equal(financialYearLabel(new Date(2027, 2, 31)), "2026-27"); // Mar 31, 2027
assert.equal(financialYearLabel(new Date(2027, 3, 1)), "2027-28");  // Apr 1, 2027

const n1 = allocateGstInvoiceNumber({}, "PH", new Date(2027, 0, 2));
assert.equal(n1.invoiceNumber, "PH/2026-27/0001");
const n2 = allocateGstInvoiceNumber(n1.nextCounters, "PH", new Date(2027, 0, 2));
assert.equal(n2.invoiceNumber, "PH/2026-27/0002");
const n3 = allocateGstInvoiceNumber(n2.nextCounters, "PH", new Date(2027, 3, 1));
assert.equal(n3.invoiceNumber, "PH/2027-28/0001");

// 3. Intra-state (CGST+SGST) vs Inter-state (IGST) + B2C vs B2B
const intraInv = calculateGstInvoice({
  invoiceNumber: "INV/2026-27/0001",
  financialYear: "2026-27",
  sellerLegalName: "Sri Sai Xerox",
  sellerGstin: validGstin,
  customerName: "Ramesh",
  items: [{ description: "Photocopy", sacHsn: "998912", quantity: 50, unitPrice: 2, gstRate: 18 }],
});
assert.equal(intraInv.invoiceType, "B2C");
assert.equal(intraInv.supplyType, "intra");
assert.equal(intraInv.taxableTotal, 100);
assert.equal(intraInv.cgstTotal, 9);
assert.equal(intraInv.sgstTotal, 9);
assert.equal(intraInv.igstTotal, 0);
assert.equal(intraInv.grandTotal, 118);

const kaBase = "29AABCU9603R1Z";
const kaGstin = kaBase + computeGstChecksum(kaBase);
const interInv = calculateGstInvoice({
  invoiceNumber: "INV/2026-27/0002",
  financialYear: "2026-27",
  sellerLegalName: "Sri Sai Xerox",
  sellerGstin: validGstin,
  customerName: "Acme Bangalore Pvt Ltd",
  customerGstin: kaGstin,
  items: [{ description: "Project Binding", sacHsn: "998912", quantity: 2, unitPrice: 250, gstRate: 12 }],
});
assert.equal(interInv.invoiceType, "B2B");
assert.equal(interInv.supplyType, "inter");
assert.equal(interInv.cgstTotal, 0);
assert.equal(interInv.sgstTotal, 0);
assert.equal(interInv.igstTotal, 60);
assert.equal(interInv.grandTotal, 560);

// 4. Amount in words (Indian numbering format)
assert.equal(amountInWordsIndian(0), "Rupees Zero Only");
assert.equal(amountInWordsIndian(118), "Rupees One Hundred Eighteen Only");
assert.equal(amountInWordsIndian(123456.78), "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Seventy Eight Paise Only");
assert.equal(amountInWordsIndian(10500000), "Rupees One Crore Five Lakh Only");

// 5. HTML render (80mm & A4)
assert.ok(renderGstInvoiceHtml(intraInv, "80mm").includes("TAX INVOICE (B2C)"));
assert.ok(renderGstInvoiceHtml(interInv, "a4").includes("INTER-STATE (IGST)"));

// 6. Owner Reports (local computation + GST summary + CSV)
const now = new Date(2027, 0, 2, 14, 0, 0);
const rep = computeOwnerReport(
  [
    { id: "1", createdAt: new Date(2027, 0, 2, 10, 15).getTime(), status: "Completed", amount: 118, paid: true, paymentMethod: "upi", requestedServices: ["Photocopy"], gstInvoice: intraInv },
    { id: "2", createdAt: new Date(2027, 0, 2, 10, 45).getTime(), status: "Completed", amount: 80, paid: true, paymentMethod: "cash", requestedServices: ["Passport photos"] },
    { id: "3", createdAt: new Date(2027, 0, 2, 13, 10).getTime(), status: "Completed", amount: 50, paid: false, paymentMethod: "khata", requestedServices: ["Lamination"] },
  ],
  "today",
  { now },
);
assert.equal(rep.totalJobs, 3);
assert.equal(rep.totalRevenue, 248);
assert.equal(rep.paymentSplit.upi, 118);
assert.equal(rep.paymentSplit.cash, 80);
assert.equal(rep.paymentSplit.khata, 50);
assert.equal(rep.busiestHours[10].count, 2);
assert.equal(rep.gstSummary.invoiceCount, 1);
assert.equal(rep.gstSummary.totalTax, 18);
assert.ok(reportToCsv(rep).includes("Photocopy"));

console.log("All GST & Owner Reports TS unit tests passed!");
