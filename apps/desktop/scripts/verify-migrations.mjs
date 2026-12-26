import assert from "node:assert/strict";
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const entry = path.resolve(__dirname, "../src/lib/migrations.ts");

const bundled = await build({
  entryPoints: [entry],
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
});

const code = bundled.outputFiles[0].text;
const mod = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    key(i) { return [...map.keys()][i] ?? null; },
    removeItem(k) { map.delete(k); },
    setItem(k, v) { map.set(k, String(v)); },
  };
}

// 1. Seed realistic v1 shop data (no schemaVersion)
const v1Settings = {
  shopName: "Balaji Xerox & Print",
  upiId: "balajixerox@okhdfcbank",
  pricingEnabled: true,
  bwRate: 2,
  colourRate: 10,
  shopMode: true,
  services: [
    { id: "lamination", name: "Lamination", hint: "A4", unit: "sheet", price: 35, enabled: true },
    { id: "binding", name: "Spiral binding", hint: "Book", unit: "book", price: 55, enabled: true },
  ],
};
const v1Jobs = [
  {
    id: "j-101",
    requestNo: 1048,
    token: "PB-4102",
    title: "Resume.pdf",
    kind: "print",
    status: "collected",
    pages: 3,
    amount: 20,
    paid: true,
    paymentMethod: "upi",
    createdAt: 1700000000000,
  },
];

const store = makeMemoryStorage({
  "pb.settings": JSON.stringify(v1Settings),
  "pb.jobs": JSON.stringify(v1Jobs),
  "pb.reqno": "1048",
});

// 2. Run v1 -> v2 migration
const report = mod.migratePersistedState(store);
assert.equal(report.fromVersion, 1);
assert.equal(report.toVersion, 2);
assert.equal(report.migrated, true);
assert.ok(report.backupId, "Expected pre-migration backup snapshot");
assert.equal(report.preservedJobs, 1);
assert.equal(report.preservedServices, 2);

// 3. Verify zero data loss
const migratedSettings = JSON.parse(store.getItem("pb.settings"));
assert.equal(migratedSettings.shopName, "Balaji Xerox & Print");
assert.equal(migratedSettings.serverToken, "balaji-xerox-print");
assert.equal(migratedSettings.upiId, "balajixerox@okhdfcbank");
assert.equal(migratedSettings.schemaVersion, 2);
assert.equal(migratedSettings.mobileOnlyMode, false);
assert.equal(migratedSettings.services.length, 2);
assert.equal(migratedSettings.services[0].price, 35);

const migratedJobs = JSON.parse(store.getItem("pb.jobs"));
assert.equal(migratedJobs.length, 1);
assert.equal(migratedJobs[0].token, "PB-4102");
assert.equal(migratedJobs[0].paid, true);
assert.equal(migratedJobs[0].paymentMethod, "upi");
assert.deepEqual(migratedJobs[0].requestedServices, []);

// 4. Idempotent second run does not re-migrate
const report2 = mod.migratePersistedState(store);
assert.equal(report2.migrated, false);
assert.equal(report2.fromVersion, 2);

// 5. Retain max 5 snapshots
for (let i = 0; i < 7; i++) {
  mod.createBackupSnapshot("manual-" + i, store);
}
const backups = mod.listLocalBackups(store);
assert.equal(backups.length, 5);
assert.equal(backups[0].label, "manual-6");

console.log("PASS: v1->v2 zero-data-loss migration + 5-snapshot retention verified!");
