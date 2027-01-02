import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Download, ExternalLink, Printer, Search, ShieldCheck, Store, Trash2, X } from "lucide-react";
import { Link } from "../Link";
import { AdSlot } from "../components/AdSlot";
import { DEFAULT_APP_CONFIG, fetchAppConfig, type AppRemoteConfig } from "../lib/api";
import { CATEGORIES, LEGAL_NOTE, TEMPLATES, sampleValues, templateBySlug, type Field, type Template, type Values } from "../templates/catalog";
import { STAMP_NOTE } from "../templates/catalogMore";
import { POPULAR_SLUGS, matchesQuery } from "../templates/searchTerms";
import { LANG_TEMPLATES, TRANSLATION_NOTE, fieldLabel, localizeSpec, type Lang } from "../templates/localize";
import { StampSample } from "./StampSample";
import { afterPrinting, headerAfter, afterTitle, paperLabel, paperLevel, usesStampPaper } from "../templates/paper";
import { loadPreviewFonts } from "../templates/indic";
import { PHOTO_TEMPLATES, supportsSignature, withImages } from "../templates/images";
import { loadImage, saveImage, type StoredImage } from "../templates/media";
import { CropDialog, SignatureDialog } from "../templates/MediaDialogs";
import { fetchShopStatus, readShopContext, receiptUrl, rememberShopName, sendPdfToShop, type ShopContext } from "../templates/sendToShop";
import { A4_PX, layoutHtml } from "../templates/previewHtml";
import "./templates.css";

const INDEX_TITLE = "Free Document Templates — Resume, Letters, Rent Agreement PDF | PrintHub";
const INDEX_DESC = "Free printable document templates: resumes, bio-data, leave letters, rent agreement, affidavit, receipts, salary slip and invoice. Fill online, preview on A4 and download a PDF.";

function setMeta(title: string, description: string) {
  document.title = title;
  let m = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!m) {
    m = document.createElement("meta");
    m.name = "description";
    document.head.appendChild(m);
  }
  m.content = description;
}

/** Ad config for template pages: uses the shared 1-hour cached config. Missing slot key = off. */
function useTemplateAdConfig() {
  const [config, setConfig] = useState<AppRemoteConfig>(DEFAULT_APP_CONFIG);
  useEffect(() => {
    let ok = true;
    void fetchAppConfig().then((c) => { if (ok) setConfig(c); });
    return () => { ok = false; };
  }, []);
  return config;
}

/** Small A4 picture of the empty layout, pre-rendered into public/template-thumbs. */
function Thumb({ t }: { t: Template }) {
  return (
    <span className="tpl-thumb" aria-hidden>
      <img src={"/template-thumbs/" + t.slug + ".webp"} alt="" width={300} height={424} loading="lazy" decoding="async" />
    </span>
  );
}

function LangBadges({ slug }: { slug: string }) {
  const langs = LANG_TEMPLATES.has(slug);
  return (
    <span className="tpl-badges">
      <span className="tpl-badge">EN</span>
      {langs && <span className="tpl-badge" lang="hi">हिं</span>}
      {langs && <span className="tpl-badge" lang="te">తె</span>}
    </span>
  );
}

function PaperBadge({ slug, lang = "en" }: { slug: string; lang?: Lang }) {
  return <span className={"tpl-paper is-" + paperLevel(slug)} lang={lang === "en" ? undefined : lang}>{paperLabel(slug, lang)}</span>;
}

const PT_PER_CM = 72 / 2.54;
const LEGAL = { w: 612, h: 1008 }; // 8.5 x 14 in
type StampCfg = { on: boolean; size: "a4" | "legal"; top: number; later: number; side: number };
const STAMP_DEFAULT: StampCfg = { on: false, size: "a4", top: 12, later: 0, side: 56 * 2.54 / 72 };
const stampKey = (shop: boolean) => (shop ? "printhub.stampPaper.shop" : "printhub.stampPaper");
function loadStamp(shop: boolean): StampCfg {
  try {
    const raw = localStorage.getItem(stampKey(shop));
    if (raw) return { ...STAMP_DEFAULT, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...STAMP_DEFAULT };
}
const clampNum = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo);

function TemplatesAd({ config }: { config: AppRemoteConfig }) {
  const slots = config.slots as AppRemoteConfig["slots"] & { website_templates?: { enabled: boolean; format: string; unit_id: string } };
  if (!slots.website_templates) return null;
  return <AdSlot slot={"website_templates" as keyof AppRemoteConfig["slots"]} config={config} className="tpl-ad" />;
}

/** Counter mode for shop staff: ?shop=1 (kept while moving between templates). */
function useShopMode() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("shop") === "1";
}
const withShop = (to: string, shop: boolean) => (shop ? to + "?shop=1" : to);

