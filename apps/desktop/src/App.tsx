import pdfjsLicense from "pdfjs-dist/LICENSE?url";
import QRCode from "qrcode";
import {
	type ChangeEvent as ReactChangeEvent,
	type DragEvent as ReactDragEvent,
	type KeyboardEvent as ReactKeyboardEvent,
	type ReactNode,
	lazy,
	memo,
	Suspense,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	ArrowLeftRight,
	BarChart3,
	Download,
	Droplets,
	Eye,
	Files as FilesIcon,
	FileText as FileTextIcon,
	FolderOpen,
	Inbox,
	MessageSquarePlus,
	MonitorSmartphone,
	Pencil,
	Printer as PrinterIcon,
	Receipt as ReceiptIcon,
	ReceiptIndianRupee,
	Search,
	ShieldCheck as ShieldCheckIcon,
	SlidersHorizontal,
	Store as StoreIcon,
	UploadCloud,
	User as UserIcon,
	Users as UsersIcon,
	MessageCircle,
} from "lucide-react";
import { AdSlot } from "./components/AdSlot";
import { BrandMark } from "./components/BrandMark";
import { getCurrentLang, LanguagePicker, translate, useI18n } from "./i18n";
import { typingTotalsForJob, parseTypingRate, TYPING_SERVICE_ID } from "./lib/typing";
import { pendingPickups } from "./lib/pickups";
const TypingSettingsCard = lazy(() => import("./components/TypingSettingsCard"));
const PickupReminderSettingsCard = lazy(() => import("./components/PickupReminderSettingsCard"));
const PickupEndOfDayReminder = lazy(() => import("./components/PickupEndOfDayReminder"));
const PendingPickupsPanel = lazy(() => import("./components/PendingPickupsPanel"));
import type { HubConnectionState } from "./components/ShopHubCard";
import type { ActiveWorker } from "./components/WorkerSwitcherModal";
const MobileCounterCard = lazy(() =>
	import("./components/MobileCounterCard").then((m) => ({ default: m.MobileCounterCard })),
);
const ShopHubCard = lazy(() =>
	import("./components/ShopHubCard").then((m) => ({ default: m.ShopHubCard })),
);
const StaffSettingsCard = lazy(() =>
	import("./components/StaffSettingsCard").then((m) => ({ default: m.StaffSettingsCard })),
);
const WorkerSwitcherModal = lazy(() =>
	import("./components/WorkerSwitcherModal").then((m) => ({ default: m.WorkerSwitcherModal })),
);
import {
	hubDownloadFile,
	hubFetchState,
	hubJobAction,
	type HubPublicStaff,
} from "./lib/hubClient";
const UpdatesAndBackupsCard = lazy(() =>
	import("./components/UpdatesAndBackupsCard").then((m) => ({ default: m.UpdatesAndBackupsCard })),
);
const ReliabilityCard = lazy(() =>
	import("./components/ReliabilityCard").then((m) => ({ default: m.ReliabilityCard })),
);
const IdCardSheetTool = lazy(() => import("./components/IdCardSheetTool"));
import {
	mergeRestoredSettings,
	persistRestoredKhata,
	persistRestoredRequestSeq,
} from "./lib/backup";
const PassportPhotoTool = lazy(() => import("./components/PassportPhotoTool"));
const CleanScanTool = lazy(() => import("./components/CleanScanTool"));
const MergeNUpTool = lazy(() => import("./components/MergeNUpTool"));
const DataBackupCard = lazy(() => import("./components/DataBackupCard"));
const ReleaseUpdateModal = lazy(() => import("./components/ReleaseUpdateModal"));
const AppUpdatesCard = lazy(() =>
	import("./components/ReleaseUpdateModal").then((m) => ({ default: m.AppUpdatesCard })),
);
const StandeeGeneratorModal = lazy(
	() => import("./components/StandeeGeneratorModal"),
);
const KhataPanel = lazy(() => import("./components/KhataPanel"));
const WalkInBillModal = lazy(() => import("./components/WalkInBillModal"));
const WhatsAppPromptModal = lazy(() => import("./components/WhatsAppPromptModal"));
const WhatsAppTemplatesCard = lazy(() => import("./components/WhatsAppTemplatesCard"));
import { printThermalReceipt, type WalkInBillResult } from "./components/WalkInBillModal";
import { formatBillWhatsAppMessage, formatReadyAlertMessage, normalizeIndianMobile, openWhatsApp } from "./lib/whatsapp";
import { DEFAULT_GST_SETTINGS, type GstInvoiceRecord } from "./lib/gst";
const ShiftClosingPanel = lazy(() => import("./components/ShiftClosingPanel"));
const PublicShopPageSettings = lazy(() => import("./components/PublicShopPageSettings"));
const ReferralCard = lazy(() => import("./components/ReferralCard"));
const OwnerReportsPanel = lazy(() => import("./components/OwnerReportsPanel"));
const GstSettingsCard = lazy(() => import("./components/GstSettingsCard"));
const GstInvoiceModal = lazy(() => import("./components/GstInvoiceModal"));
const QueueDisplayModal = lazy(() => import("./components/QueueDisplayModal"));
import { KhataPickerButton } from "./components/KhataPickerButton";
import {
	fmtRupee,
	loadKhataAccounts,
	loadKhataEntries,
	roundMoney,
	saveKhataAccounts,
	saveKhataEntries,
	totalOutstanding,
} from "./lib/khata";

/** Local-only demo session started by "Try offline demo" on the Sign-In screen. */
export const OFFLINE_DEMO_EMAIL = "test-mode@local";
export function isOfflineDemoEmail(email: string | null | undefined): boolean {
	return (email ?? "").trim().toLowerCase() === OFFLINE_DEMO_EMAIL;
}

/** Permanent Cloud Bridge customer link (`<API_URL>/b/{slug}`) for printed standees. */
function permanentBridgeUrl(settings: Settings): string {
	const base = apiDisplayUrl.replace(/\/$/, "");
	const slug = receiveSlugForSettings(settings);
	return base && slug ? `${base}/b/${slug}` : "";
}
import { Modal } from "./components/Modal";
import {
	findInkOriginal,
	inkBadgeText,
	inkJobFields,
	inkModeLabel as inkSaverModeLabel,
	inkSaverInfo,
} from "./lib/inkSaverMeta";
const ServiceEditorModal = lazy(() =>
	import("./components/ServiceEditorModal").then((m) => ({ default: m.ServiceEditorModal })),
);
import { EmptyState, PageWrap } from "./components/PageWrap";
import { PdfPagePreview, usePdfDocument } from "./components/PdfPagePreview";
import { PdfPageStrip } from "./components/PdfPageStrip";
import { ToastStack } from "./components/ToastStack";
import Pagination, { usePagination } from "./components/Pagination";
import {
	accessToken,
	apiConfigured,
	apiDisplayUrl,
	signIn as apiSignIn,
	adminSessionToken,
	apiOrigin,
	register as apiRegister,
	createPairingCode,
	type AppRemoteConfig,
	DEFAULT_APP_CONFIG,
	type DeviceInfo,
	fetchAppConfig,
	fetchMyShopAdsEnabled,
	deleteAccount,
	devicePublicId,
	forgotPassword,
	listDevices,
	listDevicesWithHub,
	type ActiveHub,
	type ShopHeartbeat,
	pairThisDevice,
	pingApi,
	registerThisDevice,
	resetPassword,
	revokeDevice,
	savedServerDeviceId,
	saveServerDeviceId,
	sendDeviceHeartbeat,
	SessionChangedError,
	SessionExpiredError,
	signOutLocal,
	storedProfile,
} from "./lib/api";
import {
	type PdfRevision,
	type PdfUndoPoint,
	type PrintWorkspace,
	readPdfHistory,
	readPrintWorkspace,
	writePrintWorkspace,
} from "./lib/pdfHistory";
import * as pdf from "./lib/pdfTools";
import {
	QR_STANDEE_BG_PRESETS,
	standeeBgClass,
	standeeBgStyle,
} from "./lib/qrBranding";
import {
	acknowledgeCustomerUpload,
	type CustomerUpload,
	type QrLiveConfig,
	cloudBridgeStatus,
	convertFileToPrintable,
	deleteDocument,
	exportDocument,
	getHubInfo,
	getHubSnapshot,
	inTauri,
	listPrinters,
	openLocalUrl,
	type PrinterInfo,
	printFile,
	readOriginalDocument,
	type ServerStatus,
	saveDocument,
	serverStatus,
	setAutoDeletePolicy,
	setPayBoard,
	startCloudBridge,
	startServer,
	stopCloudBridge,
	storeHubFile,
	syncHubSnapshot,
	syncStaffBoard,
	takeCustomerUploads,
	takeStaffActions,
	uiHeartbeat,
	updateQrServerConfig,
} from "./lib/tauri";
import {
	type BusyPrinter,
	type JobColor,
	type PrinterColorRole,
	type PrinterRule,
	roleLabel,
	roleShort,
	type RouteResult,
	routePrinter,
	ruleFor,
} from "./lib/printerRouter";
import { migratePersistedState } from "./lib/migrations";
import { checkForAppUpdate, prepareSafeUpdateRestart, type UpdateCheckResult } from "./lib/updater";
import {
	DEFAULT_INK_MODES,
	INK_MODES,
	defaultInkMode,
	effectiveInkMode,
	inkSaverChangesPrint,
	type InkMode,
} from "./lib/inkModes";
import { DOWNLOAD_URL, WEBSITE_URL } from "./lib/website";
import { openWebsiteUrl, whatsNewUrl } from "./lib/websiteLinks";
import {
	RELEASE_CHECK_DELAY_MS,
	RELEASE_CHECK_INTERVAL_MS,
	fetchLatestRelease,
	shouldAutoPrompt,
	type ReleaseManifest,
} from "./lib/releaseUpdate";
import { collectShowsMerchantQr, upiCollectReady, upiCounterReady, upiPayUri, validUpiId } from "./lib/upi";
const UpiSetup = lazy(() =>
	import("./components/UpiSetup").then((m) => ({ default: m.UpiSetup })),
);
import {
	type DocItem,
	defaultOptions,
	defaultSettings,
	normalizeServices,
	serviceMinPrice,
	requestedServicesTotal,
	shopServicePayload,
	type RequestedService,
	type ServiceDef,
	ensurePersistedReceiveSlug,
	fmtSize,
	normalizeReceiveSlug,
	receiveSlugForSettings,
	isBillableJob,
	isPrintedJob,
	printedUnpaidJobs,
	type Job,
	type JobStatus,
	type KhataAccount,
	type KhataEntry,
	type PaymentMethod,
	newToken,
	nextRequestNo,
	type PrintOptions,
	normalizeQueueDisplay,
	type QueueDisplaySettings,
	pagesToPrint,
	parseRange,
	quote,
	type Settings,
	type ShopRole,
	sha256,
	type TwoUpLayout,
	uid,
} from "./lib/types";
const Suggestions = lazy(() =>
	import("./pages/Suggestions").then((m) => ({ default: m.Suggestions })),
);
const AdminPanel = lazy(() =>
	import("./pages/AdminPanel").then((m) => ({ default: m.AdminPanel })),
);

const LS = {
	settings: "pb.settings",
	docs: "pb.docs",
	jobs: "pb.jobs",
	auth: "pb.auth",
	email: "pb.email",
};
const load = <T,>(k: string, fb: T): T => {
	try {
		const v = localStorage.getItem(k);
		return v ? { ...fb, ...JSON.parse(v) } : fb;
	} catch {
		return fb;
	}
};
/** Saved settings with services sanitised (keeps custom services + variants). */
function loadSettingsNormalized(): Settings {
	const st = load(LS.settings, defaultSettings);
	return { ...st, services: normalizeServices(st.services) };
}
const loadArr = <T,>(k: string): T[] => {
	try {
		return JSON.parse(localStorage.getItem(k) ?? "[]");
	} catch {
		return [];
	}
};

function normalizePrintOptions(o?: Partial<PrintOptions>): PrintOptions {
	const pagesPerSheet =
		o?.pagesPerSheet === 2 || o?.pagesPerSheet === 4 ? o.pagesPerSheet : 1;
	return { ...defaultOptions, ...o, pagesPerSheet };
}

function normalizeDoc(d: DocItem): DocItem {
	return { ...d, options: normalizePrintOptions(d.options) };
}

type Page =
	| "home"
	| "files"
	| "transfer"
	| "pdf"
	| "ink"
	| "devices"
	| "settings"
	| "shop"
	| "billing"
	| "reports"
	| "portal"
	| "suggestions";
const navPaths = {
	inbox: Inbox,
	transfer: ArrowLeftRight,
	pdf: FilesIcon,
	devices: MonitorSmartphone,
	settings: SlidersHorizontal,
	shop: StoreIcon,
	suggestions: MessageSquarePlus,
	files: FolderOpen,
	ink: Droplets,
	billing: ReceiptIndianRupee,
	reports: BarChart3,
} as const;

function NavIcon({ name }: { name: keyof typeof navPaths }) {
	const Icon = navPaths[name];
	return <Icon className="nav-icon" size={18} strokeWidth={1.9} aria-hidden />;
}

const MAIN_NAV: { id: Page; label: string; icon: keyof typeof navPaths }[] = [
	{ id: "home", label: "Print requests", icon: "inbox" },
	{ id: "transfer", label: "Transfer", icon: "transfer" },
	{ id: "pdf", label: "PDF tools", icon: "pdf" },
	{ id: "devices", label: "Devices", icon: "devices" },
	{ id: "files", label: "Files", icon: "files" },
	{ id: "ink", label: "Ink saver", icon: "ink" },
	{ id: "billing", label: "Billing", icon: "billing" },
	{ id: "reports", label: "Reports", icon: "reports" },
];
const SHOP_NAV: {
	id: Page;
	label: string;
	hint: string;
	icon: keyof typeof navPaths;
} = {
	id: "shop",
	label: "Services",
	hint: "Services, prices and walk-in jobs",
	icon: "shop",
};
const STATUS: Record<JobStatus, { label: string; cls: string }> = {
	received: { label: "New", cls: "green" },
	approved: { label: "New", cls: "green" },
	printing: { label: "Printing", cls: "blue" },
	ready: { label: "Ready", cls: "green" },
	collected: { label: "Collected", cls: "muted" },
	failed: { label: "Failed", cls: "red" },
	cancelled: { label: "Rejected", cls: "red" },
};

type ToastAction = { label: string; run: () => void };
type QueuedPrint = { job: Job; printer: string; pinned: boolean };
type PrintRuntime = {
	busy: Record<string, BusyPrinter>;
	queues: Record<string, { id: string; token: string; fileName: string }[]>;
};
type JobPrintState = Record<string, { printer: string; state: "printing" | "queued" }>;
const SYSTEM_DEFAULT_PRINTER = "System default";
const printerLabel = (name: string) => name || SYSTEM_DEFAULT_PRINTER;
/** Browser review mode only: three sample printers so routing can be previewed. */
function samplePrinters(): PrinterInfo[] {
	return [
		{ name: "HP LaserJet Pro", status: "Ready", is_default: true },
		{ name: "Canon Pixma G3010", status: "Ready", is_default: false },
		{ name: "Epson EcoTank L3250", status: "Ready", is_default: false },
	];
}
const jobColorOf = (o?: Partial<PrintOptions>): JobColor =>
	o?.colour === "colour" ? "color" : "bw";
type PrinterView = {
	kind: "idle" | "printing" | "off";
	label: string;
	queued: number;
};
function printerView(
	rules: Record<string, PrinterRule> | undefined,
	runtime: PrintRuntime,
	name: string,
): PrinterView {
	const queued = runtime.queues[name]?.length ?? 0;
	const rule = ruleFor(rules, name);
	const busy = runtime.busy[name];
	if (!rule.enabled)
		return { kind: "off", label: busy ? translate("common.off") + " · " + busy.token : translate("common.off"), queued };
	if (busy) return { kind: "printing", label: translate("status.printing") + " " + busy.token, queued };
	return { kind: "idle", label: translate("requests.idle"), queued };
}

function isWaitingPrintJob(job: Job) {
	return (
		job.kind === "print" &&
		(job.status === "received" ||
			job.status === "failed" ||
			job.status === "approved")
	);
}

function originalPathFor(
	job: Job | undefined,
	doc: DocItem | undefined,
	savedPath = doc?.savedPath,
) {
	if (!doc) return;
	const path = job?.originalPath ?? savedPath;
	if (doc.source !== "qr") return path;
	// Four-digit QR references could collide and overwrite the old inbox file.
	const uploadId = job?.uploadId?.match(/^PB-([0-9a-f-]{36})$/i)?.[1];
	return uploadId && path?.split(/[\\/]/).pop()?.startsWith(`${uploadId}-`)
		? path
		: undefined;
}

if (typeof window !== "undefined") {
	try { migratePersistedState(); } catch {}
}

export default function App() {
	// Watchdog heartbeat: lets the Rust side notice a frozen UI and reload/restart it.
	useEffect(() => {
		if (!inTauri) return;
		const beat = () => {
			void uiHeartbeat().catch(() => {});
		};
		beat();
		const timer = window.setInterval(beat, 10_000);
		const onVis = () => {
			if (document.visibilityState === "visible") beat();
		};
		document.addEventListener("visibilitychange", onVis);
		window.addEventListener("focus", onVis);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", onVis);
			window.removeEventListener("focus", onVis);
		};
	}, []);
	const [workspace, setWorkspace] = useState<PrintWorkspace>();
	const [loadError, setLoadError] = useState(false);
	useEffect(() => {
		let active = true;
		void readPrintWorkspace()
			.then(async (stored) => {
				if (!active) return;
				const docs = stored?.docs ?? loadArr<DocItem>(LS.docs);
				const jobs =
					stored?.jobs ?? loadArr<Partial<Job> & { id: string }>(LS.jobs);
				const workspace = {
					docs: docs.map(normalizeDoc),
					jobs: jobs.map(
						(j, i) =>
							({
								...j,
								requestNo: j.requestNo ?? 1048 + i,
								options: j.options
									? normalizePrintOptions(j.options)
									: j.options,
							}) as Job,
					),
				};
				if (!stored) await writePrintWorkspace(workspace, true);
				if (active) setWorkspace(workspace);
			})
			.catch(() => {
				if (active) setLoadError(true);
			});
		return () => {
			active = false;
		};
	}, []);
	if (!workspace)
		return (
			<p role={loadError ? "alert" : "status"}>
				{loadError
					? "Print requests could not be loaded from local storage. Reopen PrintHub to retry."
					: "Loading print requests…"}
			</p>
		);
	return <PrintHub initialWorkspace={workspace} />;
}

function printOptionsFromUpload(
	raw: CustomerUpload["options"],
): PrintOptions {
	const o = raw ?? {};
	const paper = String(o.paper ?? "A4");
	return {
		colour: o.colour === "colour" ? "colour" : "bw",
		sides: o.sides === "double" ? "double" : "single",
		copies: Math.max(1, Number(o.copies) || 1),
		paper: (["A4", "A3", "A5", "Legal"].includes(paper)
			? paper
			: "A4") as PrintOptions["paper"],
		pageRange: String(o.pageRange ?? ""),
		pagesPerSheet: (o.pagesPerSheet === 2 || o.pagesPerSheet === 4
			? o.pagesPerSheet
			: 1) as PrintOptions["pagesPerSheet"],
	};
}

function PrintHub({ initialWorkspace }: { initialWorkspace: PrintWorkspace }) {
	const { t, lang } = useI18n();
	const [appConfig, setAppConfig] = useState<AppRemoteConfig>(DEFAULT_APP_CONFIG);
	const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
	const [releaseUpdate, setReleaseUpdate] = useState<ReleaseManifest | null>(null);
	const [authed, setAuthed] = useState(
		() => localStorage.getItem(LS.auth) === "1",
	);
	const [email, setEmail] = useState(
		() => localStorage.getItem(LS.email) ?? "",
	);
	const isOfflineDemo = isOfflineDemoEmail(email);
	const isOfflineDemoRef = useRef(isOfflineDemo);
	isOfflineDemoRef.current = isOfflineDemo;

	// Admin session from the shared Sign-In screen (kept in sessionStorage by api.ts).
	const [adminActive, setAdminActive] = useState(() => Boolean(adminSessionToken()));
	const [authNotice, setAuthNotice] = useState("");
	const onAdminSignedOut = useCallback((message?: string) => {
		setAdminActive(false);
		setAuthNotice(message ?? "");
	}, []);
	const [settings, setSettings] = useState<Settings>(() =>
		ensurePersistedReceiveSlug(loadSettingsNormalized()),
	);
	const [{ docs, jobs }, setWorkspace] = useState(initialWorkspace);
	const [khataAccounts, setKhataAccounts] = useState<KhataAccount[]>(() => loadKhataAccounts());
	const [khataEntries, setKhataEntries] = useState<KhataEntry[]>(() => loadKhataEntries());
	useEffect(() => {
		saveKhataAccounts(khataAccounts);
	}, [khataAccounts]);
	useEffect(() => {
		saveKhataEntries(khataEntries);
	}, [khataEntries]);
	const workspaceRef = useRef(initialWorkspace);
	const pendingWrite = useRef(Promise.resolve());
	const submitPrintRef = useRef<(job: Job, printer: string) => Promise<void>>(
		async () => {},
	);
	const [page, setPage] = useState<Page>("home");
	const [printJobId, setPrintJobId] = useState<string | null>(null);
	const [inkFocus, setInkFocus] = useState<{ docId: string; n: number } | null>(null);
	const openInkCompare = useCallback((docId: string) => {
		setInkFocus((f) => ({ docId, n: (f?.n ?? 0) + 1 }));
		setPage("ink");
	}, []);
	const [printing, setPrinting] = useState(false);
	const printInFlight = useRef(false);
	const [printers, setPrinters] = useState<PrinterInfo[]>(() =>
		inTauri ? [] : samplePrinters(),
	);
	const printersRef = useRef<PrinterInfo[]>(printers);
	printersRef.current = printers;
	const busyPrintersRef = useRef<Record<string, BusyPrinter>>({});
	const printQueuesRef = useRef<Record<string, QueuedPrint[]>>({});
	const inFlightCount = useRef(0);
	const [printRuntime, setPrintRuntime] = useState<PrintRuntime>({
		busy: {},
		queues: {},
	});
	const executePrintRef = useRef<
		(job: Job, printer: string) => Promise<{ printer: string; queued: boolean }>
	>(async () => ({ printer: "", queued: false }));
	const refreshPrinters = useCallback(async (): Promise<PrinterInfo[]> => {
		const next = inTauri ? await listPrinters() : samplePrinters();
		setPrinters((prev) =>
			JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
		);
		return next;
	}, []);
	const exportInFlight = useRef(false);
	const [editingPdf, setEditingPdf] = useState(false);
	const [navOpen, setNavOpen] = useState(false);
	const [msg, setMsg] = useState("");
	const [msgAction, setMsgAction] = useState<ToastAction | null>(null);
	const [activeWorker, setActiveWorker] = useState<ActiveWorker | null>(() => {
		try {
			return JSON.parse(sessionStorage.getItem("pb.activeWorker") || "null");
		} catch {
			return null;
		}
	});
	const [workerModalOpen, setWorkerModalOpen] = useState(false);
	const [hubStaff, setHubStaff] = useState<HubPublicStaff[]>([]);
	const [hubConnState, setHubConnState] = useState<HubConnectionState>("idle");
	const [hubConnLabel, setHubConnLabel] = useState("Not connected");
	const [activeHub, setActiveHub] = useState<ActiveHub | null>(null);
	const settingsRef = useRef(settings);
	settingsRef.current = settings;
	const [staffBaseUrl, setStaffBaseUrl] = useState("");
	const lastHubSyncTsRef = useRef(0);
	const uploadedHubDocsRef = useRef<Set<string>>(new Set());
	const isStation = settings.shopRole === "station";
	const stationLabel = (
		settings.stationName ||
		settings.deviceName ||
		(isStation ? "Station PC" : "Main Hub PC")
	).trim();
	const activeWorkerRef = useRef<ActiveWorker | null>(activeWorker);
	activeWorkerRef.current = activeWorker;
	const availableWorkers = isStation
		? hubStaff.filter((w) => w.active)
		: (settings.staff ?? []).filter((w) => w.active);
	useEffect(() => {
		try {
			if (activeWorker) {
				sessionStorage.setItem("pb.activeWorker", JSON.stringify(activeWorker));
			} else {
				sessionStorage.removeItem("pb.activeWorker");
			}
		} catch {
			/* ignore */
		}
	}, [activeWorker]);
	useEffect(() => {
		if (!activeWorker) return;
		if (availableWorkers.length > 0 && !availableWorkers.some((w) => w.id === activeWorker.id)) {
			setActiveWorker(null);
		}
	}, [availableWorkers, activeWorker]);
	const [err, setErr] = useState("");
	const updateWorkspace = useCallback(
		(
			update: (state: PrintWorkspace) => PrintWorkspace,
			history?: { id: string; revisions: PdfUndoPoint[] },
		) => {
			const write = pendingWrite.current.then(async () => {
				const next = update(workspaceRef.current);
				if (next === workspaceRef.current && !history) return;
				await writePrintWorkspace(
					next,
					next.docs !== workspaceRef.current.docs,
					history,
				);
				workspaceRef.current = next;
				setWorkspace(next);
			});
			pendingWrite.current = write.catch(() => {});
			return write;
		},
		[],
	);
	const fail = useCallback((e: unknown) => {
		if (!(e instanceof SessionChangedError))
			setErr(e instanceof Error ? e.message : String(e));
	}, []);
	const setDocs = (update: (docs: DocItem[]) => DocItem[]) => {
		void updateWorkspace((state) => ({
			...state,
			docs: update(state.docs),
		})).catch(fail);
	};
	const setJobs = (update: (jobs: Job[]) => Job[]) =>
		updateWorkspace((state) => ({ ...state, jobs: update(state.jobs) }));
	useEffect(() => {
		if (!msg) return;
		const t = setTimeout(() => {
			setMsg("");
			setMsgAction(null);
		}, msgAction ? 9000 : 4500);
		return () => clearTimeout(t);
	}, [msg, msgAction]);
	useEffect(() => {
		if (!err) return;
		const t = setTimeout(() => setErr(""), 7000);
		return () => clearTimeout(t);
	}, [err]);
	useEffect(() => {
		if (!authed || !settings.shopName) return;
		if (page === "shop" && !settings.shopMode) setPage("settings");
	}, [authed, settings.shopName, settings.shopMode, page]);
	useEffect(() => {
		document.documentElement.classList.toggle("dark", settings.darkMode);
	}, [settings.darkMode]);

	const navItems = settings.shopMode ? [...MAIN_NAV, SHOP_NAV] : MAIN_NAV;
	const flash = useCallback((m: string, action?: ToastAction) => {
		setMsg(m);
		setMsgAction(action ?? null);
		setErr("");
	}, []);
	const newWaitingJob = useCallback(
		(
			docId: string,
			title: string,
			pages: number,
			options: PrintOptions,
		): Job => {
			const billPages = pagesToPrint(pages, options.pageRange);
			return {
				id: uid(),
				requestNo: nextRequestNo(),
				token: newToken(workspaceRef.current.jobs.map((j) => j.token)),
				title,
				kind: "print",
				docId,
				status: "received",
				options,
				pages,
				amount: quote(settings, billPages, options),
				createdAt: Date.now(),
			};
		},
		[settings],
	);

	useEffect(() => {
		localStorage.setItem(LS.settings, JSON.stringify(settings));
	}, [settings]);
	useEffect(() => {
		if (
			!docs.some(
				(d) => !jobs.some((j) => j.kind === "print" && j.docId === d.id),
			)
		)
			return;
		void updateWorkspace((state) => {
			const missing = state.docs.filter(
				(d) => !state.jobs.some((j) => j.kind === "print" && j.docId === d.id),
			);
			return missing.length
				? {
						...state,
						jobs: [
							...missing.map((d) =>
								({ ...newWaitingJob(d.id, d.name, d.pages, d.options), ...inkJobFields(d) }),
							),
							...state.jobs,
						],
					}
				: state;
		}).catch(fail);
	}, [docs, jobs, fail, newWaitingJob, updateWorkspace]);
	useEffect(() => {
		// offline-after-login: stored profile opens the app
		const prof = storedProfile();
		if (prof && isOfflineDemoEmail(localStorage.getItem(LS.email))) return;
		if (prof) {
			setAuthed(true);
			setEmail(prof.identities[0]?.email ?? "");
			localStorage.setItem(LS.auth, "1");
		}
	}, []);

	const ingestCustomerUploads = useCallback(async () => {
		if (!inTauri) return;
		let items: CustomerUpload[];
		try {
			items = await takeCustomerUploads(settings.retentionDays);
		} catch {
			return;
		}
		if (!items.length) return;
		let n = 0;
		for (const item of items) {
			if (workspaceRef.current.jobs.some((x) => x.uploadId === item.uploadId)) {
				await acknowledgeCustomerUpload(item.uploadId, item.savedPath);
				continue;
			}
			const bin = Uint8Array.from(atob(item.dataBase64), (c) =>
				c.charCodeAt(0),
			);
			const hash = await sha256(bin.buffer as ArrayBuffer);
			const mime =
				item.mime ||
				(/\.pdf$/i.test(item.filename)
					? "application/pdf"
					: "application/octet-stream");
			const dataUrl = pdf.bytesToDataUrl(bin, mime);
			const isPdfUpload =
				mime === "application/pdf" || /\.pdf$/i.test(item.filename);
			let pages = 1;
			try {
				if (isPdfUpload) {
					pages = await pdf.validateAndCountPdf(bin);
				} else if (/^image\//i.test(mime) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(item.filename)) {
					await pdf.validateImageBytes(bin, mime);
				} else {
					throw new Error("Unsupported file format. Please upload PDF, JPG, or PNG.");
				}
			} catch (err) {
				fail(`Skipped "${item.filename}": ${err instanceof Error ? err.message : "Invalid file"}`);
				await acknowledgeCustomerUpload(item.uploadId, item.savedPath);
				continue;
			}
			const options = printOptionsFromUpload(item.options);
			await updateWorkspace((state) => {
				if (state.jobs.some((x) => x.uploadId === item.uploadId)) return state;
				const existing = state.docs.find(
					(x) =>
						x.source === "qr" &&
						x.hash === hash &&
						x.name === item.filename &&
						x.mime === mime,
				);
				const docId = existing?.id ?? uid();
				const docs: DocItem[] = existing
					? state.docs
					: [
							{
								id: docId,
								name: item.filename,
								size: bin.length,
								pages,
								mime,
								source: "qr",
								hash,
								duplicate: state.docs.some((x) => x.hash === hash),
								dataUrl,
								savedPath: item.savedPath,
								createdAt: Date.now(),
								options,
							},
							...state.docs,
						];
				const name = item.customerName?.trim();
				const billPages = pagesToPrint(pages, options.pageRange);
				const requested = requestedServicesFromUpload(item);
				const rawEst = (item.options as Record<string, unknown> | undefined)?.customerEstimate as
					| { total?: unknown; pages?: unknown; summary?: unknown; hasCounterPriced?: unknown }
					| undefined;
				const customerEstimate =
					rawEst && typeof rawEst === "object" && Number.isFinite(Number(rawEst.total)) && typeof rawEst.summary === "string"
						? {
								total: Number(rawEst.total),
								pages: Number(rawEst.pages) || billPages,
								summary: rawEst.summary.slice(0, 160),
								...(rawEst.hasCounterPriced ? { hasCounterPriced: true } : {}),
							}
						: undefined;
				return {
					docs,
					jobs: [
						{
							id: uid(),
							requestNo: nextRequestNo(),
							token: item.token,
							uploadId: item.uploadId,
							originalPath: item.savedPath,
							reprintOf: item.reprintOf,
							title: item.filename,
							kind: "print",
							docId,
							status: "received",
							options,
							customerOptions: { ...options },
							pages,
							// Print cost plus the finishing add-ons (Spiral binding, ...) the customer chose,
							// so Billing / Reports match the estimate the customer saw.
							amount:
								quote(settings, billPages, options) +
								requestedServicesTotal(settings, requested),
							createdAt: Date.now(),
							...(name ? { customerName: name } : {}),
							...(requested.length > 0 ? { requestedServices: requested } : {}),
							...(customerEstimate ? { customerEstimate } : {}),
						},
						...state.jobs,
					],
				};
			});
			await acknowledgeCustomerUpload(item.uploadId, item.savedPath);
			n += 1;
		}
		if (n) flash(`Customer upload · ${n} new — review on Print requests`);
	}, [settings, updateWorkspace, flash]);

	useEffect(() => {
		if (!authed || !inTauri) return;
		let inFlight = false;
		const ingest = () => {
			if (document.hidden || inFlight) return;
			inFlight = true;
			void ingestCustomerUploads()
				.catch(fail)
				.finally(() => {
					inFlight = false;
				});
		};
		const onVis = () => {
			if (!document.hidden) ingest();
		};
		ingest();
		const t = setInterval(ingest, 2500);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			clearInterval(t);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [authed, ingestCustomerUploads, fail]);

	const patch = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));
	const patchRef = useRef(patch);
	patchRef.current = patch;
	useEffect(() => {
		if (!authed) return;
		let inFlight = false;
		const tick = () => {
			if (document.hidden || inFlight) return;
			inFlight = true;
			refreshPrinters()
				.catch(() => {
					/* keep the last known list when detection fails */
				})
				.finally(() => {
					inFlight = false;
				});
		};
		const onVis = () => {
			if (!document.hidden) tick();
		};
		tick();
		const t = setInterval(tick, 20000);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			clearInterval(t);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [authed, refreshPrinters]);
	const jobPrintState = useMemo<JobPrintState>(() => {
		const m: JobPrintState = {};
		for (const [p, b] of Object.entries(printRuntime.busy))
			m[b.requestId] = { printer: p, state: "printing" };
		for (const [p, q] of Object.entries(printRuntime.queues))
			for (const x of q) m[x.id] = { printer: p, state: "queued" };
		return m;
	}, [printRuntime]);
	const retentionRan = useRef(false);
	useEffect(() => {
		if (!authed || retentionRan.current || !settings.retentionDays) return;
		retentionRan.current = true;
		const cutoff = Date.now() - settings.retentionDays * 86400000;
		const expired = docs.filter((d) => d.createdAt < cutoff && !jobs.some((j) => j.docId === d.id && isWaitingPrintJob(j)));
		if (expired.length) {
			void updateWorkspace((state) => {
				const next = state.docs.filter((d) => !expired.some((e) => e.id === d.id));
				return { ...state, docs: next.map((d) => ({ ...d, duplicate: next.some((o) => o.id !== d.id && o.hash === d.hash) })) };
			}).catch(fail);
			flash(`${expired.length} expired file(s) auto-removed (retention ${settings.retentionDays} day(s)).`);
		}
	}, [authed, docs, jobs, settings.retentionDays, flash, updateWorkspace, fail]);
	useEffect(() => {
		if (!authed || !settings.pricingEnabled) return;
		void updateWorkspace((state) => {
			let changed = false;
			const nextJobs = state.jobs.map((j) => {
				if (j.paid || j.amount > 0 || j.status === "cancelled") return j;
				const amount = j.kind === "print"
					? quote(settings, pagesToPrint(j.pages, j.options?.pageRange ?? ""), j.options ?? defaultOptions) +
						requestedServicesTotal(settings, j.requestedServices)
					: (settings.services.find((s) => s.id === j.serviceId)?.price ?? 0) * Math.max(1, j.pages);
				if (!amount) return j;
				changed = true;
				return { ...j, amount };
			});
			return changed ? { ...state, jobs: nextJobs } : state;
		}).catch(fail);
	}, [authed, settings, updateWorkspace, fail]);
	const collectReady = upiCollectReady(settings);
	useEffect(() => {
		let cancelled = false;
		void fetchAppConfig().then((cfg) => {
			if (!cancelled) setAppConfig(cfg);
		});
		void checkForAppUpdate().then((res) => {
			if (!cancelled && res.status === "available") setAvailableUpdate(res);
		});
		return () => {
			cancelled = true;
		};
	}, []);
	// Release update popup: silent check 3 s after startup, then every 6 hours.
	useEffect(() => {
		let cancelled = false;
		const check = async () => {
			const manifest = await fetchLatestRelease();
			if (cancelled || !manifest) return;
			if (shouldAutoPrompt(manifest)) setReleaseUpdate(manifest);
		};
		const first = window.setTimeout(() => void check(), RELEASE_CHECK_DELAY_MS);
		const every = window.setInterval(() => void check(), RELEASE_CHECK_INTERVAL_MS);
		return () => {
			cancelled = true;
			window.clearTimeout(first);
			window.clearInterval(every);
		};
	}, []);

	useEffect(() => {
		if (!authed || !inTauri) return;
		void syncStaffBoard(
			jobs.slice(0, 60).map((j) => {
				const doc = docs.find((d) => d.id === j.docId);
				const o = j.options ?? doc?.options ?? defaultOptions;
				return {
					id: j.id,
					token: j.token,
					requestNo: j.requestNo,
					title: j.title,
					customerName: j.customerName ?? "",
					pages: doc?.pages ?? j.pages ?? 1,
					copies: o.copies ?? 1,
					colour: o.colour ?? "bw",
					sides: o.sides ?? "single",
					paper: o.paper ?? "A4",
					amount: j.amount,
					status: j.status,
					paid: Boolean(j.paid),
					paymentMethod: j.paymentMethod ?? null,
					requestedServices: (j.requestedServices ?? []).map((s) =>
						s.price > 0 ? `${s.name} ₹${s.price}` : s.name,
					),
					savedPath: j.originalPath ?? doc?.savedPath ?? null,
					createdAt: j.createdAt,
					updatedAt: j.updatedAt ?? j.createdAt,
					actedByStaffId: j.actedByStaffId ?? null,
					actedByStaffName: j.actedByStaffName ?? null,
					stationName: j.stationName ?? null,
				};
			}),
		).catch(() => {});
	}, [authed, jobs, docs]);

	useEffect(() => {
		if (!authed || !inTauri) return;
		const pollStaff = async () => {
			let actions: Awaited<ReturnType<typeof takeStaffActions>>;
			try {
				actions = await takeStaffActions();
			} catch {
				return;
			}
			if (!actions.length) return;
			// Two workers tapping Print on the same job in one poll window must print once.
			const printedThisBatch = new Set<string>();
			for (const act of actions) {
				const target = workspaceRef.current.jobs.find(
					(j) => j.id === act.jobId || (act.token && j.token === act.token),
				);
				if (!target) continue;
				const byStamp = {
					...(act.staffId ? { actedByStaffId: act.staffId } : {}),
					...(act.staffName ? { actedByStaffName: act.staffName } : {}),
					stationName: "Mobile Counter",
					updatedAt: Date.now(),
				};
				const byLabel = act.staffName ? ` by ${act.staffName}` : "";
				if (act.action === "paid_cash" || act.action === "paid_upi") {
					const method = act.action === "paid_upi" ? "upi" : "cash";
					await setJobs((prev) =>
						prev.map((j) =>
							j.id === target.id
								? { ...j, paid: true, paymentMethod: method, ...byStamp }
								: j,
						),
					);
					flash(`${target.token} marked Paid (${method.toUpperCase()})${byLabel} from Mobile Counter.`);
				} else if (act.action === "mark_ready") {
					await setJobs((prev) =>
						prev.map((j) =>
							j.id === target.id ? { ...j, status: "ready" as const, history: [...(j.history ?? []), { status: "ready" as const, at: Date.now() }], ...byStamp } : j,
						),
					);
					flash(`${target.token} marked Ready${byLabel} from Mobile Counter.`);
				} else if (act.action === "mark_done") {
					await setJobs((prev) =>
						prev.map((j) =>
							j.id === target.id ? { ...j, status: "collected", ...byStamp } : j,
						),
					);
					flash(`${target.token} marked Done${byLabel} from Mobile Counter.`);
				} else if (act.action === "cancel") {
					await setJobs((prev) =>
						prev.map((j) =>
							j.id === target.id ? { ...j, status: "cancelled", ...byStamp } : j,
						),
					);
					flash(`${target.token} cancelled${byLabel} from Mobile Counter.`);
				} else if (act.action === "print_pc") {
					if (printedThisBatch.has(target.id) || target.status === "printing") continue;
					printedThisBatch.add(target.id);
					try {
						// Smart routing: idle matching printer first, otherwise queue.
						const sent = await executePrintRef.current(target, "");
						flash(
							target.token +
								(sent.queued ? " queued for " : " sent to ") +
								printerLabel(sent.printer) +
								" from Mobile Counter.",
						);
					} catch (e) {
						fail(e);
					}
				}
			}
		};
		let inFlight = false;
		const run = () => {
			if (document.hidden || inFlight) return;
			inFlight = true;
			void pollStaff().finally(() => {
				inFlight = false;
			});
		};
		const onVis = () => {
			if (!document.hidden) run();
		};
		const t = setInterval(run, 1500);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			clearInterval(t);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [authed]);

	useEffect(() => {
		if (!authed || !inTauri) return;
		void setPayBoard({
			enabled: collectReady,
			upiId: (settings.upiId ?? "").trim(),
			shopName: settings.shopName.trim() || "PrintHub shop",
			// Pricing only counts while shop mode is on; otherwise the customer types the amount.
			pricingEnabled: Boolean(settings.pricingEnabled && settings.shopMode),
			bills: jobs
				.filter((j) => j.token)
				.map((j) => ({
					token: j.token,
					amount: j.amount,
					paid: Boolean(j.paid),
					cancelled: j.status === "cancelled",
				})),
		}).catch(() => {});
	}, [authed, collectReady, jobs, settings.shopName, settings.upiId]);
	useEffect(() => {
		if (!authed || !inTauri) return;
		let cancelled = false;
		void (async () => {
			try {
				const cloud = asServerStatus(await cloudBridgeStatus());
				const local = await serverStatus();
				if (cancelled) return;
				void cloud;
				void local;
				// Customer QR lives on the VPS Cloud Bridge only; reconnect it if it dropped.
				if (!isStation && !cloud.running && apiConfigured && accessToken() && settings.receivingEnabled && !isOfflineDemoRef.current) {
					const next = await startCloudBridge(cloudBridgeArgs(settings));
					const slug = normalizeReceiveSlug(next.slug);
					if (slug && slug !== settings.serverToken) patch({ serverToken: slug });
				}
			} catch {
				/* keep the current receive channel */
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [authed, collectReady, settings]);

	// Sync Auto-Delete Privacy Timer policy to the Rust background cleanup worker (and mark any cleared job files).
	const autoDeletePolicyVal = settings.autoDeletePolicy ?? "off";
	useEffect(() => {
		if (!authed || !inTauri) return;
		void setAutoDeletePolicy(autoDeletePolicyVal, new Date().getTimezoneOffset())
			.then((res) => {
				if (res.deletedJobIds?.length) {
					const cleared = new Set(res.deletedJobIds);
					updateWorkspace((ws) => ({
						...ws,
						jobs: ws.jobs.map((j) =>
							cleared.has(j.id) ? { ...j, originalPath: undefined, fileAutoDeleted: true } : j,
						),
					}));
				}
			})
			.catch(() => {});
	}, [authed, autoDeletePolicyVal, updateWorkspace]);

	// Push Shop mode / pricing / services / pinned services / rates to the running customer page
	// in place (no QR restart). Customer phones pick it up on their next status poll.
	// Per-shop ads feature. Unknown or signed-out means the local customer page shows no real ads.
	const [shopAdsState, setShopAdsState] = useState<{ email: string; enabled: boolean } | null>(null);
	useEffect(() => {
		if (!authed || isOfflineDemo) {
			setShopAdsState(null);
			return;
		}
		let cancelled = false;
		const load = () => {
			void fetchMyShopAdsEnabled()
				.then((enabled) => {
					if (!cancelled) setShopAdsState((prev) =>
						prev && prev.email === email && prev.enabled === enabled ? prev : { email, enabled });
				})
				.catch(() => {
					if (!cancelled) setShopAdsState((prev) =>
						prev && prev.email === email && !prev.enabled ? prev : { email, enabled: false });
				});
		};
		load();
		const id = window.setInterval(load, 60000);
		return () => {
			cancelled = true;
			window.clearInterval(id);
		};
	}, [authed, email, isOfflineDemo]);
	const shopAdsEnabled = Boolean(
		authed && !isOfflineDemo && shopAdsState?.email === email && shopAdsState.enabled,
	);
	const liveConfigJson = JSON.stringify({
		...customerLiveConfig(settings),
		// Ads config for the local customer page and the TV queue display idle sponsor strip.
		adsConfigJson: JSON.stringify({
			adsEnabled: Boolean(appConfig.ads_enabled) && shopAdsEnabled,
			shopAdsEnabled,
			transparencyNote: appConfig.transparency_note,
			slots: appConfig.slots,
		}),
	});
	const liveConfigRef = useRef(liveConfigJson);
	liveConfigRef.current = liveConfigJson;
	useEffect(() => {
		if (!authed || !inTauri || isStation) return;
		const t = setTimeout(() => {
			void updateQrServerConfig(JSON.parse(liveConfigJson) as QrLiveConfig).catch(() => {});
		}, 300);
		return () => clearTimeout(t);
	}, [authed, isStation, liveConfigJson]);

	const ensureLanHubRunning = useCallback(async (force?: boolean) => {
		if (!inTauri || (settings.shopRole === "station" && !force)) return;
		const st = await serverStatus().catch(() => null);
		if (!st?.running) {
			const started = await startServer({
				...customerServerArgs(settings),
				adsConfigJson: (JSON.parse(liveConfigRef.current) as QrLiveConfig).adsConfigJson,
				lanOnly: true,
			});
			if (started.staffKey && started.staffKey !== settings.staffKey) {
				patch({ staffKey: started.staffKey });
			}
		}
		const info = await getHubInfo(settings.serverPort || 8791).catch(() => null);
		if (info) {
			setStaffBaseUrl(info.hubUrl);
			if (info.hubToken && info.hubToken !== settings.hubToken) {
				patch({ hubToken: info.hubToken });
			}
		}
	}, [settings, patch]);

	// Keep Main Hub LAN server (:8791) running for /staff + /hub/v1/*; stop Cloud Bridge on Station PCs
	useEffect(() => {
		if (!authed || !inTauri) return;
		if (isStation) {
			void stopCloudBridge().catch(() => {});
			return;
		}
		void ensureLanHubRunning().catch(() => {});
	}, [authed, isStation]);

	// Main Hub PC: push authoritative state snapshot + doc files to Rust HubState
	useEffect(() => {
		if (!authed || !inTauri || isStation) return;
		void syncHubSnapshot({
			shopName: settings.shopName,
			hubName: stationLabel,
			jobs,
			services: settings.services,
			staff: settings.staff ?? [],
		})
			.then((ts) => {
				if (ts) lastHubSyncTsRef.current = ts;
			})
			.catch(() => {});
	}, [authed, isStation, jobs, settings.shopName, settings.services, settings.staff, stationLabel]);

	useEffect(() => {
		if (!authed || !inTauri || isStation) return;
		for (const d of docs) {
			if (!d.id || !d.dataUrl || uploadedHubDocsRef.current.has(d.id)) continue;
			const comma = d.dataUrl.indexOf(",");
			if (comma === -1) continue;
			const b64 = d.dataUrl.slice(comma + 1);
			if (!b64) continue;
			uploadedHubDocsRef.current.add(d.id);
			void storeHubFile(d.id, b64).catch(() => {
				uploadedHubDocsRef.current.delete(d.id);
			});
		}
	}, [authed, isStation, docs]);

	// Main Hub PC: pull any job updates made by Station PCs via /hub/v1/*
	useEffect(() => {
		if (!authed || !inTauri || isStation) return;
		let inFlight = false;
		const run = () => {
			if (document.hidden || inFlight) return;
			inFlight = true;
			void (async () => {
				try {
					const snap = await getHubSnapshot();
					if (
						snap.hubUpdatedAt &&
						snap.hubUpdatedAt > lastHubSyncTsRef.current &&
						Array.isArray(snap.jobs) &&
						snap.jobs.length > 0
					) {
						lastHubSyncTsRef.current = snap.hubUpdatedAt;
						await setJobs(() => snap.jobs as Job[]);
					}
				} catch {
					/* ignore */
				} finally {
					inFlight = false;
				}
			})();
		};
		const onVis = () => {
			if (!document.hidden) run();
		};
		const t = setInterval(run, 2000);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			clearInterval(t);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [authed, isStation]);

	// Station PC: poll Main Hub PC every 2s for shared queue, services & active staff list
	const lastStationHubTsRef = useRef(0);
	const lastStationStaffSigRef = useRef("");
	const syncFromHubOnce = useCallback(
		async (url: string, token: string) => {
			const snap = await hubFetchState(url, token, stationLabel);
			const nextLabel = `Connected to ${snap.hubName || snap.shopName || "Main Hub"}`;
			setHubConnState((prev) => (prev === "connected" ? prev : "connected"));
			setHubConnLabel((prev) => (prev === nextLabel ? prev : nextLabel));
			if (Array.isArray(snap.staff)) {
				const sig = JSON.stringify(snap.staff);
				if (sig !== lastStationStaffSigRef.current) {
					lastStationStaffSigRef.current = sig;
					setHubStaff(snap.staff);
				}
			}
			const hubTs = typeof snap.hubUpdatedAt === "number" ? snap.hubUpdatedAt : 0;
			if (Array.isArray(snap.jobs) && (hubTs === 0 || hubTs !== lastStationHubTsRef.current)) {
				lastStationHubTsRef.current = hubTs;
				await setJobs(() => snap.jobs);
			}
		},
		[stationLabel],
	);

	useEffect(() => {
		if (!authed || !isStation) {
			setHubConnState("idle");
			setHubConnLabel("Not connected");
			return;
		}
		const url = (settings.hubUrl ?? "").trim();
		const token = (settings.hubToken ?? "").trim();
		if (!url || !token) {
			setHubConnState("idle");
			setHubConnLabel("Not connected");
			return;
		}
		let disposed = false;
		let inFlight = false;
		const poll = async () => {
			if (document.hidden || inFlight) return;
			inFlight = true;
			try {
				await syncFromHubOnce(url, token);
			} catch {
				if (!disposed) {
					setHubConnState((prev) => (prev === "reconnecting" ? prev : "reconnecting"));
					setHubConnLabel((prev) => (prev === "Reconnecting…" ? prev : "Reconnecting…"));
				}
			} finally {
				inFlight = false;
			}
		};
		const onVis = () => {
			if (!document.hidden) void poll();
		};
		void poll();
		const t = setInterval(() => void poll(), 2000);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			disposed = true;
			clearInterval(t);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [authed, isStation, settings.hubUrl, settings.hubToken, syncFromHubOnce]);

	// Auto-start Customer QR receiving on app reopen when previously enabled (Main Hub PC only)
	const autoStartedReceivingRef = useRef(false);
	useEffect(() => {
		if (!authed || !inTauri || isStation || autoStartedReceivingRef.current) return;
		if (!settings.receivingEnabled) return;
		autoStartedReceivingRef.current = true;
		void (async () => {
			try {
				const cloud = asServerStatus(await cloudBridgeStatus());
				// The local :8791 hub/staff server is always running; only the Cloud Bridge matters here.
				if (cloud.running) return;
				const tok = accessToken();
				// VPS Cloud Bridge only — never fall back to the local Wi-Fi customer server.
				if (apiConfigured && tok && !isOfflineDemoRef.current) {
					const next = asServerStatus(await startCloudBridge(cloudBridgeArgs(settings)));
					const slug = normalizeReceiveSlug(next.slug);
					if (slug && slug !== settings.serverToken) {
						patch({ serverToken: slug });
					}
				}
			} catch {
				/* keep UI usable even if offline at boot */
			}
		})();
	}, [authed, collectReady, settings, patch]);

	// 60-second device heartbeat while signed in (plus on window focus / online)
	useEffect(() => {
		if (!authed || isOfflineDemoEmail(email) || !apiConfigured || !accessToken()) return;
		let disposed = false;
		const beat = async () => {
			if (disposed || !accessToken()) return;
			try {
				const pub = devicePublicId();
				const { devices: devs, activeHub: hubNow } = await listDevicesWithHub();
				const me = devs.find((d) => d.device_public_id === pub && !d.revoked);
				let devId = savedServerDeviceId();
				if (!devId || (me && me.id !== devId)) {
					if (me) {
						devId = me.id;
						saveServerDeviceId(devId);
					} else {
						// First sign-in on this PC (email/Google, not a pairing code):
						// register it so it appears in Shop computers and shows Online.
						const cur0 = settingsRef.current;
						const reg = await registerThisDevice(
							(cur0.shopName.trim() || "Shop") + " PC (" + (navigator.platform || "computer") + ")",
							navigator.platform || "",
						);
						devId = reg.id;
						saveServerDeviceId(devId);
					}
				}
				if (!devId || disposed) return;
				const cur = settingsRef.current;
				let role: ShopRole = cur.shopRole ?? "hub";
				// "Make Main" was just pressed on this PC: publish as Main PC (the server demotes the old one).
				const makingMain = role === "hub" && Boolean(cur.shopRoleManual);
				const other = hubNow && hubNow.device_id !== devId ? hubNow : null;
				// Another registered PC is the Main PC but may be switched off right now.
				const otherMainPc = devs.find(
					(d) => d.id !== devId && !d.revoked && d.shop_role === "hub",
				);
				setActiveHub(hubNow);
				// Zero-click roles (unless the user chose "Use separately"):
				//  - another PC is the Main PC  -> this PC connects to it (and follows its IP changes)
				//  - no other Main PC           -> this PC is the Main PC
				if (role !== "standalone" && !makingMain) {
					if (other) {
						role = "station";
						if (
							cur.shopRole !== "station" ||
							cur.hubUrl !== other.hub_url ||
							cur.hubToken !== other.hub_token
						) {
							patchRef.current({
								shopRole: "station",
								hubUrl: other.hub_url,
								hubToken: other.hub_token,
							});
						}
					} else if (otherMainPc) {
						// Main PC is offline: keep waiting for it instead of splitting the shop in two.
						role = "station";
						if (cur.shopRole !== "station") patchRef.current({ shopRole: "station" });
					} else {
						role = "hub";
						if (cur.shopRole !== "hub") patchRef.current({ shopRole: "hub" });
					}
				}
				// Publish this PC's role (and, for the Main Hub, its live LAN address) to the shop account.
				let shop: ShopHeartbeat | undefined;
				if (role === "hub") {
					const info = inTauri
						? await getHubInfo(cur.serverPort || 8791).catch(() => null)
						: null;
					if (info?.hubUrl && info.hubToken) {
						shop = { shop_role: "hub", hub_url: info.hubUrl, hub_token: info.hubToken };
					}
				} else {
					shop = { shop_role: role };
				}
				if (!disposed) {
					await sendDeviceHeartbeat(devId, undefined, shop);
					if (makingMain && shop?.shop_role === "hub") {
						patchRef.current({ shopRoleManual: false });
					}
				}
			} catch {
				/* ignore transient offline errors */
			}
		};
		let beatInFlight = false;
		const safeBeat = () => {
			if (beatInFlight) return;
			beatInFlight = true;
			void beat().finally(() => {
				beatInFlight = false;
			});
		};
		safeBeat();
		const timer = setInterval(() => {
			if (!document.hidden) safeBeat();
		}, 60_000);
		const onWake = () => safeBeat();
		window.addEventListener("focus", onWake);
		window.addEventListener("online", onWake);
		window.addEventListener("printhub:shop-beat", onWake);
		return () => {
			disposed = true;
			clearInterval(timer);
			window.removeEventListener("focus", onWake);
			window.removeEventListener("online", onWake);
			window.removeEventListener("printhub:shop-beat", onWake);
		};
	}, [authed, email]);

	async function addFiles(
		files: FileList | File[],
		source: DocItem["source"] = "import",
	) {
		const tokens: string[] = [];
		for (const f of [...files]) {
			const isNative =
				/\.(pdf|png|jpe?g)$/i.test(f.name) ||
				/pdf|image\/(png|jpeg)/.test(f.type);
			const isConvertible =
				/\.(docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|heic|heif)$/i.test(f.name);
			if (!isNative && !isConvertible) {
				fail(`"${f.name}" is not supported. Use PDF, JPG, or PNG.`);
				continue;
			}
			{
				const maxMb = Math.max(1, Number(settings.maxUploadMb) || 100);
				if (f.size === 0) {
					fail(`"${f.name}" is empty and cannot be added.`);
					continue;
				}
				if (f.size > maxMb * 1048576) {
					fail(`"${f.name}" is over the ${maxMb} MB limit.`);
					continue;
				}
			}
			const rawBuf = await f.arrayBuffer();
			let finalBytes = new Uint8Array(rawBuf);
			let finalName = f.name;
			let finalMime =
				f.type ||
				(/\.pdf$/i.test(f.name)
					? "application/pdf"
					: /\.png$/i.test(f.name)
						? "image/png"
						: "image/jpeg");

			if (isConvertible) {
				if (!inTauri) {
					fail(
						`"${f.name}" requires the PrintHub desktop app (with LibreOffice for Office docs or sips/ImageMagick for HEIC). Please export as PDF, JPG, or PNG.`,
					);
					continue;
				}
				try {
					const rawB64 = pdf.bytesToDataUrl(finalBytes, "application/octet-stream").split(",")[1];
					const converted = await convertFileToPrintable(f.name, rawB64);
					finalName = converted.filename;
					finalMime = converted.mime;
					finalBytes = Uint8Array.from(atob(converted.dataBase64), (ch) => ch.charCodeAt(0));
				} catch (e) {
					fail(e instanceof Error ? e.message : `Could not convert "${f.name}".`);
					continue;
				}
			}

			let pages = 1;
			const isPdfFile = finalMime === "application/pdf" || /\.pdf$/i.test(finalName);
			try {
				if (isPdfFile) {
					pages = await pdf.validateAndCountPdf(finalBytes);
				} else {
					await pdf.validateImageBytes(finalBytes, finalMime);
				}
			} catch (e) {
				fail(`"${finalName}": ${e instanceof Error ? e.message : "File is corrupted or unreadable."}`);
				continue;
			}

			const hash = await sha256(finalBytes.buffer as ArrayBuffer);
			const dataUrl = pdf.bytesToDataUrl(finalBytes, finalMime);
			const options = { ...defaultOptions };
			const docId = uid();
			let savedPath: string | undefined;
			if (inTauri) {
				try {
					savedPath = await saveDocument(finalName, dataUrl.split(",")[1]);
				} catch {
					/* keep local copy */
				}
			}
			const job = {
				...newWaitingJob(docId, finalName, pages, options),
				originalPath: savedPath,
			};
			try {
				await updateWorkspace((state) => ({
					docs: [
						{
							id: docId,
							name: finalName,
							size: finalBytes.length,
							pages,
							mime: finalMime,
							source,
							hash,
							duplicate: state.docs.some((x) => x.hash === hash),
							dataUrl,
							savedPath,
							createdAt: Date.now(),
							options,
						},
						...state.docs,
					],
					jobs: [job, ...state.jobs],
				}));
				tokens.push(job.token);
			} catch (e) {
				fail(e);
				return;
			}
		}
		if (tokens.length)
			flash(
				tokens.length === 1
					? `Request ${tokens[0]} added`
					: `${tokens.length} requests added`,
			);
	}
	function addBytes(
		name: string,
		bytes: Uint8Array,
		source: DocItem["source"] = "editor",
		ink?: { count: number; mode?: string; originalId?: string },
	) {
		const dataUrl = pdf.bytesToDataUrl(bytes);
		pdf.pdfPageCount(dataUrl).then(async (pages) => {
			const hash = await sha256(bytes.buffer as ArrayBuffer);
			setDocs((d) => [
				{
					id: uid(),
					name,
					size: bytes.length,
					pages,
					mime: "application/pdf",
					source,
					hash,
					duplicate: d.some((x) => x.hash === hash),
					dataUrl,
					createdAt: Date.now(),
					options: { ...defaultOptions },
					...(ink
						? {
								inkSaverCount: ink.count,
								inkSaverMode: ink.mode,
								inkSaverOriginalId: ink.originalId,
							}
						: {}),
				},
				...d,
			]);
		});
		void downloadCopy(dataUrl, name);
	}

	async function downloadCopy(dataUrl: string, name: string) {
		if (!inTauri) {
			pdf.download(dataUrl, name);
			return;
		}
		if (exportInFlight.current) return;
		exportInFlight.current = true;
		try {
			if (await exportDocument(name, dataUrl.split(",")[1] ?? ""))
				flash("Copy saved.");
		} catch (error) {
			fail(error);
		} finally {
			exportInFlight.current = false;
		}
	}
	function removePendingDoc(docId: string) {
		const target = docs.find((d) => d.id === docId);
		void updateWorkspace(
			(state) => ({
				docs: state.docs.filter((x) => x.id !== docId),
				jobs: state.jobs.filter(
					(x) => !(x.kind === "print" && x.docId === docId),
				),
			}),
			{ id: docId, revisions: [] },
		)
			.then(() => {
				if (target?.savedPath && inTauri)
					void deleteDocument(target.savedPath).catch(() => {});
				flash("Removed from Print requests.");
			})
			.catch(fail);
	}
	function applyPdfRevision(
		doc: DocItem,
		revision: PdfRevision,
		id: string,
		revisions: PdfUndoPoint[],
		job?: Job,
	) {
		const { doc: next, title, options } = revision;
		const fileChanged =
			doc.hash !== next.hash ||
			doc.mime !== next.mime ||
			doc.name !== next.name;
		return updateWorkspace(
			(state) => {
				if (
					!state.docs.some((x) => x.id === doc.id && x.hash === doc.hash) ||
					(job &&
						!state.jobs.some(
							(x) =>
								x.id === job.id && x.docId === doc.id && isWaitingPrintJob(x),
						))
				) {
					throw new Error(
						"This request changed while editing. Reopen it and try again.",
					);
				}
				// QR requests can share a file; keep other requests on the original.
				const shared =
					fileChanged &&
					job &&
					state.jobs.some((x) => x.docId === doc.id && x.id !== job.id);
				const docId = shared ? uid() : doc.id;
				const edited: DocItem = {
					...next,
					id: docId,
					options,
					savedPath: shared ? undefined : doc.savedPath,
					duplicate: state.docs.some(
						(x) => x.id !== docId && x.hash === next.hash,
					),
				};
				return {
					docs: shared
						? [edited, ...state.docs]
						: fileChanged || !job
							? state.docs.map((x) => (x.id === docId ? edited : x))
							: state.docs,
					jobs: job
						? state.jobs.map((x) =>
								x.id !== job.id
									? x
									: {
											...x,
											docId,
											title,
											pages: next.pages,
											options,
											originalPath:
												originalPathFor(x, doc) ?? originalPathFor(x, next),
											amount:
												quote(
													settings,
													pagesToPrint(next.pages, options.pageRange),
													options,
												) + requestedServicesTotal(settings, x.requestedServices),
										},
							)
						: state.jobs,
				};
			},
			{ id, revisions },
		);
	}
	function updateRequestStatus(
		job: Job,
		status: "received" | "ready" | "collected" | "cancelled",
	) {
		const expected =
			status === "collected"
				? ["ready", "printed"]
				: status === "received"
					? ["cancelled", "printing"]
					: job.kind === "service"
						? ["received", "approved", "failed", "printing"]
						: status === "ready"
							? ["printing"]
							: [];
		return updateWorkspace((state) => {
			const current = state.jobs.find(
				(x) => x.id === job.id && x.kind === job.kind,
			);
			if (
				!current ||
				current.status !== job.status ||
				!expected.includes(current.status)
			)
				throw new Error("This request has already changed.");
			if (
				current.kind === "print" &&
				current.status === "printing" &&
				printInFlight.current
			) {
				throw new Error("Wait until the current print submission finishes.");
			}
			if (
				current.kind === "print" &&
				status === "received" &&
				!state.docs.some((doc) => doc.id === current.docId)
			) {
				throw new Error("The file for this request is no longer available.");
			}
			return {
				...state,
				jobs: state.jobs.map((x) =>
					x.id === current.id ? { ...x, status, updatedAt: Date.now(), history: [...(x.history ?? []), { status, at: Date.now() }] } : x,
				),
			};
		});
	}

	async function printRequest(
		job: Job,
		doc: DocItem,
		opts: PrintOptions,
		printer: string,
	) {
		const billPages = pagesToPrint(doc.pages, opts.pageRange);
		const amount =
			quote(settings, billPages, opts) +
			requestedServicesTotal(settings, job.requestedServices);
		await executePrint(
			{ ...job, title: doc.name, options: opts, pages: doc.pages, amount },
			printer,
		);
	}

	function syncPrintRuntime() {
		const queues: PrintRuntime["queues"] = {};
		for (const [p, q] of Object.entries(printQueuesRef.current))
			if (q.length)
				queues[p] = q.map((x) => ({
					id: x.job.id,
					token: x.job.token,
					fileName: x.job.title,
				}));
		setPrintRuntime({ busy: { ...busyPrintersRef.current }, queues });
	}

	function isPrintJobActive(id: string) {
		return (
			Object.values(busyPrintersRef.current).some((b) => b.requestId === id) ||
			Object.values(printQueuesRef.current).some((q) =>
				q.some((x) => x.job.id === id),
			)
		);
	}

	function printedCountsNow() {
		const counts: Record<string, number> = {};
		for (const j of workspaceRef.current.jobs)
			if (j.assignedPrinter && (j.status === "ready" || j.status === "collected"))
				counts[j.assignedPrinter] = (counts[j.assignedPrinter] ?? 0) + 1;
		return counts;
	}

	/** Route a job with the current rules, busy printers and queues. */
	function routeFor(
		color: JobColor,
		rules: Record<string, PrinterRule> | undefined = settingsRef.current?.printerRules,
	): RouteResult {
		const list = printersRef.current;
		const queuedCounts: Record<string, number> = {};
		for (const [p, q] of Object.entries(printQueuesRef.current))
			queuedCounts[p] = q.length;
		return routePrinter({
			printers: list.map((p) => p.name),
			printerRules: rules ?? {},
			busyPrinters: busyPrintersRef.current,
			queuedCounts,
			jobColor: color,
			defaultPrinter: list.find((p) => p.is_default)?.name,
			printedCounts: printedCountsNow(),
		});
	}

	/** requested "" = Auto (smart routing); a name = the owner picked that printer on purpose. */
	function pickPrinterFor(job: Job, requested: string): string {
		const list = printersRef.current;
		if (requested) {
			const known = list.some((p) => p.name === requested);
			if (known && !ruleFor(settingsRef.current?.printerRules, requested).enabled)
				throw new Error(
					requested + " is turned off. Turn it on in Devices or choose Auto.",
				);
			return requested;
		}
		if (list.length === 0) return ""; // detection unavailable: OS default printer
		const res = routeFor(jobColorOf(normalizePrintOptions(job.options)));
		if (!res.printer) throw new Error(res.reason);
		return res.printer;
	}

	async function runOnPrinter(lane: string, job: Job, onStarted?: () => void) {
		busyPrintersRef.current[lane] = {
			requestId: job.id,
			token: job.token,
			fileName: job.title,
			startedAt: new Date().toISOString(),
		};
		inFlightCount.current += 1;
		printInFlight.current = true;
		setPrinting(true);
		syncPrintRuntime();
		try {
			await submitPrint(job, lane, onStarted);
		} finally {
			delete busyPrintersRef.current[lane];
			inFlightCount.current = Math.max(0, inFlightCount.current - 1);
			printInFlight.current = inFlightCount.current > 0;
			setPrinting(inFlightCount.current > 0);
			const next = printQueuesRef.current[lane]?.shift();
			syncPrintRuntime();
			// Next queued job on this printer starts automatically, one-by-one.
			if (next) void runOnPrinter(lane, next.job).catch(fail);
		}
	}

	async function executePrint(job: Job, requested: string) {
		if (isPrintJobActive(job.id))
			throw new Error("This request is already printing or queued.");
		const printer = pickPrinterFor(job, requested);
		const waiting =
			!!busyPrintersRef.current[printer] ||
			(printQueuesRef.current[printer]?.length ?? 0) > 0;
		if (!waiting) {
			// Resolve once the job is claimed and printing (so the next job can go to another printer);
			// problems before that point still show in the Print dialog.
			await new Promise<void>((resolve, reject) => {
				let started = false;
				runOnPrinter(printer, job, () => {
					started = true;
					resolve();
				}).then(
					() => resolve(),
					(e) => (started ? fail(e) : reject(e)),
				);
			});
			return { printer, queued: false };
		}
		(printQueuesRef.current[printer] ??= []).push({
			job,
			printer,
			pinned: !!requested,
		});
		syncPrintRuntime();
		try {
			await setJobs((jobs) =>
				jobs.map((x) => (x.id === job.id ? { ...x, assignedPrinter: printer } : x)),
			);
		} catch {
			/* the badge still shows from the live queue */
		}
		flash(
			job.token +
				" queued for " +
				printerLabel(printer) +
				" — it prints right after the current job.",
		);
		return { printer, queued: true };
	}
	executePrintRef.current = executePrint;

	function setPrinterRule(name: string, p: Partial<PrinterRule>) {
		const current = settingsRef.current?.printerRules ?? {};
		const nextRules = { ...current, [name]: { ...ruleFor(current, name), ...p } };
		setSettings((st) => ({ ...st, printerRules: nextRules }));
		if (settingsRef.current)
			settingsRef.current = { ...settingsRef.current, printerRules: nextRules };
		if (p.enabled === false || p.role) {
			// Jobs waiting behind a printer that was just paused/changed move to another matching printer.
			const waiting = printQueuesRef.current[name] ?? [];
			const keep: QueuedPrint[] = [];
			let moved = 0;
			for (const q of waiting) {
				if (q.pinned) {
					keep.push(q);
					continue;
				}
				const res = routeFor(jobColorOf(normalizePrintOptions(q.job.options)), nextRules);
				if (res.printer && res.printer !== name) {
					(printQueuesRef.current[res.printer] ??= []).push({ ...q, printer: res.printer });
					moved++;
				} else keep.push(q);
			}
			printQueuesRef.current[name] = keep;
			syncPrintRuntime();
			if (moved) flash(moved + " queued job(s) moved to another printer.");
		}
	}

	submitPrintRef.current = submitPrint;
	async function submitPrint(job: Job, printer: string, onStarted?: () => void) {
		// Read the live workspace: this is also called from the phone-action poller, whose closure is stale.
		let doc = workspaceRef.current.docs.find((d) => d.id === job.docId);
		if (!doc && isStation && settings.hubUrl && settings.hubToken && job.docId) {
			const downloaded = await hubDownloadFile(
				settings.hubUrl,
				settings.hubToken,
				job.docId,
				stationLabel,
			);
			const dataUrl = pdf.bytesToDataUrl(downloaded.bytes, downloaded.mime);
			doc = {
				id: job.docId,
				name: job.title || `${job.token}.pdf`,
				size: downloaded.bytes.byteLength,
				pages: job.pages || 1,
				mime: downloaded.mime,
				source: "qr",
				hash: "",
				duplicate: false,
				dataUrl,
				createdAt: job.createdAt,
				options: job.options ?? defaultOptions,
			};
		}
		if (!doc) throw new Error("File for this request is missing.");
		const opts = normalizePrintOptions(job.options ?? doc.options);
		const actor = activeWorkerRef.current;
		if (isStation && settings.hubUrl && settings.hubToken) {
			const res = await hubJobAction(settings.hubUrl, settings.hubToken, job.id, {
				action: "print",
				staffId: actor?.id,
				staffName: actor?.name,
				stationName: stationLabel,
			});
			if (res.conflict) {
				throw new Error(res.message || "Already printing on another counter.");
			}
		}
		// Effective Ink Saver: per-document override ?? Settings default ?? Normal.
		const inkMode = effectiveInkMode(opts.inkMode, settings.inkSaverMode);
		if (
			inTauri &&
			inkMode === "textonly" &&
			!opts.inkTextOnlyApproved
		)
			throw new Error("Text Only needs approval on this document before print.");
		await setJobs((jobs) => {
			if (
				!jobs.some(
					(x) =>
						x.id === job.id && x.docId === job.docId && x.status === job.status,
				)
			) {
				throw new Error("This request is no longer available to print.");
			}
			return jobs.map((x) =>
				x.id === job.id
					? {
							...job,
							status: "printing",
							assignedPrinter: printer || job.assignedPrinter,
							...(actor ? { actedByStaffId: actor.id, actedByStaffName: actor.name } : {}),
							stationName: stationLabel,
							claimedByStation: stationLabel,
							updatedAt: Date.now(),
						}
					: x,
			);
		});
		// Request is claimed and marked Printing: the dialog can close while the printer spools.
		onStarted?.();
		let message: string;
		try {
			if (inTauri) {
				let bytes = await pdf.preparePrintPdf(doc.dataUrl, opts);
				if (inkSaverChangesPrint(inkMode)) {
					// Optimise the final print layout (selected pages / N-up) only.
					const { applyInkSaver } = await import("./lib/inkSaver");
					const saved = await applyInkSaver(
						pdf.bytesToDataUrl(bytes),
						inkMode,
						opts.inkStrength ?? 50,
					);
					bytes = saved.bytes;
				}
				const ext =
					/^data:(?:application\/pdf|image\/(?:jpeg|png));base64,/i.test(
						doc.dataUrl,
					)
						? ".pdf"
						: doc.name.match(/\.[a-z\d]{1,6}$/i)?.[0];
				if (!ext) throw new Error("The file has no printable extension.");
				const path = await saveDocument(
					`print-${job.token}${ext}`,
					pdf.bytesToDataUrl(bytes).split(",")[1] ?? "",
				);
				const duplex = opts.sides === "double";
				const r = await printFile({
					path,
					printer,
					copies: opts.copies,
					duplex,
					colour: opts.colour,
					...(opts.pageRange.trim() ? { pageRange: opts.pageRange.trim() } : {}),
					...(duplex && isLandscapeTwoUp(opts) ? { shortEdge: true } : {}),
				});
				message =
					r.message +
					(r.physical_confirmed
						? ""
						: " Check the output before marking it collected in Completed.");
			} else {
				await new Promise((r) => setTimeout(r, Number(localStorage.getItem("pb.simPrintMs")) || 600));
				message =
					"Review mode: print simulated. Installed app sends to your printer.";
			}
		} catch (e) {
			await setJobs((jobs) =>
				jobs.map((x) => (x.id === job.id ? { ...x, status: "failed" } : x)),
			);
			throw e;
		}
		let autoPaid = false;
		try {
			await updateWorkspace(
				(state) => {
					autoPaid = false;
					const cfg = settingsRef.current;
					const autoOn = Boolean(
						cfg?.autoMarkPaidOnPrint &&
						cfg.paymentTrackingEnabled !== false &&
						cfg.shopMode &&
						cfg.pricingEnabled,
					);
					return {
						...state,
						jobs: state.jobs.map((x) => {
							if (!(x.id === job.id && x.status === "printing")) return x;
							const amount = x.amount > 0 ? x.amount : autoOn && cfg ? computeJobAmount(cfg, x) : 0;
							const pay = autoOn && !x.paid && amount > 0;
							if (pay) autoPaid = true;
							return {
								...x,
								status: "ready" as const,
								history: [...(x.history ?? []), { status: "ready" as const, at: Date.now() }],
								...(pay ? { paid: true, paymentMethod: "cash" as const, amount } : {}),
								...(actor ? { actedByStaffId: actor.id, actedByStaffName: actor.name } : {}),
								stationName: stationLabel,
								updatedAt: Date.now(),
							};
						}),
					};
				},
				{ id: job.id, revisions: [] },
			);
		} catch {
			throw new Error(
				"Print was submitted, but the request status could not be saved. Check the printer before retrying.",
			);
		}
		if (autoPaid) {
			const cfg = settingsRef.current;
			const hubPay = (action: "paid_cash" | "undo_paid") => {
				if (isStation && cfg?.hubUrl && cfg.hubToken)
					void hubJobAction(cfg.hubUrl, cfg.hubToken, job.id, {
						action,
						staffId: actor?.id,
						staffName: actor?.name,
						stationName: stationLabel,
					}).catch(() => {});
			};
			hubPay("paid_cash");
			flash("Printed & marked Paid (Cash) · " + job.token, {
				label: "Undo",
				run: () => {
					hubPay("undo_paid");
					void setJobs((js) =>
						js.map((y) =>
							y.id === job.id ? { ...y, paid: false, paymentMethod: undefined } : y,
						),
					).catch(fail);
				},
			});
		} else flash(message);
	}

	async function cancelPrintRequest(jobId: string) {
		for (const lane of Object.keys(printQueuesRef.current))
			printQueuesRef.current[lane] = printQueuesRef.current[lane].filter(
				(x) => x.job.id !== jobId,
			);
		syncPrintRuntime();
		await setJobs((jobs) => {
			if (!jobs.some((job) => job.id === jobId && isWaitingPrintJob(job)))
				throw new Error("This request is no longer waiting.");
			return jobs.map((job) =>
				job.id === jobId ? { ...job, status: "cancelled" } : job,
			);
		});
		flash("Request rejected — the file is still available in Rejected.");
	}

	function focusRequestOnHome(jobId: string) {
		sessionStorage.setItem("pb.focusRequest", jobId);
		setPage("home");
	}

	function openPdfTools(jobId: string) {
		sessionStorage.setItem("pb.editRequest", jobId);
		setPage("pdf");
	}

	const finishAuth = (em: string) => {
		// Demo sessions never carry account tokens, so no Cloud Bridge / device calls can run.
		if (isOfflineDemoEmail(em)) signOutLocal();
		if (isOfflineDemoEmail(em) && inTauri) void stopCloudBridge().catch(() => {});
		const prof = storedProfile();
		if (prof?.shop_name)
			patch({
				shopName: settings.shopName || prof.shop_name,
				ownerName: prof.display_name || settings.ownerName,
			});
		setAuthed(true);
		setEmail(em);
		localStorage.setItem(LS.auth, "1");
		localStorage.setItem(LS.email, em);
	};
	const onSignOut = () => {
		signOutLocal();
		localStorage.removeItem(LS.auth);
		localStorage.removeItem(LS.email);
		setEmail("");
		setAuthed(false);
	};
	/** Leave the offline demo and open the Sign-In screen right away. Local documents stay on this PC. */
	const exitOfflineDemo = () => {
		signOutLocal();
		localStorage.removeItem(LS.auth);
		localStorage.removeItem(LS.email);
		if (inTauri) void stopCloudBridge().catch(() => {});
		setEmail("");
		setAuthed(false);
		setPage("home");
	};
	const addKhataAccount = useCallback(
		(input: { name: string; phone?: string; notes?: string }): KhataAccount => {
			const acc: KhataAccount = {
				id: "kh_" + uid(),
				name: input.name.trim(),
				phone: input.phone?.trim() || undefined,
				notes: input.notes?.trim() || undefined,
				createdAt: Date.now(),
			};
			setKhataAccounts((prev) => [acc, ...prev]);
			flash("Added regular: " + acc.name);
			return acc;
		},
		[flash],
	);
	const updateKhataAccountPhone = useCallback((accountId: string, phone: string) => {
		const trimmed = phone.trim();
		setKhataAccounts((prev) =>
			prev.map((a) => (a.id === accountId ? { ...a, phone: trimmed || undefined } : a)),
		);
	}, []);
	const addKhataCharge = useCallback(
		(input: { accountId: string; amount: number; reference?: string; note?: string }) => {
			const amt = roundMoney(input.amount);
			if (!(amt > 0)) return;
			const acc = khataAccounts.find((a) => a.id === input.accountId);
			const entry: KhataEntry = {
				id: "ke_" + uid(),
				accountId: input.accountId,
				kind: "charge",
				amount: amt,
				reference: input.reference?.trim() || undefined,
				note: input.note?.trim() || undefined,
				createdAt: Date.now(),
			};
			setKhataEntries((prev) => [...prev, entry]);
			flash("Charged " + fmtRupee(amt) + " to " + (acc?.name || "Khata"));
		},
		[khataAccounts, flash],
	);
	const recordKhataPayment = useCallback(
		(input: { accountId: string; amount: number; method: "cash" | "upi"; note?: string }) => {
			const amt = roundMoney(input.amount);
			if (!(amt > 0)) return;
			const acc = khataAccounts.find((a) => a.id === input.accountId);
			const entry: KhataEntry = {
				id: "ke_" + uid(),
				accountId: input.accountId,
				kind: "payment",
				amount: amt,
				method: input.method,
				note: input.note?.trim() || undefined,
				createdAt: Date.now(),
			};
			setKhataEntries((prev) => [...prev, entry]);
			flash("Recorded " + fmtRupee(amt) + " " + input.method.toUpperCase() + " payment from " + (acc?.name || "regular"));
		},
		[khataAccounts, flash],
	);
	const removeKhataChargeForJob = useCallback((jobId: string) => {
		setKhataEntries((prev) => prev.filter((e) => !(e.kind === "charge" && e.jobId === jobId)));
	}, []);
	const chargeJobToKhata = useCallback(
		(job: Job, account: KhataAccount, amount?: number) => {
			const effectiveAmt = roundMoney(amount && amount > 0 ? amount : job.amount);
			const stamp = {
				...(activeWorker ? { actedByStaffId: activeWorker.id, actedByStaffName: activeWorker.name } : {}),
				...(stationLabel ? { stationName: stationLabel } : {}),
			};
			void setJobs((list) =>
				list.map((y) =>
					y.id === job.id
						? {
								...y,
								paid: true,
								paymentMethod: "khata" as const,
								khataAccountId: account.id,
								khataAccountName: account.name,
								...(effectiveAmt > 0 && !(y.amount > 0) ? { amount: effectiveAmt } : {}),
								...stamp,
							}
						: y,
				),
			).catch(fail);
			const entry: KhataEntry = {
				id: "ke_" + uid(),
				accountId: account.id,
				kind: "charge",
				amount: effectiveAmt,
				jobId: job.id,
				reference: job.token,
				note: job.title,
				createdAt: Date.now(),
			};
			setKhataEntries((prev) => [
				...prev.filter((e) => !(e.kind === "charge" && e.jobId === job.id)),
				entry,
			]);
			flash("Charged " + fmtRupee(effectiveAmt) + " to " + account.name + " (Khata)");
		},
		[activeWorker, stationLabel, setJobs, fail, flash],
	);

	if (adminActive)
		return (
			<div className="adm-shell">
				<Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading Admin Panel…</div>}>
					<AdminPanel displayUrl={apiDisplayUrl} onSignedOut={onAdminSignedOut} />
				</Suspense>
			</div>
		);
	if (!authed)
		return (
			<Auth
				onDone={finishAuth}
				onAdmin={() => {
					setAuthNotice("");
					setAdminActive(true);
				}}
				patch={patch}
				initialNotice={authNotice}
			/>
		);
	if (!settings.shopName)
		return <ShopSetup settings={settings} patch={patch} />;
	const ctx = {
		khataAccounts,
		khataEntries,
		restoreKhata: (accounts: KhataAccount[], entries: KhataEntry[]) => {
			setKhataAccounts(accounts);
			setKhataEntries(entries);
		},
		addKhataAccount,
		updateKhataAccountPhone,
		addKhataCharge,
		recordKhataPayment,
		chargeJobToKhata,
		removeKhataChargeForJob,
		settings,
		patch,
		docs,
		setDocs,
		jobs,
		setJobs,
		addFiles,
		addBytes,
		inkFocus,
		openInkCompare,
		applyPdfRevision,
		removePendingDoc,
		focusRequestOnHome,
		updateRequestStatus,
		cancelPrintRequest,
		downloadCopy,
		flash,
		fail,
		setPage,
		email,
		appConfig,
		setAvailableUpdate,
		setReleaseUpdate,
		openPdfTools,
		openPrintSettings: setPrintJobId,
		printing,
		printers,
		refreshPrinters,
		printRuntime,
		jobPrintState,
		setPrinterRule,
		editingPdf,
		setEditingPdf,
		onSignOut,
		isOfflineDemo,
		exitOfflineDemo,
		activeWorker,
		stationLabel,
		hubConnState,
		hubConnLabel,
		activeHub,
		staffBaseUrl,
		onEnsureHubRunning: ensureLanHubRunning,
		onTestHubConnect: syncFromHubOnce,
	};
	const printJob = jobs.find(
		(job) => job.id === printJobId && job.kind === "print",
	);
	const printDoc = printJob && docs.find((doc) => doc.id === printJob.docId);
	const navMain = navItems.filter((n) => n.id !== "settings");
	const userLabel = isOfflineDemo
		? t("nav.offlineDemo")
		: settings.ownerName || email.split("@")[0] || "User";

	const goPage = (p: Page) => {
		setPage(p);
		setNavOpen(false);
	};
	const dismissToast = () => {
		setMsg("");
		setMsgAction(null);
		setErr("");
	};

	return (
		<div className="shell">
			{navOpen && (
				<button
					type="button"
					className="sidebar-scrim"
					aria-label="Close menu"
					onClick={() => setNavOpen(false)}
				/>
			)}
			<aside
				id="app-sidebar"
				className={"sidebar" + (navOpen ? " open" : "")}
				aria-label="Main navigation"
			>
				<div className="brand-row">
					<span className="brand-icon" aria-hidden>
						<BrandMark />
					</span>
					<div className="brand-text">
						<span className="brand-wordmark">PrintHub</span>
						<span className="brand-tag">{t("chrome.printDesk")}</span>
					</div>
					<button
						type="button"
						className="sidebar-close"
						aria-label="Close navigation menu"
						onClick={() => setNavOpen(false)}
					>
						×
					</button>
				</div>
				<nav className="sidebar-nav">
					<p className="sidebar-section" id="sidebar-nav-label">
						{t("chrome.workspace")}
					</p>
					{navMain.map((n) => {
						const navKey = n.id === "home" ? "nav.requests" : n.id === "shop" ? "nav.services" : "nav." + n.id;
						return (
						<button
							key={n.id}
							aria-current={page === n.id ? "page" : undefined}
							type="button"
							className={"navbtn" + (page === n.id ? " on" : "")}
							onClick={() => goPage(n.id)}
						>
							<span className="navbtn-label">
								<NavIcon name={n.icon} />
								{t(navKey)}
							</span>
						</button>
					);})}
				</nav>
				<div className="sidebar-foot">
					<AdSlot
						slot="desktop_sidebar_card"
						config={appConfig}
						preview={Boolean(settings.previewAds)}
					/>
					<button
						type="button"
						className={"navbtn" + (page === "suggestions" ? " on" : "")}
						aria-current={page === "suggestions" ? "page" : undefined}
						onClick={() => goPage("suggestions")}
					>
						<span className="navbtn-label">
							<NavIcon name="suggestions" />
							{t("nav.suggestions")}
						</span>
					</button>
					{availableWorkers.length > 0 && (
						<button
							type="button"
							className="worker-switch-chip"
							onClick={() => setWorkerModalOpen(true)}
							aria-label="Switch active worker"
						>
							<UsersIcon size={15} aria-hidden="true" />
							<span className="worker-switch-text">
								<strong>{activeWorker ? activeWorker.name : "Select worker"}</strong>
								<span>{activeWorker ? activeWorker.role : "Tap for 4-digit PIN"}</span>
							</span>
							<span className="worker-switch-action">Switch</span>
						</button>
					)}
					<button
						type="button"
						className={"user-chip" + (page === "settings" ? " on" : "")}
						aria-label="Settings and workspace"
						onClick={() => goPage("settings")}
					>
						<span className="user-chip-avatar" aria-hidden>
							{(userLabel.trim()[0] || "P").toUpperCase()}
						</span>
						<span className="user-chip-text">
							<strong>{userLabel}</strong>
							<span>{isOfflineDemo ? t("nav.offlineDemo") : `${settings.shopName} · ${t("nav.settings")}`}</span>
						</span>
					</button>
				</div>
			</aside>
			<main className={page === "pdf" ? "main pdf-workspace-main" : "main"}>
				<header className="app-topbar">
					<button
						type="button"
						className="nav-toggle"
						aria-expanded={navOpen}
						aria-controls="app-sidebar"
						aria-label={navOpen ? "Close menu" : "Open menu"}
						onClick={() => setNavOpen((o) => !o)}
					>
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
							<line x1="3" y1="6" x2="21" y2="6" />
							<line x1="3" y1="12" x2="21" y2="12" />
							<line x1="3" y1="18" x2="21" y2="18" />
						</svg>
						<span>Menu</span>
					</button>
					<span className="app-topbar-title">{settings.shopName || "PrintHub"}</span>
				</header>
				<ToastStack message={msg} error={err} action={msgAction} onDismiss={dismissToast} />
				{settings.pickupReminder?.enabled && (
					<Suspense fallback={null}>
						<PickupEndOfDayReminder
							settings={settings}
							jobs={jobs}
							onView={() => {
								try {
									sessionStorage.setItem("pb.showPickups", "1");
								} catch {
									/* The event below also opens the list. */
								}
								window.dispatchEvent(new Event("pb:show-pickups"));
								setPage("home");
							}}
						/>
					</Suspense>
				)}
				{availableUpdate?.status === "available" && (
					<div className="update-banner" role="status">
						<span>
							<strong>Update ready (v{availableUpdate.availableVersion})</strong> — Restart when free. Your data is backed up automatically.
						</span>
						<div className="row" style={{ gap: 8 }}>
							<button
								type="button"
								className="btn primary"
								onClick={async () => {
									const r = await prepareSafeUpdateRestart();
									flash(r.message);
								}}
							>
								Backup &amp; restart
							</button>
							<button
								type="button"
								className="btn secondary"
								onClick={() => setAvailableUpdate(null)}
							>
								Later
							</button>
						</div>
					</div>
				)}
				{isOfflineDemo && (
					<div className="demo-banner" role="status">
						<span className="demo-banner-text">
							<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
								<circle cx="12" cy="12" r="9" />
								<path d="M12 8h.01" />
								<path d="M11 12h1v4h1" />
							</svg>
							<span>
								<strong>{t("chrome.demoBannerTitle")}</strong> — {t("chrome.demoBannerBody")}
							</span>
						</span>
						<button type="button" className="btn small secondary demo-banner-btn" onClick={exitOfflineDemo}>
							{t("chrome.signInFree")}
						</button>
					</div>
				)}
				{!inTauri && page === "home" && (
					<div className="browser-hint">
						{t("chrome.previewBanner")}
					</div>
				)}
				{page === "home" && <HomePage c={ctx} />}
				{page === "transfer" && <TransferPage c={ctx} />}
				{page === "pdf" && <Editor {...ctx} />}
				{page === "devices" && <DevicesPage {...ctx} />}
				{page === "files" && <FilesPage {...ctx} />}
				{page === "ink" && <InkPage c={ctx} />}
				{page === "billing" && <Billing {...ctx} />}
				{page === "reports" && <Reports {...ctx} />}
				{page === "shop" && settings.shopMode && <ShopPage c={ctx} />}
				{page === "settings" && <SettingsPage {...ctx} />}
				{page === "suggestions" && (
					<Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading…</div>}>
						<Suggestions
							shopName={settings.shopName}
							ownerName={settings.ownerName}
							email={isOfflineDemo ? "" : email}
						/>
					</Suspense>
				)}
				{page === "portal" && <TestPortal c={ctx} />}
				{printJob && printDoc && (
					<PrintSettingsDialog
						key={printJob.id}
						job={printJob}
						doc={printDoc}
						onClose={() => setPrintJobId(null)}
						downloadCopy={downloadCopy}
						inkDefault={defaultInkMode(settings.inkSaverMode)}
						printers={printers}
						printerRules={settings.printerRules ?? {}}
						busyPrinters={printRuntime.busy}
						routePreview={(color) => routeFor(color)}
						onPrint={async (options, printer) => {
							if (editingPdf || isPrintJobActive(printJob.id) || !isWaitingPrintJob(printJob))
								throw new Error(
									"This request is no longer available to print.",
								);
							await printRequest(printJob, printDoc, options, printer);
						}}
					/>
				)}
				{workerModalOpen && (
					<Suspense fallback={null}>
					<WorkerSwitcherModal
						workers={availableWorkers}
						active={activeWorker}
						isStation={isStation}
						hubUrl={settings.hubUrl}
						hubToken={settings.hubToken}
						onSelect={(w) => {
							setActiveWorker(w);
							flash(`Active worker switched to ${w.name}.`);
						}}
						onClose={() => setWorkerModalOpen(false)}
					/>
					</Suspense>
				)}
				{releaseUpdate && (
					<Suspense fallback={null}>
						<ReleaseUpdateModal
							manifest={releaseUpdate}
							onClose={() => setReleaseUpdate(null)}
							appConfig={appConfig}
							previewAds={Boolean(settings.previewAds)}
						/>
					</Suspense>
				)}
			</main>
		</div>
	);
}

type Ctx = {
	settings: Settings;
	appConfig: AppRemoteConfig;
	setAvailableUpdate: (res: UpdateCheckResult | null) => void;
	setReleaseUpdate: (m: ReleaseManifest | null) => void;
	patch: (p: Partial<Settings>) => void;
	docs: DocItem[];
	setDocs: (update: (docs: DocItem[]) => DocItem[]) => void;
	jobs: Job[];
	setJobs: (update: (jobs: Job[]) => Job[]) => Promise<void>;
	addFiles: (f: FileList | File[], s?: DocItem["source"]) => Promise<void>;
	addBytes: (
		n: string,
		b: Uint8Array,
		s?: DocItem["source"],
		ink?: { count: number; mode?: string; originalId?: string },
	) => void;
	/** Document the Ink saver page should open on (set by "Compare" on Print requests). */
	inkFocus: { docId: string; n: number } | null;
	openInkCompare: (docId: string) => void;
	applyPdfRevision: (
		doc: DocItem,
		revision: PdfRevision,
		id: string,
		revisions: PdfUndoPoint[],
		job?: Job,
	) => Promise<void>;
	removePendingDoc: (docId: string) => void;
	focusRequestOnHome: (jobId: string) => void;
	updateRequestStatus: (
		job: Job,
		status: "received" | "ready" | "collected" | "cancelled",
	) => Promise<void>;
	cancelPrintRequest: (jobId: string) => Promise<void>;
	downloadCopy: (dataUrl: string, name: string) => Promise<void>;
	openPdfTools: (jobId: string) => void;
	openPrintSettings: (jobId: string) => void;
	printing: boolean;
	printers: PrinterInfo[];
	refreshPrinters: () => Promise<PrinterInfo[]>;
	printRuntime: PrintRuntime;
	jobPrintState: JobPrintState;
	setPrinterRule: (name: string, patch: Partial<PrinterRule>) => void;
	editingPdf: boolean;
	setEditingPdf: (editing: boolean) => void;
	onSignOut: () => void;
	/** True while the local "Try offline demo" session (test-mode@local) is active. */
	isOfflineDemo: boolean;
	/** Clears the demo session and opens the Sign-In screen. */
	exitOfflineDemo: () => void;
	flash: (m: string, action?: ToastAction) => void;
	fail: (e: unknown) => void;
	setPage: (p: Page) => void;
	email: string;
	activeWorker: ActiveWorker | null;
	stationLabel: string;
	hubConnState: HubConnectionState;
	hubConnLabel: string;
	activeHub: ActiveHub | null;
	staffBaseUrl: string;
	onEnsureHubRunning: (force?: boolean) => Promise<void>;
	onTestHubConnect: (url: string, token: string) => Promise<void>;
	khataAccounts: KhataAccount[];
	khataEntries: KhataEntry[];
	restoreKhata: (accounts: KhataAccount[], entries: KhataEntry[]) => void;
	addKhataAccount: (input: { name: string; phone?: string; notes?: string }) => KhataAccount;
	updateKhataAccountPhone: (accountId: string, phone: string) => void;
	addKhataCharge: (input: { accountId: string; amount: number; reference?: string; note?: string }) => void;
	recordKhataPayment: (input: { accountId: string; amount: number; method: "cash" | "upi"; note?: string }) => void;
	chargeJobToKhata: (job: Job, account: KhataAccount, amount?: number) => void;
	removeKhataChargeForJob: (jobId: string) => void;
};
function Head({
	title,
	sub,
	actions,
	children,
	wide,
}: {
	title: string;
	sub: string;
	actions?: ReactNode;
	children?: ReactNode;
	wide?: boolean;
}) {
	return (
		<PageWrap title={title} sub={sub} actions={actions} fullWidth={wide}>
			{children}
		</PageWrap>
	);
}
const Toggle = ({
	on,
	onChange,
	label,
}: {
	on: boolean;
	onChange: (v: boolean) => void;
	label: string;
}) => (
	<label className="switch" aria-label={label}>
		<input
			type="checkbox"
			checked={on}
			onChange={(e) => onChange(e.target.checked)}
		/>
		<span />
	</label>
);
const SettingToggle = ({
	title,
	hint,
	on,
	onChange,
	label,
}: {
	title: string;
	hint?: string;
	on: boolean;
	onChange: (v: boolean) => void;
	label: string;
}) => (
	<div className="setting-toggle">
		<div className="setting-toggle-text">
			<span className="setting-toggle-title">{title}</span>
			{hint && <p className="small muted setting-toggle-hint">{hint}</p>}
		</div>
		<Toggle label={label} on={on} onChange={onChange} />
	</div>
);

function PencilIcon() {
	return (
		<svg
			className="settings-pencil"
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			aria-hidden
		>
			<path
				d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function GearIcon() {
	return (
		<svg
			className="settings-pencil"
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			aria-hidden
		>
			<path
				d="M12 15a3 3 0 100-6 3 3 0 000 6z"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<path
				d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

/** Add-ons from the customer page (re-priced by the shop's own PC); older uploads used options.requestedServices. */
function requestedServicesFromUpload(item: CustomerUpload): RequestedService[] {
	const fromAddons = Array.isArray(item.addons) ? item.addons : [];
	const legacy = Array.isArray(item.options?.requestedServices)
		? (item.options.requestedServices as {
				id?: string;
				name?: string;
				price?: number;
				unit?: string;
			}[])
		: [];
	const out: RequestedService[] = [];
	for (const a of fromAddons) {
		const name = String(a.label || a.name || "").trim();
		if (!name) continue;
		out.push({
			id: a.variant ? `${a.id}:${a.variant}` : String(a.id ?? name),
			name,
			price: Number(a.price ?? 0) || 0,
			unit: a.unit ? String(a.unit) : undefined,
		});
	}
	if (!out.length) {
		for (const s of legacy) {
			if (!s || typeof s.name !== "string" || !s.name.trim()) continue;
			out.push({
				id: String(s.id ?? s.name),
				name: String(s.name).trim(),
				price: Number(s.price ?? 0) || 0,
				unit: s.unit ? String(s.unit) : undefined,
			});
		}
	}
	return out;
}

/** What the customer page may show. Shop mode OFF means no services and no shop rates, always. */
function customerLiveConfig(s: Settings): QrLiveConfig {
	const on = Boolean(s.shopMode);
	return {
		shopName: s.shopName,
		qrTagline: s.qrTagline,
		shopLogoDataUrl: s.shopLogoDataUrl,
		shopPhone: s.phone,
		qrBgPreset: s.qrStandeeBgPreset || "lavender",
		qrBgColor: s.qrStandeeBgColor || "#eeedff",
		qrBgImageDataUrl: s.qrStandeeBgImageDataUrl || "",
		pricingEnabled: on && Boolean(s.pricingEnabled),
		bwRate: s.bwRate,
		colourRate: s.colourRate,
		minimumOrder: s.minimumOrder,
		bwDuplexRate: s.bwDuplexRate,
		colourDuplexRate: s.colourDuplexRate,
		shopMode: on,
		autoDeletePolicy: s.autoDeletePolicy ?? "off",
		shopLanguage: s.language ?? getCurrentLang(),
		queueDisplay: { ...normalizeQueueDisplay(s.queueDisplay), appDark: Boolean(s.darkMode) },
		featuredServiceCount: s.featuredServiceCount === 4 ? 4 : 2,
		services: on
			? (s.services ?? []).filter((svc) => svc.enabled).map(shopServicePayload)
			: [],
	};
}

function customerServerArgs(s: Settings) {
	const live = customerLiveConfig(s);
	return {
		port: s.serverPort,
		token: receiveSlugForSettings(s),
		shopName: s.shopName,
		qrTagline: s.qrTagline,
		shopLogoDataUrl: s.shopLogoDataUrl,
		shopPhone: s.phone,
		qrBgPreset: s.qrStandeeBgPreset || "lavender",
		qrBgColor: s.qrStandeeBgColor || "#eeedff",
		qrBgImageDataUrl: s.qrStandeeBgImageDataUrl || "",
		pricingEnabled: live.pricingEnabled,
		bwRate: s.bwRate,
		colourRate: s.colourRate,
		minimumOrder: s.minimumOrder,
		bwDuplexRate: s.bwDuplexRate,
		colourDuplexRate: s.colourDuplexRate,
		publicHostname: s.publicHostname?.trim() || "",
		tunnelToken: s.tunnelToken?.trim() || "",
		shopMode: live.shopMode,
		autoDeletePolicy: live.autoDeletePolicy,
		featuredServiceCount: live.featuredServiceCount,
		services: live.services,
		staffKey: s.staffKey?.trim() || undefined,
	};
}

function SettingsCardHead({
	title,
	editing,
	onEdit,
	onSave,
	onCancel,
}: {
	title: string;
	editing: boolean;
	onEdit: () => void;
	onSave: () => void;
	onCancel: () => void;
}) {
	return (
		<div className="settings-card-head">
			<h2 className="card-title">{title}</h2>
			{editing ? (
				<div className="settings-card-actions">
					<button
						type="button"
						className="btn small secondary"
						onClick={onCancel}
					>
						Cancel
					</button>
					<button type="button" className="btn small" onClick={onSave}>
						Done
					</button>
				</div>
			) : (
				<button
					type="button"
					className="settings-card-edit"
					aria-label={`Edit ${title}`}
					onClick={onEdit}
				>
					<PencilIcon />
				</button>
			)}
		</div>
	);
}

function SettingsRow({
	label,
	value,
	editing,
	draft,
	onDraft,
	type = "text",
	placeholder,
	secret,
}: {
	label: string;
	value: string | number;
	editing: boolean;
	draft: string;
	onDraft: (v: string) => void;
	type?: "text" | "number" | "password";
	placeholder?: string;
	secret?: boolean;
}) {
	const emptyPh = placeholder ?? (type === "number" ? "0" : "Not set");
	const strVal = String(value ?? "");
	const isEmpty = type === "number" ? false : strVal.trim() === "";
	const display = isEmpty ? emptyPh : secret ? "••••••••" : strVal;
	const fieldId = useId();
	return (
		<div className="settings-field">
			{editing ? (
				<label htmlFor={fieldId}>{label}</label>
			) : (
				<span className="settings-label">{label}</span>
			)}
			{editing ? (
				<input
					id={fieldId}
					className="settings-input ui-input"
					type={type}
					value={draft}
					placeholder={placeholder ?? (type === "number" ? "0" : undefined)}
					min={type === "number" ? 0 : undefined}
					autoComplete={type === "password" ? "off" : undefined}
					onChange={(e) => onDraft(e.target.value)}
				/>
			) : (
				<div className="settings-value-row">
					<span
						className={"settings-value" + (isEmpty ? " is-placeholder" : "")}
					>
						{display}
					</span>
				</div>
			)}
		</div>
	);
}
type WorkspaceDraft = {
	deviceName: string;
	shopName: string;
	qrTagline: string;
	ownerName: string;
	phone: string;
	address: string;
	retentionDays: string;
	maxUploadMb: string;
};
const workspaceDraftFrom = (s: Settings): WorkspaceDraft => ({
	deviceName: s.deviceName,
	shopName: s.shopName,
	qrTagline: s.qrTagline,
	ownerName: s.ownerName,
	phone: s.phone,
	address: s.address,
	retentionDays: String(s.retentionDays),
	maxUploadMb: String(s.maxUploadMb ?? 100),
});

const LS_REMEMBER = "pb.rememberEmail";

function Auth({
	onDone,
	onAdmin,
	patch,
	initialNotice = "",
}: {
	onDone: (email: string) => void;
	onAdmin: () => void;
	patch: (p: Partial<Settings>) => void;
	initialNotice?: string;
}) {
	const [mode, setMode] = useState<"in" | "up" | "forgot" | "reset" | "pair">("in");
	const [email, setEmail] = useState(
		() => localStorage.getItem(LS_REMEMBER) ?? "",
	);
	const [pw, setPw] = useState("");
	const [shop, setShop] = useState("");
	const [refCode, setRefCode] = useState("");
	const [resetCode, setResetCode] = useState("");
	const [pairCode, setPairCode] = useState("");
	const [computerName, setComputerName] = useState("Shop Counter PC");
	const [notice, setNotice] = useState(initialNotice);
	const [showPw, setShowPw] = useState(false);
	const authId = useId();
	const [remember, setRemember] = useState(
		() => localStorage.getItem(LS_REMEMBER) !== null,
	);
	const [busy, setBusy] = useState(false);
	const [err, setErr] = useState("");
	const [apiOk, setApiOk] = useState<boolean | null>(null);

	useEffect(() => {
		if (!apiConfigured) return;
		void pingApi().then((r) => setApiOk(r.ok));
	}, []);

	const run = async (fn: () => Promise<void>) => {
		setBusy(true);
		setErr("");
		try {
			await fn();
			if (remember) localStorage.setItem(LS_REMEMBER, email);
			else localStorage.removeItem(LS_REMEMBER);
		} catch (e) {
			setErr(e instanceof Error ? e.message : String(e));
			const again = await pingApi();
			setApiOk(again.ok);
		} finally {
			setBusy(false);
		}
	};

	const { t } = useI18n();
	const title =
		mode === "in"
			? t("auth.welcomeBack")
			: mode === "up"
				? t("auth.getStarted")
				: mode === "forgot"
					? "Reset your password"
					: mode === "reset"
						? "Enter reset code"
						: "Pair this computer";
	const subtitle =
		mode === "in"
			? t("auth.signInSubtitle")
			: mode === "up"
				? t("auth.createSubtitle")
				: mode === "forgot"
					? "Enter your account email to receive a single-use reset code."
					: mode === "reset"
						? "Paste your reset code and choose a new password."
						: "Enter the pairing code generated on another signed-in PrintHub PC.";

	return (
		<div className="auth-screen" style={{ position: "relative" }}>
			<div className="auth-lang-bar">
				<LanguagePicker variant="compact" onChange={(code) => patch({ language: code })} />
			</div>
			<section className="auth-panel">
				<div className="auth-panel-inner">
					<div className="auth-logo">
						<span className="brand-icon auth-brand-icon" aria-hidden>
							<BrandMark />
						</span>
						<span className="auth-brand-text">PrintHub</span>
					</div>
					<h1 className="auth-title">{title}</h1>
					<p className="auth-subtitle">{subtitle}</p>

					{!apiConfigured && import.meta.env.DEV && (
						<p className="notice auth-notice">
							Add <code>apps/desktop/.env</code> with <code>VITE_API_URL</code>{" "}
							and restart <code>npm run dev</code>.
						</p>
					)}
					{apiConfigured && apiOk === false && (
						<p className="error auth-error" role="alert">
							Cannot reach server at {apiDisplayUrl}. Check network or use
							Try offline demo below.
						</p>
					)}
					{notice && (
						<p className="notice auth-notice" role="status">
							{notice}
						</p>
					)}
					{err && (
						<p className="error auth-error" role="alert">
							{err}
						</p>
					)}

					{mode === "in" && (
						<button
							type="button"
							className="btn google-btn block"
							disabled={busy || !apiConfigured}
							onClick={() =>
								setErr(
									"Google sign-in is enabled when VITE_GOOGLE_CLIENT_ID is set on the API. Use email sign-in for now.",
								)
							}
						>
							<GoogleGlyph />
							{t("auth.continueGoogle")}
						</button>
					)}

					{mode === "in" && (
						<p className="auth-divider">
							<span>{t("auth.orEmail")}</span>
						</p>
					)}

					<form
						className="auth-form"
						onSubmit={(e) => {
							e.preventDefault();
							if (!apiConfigured || busy) return;
							setNotice("");
							void run(async () => {
								if (mode === "in") {
									const r = await apiSignIn(email, pw);
									if (r.role === "admin") onAdmin();
									else onDone(r.profile.identities[0]?.email ?? email);
								} else if (mode === "up") {
									const u = await apiRegister(email, pw, shop, refCode);
									patch({ shopName: shop || u.shop_name });
									onDone(u.identities[0]?.email ?? email);
								} else if (mode === "forgot") {
									const r = await forgotPassword(email);
									setNotice(r.message);
									if (r.dev_reset_token) setResetCode(r.dev_reset_token);
									setMode("reset");
								} else if (mode === "reset") {
									const r = await resetPassword(resetCode, pw);
									setNotice(r.message);
									setResetCode("");
									setPw("");
									setMode("in");
								} else if (mode === "pair") {
									const u = await pairThisDevice(
										pairCode.trim(),
										computerName.trim() || "Shop PC",
										navigator.platform,
									);
									if (u.shop_name) patch({ shopName: u.shop_name });
									onDone(u.identities[0]?.email ?? "");
								}
							});
						}}
					>
						{mode === "up" && (
							<>
								<div className="field">
									<label htmlFor={`${authId}-shop`}>{t("auth.shopName")}</label>
									<input
										id={`${authId}-shop`}
										value={shop}
										onChange={(e) => setShop(e.target.value)}
										placeholder="e.g. Sri Sai Xerox"
										required
									/>
								</div>
								<div className="field">
									<label htmlFor={`${authId}-ref`}>{t("referral.codeOptional")}</label>
									<input
										id={`${authId}-ref`}
										value={refCode}
										onChange={(e) => setRefCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 24))}
										placeholder="PHXXXXXX"
									/>
								</div>
							</>
						)}
						{(mode === "in" || mode === "up" || mode === "forgot") && (
							<div className="field">
								<label htmlFor={`${authId}-email`}>{t("auth.email")}</label>
								<input
									id={`${authId}-email`}
									type="email"
									required
									value={email}
									onChange={(e) => setEmail(e.target.value)}
									placeholder="you@example.com"
									autoComplete="email"
								/>
							</div>
						)}
						{mode === "reset" && (
							<div className="field">
								<label htmlFor={`${authId}-reset-code`}>Reset code</label>
								<input
									id={`${authId}-reset-code`}
									required
									value={resetCode}
									onChange={(e) => setResetCode(e.target.value)}
									placeholder="Paste reset code"
									autoComplete="one-time-code"
								/>
							</div>
						)}
						{mode === "pair" && (
							<>
								<div className="field">
									<label htmlFor={`${authId}-pair-code`}>Pairing code</label>
									<input
										id={`${authId}-pair-code`}
										required
										value={pairCode}
										onChange={(e) => setPairCode(e.target.value)}
										placeholder="Paste code from signed-in PC"
									/>
								</div>
								<div className="field">
									<label htmlFor={`${authId}-pc-name`}>This computer name</label>
									<input
										id={`${authId}-pc-name`}
										required
										value={computerName}
										onChange={(e) => setComputerName(e.target.value)}
										placeholder="e.g. Counter PC 2"
									/>
								</div>
							</>
						)}
						{(mode === "in" || mode === "up" || mode === "reset") && (
							<div className="field">
								<label htmlFor={`${authId}-password`}>
									{mode === "reset" ? "New password" : t("auth.password")}
								</label>
								<div className="pw-wrap">
									<input
										id={`${authId}-password`}
										type={showPw ? "text" : "password"}
										required
										minLength={8}
										maxLength={128}
										value={pw}
										onChange={(e) => setPw(e.target.value)}
										autoComplete={
											mode === "in" ? "current-password" : "new-password"
										}
										placeholder="••••••••"
									/>
									<button
										type="button"
										className="pw-toggle"
										aria-label={showPw ? "Hide password" : "Show password"}
										onClick={() => setShowPw((v) => !v)}
									>
										<EyeGlyph open={showPw} />
									</button>
								</div>
							</div>
						)}
						{mode === "in" && (
							<div className="auth-row spread">
								<label className="check-row">
									<input
										type="checkbox"
										checked={remember}
										onChange={(e) => setRemember(e.target.checked)}
									/>{" "}
									{t("auth.rememberEmail")}
								</label>
								<button
									type="button"
									className="linkish subtle"
									onClick={() => {
										setErr("");
										setNotice("");
										setMode("forgot");
									}}
								>
									{t("auth.forgotPassword")}
								</button>
							</div>
						)}
						<button
							className="btn block auth-submit"
							type="submit"
							disabled={busy || !apiConfigured}
						>
							{busy
								? t("common.loading")
								: mode === "in"
									? t("auth.signIn")
									: mode === "up"
										? t("auth.createAccount")
										: mode === "forgot"
											? "Send reset code"
											: mode === "reset"
												? "Update password"
												: "Pair this computer"}
						</button>
					</form>

					<p className="auth-switch">
						{mode === "in" ? (
							<>
								New to PrintHub?{" "}
								<button
									type="button"
									className="linkish"
									onClick={() => {
										setMode("up");
										setErr("");
										setNotice("");
									}}
								>
									{t("auth.createAccount")}
								</button>
								{" · "}
								<button
									type="button"
									className="linkish"
									onClick={() => {
										setMode("pair");
										setErr("");
										setNotice("");
									}}
								>
									{t("auth.pairWithCode")}
								</button>
							</>
						) : (
							<>
								{mode === "forgot" && (
									<>
										<button
											type="button"
											className="linkish"
											onClick={() => {
												setMode("reset");
												setErr("");
											}}
										>
											Have a reset code?
										</button>
										{" · "}
									</>
								)}
								<button
									type="button"
									className="linkish"
									onClick={() => {
										setMode("in");
										setErr("");
										setNotice("");
									}}
								>
									Back to sign in
								</button>
							</>
						)}
					</p>

					<div className="auth-offline-block">
						<button
							type="button"
							className="btn outline block auth-offline-btn"
							onClick={() => onDone("test-mode@local")}
						>
							<OfflineGlyph /> {t("auth.tryOfflineDemo")}
						</button>
						<p className="small muted">
							{t("auth.demoNote")}
						</p>
					</div>

					<p className="auth-trust">
						<ShieldGlyph /> {t("auth.stayOnDevice")}
					</p>
				</div>
			</section>

			<aside className="auth-hero">
				<AuthFlowScene />
				<h2 className="auth-hero-title">{t("auth.heroTitle")}</h2>
				<p className="auth-hero-text">
					{t("auth.heroDesc")}
				</p>
				<ol className="flow-steps" aria-hidden>
					<li className="flow-step flow-step-1"><b>1</b> {t("auth.stepScan")}</li>
					<li className="flow-step-sep">→</li>
					<li className="flow-step flow-step-2"><b>2</b> {t("auth.stepReceive")}</li>
					<li className="flow-step-sep">→</li>
					<li className="flow-step flow-step-3"><b>3</b> {t("auth.stepPrint")}</li>
				</ol>
			</aside>
		</div>
	);
}

function AuthFlowScene() {
	const qrCells: [number, number][] = [
		[3, 0], [4, 1], [3, 2], [0, 3], [2, 3], [4, 3], [6, 3],
		[1, 4], [3, 4], [5, 4], [0, 5], [2, 5], [4, 5], [6, 5],
		[3, 6], [5, 6], [4, 7], [6, 7],
	];
	return (
		<div className="auth-hero-scene flow-scene" aria-hidden>
			<svg className="flow-links" viewBox="0 0 520 300" fill="none">
				<path className="flow-link flow-link-a" d="M104 118 C 140 62, 176 62, 206 104" />
				<path className="flow-link flow-link-b" d="M318 104 C 348 62, 384 62, 414 112" />
				<circle className="flow-dot flow-dot-a1" r="3.5" />
				<circle className="flow-dot flow-dot-a2" r="3.5" />
				<circle className="flow-dot flow-dot-b1" r="3.5" />
				<circle className="flow-dot flow-dot-b2" r="3.5" />
			</svg>

			{/* 1. Phone scans the shop QR */}
			<div className="flow-phone">
				<div className="flow-phone-screen">
					<span className="flow-phone-notch" />
					<div className="flow-qr">
						<svg viewBox="0 0 29 29" shapeRendering="crispEdges">
							<rect width="29" height="29" fill="#fff" />
							{[[1, 1], [21, 1], [1, 21]].map(([x, y]) => (
								<g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
									<rect width="7" height="7" fill="#1e1b4b" />
									<rect x="1" y="1" width="5" height="5" fill="#fff" />
									<rect x="2" y="2" width="3" height="3" fill="#1e1b4b" />
								</g>
							))}
							{qrCells.map(([x, y]) => (
								<rect key={`${x}-${y}`} x={10 + x * 1.0} y={10 + y * 1.0} width="1" height="1" fill="#1e1b4b" />
							))}
							{[[10, 1], [12, 2], [14, 1], [16, 3], [18, 2], [11, 4], [15, 5], [18, 6], [10, 7], [13, 7], [17, 7],
								[1, 10], [3, 11], [5, 10], [7, 12], [2, 13], [6, 14], [1, 16], [4, 17], [7, 16], [3, 18],
								[20, 10], [22, 11], [25, 10], [27, 12], [21, 13], [24, 14], [26, 15], [20, 16], [23, 17], [27, 17],
								[10, 20], [12, 21], [14, 20], [11, 23], [15, 22], [13, 25], [16, 26], [10, 27], [17, 24],
								[20, 20], [22, 22], [25, 21], [27, 23], [21, 25], [24, 26], [26, 27], [23, 24]].map(([x, y]) => (
								<rect key={`o${x}-${y}`} x={x} y={y} width="1" height="1" fill="#1e1b4b" />
							))}
						</svg>
						<span className="flow-laser" />
						<span className="flow-ripple" />
					</div>
					<span className="flow-phone-label">PrintHub</span>
				</div>
			</div>
			<span className="flow-caption flow-caption-phone">Scan QR</span>

			{/* PDF badge travelling from phone to laptop */}
			<div className="flow-pdf">
				<svg viewBox="0 0 16 16" width="11" height="11">
					<path d="M4 1.5h5.2L12.5 5v9.5H4z" fill="#fff" stroke="#dc2626" strokeWidth="1.2" strokeLinejoin="round" />
					<path d="M9 1.8V5h3.2" fill="none" stroke="#dc2626" strokeWidth="1.2" strokeLinejoin="round" />
				</svg>
				<span>PDF</span>
			</div>

			{/* 2. PrintHub Desk laptop receives the file */}
			<div className="flow-laptop">
				<div className="flow-laptop-lid">
					<div className="flow-laptop-screen">
						<div className="flow-laptop-bar">
							<i /><i /><i />
							<span>PrintHub Desk</span>
						</div>
						<div className="flow-row flow-row-idle">
							<span className="flow-row-ico" />
							<span className="flow-row-lines"><i /><i /></span>
							<span className="flow-row-done">✓</span>
						</div>
						<div className="flow-row flow-row-active">
							<span className="flow-row-ico pdf" />
							<span className="flow-row-text">
								<span className="flow-row-name">notes.pdf</span>
								<span className="flow-row-status">Printing</span>
								<span className="flow-progress"><i /></span>
							</span>
						</div>
					</div>
				</div>
				<div className="flow-laptop-base" />
			</div>

			{/* 3. Printer prints and slides out the page */}
			<div className="flow-printer">
				<div className="flow-printer-top" />
				<div className="flow-sheet-clip">
					<div className="flow-sheet">
						<i className="t" />
						<i />
						<i />
						<i className="s" />
						<i />
						<i className="s" />
						<span className="flow-printed">✓ Printed</span>
					</div>
				</div>
				<div className="flow-printer-body">
					<span className="flow-printer-panel" />
					<span className="flow-led" />
					<span className="flow-slot" />
				</div>
			</div>
			<span className="flow-caption flow-caption-printer">{translate("auth.printer")}</span>
		</div>
	);
}

function GoogleGlyph() {
	return (
		<svg
			className="auth-svg-icon"
			width="20"
			height="20"
			viewBox="0 0 48 48"
			aria-hidden
		>
			<path
				fill="#FFC107"
				d="M43.6 20.5H42V20H24v8h11.3C33.9 33.7 29.4 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.3 0 6.3 1.2 8.6 3.2l5.7-5.7C34.5 6.1 29.5 4 24 4 12.95 4 4 12.95 4 24s8.95 20 20 20 20-8.95 20-20c0-1.3-.1-2.7-.4-3.5z"
			/>
			<path
				fill="#FF3D00"
				d="M6.3 14.7l6.6 4.8C14.5 16.2 18.9 13 24 13c3.3 0 6.3 1.2 8.6 3.2l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
			/>
			<path
				fill="#4CAF50"
				d="M24 44c5.3 0 10.2-2 13.9-5.3l-6.4-5.4C29.4 35.3 26.8 36 24 36c-5.4 0-9.9-3.5-11.5-8.3l-6.6 5.1C9.6 39.7 16.3 44 24 44z"
			/>
			<path
				fill="#1976D2"
				d="M43.6 20.5H42V20H24v8h11.3c-1 3-3.6 5.6-6.7 7.3l6.4 5.4c3.8-3.5 6-8.7 6-14.7 0-1.3-.1-2.7-.4-3.5z"
			/>
		</svg>
	);
}
function EyeGlyph({ open }: { open: boolean }) {
	if (open) {
		return (
			<svg
				className="auth-svg-icon pw-eye"
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.75"
				aria-hidden
			>
				<path
					d="M3 3l18 18M10.58 10.58A2 2 0 0012 15a2 2 0 002.42-2.42M9.88 5.1A10.5 10.5 0 0112 5c7 0 10 7 10 7a18.6 18.6 0 01-4.35 5.2M6.7 6.7A18.5 18.5 0 002 12s3 7 10 7a9.8 9.8 0 004.11-.87"
					strokeLinecap="round"
				/>
			</svg>
		);
	}
	return (
		<svg
			className="auth-svg-icon pw-eye"
			width="20"
			height="20"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			aria-hidden
		>
			<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
			<circle cx="12" cy="12" r="2.5" />
		</svg>
	);
}
function OfflineGlyph() {
	return (
		<svg
			className="auth-svg-icon"
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			aria-hidden
		>
			<path
				d="M12 3v12M8 11l4 4 4-4M5 21h14"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}
function ShieldGlyph() {
	return (
		<svg
			className="auth-svg-icon auth-shield"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			aria-hidden
		>
			<path d="M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6l8-3z" />
			<path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
		</svg>
	);
}
function ShopSetup({
	settings,
	patch,
}: {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
}) {
	const [f, setF] = useState({
		shopName: "",
		ownerName: "",
		phone: "",
		address: "",
		deviceName: "Office PC",
		shopMode: false,
	});
	const { t } = useI18n();
	const setupId = useId();
	return (
		<div className="authwrap">
			<div className="card authcard">
				<h1>{t("setup.welcome")}</h1>
				<p className="muted">
					{t("setup.desc")}
				</p>
				<div className="field">
					<label htmlFor={`${setupId}-device`}>{t("setup.pcName")}</label>
					<input
						id={`${setupId}-device`}
						value={f.deviceName}
						onChange={(e) => setF({ ...f, deviceName: e.target.value })}
						placeholder="Office PC"
					/>
				</div>
				<div className="field">
					<label htmlFor={`${setupId}-shop`}>{t("setup.shopName")}</label>
					<input
						id={`${setupId}-shop`}
						value={f.shopName}
						onChange={(e) => setF({ ...f, shopName: e.target.value })}
						placeholder={t("setup.shopPlaceholder")}
					/>
				</div>
				{(["ownerName", "phone"] as const).map((k) => (
					<div className="field" key={k}>
						<label htmlFor={`${setupId}-${k}`}>
							{
								{
									ownerName: t("setup.yourName"),
									phone: t("setup.mobile"),
								}[k]
							}
						</label>
						<input
							id={`${setupId}-${k}`}
							value={f[k]}
							onChange={(e) => setF({ ...f, [k]: e.target.value })}
						/>
					</div>
				))}
				<label
					className="row"
					style={{ fontWeight: 500, color: "var(--text)", marginBottom: 14 }}
				>
					<input
						type="checkbox"
						style={{ width: "auto", minHeight: 0 }}
						checked={f.shopMode}
						onChange={(e) => setF({ ...f, shopMode: e.target.checked })}
					/>
					{t("setup.shopMode")}
				</label>
				<button
					type="button"
					className="btn block"
					disabled={!f.shopName.trim()}
					onClick={() =>
						patch(ensurePersistedReceiveSlug({ ...settings, ...f }))
					}
				>
					{t("setup.continue")}
				</button>
			</div>
		</div>
	);
}

function asServerStatus(b: ServerStatus): ServerStatus {
	return {
		running: b.running,
		address: b.address || "",
		url: b.url || "",
		port: b.port || 0,
		inbox: b.inbox || "",
		tunnelRunning: Boolean(b.tunnelRunning),
		mode: b.mode || "cloud",
		slug: b.slug,
		maxUploadBytes: b.maxUploadBytes,
		staffUrl: b.staffUrl,
		staffKey: b.staffKey,
		status: b.status,
		lastError: b.lastError,
		reconnectAttempt: b.reconnectAttempt,
		warning: b.warning,
	};
}

/** Arguments for the VPS Cloud Bridge customer QR (`<API_URL>/b/{slug}`), incl. full customer-page config. */
function cloudBridgeArgs(settings: Settings) {
	const maxMb = Math.max(1, Math.min(500, Number(settings.maxUploadMb) || 100));
	const upiId = settings.upiId?.trim() || "";
	const merchantQrDataUrl = settings.upiQrImage || "";
	const branding = {
		qrTagline: settings.qrTagline,
		shopLogoDataUrl: settings.shopLogoDataUrl,
		pricingEnabled: settings.pricingEnabled,
		pricing: {
			bwRate: settings.bwRate,
			colourRate: settings.colourRate,
			minimumOrder: settings.minimumOrder,
			bwDuplexRate: settings.bwDuplexRate,
			colourDuplexRate: settings.colourDuplexRate,
		},
		upiPayEnabled: Boolean(settings.upiCollectEnabled) && Boolean(upiId || merchantQrDataUrl),
		upiId,
		merchantQrDataUrl,
		shopMode: Boolean(settings.shopMode),
		autoDeletePolicy: settings.autoDeletePolicy ?? "off",
		shopLanguage: settings.language ?? getCurrentLang(),
		featuredServiceCount: settings.featuredServiceCount === 4 ? 4 : 2,
		services: settings.shopMode
			? (settings.services ?? []).filter((svc) => svc.enabled).map(shopServicePayload)
			: [],
	};
	return {
		apiBaseUrl: apiOrigin(),
		accessToken: accessToken() ?? "",
		shopName: settings.shopName.trim() || "PrintHub Shop",
		maxUploadBytes: maxMb * 1048576,
		customerSlug: receiveSlugForSettings(settings),
		brandingJson: JSON.stringify(branding),
	};
}

function useCustomerQr(c: Ctx) {
	const s = c.settings;
	const [srv, setSrv] = useState<ServerStatus | null>(null);
	const [qr, setQr] = useState("");
	useEffect(() => {
		if (!inTauri) return;
		let inFlight = false;
		const read = () => {
			if (document.hidden || inFlight) return;
			inFlight = true;
			void (async () => {
				try {
					const cloud = asServerStatus(await cloudBridgeStatus());
					// Customer QR = VPS Cloud Bridge only. The local :8791 server only serves /staff and
					// /hub/v1/* and its LAN /s/ URL must never be shown as the customer QR.
					const next =
						cloud.mode === "cloud" || cloud.running
							? cloud
							: { ...cloud, running: false, url: "" };
					setSrv((prev) => {
						if (
							prev &&
							prev.running === next.running &&
							prev.url === next.url &&
							prev.status === next.status &&
							prev.mode === next.mode &&
							prev.slug === next.slug &&
							prev.lastError === next.lastError &&
							prev.reconnectAttempt === next.reconnectAttempt &&
							prev.warning === next.warning
						) {
							return prev;
						}
						return next;
					});
				} catch {
					/* ignore */
				} finally {
					inFlight = false;
				}
			})();
		};
		const onVis = () => {
			if (!document.hidden) read();
		};
		read();
		const timer = setInterval(read, 2000);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, []);
	useEffect(() => {
		if (c.isOfflineDemo) {
			setQr("");
			return;
		}
		if (srv?.url)
			QRCode.toDataURL(srv.url, { width: 240, margin: 1 })
				.then(setQr)
				.catch(() => {});
	}, [srv?.url, c.isOfflineDemo]);

	async function startReceiving(settings: Settings) {
		if (settings.shopRole === "station") {
			throw new Error("Customer QR runs on your Main Hub PC. Station PCs share its queue automatically.");
		}
		// Customer uploads always go through the PrintHub VPS Cloud Bridge (<API_URL>/b/{slug}).
		// No local Wi-Fi customer server is ever started.
		if (!apiConfigured) {
			throw new Error("PrintHub VPS is not configured (VITE_API_URL). Set it to show your customer QR.");
		}
		if (!accessToken() || c.isOfflineDemo) {
			throw new Error("Sign in to connect your PrintHub VPS customer QR.");
		}
		const next = asServerStatus(await startCloudBridge(cloudBridgeArgs(settings)));
		const slug = normalizeReceiveSlug(next.slug);
		if (slug && slug !== c.settings.serverToken) {
			c.patch({ serverToken: slug });
		}
		return next;
	}

	async function stopReceiving(_current: ServerStatus | null) {
		// Only the Cloud Bridge is the customer channel; the local :8791 hub/staff server keeps running.
		return asServerStatus(await stopCloudBridge());
	}

	async function toggle() {
		if (!inTauri) {
			c.flash("Install the desktop app to turn on customer QR uploads.");
			return;
		}
		try {
			if (srv?.running) {
				setSrv(await stopReceiving(srv));
				c.patch({ receivingEnabled: false });
			} else {
				const next = await startReceiving(s);
				setSrv(next);
				const slug = normalizeReceiveSlug(next.slug);
				c.patch({
					receivingEnabled: true,
					...(next.staffKey ? { staffKey: next.staffKey } : {}),
					...(slug && slug !== s.serverToken ? { serverToken: slug } : {}),
				});
				c.flash(
					next.warning
						? next.warning
						: `Customer QR ready — ${next.slug ? `/b/${next.slug}` : "PrintHub VPS"} · files stay on this PC`,
				);
			}
		} catch (e) {
			c.fail(e);
		}
	}
	async function saveBranding(draft: QrBrandDraft) {
		c.patch(draft);
		if (!srv?.running) {
			c.flash("Saved. Start receiving to show the updated QR.");
			return;
		}
		try {
			setSrv(await startReceiving({ ...s, ...draft }));
			c.flash("Customer page updated.");
		} catch (e) {
			c.fail(
				`Branding saved here, but the customer page could not be updated: ${e instanceof Error ? e.message : e}`,
			);
		}
	}
	function copyUrl() {
		if (!srv?.url) return;
		void navigator.clipboard
			?.writeText(srv.url)
			.then(() => c.flash("Customer link copied."))
			.catch(() => c.flash(srv.url));
	}
	return { srv, qr, toggle, saveBranding, copyUrl };
}

function shopInitials(name: string) {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.map((w) => w[0])
			.join("")
			.slice(0, 2)
			.toUpperCase() || "PH"
	);
}

function BrandedQrStandee({
	settings,
	qr,
}: {
	settings: Settings;
	qr: string;
}) {
	const shop = settings.shopName.trim() || "Your print shop";
	const tagline =
		settings.qrTagline.trim() || "Scan to send your file for printing";
	const preset = settings.qrStandeeBgPreset || "lavender";
	return (
		<article
			id="qr-standee-print"
			className={`qr-standee ${standeeBgClass(preset)}`}
			style={standeeBgStyle(settings)}
			aria-label="Customer scan card"
		>
			<div className="qr-standee-brand">
				<span className="qr-standee-ph-mark" aria-hidden>
					<BrandMark />
				</span>
				<span className="qr-standee-ph-name">PrintHub</span>
			</div>
			<div className="qr-standee-shop">
				{settings.shopLogoDataUrl ? (
					<img
						className="qr-standee-logo"
						src={settings.shopLogoDataUrl}
						alt=""
					/>
				) : (
					<div className="qr-standee-logo-fallback" aria-hidden>
						{shopInitials(shop)}
					</div>
				)}
				<h3 className="qr-standee-shop-name">{shop}</h3>
			</div>
			<p className="qr-standee-tag">{tagline}</p>
			<div className="qr-standee-code-wrap">
				<img
					className="qr-standee-code"
					src={qr}
					alt="QR code to upload files"
					width={200}
					height={200}
				/>
			</div>
			{settings.phone.trim() && (
				<p className="qr-standee-phone">{settings.phone.trim()}</p>
			)}
			<p className="qr-standee-powered">
				Powered by <strong>PrintHub</strong> — free for print shops
			</p>
		</article>
	);
}

function printStandee() {
	const el = document.getElementById("qr-standee-print");
	if (!el) return;
	const w = window.open("", "_blank", "width=420,height=640");
	if (!w) return;
	w.document.write(`<!DOCTYPE html><html><head><title>Customer QR</title>
    <style>
      body{margin:0;padding:24px;font-family:system-ui,sans-serif}
      body{margin:0;padding:24px;font-family:Inter,system-ui,sans-serif}
      .qr-standee{max-width:360px;margin:0 auto;border:2px solid #dce3eb;border-radius:10px;padding:20px;text-align:center}
      .qr-standee-brand{display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:12px;color:#006fe6;font-weight:800;font-family:Outfit,Inter,sans-serif}
      .qr-standee-ph-mark{display:inline-grid;place-items:center;color:#006fe6}
      .qr-standee-ph-mark svg{width:20px;height:20px}
      .qr-standee-shop-name{margin:8px 0;font-size:1.25rem;font-family:Outfit,Inter,sans-serif}
      .qr-standee-logo,.qr-standee-logo-fallback{width:56px;height:56px;border-radius:10px;object-fit:cover;margin:0 auto}
      .qr-standee-logo-fallback{display:grid;place-items:center;background:#eaf4ff;color:#006fe6;font-weight:800}
      .qr-standee-code{width:200px;height:200px}
      .qr-standee-tag{font-size:15px;font-weight:600;margin:12px 0}
      .qr-standee-powered{font-size:11px;color:#526477;margin-top:12px}
    </style></head><body></body></html>`);
	w.document.body.append(w.document.importNode(el, true));
	w.document.title = `${el.querySelector("h3")?.textContent || "Customer"} — QR`;
	w.document.close();
	w.focus();
	w.print();
}

type QrBrandDraft = {
	shopName: string;
	qrTagline: string;
	shopLogoDataUrl: string;
	phone: string;
	qrStandeeBgPreset: string;
	qrStandeeBgColor: string;
	qrStandeeBgImageDataUrl: string;
};

function QrBrandingForm({
	c,
	onSave,
	onCancel,
	onOpenWorkspace,
}: {
	c: Ctx;
	onSave: (draft: QrBrandDraft) => void;
	onCancel: () => void;
	onOpenWorkspace?: () => void;
}) {
	const id = useId();
	const logoInput = useRef<HTMLInputElement>(null);
	const backgroundInput = useRef<HTMLInputElement>(null);
	const [draft, setDraft] = useState<QrBrandDraft>(() => ({
		shopName: c.settings.shopName,
		qrTagline: c.settings.qrTagline,
		shopLogoDataUrl: c.settings.shopLogoDataUrl,
		phone: c.settings.phone,
		qrStandeeBgPreset: c.settings.qrStandeeBgPreset || "lavender",
		qrStandeeBgColor: c.settings.qrStandeeBgColor || "#eeedff",
		qrStandeeBgImageDataUrl: c.settings.qrStandeeBgImageDataUrl || "",
	}));
	return (
		<form
			className="receive-customize"
			onSubmit={(e) => {
				e.preventDefault();
				const shopName = draft.shopName.trim();
				if (shopName)
					onSave({
						...draft,
						shopName,
						qrTagline: draft.qrTagline.trim(),
						phone: draft.phone.trim(),
					});
			}}
		>
			<h3 className="receive-customize-title">QR &amp; customer page</h3>
			<label className="receive-field-label" htmlFor={`${id}-name`}>
				Shop name
			</label>
			<input
				id={`${id}-name`}
				className="receive-field"
				value={draft.shopName}
				required
				onChange={(e) => setDraft({ ...draft, shopName: e.target.value })}
				placeholder="Your shop name"
			/>
			<label className="receive-field-label" htmlFor={`${id}-tagline`}>
				Tagline on QR card
			</label>
			<input
				id={`${id}-tagline`}
				className="receive-field"
				value={draft.qrTagline}
				onChange={(e) => setDraft({ ...draft, qrTagline: e.target.value })}
				placeholder="Scan to send your file for printing"
			/>
			<label className="receive-field-label" htmlFor={`${id}-phone`}>
				Phone (optional)
			</label>
			<input
				id={`${id}-phone`}
				className="receive-field"
				value={draft.phone}
				onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
				placeholder="Shown on QR card"
			/>
			<p className="receive-field-label">Logo</p>
			<div className="receive-logo-row">
				{draft.shopLogoDataUrl ? (
					<img
						className="receive-logo-preview"
						src={draft.shopLogoDataUrl}
						alt=""
						width={56}
						height={56}
					/>
				) : (
					<div className="receive-logo-preview fallback">
						{shopInitials(draft.shopName || "Shop")}
					</div>
				)}
				<div className="receive-logo-actions">
					<button
						type="button"
						className="btn small secondary"
						onClick={() => logoInput.current?.click()}
					>
						Upload logo
					</button>
					<input
						ref={logoInput}
						type="file"
						accept="image/*"
						hidden
						onChange={(e) => {
							const f = e.target.files?.[0];
							e.target.value = "";
							if (!f || f.size > 512 * 1024) {
								c.flash(f ? "Logo must be 512 KB or smaller." : "");
								return;
							}
							const r = new FileReader();
							r.onload = () =>
								setDraft((d) => ({ ...d, shopLogoDataUrl: String(r.result) }));
							r.readAsDataURL(f);
						}}
					/>
					{draft.shopLogoDataUrl && (
						<button
							type="button"
							className="btn small ghost"
							onClick={() => setDraft({ ...draft, shopLogoDataUrl: "" })}
						>
							Remove
						</button>
					)}
				</div>
			</div>
			<p className="receive-field-label">QR card background</p>
			<fieldset className="receive-bg-swatches" aria-label="Background presets">
				{QR_STANDEE_BG_PRESETS.map((p) => (
					<button
						key={p.id}
						type="button"
						className={
							"receive-bg-swatch" +
							(draft.qrStandeeBgPreset === p.id ? " on" : "")
						}
						style={{ background: p.swatch }}
						title={p.label}
						aria-label={p.label}
						aria-pressed={draft.qrStandeeBgPreset === p.id}
						onClick={() => setDraft({ ...draft, qrStandeeBgPreset: p.id })}
					/>
				))}
				<button
					type="button"
					className={
						"receive-bg-swatch receive-bg-swatch--chip" +
						(draft.qrStandeeBgPreset === "custom-color" ? " on" : "")
					}
					aria-label="Custom colour"
					title="Custom colour"
					aria-pressed={draft.qrStandeeBgPreset === "custom-color"}
					onClick={() =>
						setDraft({ ...draft, qrStandeeBgPreset: "custom-color" })
					}
				>
					◐
				</button>
			</fieldset>
			{draft.qrStandeeBgPreset === "custom-color" && (
				<div className="receive-color-row">
					<input
						type="color"
						className="receive-color-input"
						aria-label="QR card tint"
						value={draft.qrStandeeBgColor || "#eeedff"}
						onChange={(e) =>
							setDraft({ ...draft, qrStandeeBgColor: e.target.value })
						}
					/>
					<span className="small muted">Pick a tint for the card header</span>
				</div>
			)}
			<p className="receive-field-label">Background photo (optional)</p>
			<div className="receive-logo-row">
				<div
					className="receive-bg-photo-preview"
					style={
						draft.qrStandeeBgImageDataUrl
							? { backgroundImage: `url(${draft.qrStandeeBgImageDataUrl})` }
							: undefined
					}
				>
					{!draft.qrStandeeBgImageDataUrl && (
						<span className="small muted">None</span>
					)}
				</div>
				<div className="receive-logo-actions">
					<button
						type="button"
						className="btn small secondary"
						onClick={() => backgroundInput.current?.click()}
					>
						Upload background
					</button>
					<input
						ref={backgroundInput}
						type="file"
						accept="image/*"
						hidden
						onChange={(e) => {
							const f = e.target.files?.[0];
							e.target.value = "";
							if (!f || f.size > 1024 * 1024) {
								c.flash(f ? "Background image must be 1 MB or smaller." : "");
								return;
							}
							const r = new FileReader();
							r.onload = () =>
								setDraft((d) => ({
									...d,
									qrStandeeBgPreset: "custom-image",
									qrStandeeBgImageDataUrl: String(r.result),
								}));
							r.readAsDataURL(f);
						}}
					/>
					{draft.qrStandeeBgImageDataUrl && (
						<button
							type="button"
							className="btn small ghost"
							onClick={() =>
								setDraft({
									...draft,
									qrStandeeBgImageDataUrl: "",
									qrStandeeBgPreset: "lavender",
								})
							}
						>
							Remove
						</button>
					)}
				</div>
			</div>
			<div className="receive-customize-actions">
				<button
					type="button"
					className="btn small secondary"
					onClick={onCancel}
				>
					Cancel
				</button>
				<button
					type="submit"
					className="btn small"
					disabled={!draft.shopName.trim()}
				>
					Save
				</button>
			</div>
			{onOpenWorkspace && (
				<button
					type="button"
					className="linkish receive-workspace-link"
					onClick={onOpenWorkspace}
				>
					More in Settings → Workspace
				</button>
			)}
		</form>
	);
}

/** Offline demo: sign-in gate shown wherever shop QR codes / customer links would appear. */
function OfflineDemoQrGate({
	c,
	compact,
	title,
}: {
	c: Ctx;
	compact?: boolean;
	title?: string;
}) {
	const { t } = useI18n();
	const titleId = useId();
	return (
		<div className={"demo-qr-gate" + (compact ? " demo-qr-gate--compact" : "")} role="region" aria-labelledby={titleId}>
			<span className="demo-qr-gate-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
					<rect x="4" y="10.5" width="16" height="10" rx="2.5" />
					<path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
				</svg>
			</span>
			<h2 id={titleId} className="demo-qr-gate-title">{title ?? t("transfer.demoGateTitle")}</h2>
			<p className="demo-qr-gate-text">
				{t("transfer.demoGateDesc")}
			</p>
			<ul className="demo-qr-gate-list">
				<li>{t("transfer.gateBullet1")}</li>
				<li>{t("transfer.gateBullet2")}</li>
				<li>{t("transfer.gateBullet3")}</li>
			</ul>
			<div className="demo-qr-gate-actions">
				<button type="button" className="btn" onClick={c.exitOfflineDemo}>
					{t("requests.signInToEnable")}
				</button>
				<button type="button" className="btn secondary" onClick={() => c.setPage("pdf")}>
					{t("nav.pdf")}
				</button>
			</div>
		</div>
	);
}

/** Offline demo: small inline lock notice for Shop computers, Mobile Counter and Staff phone links. */
function OfflineDemoLockNotice({
	onSignIn,
	text,
}: {
	onSignIn: () => void;
	text?: string;
}) {
	const { t } = useI18n();
	return (
		<div className="demo-lock-notice" role="note">
			<span className="demo-lock-notice-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
					<rect x="4" y="10.5" width="16" height="10" rx="2.5" />
					<path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
				</svg>
			</span>
			<p>{text ?? t("devices.demoLockDesc")}</p>
			<button type="button" className="btn small secondary" onClick={onSignIn}>
				{t("auth.signIn")}
			</button>
		</div>
	);
}

function ReceiveQrPanel({
	c,
	onOpenWorkspace,
}: {
	c: Ctx;
	onOpenWorkspace?: () => void;
}) {
	const { srv, qr, toggle, saveBranding, copyUrl } = useCustomerQr(c);
	const [customize, setCustomize] = useState(false);
	const [standeeOpen, setStandeeOpen] = useState(false);
	const on = Boolean(srv?.running);
	const cloudOn = Boolean(srv?.running && srv?.mode === "cloud");
	return (
		<div className="receive-panel">
			{standeeOpen && (
				<Suspense fallback={null}>
					<StandeeGeneratorModal
						open
						onClose={() => setStandeeOpen(false)}
						settings={c.settings}
						liveQrUrl={on ? srv?.url : ""}
						fallbackQrUrl={permanentBridgeUrl(c.settings)}
						onSavePdf={(url, name) => c.downloadCopy(url, name)}
						fail={c.fail}
					/>
				</Suspense>
			)}
			<div className="receive-toolbar">
				<div className="receive-toolbar-row receive-toolbar-row--toggle">
					<SettingToggle
						title="Customer uploads"
						hint={
								cloudOn
									? `On — PrintHub VPS · /b/${srv?.slug || "…"} · files stay on this PC`
									: "Off — sign in to show your PrintHub VPS QR (/b/…)"
						}
						label="Customer QR uploads"
						on={on}
						onChange={(v) => {
							if (v !== on) void toggle();
						}}
					/>
					<div className="receive-toolbar-actions">
						{on && srv?.url && (
							<button
								type="button"
								className="btn small secondary"
								onClick={copyUrl}
							>
								Copy link
							</button>
						)}
						<button
							type="button"
							className="settings-card-edit receive-gear"
							aria-label="Customize QR branding"
							aria-expanded={customize}
							onClick={() => setCustomize(!customize)}
						>
							<GearIcon />
						</button>
					</div>
				</div>
				{cloudOn && srv?.status === "reconnecting" && (
					<p className="bridge-pill bridge-pill--warn" role="status">
						Reconnecting to PrintHub Cloud…{srv.reconnectAttempt ? ` (attempt ${srv.reconnectAttempt})` : ""}
					</p>
				)}
				{cloudOn && srv?.status === "auth_expired" && (
					<p className="bridge-pill bridge-pill--err" role="alert">
						Session expired — please sign in again to resume Cloud QR.
					</p>
				)}
				{srv?.warning && (
					<p className="bridge-pill bridge-pill--warn" role="status">
						{srv.warning}
					</p>
				)}
				{cloudOn && srv?.url && (
					<p className="receive-lead receive-lead--compact muted" role="status">
						{"VPS QR: "}
						{srv.url}
						{srv?.status === "reconnecting"
							? " · Reconnecting…"
							: " · Connected · VPS relays only · retention on this PC"}
					</p>
				)}
				{!on && (
					<p className="receive-lead receive-lead--compact">
						Use the switch above — new jobs appear in Print requests.
					</p>
				)}
			</div>
			{customize && (
				<QrBrandingForm
					c={c}
					onOpenWorkspace={onOpenWorkspace}
					onCancel={() => setCustomize(false)}
					onSave={(draft) => {
						setCustomize(false);
						void saveBranding(draft);
					}}
				/>
			)}
			{!inTauri && (
				<p className="receive-hint">
					Install the desktop app on your shop PC to turn on a live customer QR.
				</p>
			)}
			{on && qr && (
				<div className="receive-standee-wrap">
					<BrandedQrStandee settings={c.settings} qr={qr} />
					<div className="standee-actions-row">
						<button
							type="button"
							className="btn secondary"
							onClick={printStandee}
						>
							Print counter standee
						</button>
						<button
							type="button"
							className="btn"
							aria-haspopup="dialog"
							onClick={() => setStandeeOpen(true)}
						>
							Print Standee Poster
						</button>
					</div>
				</div>
			)}
			{!on && (
				<button
					type="button"
					className="btn secondary block standee-poster-offline"
					aria-haspopup="dialog"
					onClick={() => setStandeeOpen(true)}
				>
					Print Standee Poster
				</button>
			)}
			{!on && (
				<ol className="receive-steps">
					<li>
						Turn on <strong>Customer QR</strong> above
					</li>
					<li>Show QR on screen or printed standee</li>
					<li>New requests appear in this list</li>
				</ol>
			)}
		</div>
	);
}

const REQUEST_TABS = ["Waiting", "Completed", "Rejected"] as const;
type RequestTab = (typeof REQUEST_TABS)[number];

function requestTab(job: Job): RequestTab {
	if (job.status === "cancelled") return "Rejected";
	if (job.status === "ready" || job.status === "collected") return "Completed";
	return "Waiting";
}

const REQUEST_PAGE_SIZE = 15;
const FILES_PAGE_SIZE = 20;
const BILLING_PAGE_SIZE = 15;

/** Compact stamp so token column stays one line (avoids locale "at" wrapping AM/PM). */
function fmtRequestStamp(d: Date, includeDate: boolean): string {
	const time = d.toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit",
	});
	if (!includeDate) return time;
	const date = d.toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
	return `${date}, ${time}`;
}

function JobPrinterBadge({ job, c }: { job: Job; c: Ctx }) {
	const live = c.jobPrintState[job.id];
	let kind: "printing" | "queued" | "printed" | null = null;
	let printer = job.assignedPrinter ?? "";
	if (live) {
		kind = live.state;
		printer = live.printer;
	} else if (job.status === "printing") kind = "printing";
	else if ((job.status === "ready" || job.status === "collected") && job.assignedPrinter)
		kind = "printed";
	if (!kind) return null;
	const word = kind === "printing" ? "Printing" : kind === "queued" ? "Queued" : "Printed";
	return (
		<span className={"printer-badge " + kind} title={"Printer: " + printerLabel(printer)}>
			<span className="pdot" aria-hidden="true" />
			{word} · {printerLabel(printer)}
		</span>
	);
}

function PrinterRoleSeg({
	value,
	onChange,
	name,
}: {
	value: PrinterColorRole;
	onChange: (r: PrinterColorRole) => void;
	name: string;
}) {
	const { t } = useI18n();
	const opts: { id: PrinterColorRole; label: string }[] = [
		{ id: "both", label: t("printers.both") },
		{ id: "bw", label: t("pdf.bw") },
		{ id: "color", label: t("printers.colourOnly") },
	];
	return (
		<div className="role-seg" role="radiogroup" aria-label={"Colour use for " + name}>
			{opts.map((o) => (
				<button
					key={o.id}
					type="button"
					role="radio"
					aria-checked={value === o.id}
					className={value === o.id ? "on" : ""}
					onClick={() => onChange(o.id)}
				>
					{o.label}
				</button>
			))}
		</div>
	);
}

function PrinterStatusBar({ c }: { c: Ctx }) {
	const { t } = useI18n();
	if (c.printers.length === 0) return null;
	return (
		<section className="printer-strip" aria-label="Printers">
			<div className="printer-strip-head">
				<span className="printer-strip-title">
					<PrinterIcon size={16} aria-hidden="true" /> {t("auth.printer")}
				</span>
				<button type="button" className="printer-strip-link" onClick={() => c.setPage("devices")}>
					{t("requests.manageInDevices")}
				</button>
			</div>
			<ul className="printer-strip-list">
				{c.printers.map((p) => {
					const v = printerView(c.settings.printerRules, c.printRuntime, p.name);
					const rule = ruleFor(c.settings.printerRules, p.name);
					return (
						<li key={p.name} className={"printer-chip " + v.kind}>
							<div className="printer-chip-main">
								<strong className="printer-chip-name" title={p.name}>{p.name}</strong>
								<span className={"printer-chip-state " + v.kind}>
									<span className="pdot" aria-hidden="true" />
									{v.label}
									{v.queued > 0 && <span className="printer-queued"> · +{v.queued} queued</span>}
								</span>
							</div>
							<span className={"role-tag " + rule.role}>{rule.role === "bw" ? t("pdf.bw") : rule.role === "color" ? t("printers.colourOnly") : t("requests.both")}</span>
							<Toggle
								label={(rule.enabled ? "Turn off " : "Turn on ") + p.name}
								on={rule.enabled}
								onChange={(on) => c.setPrinterRule(p.name, { enabled: on })}
							/>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

function HomePage({ c }: { c: Ctx }) {
	const { t } = useI18n();
	const { srv, qr, toggle, saveBranding, copyUrl } = useCustomerQr(c);
	const qrOnline = Boolean(srv?.running);
	const [qrView, setQrView] = useState<"preview" | "settings" | null>(null);
	const [standeeOpen, setStandeeOpen] = useState(false);
	const [queueDisplayOpen, setQueueDisplayOpen] = useState(false);
	const [drag, setDrag] = useState(false);
	const [requestQ, setRequestQ] = useState("");
	const [tab, setTab] = useState<RequestTab>("Waiting");
	const [showPickups, setShowPickups] = useState(() => {
		try {
			if (sessionStorage.getItem("pb.showPickups") === "1") {
				sessionStorage.removeItem("pb.showPickups");
				return true;
			}
		} catch {
			/* Ignore storage errors. */
		}
		return false;
	});
	const pickupCount = useMemo(() => pendingPickups(c.jobs).length, [c.jobs]);
	useEffect(() => {
		const open = () => {
			try {
				sessionStorage.removeItem("pb.showPickups");
			} catch {
				/* Ignore storage errors. */
			}
			setShowPickups(true);
		};
		window.addEventListener("pb:show-pickups", open);
		return () => window.removeEventListener("pb:show-pickups", open);
	}, []);
	const [oldestFirst, setOldestFirst] = useState(false);
	const [focusPageTarget, setFocusPageTarget] = useState<number | null>(null);
	const [viewId, setViewId] = useState<string>();
	const [inkCmpId, setInkCmpId] = useState<string | null>(null);
	const inkCmpDoc = inkCmpId ? c.docs.find((d) => d.id === inkCmpId) : undefined;
	const input = useRef<HTMLInputElement>(null);
	const qrSettingsButton = useRef<HTMLButtonElement>(null);
	const backToQr = () => {
		setQrView("preview");
		qrSettingsButton.current?.focus();
	};
	const showStatus = tab !== "Waiting";
	const feeOn = Boolean(
		c.settings.shopMode &&
		c.settings.pricingEnabled &&
		c.settings.paymentTrackingEnabled !== false,
	);
	const printedUnpaid = useMemo(
		() => (feeOn ? printedUnpaidJobs(c.jobs) : []),
		[feeOn, c.jobs],
	);
	const requests = useMemo(
		() => c.jobs.filter((job) => job.kind === "print"),
		[c.jobs],
	);
	const tabJobs = useMemo(
		() => requests.filter((job) => requestTab(job) === tab),
		[requests, tab],
	);
	const q = requestQ.trim().toLowerCase();
	const visibleJobs = useMemo(
		() =>
			tabJobs
				.filter(
					(j) =>
						!q ||
						j.token.toLowerCase().includes(q) ||
						j.title.toLowerCase().includes(q) ||
						(j.customerName?.toLowerCase().includes(q) ?? false),
				)
				.sort((a, b) =>
					oldestFirst ? a.createdAt - b.createdAt : b.createdAt - a.createdAt,
				),
		[tabJobs, q, oldestFirst],
	);
	const requestsPager = usePagination(
		visibleJobs,
		REQUEST_PAGE_SIZE,
		tab+"|"+q+"|"+(oldestFirst ? 1 : 0),
	);
	const pageSafe = requestsPager.page;
	const setPage = requestsPager.setPage;
	useEffect(() => {
		if (focusPageTarget === null) return;
		setPage(focusPageTarget);
		setFocusPageTarget(null);
	}, [focusPageTarget]);
	const pageJobs = requestsPager.pageItems;
	useEffect(() => {
		const id = sessionStorage.getItem("pb.focusRequest");
		if (!id) return;
		const request = c.jobs.find((job) => job.id === id);
		if (request) setShowPickups(false);
		if (request && requestTab(request) !== tab) {
			setTab(requestTab(request));
			setRequestQ("");
			return;
		}
		const idx = visibleJobs.findIndex((j) => j.id === id);
		if (idx >= 0) {
			const next = Math.floor(idx / REQUEST_PAGE_SIZE) + 1;
			if (pageSafe !== next) {
				if (focusPageTarget !== next) setFocusPageTarget(next);
				return;
			}
		}
		const row = document.getElementById(`request-${id}`);
		if (row) {
			sessionStorage.removeItem("pb.focusRequest");
			row.focus();
		}
	}, [tab, requestQ, oldestFirst, focusPageTarget, pageSafe, c.jobs]);
	const viewedJob = requests.find((job) => job.id === viewId);
	const viewedDoc = c.docs.find((doc) => doc.id === viewedJob?.docId);
	const actionsBusy = c.printing || c.editingPdf;
	const restore = async (job: Job) => {
		if (
			job.status === "printing" &&
			!window.confirm(
				"Check the printer and its queue first. Return this request to Waiting only if it was not printed.",
			)
		)
			return;
		await c.updateRequestStatus(job, "received");
		setTab("Waiting");
		setRequestQ("");
		c.focusRequestOnHome(job.id);
		c.flash("Request returned to Waiting.");
	};

	const onDropFiles = (e: React.DragEvent) => {
		e.preventDefault();
		setDrag(false);
		if (e.dataTransfer.files?.length) void c.addFiles(e.dataTransfer.files);
	};

	return (
		<div className="page-container wide home-page">
			<header className="home-header">
				<div className="home-header-text">
					<h1>{t("requests.title")}</h1>
					<p className="home-sub">{t("requests.subtitle")}</p>
				</div>
				<div className="home-header-actions">
					{c.isOfflineDemo ? (
						<button
							type="button"
							className="status-pill demo-qr-locked-pill"
							title="Shop QR codes need a free PrintHub account"
							onClick={() => c.setPage("transfer")}
						>
							<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
								<rect x="4" y="10.5" width="16" height="10" rx="2.5" />
								<path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
							</svg>
							<span>{t("requests.signInToEnable")}</span>
						</button>
					) : (
					<div className="status-pill">
						<span
							className={qrOnline ? "online" : undefined}
							role="status"
							aria-label="Customer QR status"
						>
							{qrOnline ? t("devices.online") : t("devices.offline")}
						</span>
						<Toggle
							label="Customer QR uploads"
							on={qrOnline}
							onChange={() => void toggle()}
						/>
					</div>
					)}
					{feeOn && (
						<div className="status-pill auto-paid-pill" title="Rush hour: marks the bill Paid (Cash) as soon as a request is printed">
							<span
								className={c.settings.autoMarkPaidOnPrint ? "online" : undefined}
								role="status"
								aria-label="Auto-paid on print status"
							>
								Auto-paid on print
							</span>
							<Toggle
								label="Auto-paid on print"
								on={Boolean(c.settings.autoMarkPaidOnPrint)}
								onChange={(v) => c.patch({ autoMarkPaidOnPrint: v })}
							/>
						</div>
					)}
					{normalizeQueueDisplay(c.settings.queueDisplay).enabled && (
					<button
						type="button"
						className="btn secondary queue-display-btn"
						title="Open the live Token Queue Display inside PrintHub"
						aria-haspopup="dialog"
						onClick={() => setQueueDisplayOpen(true)}
					>
						<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 6, verticalAlign: "-2px" }}>
							<rect x="2" y="3" width="20" height="14" rx="2" />
							<path d="M8 21h8" />
							<path d="M12 17v4" />
						</svg>
						{t("requests.queueDisplay")}
					</button>
					)}
					{!c.isOfflineDemo && qrOnline && qr && (
						<button
							type="button"
							className="btn secondary"
							aria-haspopup="dialog"
							onClick={() => setQrView("preview")}
						>
							{t("requests.showQr")}
						</button>
					)}
					<button
						type="button"
						className="btn"
						onClick={() => input.current?.click()}
					>
						{t("requests.addFromPcPlus")}
					</button>
				</div>
			</header>

			<PrinterStatusBar c={c} />

			<Modal
				open={Boolean(inkCmpDoc)}
				title="Original vs ink-saver"
				wide
				onClose={() => setInkCmpId(null)}
				footer={
					inkCmpDoc ? (
						<div className="files-modal-actions">
							<button
								type="button"
								className="btn secondary"
								onClick={() => {
									const id = inkCmpDoc.id;
									setInkCmpId(null);
									c.openInkCompare(id);
								}}
							>
								Open Ink saver page
							</button>
							<button type="button" className="btn" onClick={() => setInkCmpId(null)}>
								Close
							</button>
						</div>
					) : undefined
				}
			>
				{inkCmpDoc && <InkCompareView c={c} doc={inkCmpDoc} />}
			</Modal>

			{queueDisplayOpen && (
				<Suspense fallback={null}>
					<QueueDisplayModal
						jobs={c.jobs}
						jobPrintState={c.jobPrintState}
						shopName={c.settings.shopName}
						appDark={Boolean(c.settings.darkMode)}
						serverPort={c.settings.serverPort || 8791}
						config={c.settings.queueDisplay}
						offlineDemo={c.isOfflineDemo}
						onDemoSignIn={c.exitOfflineDemo}
						onClose={() => setQueueDisplayOpen(false)}
					/>
				</Suspense>
			)}

			{standeeOpen && !c.isOfflineDemo && (
				<Suspense fallback={null}>
					<StandeeGeneratorModal
						open
						onClose={() => setStandeeOpen(false)}
						settings={c.settings}
						liveQrUrl={qrOnline ? srv?.url : ""}
						fallbackQrUrl={permanentBridgeUrl(c.settings)}
						onSavePdf={(url, name) => c.downloadCopy(url, name)}
						fail={c.fail}
					/>
				</Suspense>
			)}

			{!c.isOfflineDemo && qrOnline && qr && (
				<Modal
					open={qrView !== null}
					title={qrView === "settings" ? "QR settings" : "Customer QR"}
					onClose={qrView === "settings" ? backToQr : () => setQrView(null)}
					headerActions={
						<button
							ref={qrSettingsButton}
							type="button"
							className="settings-card-edit"
							aria-label="Customize QR branding"
							title="Customize QR branding"
							aria-expanded={qrView === "settings"}
							onClick={() => {
								if (qrView === "settings") backToQr();
								else setQrView("settings");
							}}
						>
							<GearIcon />
						</button>
					}
					footer={
						qrView === "preview" && (
							<>
								<button
									type="button"
									className="btn secondary"
									onClick={copyUrl}
								>
									Copy link
								</button>
								<button type="button" className="btn secondary" onClick={printStandee}>
									Print standee
								</button>
								<button
									type="button"
									className="btn"
									onClick={() => {
										setQrView(null);
										setStandeeOpen(true);
									}}
								>
									Print Standee Poster
								</button>
							</>
						)
					}
				>
					{qrView === "settings" ? (
						<QrBrandingForm
							c={c}
							onCancel={backToQr}
							onSave={(draft) => {
								backToQr();
								void saveBranding(draft);
							}}
						/>
					) : (
						<BrandedQrStandee settings={c.settings} qr={qr} />
					)}
				</Modal>
			)}

			<input
				ref={input}
				type="file"
				multiple
				accept=".pdf,.jpg,.jpeg,.png"
				hidden
				onChange={(e) => {
					if (!e.currentTarget.files?.length) return;
					void c.addFiles(Array.from(e.currentTarget.files));
					e.currentTarget.value = "";
					setTab("Waiting");
					setRequestQ("");
				}}
			/>

			{viewedJob && viewedDoc && (
				<Modal
					open
					wide
					title="Request details"
					onClose={() => setViewId(undefined)}
					footer={
						<button
							type="button"
							className="btn secondary"
							onClick={() =>
								void c.downloadCopy(viewedDoc.dataUrl, viewedDoc.name)
							}
						>
							Download
						</button>
					}
				>
					<div className="request-view">
						<strong>{viewedDoc.name}</strong>
						<p className="small muted">
							{viewedJob.token} · {STATUS[viewedJob.status].label}
							{viewedJob.createdAt > 0 &&
								` · ${new Date(viewedJob.createdAt).toLocaleString()}`}
						</p>
						<div className="preview-frame edit-print-frame">
							<DocumentPreview doc={viewedDoc} />
						</div>
					</div>
				</Modal>
			)}

			<fieldset className="request-tabs" aria-label="Request status">
				{REQUEST_TABS.map((name) => (
					<button
						key={name}
						type="button"
						className={!showPickups && name === tab ? "on" : ""}
						aria-pressed={!showPickups && name === tab}
						onClick={() => {
							setShowPickups(false);
							setTab(name);
						}}
					>
						{t("requests." + name.toLowerCase())}{" "}
						<span className="count-badge">
							{requests.filter((job) => requestTab(job) === name).length}
						</span>
					</button>
				))}
				<button
					type="button"
					className={"tp-pickup-chip" + (showPickups ? " on" : "")}
					aria-pressed={showPickups}
					onClick={() => setShowPickups((v) => !v)}
				>
					{t("pickup.title")}{" "}
					<span className="count-badge tp-count" data-testid="pickup-count">{pickupCount}</span>
				</button>
				{printedUnpaid.length > 0 && (
					<button
						type="button"
						className="bulk-paid-pill"
						title="Marks every unpaid printed bill as Paid (Cash)"
						onClick={() => bulkMarkPrintedPaid(c, printedUnpaid)}
					>
						{t("requests.bulkMarkPaid")} ({printedUnpaid.length})
					</button>
				)}
			</fieldset>

			{showPickups ? (
				<Suspense fallback={<div className="muted">{t("common.loading")}</div>}>
					<PendingPickupsPanel
						jobs={c.jobs}
						settings={c.settings}
						query={requestQ}
						onQuery={setRequestQ}
						accounts={c.khataAccounts}
						entries={c.khataEntries}
						estimate={(j) => {
							if (!c.settings.pricingEnabled) return 0;
							try {
								return computeJobAmount(c.settings, j);
							} catch {
								return j.customerEstimate?.total ?? 0;
							}
						}}
						onCollect={async (j) => {
							await c.updateRequestStatus(j, "collected");
							c.flash(t("pickup.collectedDone", { token: j.token }));
						}}
						onSavePhone={(j, phone) => {
							void c.setJobs((list) =>
								list.map((x) => (x.id === j.id ? { ...x, customerPhone: phone } : x)),
							).catch(c.fail);
						}}
						onChargeKhata={(j, accId, amount) => {
							const acc = c.khataAccounts.find((a) => a.id === accId);
							if (acc) c.chargeJobToKhata(j, acc, amount);
						}}
						onCreateKhata={(j, input, amount) => {
							const acc = c.addKhataAccount(input);
							c.chargeJobToKhata(j, acc, amount);
						}}
						onError={c.fail}
					/>
				</Suspense>
			) : !tabJobs.length ? (
				<section
					className={"home-empty" + (drag ? " over" : "")}
					aria-label={
						tab === "Waiting" ? "Drop files for a new request" : undefined
					}
					onDragOver={
						tab === "Waiting"
							? (e) => {
									e.preventDefault();
									setDrag(true);
								}
							: undefined
					}
					onDragLeave={() => setDrag(false)}
					onDrop={tab === "Waiting" ? onDropFiles : undefined}
				>
					<div className="home-empty-inner">
						<p className="home-empty-title">{tab === "Waiting" ? t("requests.emptyWaiting") : tab === "Completed" ? t("requests.emptyCompleted") : t("requests.emptyRejected")}</p>
						{tab === "Waiting" && (
							<>
								<p className="muted small">
									{c.isOfflineDemo
										? t("requests.dropHint")
										: t("requests.dropHint")}
								</p>
								<div className="home-empty-actions">
									<button
										type="button"
										className="btn"
										onClick={() => input.current?.click()}
									>
										{t("requests.addFromPc")}
									</button>
								</div>
							</>
						)}
					</div>
				</section>
			) : (
				<section aria-label={`${tab} requests`}>
					<div className="request-toolbar">
						<div className="field field--natural request-search-field">
							<input
								className="ui-input"
								type="search"
								aria-label="Search requests"
								placeholder="Search name, file, or token…"
								value={requestQ}
								onChange={(e) => setRequestQ(e.target.value)}
							/>
						</div>
						<div className="select-wrap">
							<select
								className="ui-select"
								aria-label="Sort requests"
								value={oldestFirst ? "oldest" : "newest"}
								onChange={(e) => setOldestFirst(e.target.value === "oldest")}
							>
								<option value="newest">Newest first</option>
								<option value="oldest">Oldest first</option>
							</select>
						</div>
					</div>
					{visibleJobs.length === 0 ? (
						<p className="small muted">No matches.</p>
					) : (
						<table
							className={
								"request-table" + (showStatus ? "" : " request-table--pending")
							}
							aria-label={`${tab} requests`}
						>
							<thead>
								<tr>
									<th scope="col">
										Token
									</th>
									<th scope="col">
										Customer &amp; file
									</th>
									<th scope="col">
										Print details
									</th>
									{showStatus && (
										<th scope="col">
											Status
										</th>
									)}
									<th scope="col">
										Actions
									</th>
								</tr>
							</thead>
							<tbody>
								{pageJobs.map((j) => {
									const doc = c.docs.find((d) => d.id === j.docId);
									const canPrint = isWaitingPrintJob(j);
									const options = j.options ?? doc?.options ?? defaultOptions;
									let pages = doc?.pages ?? j.pages;
									let invalidRange = false;
									if (options.pageRange.trim()) {
										try {
											pages = parseRange(options.pageRange, pages).length;
										} catch {
											invalidRange = true;
										}
									}
									const customerName = j.customerName?.trim();
									const label = customerName || j.title;
									const submitted = new Date(j.createdAt);
									const showTime =
										j.createdAt > 0 && !Number.isNaN(submitted.getTime());
									const showDate =
										showTime &&
										submitted.toDateString() !== new Date().toDateString();
									const rowQuote =
										doc && !invalidRange
											? quote(c.settings, pages, options) +
												requestedServicesTotal(c.settings, j.requestedServices)
											: 0;
									const billAmt = j.amount > 0 ? j.amount : rowQuote;
									const payable =
										feeOn && billAmt > 0 && j.status !== "cancelled" && j.status !== "failed";
									return (
										<tr
											key={j.id}
											id={`request-${j.id}`}
											tabIndex={-1}
										>
											<td className="request-reference">
												<span
													className="request-mobile-label"
													aria-hidden="true"
												>
													Token
												</span>
												<strong className="request-token">{j.token}</strong>
												{showTime && (
													<time
														className="request-meta"
														dateTime={submitted.toISOString()}
													>
														{fmtRequestStamp(submitted, showDate)}
													</time>
												)}
											</td>
											<td className="request-file">
												<strong className="request-customer">{label}</strong>
												{j.reprintOf && (
													<span className="ph-reprint-badge">
														{t("requests.reprintOf", { id: j.reprintOf })}
													</span>
												)}
												{customerName && (
													<span className="request-meta request-file-name">
														{j.title}
													</span>
												)}
												<JobPrinterBadge job={j} c={c} />
												<InkBadges
													job={j}
													doc={doc}
													onCompare={doc ? () => setInkCmpId(doc.id) : undefined}
												/>
												{j.requestedServices && j.requestedServices.length > 0 && (
													<div className="request-service-badges" aria-label="Requested shop services">
														{j.requestedServices.map((svc) => (
															<span key={svc.id} className="svc-req-badge">
																+ {svc.name}
																{svc.price > 0 ? ` ₹${svc.price}` : ""}
															</span>
														))}
													</div>
												)}
											</td>
											<td className="request-detail">
												<span
													className="request-mobile-label"
													aria-hidden="true"
												>
													Print details
												</span>
												<div className="request-detail-lines">
													<span className="request-detail-main">
														{!doc ? (
															"File unavailable"
														) : invalidRange ? (
															"Check print page range"
														) : (
															<>
																{pages} {pages === 1 ? "page" : "pages"} ×{" "}
																{options.copies}
															</>
														)}
														{doc &&
															!invalidRange &&
															c.settings.pricingEnabled && (
																<>
																	{" "}
																	· ₹
																	{(
																		quote(c.settings, pages, options) +
																		requestedServicesTotal(c.settings, j.requestedServices)
																	).toFixed(2)}
																</>
															)}
													</span>
													{doc && !invalidRange && (
														<>
															<span className="request-meta">
																{options.colour === "colour" ? "Colour" : "B&W"}{" "}
																·{" "}
																{options.sides === "double"
																	? "Double-sided"
																	: "Single-sided"}
															</span>
															<span className="request-meta">
																{options.paper}
																{options.pagesPerSheet > 1 &&
																	` · ${options.pagesPerSheet}-up`}
																{doc.size > 0 && ` · ${fmtSize(doc.size)}`}
															</span>
															{c.settings.pricingEnabled && j.customerEstimate && (
																<span
																	className="request-est-badge"
																	title="Live estimate shown to the customer before uploading · Final amount confirmed at counter"
																>
																	Customer saw: Est. {fmtRs(j.customerEstimate.total)}
																	{j.customerEstimate.summary ? ` (${j.customerEstimate.summary})` : ""}
																	{j.customerEstimate.hasCounterPriced ? " + counter" : ""}
																</span>
															)}
														</>
													)}
												</div>
												{payable && (
													<div className="request-pay" role="group" aria-label={"Payment for " + j.token}>
														{j.paid ? (
															<>
																{j.paymentMethod === "khata" ? (
																	<span className="pill khata request-paid-pill">
																		Khata · {j.khataAccountName || "Regular"}
																	</span>
																) : (
																	<span className="pill green request-paid-pill">
																		Paid · {j.paymentMethod === "upi" ? "UPI" : "Cash"}
																	</span>
																)}
																<button
																	type="button"
																	className="request-pay-link"
																	onClick={() => markPaid(c, j, true, j.paymentMethod === "upi" ? "cash" : j.paymentMethod === "khata" ? "cash" : "upi", billAmt)}
																>
																	Switch to {j.paymentMethod === "upi" || j.paymentMethod === "khata" ? "Cash" : "UPI"}
																</button>
																<button
																	type="button"
																	className="request-pay-link undo"
																	onClick={() => markPaid(c, j, false)}
																>
																	Undo
																</button>
															</>
														) : (
															<>
																<button
																	type="button"
																	className="request-pay-btn cash"
																	aria-label={"Paid Cash " + fmtRs(billAmt) + " for " + j.token}
																	onClick={() => markPaid(c, j, true, "cash", billAmt)}
																>
																	Cash {fmtRs(billAmt)}
																</button>
																<button
																	type="button"
																	className="request-pay-btn upi"
																	aria-label={"Paid UPI " + fmtRs(billAmt) + " for " + j.token}
																	onClick={() => markPaid(c, j, true, "upi", billAmt)}
																>
																	UPI
																</button>
																<KhataPickerButton
																	accounts={c.khataAccounts}
																	entries={c.khataEntries}
																	amount={billAmt}
																	token={j.token}
																	variant="request"
																	onCharge={(accId) => {
																		const acc = c.khataAccounts.find((a) => a.id === accId);
																		if (acc) c.chargeJobToKhata(j, acc, billAmt);
																	}}
																	onQuickCreateAndCharge={(inp) => {
																		const acc = c.addKhataAccount(inp);
																		c.chargeJobToKhata(j, acc, billAmt);
																	}}
																/>
															</>
														)}
													</div>
												)}
											</td>
											{showStatus && (
												<td className="request-status">
													<span
														className={
															"pill request-status-pill " + STATUS[j.status].cls
														}
													>
														{STATUS[j.status].label}
													</span>
												</td>
											)}
											<td className="request-actions">
												<fieldset
													className="request-controls"
													aria-label={`Actions for ${label}`}
												>
													{canPrint && (
														<>
															<button
																type="button"
																className="btn small"
																aria-haspopup="dialog"
																disabled={!doc || c.editingPdf || !!c.jobPrintState[j.id]}
																onClick={() => c.openPrintSettings(j.id)}
															>
																{j.status === "failed" ? "Retry" : "Fast print"}
															</button>
															<button
																type="button"
																className="btn small secondary"
																disabled={
																	!doc || !isToolMime(doc) || actionsBusy || !!c.jobPrintState[j.id]
																}
																onClick={() => c.openPdfTools(j.id)}
															>
																Edit PDF
															</button>
														</>
													)}
													{j.status === "printing" && !actionsBusy && (
														<>
															<button
																type="button"
																className="btn small secondary"
																onClick={() =>
																	void c
																		.updateRequestStatus(j, "ready")
																		.catch(c.fail)
																}
															>
																Mark ready
															</button>
															<button
																type="button"
																className="btn small secondary"
																disabled={!doc}
																onClick={() => void restore(j).catch(c.fail)}
															>
																Return to Waiting
															</button>
														</>
													)}
													{j.status === "ready" && (
														<>
															<button
																type="button"
																className="btn small"
																onClick={() =>
																	void c
																		.updateRequestStatus(j, "collected")
																		.catch(c.fail)
																}
															>
																Collected
															</button>
															<button
																type="button"
																className="btn small wa-btn-outline"
																title={t("whatsapp.sendReadyTitle")}
																onClick={() => {
																	const msg = formatReadyAlertMessage(c.settings, j);
																	const norm = normalizeIndianMobile(j.customerPhone || "");
																	void openWhatsApp(norm || "", msg);
																}}
															>
																<MessageCircle size={13} aria-hidden="true" />
																<span>{t("whatsapp.sendReady")}</span>
															</button>
														</>
													)}
													{j.status === "cancelled" && doc && (
														<button
															type="button"
															className="btn small secondary"
															disabled={actionsBusy}
															onClick={() => void restore(j).catch(c.fail)}
														>
															Restore request
														</button>
													)}
													{doc && (
														<>
															<button
																type="button"
																className="btn small secondary icon-action"
																aria-haspopup="dialog"
																aria-label="View"
																title="View"
																onClick={() => setViewId(j.id)}
															>
																<Eye size={17} strokeWidth={2} aria-hidden="true" />
															</button>
															<button
																type="button"
																className="btn small secondary icon-action"
																aria-label="Download"
																title="Download"
																onClick={() =>
																	void c.downloadCopy(doc.dataUrl, doc.name)
																}
															>
																<Download size={17} strokeWidth={2} aria-hidden="true" />
															</button>
														</>
													)}
													{canPrint && (
														<button
															type="button"
															className="btn small danger"
															disabled={actionsBusy}
															onClick={() =>
																void c.cancelPrintRequest(j.id).catch(c.fail)
															}
														>
															Reject
														</button>
													)}
												</fieldset>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					)}
					{visibleJobs.length > 0 && (
						<div className="request-footer">
							{visibleJobs.length <= REQUEST_PAGE_SIZE && (
								<p className="request-total small muted">
									{visibleJobs.length}{" "}
									{visibleJobs.length === 1 ? "request" : "requests"}
								</p>
							)}
							<Pagination
								total={visibleJobs.length}
								page={pageSafe}
								pageSize={REQUEST_PAGE_SIZE}
								onPageChange={setPage}
								itemLabel="requests"
							/>
						</div>
					)}
				</section>
			)}
		</div>
	);
}

function PanelHead({
	title,
	meta,
	actions,
}: {
	title: string;
	meta?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<div className="panel-head">
			<div className="panel-head-title">
				<span>{title}</span>
				{meta}
			</div>
			{actions}
		</div>
	);
}

async function newDevicePairing() {
	const { code, qr_payload, expires_in_minutes } = await createPairingCode();
	const qr = await QRCode.toDataURL(qr_payload, {
		width: 220,
		margin: 4,
	}).catch(() => "");
	return { code, qr, expiresInMinutes: expires_in_minutes };
}
type DevicePairing = Awaited<ReturnType<typeof newDevicePairing>>;

function PairingCode({
	pair,
	onClose,
}: {
	pair: DevicePairing;
	onClose?: () => void;
}) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const t = setTimeout(() => setCopied(false), 1800);
		return () => clearTimeout(t);
	}, [copied]);
	async function copyCode() {
		try {
			await navigator.clipboard.writeText(pair.code);
			setCopied(true);
		} catch {
			/* clipboard unavailable — the code is still visible to type */
		}
	}
	return (
		<div className="device-pair-card">
			{pair.qr && (
				<img
					className="device-pair-qr"
					src={pair.qr}
					alt="Device pairing QR"
					width={148}
					height={148}
				/>
			)}
			<div className="device-pair-side">
				<div className="device-pair-code-row">
					<code className="device-pair-code">{pair.code}</code>
					<button
						type="button"
						className="btn small secondary"
						onClick={() => void copyCode()}
					>
						{copied ? "Copied!" : "Copy code"}
					</button>
				</div>
				<div className="device-pair-meta">
					<span className="pill muted">
						Expires in {pair.expiresInMinutes} min
					</span>
					{onClose && (
						<button
							type="button"
							className="btn small ghost"
							onClick={onClose}
						>
							Close
						</button>
					)}
				</div>
				<p className="small muted device-pair-help">
					Scan this QR or enter the code on another PrintHub device to link it
					to your shop.
				</p>
			</div>
		</div>
	);
}

function TransferPage({ c }: { c: Ctx }) {
	const { t } = useI18n();
	const [pair, setPair] = useState<DevicePairing | null>(null);
	const [pairing, setPairing] = useState(false);
	const [expired, setExpired] = useState<SessionExpiredError | null>(null);
	if (c.isOfflineDemo) {
		return (
			<Head title={t("transfer.title")} sub={t("transfer.subtitle")}>
				<div className="card transfer-card demo-transfer-gate-card">
					<OfflineDemoQrGate c={c} />
				</div>
			</Head>
		);
	}
	return (
		<Head title={t("transfer.title")} sub={t("transfer.subtitle")}>
			<div className="grid two transfer-grid">
				<div className="card transfer-card">
					<h2 className="transfer-card-title">{t("transfer.qrCard")}</h2>
					<ReceiveQrPanel c={c} onOpenWorkspace={() => c.setPage("settings")} />
				</div>
				<div className="card transfer-card transfer-card--pair">
					<h2 className="transfer-card-title">{t("devices.pairingCode")}</h2>
					<p className="small muted">
						Generate a QR and code for device pairing.
					</p>
					{expired ? (
						<>
							<p className="small" role="alert">
								{expired.message}
							</p>
							<button type="button" className="btn block" onClick={c.onSignOut}>
								Sign in again
							</button>
						</>
					) : (
						<button
							type="button"
							className="btn block"
							disabled={pairing}
							onClick={async () => {
								setPairing(true);
								try {
									setPair(await newDevicePairing());
								} catch (e) {
									if (e instanceof SessionExpiredError) setExpired(e);
									else c.fail(e);
								} finally {
									setPairing(false);
								}
							}}
						>
							{pairing ? "Creating QR…" : "Show pairing QR"}
						</button>
					)}
					<p className="small muted" style={{ marginTop: 12 }}>
						Transfer history is stored locally on each device.
					</p>
				</div>
			</div>
			<Modal
				open={Boolean(pair)}
				title="Pairing QR"
				onClose={() => setPair(null)}
			>
				{pair && <PairingCode pair={pair} />}
			</Modal>
		</Head>
	);
}

function ShopPage({ c }: { c: Ctx }) {
	// Billing and Reports have their own sidebar pages — this page is Services only.
	// editing: null = closed, "new" = add a service, else the service being edited.
	const [editing, setEditing] = useState<ServiceDef | "new" | null>(null);
	const saveService = (svc: ServiceDef) => {
		const list = c.settings.services ?? [];
		c.patch({
			services: list.some((x) => x.id === svc.id)
				? list.map((x) => (x.id === svc.id ? svc : x))
				: [...list, svc],
		});
		setEditing(null);
	};
	return (
		<Head
			title="Services"
			sub="Choose which services appear on your customer upload page and set your rates."
			actions={
				<button type="button" className="btn" onClick={() => setEditing("new")}>
					+ Add service
				</button>
			}
		>
			<Services {...c} embedded onEdit={(svc) => setEditing(svc)} />
			{editing && (
				<Suspense fallback={null}>
				<ServiceEditorModal
					key={editing === "new" ? "new" : editing.id}
					service={editing === "new" ? null : editing}
					onSave={saveService}
					onDelete={(id) => {
						c.patch({ services: (c.settings.services ?? []).filter((x) => x.id !== id) });
						setEditing(null);
					}}
					onClose={() => setEditing(null)}
				/>
				</Suspense>
			)}
			<div style={{ marginTop: 16 }}>
				<Pricing {...c} embedded />
			</div>
		</Head>
	);
}

function DevicesPage(c: Ctx) {
	const { t } = useI18n();
	return (
		<Head
			title={t("devices.title")}
			sub={t("devices.subtitle")}
		>
			<Printers {...c} embedded />
			<Suspense fallback={<div className="muted" style={{ padding: 12 }}>Loading devices…</div>}>
			<ShopHubCard
				offlineDemo={c.isOfflineDemo}
				onDemoSignIn={c.exitOfflineDemo}
				settings={c.settings}
				patch={c.patch}
				flash={c.flash}
				fail={c.fail}
				hubConnState={c.hubConnState}
				hubConnLabel={c.hubConnLabel}
				activeHub={c.activeHub}
				onEnsureHubRunning={c.onEnsureHubRunning}
				onTestConnect={c.onTestHubConnect}
				onSignOut={c.onSignOut}
				createPairing={newDevicePairing}
				renderPairing={(pair: DevicePairing, onClose) => (
					<PairingCode pair={pair} onClose={onClose} />
				)}
			/>
			<MobileCounterCard
				offlineDemo={c.isOfflineDemo}
				onDemoSignIn={c.exitOfflineDemo}
				settings={c.settings}
				patch={c.patch}
				flash={c.flash}
				fail={c.fail}
			/>
			</Suspense>
		</Head>
	);
}

const DocumentPreview = memo(function DocumentPreview({ doc, zoom = 100 }: { doc: DocItem; zoom?: number }) {
	const { dataUrl, name } = doc;
	const style =
		zoom === 100
			? undefined
			: { width: `${zoom}%`, height: `${zoom}%`, marginInline: "auto" };
	if (/^data:image\/[\w.+-]+;base64,/i.test(dataUrl)) {
		return <img src={dataUrl} alt={name} style={style} />;
	}
	const pdfUrl = dataUrl.startsWith(
		"data:application/octet-stream;base64,JVBERi0",
	)
		? dataUrl.replace("data:application/octet-stream;", "data:application/pdf;")
		: dataUrl;
	if (/^data:application\/pdf;base64,/i.test(pdfUrl)) {
		return <iframe src={pdfUrl} title={`Preview of ${name}`} style={style} />;
	}
	return (
		<p className="small muted document-preview-unavailable">
			Preview unavailable for this file. Download it to view it.
		</p>
	);
});

function isLandscapeTwoUp(options: PrintOptions) {
	return options.pagesPerSheet === 2 && options.twoUpLayout !== "stacked";
}

function TwoUpLayoutField({
	value,
	disabled,
	onChange,
}: {
	value?: TwoUpLayout;
	disabled?: boolean;
	onChange: (layout: TwoUpLayout) => void;
}) {
	return (
		<label className="pdf-layout-choice">
			2-up arrangement
			<select
				className="ui-select"
				value={value === "stacked" ? "stacked" : "side-by-side"}
				disabled={disabled}
				onChange={(e) =>
					onChange(e.target.value === "stacked" ? "stacked" : "side-by-side")
				}
			>
				<option value="side-by-side">Side by side (landscape)</option>
				<option value="stacked">Stacked (portrait)</option>
			</select>
		</label>
	);
}

function inkModeLabel(mode: InkMode) {
	return INK_MODES.find((m) => m.id === mode)?.label ?? "Normal";
}

function PrintSettingsDialog({
	job,
	doc,
	onClose,
	onPrint,
	downloadCopy,
	inkDefault,
	printers,
	printerRules,
	busyPrinters,
	routePreview,
}: {
	job: Job;
	doc: DocItem;
	inkDefault: InkMode;
	onClose: () => void;
	onPrint: (options: PrintOptions, printer: string) => Promise<void>;
	downloadCopy: Ctx["downloadCopy"];
	printers: PrinterInfo[];
	printerRules: Record<string, PrinterRule>;
	busyPrinters: Record<string, BusyPrinter>;
	routePreview: (color: JobColor) => RouteResult;
}) {
	const saved = job.options ?? doc.options;
	const original = normalizePrintOptions(job.customerOptions ?? saved);
	const [options, setOptions] = useState(saved);
	const [printer, setPrinter] = useState("");
	const [rangeError, setRangeError] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [submitError, setSubmitError] = useState("");
	const isPdf = doc.mime === "application/pdf" || /\.pdf$/i.test(doc.name);
	const windowsPrinting = inTauri && navigator.userAgent.includes("Windows");
	const hasColourRoles = printers.some(
		(p) => ruleFor(printerRules, p.name).role !== "both",
	);
	const route =
		printers.length > 0 && !printer
			? routePreview(jobColorOf(options))
			: null;
	return (
		<Modal
			open
			wide
			title="Print settings"
			onClose={onClose}
			closeDisabled={submitting}
			footer={
				<>
					{submitError && (
						<p className="small print-submit-error" role="alert">
							{submitError}
						</p>
					)}
					<button
						type="button"
						className="btn secondary"
						disabled={submitting}
						onClick={onClose}
					>
						Cancel
					</button>
					<button
						type="submit"
						form="edit-print-form"
						className="btn"
						disabled={submitting || !isWaitingPrintJob(job)}
					>
						{submitting ? "Sending…" : "Print"}
					</button>
				</>
			}
		>
			<div className="edit-print-layout">
				<section className="edit-print-preview" aria-label="Document preview">
					<div className="spread">
						<div className="edit-print-file">
							<strong>Source document</strong>
							<p className="small muted">
								{job.token} · {doc.name}
							</p>
							{options.pagesPerSheet > 1 && (
								<p className="small muted">
									Print output: {options.pagesPerSheet} per A4{" "}
									{isLandscapeTwoUp(options) ? "landscape" : "portrait"} side.
									{options.sides === "double" &&
										isLandscapeTwoUp(options) &&
										(windowsPrinting
											? " Choose duplex, flip on short edge, in printer preferences."
											: " Duplex uses short-edge flip.")}
								</p>
							)}
						</div>
						<button
							type="button"
							className="btn small secondary"
							disabled={submitting}
							onClick={() => void downloadCopy(doc.dataUrl, doc.name)}
						>
							Download
						</button>
					</div>
					<div className="preview-frame edit-print-frame">
						<DocumentPreview doc={doc} />
					</div>
				</section>
				<div className="edit-print-settings">
					<section className="card print-settings-summary">
						<strong>
							{doc.source === "qr" ? "Customer settings" : "Saved settings"}
						</strong>
						<dl className="small">
							<dt>Copies</dt>
							<dd>{original.copies}</dd>
							<dt>Pages</dt>
							<dd>{original.pageRange || "All"}</dd>
							<dt>Sides</dt>
							<dd>
								{original.sides === "double" ? "Double-sided" : "Single-sided"}
							</dd>
							<dt>Pages per sheet</dt>
							<dd>{original.pagesPerSheet}</dd>
							<dt>Paper</dt>
							<dd>{original.paper}</dd>
							<dt>Colour</dt>
							<dd>
								{original.colour === "colour" ? "Colour" : "Black & white"}
							</dd>
						</dl>
					</section>
					<form
						id="edit-print-form"
						onSubmit={async (e) => {
							e.preventDefault();
							if (submitting || !isWaitingPrintJob(job)) return;
							if (isPdf && options.pageRange.trim()) {
								try {
									parseRange(options.pageRange, doc.pages);
								} catch (err) {
									setRangeError(
										err instanceof Error
											? err.message
											: "Enter a valid page range.",
									);
									return;
								}
							}
							if (
								options.inkMode === "textonly" &&
								!options.inkTextOnlyApproved
							) {
								setSubmitError(
									"Tick the approval box to print Text Only, or choose another Ink Saver mode.",
								);
								return;
							}
							setSubmitError("");
							setSubmitting(true);
							try {
								await onPrint(options, printer.trim());
								onClose();
							} catch (error) {
								setSubmitError(
									error instanceof Error ? error.message : String(error),
								);
							} finally {
								setSubmitting(false);
							}
						}}
					>
						<fieldset className="print-settings-form" disabled={submitting}>
							<strong>Settings for this print</strong>
							{printers.length > 0 ? (
								<label>
									Printer
									<select
										value={printer}
										onChange={(e) => setPrinter(e.target.value)}
									>
										<option value="">Auto — pick an idle matching printer</option>
										{printers.map((p) => {
											const r = ruleFor(printerRules, p.name);
											return (
												<option key={p.name} value={p.name} disabled={!r.enabled}>
													{p.name}
													{!r.enabled
														? " (Off)"
														: r.role !== "both"
															? " (" + roleLabel(r.role) + ")"
															: ""}
													{busyPrinters[p.name] ? " · busy" : ""}
												</option>
											);
										})}
									</select>
									{route && (
										<span className="small muted printer-route-hint">
											{route.printer
												? (route.queued ? "Will queue on " : "Will print on ") +
													route.printer
												: route.reason}
										</span>
									)}
								</label>
							) : (
								inTauri && (
									<label>
										Printer
										<input
											value={printer}
											placeholder="System default"
											onChange={(e) => setPrinter(e.target.value)}
										/>
									</label>
								)
							)}
							{(!windowsPrinting || hasColourRoles) && (
								<label>
									Colour
									<select
										value={options.colour}
										onChange={(e) =>
											setOptions({
												...options,
												colour: e.target.value === "colour" ? "colour" : "bw",
											})
										}
									>
										<option value="bw">Black &amp; white</option>
										<option value="colour">Colour</option>
									</select>
								</label>
							)}
							<label>
								Copies
								<input
									required
									type="number"
									min={1}
									max={200}
									value={options.copies || ""}
									onChange={(e) =>
										setOptions({ ...options, copies: Number(e.target.value) })
									}
								/>
							</label>
							<label>
								Sides
								<select
									value={options.sides}
									onChange={(e) =>
										setOptions({
											...options,
											sides: e.target.value === "double" ? "double" : "single",
										})
									}
								>
									<option value="single">Single-sided</option>
									<option value="double">Double-sided</option>
								</select>
							</label>
							{isPdf && (
								<>
									<label>
										Pages
										<input
											value={options.pageRange}
											placeholder={`All ${doc.pages}`}
											aria-invalid={Boolean(rangeError)}
											aria-describedby={
												rangeError ? "print-range-error" : undefined
											}
											onChange={(e) => {
												setOptions({ ...options, pageRange: e.target.value });
												setRangeError("");
											}}
										/>
									</label>
									{rangeError && (
										<p
											className="small print-range-error"
											id="print-range-error"
											role="alert"
										>
											{rangeError}
										</p>
									)}
									<label>
										Pages per sheet
										<select
											value={options.pagesPerSheet}
											onChange={(e) => {
												const n = Number(e.target.value);
												setOptions({
													...options,
													pagesPerSheet: n === 2 || n === 4 ? n : 1,
												});
											}}
										>
											<option value={1}>1</option>
											<option value={2}>2</option>
											<option value={4}>4</option>
										</select>
									</label>
									{options.pagesPerSheet === 2 && (
										<TwoUpLayoutField
											value={options.twoUpLayout}
											onChange={(twoUpLayout) =>
												setOptions({ ...options, twoUpLayout })
											}
										/>
									)}
								</>
							)}
							<label>
								Ink Saver
								<select
									value={options.inkMode ?? ""}
									aria-describedby="print-ink-hint"
									onChange={(e) => {
										const v = e.target.value;
										setOptions({
											...options,
											inkMode: v ? (v as InkMode) : undefined,
											inkTextOnlyApproved:
												v === "textonly" ? options.inkTextOnlyApproved : false,
										});
									}}
								>
									<option value="">
										Default ({inkModeLabel(inkDefault)})
									</option>
									{INK_MODES.map((m) => (
										<option key={m.id} value={m.id}>
											{m.label}
										</option>
									))}
								</select>
							</label>
							{options.inkMode === "custom" && (
								<label>
									Ink Saver strength: {options.inkStrength ?? 50}%
									<input
										type="range"
										min={5}
										max={100}
										value={options.inkStrength ?? 50}
										onChange={(e) =>
											setOptions({
												...options,
												inkStrength: Number(e.target.value),
											})
										}
									/>
								</label>
							)}
							{options.inkMode === "textonly" && (
								<label className="print-ink-approve">
									<input
										type="checkbox"
										checked={Boolean(options.inkTextOnlyApproved)}
										onChange={(e) =>
											setOptions({
												...options,
												inkTextOnlyApproved: e.target.checked,
											})
										}
									/>
									<span>I approve removing decorative images and backgrounds</span>
								</label>
							)}
							<p className="small muted" id="print-ink-hint">
								{INK_MODES.find((m) => m.id === effectiveInkMode(options.inkMode, inkDefault))?.hint}
								{inkSaverChangesPrint(effectiveInkMode(options.inkMode, inkDefault))
									? " Saved copy is rasterised for printing; your original file is never changed."
									: ""}
							</p>
							<p className="small muted">
								{windowsPrinting
									? "On Windows, set colour and sides in your printer preferences. Paper follows the printer default."
									: "Paper follows the printer default. Colour depends on what the printer supports."}
							</p>
						</fieldset>
					</form>
				</div>
			</div>
		</Modal>
	);
}

function FilesPage(c: Ctx) {
	const { t } = useI18n();
	const [over, setOver] = useState(false);
	const [q, setQ] = useState("");
	const [srcF, setSrcF] = useState("all");
	const [sortBy, setSortBy] = useState("new");
	const shownDocs = useMemo(() => {
		const query = q.trim().toLowerCase();
		return c.docs
			.filter((d) => (srcF === "all" || d.source === srcF) && d.name.toLowerCase().includes(query))
			.sort((a, b) =>
				sortBy === "old"
					? a.createdAt - b.createdAt
					: sortBy === "name"
						? a.name.localeCompare(b.name)
						: sortBy === "size"
							? b.size - a.size
							: sortBy === "pages"
								? b.pages - a.pages
								: b.createdAt - a.createdAt,
			);
	}, [c.docs, srcF, q, sortBy]);
	const flagDuplicates = (docs: DocItem[]) => docs.map((d) => ({ ...d, duplicate: docs.some((o) => o.id !== d.id && o.hash === d.hash) }));
	const cleanDuplicates = () => {
		const keep = new Set<string>();
		const seen = new Set<string>();
		for (const d of [...c.docs].sort((a, b) => a.createdAt - b.createdAt)) {
			if (seen.has(d.hash)) continue;
			seen.add(d.hash);
			keep.add(d.id);
		}
		const next = flagDuplicates(c.docs.filter((d) => keep.has(d.id)));
		const removed = c.docs.length - next.length;
		if (removed) c.setDocs(() => next);
		c.flash(removed ? `${removed} duplicate file(s) removed.` : "No duplicates found.");
	};
	const cleanExpired = () => {
		if (!c.settings.retentionDays) { c.flash("Retention is 0 days (keep forever). Set it in Settings to auto-clean."); return; }
		const cutoff = Date.now() - c.settings.retentionDays * 86400000;
		const waiting = new Set(c.jobs.filter((j) => j.docId && isWaitingPrintJob(j)).map((j) => j.docId));
		const next = flagDuplicates(c.docs.filter((d) => d.createdAt >= cutoff || waiting.has(d.id)));
		const removed = c.docs.length - next.length;
		if (removed) c.setDocs(() => next);
		c.flash(removed ? `${removed} expired file(s) removed.` : "No expired files. Files waiting to print are kept.");
	};
	const input = useRef<HTMLInputElement>(null);
	const [previewId, setPreviewId] = useState<string | null>(null);
	const doc = c.docs.find((d) => d.id === previewId) ?? null;
	const [nameDraft, setNameDraft] = useState("");
	useEffect(() => { setNameDraft(doc?.name ?? ""); }, [doc?.id, doc?.name]);
	useEffect(() => {
		if (previewId && !c.docs.some((d) => d.id === previewId)) setPreviewId(null);
	}, [previewId, c.docs]);
	const saveName = () => {
		if (!doc) return;
		const name = nameDraft.trim();
		if (!name) { c.fail("Enter a file name."); return; }
		if (name === doc.name) return;
		c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, name } : y));
		c.flash("File renamed.");
	};
	const removeDoc = (id: string) => {
		c.setDocs((x) => flagDuplicates(x.filter((y) => y.id !== id)));
		if (previewId === id) setPreviewId(null);
	};
	const isPdf = (d: DocItem) => d.mime === "application/pdf" || /\.pdf$/i.test(d.name);
	const jobForDoc = (d: DocItem) => c.jobs.find((j) => j.docId === d.id && j.kind === "print");
	const printDocNow = (d: DocItem) => {
		const existing = jobForDoc(d);
		if (existing) { setPreviewId(null); c.openPrintSettings(existing.id); return; }
		const job: Job = {
			id: uid(),
			requestNo: nextRequestNo(),
			token: newToken(c.jobs.map((x) => x.token)),
			title: d.name,
			kind: "print",
			docId: d.id,
			status: "received",
			options: d.options,
			pages: d.pages,
			amount: 0,
			createdAt: Date.now(),
		};
		void c.setJobs((j) => [job, ...j]).then(() => { setPreviewId(null); c.openPrintSettings(job.id); }).catch(c.fail);
	};
	const openPdfTools = (d: DocItem) => {
		const existing = jobForDoc(d);
		setPreviewId(null);
		if (existing) c.openPdfTools(existing.id);
		else c.setPage("pdf");
	};
	const dropProps = {
		onDragOver: (e: ReactDragEvent) => { e.preventDefault(); setOver(true); },
		onDragLeave: () => setOver(false),
		onDrop: (e: ReactDragEvent) => { e.preventDefault(); setOver(false); void c.addFiles(e.dataTransfer.files); },
	};
	const filtering = q.trim() !== "" || srcF !== "all";
	const filesPager = usePagination(shownDocs, FILES_PAGE_SIZE, q.trim().toLowerCase()+"|"+srcF+"|"+sortBy);
	const pageDocs = filesPager.pageItems;
	return (
		<Head
			title={t("files.title")}
			sub={t("files.subtitle")}
		>
			<div className="files-page">
				<section
					className={"drop-zone files-drop" + (over ? " over" : "")}
					aria-label="Upload files"
					{...dropProps}
				>
					<div className="files-drop-badge" aria-hidden="true"><UploadCloud size={26} /></div>
					<div className="files-drop-text">
						<strong>{t("pdf.dropFile")}</strong>
						<div className="small muted">
							{t("files.autoCleanInfo", { mb: c.settings.maxUploadMb ?? 100, days: c.settings.retentionDays })}
						</div>
					</div>
					<button type="button" className="btn" onClick={() => input.current?.click()}>
						{t("files.chooseFiles")}
					</button>
					<input
						ref={input}
						type="file"
						multiple
						accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.heic,.heif"
						hidden
						onChange={(e) => { if (e.target.files) void c.addFiles(e.target.files); e.target.value = ""; }}
					/>
				</section>
				<div className="files-toolbar" role="search">
					<div className="files-search">
						<Search size={16} aria-hidden="true" />
						<input aria-label="Search files" placeholder={t("files.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} />
					</div>
					<select aria-label="Source" value={srcF} onChange={(e) => setSrcF(e.target.value)}>
						<option value="all">{t("common.all")}</option><option value="qr">QR</option><option value="import">PC</option><option value="editor">{t("pdf.editDoc")}</option>
					</select>
					<select aria-label="Sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
						<option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Name</option><option value="size">Size</option><option value="pages">Pages</option>
					</select>
					<div className="files-toolbar-actions">
						<button type="button" className="btn secondary" onClick={cleanDuplicates}>{t("files.deleteDuplicates")}</button>
						<button type="button" className="btn secondary" onClick={cleanExpired}>{t("files.cleanExpired")}</button>
					</div>
				</div>
				<div className="card section-card files-workspace">
					<h2 className="card-title">{t("files.workspaceCount", { count: c.docs.length })}</h2>
					{c.docs.length === 0 && (
						<div className="files-empty">
							<div className="files-empty-icon" aria-hidden="true"><FolderOpen size={30} /></div>
							<strong>{t("files.noDocsYet")}</strong>
							<p className="muted small">{t("files.dropOrChoose")}</p>
							<button type="button" className="btn secondary" onClick={() => input.current?.click()}>{t("files.chooseFiles")}</button>
						</div>
					)}
					{c.docs.length > 0 && shownDocs.length === 0 && (
						<div className="files-empty">
							<div className="files-empty-icon" aria-hidden="true"><Search size={28} /></div>
							<strong>No files match</strong>
							<p className="muted small">{filtering ? "Try a different search or source." : "Nothing to show."}</p>
							<button type="button" className="btn secondary" onClick={() => { setQ(""); setSrcF("all"); }}>Clear filters</button>
						</div>
					)}
					{shownDocs.length > 0 && <section className="files-cards" aria-label="Documents">
						{pageDocs.map((d) => (
							<div
								key={d.id}
								role="button"
								tabIndex={0}
								className="file-card"
								onClick={() => setPreviewId(d.id)}
								onKeyDown={(e) => {
									if (e.key === "Enter" || e.key === " ") {
										e.preventDefault();
										setPreviewId(d.id);
									}
								}}
							>
								<div className="file-card-main">
									<strong className="file-name">{d.name}</strong>
									{d.duplicate && <span className="pill amber">duplicate</span>}
									<div className="small muted">
										{d.pages} pg · {fmtSize(d.size)} · {d.source}
									</div>
								</div>
								<div className="file-card-actions">
									<button type="button" className="btn small secondary" onClick={(e) => { e.stopPropagation(); setPreviewId(d.id); }}>Open</button>
									<button
										type="button"
										className="btn small danger"
										onClick={(e) => { e.stopPropagation(); removeDoc(d.id); }}
									>
										Delete
									</button>
								</div>
							</div>
						))}
					</section>}
					{shownDocs.length > 0 && <div className="table-wrap">
						<table className="data-table files-table-desktop">
							<thead>
								<tr>
									<th>File</th>
									<th className="num">Pages</th>
									<th className="num">Size</th>
									<th>Source</th>
									<th aria-label="Actions"></th>
								</tr>
							</thead>
							<tbody>
								{pageDocs.map((d) => (
									<tr
										key={d.id}
										tabIndex={0}
										className="files-row"
										onClick={() => setPreviewId(d.id)}
										onKeyDown={(e) => {
											if (e.key === "Enter") { e.preventDefault(); setPreviewId(d.id); }
										}}
									>
										<td>
											<strong className="file-name">{d.name}</strong>
											{d.duplicate && (
												<>
													{" "}
													<span className="pill amber">duplicate</span>
												</>
											)}
											<div className="small muted">
												{new Date(d.createdAt).toLocaleString()}
											</div>
										</td>
										<td className="num">{d.pages}</td>
										<td className="num">{fmtSize(d.size)}</td>
										<td>{d.source}</td>
										<td className="files-row-actions">
											<button type="button" className="btn small secondary" onClick={(e) => { e.stopPropagation(); setPreviewId(d.id); }}>Open</button>
											<button
												type="button"
												className="btn small danger"
												onClick={(e) => { e.stopPropagation(); removeDoc(d.id); }}
											>
												Delete
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>}
					<Pagination
						total={shownDocs.length}
						page={filesPager.page}
						pageSize={FILES_PAGE_SIZE}
						onPageChange={filesPager.setPage}
						itemLabel="files"
					/>
				</div>
			</div>
			<Modal
				open={Boolean(doc)}
				title={doc?.name ?? "File"}
				wide
				onClose={() => setPreviewId(null)}
				footer={doc ? (
					<div className="files-modal-actions">
						<button type="button" className="btn" onClick={() => printDocNow(doc)}>Print</button>
						<button type="button" className="btn secondary" onClick={() => openPdfTools(doc)}>Open in PDF Tools</button>
						<button
							type="button"
							className="btn secondary"
							disabled={!isPdf(doc)}
							title={isPdf(doc) ? undefined : "Ink Saver works on PDF files"}
							onClick={() => { setPreviewId(null); c.setPage("ink"); }}
						>
							Ink Saver
						</button>
						<button type="button" className="btn secondary" onClick={() => void c.downloadCopy(doc.dataUrl, doc.name)}>Download</button>
						<button type="button" className="btn danger files-modal-delete" onClick={() => removeDoc(doc.id)}>Delete</button>
					</div>
				) : undefined}
			>
				{doc && (
					<div className="files-modal">
						<div className="files-modal-preview">
							{doc.mime.startsWith("image") ? (
								<img className="preview" src={doc.dataUrl} alt={doc.name} />
							) : (
								<iframe className="preview" src={doc.dataUrl} title={doc.name} />
							)}
						</div>
						<div className="files-modal-side">
							<dl className="files-meta">
								<div><dt>Pages</dt><dd>{doc.pages}</dd></div>
								<div><dt>Size</dt><dd>{fmtSize(doc.size)}</dd></div>
								<div><dt>Source</dt><dd>{doc.source}</dd></div>
								<div><dt>Added</dt><dd>{new Date(doc.createdAt).toLocaleString()}</dd></div>
							</dl>
							{doc.duplicate && <p><span className="pill amber">duplicate</span></p>}
							<div className="field">
								<label htmlFor="file-rename">File name</label>
								<div className="files-rename">
									<input
										id="file-rename"
										className="ui-input"
										value={nameDraft}
										onChange={(e) => setNameDraft(e.target.value)}
										onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveName(); } }}
									/>
									<button type="button" className="btn secondary" onClick={saveName}>Save name</button>
								</div>
							</div>
						</div>
					</div>
				)}
			</Modal>
		</Head>
	);
}

function isToolMime(d: DocItem) {
	return (
		d.mime === "application/pdf" ||
		/\.pdf$/i.test(d.name) ||
		d.mime.startsWith("image")
	);
}

function pendingPrintDocIds(jobs: Job[], docs: DocItem[]) {
	const ids = new Set<string>();
	for (const j of jobs) {
		if (j.docId && isWaitingPrintJob(j)) ids.add(j.docId);
	}
	for (const d of docs) {
		if (!jobs.some((x) => x.kind === "print" && x.docId === d.id))
			ids.add(d.id);
	}
	return ids;
}

function pendingToolDocs(docs: DocItem[], jobs: Job[]) {
	const ids = pendingPrintDocIds(jobs, docs);
	return docs
		.filter((d) => ids.has(d.id) && isToolMime(d))
		.sort((a, b) => b.createdAt - a.createdAt);
}

function PdfToolSection({
	title,
	children,
	open = true,
}: {
	title: string;
	children: ReactNode;
	open?: boolean;
}) {
	return (
		<details className="pdf-tool-section" open={open}>
			<summary>{title}</summary>
			<div className="pdf-tool-section-body">{children}</div>
		</details>
	);
}

function PageRangeField({
	pages,
	value,
	error,
	busy,
	onChange,
}: {
	pages: number;
	value: string;
	error: string;
	busy: boolean;
	onChange: (v: string) => void;
}) {
	const id = useId();
	return (
		<div className="field field--natural pdf-range-field">
			<label htmlFor={id}>Page range</label>
			<div className="row pdf-range-controls">
				<input
					id={id}
					className="ui-input"
					value={value}
					disabled={busy}
					onChange={(e) => onChange(e.target.value)}
					placeholder={`All pages (1–${pages})`}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? `${id}-error` : undefined}
				/>
				<button
					type="button"
					className="btn small secondary"
					disabled={busy || !value}
					onClick={() => onChange("")}
				>
					All pages
				</button>
			</div>
			{error && (
				<p className="small print-range-error" id={`${id}-error`}>
					{error}
				</p>
			)}
		</div>
	);
}

function Editor(c: Ctx) {
	const { t } = useI18n();
	const { fail } = c;
	const [pdfTab, setPdfTab] = useState<"edit" | "idcard" | "passport" | "cleanscan" | "mergenup">("edit");
	const [sel, setSel] = useState(
		() => sessionStorage.getItem("pb.editRequest") ?? "",
	);
	const [range, setRange] = useState("");
	const [reorder, setReorder] = useState("");
	const [watermark, setWatermark] = useState("DRAFT");
	const [cropPct, setCropPct] = useState(5);
	const [stamp, setStamp] = useState("COPY");
	const busy = c.editingPdf || c.printing;
	const [mergeSel, setMergeSel] = useState<string[]>([]);
	const [zoom, setZoom] = useState(100);
	const [previewPage, setPreviewPage] = useState(1);
	const [showSheets, setShowSheets] = useState(false);
	const [sheet, setSheet] = useState(1);
	const [sheetPreview, setSheetPreview] = useState<{
		source: string;
		key: string;
		url?: string;
		error?: string;
	}>();
	const [history, setHistory] = useState<{
		id: string;
		count: number;
		canUndo?: boolean;
		savedPath?: string;
	}>({ id: "", count: 0 });
	const [pdfInfo, setPdfInfo] = useState<{
		dataUrl: string;
		pages?: number;
		dimensions?: string;
		error?: string;
	}>();
	const uploadRef = useRef<HTMLInputElement>(null);
	const toolDocs = pendingToolDocs(c.docs, c.jobs);
	const reviewJobs = c.jobs
		.filter(
			(j) => isWaitingPrintJob(j) && toolDocs.some((d) => d.id === j.docId),
		)
		.sort((a, b) => b.createdAt - a.createdAt);
	const draftToolDocs = toolDocs.filter(
		(d) => !reviewJobs.some((j) => j.docId === d.id),
	);
	const selectedJob = reviewJobs.find((j) => j.id === sel);
	const doc =
		toolDocs.find((d) => d.id === (selectedJob?.docId ?? sel)) ?? toolDocs[0];
	const pdfs = toolDocs.filter(
		(d) => d.mime === "application/pdf" || /\.pdf$/i.test(d.name),
	);
	const linkedJob = selectedJob ?? reviewJobs.find((j) => j.docId === doc?.id);
	const selectedId = linkedJob?.id ?? doc?.id ?? "";
	const printOptions = linkedJob?.options ?? doc?.options;
	const isPdf =
		doc && (doc.mime === "application/pdf" || /\.pdf$/i.test(doc.name));
	const isPhoto = doc && /^data:image\/(?:jpeg|png);base64,/i.test(doc.dataUrl);
	const dataUrl = doc?.dataUrl;
	const info = pdfInfo?.dataUrl === dataUrl ? pdfInfo : undefined;
	const pages = info?.pages ?? doc?.pages ?? 0;
	const visiblePage = Math.min(previewPage, Math.max(1, pages));
	const historyReady = history.id === selectedId;
	const undoCount = historyReady ? history.count : 0;
	const canUndo = historyReady && history.canUndo;
	const originalPath =
		originalPathFor(linkedJob, doc) ??
		originalPathFor(
			linkedJob,
			doc,
			historyReady ? history.savedPath : undefined,
		);
	const canRestoreUpload =
		inTauri && historyReady && /\.(pdf|jpe?g|png)$/i.test(originalPath ?? "");
	const showOriginalInToolbar = !undoCount && canRestoreUpload;
	const mergeSources = mergeSel
		.map((id) => pdfs.find((file) => file.id === id))
		.filter((file): file is DocItem => Boolean(file));
	const base = (n: string) => n.replace(/\.[^.]+$/, "");
	useEffect(() => {
		sessionStorage.removeItem("pb.editRequest");
	}, []);
	useEffect(() => {
		if (!c.printing) setSel(selectedId);
	}, [c.printing, selectedId]);
	useEffect(() => {
		void selectedId;
		void pages;
		setRange("");
		setReorder("");
	}, [selectedId, pages]);
	useEffect(() => {
		void selectedId;
		setZoom(100);
		setPreviewPage(1);
		setShowSheets(false);
		setSheet(1);
		setMergeSel([]);
		setWatermark("DRAFT");
	}, [selectedId]);
	const reportHistory = useCallback(
		(revisions: PdfUndoPoint[]) =>
			setHistory({
				id: selectedId,
				count: revisions.length,
				canUndo:
					revisions.length > 1 ||
					(revisions.length === 1 && !revisions[0].resetOnly),
				savedPath: revisions[0]?.doc.savedPath,
			}),
		[selectedId],
	);
	useEffect(() => {
		if (!selectedId) return;
		let active = true;
		void readPdfHistory(selectedId)
			.then((revisions) => {
				if (active) reportHistory(revisions);
			})
			.catch((e) => {
				if (active) fail(e);
			});
		return () => {
			active = false;
		};
	}, [selectedId, reportHistory, fail]);
	useEffect(() => {
		if (!isPdf || !dataUrl) return;
		let active = true;
		void pdf
			.inspectPdf(pdf.dataUrlToBytes(dataUrl))
			.then((result) => {
				if (active) setPdfInfo({ dataUrl, ...result });
			})
			.catch(() => {
				if (active)
					setPdfInfo({
						dataUrl,
						error:
							"This PDF could not be opened for editing. It may be damaged or protected.",
					});
			});
		return () => {
			active = false;
		};
	}, [isPdf, dataUrl]);
	const currentRevision =
		doc && printOptions
			? { doc, title: linkedJob?.title ?? doc.name, options: printOptions }
			: undefined;
	const recordEdit = async (next: PdfRevision) => {
		if (!doc || !currentRevision) return;
		const revisions = await readPdfHistory(selectedId);
		// Keep the starting file and the four most recent undo points.
		const saved =
			revisions.length < 5
				? [...revisions, currentRevision]
				: [
						{ ...revisions[0], resetOnly: true },
						...revisions.slice(-3),
						currentRevision,
					];
		await c.applyPdfRevision(doc, next, selectedId, saved, linkedJob);
		reportHistory(saved);
	};
	const saveEdit = async (
		name: string,
		bytes: Uint8Array,
		options = printOptions,
	) => {
		if (!doc || !options) return;
		{
			const maxMb = Math.max(1, Number(c.settings.maxUploadMb) || 100);
			if (bytes.length > maxMb * 1048576)
				throw new Error(`The edited PDF exceeds the ${maxMb} MB file limit.`);
		}
		const [{ pages }, hash] = await Promise.all([
			pdf.inspectPdf(bytes),
			sha256(bytes.buffer as ArrayBuffer),
		]);
		await recordEdit({
			doc: {
				...doc,
				name,
				size: bytes.length,
				pages,
				mime: "application/pdf",
				hash,
				dataUrl: pdf.bytesToDataUrl(bytes),
			},
			title: name === doc.name ? (linkedJob?.title ?? name) : name,
			options,
		});
		setShowSheets(false);
		c.flash("File updated on Print requests.");
	};
	const restore = async (reset: boolean) => {
		if (!doc || !printOptions) return;
		const revisions = await readPdfHistory(selectedId);
		const previous = reset ? revisions[0] : revisions[revisions.length - 1];
		if (!previous || (!reset && previous.resetOnly)) return;
		const remaining = reset ? [] : revisions.slice(0, -1);
		await c.applyPdfRevision(doc, previous, selectedId, remaining, linkedJob);
		reportHistory(remaining);
		setRange("");
		setReorder("");
		setZoom(100);
		setShowSheets(false);
		c.flash(reset ? "PDF changes reset." : "Last PDF change undone.");
	};
	const restoreUpload = async () => {
		if (!doc || !originalPath || !printOptions) return;
		const original = await readOriginalDocument(originalPath);
		const ext = original.name.toLowerCase().split(".").pop();
		const mime =
			ext === "pdf"
				? "application/pdf"
				: ext === "png"
					? "image/png"
					: "image/jpeg";
		const dataUrl = `data:${mime};base64,${original.dataBase64}`;
		const bytes = pdf.dataUrlToBytes(dataUrl);
		const [details, hash] = await Promise.all([
			ext === "pdf" ? pdf.inspectPdf(bytes) : { pages: 1 },
			sha256(bytes.buffer as ArrayBuffer),
		]);
		const options = normalizePrintOptions(
			linkedJob?.customerOptions ?? doc.options,
		);
		if (
			hash === doc.hash &&
			original.name === doc.name &&
			JSON.stringify(options) === JSON.stringify(printOptions)
		) {
			c.flash("This request already has the uploaded file and settings.");
			return;
		}
		await c.applyPdfRevision(
			doc,
			{
				doc: {
					...doc,
					name: original.name,
					mime,
					size: bytes.length,
					pages: details.pages,
					dataUrl,
					hash,
					savedPath: originalPath,
				},
				title: original.name,
				options,
			},
			selectedId,
			[],
			linkedJob,
		);
		reportHistory([]);
		setRange("");
		setReorder("");
		setZoom(100);
		setShowSheets(false);
		c.flash("Uploaded file restored.");
	};
	const run = async (fn: () => Promise<void>) => {
		c.setEditingPdf(true);
		try {
			await fn();
		} catch (e) {
			c.fail(e);
		} finally {
			c.setEditingPdf(false);
		}
	};
	const effRange = pages === 1 ? "" : range.trim();
	const nUp = printOptions?.pagesPerSheet ?? 1;
	const arrangement = printOptions?.twoUpLayout;
	let rangeError = "",
		selectedPages: number[] = [],
		invalidPrintRange = false,
		printPages: number[] = [];
	if (isPdf && info?.pages) {
		try {
			if (effRange) selectedPages = parseRange(effRange, pages);
		} catch (e) {
			rangeError = e instanceof Error ? e.message : String(e);
		}
		try {
			if (nUp > 1 || printOptions?.pageRange)
				printPages = parseRange(printOptions?.pageRange ?? "", pages);
		} catch {
			invalidPrintRange = true;
		}
	}
	const selected = new Set(selectedPages);
	const editPageCount = selected.size || pages;
	const blockRange = busy || Boolean(rangeError);
	const togglePage = (page: number) => {
		setPreviewPage(page);
		const next = selected.has(page)
			? selectedPages.filter((number) => number !== page)
			: [...selectedPages, page];
		setRange(next.sort((a, b) => a - b).join(","));
	};
	const movePage = (from: number, to: number) => {
		if (
			!doc ||
			busy ||
			from < 1 ||
			from > pages ||
			to < 1 ||
			to > pages ||
			from === to
		)
			return;
		const order = Array.from({ length: pages }, (_, index) => index + 1);
		order.splice(from - 1, 1);
		order.splice(to - 1, 0, from);
		void run(async () => {
			await saveEdit(
				doc.name,
				await pdf.reorderPages(doc.dataUrl, order.join(",")),
			);
			setPreviewPage(to);
			setRange(String(to));
			setReorder("");
		});
	};
	const inSheetView = showSheets && nUp > 1;
	const sheets = Math.ceil(printPages.length / nUp);
	const visibleSheet = Math.min(sheet, Math.max(1, sheets));
	const sheetRange = inSheetView
		? printPages.slice((visibleSheet - 1) * nUp, visibleSheet * nUp).join(",")
		: "";
	const sheetKey = `${nUp}:${arrangement ?? ""}:${sheetRange}`;
	const currentSheet =
		sheetPreview?.source === dataUrl && sheetPreview?.key === sheetKey
			? sheetPreview
			: undefined;
	useEffect(() => {
		if (!dataUrl || !sheetRange) return;
		let active = true;
		void pdf
			.imposeForPrint(dataUrl, sheetRange, nUp, arrangement)
			.then((bytes) => {
				if (active)
					setSheetPreview({
						source: dataUrl,
						key: sheetKey,
						url: pdf.bytesToDataUrl(bytes),
					});
			})
			.catch((error) => {
				if (active)
					setSheetPreview({
						source: dataUrl,
						key: sheetKey,
						error:
							error instanceof Error
								? error.message
								: "Could not render the print sheet.",
					});
			});
		return () => {
			active = false;
		};
	}, [dataUrl, sheetRange, nUp, arrangement, sheetKey]);
	const rendered = usePdfDocument(
		isPdf ? (inSheetView ? currentSheet?.url : dataUrl) : undefined,
	);
	const changePrintLayout = (next: PrintOptions) => {
		if (!currentRevision) return;
		void run(async () => {
			await recordEdit({ ...currentRevision, options: next });
			setShowSheets(next.pagesPerSheet > 1);
			setSheet(1);
			setZoom(100);
		});
	};
	const previewNumber = inSheetView ? visibleSheet : visiblePage;
	const previewCount = inSheetView ? sheets : pages;
	const setPreviewNumber = inSheetView ? setSheet : setPreviewPage;

	return (
		<div className="page-container wide pdf-tools-page">
			<header className="home-header pdf-tools-header">
				<div className="home-header-text">
					<h1>{t("pdf.title")}</h1>
					<p className="home-sub">
						{t("pdf.subtitle")}
					</p>
				</div>
				{toolDocs.length > 0 && (
					<div className="home-header-actions">
						{reviewJobs.length + draftToolDocs.length > 1 && (
							<div className="select-wrap pdf-document-select">
								<select
									className="ui-select"
									aria-label="Select document"
									value={selectedId}
									disabled={busy || c.printing}
									onChange={(e) => setSel(e.target.value)}
								>
									{reviewJobs.map((j) => (
										<option key={j.id} value={j.id}>
											{j.title} · {j.token}
										</option>
									))}
									{draftToolDocs.map((d) => (
										<option key={d.id} value={d.id}>
											{d.name}
										</option>
									))}
								</select>
							</div>
						)}
						<button
							type="button"
							className="btn secondary"
							onClick={() => c.setPage("home")}
						>
							Print requests
						</button>
						<button
							type="button"
							className="btn"
							onClick={() => uploadRef.current?.click()}
						>
							Upload
						</button>
					</div>
				)}
			</header>

			<input
				ref={uploadRef}
				type="file"
				multiple
				accept=".pdf,.jpg,.jpeg,.png"
				hidden
				onChange={(e) => {
					const files = Array.from(e.currentTarget.files ?? []);
					e.currentTarget.value = "";
					if (files.length) void c.addFiles(files, "import");
				}}
			/>
			<div className="seg ph-subtabs pdf-tools-tabs" role="tablist" aria-label="PDF tools mode">
				<button
					type="button"
					role="tab"
					aria-selected={pdfTab === "edit"}
					className={pdfTab === "edit" ? "on" : ""}
					onClick={() => setPdfTab("edit")}
				>
					{t("pdf.editDoc")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={pdfTab === "idcard"}
					className={pdfTab === "idcard" ? "on" : ""}
					onClick={() => setPdfTab("idcard")}
				>
					{t("pdf.idCardTab")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={pdfTab === "passport"}
					className={pdfTab === "passport" ? "on" : ""}
					onClick={() => setPdfTab("passport")}
				>
					{t("pdf.passport")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={pdfTab === "cleanscan"}
					className={pdfTab === "cleanscan" ? "on" : ""}
					onClick={() => setPdfTab("cleanscan")}
				>
					{t("pdf.cleanScan")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={pdfTab === "mergenup"}
					className={pdfTab === "mergenup" ? "on" : ""}
					onClick={() => setPdfTab("mergenup")}
				>
					{t("pdf.mergeNup")}
				</button>
			</div>
			{pdfTab === "cleanscan" && (
				<Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading clean scan tool…</div>}>
					<CleanScanTool
						inDesktopApp={inTauri}
						fail={c.fail}
						onSavePdf={(url, name) => c.downloadCopy(url, name)}
						onAddToQueue={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.flash("Cleaned scan added to Print requests.");
						}}
						onPrintInApp={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.setPage("home");
						}}
					/>
				</Suspense>
			)}
			{pdfTab === "mergenup" && (
				<Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading merge &amp; N-up tool…</div>}>
					<MergeNUpTool
						inDesktopApp={inTauri}
						fail={c.fail}
						onSavePdf={(url, name) => c.downloadCopy(url, name)}
						onAddToQueue={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.flash("Merged N-up PDF added to Print requests.");
						}}
						onPrintInApp={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.setPage("home");
						}}
					/>
				</Suspense>
			)}
			{pdfTab === "passport" && (
				<Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading passport photo tool…</div>}>
					<PassportPhotoTool
						inDesktopApp={inTauri}
						fail={c.fail}
						onSavePdf={(url, name) => c.downloadCopy(url, name)}
						onAddToQueue={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.flash("Passport photo sheet added to Print requests.");
						}}
						onPrintInApp={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.setPage("home");
						}}
					/>
				</Suspense>
			)}
			{pdfTab === "idcard" && (
				<Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading ID card tool…</div>}>
					<IdCardSheetTool
						inDesktopApp={inTauri}
						fail={c.fail}
						onSavePdf={(url, name) => c.downloadCopy(url, name)}
						onAddToQueue={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
						}}
						onPrintInApp={async (bytes, name) => {
							await c.addFiles(
								[new File([bytes as BlobPart], name, { type: "application/pdf" })],
								"editor",
							);
							c.setPage("home");
						}}
					/>
				</Suspense>
			)}
			{pdfTab === "edit" && toolDocs.length === 0 && (
				<div className="pdf-tools-empty card section-card">
					<p className="pdf-tools-empty-title">{t("pdf.nothingToEdit")}</p>
					<p className="muted small pdf-tools-empty-hint">
						{t("pdf.nothingToEditHint")}
					</p>
					<div className="pdf-tools-empty-actions">
						<button
							type="button"
							className="btn"
							onClick={() => c.setPage("home")}
						>
							{t("pdf.openRequests")}
						</button>
						<button
							type="button"
							className="btn secondary"
							onClick={() => uploadRef.current?.click()}
						>
							{t("pdf.uploadFromPc")}
						</button>
					</div>
				</div>
			)}
			{pdfTab === "edit" && doc && (
				<div className="pdf-tools-workspace">
					<section
						className="panel panel-preview pdf-tools-preview"
						aria-label="Document preview"
					>
						<PanelHead
							title={doc.name}
							meta={
								linkedJob ? (
									<span className="count-badge muted">{linkedJob.token}</span>
								) : undefined
							}
							actions={
								<div className="row pdf-preview-actions">
									<button
										type="button"
										className="btn ghost small"
										title="Download"
										onClick={() => void c.downloadCopy(doc.dataUrl, doc.name)}
									>
										↓
									</button>
								</div>
							}
						/>
						<div className="panel-body preview-body">
							{isPdf && nUp > 1 && (
								<fieldset
									className="seg pdf-preview-modes"
									aria-label="PDF preview mode"
								>
									<button
										type="button"
										className={!showSheets ? "on" : ""}
										aria-pressed={!showSheets}
										disabled={busy}
										onClick={() => {
											setShowSheets(false);
											setZoom(100);
										}}
									>
										Document
									</button>
									<button
										type="button"
										className={showSheets ? "on" : ""}
										aria-pressed={showSheets}
										disabled={busy}
										onClick={() => {
											setShowSheets(true);
											setZoom(100);
										}}
									>
										Print sheets
									</button>
								</fieldset>
							)}
							<div
								className={
									"preview-frame pdf-tool-preview" + (busy ? " is-busy" : "")
								}
							>
								{busy && (
									<div className="pdf-tools-busy" aria-live="polite">
										Working…
									</div>
								)}
								{inSheetView ? (
									invalidPrintRange || currentSheet?.error ? (
										<p
											className="small print-range-error pdf-preview-status"
											role="alert"
										>
											{currentSheet?.error ??
												"The saved print range does not fit this document."}
										</p>
									) : (
										<PdfPagePreview
											key={`sheet:${doc.id}:${doc.hash}:${sheetKey}`}
											pdf={rendered?.pdf}
											loadFailed={rendered?.failed}
											name={`print sheet ${visibleSheet}`}
											zoom={zoom}
											page={1}
											fallback={
												currentSheet?.url && (
													<DocumentPreview
														doc={{
															...doc,
															name: `print sheet ${visibleSheet}`,
															dataUrl: currentSheet.url,
														}}
													/>
												)
											}
										/>
									)
								) : isPdf ? (
									<PdfPagePreview
										key={`${doc.id}:${doc.hash}`}
										pdf={rendered?.pdf}
										loadFailed={rendered?.failed}
										name={doc.name}
										zoom={zoom}
										page={visiblePage}
										fallback={<DocumentPreview doc={doc} />}
									/>
								) : (
									<DocumentPreview doc={doc} zoom={zoom} />
								)}
							</div>
							<div className="preview-foot">
								<span aria-live="polite">
									{inSheetView && printOptions ? (
										<>
											A4{" "}
											{isLandscapeTwoUp(printOptions)
												? "landscape"
												: "portrait"}{" "}
											· {nUp}-up · {sheets}{" "}
											{sheets === 1 ? "sheet side" : "sheet sides"}
										</>
									) : (
										<>
											{pages} {pages === 1 ? "page" : "pages"} ·{" "}
											{fmtSize(
												doc.size ||
													Math.floor(
														((doc.dataUrl.split(",")[1]?.length ?? 0) * 3) / 4,
													),
											)}
											{info?.dimensions && ` · ${info.dimensions}`}
										</>
									)}
								</span>
								<div className="row pdf-preview-controls">
									{isPdf && previewCount > 1 && (
										<fieldset
											className="row"
											aria-label={
												inSheetView ? "Preview sheets" : "Preview pages"
											}
										>
											<button
												type="button"
												className="btn small secondary"
												aria-label={
													inSheetView ? "Previous sheet" : "Previous page"
												}
												disabled={busy || previewNumber === 1}
												onClick={() => setPreviewNumber(previewNumber - 1)}
											>
												‹
											</button>
											<span aria-live="polite">
												{previewNumber} / {previewCount}
											</span>
											<button
												type="button"
												className="btn small secondary"
												aria-label={inSheetView ? "Next sheet" : "Next page"}
												disabled={busy || previewNumber === previewCount}
												onClick={() => setPreviewNumber(previewNumber + 1)}
											>
												›
											</button>
										</fieldset>
									)}
									<fieldset className="row" aria-label="Preview zoom">
										<button
											type="button"
											className="btn small secondary"
											aria-label="Zoom out"
											disabled={zoom === 25}
											onClick={() => setZoom((z) => Math.max(25, z - 25))}
										>
											−
										</button>
										<button
											type="button"
											className="btn small secondary"
											aria-label="Fit page"
											title="Fit page"
											onClick={() => setZoom(100)}
										>
											{zoom === 100 ? "Fit" : `${zoom}%`}
										</button>
										<button
											type="button"
											className="btn small secondary"
											aria-label="Zoom in"
											disabled={zoom === 200}
											onClick={() => setZoom((z) => Math.min(200, z + 25))}
										>
											+
										</button>
									</fieldset>
								</div>
							</div>
							{!inSheetView && isPdf && pages > 1 && !info?.error && (
								<PdfPageStrip
									pdf={rendered?.pdf}
									pages={pages}
									page={visiblePage}
									selected={selected}
									busy={busy || !info?.pages}
									onSelect={togglePage}
									onMove={movePage}
								/>
							)}
						</div>
					</section>

					<section className="panel panel-settings pdf-tools-panel">
						<PanelHead
							title="Edit tools"
							meta={
								busy ? (
									<span className="pill small blue">Working…</span>
								) : undefined
							}
						/>
						<div className="row pdf-edit-actions">
							<button
								type="button"
								className="btn small secondary"
								disabled={busy || !canUndo || c.printing}
								onClick={() => run(() => restore(false))}
							>
								Undo
							</button>
							<button
								key={showOriginalInToolbar ? "original" : "reset"}
								type="button"
								className="btn small secondary"
								disabled={
									busy || (!undoCount && !showOriginalInToolbar) || c.printing
								}
								onClick={() =>
									run(
										showOriginalInToolbar ? restoreUpload : () => restore(true),
									)
								}
							>
								{showOriginalInToolbar
									? "Restore uploaded file"
									: "Reset changes"}
							</button>
						</div>
						<div className="panel-body pdf-tools-scroll">
							{isPdf && !info && (
								<p className="small muted" role="status">
									Reading PDF pages…
								</p>
							)}
							{info?.error && (
								<p className="small print-range-error" role="alert">
									{info.error}
								</p>
							)}
							{invalidPrintRange && (
								<p className="small print-range-error">
									The saved print range no longer fits. Update it in print
									settings before sending.
								</p>
							)}
							{isPdf && info?.pages && (
								<>
									{printOptions && (
										<PdfToolSection title="Print layout">
											<fieldset
												className="seg nup-seg"
												aria-label="Pages per sheet when printing"
											>
												{([1, 2, 4] as const).map((n) => (
													<button
														key={n}
														type="button"
														className={nUp === n ? "on" : ""}
														disabled={busy}
														aria-pressed={nUp === n}
														onClick={() => {
															if (nUp !== n)
																changePrintLayout({
																	...printOptions,
																	pagesPerSheet: n,
																});
															else setShowSheets(n > 1);
														}}
													>
														{n === 1 ? "Normal" : `${n}-up`}
													</button>
												))}
											</fieldset>
											{nUp === 2 && (
												<TwoUpLayoutField
													value={arrangement}
													disabled={busy}
													onChange={(twoUpLayout) =>
														changePrintLayout({ ...printOptions, twoUpLayout })
													}
												/>
											)}
											<p className="small muted pdf-tool-hint">
												{nUp === 2 && isLandscapeTwoUp(printOptions)
													? "Two pages, left to right, on each landscape side. "
													: ""}
												This changes printing and leaves the PDF intact.
											</p>
											<p className="small muted pdf-tool-hint">
												Pages to print: {printOptions.pageRange || "All"}.
											</p>
											{(selected.size > 0 || printOptions.pageRange) && (
												<div className="row">
													{selected.size > 0 && (
														<button
															type="button"
															className="btn small secondary"
															disabled={
																blockRange ||
																printOptions.pageRange === effRange
															}
															onClick={() =>
																changePrintLayout({
																	...printOptions,
																	pageRange: effRange,
																})
															}
														>
															Print selected pages
														</button>
													)}
													{printOptions.pageRange && (
														<button
															type="button"
															className="btn small secondary"
															disabled={busy}
															onClick={() =>
																changePrintLayout({
																	...printOptions,
																	pageRange: "",
																})
															}
														>
															Print all pages
														</button>
													)}
												</div>
											)}
											{nUp > 1 && (
												<button
													type="button"
													className="btn small secondary"
													disabled={busy || invalidPrintRange}
													onClick={() =>
														run(async () => {
															const bytes = await pdf.preparePrintPdf(
																doc.dataUrl,
																printOptions,
															);
															await c.downloadCopy(
																pdf.bytesToDataUrl(bytes),
																`${base(doc.name)}-${nUp}-up.pdf`,
															);
														})
													}
												>
													Download print layout
												</button>
											)}
										</PdfToolSection>
									)}

									<PdfToolSection title="Pages">
										{pages > 1 && (
											<PageRangeField
												pages={pages}
												value={range}
												error={rangeError}
												busy={busy}
												onChange={setRange}
											/>
										)}
										{!rangeError && (
											<p
												className="small muted pdf-tool-hint"
												aria-live="polite"
											>
												{effRange
													? `${editPageCount} ${editPageCount === 1 ? "page" : "pages"} selected`
													: "Editing all pages. Select thumbnails or enter a range to edit fewer pages."}
											</p>
										)}
										<div className="pdf-tool-grid">
											<button
												type="button"
												className="btn secondary"
												disabled={blockRange}
												onClick={() =>
													run(async () =>
														saveEdit(
															doc.name,
															await pdf.rotatePdf(doc.dataUrl, effRange, 90),
														),
													)
												}
											>
												Rotate 90° CW
											</button>
											<button
												type="button"
												className="btn secondary"
												disabled={blockRange}
												onClick={() =>
													run(async () =>
														saveEdit(
															doc.name,
															await pdf.rotatePdf(doc.dataUrl, effRange, 270),
														),
													)
												}
											>
												Rotate 90° CCW
											</button>
											<button
												type="button"
												className="btn secondary"
												disabled={blockRange}
												onClick={() =>
													run(async () =>
														saveEdit(
															doc.name,
															await pdf.rotatePdf(doc.dataUrl, effRange, 180),
														),
													)
												}
											>
												Rotate 180°
											</button>
											{pages > 1 && (
												<>
													<button
														type="button"
														className="btn secondary"
														disabled={blockRange || editPageCount === pages}
														onClick={() =>
															run(async () =>
																saveEdit(
																	doc.name,
																	await pdf.extractPages(doc.dataUrl, effRange),
																),
															)
														}
													>
														Extract range
													</button>
													<button
														type="button"
														className="btn secondary"
														disabled={blockRange || editPageCount === pages}
														onClick={() =>
															run(async () =>
																saveEdit(
																	doc.name,
																	await pdf.deletePages(doc.dataUrl, effRange),
																),
															)
														}
													>
														Delete range
													</button>
													<button
														type="button"
														className="btn secondary"
														disabled={busy}
														onClick={() =>
															run(async () =>
																saveEdit(
																	doc.name,
																	await pdf.reversePageOrder(doc.dataUrl),
																),
															)
														}
													>
														Reverse all pages
													</button>
												</>
											)}
										</div>
										{pages > 1 && (
											<>
												<button
													type="button"
													className="btn secondary block"
													disabled={busy}
													onClick={() =>
														run(async () =>
															saveEdit(
																doc.name,
																await pdf.extractPages(doc.dataUrl, "1"),
															),
														)
													}
												>
													Keep first page only
												</button>
												<div className="field field--natural">
													<label htmlFor="pdf-page-order">Reorder pages</label>
													<input
														id="pdf-page-order"
														className="ui-input"
														value={reorder}
														disabled={busy}
														onChange={(e) => setReorder(e.target.value)}
														placeholder={`e.g. 2,1${pages > 2 ? ",3" : ""}${pages > 3 ? ",…" : ""}`}
														aria-describedby="pdf-page-order-hint"
													/>
													<p
														id="pdf-page-order-hint"
														className="small muted pdf-tool-hint"
													>
														List all {pages} pages once, in the new order.
													</p>
												</div>
												<button
													type="button"
													className="btn secondary block"
													disabled={busy || !reorder.trim()}
													onClick={() =>
														run(async () =>
															saveEdit(
																doc.name,
																await pdf.reorderPages(doc.dataUrl, reorder),
															),
														)
													}
												>
													Apply reorder
												</button>
											</>
										)}
									</PdfToolSection>

									<PdfToolSection title="File size" open={false}>
										<button
											type="button"
											className="btn secondary"
											disabled={busy}
											onClick={() =>
												run(async () => {
													const bytes = await pdf.compressPdf(doc.dataUrl);
													if (
														bytes.length >=
														pdf.dataUrlToBytes(doc.dataUrl).length
													) {
														c.flash(
															"Compression did not make this PDF smaller. No changes were made.",
														);
														return;
													}
													await saveEdit(doc.name, bytes);
												})
											}
										>
											Compress PDF
										</button>
									</PdfToolSection>

									<PdfToolSection title="Watermark">
										<div className="field field--natural">
											<label htmlFor="pdf-watermark">Text on pages</label>
											<input
												id="pdf-watermark"
												className="ui-input"
												value={watermark}
												disabled={busy}
												onChange={(e) => setWatermark(e.target.value)}
												placeholder="DRAFT"
											/>
										</div>
										<button
											type="button"
											className="btn secondary block"
											disabled={blockRange || !watermark.trim()}
											onClick={() =>
												run(async () =>
													saveEdit(
														doc.name,
														await pdf.watermarkPdf(
															doc.dataUrl,
															watermark,
															effRange,
														),
													),
												)
											}
										>
											Apply watermark
										</button>
									</PdfToolSection>
								<PdfToolSection title="Crop, numbers & stamp">
									<div className="field field--natural">
										<label htmlFor="pdf-crop">Crop margin each side (%)</label>
										<input id="pdf-crop" className="ui-input" type="number" min={1} max={44} value={cropPct} disabled={busy} onChange={(e) => setCropPct(Math.min(44, Math.max(1, Number(e.target.value) || 1)))} />
									</div>
									<div className="pdf-tool-grid">
										<button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => saveEdit(doc.name, await pdf.cropPdf(doc.dataUrl, cropPct)))}>Crop all pages</button>
										<button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => saveEdit(doc.name, await pdf.addPageNumbers(doc.dataUrl)))}>Add page numbers</button>
									</div>
									<div className="field field--natural">
										<label htmlFor="pdf-stamp">Stamp text</label>
										<input id="pdf-stamp" className="ui-input" value={stamp} disabled={busy} onChange={(e) => setStamp(e.target.value)} placeholder="COPY / shop name" />
									</div>
									<div className="pdf-tool-grid">
										<button type="button" className="btn secondary" disabled={busy || !stamp.trim()} onClick={() => run(async () => saveEdit(doc.name, await pdf.addTextStamp(doc.dataUrl, stamp, "top")))}>Stamp top</button>
										<button type="button" className="btn secondary" disabled={busy || !stamp.trim()} onClick={() => run(async () => saveEdit(doc.name, await pdf.addTextStamp(doc.dataUrl, stamp, "bottom")))}>Stamp bottom</button>
									</div>
									<p className="small muted">Original is kept in undo history. Freehand drawing/annotation is not available.</p>
								</PdfToolSection>
								</>
							)}

							{doc.mime.startsWith("image") && !isPhoto && (
								<p className="small muted">
									Photo layouts support JPG and PNG files.
								</p>
							)}
							{isPhoto && (
								<PdfToolSection title="Photo layouts">
									<div className="pdf-tool-grid">
										<button
											type="button"
											className="btn secondary"
											disabled={busy}
											onClick={() =>
												run(async () =>
													saveEdit(
														`${base(doc.name)}.pdf`,
														await pdf.imageToPdf(doc.dataUrl),
													),
												)
											}
										>
											Image → PDF (A4)
										</button>
										<button
											type="button"
											className="btn secondary"
											disabled={busy}
											onClick={() =>
												run(async () =>
													saveEdit(
														doc.name,
														await pdf.passportSheet(doc.dataUrl),
													),
												)
											}
										>
											Passport sheet (×8)
										</button>
										<button
											type="button"
											className="btn secondary"
											disabled={busy}
											onClick={() =>
												run(async () =>
													saveEdit(
														doc.name,
														await pdf.idCardSheet(doc.dataUrl),
													),
												)
											}
										>
											ID card (front + back)
										</button>
									</div>
								</PdfToolSection>
							)}

							{isPdf && info?.pages && pdfs.length > 1 && (
								<PdfToolSection title="Merge PDFs" open={false}>
									<p className="small muted pdf-tool-hint">
										Append other PDFs to this file in the order you select them.
									</p>
									<div className="pdf-merge-list">
										{pdfs
											.filter((d) => d.id !== doc.id)
											.map((d) => (
												<label key={d.id} className="pdf-merge-row">
													<input
														type="checkbox"
														checked={mergeSel.includes(d.id)}
														disabled={busy}
														onChange={(e) =>
															setMergeSel(
																e.target.checked
																	? [...mergeSel, d.id]
																	: mergeSel.filter((x) => x !== d.id),
															)
														}
													/>
													<span className="pdf-merge-name" title={d.name}>
														{d.name}
													</span>
													<span className="small muted">{d.pages} pg</span>
												</label>
											))}
									</div>
									<button
										type="button"
										className="btn block"
										disabled={busy || !mergeSources.length}
										onClick={() =>
											run(async () => {
												await saveEdit(
													doc.name,
													await pdf.mergePdfs(
														[doc, ...mergeSources].map((d) => d.dataUrl),
													),
												);
												setMergeSel([]);
											})
										}
									>
										Merge into this file
									</button>
								</PdfToolSection>
							)}

							<div className="pdf-tools-footer">
								{undoCount > 0 && canRestoreUpload && (
									<button
										type="button"
										className="btn secondary"
										disabled={busy || c.printing}
										onClick={() => run(restoreUpload)}
									>
										Restore uploaded file
									</button>
								)}
								{linkedJob && (
									<button
										type="button"
										className="btn secondary"
										disabled={busy}
										onClick={() => c.focusRequestOnHome(linkedJob.id)}
									>
										Open request
									</button>
								)}
								<button
									type="button"
									className="btn secondary"
									disabled={busy}
									onClick={() => void c.downloadCopy(doc.dataUrl, doc.name)}
								>
									Download copy
								</button>
								<button
									type="button"
									className="btn secondary danger"
									disabled={busy}
									onClick={() => {
										if (linkedJob) {
											void run(async () => {
												await c.cancelPrintRequest(linkedJob.id);
												c.focusRequestOnHome(linkedJob.id);
											});
										} else if (
											window.confirm(`Remove "${doc.name}" from pending?`)
										) {
											c.removePendingDoc(doc.id);
										}
									}}
								>
									{linkedJob ? "Reject request" : "Remove from list"}
								</button>
							</div>
							<p className="small muted pdf-tools-note">
								Edits update the pending file on Print requests.{" "}
								<a href={pdfjsLicense} target="_blank" rel="noreferrer">
									PDF.js license
								</a>
							</p>
						</div>
						{linkedJob && (
							<div className="pdf-print-actions">
								<button
									type="button"
									className="btn block"
									aria-haspopup="dialog"
									disabled={busy || c.printing || !(isPhoto || info?.pages)}
									onClick={() => c.openPrintSettings(linkedJob.id)}
								>
									Send to print
								</button>
							</div>
						)}
					</section>
				</div>
			)}
		</div>
	);
}

/** Top services highlighted on the customer upload page: pinned (★) first, then the next enabled services in order. */
function topServiceIds(settings: Settings): Set<string> {
	const count = settings.featuredServiceCount === 4 ? 4 : 2;
	const enabled = (settings.services ?? []).filter((x) => x.enabled);
	const ordered = [...enabled.filter((x) => x.featured), ...enabled.filter((x) => !x.featured)];
	return new Set(ordered.slice(0, count).map((x) => x.id));
}

function FeaturedServicesControl({ c }: { c: Ctx }) {
	const count = c.settings.featuredServiceCount === 4 ? 4 : 2;
	const enabled = (c.settings.services ?? []).filter((x) => x.enabled);
	const pinned = enabled.filter((x) => x.featured).length;
	const shown = topServiceIds(c.settings);
	const names = enabled.filter((x) => shown.has(x.id)).map((x) => x.name);
	return (
		<div className="card section-card featured-services-card">
			<div className="featured-services-row">
				<div>
					<strong>Upload page highlight</strong>
					<p className="muted small">
						Choose how many top services customers see on the upload page. Tap ☆ on a service to pin it.
					</p>
				</div>
				<div className="seg featured-count-seg" role="group" aria-label="Upload page highlight">
					{([2, 4] as const).map((n) => (
						<button
							key={n}
							type="button"
							className={count === n ? "on" : ""}
							aria-pressed={count === n}
							onClick={() => c.patch({ featuredServiceCount: n })}
						>
							{n} top services
						</button>
					))}
				</div>
			</div>
			<p className="muted small featured-services-summary">
				{names.length
					? `Shown on upload page: ${names.join(", ")}${
							pinned === 0
								? " (first enabled services — pin ☆ to choose)"
								: pinned < count
									? " (remaining spots filled in order)"
									: ""
						}`
					: "No services are enabled yet."}
			</p>
		</div>
	);
}

function updateServiceRate(s: ServiceDef, value: string): ServiceDef {
	if (s.id === TYPING_SERVICE_ID && !s.custom) {
		const rate = parseTypingRate(value);
		const mode: "page" | "flat" = s.unit === "page" ? "page" : "flat";
		const prev = s.typing ?? { defaultMode: mode, perPage: null, flat: null };
		return {
			...s,
			price: rate ?? 0,
			typing: {
				...prev,
				defaultMode: mode,
				...(mode === "page" ? { perPage: rate } : { flat: rate }),
			},
		};
	}
	return { ...s, price: Math.max(0, Number(value) || 0) };
}

function Services(c: Ctx & { embedded?: boolean; onEdit?: (svc: ServiceDef) => void }) {
	const rateId = useId();
	const { t } = useI18n();
	const body = (
		<>
			<FeaturedServicesControl c={c} />
			<div className="grid services-grid">
				{c.settings.services.map((s) => (
					<div className="card section-card service-card" key={s.id}>
						<div className="spread">
							<h3>{s.name}</h3>
							<div className="service-head-actions">
							{s.enabled && (
								<button
									type="button"
									className={`service-star` + (s.featured ? " on" : "")}
									aria-pressed={Boolean(s.featured)}
									aria-label={s.featured ? `Unpin ` + s.name + ` from top services` : `Pin ` + s.name + ` as a top service`}
									title={s.featured ? "Pinned as a top service on the customer upload page" : "Pin as a top service on the customer upload page"}
									onClick={() =>
										c.patch({
											services: c.settings.services.map((x) =>
												x.id === s.id ? { ...x, featured: !x.featured } : x,
											),
										})
									}
								>
									<span aria-hidden="true">{s.featured ? "★" : "☆"}</span>
								</button>
							)}
							{c.onEdit && (
								<button
									type="button"
									className="service-icon-btn"
									aria-label={"Edit " + s.name}
									title={"Edit " + s.name}
									onClick={() => c.onEdit?.(s)}
								>
									<Pencil size={16} aria-hidden="true" />
								</button>
							)}
							<Toggle
								label={s.name}
								on={s.enabled}
								onChange={(v) =>
									c.patch({
										services: c.settings.services.map((x) =>
											x.id === s.id ? { ...x, enabled: v } : x,
										),
									})
								}
							/>
							</div>
						</div>
						{s.enabled && topServiceIds(c.settings).has(s.id) && (
							<span className="service-top-hint">Shown on upload page</span>
						)}
						<p className="muted small">{s.hint}</p>
						{s.variants && s.variants.length > 0 ? (
							<>
								<ul className="service-variant-chips" aria-label={s.name + " types and sizes"}>
									{s.variants.slice(0, 3).map((v) => (
										<li key={v.id}>
											{v.label} · ₹{v.price}
										</li>
									))}
									{s.variants.length > 3 && (
										<li className="more">+{s.variants.length - 3} more</li>
									)}
								</ul>
								<div className="service-rate-row service-from-row">
									<span className="service-rate-label">From</span>
									<strong className="service-from-price">₹{serviceMinPrice(s)}</strong>
									<button
										type="button"
										className="service-edit-link"
										onClick={() => c.onEdit?.(s)}
									>
										Edit options
									</button>
								</div>
							</>
						) : (
						<div className="service-rate-row">
							<label className="service-rate-label" htmlFor={rateId + "-" + s.id}>
								Rate
							</label>
							<div className="service-rate-input">
								<span aria-hidden="true">₹</span>
								<input
									id={rateId + "-" + s.id}
									type="number"
									min={0}
									step="0.5"
									inputMode="decimal"
									aria-label={s.name + " rate per " + s.unit}
									value={s.id === TYPING_SERVICE_ID && !s.custom && s.typing
										? (s.typing.defaultMode === "flat" && s.unit === "job" ? s.typing.flat : s.unit === "page" ? s.typing.perPage : s.typing.flat) ?? ""
										: s.price}
									placeholder={s.id === TYPING_SERVICE_ID && !s.custom ? t("typing.notSet") : undefined}
									onChange={(e) =>
										c.patch({
											services: c.settings.services.map((x) =>
												x.id === s.id
													? updateServiceRate(x, e.target.value)
													: x,
											),
										})
									}
								/>
							</div>
							<span className="service-rate-unit">/ {s.unit}</span>
						</div>
						)}
					</div>
				))}
			</div>
		</>
	);
	return c.embedded ? (
		body
	) : (
		<Head
			title="Internet Shop Services"
			sub="Choose which services appear on your customer upload page and set your rates."
		>
			{body}
		</Head>
	);
}

function Pricing(c: Ctx & { embedded?: boolean }) {
	const s = c.settings;
	const priceId = useId();
	const num = (
		k:
			| "bwRate"
			| "colourRate"
			| "bwDuplexRate"
			| "colourDuplexRate"
			| "minimumOrder",
		label: string,
	) => (
		<div className="field">
			<label htmlFor={priceId + "-" + k}>{label}</label>
			<input
				id={priceId + "-" + k}
				type="number"
				min={0}
				step="0.5"
				value={s[k]}
				onChange={(e) => c.patch({ [k]: Number(e.target.value) || 0 })}
			/>
		</div>
	);
	const body = (
		<>
			<div className="card section-card toolbar-card">
				<div className="spread">
					<div>
						<h2 style={{ margin: 0 }}>Enable pricing & billing</h2>
						<div className="muted small">
							{s.pricingEnabled
								? "Customers see prices; billing and reports show amounts."
								: "OFF: no prices anywhere. Just upload, view, download, edit, print."}
						</div>
					</div>
					<Toggle
						label="Enable pricing"
						on={s.pricingEnabled}
						onChange={(v) => c.patch({ pricingEnabled: v })}
					/>
				</div>
			</div>
			{s.pricingEnabled && (
				<div className="card section-card print-rates-card">
					<h2>Print paper rates (A4)</h2>
					<div className="print-rates-grid">
						{num("bwRate", "B&W single-sided / page")}
						{num("bwDuplexRate", "B&W double-sided / sheet")}
						{num("colourRate", "Colour single-sided / page")}
						{num("colourDuplexRate", "Colour double-sided / sheet")}
						{num("minimumOrder", "Minimum order (₹)")}
					</div>
					<p className="small muted print-rates-note">
						A3 = 2× A4 · Legal = 1.5× · A5 = 0.6×. Changes show on the
						customer page right away — no restart needed.
					</p>
				</div>
			)}
		</>
	);
	return c.embedded ? (
		body
	) : (
		<Head
			title="Pricing & Billing"
			sub="Optional. Start without pricing — turn it on only if your shop wants in-app rates and billing."
		>
			{body}
		</Head>
	);
}

function Printers(c: Ctx & { embedded?: boolean }) {
	const { t } = useI18n();
	const [busy, setBusy] = useState(false);
	const list = c.printers;
	const { refreshPrinters, flash, fail } = c;
	const detect = useCallback(async () => {
		if (!inTauri) {
			await refreshPrinters();
			return;
		}
		setBusy(true);
		try {
			const p = await refreshPrinters();
			flash(
				p.length
					? p.length + " printer(s) detected."
					: "No printers found. Check the printer is on and connected.",
			);
		} catch (e) {
			fail(e);
		} finally {
			setBusy(false);
		}
	}, [refreshPrinters, flash, fail]);
	useEffect(() => {
		void detect();
	}, [detect]);
	const body = (
		<div className="card section-card">
			<div className="spread">
				<h2 className="card-title" style={{ margin: 0 }}>
					{t("printers.connected")}
				</h2>
				<button type="button" className="btn secondary" disabled={busy} onClick={() => void detect()}>
					{busy ? t("common.loading") : t("printers.detectAgain")}
				</button>
			</div>
			{!inTauri && (
				<div className="notice" style={{ margin: "12px 0" }}>
					{t("printers.browserSample")}
				</div>
			)}
			<p className="small muted printers-helper printers-helper-top">
				{t("printers.autoHint")}
			</p>
			{list.length === 0 ? (
				<p className="small muted">No printers found. Check the printer is on and connected.</p>
			) : (
				<ul className="printer-cards">
					{list.map((p) => {
						const v = printerView(c.settings.printerRules, c.printRuntime, p.name);
						const rule = ruleFor(c.settings.printerRules, p.name);
						return (
							<li key={p.name} className={"printer-card " + v.kind}>
								<div className="printer-card-head">
									<span className="printer-card-icon" aria-hidden="true">
										<PrinterIcon size={20} />
									</span>
									<div className="printer-card-title">
										<strong title={p.name}>{p.name}</strong>
										<span className={"printer-chip-state " + v.kind}>
											<span className="pdot" aria-hidden="true" />
											{v.label}
											{v.queued > 0 && <span className="printer-queued"> · +{v.queued} queued</span>}
										</span>
									</div>
									{p.is_default && <span className="pill blue">{t("printers.defaultStar")}</span>}
								</div>
								<div className="printer-card-controls">
									<div className="printer-control">
										<span className="printer-control-label">{t("printers.useFor")}</span>
										<PrinterRoleSeg
											name={p.name}
											value={rule.role}
											onChange={(role) => c.setPrinterRule(p.name, { role })}
										/>
									</div>
									<div className="printer-control printer-power">
										<span className="printer-control-label">{t("printers.power")}</span>
										<span className="printer-switch">
											<Toggle
												label={(rule.enabled ? "Turn off " : "Turn on ") + p.name}
												on={rule.enabled}
												onChange={(on) => c.setPrinterRule(p.name, { enabled: on })}
											/>
											<span className={"printer-switch-text " + (rule.enabled ? "on" : "off")}>
												{rule.enabled ? t("common.on") : t("common.off")}
											</span>
										</span>
									</div>
								</div>
							</li>
						);
					})}
				</ul>
			)}
			<p className="small muted printers-helper">
				{t("printers.installedHint")}
			</p>
		</div>
	);
	return c.embedded ? (
		body
	) : (
		<Head
			title="Printers"
			sub="Detected from this computer (Windows spooler / macOS CUPS). Existing printers only — no new hardware."
		>
			{body}
		</Head>
	);
}

const PORTAL_WEB = "http://95.217.40.106:8810";

function TestPortal({ c }: { c: Ctx }) {
	const [apiLine, setApiLine] = useState("…");
	useEffect(() => {
		if (!apiConfigured) {
			setApiLine("Set VITE_API_URL in .env");
			return;
		}
		void pingApi().then((r) =>
			setApiLine(r.ok ? "Reachable" : r.message || "Unreachable"),
		);
	}, []);
	const screens: { page: Page; label: string; browser: string; app: string }[] =
		[
			{
				page: "home",
				label: "Print requests",
				browser: "UI + sample data",
				app: "QR, print, queue",
			},
			{
				page: "files",
				label: "Files",
				browser: "Local files",
				app: "Local files",
			},
			{
				page: "transfer",
				label: "Transfer / QR",
				browser: "UI only",
				app: "Customer receive",
			},
			{ page: "pdf", label: "PDF tools", browser: "Most tools", app: "Full" },
			{
				page: "devices",
				label: "Devices & printers",
				browser: "Sample printers",
				app: "Real printers",
			},
			...(c.settings.shopMode
				? [
						{
							page: "shop" as Page,
							label: "Services",
							browser: "If enabled in settings",
							app: "Services & prices",
						},
					]
				: []),
			{ page: "settings", label: "Settings", browser: "Yes", app: "Yes" },
		];
	return (
		<Head
			title="Feature checklist"
			sub="Portal to open every screen and see what needs the installed desktop app."
			wide
		>
			<div className="portal-grid">
				<section className="card portal-card">
					<h2 className="card-title">Test environment</h2>
					<dl className="portal-facts">
						<div className="portal-fact">
							<dt>API</dt>
							<dd>
								<code>{apiDisplayUrl || "not set"}</code> ·{" "}
								<span
									className={
										"pill " + (apiLine === "Reachable" ? "green" : "amber")
									}
								>
									{apiLine}
								</span>
							</dd>
						</div>
						<div className="portal-fact">
							<dt>Website</dt>
							<dd>
								<a href={PORTAL_WEB} target="_blank" rel="noreferrer">
									{PORTAL_WEB}
								</a>{" "}
								— marketing & account
							</dd>
						</div>
						<div className="portal-fact">
							<dt>Login</dt>
							<dd>Your PrintHub account email &amp; password</dd>
						</div>
						<div className="portal-fact">
							<dt>Session</dt>
							<dd>
								{inTauri
									? "Desktop app"
									: "Browser preview (QR & print need installed app)"}
							</dd>
						</div>
					</dl>
				</section>
				<section className="card portal-card portal-wide">
					<h2 className="card-title">Screens</h2>
					<div className="table-wrap">
						<table className="data-table portal-table">
							<thead>
								<tr>
									<th>Area</th>
									<th>Browser preview</th>
									<th>Desktop app</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{screens.map((row) => (
									<tr key={row.page}>
										<td>
											<strong>{row.label}</strong>
										</td>
										<td className="muted small">{row.browser}</td>
										<td className="muted small">{row.app}</td>
										<td>
											<button
												type="button"
												className="btn small secondary"
												onClick={() => c.setPage(row.page)}
											>
												Open
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<p className="small muted portal-foot">
						Full flow (customer QR → print → collect): use{" "}
						<strong>npm run tauri:dev</strong> or a release build on a shop PC.
						See <code>docs/FEATURE_PORTAL.md</code> in the repo.
					</p>
				</section>
			</div>
		</Head>
	);
}

function downloadText(name: string, text: string, type = "text/csv") {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([text], { type }));
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const inRange = (j: Job, from: number) => j.createdAt >= from;
function jobsCsv(jobs: Job[], pricing: boolean): string {
	const esc = (v: unknown) => {
		const raw = String(v ?? "");
		const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
		return `"${safe.replaceAll('"', '""')}"`;
	};
	const rows = jobs.map((j) => [j.token, j.requestNo, j.title, j.kind, j.status, j.pages, pricing ? j.amount : "", j.paid ? "paid" : pricing ? "unpaid" : "", j.paymentMethod ?? "", new Date(j.createdAt).toISOString(), ...(() => {
		const ty = typingTotalsForJob(j);
		const notes = (j.walkInItems ?? []).filter((it) => it.serviceId === TYPING_SERVICE_ID && it.note).map((it) => it.note).join("; ");
		return [pricing ? ty.amount : "", ty.pages, notes];
	})()].map(esc).join(","));
	return ["token,request_no,title,kind,status,pages,amount,payment,method,created_at,typing_dtp_amount,typing_dtp_pages,typing_dtp_notes", ...rows].join("\n");
}
function receiptText(settings: Settings, j: Job): string {
	return [settings.shopName || "PrintHub shop", settings.address, settings.phone, "--------------------------------",
		`Token: ${j.token}  Request: ${j.requestNo}`, `Job: ${j.title}`, `Status: ${STATUS[j.status].label}`,
		`Date: ${new Date(j.createdAt).toLocaleString()}`, `Amount: ₹${j.amount}`,
		j.paid ? `Paid${j.paymentMethod ? ` (${j.paymentMethod.toUpperCase()})` : ""}` : "Unpaid",
		settings.upiId ? `UPI: ${settings.upiId}` : "", "--------------------------------", settings.receiptFooter || "Thank you."].filter(Boolean).join("\n");
}
const fmtRs = (n: number) => "₹" + (Number.isInteger(n) ? String(n) : n.toFixed(2));
function computeServiceJobAmount(settings: Settings, j: Job): number {
	const svc = settings.services.find((sv) => sv.id === j.serviceId);
	if (svc?.id === TYPING_SERVICE_ID && !svc.custom && svc.typing) {
		return svc.unit === "job" ? svc.price : Math.round(svc.price * Math.max(1, j.pages) * 100) / 100;
	}
	return (svc?.price ?? 0) * Math.max(1, j.pages);
}
function computeJobAmount(settings: Settings, j: Job): number {
	return j.kind === "print"
		? quote(settings, pagesToPrint(j.pages, j.options?.pageRange ?? ""), j.options ?? defaultOptions) +
				requestedServicesTotal(settings, j.requestedServices)
		: computeServiceJobAmount(settings, j);
}
function payStamp(c: Ctx) {
	return {
		...(c.activeWorker
			? { actedByStaffId: c.activeWorker.id, actedByStaffName: c.activeWorker.name }
			: {}),
		stationName: c.stationLabel,
		updatedAt: Date.now(),
	};
}
const isHubStation = (c: Ctx) =>
	c.settings.shopRole === "station" && Boolean(c.settings.hubUrl && c.settings.hubToken);
/** Marks one bill paid / unpaid. The phone pay board (/api/pay) follows the jobs list automatically. */
function markPaid(c: Ctx, j: Job, paid: boolean, method?: "cash" | "upi", amount?: number) {
	const stamp = payStamp(c);
	if (!paid || j.paymentMethod === "khata") {
		c.removeKhataChargeForJob(j.id);
	}
	const patchJob = (y: Job): Job =>
		y.id === j.id
			? {
					...y,
					paid,
					paymentMethod: paid ? method : undefined,
					khataAccountId: undefined,
					khataAccountName: undefined,
					...(paid && amount && amount > 0 && !(y.amount > 0) ? { amount } : {}),
					...stamp,
				}
			: y;
	if (isHubStation(c)) {
		const action = paid ? (method === "upi" ? "paid_upi" : "paid_cash") : "undo_paid";
		void hubJobAction(c.settings.hubUrl!, c.settings.hubToken!, j.id, {
			action,
			staffId: c.activeWorker?.id,
			staffName: c.activeWorker?.name,
			stationName: c.stationLabel,
		})
			.then((res) => {
				if (res.conflict) {
					c.flash(res.message || "Already updated by another counter.");
					return;
				}
				return c.setJobs((x) => x.map(patchJob));
			})
			.catch(c.fail);
		return;
	}
	void c.setJobs((x) => x.map(patchJob)).catch(c.fail);
}
/** Marks many bills in one write. Resolves with the ids that were actually updated. */
async function markManyPaid(c: Ctx, targets: Job[], paid: boolean, method: "cash" | "upi" = "cash"): Promise<string[]> {
	if (!targets.length) return [];
	const stamp = payStamp(c);
	let okIds = targets.map((j) => j.id);
	if (isHubStation(c)) {
		const action = paid ? (method === "upi" ? "paid_upi" : "paid_cash") : "undo_paid";
		const results = await Promise.all(
			targets.map((j) =>
				hubJobAction(c.settings.hubUrl!, c.settings.hubToken!, j.id, {
					action,
					staffId: c.activeWorker?.id,
					staffName: c.activeWorker?.name,
					stationName: c.stationLabel,
				})
					.then((res) => (res.conflict ? null : j.id))
					.catch(() => null),
			),
		);
		okIds = results.filter((x): x is string => Boolean(x));
		if (okIds.length < targets.length)
			c.flash((targets.length - okIds.length) + " bill(s) were already updated by another counter.");
	}
	const set = new Set(okIds);
	await c.setJobs((x) =>
		x.map((y) =>
			set.has(y.id) ? { ...y, paid, paymentMethod: paid ? method : undefined, ...stamp } : y,
		),
	);
	return okIds;
}
/** One click: every unpaid printed/completed bill becomes Paid · CASH, with an Undo toast. */
function bulkMarkPrintedPaid(c: Ctx, targets: Job[]) {
	if (!targets.length) return;
	void markManyPaid(c, targets, true, "cash")
		.then((done) => {
			if (!done.length) return;
			const doneSet = new Set(done);
			c.flash("Marked " + done.length + " printed bill" + (done.length === 1 ? "" : "s") + " as Paid (Cash)", {
				label: "Undo",
				run: () => {
					void markManyPaid(c, targets.filter((j) => doneSet.has(j.id)), false)
						.then(() => c.flash("Undid " + done.length + " bill" + (done.length === 1 ? "" : "s") + " — back to Unpaid."))
						.catch(c.fail);
				},
			});
		})
		.catch(c.fail);
}

function Billing(c: Ctx & { embedded?: boolean }) {
	const { t } = useI18n();
	const [billingTab, setBillingTab] = useState<"bills" | "khata">("bills");
	const [q, setQ] = useState("");
	const khataDue = useMemo(
		() => totalOutstanding(c.khataAccounts, c.khataEntries),
		[c.khataAccounts, c.khataEntries],
	);
	const [payF, setPayF] = useState("all");
	const [collect, setCollect] = useState<Job | null>(null);
	const [payQr, setPayQr] = useState("");
	const [walkInOpen, setWalkInOpen] = useState(false);
	const [walkInTyping, setWalkInTyping] = useState(false);
	const [waBillJob, setWaBillJob] = useState<Job | null>(null);
	const [gstJob, setGstJob] = useState<Job | null>(null);

	const handleSaveWalkInBill = (res: WalkInBillResult): Job => {
		const summaryTitle = res.items
			.map((it) => (it.qty > 1 ? `${it.name} ×${it.qty}` : it.name))
			.join(", ");
		const isPaid = res.paymentMethod !== "unpaid";
		const newJob: Job = {
			id: uid(),
			requestNo: nextRequestNo(),
			token: newToken(c.jobs.map((x) => x.token)),
			title: summaryTitle,
			kind: "service",
			status: "collected",
			pages: res.items.reduce((s, it) => s + (it.typingPages ?? it.qty), 0),
			amount: res.total,
			createdAt: Date.now(),
			paid: isPaid,
			...(isPaid ? { paymentMethod: res.paymentMethod as PaymentMethod } : {}),
			...(res.khataAccount
				? {
						khataAccountId: res.khataAccount.id,
						khataAccountName: res.khataAccount.name,
					}
				: {}),
			...(res.customerName ? { customerName: res.customerName } : {}),
			...(res.customerPhone ? { customerPhone: res.customerPhone } : {}),
			walkInItems: res.items,
			note: "Walk-in counter bill",
			...payStamp(c),
		};
		c.setJobs((prev) => [newJob, ...prev]);
		if (res.paymentMethod === "khata" && res.khataAccount) {
			c.chargeJobToKhata(newJob, res.khataAccount, res.total);
		} else {
			const methodLabel =
				res.paymentMethod === "upi"
					? "UPI"
					: res.paymentMethod === "cash"
						? "Cash"
						: "Unpaid";
			c.flash(`Walk-in bill ${newJob.token} saved (${fmtRs(res.total)} · ${methodLabel})`);
		}
		return newJob;
	};

	const jobPhone = (j: Job): string => {
		if (j.customerPhone?.trim()) return j.customerPhone.trim();
		if (j.khataAccountId) {
			const acc = c.khataAccounts.find((a) => a.id === j.khataAccountId);
			if (acc?.phone?.trim()) return acc.phone.trim();
		}
		return "";
	};

	const handleBillWhatsApp = async (j: Job) => {
		const rawPhone = jobPhone(j);
		const norm = normalizeIndianMobile(rawPhone);
		if (!norm) {
			setWaBillJob(j);
			return;
		}
		const msg = formatBillWhatsAppMessage(c.settings, j);
		const res = await openWhatsApp(norm, msg);
		if (!res.ok) {
			c.flash(res.error);
			return;
		}
		c.flash(`Opened WhatsApp bill for ${j.token}`);
	};
	const collectReady = upiCounterReady(c.settings);
	const showMerchantQr = collectShowsMerchantQr(c.settings);
	const hasDynamicId = validUpiId(c.settings.upiId ?? "");
	const payUri = collect && !showMerchantQr
		? upiPayUri({
				pa: c.settings.upiId ?? "",
				pn: c.settings.shopName,
				am: collect.amount,
				tn: `PrintHub ${collect.token}`,
				tr: collect.token,
			})
		: null;
	useEffect(() => {
		if (!payUri) {
			setPayQr("");
			return;
		}
		let live = true;
		QRCode.toDataURL(payUri, { width: 240, margin: 1 })
			.then((url) => {
				if (live) setPayQr(url);
			})
			.catch(() => {
				if (live) setPayQr("");
			});
		return () => {
			live = false;
		};
	}, [payUri]);
	const trackOn = c.settings.paymentTrackingEnabled !== false;
	const printedUnpaid = useMemo(
		() => (trackOn ? printedUnpaidJobs(c.jobs) : []),
		[trackOn, c.jobs],
	);
	const allBills = useMemo(() => {
		const query = q.trim().toLowerCase();
		return c.jobs.filter(
			(j) =>
				isBillableJob(j) &&
				(payF === "all" || (payF === "paid") === Boolean(j.paid)) &&
				`${j.token} ${j.requestNo} ${j.title}`.toLowerCase().includes(query),
		);
	}, [c.jobs, payF, q]);
	const billingPager = usePagination(allBills, BILLING_PAGE_SIZE, q.trim().toLowerCase()+"|"+payF);
	const bills = billingPager.pageItems;
	const sum = (from: number, pred: (j: Job) => boolean = () => true) =>
		c.jobs.filter((j) => isBillableJob(j) && inRange(j, from) && pred(j)).reduce((a, j) => a + j.amount, 0);
	const monthStart = (() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); })();
	const billActions = (j: Job) => (
		<div className="row">
			{!j.paid && collectReady && <button type="button" className="btn small" onClick={() => setCollect(j)}>{t("billing.collectUpi")}</button>}
			{!j.paid && (["cash", "upi"] as const).map((m) => <button key={m} type="button" className="btn small" onClick={() => markPaid(c, j, true, m)}>Paid {m.toUpperCase()}</button>)}
			{!j.paid && trackOn && (
				<KhataPickerButton
					accounts={c.khataAccounts}
					entries={c.khataEntries}
					amount={j.amount}
					token={j.token}
					variant="billing"
					onCharge={(accId) => {
						const acc = c.khataAccounts.find((a) => a.id === accId);
						if (acc) c.chargeJobToKhata(j, acc, j.amount);
					}}
					onQuickCreateAndCharge={(inp) => {
						const acc = c.addKhataAccount(inp);
						c.chargeJobToKhata(j, acc, j.amount);
					}}
				/>
			)}
			{j.paid && <button type="button" className="btn small secondary" onClick={() => markPaid(c, j, false)}>Undo paid</button>}
			<button type="button" className="btn small wa-btn-outline" onClick={() => void handleBillWhatsApp(j)} title={t("whatsapp.sendTitle")}><MessageCircle size={13} aria-hidden="true" /><span>{t("billing.sendWhatsApp")}</span></button>
			{c.settings.gst?.enabled && (
				<button type="button" className="btn small secondary" onClick={() => setGstJob(j)}>
					{j.gstInvoice ? t("gst.viewInvoice") : t("gst.taxInvoice")}
				</button>
			)}
			<button type="button" className="btn small secondary" onClick={() => printThermalReceipt(c.settings, j)} title={t("common.print")}>{t("common.print")}</button>
			<button type="button" className="btn small secondary" onClick={() => downloadText(`receipt-${j.token}.txt`, receiptText(c.settings, j), "text/plain")}>{t("billing.printReceipt")}</button>
		</div>
	);
	const payStatusBadge = (j: Job) =>
		!j.paid ? (
			<span className="pill amber">{t("common.unpaid")}</span>
		) : j.paymentMethod === "khata" ? (
			<span className="pill khata">{t("common.khata")}{j.khataAccountName ? ` · ${j.khataAccountName}` : ""}</span>
		) : (
			<span className="pill green">{t("common.paid")}{j.paymentMethod ? ` · ${j.paymentMethod.toUpperCase()}` : ""}</span>
		);
	const body = !c.settings.pricingEnabled ? (
		<div className="card section-card"><h2 className="card-title">{t("billing.pricingOffNotice")}</h2>
			<p className="muted">No prices, bills or payment tracking are shown anywhere. Turn pricing on only if you want in-app rates, receipts and revenue reports.</p>
			<div className="row"><button type="button" className="btn" onClick={() => c.patch({ pricingEnabled: true })}>{t("billing.enablePricing")}</button>
				<button type="button" className="btn secondary" onClick={() => c.setPage("reports")}>View job reports instead</button></div></div>
	) : (<>
		{!trackOn && (
			<div className="notice" role="status" style={{ margin: "0 0 12px" }}>
				<div className="spread">
					<span>Payment tracking is turned off in Settings → Billing &amp; Payments.</span>
					<button type="button" className="btn small" onClick={() => c.patch({ paymentTrackingEnabled: true })}>Turn on</button>
				</div>
			</div>
		)}
		<div className="ph-kpis">
			<div className="card section-card"><div className="muted small">{t("billing.todaySales")}</div><div className="ph-kpi-value">₹{sum(dayStart())}</div></div>
			<div className="card section-card"><div className="muted small">{t("billing.collectedToday")}</div><div className="ph-kpi-value">₹{sum(dayStart(), (j) => Boolean(j.paid))}</div></div>
			<div className="card section-card"><div className="muted small">{t("billing.unpaidAllTime")}</div><div className="ph-kpi-value">₹{sum(0, (j) => !j.paid)}</div></div>
			<div className="card section-card"><div className="muted small">{t("billing.billedThisMonth")}</div><div className="ph-kpi-value">₹{sum(monthStart)}</div></div>
		</div>
		<div className="toolbar ph-toolbar">
			<button type="button" className="btn small" onClick={() => { setWalkInTyping(false); setWalkInOpen(true); }}>+ {t("billing.walkInBill")}</button>
			<button type="button" className="btn small secondary" onClick={() => { setWalkInTyping(true); setWalkInOpen(true); }}>+ {t("typing.short")}</button>
			<button type="button" className="btn small secondary" title={t("templates.title")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => void openWebsiteUrl(WEBSITE_URL + "/templates?shop=1")}><FileTextIcon size={14} aria-hidden="true" />{t("templates.open")}</button>
			<input aria-label="Search bills" placeholder={t("billing.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} />
			<select aria-label="Payment" value={payF} onChange={(e) => setPayF(e.target.value)}>
				<option value="all">{t("billing.paidPlusUnpaid")}</option><option value="unpaid">{t("common.unpaid")}</option><option value="paid">{t("common.paid")}</option></select>
			<button type="button" className="btn small secondary" disabled={!allBills.length} onClick={() => downloadText("printhub-billing.csv", jobsCsv(allBills, true))}>{t("common.exportCsv")}</button>
			{printedUnpaid.length > 0 && <button type="button" className="btn small bulk-paid-btn" onClick={() => bulkMarkPrintedPaid(c, printedUnpaid)}>Mark all printed paid ({printedUnpaid.length})</button>}
		</div>
		<div className="card section-card">
			{allBills.length === 0 && <EmptyState title={t("billing.noBillsMatch")} hint={t("billing.noBillsHint")} />}
			{allBills.length > 0 && <div className="bill-cards">{bills.map((j) => (
				<article className="bill-card" key={j.id}>
					<div className="spread"><strong>{j.token}</strong>{payStatusBadge(j)}</div>
					<div>{j.title}</div>
					<div className="small muted">#{j.requestNo} · {STATUS[j.status].label} · {new Date(j.createdAt).toLocaleString()}</div>
					<div className="spread"><strong>₹{j.amount}</strong></div>
					{billActions(j)}
				</article>
			))}</div>}
			{allBills.length > 0 && <div className="table-wrap ph-table-wrap"><table className="data-table"><thead><tr><th>Token</th><th>Job</th><th>Date</th><th>Amount</th><th>Payment</th><th>Actions</th></tr></thead>
				<tbody>{bills.map((j) => <tr key={j.id}>
					<td><strong>{j.token}</strong><div className="small muted">#{j.requestNo}</div></td>
					<td>{j.title}<div className="small muted">{STATUS[j.status].label}{j.history?.length ? ` · ${j.history.length} status change(s)` : ""}</div></td>
					<td className="small">{new Date(j.createdAt).toLocaleString()}</td><td><strong>₹{j.amount}</strong></td>
					<td>{payStatusBadge(j)}</td>
					<td>{billActions(j)}</td></tr>)}</tbody></table></div>}
			<Pagination
				total={allBills.length}
				page={billingPager.page}
				pageSize={BILLING_PAGE_SIZE}
				onPageChange={billingPager.setPage}
				itemLabel="bills"
			/>
			{c.settings.upiId && <p className="small muted">Shop UPI for customer payment: <strong>{c.settings.upiId}</strong> (set in Settings).</p>}
			{collectReady && <p className="small muted">Collect UPI shows the amount and a payment QR. The customer phone that sent the file can pay without scanning again. Mark Paid UPI only after the money is in the shop account.</p>}
		</div>
		<Modal open={Boolean(collect)} title="Collect UPI" onClose={() => setCollect(null)}>
			{collect && <div className="upi-collect">
				<p className="upi-amount">₹{collect.amount.toFixed(2)}</p>
				<p>{c.settings.shopName || "PrintHub shop"} · {collect.token}</p>
				{showMerchantQr ? <>
					<img className="upi-merchant-img" src={c.settings.upiQrImage} alt={`Merchant QR for ${c.settings.shopName || "shop"}`} />
					<p className="small muted upi-merchant-note">Merchant QR — customer enters <strong>₹{collect.amount.toFixed(2)}</strong> on their phone</p>
				</> : <>
					<p className="small muted">Payee UPI: <strong>{c.settings.upiId}</strong></p>
					{payQr ? <img src={payQr} width={240} height={240} alt={`UPI payment QR for ${collect.token}`} /> : <p className="small muted">Payment QR is not ready.</p>}
				</>}
				{c.settings.upiQrImage && hasDynamicId && (
					<button type="button" className="linkish upi-switch" onClick={() => c.patch({ upiMode: showMerchantQr ? "upi_id" : "merchant_qr" })}>
						{showMerchantQr ? "Switch to dynamic QR" : "Switch to uploaded QR"}
					</button>
				)}
				<p className="small muted">Ask the customer to pay this amount. A screenshot or UPI app success screen is not proof. Mark Paid UPI on the bill after the credit shows.</p>
				<div className="row">
					<button type="button" className="btn" onClick={() => { markPaid(c, collect, true, "upi"); setCollect(null); }}>Paid UPI</button>
					<button type="button" className="btn secondary" onClick={() => setCollect(null)}>Close</button>
				</div>
			</div>}
		</Modal>
		<Suspense fallback={null}>
			<WalkInBillModal
				open={walkInOpen}
				initialTyping={walkInTyping}
				settings={c.settings}
				khataAccounts={c.khataAccounts}
				khataEntries={c.khataEntries}
				onAddKhataAccount={c.addKhataAccount}
				onSave={handleSaveWalkInBill}
				onClose={() => setWalkInOpen(false)}
			/>
		</Suspense>
		{gstJob && (
			<Suspense fallback={null}>
				<GstInvoiceModal
					job={gstJob}
					settings={c.settings}
					onClose={() => setGstJob(null)}
					onSaveInvoice={(invoice: GstInvoiceRecord, nextCounters: Record<string, number>) => {
						c.patch({
							gst: {
								...DEFAULT_GST_SETTINGS,
								...(c.settings.gst ?? {}),
								fyCounters: nextCounters,
							},
						});
						void c.setJobs((prev) =>
							prev.map((x) => (x.id === gstJob.id ? { ...x, gstInvoice: invoice, amount: invoice.grandTotal } : x)),
						);
						setGstJob({ ...gstJob, gstInvoice: invoice, amount: invoice.grandTotal });
						c.flash(t("gst.invoiceIssued", { num: invoice.invoiceNumber }));
					}}
				/>
			</Suspense>
		)}
		<Suspense fallback={null}>
			<WhatsAppPromptModal
				open={Boolean(waBillJob)}
				title="Send bill on WhatsApp"
				recipientName={waBillJob?.customerName || waBillJob?.khataAccountName}
				initialPhone={waBillJob ? jobPhone(waBillJob) : ""}
				message={waBillJob ? formatBillWhatsAppMessage(c.settings, waBillJob) : ""}
				onSavePhone={(ph) => {
					if (!waBillJob) return;
					c.setJobs((prev) =>
						prev.map((x) => (x.id === waBillJob.id ? { ...x, customerPhone: ph } : x)),
					);
				}}
				onSent={() => {
					if (waBillJob) c.flash(`Opened WhatsApp bill for ${waBillJob.token}`);
				}}
				onClose={() => setWaBillJob(null)}
			/>
		</Suspense>
	</>);
	const billingTabs = (
			<div className="ph-subtabs ph-head-tabs" role="tablist" aria-label="Billing sections">
				<button
					type="button"
					role="tab"
					aria-selected={billingTab === "bills"}
					className={"ph-subtab" + (billingTab === "bills" ? " on" : "")}
					onClick={() => setBillingTab("bills")}
				>
					{t("billing.title")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={billingTab === "khata"}
					className={"ph-subtab" + (billingTab === "khata" ? " on" : "")}
					onClick={() => setBillingTab("khata")}
				>
					<span>{t("billing.khataTab")}</span>
					{khataDue > 0 && <span className="ph-subtab-badge">{fmtRupee(khataDue)}</span>}
				</button>
			</div>
	);
	const tabbedBody = (
		<>
			{c.embedded && billingTabs}
			{billingTab === "bills" ? body : (
				<Suspense fallback={<div className="card section-card muted small">Loading Regulars / Khata…</div>}>
					<KhataPanel
						shopName={c.settings.shopName}
						settings={c.settings}
						accounts={c.khataAccounts}
						entries={c.khataEntries}
						onAddAccount={c.addKhataAccount}
						onUpdateAccountPhone={c.updateKhataAccountPhone}
						onAddCharge={c.addKhataCharge}
						onRecordPayment={c.recordKhataPayment}
						onFlash={(m) => c.flash(m)}
					/>
				</Suspense>
			)}
		</>
	);
	return c.embedded ? tabbedBody : <Head title={t("billing.title")} sub={t("billing.subtitle")} actions={billingTabs}>{tabbedBody}</Head>;
}

function Reports(c: Ctx & { embedded?: boolean }) {
	const { t } = useI18n();
	const [reportsTab, setReportsTab] = useState<"overview" | "owner" | "shift">("overview");
	const [days, setDays] = useState(7);
	const from = days === 0 ? 0 : dayStart() - (days - 1) * 86400000;
	const jobs = c.jobs.filter((j) => inRange(j, from));
	const live = jobs.filter((j) => j.status !== "cancelled");
	const billable = live.filter((j) => isBillableJob(j));
	const pages = live.filter((j) => isPrintedJob(j)).reduce((a, j) => a + j.pages * (j.options?.copies ?? 1), 0);
	const byService = c.settings.services.map((sv) => {
		const sj = live.filter((j) => j.serviceId === sv.id);
		return { name: sv.name, count: sj.length, qty: sj.reduce((a, j) => a + j.pages, 0), amount: sj.reduce((a, j) => a + j.amount, 0) };
	}).filter((x) => x.count > 0);
	const span = Math.min(days === 0 ? 14 : days, 14);
	const daily = Array.from({ length: span }, (_, i) => {
		const start = dayStart() - (span - 1 - i) * 86400000;
		const dj = c.jobs.filter((j) => j.createdAt >= start && j.createdAt < start + 86400000 && j.status !== "cancelled");
		return { label: new Date(start).toLocaleDateString(undefined, { day: "numeric", month: "short" }), count: dj.length, amount: dj.reduce((a, j) => a + j.amount, 0) };
	});
	const maxDaily = Math.max(1, ...daily.map((d) => d.count));
	const body = (<>
		<div className="toolbar ph-toolbar">
			<select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
				<option value={1}>{t("common.today")}</option><option value={7}>{t("reports.last7")}</option><option value={30}>{t("reports.last30")}</option><option value={0}>{t("common.all")}</option></select>
			<button type="button" className="btn small secondary" disabled={!jobs.length} onClick={() => downloadText("printhub-report.csv", jobsCsv(jobs, c.settings.pricingEnabled))}>{t("reports.exportJobsCsv")}</button>
			<button type="button" className="btn small secondary" onClick={() => c.setPage("billing")}>{t("nav.billing")}</button>
		</div>
		<div className="ph-kpis">
			<div className="card section-card"><div className="muted small">{t("reports.jobs")}</div><div className="ph-kpi-value">{live.length}</div><div className="small muted">{live.filter((j) => j.kind === "print").length} {t("common.print")} · {t("reports.servicesCount", { n: live.filter((j) => j.kind === "service").length })}</div></div>
			<div className="card section-card"><div className="muted small">{t("reports.printedPages")}</div><div className="ph-kpi-value">{pages}</div><div className="small muted">{t("reports.includingCopies")}</div></div>
			<div className="card section-card"><div className="muted small">{t("reports.collected")}</div><div className="ph-kpi-value">{jobs.filter((j) => j.status === "collected").length}</div><div className="small muted">{t("reports.failedCancelled", { failed: jobs.filter((j) => j.status === "failed").length, cancelled: jobs.filter((j) => j.status === "cancelled").length })}</div></div>
			<div className="card section-card"><div className="muted small">{c.settings.pricingEnabled ? t("reports.revenue") : t("settings.pricingUpiTitle")}</div>
				<div className="ph-kpi-value">{c.settings.pricingEnabled ? `₹${billable.reduce((a, j) => a + j.amount, 0)}` : "OFF"}</div>
				<div className="small muted">{c.settings.pricingEnabled ? t("reports.collectedAmount", { amount: billable.filter((j) => j.paid).reduce((a, j) => a + j.amount, 0) }) : t("reports.enablePricingHint")}</div></div>
		</div>
		<div className="grid two" style={{ marginTop: 16, alignItems: "start" }}>
			<div className="card section-card"><h2 className="card-title">{t("reports.dailyBreakdown")}</h2>
				{daily.map((d) => <div className="ph-barrow" key={d.label}><span className="ph-barlabel">{d.label}</span>
					<span className="ph-bartrack"><span className="ph-barfill" style={{ width: `${Math.round((d.count / maxDaily) * 100)}%` }} /></span>
					<strong>{d.count}</strong>{c.settings.pricingEnabled && <span className="muted small">₹{d.amount}</span>}</div>)}
				{c.jobs.length === 0 && <p className="muted">{t("reports.noJobsYet")}</p>}
			</div>
			<div className="card section-card"><h2 className="card-title">{t("reports.byStatus")}</h2>
				{[...new Set((Object.keys(STATUS) as JobStatus[]).map((k) => STATUS[k].label))].map((label) => {
					const keys = (Object.keys(STATUS) as JobStatus[]).filter((k) => STATUS[k].label === label);
					return <div className="spread" key={label} style={{ padding: "6px 0" }}>
					<span className={"pill " + STATUS[keys[0]].cls}>{t((keys[0] === "received" || keys[0] === "approved" ? "status.new" : keys[0] === "cancelled" ? "status.rejected" : "status." + keys[0]) as Parameters<typeof t>[0])}</span><strong>{jobs.filter((j) => keys.includes(j.status)).length}</strong></div>;
				})}
				<h2 className="card-title" style={{ marginTop: 18 }}>{t("reports.topServices")}</h2>
				{byService.length === 0 && <p className="muted small">{t("reports.noServiceJobs")}</p>}
				{byService.map((x) => <div className="spread" key={x.name} style={{ padding: "6px 0" }}>
					<span>{x.name} <span className="muted small">{x.count} jobs · qty {x.qty}</span></span>
					{c.settings.pricingEnabled && <strong>₹{x.amount}</strong>}</div>)}
			</div>
		</div>
		{(() => {
			const workerMap = new Map<
				string,
				{ name: string; role?: string; jobs: number; cash: number; upi: number; total: number }
			>();
			const roleByName = new Map<string, string>();
			for (const w of c.settings.staff ?? []) {
				roleByName.set(w.name.toLowerCase(), w.role);
			}
			for (const j of live) {
				const wName = (j.actedByStaffName || "").trim() || "Owner / Unassigned";
				const key = wName.toLowerCase();
				const row = workerMap.get(key) ?? {
					name: wName,
					role: roleByName.get(key),
					jobs: 0,
					cash: 0,
					upi: 0,
					total: 0,
				};
				row.jobs += 1;
				if (isBillableJob(j) && j.paid) {
					if (j.paymentMethod === "upi") row.upi += j.amount;
					else if (j.paymentMethod !== "khata") row.cash += j.amount;
					row.total += j.amount;
				}
				workerMap.set(key, row);
			}
			const rows = [...workerMap.values()].sort((a, b) => b.total - a.total || b.jobs - a.jobs);
			const totalJobs = rows.reduce((a, r) => a + r.jobs, 0);
			const totalCash = rows.reduce((a, r) => a + r.cash, 0);
			const totalUpi = rows.reduce((a, r) => a + r.upi, 0);
			const totalAmt = rows.reduce((a, r) => a + r.total, 0);
			return (
				<div className="card section-card" style={{ marginTop: 16 }}>
					<div className="spread" style={{ marginBottom: 10, gap: 8, flexWrap: "wrap" }}>
						<div>
							<h2 className="card-title">{t("reports.byWorker")}</h2>
							<p className="muted small" style={{ marginTop: 2 }}>
								{t("reports.byWorkerDesc")}
							</p>
						</div>
					</div>
					{rows.length === 0 ? (
						<p className="muted small">{t("reports.noJobsPeriod")}</p>
					) : (
						<div className="table-scroll">
							<table className="worker-report-table">
								<thead>
									<tr>
										<th>Worker</th>
										<th>Jobs handled</th>
										<th>Cash collected</th>
										<th>UPI collected</th>
										<th>Total</th>
									</tr>
								</thead>
								<tbody>
									{rows.map((r) => (
										<tr key={r.name}>
											<td>
												<strong>{r.name}</strong>
												{r.role && (
													<span className="pill muted" style={{ marginLeft: 8, textTransform: "capitalize" }}>
														{r.role}
													</span>
												)}
											</td>
											<td>{r.jobs}</td>
											<td>₹{r.cash}</td>
											<td>₹{r.upi}</td>
											<td><strong>₹{r.total}</strong></td>
										</tr>
									))}
								</tbody>
								<tfoot>
									<tr>
										<td><strong>Shop total</strong></td>
										<td><strong>{totalJobs}</strong></td>
										<td><strong>₹{totalCash}</strong></td>
										<td><strong>₹{totalUpi}</strong></td>
										<td><strong>₹{totalAmt}</strong></td>
									</tr>
								</tfoot>
							</table>
						</div>
					)}
				</div>
			);
		})()}
	</>);
	const reportsTabs = (
			<div className="ph-subtabs ph-head-tabs no-print" role="tablist" aria-label="Reports sections">
				<button
					type="button"
					role="tab"
					aria-selected={reportsTab === "overview"}
					className={"ph-subtab" + (reportsTab === "overview" ? " on" : "")}
					onClick={() => setReportsTab("overview")}
				>
					{t("reports.overview")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={reportsTab === "owner"}
					className={"ph-subtab" + (reportsTab === "owner" ? " on" : "")}
					onClick={() => setReportsTab("owner")}
				>
					{t("reports.ownerReports")}
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={reportsTab === "shift"}
					className={"ph-subtab" + (reportsTab === "shift" ? " on" : "")}
					onClick={() => setReportsTab("shift")}
				>
					{t("reports.shiftClosing")}
				</button>
			</div>
	);
	const tabbedBody = (
		<>
			{c.embedded && reportsTabs}
			{reportsTab === "overview" ? body : reportsTab === "owner" ? (
				<Suspense fallback={<div className="card section-card muted small">{t("common.loading")}</div>}>
					<OwnerReportsPanel jobs={c.jobs} settings={c.settings} />
				</Suspense>
			) : (
				<Suspense fallback={<div className="card section-card muted small">Loading Shift closing…</div>}>
					<ShiftClosingPanel
						settings={c.settings}
						jobs={c.jobs}
						khataAccounts={c.khataAccounts}
						khataEntries={c.khataEntries}
						onFlash={(m) => c.flash(m)}
					/>
				</Suspense>
			)}
		</>
	);
	return c.embedded ? tabbedBody : <Head title={t("reports.title")} sub={t("reports.subtitle")} actions={reportsTabs}>{tabbedBody}</Head>;
}

/** Ink saver pill + Compare button shown under the file name on a Print request. */
function InkBadges({
	job,
	doc,
	onCompare,
}: {
	job: Job;
	doc?: DocItem;
	onCompare?: () => void;
}) {
	const info = inkSaverInfo(doc, job);
	if (!info) return null;
	const again = info.count >= 2;
	return (
		<div className="request-ink-badges" aria-label="Ink saver">
			<span
				className={"ink-badge" + (again ? " ink-badge--again" : "")}
				title={
					again
						? "Ink saver was applied more than once — text may be lighter than the original."
						: "This file is an ink-saver copy."
				}
			>
				<Droplets size={12} strokeWidth={2.2} aria-hidden="true" />
				{inkBadgeText(info)}
			</span>
			{onCompare && (
				<button
					type="button"
					className="ink-compare-btn"
					onClick={onCompare}
					aria-label={"Compare original and ink-saver copy of " + job.title}
				>
					Compare
				</button>
			)}
		</div>
	);
}

/** Page-1 side-by-side of an ink-saver copy and its original. */
function InkCompareView({ c, doc }: { c: Ctx; doc: DocItem }) {
	const original = findInkOriginal(c.docs, doc);
	const originalData = original?.dataUrl ?? null;
	const [cmp, setCmp] = useState<{
		originalUrl: string | null;
		optimizedUrl: string;
		stats: { beforeIndex: number; afterIndex: number; reductionPct: number } | null;
	} | null>(null);
	const [err, setErr] = useState("");
	useEffect(() => {
		let dead = false;
		setCmp(null);
		setErr("");
		import("./lib/inkSaver")
			.then((m) => m.compareInkPdfs(originalData, doc.dataUrl))
			.then((r) => {
				if (!dead) setCmp(r);
			})
			.catch((e) => {
				if (!dead) setErr(e instanceof Error ? e.message : String(e));
			});
		return () => {
			dead = true;
		};
	}, [doc.id, doc.dataUrl, originalData]);
	if (err) return <p className="small" role="alert">Could not render the preview: {err}</p>;
	if (!cmp) return <p className="small muted">Rendering preview…</p>;
	return (
		<div className="ink-compare">
			<div className="ink-compare-grid">
				<figure className="ink-compare-pane">
					<figcaption>Original (page 1)</figcaption>
					{cmp.originalUrl ? (
						<img className="preview" src={cmp.originalUrl} alt="Original page 1" />
					) : (
						<p className="small muted ink-compare-missing">
							The original file is no longer in Files, so only the ink-saver copy can be shown.
						</p>
					)}
				</figure>
				<figure className="ink-compare-pane">
					<figcaption>Ink-saver copy (page 1)</figcaption>
					<img className="preview" src={cmp.optimizedUrl} alt="Ink-saver copy page 1" />
				</figure>
			</div>
			{cmp.stats && (
				<p className="small ink-compare-stats">
					<strong>Illustrative ink index: {cmp.stats.beforeIndex} → {cmp.stats.afterIndex}</strong>{" "}
					({cmp.stats.reductionPct}% less ink on page 1, estimate only)
				</p>
			)}
		</div>
	);
}

function InkPage({ c }: { c: Ctx }) {
	const { t } = useI18n();
	const pdfs = c.docs.filter((d) => d.mime === "application/pdf" || /\.pdf$/i.test(d.name));
	const [sel, setSel] = useState("");
	const focusDocId = c.inkFocus?.docId;
	const focusN = c.inkFocus?.n;
	useEffect(() => {
		if (focusDocId) setSel(focusDocId);
	}, [focusDocId, focusN]);
	const doc = pdfs.find((d) => d.id === sel) ?? pdfs[0];
	const info = doc ? inkSaverInfo(doc) : null;
	return (
		<Head title={t("ink.title")} sub={t("ink.subtitle")}>
			{pdfs.length === 0 && <EmptyState title={t("files.emptyTitle")} hint={t("ink.selectDoc")} />}
			{pdfs.length > 0 && (
				<div className="field" style={{ maxWidth: 480 }}>
					<label htmlFor="ink-document">Document</label>
					<select id="ink-document" value={doc?.id ?? ""} onChange={(e) => setSel(e.target.value)}>
						{pdfs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
					</select>
				</div>
			)}
			{doc && (
				<div className="ink-status" role="status">
					{info ? (
						<>
							<span className={"ink-badge" + (info.count >= 2 ? " ink-badge--again" : "")}>
								<Droplets size={12} strokeWidth={2.2} aria-hidden="true" />
								{"Ink saver applied " + info.count + "×" + (info.mode ? " (" + info.mode + ")" : "")}
							</span>
							<span className="ink-status-hint">
								Already ink-saved — applying again may lighten text further.
							</span>
						</>
					) : (
						<span className="small muted">Ink saver not applied to this document yet.</span>
					)}
				</div>
			)}
			{doc && info && (
				<section className="card section-card ink-card ink-saved-card" aria-label="Original vs saved ink-saver copy">
					<h2 className="card-title">Original vs ink-saver copy</h2>
					<InkCompareView c={c} doc={doc} />
				</section>
			)}
			{doc && <InkSaverPanel key={doc.id} c={c} doc={doc} />}
		</Head>
	);
}

function InkSaverPanel({ c, doc }: { c: Ctx; doc: DocItem }) {
	const [mode, setMode] = useState<"standard" | "smart" | "economy" | "textonly" | "protected" | "custom">("smart");
	const [strength, setStrength] = useState(50);
	const [grey, setGrey] = useState(false);
	const [approved, setApproved] = useState(false);
	const [busy, setBusy] = useState(false);
	const [prev, setPrev] = useState<{ originalUrl: string; optimizedUrl: string; stats: { beforeIndex: number; afterIndex: number; reductionPct: number } } | null>(null);
	const base = doc.name.replace(/\.[^.]+$/, "");
	const noChange = mode === "standard" || mode === "protected";
	async function doPreview() {
		setBusy(true);
		try { const { previewInkSaver } = await import("./lib/inkSaver"); setPrev(await previewInkSaver(doc.dataUrl, mode, strength, grey)); }
		catch (e) { c.fail(e); } finally { setBusy(false); }
	}
	async function doApply() {
		if (mode === "textonly" && !approved) { c.fail("Text Only removes decorative images — tick the approval box first."); return; }
		setBusy(true);
		try {
			const { applyInkSaver } = await import("./lib/inkSaver");
			const r = await applyInkSaver(doc.dataUrl, mode, strength, grey);
			const prevInfo = inkSaverInfo(doc);
			const nextCount = (doc.inkSaverCount ?? prevInfo?.count ?? 0) + 1;
			const originalId =
				doc.inkSaverOriginalId ?? findInkOriginal(c.docs, doc)?.id ?? doc.id;
			c.addBytes(`${base}-inksaver.pdf`, r.bytes, "editor", {
				count: nextCount,
				mode: inkSaverModeLabel(mode),
				originalId,
			});
			c.flash(`Ink-saver copy added to Files (illustrative index 100 → ${r.stats.afterIndex}). Original unchanged — compare before printing.`);
			setPrev(null);
		} catch (e) { c.fail(e); } finally { setBusy(false); }
	}
	return (
		<section className="card section-card ink-card" style={{ marginTop: 16 }}>
			<div className="field" style={{ maxWidth: 560 }}><label htmlFor="ink-mode">Mode</label>
				<select id="ink-mode" value={mode} onChange={(e) => { setMode(e.target.value as typeof mode); setPrev(null); }}>
					<option value="standard">Normal — original unchanged (default)</option>
					<option value="smart">Smart Saver — preserve text, lighten backgrounds</option>
					<option value="economy">Economy — stronger reduction + grayscale</option>
					<option value="textonly">Text Only — remove decorative images (approval needed)</option>
					<option value="protected">Protected — official / QR / barcode, exact original</option>
					<option value="custom">Custom — adjust strength</option>
				</select></div>
			{mode === "custom" && <div className="field" style={{ maxWidth: 560 }}><label htmlFor="ink-strength">Strength: {strength}%</label>
				<input id="ink-strength" type="range" min={5} max={100} value={strength} onChange={(e) => setStrength(Number(e.target.value))} /></div>}
			{(mode === "smart" || mode === "custom") && <label className="row" style={{ marginBottom: 10 }}>
				<input type="checkbox" style={{ width: "auto" }} checked={grey} onChange={(e) => setGrey(e.target.checked)} /> Convert photo-like areas to grayscale</label>}
			{mode === "textonly" && <label className="row" style={{ marginBottom: 10 }}>
				<input type="checkbox" style={{ width: "auto" }} checked={approved} onChange={(e) => setApproved(e.target.checked)} /> I approve removing decorative images/backgrounds</label>}
			{noChange && <p className="small muted">{mode === "protected" ? "Protected: print the original exactly. Use for official documents, QR codes, barcodes, signatures and stamps." : "Normal: original prints unchanged. Choose Smart Saver or Economy to preview an optimized copy."}</p>}
			<div className="row">
				<button type="button" className="btn secondary" disabled={busy || noChange} onClick={doPreview}>{busy ? "Working…" : "Preview original vs optimized"}</button>
				<button type="button" className="btn" disabled={busy || noChange} onClick={doApply}>Apply — save ink-saver copy</button>
				{prev && <button type="button" className="btn secondary" disabled={busy} onClick={() => setPrev(null)}>Discard preview</button>}
			</div>
			{prev && <>
				<div className="grid two" style={{ marginTop: 14, alignItems: "start" }}>
					<div><span className="field-name">Original (page 1)</span><img className="preview" src={prev.originalUrl} alt="Original page 1" /></div>
					<div><span className="field-name">Optimized (page 1)</span><img className="preview" src={prev.optimizedUrl} alt="Optimized page 1" /></div>
				</div>
				<p style={{ marginTop: 10 }}><strong>Illustrative ink index: {prev.stats.beforeIndex} → {prev.stats.afterIndex}</strong> ({prev.stats.reductionPct}% theoretical reduction, page 1 estimate)</p>
			</>}
			<p className="small muted ink-disclaimer">Estimate only — actual savings depend on printer, driver, ink/toner, paper and document. Optimized copy is rasterised; QR/barcode protection is heuristic, so use Protected for official documents. Original is never changed.</p>
		</section>
	);
}

type SettingsTab = "shop" | "staff" | "printing" | "billing" | "backup" | "account";
const SETTINGS_TABS: { id: SettingsTab; label: string; icon: ReactNode }[] = [
	{ id: "shop", label: "Shop & General", icon: <StoreIcon size={17} aria-hidden="true" /> },
	{ id: "staff", label: "Staff & PINs", icon: <UsersIcon size={17} aria-hidden="true" /> },
	{ id: "printing", label: "Printing & Files", icon: <PrinterIcon size={17} aria-hidden="true" /> },
	{ id: "billing", label: "Billing & Payments", icon: <ReceiptIcon size={17} aria-hidden="true" /> },
	{ id: "backup", label: "Backup & Updates", icon: <ShieldCheckIcon size={17} aria-hidden="true" /> },
	{ id: "account", label: "Account & About", icon: <UserIcon size={17} aria-hidden="true" /> },
];

function StCard({
	title,
	desc,
	children,
	className,
	head,
}: {
	title: string;
	desc?: string;
	children: ReactNode;
	className?: string;
	head?: ReactNode;
}) {
	return (
		<section className={"card st-card" + (className ? " " + className : "")}>
			<header className="st-card-head">
				<div className="st-card-head-text">
					<h2 className="st-card-title">{title}</h2>
					{desc && <p className="st-card-desc">{desc}</p>}
				</div>
				{head}
			</header>
			<div className="st-card-body">{children}</div>
		</section>
	);
}

function StEditActions({
	editing,
	label,
	onEdit,
	onSave,
	onCancel,
}: {
	editing: boolean;
	label: string;
	onEdit: () => void;
	onSave: () => void;
	onCancel: () => void;
}) {
	const { t } = useI18n();
	return editing ? (
		<div className="st-edit-actions">
			<button type="button" className="btn small secondary" onClick={onCancel}>
				{t("common.cancel")}
			</button>
			<button type="button" className="btn small" onClick={onSave}>
				{t("common.save")}
			</button>
		</div>
	) : (
		<button type="button" className="btn small secondary st-edit-btn" aria-label={t("common.edit") + " " + label} onClick={onEdit}>
			<PencilIcon />
			<span>{t("common.edit")}</span>
		</button>
	);
}

function SettingsPage(c: Ctx) {
	const { t } = useI18n();
	const s = c.settings;
	const [tab, setTab] = useState<SettingsTab>("shop");
	const [queuePreviewOpen, setQueuePreviewOpen] = useState(false);
	const [wsEdit, setWsEdit] = useState(false);
	const [wsDraft, setWsDraft] = useState<WorkspaceDraft>(() =>
		workspaceDraftFrom(s),
	);
	const [portDraft, setPortDraft] = useState(String(s.serverPort));
	const [tunnelEdit, setTunnelEdit] = useState(false);
	const [hostDraft, setHostDraft] = useState(s.publicHostname || "");
	const [tokenDraft, setTokenDraft] = useState(s.tunnelToken || "");
	const [retDraft, setRetDraft] = useState(String(s.retentionDays ?? 0));
	const [maxDraft, setMaxDraft] = useState(String(s.maxUploadMb ?? 100));

	useEffect(() => {
		if (!wsEdit) setWsDraft(workspaceDraftFrom(s));
	}, [s, wsEdit]);
	useEffect(() => {
		if (!tunnelEdit) setPortDraft(String(s.serverPort));
	}, [s.serverPort, tunnelEdit]);
	useEffect(() => {
		if (!tunnelEdit) {
			setHostDraft(s.publicHostname || "");
			setTokenDraft(s.tunnelToken || "");
		}
	}, [s.publicHostname, s.tunnelToken, tunnelEdit]);
	useEffect(() => {
		setRetDraft(String(s.retentionDays ?? 0));
	}, [s.retentionDays]);
	useEffect(() => {
		setMaxDraft(String(s.maxUploadMb ?? 100));
	}, [s.maxUploadMb]);

	const saveWorkspace = () => {
		c.patch({
			deviceName: wsDraft.deviceName.trim(),
			shopName: wsDraft.shopName.trim(),
			qrTagline: wsDraft.qrTagline.trim(),
			ownerName: wsDraft.ownerName.trim(),
			phone: wsDraft.phone.trim(),
			address: wsDraft.address.trim(),
		});
		setWsEdit(false);
	};
	const patchWs = (p: Partial<WorkspaceDraft>) =>
		setWsDraft((d) => ({ ...d, ...p }));

	const commitRetention = () => {
		const n = Math.max(0, Number(retDraft) || 0);
		setRetDraft(String(n));
		if (n !== s.retentionDays) c.patch({ retentionDays: n });
	};
	const commitMaxUpload = () => {
		const n = Math.max(1, Math.min(500, Number(maxDraft) || 100));
		setMaxDraft(String(n));
		if (n !== (s.maxUploadMb ?? 100)) c.patch({ maxUploadMb: n });
	};
	const blurOnEnter = (e: ReactKeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter") e.currentTarget.blur();
	};

	const exportBackup = () =>
		downloadText(
			"printhub-backup.json",
			JSON.stringify(
				{
					settings: { ...s, serverToken: undefined, tunnelToken: undefined },
					jobs: c.jobs,
					docs: c.docs,
				},
				null,
				2,
			),
			"application/json",
		);
	const importBackup = async (e: ReactChangeEvent<HTMLInputElement>) => {
		const f = e.target.files?.[0];
		e.target.value = "";
		if (!f) return;
		try {
			const data = JSON.parse(await f.text()) as {
				settings?: Settings;
				jobs?: Job[];
				docs?: DocItem[];
			};
			if (!data || typeof data !== "object")
				throw new Error("Backup file is not valid JSON.");
			if (data.jobs && !Array.isArray(data.jobs))
				throw new Error("Backup jobs are not a list.");
			if (data.docs && !Array.isArray(data.docs))
				throw new Error("Backup documents are not a list.");
			if (
				data.docs?.some(
					(d) =>
						!d?.id ||
						!d.name ||
						typeof d.dataUrl !== "string" ||
						!d.dataUrl.startsWith("data:"),
				)
			)
				throw new Error("Backup documents are missing file data.");
			if (
				!window.confirm(
					"Replace jobs and documents on this computer with this backup? QR server tokens stay as they are.",
				)
			)
				return;
			if (data.settings)
				c.patch({
					...data.settings,
					serverToken: s.serverToken,
					tunnelToken: s.tunnelToken,
				});
			if (data.jobs) await c.setJobs(() => data.jobs as Job[]);
			if (data.docs) c.setDocs(() => data.docs as DocItem[]);
			c.flash("Backup imported. Current QR tokens kept.");
		} catch (err) {
			c.fail(err);
		}
	};

	const onTabKey = (e: ReactKeyboardEvent<HTMLButtonElement>, i: number) => {
		if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
		e.preventDefault();
		const n = SETTINGS_TABS.length;
		const next = SETTINGS_TABS[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n];
		setTab(next.id);
		document.getElementById("st-tab-" + next.id)?.focus();
	};

	return (
		<Head
			title={t("settings.title")}
			sub={t("settings.subtitle")}
		>
			<div className="st-wrap">
				<div className="st-tabs" role="tablist" aria-label="Settings sections">
					{SETTINGS_TABS.map((st, i) => {
						const tabKey =
							st.id === "shop" ? "settings.tabShop"
							: st.id === "staff" ? "settings.tabStaff"
							: st.id === "printing" ? "settings.tabPrinting"
							: st.id === "billing" ? "settings.tabBilling"
							: st.id === "backup" ? "settings.tabBackup"
							: "settings.tabAccount";
						return (
						<button
							key={st.id}
							id={"st-tab-" + st.id}
							type="button"
							role="tab"
							aria-selected={tab === st.id}
							aria-controls="st-panel"
							tabIndex={tab === st.id ? 0 : -1}
							className={"st-tab" + (tab === st.id ? " on" : "")}
							onClick={() => setTab(st.id)}
							onKeyDown={(e) => onTabKey(e, i)}
						>
							{st.icon}
							<span>{t(tabKey)}</span>
						</button>
						);
					})}
				</div>

				<div
					className="st-panel"
					id="st-panel"
					role="tabpanel"
					aria-labelledby={"st-tab-" + tab}
				>
					{tab === "shop" && (
						<>
							<StCard
								title={t("settings.shopDetails")}
								desc={t("settings.shopDetailsDesc")}
								head={
									<StEditActions
										editing={wsEdit}
										label="Shop identity"
										onEdit={() => {
											setWsDraft(workspaceDraftFrom(s));
											setWsEdit(true);
										}}
										onCancel={() => {
											setWsDraft(workspaceDraftFrom(s));
											setWsEdit(false);
										}}
										onSave={saveWorkspace}
									/>
								}
							>
								<div className="st-logo-row">
									{s.shopLogoDataUrl ? (
										<img
											className="settings-logo-preview st-logo"
											src={s.shopLogoDataUrl}
											alt="Shop logo"
											width={64}
											height={64}
										/>
									) : (
										<div className="st-logo st-logo--empty" aria-hidden="true">
											{(s.shopName || "PH").trim().slice(0, 2).toUpperCase()}
										</div>
									)}
									<div className="st-logo-text">
										<p className="st-field-label">{t("settings.shopLogo")}</p>
										<p className="st-hint">
											{s.shopLogoDataUrl
												? t("settings.logoShown")
												: t("settings.logoEmpty")}
										</p>
									</div>
									<div className="st-logo-actions">
										<label className="btn small secondary">
											{s.shopLogoDataUrl ? t("settings.changeLogo") : t("settings.uploadLogo")}
											<input
												type="file"
												hidden
												accept="image/png,image/jpeg,image/webp"
												onChange={(e) => {
													const file = e.target.files?.[0];
													e.target.value = "";
													if (!file) return;
													if (file.size > 512_000) {
														c.fail(new Error("Logo must be under 512 KB."));
														return;
													}
													const r = new FileReader();
													r.onload = () =>
														c.patch({ shopLogoDataUrl: String(r.result) });
													r.readAsDataURL(file);
												}}
											/>
										</label>
										{s.shopLogoDataUrl && (
											<button
												type="button"
												className="btn small ghost"
												onClick={() => c.patch({ shopLogoDataUrl: "" })}
											>
												Remove
											</button>
										)}
									</div>
								</div>
								<div className={"st-fields" + (wsEdit ? " st-fields--editing" : "")}>
									<SettingsRow
										label={t("settings.shopName")}
										value={s.shopName}
										editing={wsEdit}
										draft={wsDraft.shopName}
										onDraft={(v) => patchWs({ shopName: v })}
									/>
									<SettingsRow
										label={t("setup.pcName")}
										value={s.deviceName}
										editing={wsEdit}
										draft={wsDraft.deviceName}
										onDraft={(v) => patchWs({ deviceName: v })}
									/>
									<SettingsRow
										label={t("settings.ownerName")}
										value={s.ownerName}
										editing={wsEdit}
										draft={wsDraft.ownerName}
										onDraft={(v) => patchWs({ ownerName: v })}
									/>
									<SettingsRow
										label={t("settings.phone")}
										value={s.phone}
										placeholder={t("settings.addMobile")}
										editing={wsEdit}
										draft={wsDraft.phone}
										onDraft={(v) => patchWs({ phone: v })}
									/>
									<div className="st-span-2">
										<SettingsRow
											label="QR tagline"
											value={s.qrTagline}
											placeholder="Scan to send your file for printing"
											editing={wsEdit}
											draft={wsDraft.qrTagline}
											onDraft={(v) => patchWs({ qrTagline: v })}
										/>
									</div>
									<div className="st-span-2">
										<SettingsRow
											label={t("settings.address")}
											value={s.address}
											placeholder={t("settings.addAddress")}
											editing={wsEdit}
											draft={wsDraft.address}
											onDraft={(v) => patchWs({ address: v })}
										/>
									</div>
								</div>
							</StCard>
							<StCard
								title={t("settings.appearance")}
								desc={t("settings.appearanceDesc")}
							>
								<div className="st-rows">
									<div className="st-row">
										<div className="st-row-copy">
											<div className="st-row-title">{t("lang.label")}</div>
											<div className="st-row-hint">{t("lang.customerHint")}</div>
										</div>
										<LanguagePicker variant="settings" onChange={(code) => c.patch({ language: code })} />
									</div>
									<SettingToggle
										title={t("settings.shopMode")}
										hint={t("settings.shopModeDesc")}
										label={t("settings.shopMode")}
										on={s.shopMode}
										onChange={(v) => c.patch({ shopMode: v })}
									/>
									<SettingToggle
										title={t("settings.darkMode")}
										hint={t("settings.darkModeDesc")}
										label={t("settings.darkMode")}
										on={s.darkMode}
										onChange={(v) => c.patch({ darkMode: v })}
									/>
									<div className="st-row st-policy-row">
										<div className="st-row-copy">
											<div className="st-row-title">{t("settings.autoDelete")}</div>
											<div className="st-row-hint">
												{t("settings.autoDeleteHint")}
											</div>
										</div>
										<div className="st-policy-seg" role="radiogroup" aria-label="Auto-delete printed files">
											{(
												[
													{ id: "off", label: "Off" },
													{ id: "1h", label: "After 1 hour" },
													{ id: "6h", label: "After 6 hours" },
													{ id: "eod", label: "End of day" },
												] as const
											).map((opt) => {
												const active = (s.autoDeletePolicy ?? "off") === opt.id;
												return (
													<button
														key={opt.id}
														type="button"
														role="radio"
														aria-checked={active}
														className={"st-policy-btn" + (active ? " on" : "")}
														onClick={() => {
															c.patch({ autoDeletePolicy: opt.id });
															if (inTauri && s.receivingEnabled && apiConfigured && accessToken() && s.shopRole !== "station" && !c.isOfflineDemo) {
																void startCloudBridge(cloudBridgeArgs({ ...s, autoDeletePolicy: opt.id })).catch(() => {});
															}
														}}
													>
														{opt.label}
													</button>
												);
											})}
										</div>
									</div>
								</div>
							</StCard>
							<Suspense fallback={null}>
								<DataBackupCard
									settings={s}
									jobs={c.jobs}
									khataAccounts={c.khataAccounts}
									khataEntries={c.khataEntries}
									flash={c.flash}
									fail={c.fail}
									onRestore={async (preview) => {
										const d = preview.data;
										if (d.settings) {
											const merged = mergeRestoredSettings(s, d.settings);
											c.patch({ ...merged, services: normalizeServices(merged.services) });
										}
									c.restoreKhata(d.khataAccounts, d.khataEntries);
										persistRestoredKhata(d.khataAccounts, d.khataEntries);
										await c.setJobs(() => d.jobs);
										persistRestoredRequestSeq(d.jobs, d.requestSeq);
										c.flash(
											"Backup restored · " +
												d.khataAccounts.length +
												" regulars · " +
												d.jobs.length +
												" bills",
										);
									}}
								/>
							</Suspense>
							<Suspense fallback={null}>
								<AppUpdatesCard
									onOpenRelease={(m) => c.setReleaseUpdate(m)}
									flash={c.flash}
								/>
							</Suspense>
							<StCard
								title={t("settings.tokenQueue")}
								desc={t("settings.tokenQueueDesc")}
								className="qd-settings"
							>
								{(() => {
									const qd = normalizeQueueDisplay(s.queueDisplay);
									const setQd = (patchQd: Partial<QueueDisplaySettings>) =>
										c.patch({ queueDisplay: normalizeQueueDisplay({ ...qd, ...patchQd }) });
									return (
										<div className="st-rows">
											<SettingToggle
												title={t("settings.enableQueue")}
												hint={t("settings.enableQueueHint")}
												label="Enable queue display"
												on={qd.enabled}
												onChange={(v) => setQd({ enabled: v })}
											/>
											<div className="st-row st-policy-row qd-theme-row">
												<div className="st-row-copy">
													<div className="st-row-title">{t("settings.boardTheme")}</div>
													<div className="st-row-hint">{t("settings.boardThemeHint")}</div>
												</div>
												<div className="st-policy-seg" role="radiogroup" aria-label="Board theme">
													{(
														[
															{ id: "match", label: t("settings.themeMatch") }, { id: "light", label: t("settings.themeLight") }, { id: "dark", label: t("settings.themeDark") },
														] as const
													).map((opt) => (
														<button
															key={opt.id}
															type="button"
															role="radio"
															aria-checked={qd.theme === opt.id}
															className={"st-policy-btn" + (qd.theme === opt.id ? " on" : "")}
															onClick={() => setQd({ theme: opt.id })}
														>
															{opt.label}
														</button>
													))}
												</div>
											</div>
											<SettingToggle
												title={t("settings.showCustomerName")}
												hint="Turn off to show only token numbers like PB-8221"
												label="Show customer first name"
												on={qd.showCustomerName}
												onChange={(v) => setQd({ showCustomerName: v })}
											/>
											<SettingToggle
												title={t("settings.showWaitingList")}
												hint="Display upcoming tokens waiting to print"
												label="Show waiting queue"
												on={qd.showWaitingList}
												onChange={(v) => setQd({ showWaitingList: v })}
											/>
											<div className="st-row qd-footer-row">
												<label className="st-row-title" htmlFor="qdFooterMsg">{t("settings.footerMsg")}</label>
												<input
													id="qdFooterMsg"
													className="qd-footer-input"
													type="text"
													maxLength={120}
													value={s.queueDisplay?.footerMessage ?? qd.footerMessage}
													placeholder="Please collect your prints at the counter"
													onChange={(e) => c.patch({ queueDisplay: { ...qd, footerMessage: e.target.value } })}
													onBlur={(e) => setQd({ footerMessage: e.target.value })}
												/>
											</div>
											<div className="qd-actions">
												<span className="qd-off-note">
													{qd.enabled ? "Changes apply instantly on this PC and on connected TVs / tablets." : "Queue display is off. Customers will see a short notice on /queue."}
												</span>
												<button type="button" className="btn secondary" aria-haspopup="dialog" onClick={() => setQueuePreviewOpen(true)}>
													<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
														<rect x="2" y="3" width="20" height="14" rx="2" />
														<path d="M8 21h8" />
														<path d="M12 17v4" />
													</svg>{t("common.preview")}</button>
											</div>
										</div>
									);
								})()}
							</StCard>
							<Suspense fallback={<div className="muted" style={{ padding: 8 }}>{t("common.loading")}</div>}>
								<PublicShopPageSettings
									settings={s}
									signedIn={!c.isOfflineDemo}
									onNotify={(m, tone) => (tone === "err" ? c.fail(m) : c.flash(m))}
								/>
							</Suspense>
							{queuePreviewOpen && (
								<Suspense fallback={null}>
									<QueueDisplayModal
										jobs={c.jobs}
										jobPrintState={c.jobPrintState}
										shopName={s.shopName}
										appDark={Boolean(s.darkMode)}
										serverPort={s.serverPort || 8791}
										config={s.queueDisplay}
										offlineDemo={c.isOfflineDemo}
										onDemoSignIn={c.exitOfflineDemo}
										onClose={() => setQueuePreviewOpen(false)}
									/>
								</Suspense>
							)}
						</>
					)}

					{tab === "staff" && (
						<Suspense fallback={<div className="muted" style={{ padding: 12 }}>Loading staff settings…</div>}>
							<StaffSettingsCard
								offlineDemo={c.isOfflineDemo}
								onDemoSignIn={c.exitOfflineDemo}
								settings={c.settings}
								patch={c.patch}
								flash={c.flash}
								fail={c.fail}
								staffBaseUrl={c.staffBaseUrl}
							/>
						</Suspense>
					)}

					{tab === "printing" && (
						<>
							<StCard
								title={t("settings.printingDefaults")}
								desc={t("settings.printingDefaultsDesc")}
								className="settings-printing"
							>
								<div className="st-field">
									<span className="st-field-label">
										{t("settings.inkDefaultLabel")}
									</span>
									<div
										className="ink-default-grid"
										role="radiogroup"
										aria-label="Ink Saver default for all documents"
									>
										{[
											{
												id: "standard" as InkMode,
												label: t("settings.inkNormal"), badge: t("settings.inkDefaultBadge"), desc: t("settings.inkNormalDesc"),
											},
											{
												id: "smart" as InkMode,
												label: "Smart Saver",
												badge: "Best for daily prints",
												desc: "Keeps dark text, QR codes, barcodes, signatures and stamps crisp at 100%, while lightening heavy coloured backgrounds and fills.",
											},
											{
												id: "economy" as InkMode,
												label: "Economy",
												badge: "",
												desc: "Stronger ink reduction on backgrounds, colours and photos. Best for rough drafts, study notes and bulk handouts.",
											},
											{
												id: "protected" as InkMode,
												label: "Protected",
												badge: "",
												desc: "Keeps the original vector PDF completely untouched for official documents like Aadhaar, PAN, tickets, QR codes and barcodes.",
											},
										].map((opt) => {
											const active = defaultInkMode(s.inkSaverMode) === opt.id;
											return (
												<label
													key={opt.id}
													className={
														"ink-default-opt" + (active ? " on" : "")
													}
												>
													<input
														type="radio"
														name="ink-default-mode"
														value={opt.id}
														checked={active}
														onChange={() =>
															c.patch({ inkSaverMode: opt.id })
														}
													/>
													<span className="ink-default-body">
														<span className="ink-default-head">
															<strong>{opt.label}</strong>
															{opt.badge && (
																<span className="ink-default-badge">
																	{opt.badge}
																</span>
															)}
														</span>
														<span className="ink-default-desc">
															{opt.desc}
														</span>
													</span>
												</label>
											);
										})}
									</div>
									<p className="st-hint">
										{t("settings.inkFooterNote")}
									</p>
								</div>
							</StCard>
							<StCard
								title={t("settings.incomingFiles")}
								desc={t("settings.incomingFilesDesc")}
								head={
									<StEditActions
										editing={tunnelEdit}
										label="QR connection"
										onEdit={() => {
											setPortDraft(String(s.serverPort));
											setHostDraft(s.publicHostname || "");
											setTokenDraft(s.tunnelToken || "");
											setTunnelEdit(true);
										}}
										onCancel={() => {
											setPortDraft(String(s.serverPort));
											setHostDraft(s.publicHostname || "");
											setTokenDraft(s.tunnelToken || "");
											setTunnelEdit(false);
										}}
										onSave={() => {
											c.patch({
												serverPort: Number(portDraft) || 8791,
												publicHostname: hostDraft
													.trim()
													.replace(/^https?:\/\//i, "")
													.replace(/\/+$/, ""),
												tunnelToken: tokenDraft.trim(),
											});
											setTunnelEdit(false);
											c.flash(
												"QR connection saved. Restart Customer QR if it is already on.",
											);
										}}
									/>
								}
							>
								<div className="st-two">
									<div className="st-field">
										<label htmlFor="st-retention">{t("settings.autoDeleteDays")}</label>
										<input
											id="st-retention"
											className="ui-input"
											type="number"
											min={0}
											inputMode="numeric"
											value={retDraft}
											onChange={(e) => setRetDraft(e.target.value)}
											onBlur={commitRetention}
											onKeyDown={blurOnEnter}
										/>
										<p className="st-hint">{t("settings.autoDeleteDaysHint")}</p>
									</div>
									<div className="st-field">
										<label htmlFor="st-maxupload">{t("settings.maxUploadMb")}</label>
										<input
											id="st-maxupload"
											className="ui-input"
											type="number"
											min={1}
											max={500}
											inputMode="numeric"
											value={maxDraft}
											onChange={(e) => setMaxDraft(e.target.value)}
											onBlur={commitMaxUpload}
											onKeyDown={blurOnEnter}
										/>
										<p className="st-hint">{t("settings.maxUploadHint")}</p>
									</div>
								</div>
								<div className="st-divider" />
								<h3 className="st-sub">{t("settings.publicTunnel")}</h3>
								<div className={"st-fields" + (tunnelEdit ? " st-fields--editing" : "")}>
									<SettingsRow
										label={t("settings.qrServerPort")}
										type="number"
										value={s.serverPort}
										editing={tunnelEdit}
										draft={portDraft}
										onDraft={setPortDraft}
									/>
									<SettingsRow
										label={t("settings.publicHostname")}
										value={s.publicHostname}
										placeholder="andheri.example.com"
										editing={tunnelEdit}
										draft={hostDraft}
										onDraft={setHostDraft}
									/>
									<div className="st-span-2">
										<SettingsRow
											label={t("settings.tunnelToken")}
											value={s.tunnelToken}
											placeholder={t("settings.tunnelTokenPh")}
											editing={tunnelEdit}
											draft={tokenDraft}
											onDraft={setTokenDraft}
											type="password"
											secret
										/>
									</div>
								</div>
								<p className="st-footnote">
									Fallback when not signed in. Prefer PrintHub Cloud
									(docs/BRIDGE.md). Leave blank for a quick tunnel; hostname +
									token give a stable laminated QR — see docs/TUNNEL.md. Customer
									QR (PrintHub Cloud when signed in):{" "}
									<button
										type="button"
										className="linkish"
										onClick={() => c.setPage("transfer")}
									>
										Transfer
									</button>{" "}
									or Counter → Receive files. Files are never stored on the VPS;
									auto-delete uses the retention days above.
								</p>
							</StCard>
						</>
					)}

					{tab === "billing" && (<>
						<StCard
							title={t("settings.pricingUpiTitle")}
							desc={t("settings.pricingUpiDesc")}
						>
							<div className="st-rows">
								{s.shopMode ? (
									<SettingToggle
										title={t("settings.enablePricing")}
										hint="Adds prices to services, bills and receipts."
										label="Pricing"
										on={s.pricingEnabled}
										onChange={(v) => c.patch({ pricingEnabled: v })}
									/>
								) : (
									<div className="st-notice">
										{t("settings.pricingNeedsShopMode")}{" "}
										<button
											type="button"
											className="linkish"
											onClick={() => setTab("shop")}
										>
											{t("settings.turnOnShopMode")}
										</button>{" "}
										{t("settings.toEnablePricing")}
									</div>
								)}
								{s.shopMode && s.pricingEnabled && (
									<SettingToggle
										title={t("settings.trackPayments")}
										label="Track Cash / UPI payments"
										hint="Show Cash/UPI buttons and paid status on Print requests and Billing. Turn off if you only want to print without tracking payments."
										on={s.paymentTrackingEnabled !== false}
										onChange={(v) =>
											c.patch(v ? { paymentTrackingEnabled: true } : { paymentTrackingEnabled: false, autoMarkPaidOnPrint: false })
										}
									/>
								)}
								{s.shopMode && s.pricingEnabled && s.paymentTrackingEnabled !== false && (
									<SettingToggle
										title={t("settings.autoPaid")}
										label="Auto-paid on print"
										hint="Rush hour: when a request finishes printing (Fast print or the Print dialog), its bill is marked Paid (Cash) and the customer phone is updated. You can still Undo or switch to UPI on Print requests or Billing."
										on={Boolean(s.autoMarkPaidOnPrint)}
										onChange={(v) => c.patch({ autoMarkPaidOnPrint: v })}
									/>
								)}
								<Suspense fallback={<div className="muted" style={{ padding: 8 }}>Loading UPI setup…</div>}>
									<UpiSetup settings={s} patch={c.patch} flash={c.flash} />
								</Suspense>
								<SettingToggle
									title={t("settings.upiPhonePay")}
									label="UPI pay on customer phone"
									hint="After a customer sends a file, their phone shows Pay with UPI and opens GPay, PhonePe, Paytm or another UPI app. If pricing is on, the exact bill amount is filled in. If pricing or shop mode is off, the UPI app opens to your shop UPI ID and the customer types the amount you tell them. Only needs a valid shop UPI ID."
									on={Boolean(s.upiCollectEnabled)}
									onChange={(on) => {
										if (!on) {
											c.patch({ upiCollectEnabled: false });
											return;
										}
										if (!validUpiId(s.upiId ?? "")) {
											c.flash("Enter a valid shop UPI ID before turning on phone pay.");
											return;
										}
										c.patch({ upiCollectEnabled: true });
										c.flash("Show the updated Customer QR. Phone pay uses that shop link.");
									}}
								/>
								<p className="st-footnote st-footnote--flat">
									While phone pay is on, customer uploads use this computer’s shop
									link so the pay button can open a UPI app. Show the Customer QR
									again after you turn this on. You still mark Paid UPI after the
									credit arrives.
								</p>
								<div className="st-field">
									<label htmlFor="receipt-footer">{t("settings.receiptFooter")}</label>
									<input
										id="receipt-footer"
										className="ui-input"
										value={s.receiptFooter ?? ""}
										onChange={(e) => c.patch({ receiptFooter: e.target.value })}
									/>
								</div>
							</div>
						</StCard>
						<Suspense fallback={<div className="muted" style={{ padding: 8 }}>{t("common.loading")}</div>}>
							<TypingSettingsCard settings={s} patch={c.patch} />
						</Suspense>
						<Suspense fallback={<div className="muted" style={{ padding: 8 }}>{t("common.loading")}</div>}>
							<GstSettingsCard settings={s} onChange={(gst) => c.patch({ gst })} />
						</Suspense>
						<Suspense fallback={<div className="muted" style={{ padding: 8 }}>Loading WhatsApp templates…</div>}>
							<WhatsAppTemplatesCard settings={s} patch={c.patch} flash={c.flash} />
						</Suspense>
						<Suspense fallback={<div className="muted" style={{ padding: 8 }}>{t("common.loading")}</div>}>
							<PickupReminderSettingsCard settings={s} patch={c.patch} />
						</Suspense>
					</>)}

					{tab === "backup" && (
						<>
							<Suspense fallback={<div className="muted" style={{ padding: 12 }}>Loading updates…</div>}>
								<UpdatesAndBackupsCard
									onUpdateFound={(res) => c.setAvailableUpdate(res)}
									flash={c.flash}
								/>
							</Suspense>
							<Suspense fallback={null}>
								<ReliabilityCard flash={c.flash} />
							</Suspense>
							<StCard
								title={t("settings.manualBackup")}
								desc={
									c.docs.length +
									" file(s) · " +
									fmtSize(c.docs.reduce((a, d) => a + d.size, 0)) +
									" · " +
									c.jobs.length +
									" job(s) — settings, jobs and documents are included. Documents never leave this computer."
								}
							>
								<div className="st-btn-row">
									<button type="button" className="btn secondary" onClick={exportBackup}>{t("settings.exportBackup")}</button>
									<label className="btn secondary" style={{ cursor: "pointer" }}>
										{t("settings.importBackup")}<input
											type="file"
											accept=".json,application/json"
											hidden
											onChange={importBackup}
										/>
									</label>
								</div>
								<p className="st-footnote st-footnote--flat">
									{t("settings.helpLine")}</p>
							</StCard>
						</>
					)}

					{tab === "account" && (
						<>
							<StCard title={t("settings.accountTitle")}>
								<div className="st-account-row">
									<div className="st-account-text">
										<p className="st-account-label">{t("settings.session")}</p>
										<p className="st-account-value">{c.isOfflineDemo ? t("nav.offlineDemo") : c.email || t("nav.offlineDemo")}</p>
										<p className="st-hint">
											{t("settings.sessionDesc")}</p>
									</div>
									<div className="st-btn-row">
										<button type="button" className="btn secondary" onClick={c.isOfflineDemo ? c.exitOfflineDemo : c.onSignOut}>
											{c.isOfflineDemo ? t("settings.signInCreate") : t("auth.signIn")}
										</button>
										{c.email && !c.isOfflineDemo && (
											<button type="button" className="btn secondary" onClick={c.onSignOut}>
												Sign out
											</button>
										)}
									</div>
								</div>
							</StCard>
							<StCard title={t("settings.aboutTitle")}>
								<p className="st-about-line">
									<strong>PrintHub v{__APP_VERSION__}</strong> — {t("settings.aboutTagline")}
									{t("auth.stayOnDevice")}
								</p>
								{c.appConfig.transparency_note && (
									<p className="st-hint">{c.appConfig.transparency_note}</p>
								)}
								<div className="st-btn-row">
									<button
										type="button"
										className="btn secondary"
										onClick={() => c.setPage("portal")}
									>
										{t("settings.featureChecklist")}
									</button>
								</div>
								<div className="st-btn-row st-help-links">
									<a
										href={WEBSITE_URL + "/help"}
										className="btn secondary"
										onClick={(e) => {
											e.preventDefault();
											void openWebsiteUrl(WEBSITE_URL + "/help");
										}}
									>
										{t("links.helpCenter")}
									</a>
									<a
										href={whatsNewUrl(__APP_VERSION__)}
										className="btn secondary"
										onClick={(e) => {
											e.preventDefault();
											void openWebsiteUrl(whatsNewUrl(__APP_VERSION__));
										}}
									>
										{t("links.whatsNew")}
									</a>
								</div>
							</StCard>
							{!c.isOfflineDemo && (
							<StCard
								title="Danger zone"
								desc="Deleting your account removes it from the server. Local documents stay on this computer."
								className="st-danger"
							>
								<div className="st-btn-row">
									<button
										type="button"
										className="btn danger"
										onClick={async () => {
											if (
												confirm(
													"Delete your account? Local documents stay on this computer.",
												)
											) {
												try {
													await deleteAccount();
													c.onSignOut();
												} catch (e) {
													c.fail(e);
												}
											}
										}}
									>
										Delete account
									</button>
								</div>
							</StCard>
							)}
							<Suspense fallback={<div className="muted" style={{ padding: 8 }}>{t("common.loading")}</div>}>
								<ReferralCard
									signedIn={!c.isOfflineDemo}
									onNotify={(m, tone) => (tone === "err" ? c.fail(m) : c.flash(m))}
								/>
							</Suspense>
							{/* Non-work area: compact ad card, renders nothing (zero height) while ads are off. */}
							<AdSlot
								slot="desktop_about_card"
								config={c.appConfig}
								preview={Boolean(c.settings.previewAds)}
								className="st-about-ad"
							/>
						</>
					)}
				</div>
			</div>
		</Head>
	);
}
