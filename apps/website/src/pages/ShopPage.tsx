import { ArrowRight, Clock, ExternalLink, FileText, MapPin, Phone, Printer, Share2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { AdSlot } from "../components/AdSlot";
import { apiBase, fetchPublicShop, type AppRemoteConfig, type PublicShopView } from "../lib/api";

export function ShopPage({ slug, config }: { slug: string; config: AppRemoteConfig }) {
  const [shop, setShop] = useState<PublicShopView | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "notfound">("loading");

  useEffect(() => {
    let alive = true;
    setStatus("loading");
    void fetchPublicShop(slug).then((data) => {
      if (!alive) return;
      if (!data) {
        setShop(null);
        setStatus("notfound");
        document.title = "Shop not found — PrintHub";
      } else {
        setShop(data);
        setStatus("ok");
        document.title = `${data.display_name || "Print Shop"} — PrintHub`;
      }
    });
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (shop?.noindex) {
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "robots";
        document.head.appendChild(meta);
      }
      meta.content = "noindex, nofollow";
      return () => {
        if (meta) meta.content = "index, follow";
      };
    }
    return undefined;
  }, [shop?.noindex]);

  if (status === "loading") {
    return (
      <main className="shop-pub-wrap">
        <div className="shop-pub-card">
          <p className="shop-pub-muted">Loading shop page…</p>
        </div>
      </main>
    );
  }

  if (status === "notfound" || !shop) {
    return (
      <main className="shop-pub-wrap">
        <div className="shop-pub-card shop-pub-empty">
          <Printer size={32} />
          <h1>Shop page not found</h1>
          <p className="shop-pub-muted">
            This print shop has not turned on its public page yet, or the link is no longer active.
          </p>
        </div>
      </main>
    );
  }

  const sendFilesUrl = shop.bridge_slug ? `${apiBase || ""}/b/${encodeURIComponent(shop.bridge_slug)}` : "";
  const pageUrl = typeof window !== "undefined" ? window.location.href : "";
  const waShareText = encodeURIComponent(
    `${shop.display_name}${shop.address ? " — " + shop.address : ""}${shop.timings ? " (" + shop.timings + ")" : ""}\n${pageUrl}`,
  );
  const waDigits = (shop.whatsapp || shop.phone || "").replace(/\D/g, "");
  const waDirectUrl = waDigits ? `https://wa.me/${waDigits.length === 10 ? "91" + waDigits : waDigits}` : "";

  return (
    <main className="shop-pub-wrap">
      <article className="shop-pub-card">
        <div className="shop-pub-head">
          <div className="shop-pub-avatar" aria-hidden="true">
            <Printer size={26} />
          </div>
          <div>
            <span className="shop-pub-pill">Verified PrintHub Shop</span>
            <h1 className="shop-pub-name">{shop.display_name}</h1>
            {shop.address && (
              <p className="shop-pub-line">
                <MapPin size={15} />
                <span>{shop.address}</span>
              </p>
            )}
            {shop.timings && (
              <p className="shop-pub-line">
                <Clock size={15} />
                <span>{shop.timings}</span>
              </p>
            )}
          </div>
        </div>

        <div className="shop-pub-actions">
          {sendFilesUrl && (
            <a className="btn shop-pub-cta" href={sendFilesUrl} target="_blank" rel="noreferrer">
              <Upload size={16} />
              Send files to this shop
            </a>
          )}
          {shop.maps_url && (
            <a className="shop-pub-outline" href={shop.maps_url} target="_blank" rel="noreferrer">
              <MapPin size={16} />
              Open in Google Maps
              <ExternalLink size={14} />
            </a>
          )}
          {waDirectUrl && (
            <a className="shop-pub-outline" href={waDirectUrl} target="_blank" rel="noreferrer">
              <Phone size={16} />
              WhatsApp shop
            </a>
          )}
          <a
            className="shop-pub-outline"
            href={`https://wa.me/?text=${waShareText}`}
            target="_blank"
            rel="noreferrer"
          >
            <Share2 size={16} />
            Share on WhatsApp
          </a>
        </div>

        {shop.services.length > 0 && (
          <section className="shop-pub-sec" aria-labelledby="shop-services-heading">
            <h2 id="shop-services-heading">Services &amp; Prices</h2>
            <div className="shop-pub-grid">
              {shop.services.map((sv) => (
                <div key={sv.id || sv.name} className="shop-pub-svc">
                  <span className="shop-pub-svc-name">{sv.name}</span>
                  <strong className="shop-pub-svc-price">
                    ₹{sv.price}
                    <small>/{sv.unit}</small>
                  </strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {shop.phone && (
          <p className="shop-pub-contact">
            Phone: <a href={`tel:${shop.phone}`}>{shop.phone}</a>
          </p>
        )}
      </article>

      {(() => {
        const labels: Record<string, [string, string]> = {"en":["Free document templates","Need a format? Free templates (resume, affidavit, letters…)"],"hi":["मुफ़्त दस्तावेज़ टेम्पलेट","फ़ॉर्मेट चाहिए? मुफ़्त टेम्पलेट (रिज़्यूमे, शपथपत्र, पत्र…)"],"te":["ఉచిత పత్రాల టెంప్లేట్లు","ఫార్మాట్ కావాలా? ఉచిత టెంప్లేట్లు (రెజ్యూమ్, అఫిడవిట్, లేఖలు…)"],"ta":["இலவச ஆவண வார்ப்புருக்கள்","வடிவம் வேண்டுமா? இலவச வார்ப்புருக்கள் (ரெஸ்யூமே, உறுதிமொழிப் படிவம், கடிதங்கள்…)"],"kn":["ಉಚಿತ ದಾಖಲೆ ಟೆಂಪ್ಲೇಟ್‌ಗಳು","ಮಾದರಿ ಬೇಕೇ? ಉಚಿತ ಟೆಂಪ್ಲೇಟ್‌ಗಳು (ರೆಸ್ಯೂಮೆ, ಪ್ರಮಾಣ ಪತ್ರ, ಪತ್ರಗಳು…)"],"ml":["സൗജന്യ രേഖാ ടെംപ്ലേറ്റുകൾ","ഒരു ഫോർമാറ്റ് വേണോ? സൗജന്യ ടെംപ്ലേറ്റുകൾ (റെസ്യൂമെ, സത്യവാങ്മൂലം, കത്തുകൾ…)"],"mr":["मोफत दस्तऐवज टेम्पलेट्स","नमुना हवा आहे? मोफत टेम्पलेट्स (रेझ्युमे, प्रतिज्ञापत्र, पत्रे…)"],"bn":["বিনামূল্যের নথি টেমপ্লেট","ফরম্যাট দরকার? বিনামূল্যের টেমপ্লেট (রেজ্যুমে, হলফনামা, চিঠি…)"]};
        let lang = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase().split(/[-_]/)[0];
        if (!labels[lang]) {
          try { lang = (localStorage.getItem("ph.custLang") || localStorage.getItem("printhub.lang") || navigator.language || document.documentElement.lang || "en").toLowerCase().split(/[-_]/)[0]; } catch { lang = "en"; }
        }
        const label = labels[lang] || labels.en;
        return (
          <a href={shop.bridge_slug ? "/templates?sendto=" + encodeURIComponent(shop.bridge_slug) : "/templates"} className="shop-pub-templates" lang={labels[lang] ? lang : "en"} style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 20, marginBottom: 40, padding: "18px 20px", borderRadius: 16, border: "1px solid #bfdbfe", background: "#eff6ff", color: "#0f172a", textDecoration: "none" }}>
            <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 42, height: 42, flexShrink: 0, borderRadius: 12, background: "#dbeafe", color: "#1d4ed8" }}><FileText size={21} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: "block", fontSize: 16, marginBottom: 3 }}>{label[0]}</strong>
              <span style={{ display: "block", fontSize: 13, lineHeight: 1.5, color: "#334155" }}>{label[1]}</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" style={{ flexShrink: 0, color: "#1d4ed8" }} />
          </a>
        );
      })()}

      {/* AdSense slot for public shop pages — default OFF, placed below content and well away from action buttons */}
      <div className="shop-pub-ad">
        <AdSlot slot="website_shop_page" config={config} />
      </div>
    </main>
  );
}