export function TemplatesIndex() {
  const shop = useShopMode();
  const config = useTemplateAdConfig();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const [plainOnly, setPlainOnly] = useState(false);
  useEffect(() => { setMeta(INDEX_TITLE, INDEX_DESC); }, []);
  // Remember the shop passed by the shop's customer page or public shop page (?sendto=...).
  useEffect(() => { readShopContext(); }, []);
  const query = q.trim().toLowerCase();
  const list = TEMPLATES.filter((t) => (cat === "All" || t.category === cat) && (!plainOnly || paperLevel(t.slug) === "plain") &&
    matchesQuery(t.slug, [t.name, t.summary, t.category, t.h1, ...t.keywords].join(" "), query));
  const popular = POPULAR_SLUGS.map((s) => TEMPLATES.find((t) => t.slug === s)).filter((t): t is Template => Boolean(t));
  const showPopular = !query && cat === "All" && !plainOnly;
  const groups = CATEGORIES.filter((c) => list.some((t) => t.category === c));
  return (
    <main className="mk tpl-page">
      {shop && (
        <div className="tpl-shop-strip"><div className="mk-container"><span><Store size={15} aria-hidden /> Shop counter mode</span></div></div>
      )}
      <section className="mk-page-hero tpl-compact-hero tpl-index-hero">
        <div className="mk-container">
          <p className="mk-eyebrow"><span aria-hidden /> Free templates</p>
          <h1>Free document templates</h1>
          <p className="mk-lead">Fill in a ready-made format, check the live A4 preview and download a PDF. Everything stays in your browser. Then print it at any PrintHub shop.</p>
        </div>
      </section>
      <section className="mk-section tpl-index">
        <div className="mk-container">
          <div className="tpl-tools">
            <label className="tpl-search">
              <Search size={18} aria-hidden />
              <span className="tpl-sr">Search templates</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates, e.g. resume, rent, receipt" />
            </label>
            <p className="tpl-search-hint">You can search in Hindi too, e.g. “shapath patra”, “kirayanama”, “naam badalna”, “chutti”.</p>
            <div className="tpl-cats" role="group" aria-label="Categories">
              {["All", ...CATEGORIES].map((c) => (
                <button key={c} type="button" className={"tpl-chip" + (cat === c ? " is-active" : "")} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
              ))}
            </div>
            <label className="tpl-check tpl-plain-toggle">
              <input type="checkbox" checked={plainOnly} onChange={(e) => setPlainOnly(e.target.checked)} />
              <span>Plain paper only</span>
            </label>
          </div>          {shop && <p className="tpl-shop-banner"><Store size={18} aria-hidden /> Shop counter mode is on. Open a template to use the bigger form, Print now and “Clear for next customer”.</p>}
          {showPopular && (
            <div className="help-group tpl-popular">
              <h2>Popular right now</h2>
              <div className="tpl-popular-row">
                {popular.map((t, i) => (
                  <Link key={t.slug} to={withShop("/templates/" + t.slug, shop)} className="tpl-pop-card tpl-tcard">
                    <Thumb t={t} />
                    <span className="tpl-tcard-body">
                      <span className="tpl-pop-name"><span className="tpl-pop-num" aria-hidden>{i + 1}</span>{t.name}</span>
                      <span className="tpl-tcard-use">{t.summary}</span>
                      <span className="tpl-badge-row"><PaperBadge slug={t.slug} /><LangBadges slug={t.slug} /></span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
          {groups.length === 0 && <p className="tpl-empty">No templates match “{q}”. Try another word, like “letter” or “resume”.</p>}
          {groups.map((group) => (
            <div className="help-group" key={group}>
              <h2>{group}</h2>
              <div className="help-grid">
                {list.filter((t) => t.category === group).map((t) => (
                  <Link key={t.slug} to={withShop("/templates/" + t.slug, shop)} className="help-card tpl-card tpl-tcard">
                    <Thumb t={t} />
                    <span className="tpl-tcard-body">
                      <h3>{t.name}</h3>
                      <p>{t.summary}</p>
                      <span className="tpl-tcard-foot">
                        <span className="tpl-badge-row"><PaperBadge slug={t.slug} /><LangBadges slug={t.slug} /></span>
                        <span className="mk-textlink">Use template <ArrowRight size={15} aria-hidden /></span>
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          <div className="tpl-privacy">
            <ShieldCheck size={20} aria-hidden />
            <p>Your details are saved only in this browser (local storage) so you can continue later. Nothing you type is sent to PrintHub or anyone else.</p>
          </div>
          <p className="tpl-shop-link">
            {shop
              ? <Link to="/templates" className="mk-textlink">Leave shop counter mode</Link>
              : <Link to="/templates?shop=1" className="mk-textlink"><Store size={16} aria-hidden /> Shop counter mode for print shops</Link>}
          </p>
          <TemplatesAd config={config} />
        </div>
      </section>
    </main>
  );
}

const storageKey = (slug: string) => "printhub.template." + slug;

/** Sample values used before this clean-up, so visits that only ever saw the samples still open empty. */
const LEGACY_SAMPLES: Record<string, Values> = {
  "police-complaint-missing-person": { relationTo: "father" },
  "affidavit-name-change": { relation: "son" },
  "income-self-declaration": { relation: "son" },
  "leave-letter-office": {},
  "biodata-for-marriage": { photo: "yes" },
};

function loadValues(t: Template): Values {
  // Forms start empty; samples are only grey placeholders (or filled with "Fill sample").
  const base = emptyValues(t);
  try {
    const raw = localStorage.getItem(storageKey(t.slug));
    if (raw) {
      const saved = JSON.parse(raw) as Values;
      const samples = sampleValues(t);
      // Older visits saved the samples automatically; do not bring those back as if they were typed.
      const legacy = LEGACY_SAMPLES[t.slug] ?? {};
      const untouched = t.fields.every((f) => typeof saved[f.key] !== "string" || saved[f.key] === samples[f.key] || saved[f.key] === base[f.key] || saved[f.key] === legacy[f.key]);
      if (!untouched) for (const f of t.fields) if (typeof saved[f.key] === "string") base[f.key] = saved[f.key];
    }
  } catch { /* ignore */ }
  return base;
}

function FieldInput({ f, value, onChange, lang = "en" }: { f: Field; value: string; onChange: (v: string) => void; lang?: Lang }) {
  const id = "tpl-f-" + f.key;
  const multi = f.type === "textarea" || f.type === "lines" || f.type === "rows";
  return (
    <div className={"tpl-field" + (f.half ? " is-half" : "")}>
      {f.type !== "check" && <label htmlFor={id}>{fieldLabel(f.label, lang)}</label>}
      {f.type === "check" ? (
        <label className="tpl-check" htmlFor={id}>
          <input id={id} type="checkbox" checked={/^y/i.test(value || "")} onChange={(e) => onChange(e.target.checked ? "yes" : "no")} />
          <span>{fieldLabel(f.label, lang)}</span>
        </label>
      ) : f.options ? (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{f.sample ? "e.g. " + f.sample : "Select"}</option>
          {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : multi ? (
        <textarea id={id} rows={f.type === "textarea" ? 3 : 4} value={value} placeholder={f.cols ? f.cols.join(" | ") : (f.placeholder ?? (f.sample || undefined))} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type={f.type === "date" ? "date" : "text"} value={value} placeholder={f.placeholder ?? (f.sample || undefined)} onChange={(e) => onChange(e.target.value)} />
      )}
      {(f.hint || f.cols) && <small>{f.hint ?? "One row per line"}{f.cols && !f.hint ? ". Columns: " + f.cols.join(" | ") : ""}</small>}
    </div>
  );
}

function Preview({ spec, label, stampArea }: { spec: ReturnType<Template["build"]>; label: string; stampArea?: { first: number; later: number; faint?: boolean } }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const pages = useMemo(() => layoutHtml(spec), [spec]);
  const pw = (spec.page?.w ?? 595.28) * (96 / 72);
  const ph = (spec.page?.h ?? 841.89) * (96 / 72);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setScale(Math.min(1, el.clientWidth / pw));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pw]);
  return (
    <div className="tpl-preview" ref={ref} aria-label={label}>
      {pages.map((html, i) => {
        const area = stampArea ? (i === 0 ? stampArea.first : stampArea.later) : 0;
        return (
        <div className="tpl-sheet-wrap" key={i} style={{ width: pw * scale, height: ph * scale }}>
          <div className="tpl-sheet" style={{ transform: "scale(" + scale + ")", width: pw, height: ph }} dangerouslySetInnerHTML={{ __html: html }} />
          {area > 0 && (
            <div className={"tpl-stamp-area" + (stampArea?.faint ? " is-faint" : "")} aria-hidden style={{ top: 0, left: 0, width: pw * scale, height: area * PT_PER_CM * (96 / 72) * scale }}>
              <StampSample width={pw} height={area * PT_PER_CM * (96 / 72)} faint={stampArea?.faint} />
            </div>
          )}
          {pages.length > 1 && <span className="tpl-page-num">Page {i + 1} of {pages.length}</span>}
        </div>
        );
      })}
    </div>
  );
}

export function TemplateDetail({ slug }: { slug: string }) {
  const t = templateBySlug(slug);
  const shop = useShopMode();
  const config = useTemplateAdConfig();
  const [values, setValues] = useState<Values>(() => (t ? loadValues(t) : {}));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showPrint, setShowPrint] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [fontsReady, setFontsReady] = useState(0);
  const [photo, setPhoto] = useState<StoredImage | null>(null);
  const [noPhoto, setNoPhoto] = useState(true);
  const [noSignature, setNoSignature] = useState(false);
  const [signature, setSignature] = useState<StoredImage | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [sigOpen, setSigOpen] = useState(false);
  const [shopCtx, setShopCtx] = useState<ShopContext | null>(null);
  const [shopName, setShopName] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ token: string; status: string } | null>(null);
  const [sendErr, setSendErr] = useState("");

  useEffect(() => {
    const ctx = shop ? null : readShopContext();
    setShopCtx(ctx);
    setShopName(ctx?.name ?? "");
    if (!ctx) return;
    let ok = true;
    fetchShopStatus(ctx.slug).then((st) => {
      if (!ok) return;
      setShopName(st.shopName);
      rememberShopName(ctx.slug, st.shopName);
    }).catch(() => { /* keep slug; send will report errors */ });
    return () => { ok = false; };
  }, [shop, t]);

  useEffect(() => {
    if (!t) return;
    let ok = true;
    setPhoto(null);
    setSignature(null);
    setNoPhoto(true);
    setNoSignature(false);
    setLang("en");
    setSent(null);
    setSendErr("");
    if (PHOTO_TEMPLATES[t.slug]) void loadImage(t.slug + ":photo").then((im) => { if (ok) setPhoto(im); });
    if (supportsSignature(t.slug)) void loadImage(t.slug + ":signature").then((im) => { if (ok) setSignature(im); });
    try {
      const saved = localStorage.getItem("printhub.templateLang." + t.slug);
      if (LANG_TEMPLATES.has(t.slug) && (saved === "hi" || saved === "te")) setLang(saved);
    } catch { /* ignore */ }
    return () => { ok = false; };
  }, [t]);

  useEffect(() => {
    if (lang === "en") return;
    let ok = true;
    void loadPreviewFonts(lang === "hi" ? "deva" : "telugu").then(() => { if (ok) setFontsReady((n) => n + 1); }).catch(() => { /* preview falls back to system fonts */ });
    return () => { ok = false; };
  }, [lang]);

  useEffect(() => {
    if (!t) { setMeta("Template not found — PrintHub", "This template does not exist."); return; }
    setMeta(t.title, t.description);
    setValues(loadValues(t));
    setMsg("");
    setShowPrint(false);
  }, [t]);

  useEffect(() => {
    if (!t) return;
    try { localStorage.setItem(storageKey(t.slug), JSON.stringify(values)); } catch { /* ignore */ }
  }, [t, values]);

  const [stamp, setStamp] = useState<StampCfg>(() => loadStamp(shop));
  useEffect(() => {
    try { localStorage.setItem(stampKey(shop), JSON.stringify(stamp)); } catch { /* ignore */ }
  }, [stamp, shop]);
  const setStampPart = (part: Partial<StampCfg>) => setStamp((old) => ({ ...old, ...part }));
  const stampOn = Boolean(t && stamp.on && usesStampPaper(t.slug));
  const uiLang: Lang = t && LANG_TEMPLATES.has(t.slug) ? lang : "en";
  const [sampleOpen, setSampleOpen] = useState(false);
  const sampleSpec = useMemo(() => {
    if (!t || !sampleOpen) return null;
    return localizeSpec(t.build(sampleValues(t)), LANG_TEMPLATES.has(t.slug) ? lang : "en");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, lang, sampleOpen, fontsReady]);
  useEffect(() => {
    if (!sampleOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSampleOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [sampleOpen]);
  const useThisFormat = () => {
    setSampleOpen(false);
    window.setTimeout(() => {
      document.getElementById("fill")?.scrollIntoView({ behavior: "smooth", block: "start" });
      const first = t?.fields.find((f) => f.type !== "check");
      if (first) document.getElementById("tpl-f-" + first.key)?.focus({ preventScroll: true });
    }, 50);
  };

  const spec = useMemo(() => {
    if (!t) return null;
    const base = localizeSpec(t.build(values), LANG_TEMPLATES.has(t.slug) ? lang : "en");
    const withImgs = withImages(base, t.slug, noPhoto ? null : photo, noSignature ? null : signature);
    if (!stamp.on || !usesStampPaper(t.slug)) return withImgs;
    return {
      ...withImgs,
      page: stamp.size === "legal" ? LEGAL : undefined,
      margin: stamp.side * PT_PER_CM,
      topSpace: [Math.max(0, stamp.top * PT_PER_CM - stamp.side * PT_PER_CM), stamp.later > 0 ? Math.max(0, stamp.later * PT_PER_CM - stamp.side * PT_PER_CM) : 0] as [number, number],
    };
    // fontsReady forces a re-layout once the preview fonts have loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, values, lang, photo, signature, noPhoto, noSignature, fontsReady, stamp]);

  if (!t || !spec) {
    return (
      <main className="mk tpl-page">
        <section className="mk-section">
          <div className="mk-container">
            <h1>Template not found</h1>
            <p><Link to="/templates" className="mk-textlink"><ArrowLeft size={15} aria-hidden /> All templates</Link></p>
          </div>
        </section>
      </main>
    );
  }

  const download = async () => {
    setBusy(true);
    setMsg("");
    try {
      const pdf = await import("../templates/pdf");
      await pdf.downloadPdf(spec, "printhub-" + t.slug + (lang !== "en" ? "-" + lang : "") + ".pdf");
      setMsg("PDF downloaded. Open it to check, then print it at a PrintHub shop.");
    } catch (e) {
      setMsg("Could not create the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const advice = t.category === "Police complaints" ? t.guide.tips.filter((x) => /112|1930|waiting period|Sanchar Saathi|duplicate|insurer|insurance/i.test(x)) : [];
  const related = TEMPLATES.filter((o) => o.slug !== t.slug && o.category === t.category).slice(0, 4);

  const sendToShop = async () => {
    if (!shopCtx) return;
    setSending(true);
    setSendErr("");
    setSent(null);
    try {
      const pdf = await import("../templates/pdf");
      const bytes = await pdf.buildPdfAsync(spec);
      const token = await sendPdfToShop(shopCtx.slug, bytes, t.name);
      setSent({ token, status: "" });
    } catch (e) {
      setSendErr(e instanceof Error ? e.message : "Could not send. Please try again.");
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!sent || !shopCtx || !sent.token) return;
    let stop = false;
    const tick = async () => {
      try {
        const st = await fetchShopStatus(shopCtx.slug, sent.token);
        const js = st.job?.status;
        if (!stop && js) setSent((old) => (old ? { ...old, status: js } : old));
      } catch { /* ignore */ }
    };
    void tick();
    const id = window.setInterval(() => { if (!document.hidden) void tick(); }, 5000);
    return () => { stop = true; window.clearInterval(id); };
  }, [sent?.token, shopCtx]);

  const specWithStamp = (sample: typeof spec): typeof spec => ({
    ...sample,
    page: spec.page,
    margin: spec.margin,
    topSpace: spec.topSpace,
  });

  return (
    <main className={"mk tpl-page" + (shop ? " is-shop" : "")}>
      <section className="tpl-compact-hero tpl-detail-hero">
        <div className="mk-container tpl-detail-head">
          <div className="tpl-detail-head-main">
            <nav className="tpl-crumbs" aria-label="Breadcrumb">
              {shop && <><span className="tpl-shop-tag"><Store size={14} aria-hidden /> Shop counter mode</span><span aria-hidden>·</span></>}
              <Link to={withShop("/templates", shop)}>{shop ? "All templates" : "Templates"}</Link>
              <span aria-hidden>›</span>
              <span>{t.category}</span>
            </nav>
            <h1>{t.h1}</h1>
            <p className="tpl-detail-desc">{t.summary}</p>
            <div className="tpl-badge-row tpl-detail-badges">
              <PaperBadge slug={t.slug} lang={uiLang} />
              <LangBadges slug={t.slug} />
              <span className="tpl-checked">Checked Jan 2027</span>
            </div>
            <p className="tpl-header-after"><strong>{uiLang === "hi" ? "प्रिंट करने के बाद" : uiLang === "te" ? "ప్రింట్ చేసిన తర్వాత" : "What to do after printing"}:</strong> {headerAfter(t.slug, uiLang)}</p>
          </div>
          <div className="tpl-hero-actions">
            <button type="button" className="mk-btn mk-btn-secondary tpl-btn" onClick={() => setSampleOpen(true)}>See a sample</button>
            <a href="#fill" className="mk-btn mk-btn-primary tpl-btn" onClick={(e) => { e.preventDefault(); useThisFormat(); }}>Fill in this template</a>
          </div>
        </div>
        <div className="mk-container">
          <a href="#tpl-preview" className="tpl-mobile-layout" onClick={(e) => { e.preventDefault(); document.getElementById("tpl-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
            <Thumb t={t} />
            <span><strong>Layout preview</strong><small>Sample document. Tap to open the live preview.</small></span>
          </a>
        </div>
      </section>

      <section className="tpl-builder-sec" id="fill">
        <div className="mk-container">
          {LANG_TEMPLATES.has(t.slug) && (
            <div className="tpl-lang" role="group" aria-label="Template language">
              <span>Language:</span>
              {([["en", "English"], ["hi", "हिन्दी"], ["te", "తెలుగు"]] as [Lang, string][]).map(([code, label]) => (
                <button key={code} type="button" lang={code} className={"tpl-chip" + (lang === code ? " is-active" : "")} aria-pressed={lang === code}
                  onClick={() => { setLang(code); try { localStorage.setItem("printhub.templateLang." + t.slug, code); } catch { /* ignore */ } }}>{label}</button>
              ))}
            </div>
          )}
          {LANG_TEMPLATES.has(t.slug) && lang !== "en" && <p className="tpl-translated" role="note">{TRANSLATION_NOTE}</p>}
          <div className="tpl-builder-head">
            <h2>Fill in your {t.name.toLowerCase().replace(/ \(.+\)$/, "")}</h2>
            <p>The form starts empty. The grey text in each box is only an example. Use “Fill sample” to see a filled-in example. Changes appear in the preview straight away.</p>
            {advice.length > 0 && (
              <div className="tpl-advice" role="note">
                <strong>Important</strong>
                <ul>{advice.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
            )}
          </div>
          <div className="tpl-builder">
            <form className="tpl-form" onSubmit={(e) => e.preventDefault()} autoComplete="off" onKeyDown={shop ? shopTabFlow : undefined}>
              <div className="tpl-fields">
                {t.fields.map((f) => (
                  <FieldInput key={f.key} f={f} lang={LANG_TEMPLATES.has(t.slug) ? lang : "en"} value={values[f.key] ?? ""} onChange={(v) => setValues((old) => ({ ...old, [f.key]: v }))} />
                ))}
                {(PHOTO_TEMPLATES[t.slug] || supportsSignature(t.slug)) && (
                  <div className="tpl-media">
                    {PHOTO_TEMPLATES[t.slug] && (
                      <div className="tpl-media-row">
                        <strong>{fieldLabel(PHOTO_TEMPLATES[t.slug].label.includes("optional") ? PHOTO_TEMPLATES[t.slug].label : PHOTO_TEMPLATES[t.slug].label + " (optional)", uiLang)}</strong>
                        <label className="tpl-check tpl-media-toggle">
                          <input type="checkbox" checked={noPhoto} onChange={(e) => setNoPhoto(e.target.checked)} />
                          <span>{fieldLabel("Don't include a photo", uiLang)}</span>
                        </label>
                        {photo && <img className="tpl-media-thumb" src={photo.data} alt="Selected photo" />}
                        <label className="mk-btn mk-btn-secondary tpl-btn tpl-file-btn">
                          {photo ? "Change photo" : "Upload photo"}
                          <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setCropFile(f); e.target.value = ""; }} />
                        </label>
                        {photo && <button type="button" className="tpl-reset" onClick={() => { setPhoto(null); void saveImage(t.slug + ":photo", null); }}>Remove photo</button>}
                      </div>
                    )}
                    {supportsSignature(t.slug) && (
                      <div className="tpl-media-row">
                        <strong>{fieldLabel("Signature (optional)", uiLang)}</strong>
                        <label className="tpl-check tpl-media-toggle">
                          <input type="checkbox" checked={noSignature} onChange={(e) => setNoSignature(e.target.checked)} />
                          <span>{fieldLabel("Don't include a signature", uiLang)}</span>
                        </label>
                        {signature && <img className="tpl-media-thumb is-sig" src={signature.data} alt="Selected signature" />}
                        <button type="button" className="mk-btn mk-btn-secondary tpl-btn" onClick={() => setSigOpen(true)}>{signature ? "Change signature" : "Add signature"}</button>
                        {signature && <button type="button" className="tpl-reset" onClick={() => { setSignature(null); void saveImage(t.slug + ":signature", null); }}>Remove signature</button>}
                      </div>
                    )}
                    <p className="tpl-media-note"><ShieldCheck size={15} aria-hidden /> Photos and signatures are saved only on this device (in this browser). They are never uploaded, except as part of the PDF if you use “Send to shop”.</p>
                  </div>
                )}
              </div>
              <div className="tpl-form-foot">
                <p><ShieldCheck size={16} aria-hidden /> Saved only in this browser. Nothing is sent anywhere.</p>
                {shop && (
                  <button type="button" className="tpl-reset" onClick={() => { setValues(emptyValues(t)); setMsg(""); document.getElementById("tpl-f-" + t.fields[0]?.key)?.focus(); }}><Trash2 size={15} aria-hidden /> Clear for next customer</button>
                )}
                <button type="button" className="tpl-reset" onClick={() => setValues(sampleValues(t))}>Fill sample</button>
              </div>
            </form>
            <div className="tpl-preview-col" id="tpl-preview">
              <div className="tpl-preview-head"><span>{stampOn ? "Live preview · " + (stamp.size === "legal" ? "Legal (8.5 × 14 in)" : "A4") + " stamp paper" : "Live A4 preview"}</span></div>
              <Preview spec={spec} label={"Preview of " + t.name} stampArea={stampOn ? { first: stamp.top, later: stamp.later } : undefined} />
            </div>
          </div>

            {usesStampPaper(t.slug) && (
              <div className="tpl-stamp" role="group" aria-label="Stamp paper">
                <label className="tpl-check tpl-stamp-toggle">
                  <input type="checkbox" checked={stamp.on} onChange={(e) => setStampPart({ on: e.target.checked })} />
                  <span>Print on stamp paper</span>
                </label>
                {stamp.on && (
                  <div className="tpl-stamp-opts">
                    <div className="tpl-stamp-row">
                      <span className="tpl-stamp-label">Paper size</span>
                      <div className="tpl-stamp-sizes" role="group" aria-label="Paper size">
                        {([["a4", "A4"], ["legal", "Legal (8.5 × 14)"]] as ["a4" | "legal", string][]).map(([k, name]) => (
                          <button key={k} type="button" className={"tpl-chip" + (stamp.size === k ? " is-active" : "")} aria-pressed={stamp.size === k} onClick={() => setStampPart({ size: k })}>{name}</button>
                        ))}
                      </div>
                    </div>
                    <label className="tpl-stamp-row">
                      <span className="tpl-stamp-label">Top space on page 1 for the stamp</span>
                      <span className="tpl-stamp-ctl">
                        <input type="range" min={0} max={22} step={0.5} value={stamp.top} onChange={(e) => setStampPart({ top: clampNum(Number(e.target.value), 0, 25) })} aria-label="Top space on page 1 for the stamp, cm" />
                        <input type="number" min={0} max={25} step={0.5} value={stamp.top} onChange={(e) => setStampPart({ top: clampNum(Number(e.target.value), 0, 25) })} aria-label="Top space on page 1, cm" /> cm
                      </span>
                    </label>
                    <p className="tpl-stamp-note">Default 12 cm is a starting point, not an official size. Stamp papers and e-stamp certificates differ, so measure yours and adjust.</p>
                    <label className="tpl-stamp-row">
                      <span className="tpl-stamp-label">Leave space at the top of later pages (usually 0)</span>
                      <span className="tpl-stamp-ctl"><input type="number" min={0} max={25} step={0.5} value={stamp.later} onChange={(e) => setStampPart({ later: clampNum(Number(e.target.value), 0, 25) })} aria-label="Top space on later pages, cm" /> cm</span>
                    </label>
                    <label className="tpl-stamp-row">
                      <span className="tpl-stamp-label">Side margins</span>
                      <span className="tpl-stamp-ctl"><input type="number" min={0.5} max={5} step={0.1} value={Math.round(stamp.side * 100) / 100} onChange={(e) => setStampPart({ side: clampNum(Number(e.target.value), 0.5, 5) })} aria-label="Side margins, cm" /> cm</span>
                    </label>
                    <p className="tpl-stamp-tip">Tip: Do a test print on plain paper and hold it against the stamp paper to check the gap.</p>
                    <p className="tpl-stamp-note">{shop ? "These settings are saved on this shop computer for counter mode." : "These settings are saved in this browser."}</p>
                  </div>
                )}
              </div>
            )}
          <div className="tpl-actions-zone">
            <hr className="tpl-divider" />
            <div className="tpl-actions">
              <button type="button" className="mk-btn mk-btn-primary tpl-btn" onClick={() => void download()} disabled={busy}>
                <Download size={18} aria-hidden /> {busy ? "Preparing PDF…" : "Download PDF"}
              </button>
              {shopCtx && !shop && (
                <button type="button" className="mk-btn mk-btn-secondary tpl-btn tpl-send-shop" disabled={sending} onClick={() => void sendToShop()}>
                  <Store size={18} aria-hidden /> {sending ? "Sending…" : "Send to " + (shopName || "shop")}
                </button>
              )}
              {shop && (
                <button type="button" className="mk-btn mk-btn-secondary tpl-btn tpl-print-now" onClick={() => printPreview(spec, stampOn)}>
                  <Printer size={18} aria-hidden /> Print now
                </button>
              )}
              <button type="button" className="mk-btn mk-btn-secondary tpl-btn" aria-expanded={showPrint} aria-controls="tpl-print-help" onClick={() => setShowPrint((s) => !s)}>
                <Printer size={18} aria-hidden /> Print at a PrintHub shop
              </button>
            </div>
            {msg && <p className="tpl-msg" role="status">{msg}</p>}
            {sendErr && <p className="tpl-msg" role="alert">{sendErr}</p>}
            {sent && shopCtx && (
              <div className="tpl-sent" role="status">
                <h3>File sent successfully</h3>
                <p>Your {t.name.toLowerCase()} has been sent to {shopName || "the shop"}.</p>
                <p className="tpl-sent-token">Token: <strong>{sent.token}</strong></p>
                <p>{sent.status === "ready" || sent.status === "printed" ? "Ready to collect! Your print is ready at the counter." : sent.status === "collected" || sent.status === "done" ? "Order collected. Thank you!" : "You will see “Ready to collect” here when the shop has printed it. Keep this token to collect your print."}</p>
                <p><a className="mk-textlink" href={receiptUrl(shopCtx.slug, sent.token)} target="_blank" rel="noreferrer">Open the shop receipt <ExternalLink size={13} aria-hidden /></a></p>
              </div>
            )}
            {cropFile && PHOTO_TEMPLATES[t.slug] && (
              <CropDialog file={cropFile} ratio={PHOTO_TEMPLATES[t.slug].ratio} onCancel={() => setCropFile(null)} onDone={(im) => { setPhoto(im); setNoPhoto(false); void saveImage(t.slug + ":photo", im); setCropFile(null); }} />
            )}
            {sigOpen && (
              <SignatureDialog onCancel={() => setSigOpen(false)} onDone={(im) => { setSignature(im); setNoSignature(false); void saveImage(t.slug + ":signature", im); setSigOpen(false); }} />
            )}
            {showPrint && (
              <div className="tpl-print-help" id="tpl-print-help">
                <h3>How to print at a PrintHub shop</h3>
                <ol>
                  <li><strong>Download the PDF</strong> using the “Download PDF” button above.</li>
                  <li><strong>Scan the shop’s PrintHub QR</strong> with your phone camera at the print shop.</li>
                  <li><strong>Upload the PDF</strong> on the page that opens, choose copies and colour, and send it to the shop.</li>
                </ol>
                <p>You can also print it at home if you have a printer.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="tpl-guide-sec">
        <div className="mk-container">
          {shop ? (
            <details className="tpl-guide tpl-guide-acc">
              <summary>Guide &amp; tips</summary>
              <div className="tpl-guide-acc-body">
            <h2>What is {/^[aeiou]/i.test(t.name) ? "an" : "a"} {t.name.toLowerCase().replace(/ \(.+\)$/, "")}?</h2>
            <p>{t.guide.what}</p>
            <div className="tpl-guide-cols">
              <div>
                <h3>When it is needed</h3>
                <ul>{t.guide.when.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
              <div>
                <h3>Tips</h3>
                <ul>{t.guide.tips.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            </div>
            <p className="tpl-after" role="note"><strong>{afterTitle(uiLang)}:</strong> {afterPrinting(t.slug, uiLang)}</p>
            {t.legal && <p className="tpl-legal" role="note">{LEGAL_NOTE}{t.stamp ? " " + STAMP_NOTE : ""}</p>}
            {t.reference && (
              <p className="tpl-source">Related official guidance: <a href={t.reference.url} target="_blank" rel="noreferrer">{t.reference.label} <ExternalLink size={13} aria-hidden /></a>{", checked Jan 2027."}</p>
            )}
            {!t.source && (
              <p className="tpl-source">Common format, checked Jan 2027</p>
            )}
            {t.source && (
              <p className="tpl-source">Format based on: <a href={t.source.url} target="_blank" rel="noreferrer">{t.source.label} <ExternalLink size={13} aria-hidden /></a>{", checked Jan 2027."}</p>
            )}
              </div>
            </details>
          ) : (
          <article className="tpl-guide">
            <h2>What is {/^[aeiou]/i.test(t.name) ? "an" : "a"} {t.name.toLowerCase().replace(/ \(.+\)$/, "")}?</h2>
            <p>{t.guide.what}</p>
            <div className="tpl-guide-cols">
              <div>
                <h3>When it is needed</h3>
                <ul>{t.guide.when.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
              <div>
                <h3>Tips</h3>
                <ul>{t.guide.tips.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            </div>
            <p className="tpl-after" role="note"><strong>{afterTitle(uiLang)}:</strong> {afterPrinting(t.slug, uiLang)}</p>
            {t.legal && <p className="tpl-legal" role="note">{LEGAL_NOTE}{t.stamp ? " " + STAMP_NOTE : ""}</p>}
            {t.reference && (
              <p className="tpl-source">Related official guidance: <a href={t.reference.url} target="_blank" rel="noreferrer">{t.reference.label} <ExternalLink size={13} aria-hidden /></a>{", checked Jan 2027."}</p>
            )}
            {!t.source && (
              <p className="tpl-source">Common format, checked Jan 2027</p>
            )}
            {t.source && (
              <p className="tpl-source">Format based on: <a href={t.source.url} target="_blank" rel="noreferrer">{t.source.label} <ExternalLink size={13} aria-hidden /></a>{", checked Jan 2027."}</p>
            )}
          </article>
          )}
          <TemplatesAd config={config} />
        </div>
      </section>

      {sampleOpen && sampleSpec && (
        <div className="tpl-sample-modal" role="dialog" aria-modal="true" aria-label={"Sample of " + t.name} onClick={(e) => { if (e.target === e.currentTarget) setSampleOpen(false); }}>
          <div className="tpl-sample-box">
            <div className="tpl-sample-head">
              <div>
                <strong>Sample: {t.name}</strong>
                <small>Filled with example details, only to show how the finished document looks. Your form stays as it is.</small>
              </div>
              <button type="button" className="tpl-sample-close" aria-label="Close sample" onClick={() => setSampleOpen(false)} autoFocus><X size={20} aria-hidden /></button>
            </div>
            <div className="tpl-sample-body">
              <Preview spec={stampOn ? specWithStamp(sampleSpec) : sampleSpec} label={"Sample of " + t.name} stampArea={stampOn ? { first: stamp.top, later: stamp.later, faint: true } : undefined} />
            </div>
            <div className="tpl-sample-foot">
              <button type="button" className="mk-btn mk-btn-primary tpl-btn" onClick={useThisFormat}>Use this format</button>
            </div>
          </div>
        </div>
      )}

      <section className="tpl-related-sec">
        <div className="mk-container">
          {related.length > 0 && (
            <>
              <h2>More {t.category.toLowerCase()} templates</h2>
              <div className="tpl-related">
                {related.map((o) => (
                  <Link key={o.slug} to={withShop("/templates/" + o.slug, shop)} className="help-card tpl-card tpl-tcard">
                    <Thumb t={o} />
                    <span className="tpl-tcard-body">
                      <h3>{o.name}</h3>
                      <p>{o.summary}</p>
                      <span className="tpl-tcard-foot">
                        <span className="tpl-badge-row"><PaperBadge slug={o.slug} /><LangBadges slug={o.slug} /></span>
                        <span className="mk-textlink">Use template <ArrowRight size={15} aria-hidden /></span>
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
          <p className="tpl-back"><Link to={withShop("/templates", shop)} className="mk-textlink"><ArrowLeft size={15} aria-hidden /> All free templates</Link></p>
        </div>
      </section>
    </main>
  );
}

function emptyValues(t: Template): Values {
  const out: Values = {};
  for (const f of t.fields) out[f.key] = f.type === "check" ? "no" : "";
  return out;
}

/** Shop mode: Enter moves to the next field (Shift+Enter keeps a new line in text areas). */
function shopTabFlow(e: ReactKeyboardEvent<HTMLFormElement>) {
  if (e.key !== "Enter" || e.shiftKey) return;
  const el = e.target as HTMLElement;
  if (el.tagName === "TEXTAREA" || el.tagName === "BUTTON") return;
  e.preventDefault();
  const fields = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("input, textarea"));
  const i = fields.indexOf(el);
  if (i >= 0 && i < fields.length - 1) fields[i + 1].focus();
}

/** Print only the A4 preview pages, each on its own A4 sheet. */
function printPreview(spec: ReturnType<Template["build"]>, stamp = false) {
  const pages = layoutHtml(spec);
  let frame = document.getElementById("tpl-print-frame") as HTMLIFrameElement | null;
  if (frame) frame.remove();
  frame = document.createElement("iframe");
  frame.id = "tpl-print-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(
    "<!doctype html><html><head><title>Print</title><style>" +
      "@page { size: " + (stamp && spec.page ? spec.page.w.toFixed(2) + "pt " + spec.page.h.toFixed(2) + "pt" : "A4") + "; margin: 0; } html, body { margin: 0; padding: 0; background: #fff; }" +
      ".sheet { position: relative; width: " + (stamp && spec.page ? (spec.page.w * 96 / 72).toFixed(2) + "px; height: " + (spec.page.h * 96 / 72 - 1).toFixed(2) : "794px; height: 1122") + "px; overflow: hidden; page-break-after: always; break-after: page; }" +
      ".sheet:last-child { page-break-after: auto; break-after: auto; }" +
      "</style></head><body>" +
      pages.map((h) => '<div class="sheet">' + h + "</div>").join("") +
      "</body></html>",
  );
  doc.close();
  const win = frame.contentWindow;
  if (!win) return;
  setTimeout(() => { win.focus(); win.print(); }, 150);
}
