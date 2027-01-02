import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_TYPING_CONFIG,
  getTypingConfig,
  applyTypingConfig,
  calculateTyping,
  buildTypingItem,
  typingGstLine,
  typingTotals,
  reportTypingMapping,
  parseTypingRate,
} from "../apps/desktop/src/lib/typing.ts";
import { calculateGstInvoice, computeGstChecksum } from "../apps/desktop/src/lib/gst.ts";
import { computeOwnerReport, reportToCsv } from "../apps/desktop/src/lib/reports.ts";
import {
  DEFAULT_PICKUP_REMINDER,
  isPendingPickup,
  pickupAge,
  pickupReadyAt,
  pickupAmountDue,
  canMovePickupToKhata,
  pendingPickups,
  filterPendingPickups,
  shouldShowPickupReminder,
} from "../apps/desktop/src/lib/pickups.ts";

const cfg = { defaultMode: "page", perPage: 12.5, flat: 80 };

test("typing rates start blank and reject invalid values", () => {
  assert.deepEqual(getTypingConfig([]), EMPTY_TYPING_CONFIG);
  assert.equal(EMPTY_TYPING_CONFIG.perPage, null);
  assert.equal(EMPTY_TYPING_CONFIG.flat, null);
  for (const v of ["", "  ", null, undefined, -1, "abc", Infinity]) {
    assert.equal(parseTypingRate(v), null);
  }
  assert.equal(parseTypingRate("0"), 0);
  assert.deepEqual(calculateTyping(EMPTY_TYPING_CONFIG, "page", 2), { ok: false, error: "rate" });
  assert.deepEqual(calculateTyping(EMPTY_TYPING_CONFIG, "flat", 2), { ok: false, error: "rate" });
});

test("typing settings update the existing built-in service", () => {
  const other = { id: "binding", name: "Binding", price: 60, enabled: true };
  const saved = applyTypingConfig(
    [other, { id: "dtp", name: "DTP / typing / resume", price: 0, enabled: false, unit: "job" }],
    cfg,
  );
  assert.equal(saved.length, 2);
  assert.deepEqual(saved[0], other);
  assert.equal(saved[1].name, "Typing / DTP");
  assert.equal(saved[1].enabled, false);
  assert.equal(saved[1].price, 12.5);
  assert.equal(saved[1].unit, "page");
  assert.deepEqual(getTypingConfig(saved), cfg);

  const flatOnly = applyTypingConfig([], { defaultMode: "page", perPage: null, flat: 80 });
  assert.equal(flatOnly[0].id, "dtp");
  assert.equal(flatOnly[0].unit, "job");
  assert.equal(flatOnly[0].price, 80);
});

test("per-page and flat typing line calculations", () => {
  const perPage = buildTypingItem("1", cfg, "page", "4", "  Rent agreement ");
  assert.equal(perPage.qty, 4);
  assert.equal(perPage.unitPrice, 12.5);
  assert.equal(perPage.total, 50);
  assert.equal(perPage.name, "Typing / DTP · Rent agreement");
  assert.equal(perPage.note, "Rent agreement");
  assert.equal(perPage.serviceId, "dtp");

  const flat = buildTypingItem("2", cfg, "flat", 7, "");
  assert.equal(flat.qty, 1);
  assert.equal(flat.unitPrice, 80);
  assert.equal(flat.total, 80);
  assert.equal(flat.typingPages, 7);
  assert.equal(flat.name, "Typing / DTP");
  assert.equal(flat.note, undefined);

  assert.equal(calculateTyping({ ...cfg, perPage: 0.1 }, "page", 3).total, 0.3);
  for (const pages of ["", 0, -1, 1.5, "x", 10000]) {
    assert.deepEqual(calculateTyping(cfg, "page", pages), { ok: false, error: "pages" });
  }
});

test("GST typing lines use the owner SAC and rate", () => {
  const base = "36AABCU9603R1Z";
  const gstin = base + computeGstChecksum(base);
  const settings = {
    serviceRates: {
      dtp: { sacHsn: "998386", rate: 18 },
      binding: { sacHsn: "998912", rate: 5 },
    },
  };
  const a = buildTypingItem("a", cfg, "page", 4, "Affidavit");
  const b = buildTypingItem("b", cfg, "flat", 2, "Resume");
  const la = typingGstLine(a, settings);
  const lb = typingGstLine(b, settings);
  assert.deepEqual(la, {
    description: "Typing / DTP · Affidavit",
    sacHsn: "998386",
    quantity: 4,
    unitPrice: 12.5,
    gstRate: 18,
  });

  const opts = {
    invoiceNumber: "INV/1",
    financialYear: "2026-27",
    sellerLegalName: "Test Shop",
    sellerGstin: gstin,
    customerName: "Customer",
    items: [la, lb],
  };
  const intra = calculateGstInvoice(opts);
  assert.equal(intra.taxableTotal, 130);
  assert.equal(intra.cgstTotal, 11.7);
  assert.equal(intra.sgstTotal, 11.7);
  assert.equal(intra.igstTotal, 0);
  assert.equal(intra.grandTotal, 153.4);

  const otherBase = "27AABCU9603R1Z";
  const inter = calculateGstInvoice({
    ...opts,
    customerGstin: otherBase + computeGstChecksum(otherBase),
  });
  assert.equal(inter.igstTotal, 23.4);
  assert.equal(inter.cgstTotal, 0);
  assert.equal(inter.grandTotal, 153.4);

  const unset = typingGstLine(a, { serviceRates: {} });
  assert.equal(unset.sacHsn, "");
  assert.equal(unset.gstRate, 0);
});

test("typing is grouped into one report service and shift total", () => {
  const now = new Date(2027, 0, 2, 12);
  const jobs = [
    {
      id: "1", createdAt: now.getTime(), status: "collected", kind: "service", amount: 60,
      walkInItems: [
        buildTypingItem("a", cfg, "page", 4, "Resume"),
        { id: "p", name: "B&W Print", qty: 5, unitPrice: 2, total: 10 },
      ],
    },
    {
      id: "2", createdAt: now.getTime(), status: "collected", kind: "service", amount: 80,
      walkInItems: [buildTypingItem("b", cfg, "flat", 3, "Affidavit")],
    },
    {
      id: "3", createdAt: now.getTime(), status: "cancelled", kind: "service", amount: 80,
      walkInItems: [buildTypingItem("c", cfg, "flat", 1)],
    },
  ];
  assert.deepEqual(typingTotals(jobs), { jobs: 2, lines: 2, pages: 7, amount: 130 });
  const mapped = jobs.map((j) => ({ ...j, ...reportTypingMapping(j) }));
  const report = computeOwnerReport(mapped, "today", { now });
  assert.deepEqual(
    report.byService.filter((r) => r.name === "Typing / DTP"),
    [{ name: "Typing / DTP", count: 5, revenue: 130 }],
  );
  assert.ok(reportToCsv(report).includes("Service,Typing / DTP,5,130.00"));

  const printed = reportTypingMapping({
    kind: "print", amount: 50, requestedServices: [{ id: "dtp", name: "Typing / DTP", price: 30 }],
  });
  assert.deepEqual(printed.billItems.map((x) => [x.name, x.total]), [["Document Print", 20], ["Typing / DTP", 30]]);
});

const now = new Date(2027, 0, 2, 20, 0).getTime();
const H = 3600000;
function job(id, status, hours, extra = {}) {
  return {
    id, token: "T" + id, title: "File " + id, kind: "print", status,
    createdAt: now - 200 * H,
    updatedAt: now,
    history: [{ status: "ready", at: now - hours * H }],
    amount: 40,
    ...extra,
  };
}

test("pending pickups include only ready or printed uncollected jobs", () => {
  const jobs = [
    job("1", "ready", 2),
    job("2", "printed", 3),
    job("3", "collected", 4),
    job("4", "cancelled", 4),
    job("5", "printing", 4),
    job("6", "received", 4),
    job("7", "failed", 4),
    job("8", "ready", 5, { kind: "service" }),
  ];
  assert.deepEqual(pendingPickups(jobs).map((j) => j.id), ["1", "2", "8"]);
  assert.equal(isPendingPickup(jobs[4], "printed"), true);
  assert.equal(isPendingPickup(jobs[2], "printed"), false);
});

test("pickup aging uses the latest ready time", () => {
  assert.deepEqual(pickupAge(job("1", "ready", 0.5), now), { ms: 0.5 * H, unit: "minutes", value: 30 });
  assert.equal(pickupAge(job("1", "ready", 5), now).unit, "hours");
  assert.equal(pickupAge(job("1", "ready", 5), now).value, 5);
  assert.deepEqual(pickupAge(job("1", "ready", 49), now), { ms: 49 * H, unit: "days", value: 2 });
  assert.equal(pickupAge(job("1", "ready", -1), now).ms, 0);

  const repeated = job("2", "ready", 10, {
    history: [{ status: "ready", at: now - 10 * H }, { status: "ready", at: now - 2 * H }],
  });
  assert.equal(pickupReadyAt(repeated), now - 2 * H);
  assert.equal(pickupReadyAt(job("3", "ready", 1, { history: [], updatedAt: now - 3 * H })), now - 3 * H);
  assert.equal(pickupReadyAt(job("4", "ready", 1, { history: undefined, updatedAt: undefined })), now - 200 * H);
});

test("pending pickup filters search and age, oldest first", () => {
  const jobs = [
    job("1", "ready", 0.2, { customerName: "Asha", customerPhone: "9876543210" }),
    job("2", "ready", 1),
    job("3", "printed", 24, { khataAccountId: "k1" }),
    job("4", "ready", 72),
    job("5", "ready", 168),
    job("6", "collected", 190),
  ];
  const accounts = [{ id: "k1", name: "Ravi", phone: "9123456789" }];
  const ids = (o = {}) => filterPendingPickups(jobs, { now, accounts, ...o }).map((j) => j.id);
  assert.deepEqual(ids(), ["5", "4", "3", "2", "1"]);
  assert.deepEqual(ids({ age: "hour" }), ["5", "4", "3", "2"]);
  assert.deepEqual(ids({ age: "day" }), ["5", "4", "3"]);
  assert.deepEqual(ids({ age: "3days" }), ["5", "4"]);
  assert.deepEqual(ids({ age: "week" }), ["5"]);
  assert.deepEqual(ids({ query: "ASHA" }), ["1"]);
  assert.deepEqual(ids({ query: "98765" }), ["1"]);
  assert.deepEqual(ids({ query: "ravi" }), ["3"]);
  assert.deepEqual(ids({ query: "T4" }), ["4"]);
  assert.deepEqual(ids({ query: "File 5" }), ["5"]);
  assert.deepEqual(ids({ query: "Asha", age: "day" }), []);
});

test("pickup amounts due and Khata eligibility", () => {
  const unpaid = job("1", "ready", 1);
  assert.equal(pickupAmountDue(unpaid), 40);
  assert.equal(canMovePickupToKhata(unpaid), true);
  assert.equal(pickupAmountDue({ ...unpaid, paid: true }), 0);
  assert.equal(pickupAmountDue({ ...unpaid, paymentMethod: "khata" }), 0);
  assert.equal(canMovePickupToKhata({ ...unpaid, paid: true }), false);
  assert.equal(canMovePickupToKhata({ ...unpaid, status: "collected" }), false);
  assert.equal(pickupAmountDue({ ...unpaid, amount: 0 }, 25), 25);
  assert.equal(pickupAmountDue({ ...unpaid, amount: 0, customerEstimate: { total: 30 } }), 30);
});

test("end-of-day reminder is opt-in and appears once daily", () => {
  const on = { enabled: true, time: "20:00" };
  assert.equal(DEFAULT_PICKUP_REMINDER.enabled, false);
  assert.equal(shouldShowPickupReminder(undefined, new Date(now), 5, null), false);
  assert.equal(shouldShowPickupReminder(DEFAULT_PICKUP_REMINDER, new Date(now), 5, null), false);
  assert.equal(shouldShowPickupReminder(on, new Date(now - 60000), 5, null), false);
  assert.equal(shouldShowPickupReminder(on, new Date(now), 5, null), true);
  assert.equal(shouldShowPickupReminder(on, new Date(now), 0, null), false);
  assert.equal(shouldShowPickupReminder(on, new Date(now), 5, "2027-01-02"), false);
  assert.equal(shouldShowPickupReminder(on, new Date(now + 24 * H), 5, "2027-01-02"), true);
});
