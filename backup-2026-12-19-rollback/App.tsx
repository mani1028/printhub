import pdfjsLicense from "pdfjs-dist/LICENSE?url";
import QRCode from "qrcode";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { BrandMark } from "./components/BrandMark";
import { Modal } from "./components/Modal";
import { EmptyState, PageWrap } from "./components/PageWrap";
import { PdfPagePreview, usePdfDocument } from "./components/PdfPagePreview";
import { PdfPageStrip } from "./components/PdfPageStrip";
import { ToastStack } from "./components/ToastStack";
import {
	accessToken,
	apiConfigured,
	apiDisplayUrl,
	login as apiLogin,
	apiOrigin,
	register as apiRegister,
	createPairingCode,
	type DeviceInfo,
	deleteAccount,
	listDevices,
	pingApi,
	registerThisDevice,
	revokeDevice,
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
	cloudBridgeStatus,
	deleteDocument,
	exportDocument,
	inTauri,
	listPrinters,
	type PrinterInfo,
	printFile,
	readOriginalDocument,
	type ServerStatus,
	saveDocument,
	serverStatus,
	startCloudBridge,
	startServer,
	stopCloudBridge,
	stopServer,
	takeCustomerUploads,
} from "./lib/tauri";
import {
	type DocItem,
	defaultOptions,
	defaultSettings,
	fmtSize,
	type Job,
	type JobStatus,
	newToken,
	nextRequestNo,
	type PrintOptions,
	pagesToPrint,
	parseRange,
	quote,
	type Settings,
	sha256,
	type TwoUpLayout,
	uid,
} from "./lib/types";
import { Suggestions } from "./pages/Suggestions";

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
	| "portal"
	| "suggestions";
const navPaths = {
	inbox: "M3 13l3-8h12l3 8v6H3z M3 13h5l2 3h4l2-3h5",
	transfer: "M3 7h17l-4-4 M21 17H4l4 4",
	pdf: "M14 3H5v18h14V8z M14 3v5h5 M9 12h6 M9 16h4",
	devices: "M6 16H2V8h20v8h-4 M6 8V3h12v5 M6 13h12v8H6z M18 10.5h.5",
	settings: "M4 7h5m4 0h7M4 17h8m4 0h4 M9 5h4v4H9z M12 15h4v4h-4z",
	shop: "M4 10v11h16V10 M2 10l3-7h14l3 7H2z M9 21v-7h6v7",
	suggestions: "M12 5v14 M5 12h14",
};

function NavIcon({ name }: { name: keyof typeof navPaths }) {
	return (
		<svg
			className="nav-icon"
			viewBox="0 0 24 24"
			width="22"
			height="22"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.9"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
		>
			<path d={navPaths[name]} />
		</svg>
	);
}

const MAIN_NAV: { id: Page; label: string; icon: keyof typeof navPaths }[] = [
	{ id: "home", label: "Print requests", icon: "inbox" },
	{ id: "transfer", label: "Transfer", icon: "transfer" },
	{ id: "pdf", label: "PDF tools", icon: "pdf" },
	{ id: "devices", label: "Devices", icon: "devices" },
];
const SHOP_NAV: {
	id: Page;
	label: string;
	hint: string;
	icon: keyof typeof navPaths;
} = {
	id: "shop",
	label: "Shop mode",
	hint: "Services, rates and reports",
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

export default function App() {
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
	const [authed, setAuthed] = useState(
		() => localStorage.getItem(LS.auth) === "1",
	);
	const [email, setEmail] = useState(
		() => localStorage.getItem(LS.email) ?? "",
	);
	const [settings, setSettings] = useState<Settings>(() =>
		load(LS.settings, defaultSettings),
	);
	const [{ docs, jobs }, setWorkspace] = useState(initialWorkspace);
	const workspaceRef = useRef(initialWorkspace);
	const pendingWrite = useRef(Promise.resolve());
	const [page, setPage] = useState<Page>("home");
	const [printJobId, setPrintJobId] = useState<string | null>(null);
	const [printing, setPrinting] = useState(false);
	const printInFlight = useRef(false);
	const exportInFlight = useRef(false);
	const [editingPdf, setEditingPdf] = useState(false);
	const [navOpen, setNavOpen] = useState(false);
	const [msg, setMsg] = useState("");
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
		const t = setTimeout(() => setMsg(""), 4500);
		return () => clearTimeout(t);
	}, [msg]);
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
	const flash = useCallback((m: string) => {
		setMsg(m);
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
				token: newToken(),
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
								newWaitingJob(d.id, d.name, d.pages, d.options),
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
			const pages =
				mime === "application/pdf" || /\.pdf$/i.test(item.filename)
					? await pdf.pdfPageCount(dataUrl)
					: 1;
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
				return {
					docs,
					jobs: [
						{
							id: uid(),
							requestNo: nextRequestNo(),
							token: item.token,
							uploadId: item.uploadId,
							originalPath: item.savedPath,
							title: item.filename,
							kind: "print",
							docId,
							status: "received",
							options,
							customerOptions: { ...options },
							pages,
							amount: quote(settings, billPages, options),
							createdAt: Date.now(),
							...(name ? { customerName: name } : {}),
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
		const ingest = () => {
			void ingestCustomerUploads().catch(fail);
		};
		ingest();
		const t = setInterval(ingest, 2500);
		return () => clearInterval(t);
	}, [authed, ingestCustomerUploads, fail]);

	useEffect(() => {
		if (page === "files" || page === "ink") setPage("home");
	}, [page]);

	const patch = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));

	async function addFiles(
		files: FileList | File[],
		source: DocItem["source"] = "import",
	) {
		const tokens: string[] = [];
		for (const f of [...files]) {
			if (
				!/(pdf|png|jpe?g)$/i.test(f.name) &&
				!/pdf|image\/(png|jpeg)/.test(f.type)
			) {
				fail(`"${f.name}" is not supported. Use PDF, JPG or PNG.`);
				continue;
			}
			{
				const maxMb = Math.max(1, Number(settings.maxUploadMb) || 100);
				if (f.size > maxMb * 1048576) {
					fail(`"${f.name}" is over the ${maxMb} MB limit.`);
					continue;
				}
			}
			const buf = await f.arrayBuffer();
			const hash = await sha256(buf);
			const dataUrl = pdf.bytesToDataUrl(
				new Uint8Array(buf),
				f.type || "application/pdf",
			);
			const pages =
				f.type === "application/pdf" || /\.pdf$/i.test(f.name)
					? await pdf.pdfPageCount(dataUrl)
					: 1;
			const options = { ...defaultOptions };
			const docId = uid();
			let savedPath: string | undefined;
			if (inTauri) {
				try {
					savedPath = await saveDocument(f.name, dataUrl.split(",")[1]);
				} catch {
					/* keep local copy */
				}
			}
			const job = {
				...newWaitingJob(docId, f.name, pages, options),
				originalPath: savedPath,
			};
			try {
				await updateWorkspace((state) => ({
					docs: [
						{
							id: docId,
							name: f.name,
							size: f.size,
							pages,
							mime: f.type,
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
											amount: quote(
												settings,
												pagesToPrint(next.pages, options.pageRange),
												options,
											),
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
				? ["ready"]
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
					x.id === current.id ? { ...x, status } : x,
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
		const amount = quote(settings, billPages, opts);
		await executePrint(
			{ ...job, title: doc.name, options: opts, pages: doc.pages, amount },
			printer,
		);
	}

	async function executePrint(job: Job, printer: string) {
		if (printInFlight.current)
			throw new Error("Another print is already being submitted.");
		printInFlight.current = true;
		setPrinting(true);
		try {
			await submitPrint(job, printer);
		} finally {
			printInFlight.current = false;
			setPrinting(false);
		}
	}

	async function submitPrint(job: Job, printer: string) {
		const doc = docs.find((d) => d.id === job.docId);
		if (!doc) throw new Error("File for this request is missing.");
		const opts = normalizePrintOptions(job.options ?? doc.options);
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
				x.id === job.id ? { ...job, status: "printing" } : x,
			);
		});
		let message: string;
		try {
			if (inTauri) {
				const bytes = await pdf.preparePrintPdf(doc.dataUrl, opts);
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
					...(duplex && isLandscapeTwoUp(opts) ? { shortEdge: true } : {}),
				});
				message =
					r.message +
					(r.physical_confirmed
						? ""
						: " Check the output before marking it collected in Completed.");
			} else {
				await new Promise((r) => setTimeout(r, 600));
				message =
					"Review mode: print simulated. Installed app sends to your printer.";
			}
		} catch (e) {
			await setJobs((jobs) =>
				jobs.map((x) => (x.id === job.id ? { ...x, status: "failed" } : x)),
			);
			throw e;
		}
		try {
			await updateWorkspace(
				(state) => ({
					...state,
					jobs: state.jobs.map((x) =>
						x.id === job.id && x.status === "printing"
							? { ...x, status: "ready" }
							: x,
					),
				}),
				{ id: job.id, revisions: [] },
			);
		} catch {
			throw new Error(
				"Print was submitted, but the request status could not be saved. Check the printer before retrying.",
			);
		}
		flash(message);
	}

	async function cancelPrintRequest(jobId: string) {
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
		setAuthed(false);
	};
	if (!authed) return <Auth onDone={finishAuth} patch={patch} />;
	if (!settings.shopName)
		return <ShopSetup settings={settings} patch={patch} />;

	const ctx = {
		settings,
		patch,
		docs,
		setDocs,
		jobs,
		setJobs,
		addFiles,
		addBytes,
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
		openPdfTools,
		openPrintSettings: setPrintJobId,
		printing,
		editingPdf,
		setEditingPdf,
		onSignOut,
	};
	const printJob = jobs.find(
		(job) => job.id === printJobId && job.kind === "print",
	);
	const printDoc = printJob && docs.find((doc) => doc.id === printJob.docId);
	const navMain = navItems.filter((n) => n.id !== "settings");
	const userLabel = settings.ownerName || email.split("@")[0] || "User";

	const goPage = (p: Page) => {
		setPage(p);
		setNavOpen(false);
	};
	const dismissToast = () => {
		setMsg("");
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
						<span className="brand-tag">Print desk</span>
					</div>
				</div>
				<nav className="sidebar-nav">
					<p className="sidebar-section" id="sidebar-nav-label">
						Workspace
					</p>
					{navMain.map((n) => (
						<button
							key={n.id}
							aria-current={page === n.id ? "page" : undefined}
							type="button"
							className={"navbtn" + (page === n.id ? " on" : "")}
							onClick={() => goPage(n.id)}
						>
							<span className="navbtn-label">
								<NavIcon name={n.icon} />
								{n.label}
							</span>
						</button>
					))}
				</nav>
				<div className="sidebar-foot">
					<button
						type="button"
						className={"navbtn" + (page === "suggestions" ? " on" : "")}
						aria-current={page === "suggestions" ? "page" : undefined}
						onClick={() => goPage("suggestions")}
					>
						<span className="navbtn-label">
							<NavIcon name="suggestions" />
							Suggestions
						</span>
					</button>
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
							<span>{settings.shopName} · Settings</span>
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
						onClick={() => setNavOpen((o) => !o)}
					>
						Menu
					</button>
					<span className="app-topbar-title">
						{navMain.find((n) => n.id === page)?.label ??
							(page === "settings"
								? "Settings"
								: page === "shop"
									? "Shop mode"
									: page === "suggestions"
										? "Suggestions"
										: "PrintHub")}
					</span>
				</header>
				<ToastStack message={msg} error={err} onDismiss={dismissToast} />
				{!inTauri && page === "home" && (
					<div className="browser-hint">
						Preview mode — install the desktop app for customer QR and real
						printing.
					</div>
				)}
				{page === "home" && <HomePage c={ctx} />}
				{page === "transfer" && <TransferPage c={ctx} />}
				{page === "pdf" && <Editor {...ctx} />}
				{page === "devices" && <DevicesPage {...ctx} />}
				{page === "shop" && settings.shopMode && <ShopPage c={ctx} />}
				{page === "settings" && <SettingsPage {...ctx} />}
				{page === "suggestions" && (
					<Suggestions
						shopName={settings.shopName}
						ownerName={settings.ownerName}
						email={email}
					/>
				)}
				{page === "portal" && <TestPortal c={ctx} />}
				{printJob && printDoc && (
					<PrintSettingsDialog
						key={printJob.id}
						job={printJob}
						doc={printDoc}
						onClose={() => setPrintJobId(null)}
						downloadCopy={downloadCopy}
						onPrint={async (options, printer) => {
							if (printing || editingPdf || !isWaitingPrintJob(printJob))
								throw new Error(
									"This request is no longer available to print.",
								);
							await printRequest(printJob, printDoc, options, printer);
						}}
					/>
				)}
			</main>
		</div>
	);
}

type Ctx = {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
	docs: DocItem[];
	setDocs: (update: (docs: DocItem[]) => DocItem[]) => void;
	jobs: Job[];
	setJobs: (update: (jobs: Job[]) => Job[]) => Promise<void>;
	addFiles: (f: FileList | File[], s?: DocItem["source"]) => Promise<void>;
	addBytes: (n: string, b: Uint8Array, s?: DocItem["source"]) => void;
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
	editingPdf: boolean;
	setEditingPdf: (editing: boolean) => void;
	onSignOut: () => void;
	flash: (m: string) => void;
	fail: (e: unknown) => void;
	setPage: (p: Page) => void;
	email: string;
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

function customerServerArgs(s: Settings) {
	return {
		port: s.serverPort,
		token: s.serverToken,
		shopName: s.shopName,
		qrTagline: s.qrTagline,
		shopLogoDataUrl: s.shopLogoDataUrl,
		shopPhone: s.phone,
		qrBgPreset: s.qrStandeeBgPreset || "lavender",
		qrBgColor: s.qrStandeeBgColor || "#eeedff",
		qrBgImageDataUrl: s.qrStandeeBgImageDataUrl || "",
		pricingEnabled: s.pricingEnabled,
		bwRate: s.bwRate,
		colourRate: s.colourRate,
		minimumOrder: s.minimumOrder,
		publicHostname: s.publicHostname?.trim() || "",
		tunnelToken: s.tunnelToken?.trim() || "",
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
	patch,
}: {
	onDone: (email: string) => void;
	patch: (p: Partial<Settings>) => void;
}) {
	const [mode, setMode] = useState<"in" | "up">("in");
	const [email, setEmail] = useState(
		() => localStorage.getItem(LS_REMEMBER) ?? "demo@printhub.shop",
	);
	const [pw, setPw] = useState("");
	const [shop, setShop] = useState("");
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

	const title = mode === "in" ? "Welcome back" : "Create your workspace";
	const subtitle =
		mode === "in"
			? "Sign in to your PrintHub workspace."
			: "Free account · documents stay on this PC.";

	return (
		<div className="auth-screen">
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

					{!apiConfigured && (
						<p className="notice auth-notice">
							Add <code>apps/desktop/.env</code> with <code>VITE_API_URL</code>{" "}
							and restart <code>npm run dev</code>.
						</p>
					)}
					{apiConfigured && apiOk === false && (
						<p className="error auth-error" role="alert">
							Cannot reach server at {apiDisplayUrl}. Check network or use
							Continue offline below.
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
							Continue with Google
						</button>
					)}

					{mode === "in" && (
						<p className="auth-divider">
							<span>or sign in with email</span>
						</p>
					)}

					<form
						className="auth-form"
						onSubmit={(e) => {
							e.preventDefault();
							if (!apiConfigured || busy) return;
							void run(async () => {
								if (mode === "in") {
									const u = await apiLogin(email, pw);
									onDone(u.identities[0]?.email ?? email);
								} else {
									const u = await apiRegister(email, pw, shop);
									patch({ shopName: shop || u.shop_name });
									onDone(u.identities[0]?.email ?? email);
								}
							});
						}}
					>
						{mode === "up" && (
							<div className="field">
								<label htmlFor={`${authId}-shop`}>Shop name</label>
								<input
									id={`${authId}-shop`}
									value={shop}
									onChange={(e) => setShop(e.target.value)}
									placeholder="e.g. Sri Sai Xerox"
									required
								/>
							</div>
						)}
						<div className="field">
							<label htmlFor={`${authId}-email`}>Email</label>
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
						<div className="field">
							<label htmlFor={`${authId}-password`}>Password</label>
							<div className="pw-wrap">
								<input
									id={`${authId}-password`}
									type={showPw ? "text" : "password"}
									required
									minLength={8}
									value={pw}
									onChange={(e) => setPw(e.target.value)}
									autoComplete={
										mode === "up" ? "new-password" : "current-password"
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
						{mode === "in" && (
							<div className="auth-row spread">
								<label className="check-row">
									<input
										type="checkbox"
										checked={remember}
										onChange={(e) => setRemember(e.target.checked)}
									/>{" "}
									Remember me
								</label>
								<button
									type="button"
									className="linkish subtle"
									onClick={() =>
										setErr(
											"Reset password on the PrintHub website account page when available.",
										)
									}
								>
									Forgot password?
								</button>
							</div>
						)}
						<button
							className="btn block auth-submit"
							type="submit"
							disabled={busy || !apiConfigured}
						>
							{busy
								? "Please wait…"
								: mode === "in"
									? "Sign in"
									: "Create account"}
						</button>
					</form>

					<p className="auth-switch">
						{mode === "in" ? "New to PrintHub? " : "Already have an account? "}
						<button
							type="button"
							className="linkish"
							onClick={() => {
								setMode(mode === "up" ? "in" : "up");
								setErr("");
							}}
						>
							{mode === "in" ? "Create an account" : "Sign in"}
						</button>
					</p>

					<div className="auth-offline-block">
						<button
							type="button"
							className="btn outline block auth-offline-btn"
							onClick={() => onDone("test-mode@local")}
						>
							<OfflineGlyph /> Continue offline
						</button>
						<p className="small muted">
							Use local printing and PDF tools without signing in.
						</p>
					</div>

					<p className="auth-trust">
						<ShieldGlyph /> Your documents stay on your device.
					</p>
				</div>
			</section>

			<aside className="auth-hero">
				<div className="auth-hero-scene" aria-hidden>
					<div className="mock-pdf">PDF</div>
					<div className="mock-printer">
						<div className="mock-printer-top" />
						<div className="mock-printer-body" />
					</div>
					<div className="mock-phone">
						<div className="mock-phone-screen">
							<div className="mock-qr" />
							<span className="mock-phone-label">PrintHub</span>
						</div>
					</div>
					<div className="mock-laptop">
						<div className="mock-laptop-screen">
							<div className="mock-ui-bar" />
							<div className="mock-ui-lines">
								<i />
								<i />
								<i />
							</div>
						</div>
						<div className="mock-laptop-base" />
					</div>
				</div>
				<h2 className="auth-hero-title">Print smarter.</h2>
				<p className="auth-hero-text">
					Receive files, prepare documents and print from one place.
				</p>
			</aside>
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
	const setupId = useId();
	return (
		<div className="authwrap">
			<div className="card authcard">
				<h1>Welcome to PrintHub</h1>
				<p className="muted">
					Free printing workspace. Set a name for this computer and your shop or
					office.
				</p>
				<div className="field">
					<label htmlFor={`${setupId}-device`}>Display name for this computer</label>
					<input
						id={`${setupId}-device`}
						value={f.deviceName}
						onChange={(e) => setF({ ...f, deviceName: e.target.value })}
						placeholder="Office PC"
					/>
				</div>
				<div className="field">
					<label htmlFor={`${setupId}-shop`}>Shop or workspace name *</label>
					<input
						id={`${setupId}-shop`}
						value={f.shopName}
						onChange={(e) => setF({ ...f, shopName: e.target.value })}
						placeholder="e.g. Sri Sai Xerox, Warangal"
					/>
				</div>
				{(["ownerName", "phone"] as const).map((k) => (
					<div className="field" key={k}>
						<label htmlFor={`${setupId}-${k}`}>
							{
								{
									ownerName: "Your name (optional)",
									phone: "Mobile (optional)",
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
					Printing shop mode (services, rates, cyber café tools)
				</label>
				<button
					type="button"
					className="btn block"
					disabled={!f.shopName.trim()}
					onClick={() => patch({ ...settings, ...f })}
				>
					Continue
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
	};
}

function useCustomerQr(c: Ctx) {
	const s = c.settings;
	const [srv, setSrv] = useState<ServerStatus | null>(null);
	const [qr, setQr] = useState("");
	useEffect(() => {
		if (!inTauri) return;
		void (async () => {
			try {
				const cloud = asServerStatus(await cloudBridgeStatus());
				if (cloud.running && cloud.url) {
					setSrv(cloud);
					return;
				}
				setSrv(await serverStatus());
			} catch {
				/* ignore */
			}
		})();
	}, []);
	useEffect(() => {
		if (srv?.url)
			QRCode.toDataURL(srv.url, { width: 240, margin: 1 })
				.then(setQr)
				.catch(() => {});
	}, [srv?.url]);

	async function startReceiving(settings: Settings) {
		const token = accessToken();
		const api = apiOrigin();
		const maxMb = Math.max(
			1,
			Math.min(500, Number(settings.maxUploadMb) || 100),
		);
		// Prefer PrintHub Cloud when signed in — VPS is a byte relay only; files stay on this PC.
		if (apiConfigured && token && settings.shopName.trim()) {
			const branding = {
				shopLogoDataUrl: settings.shopLogoDataUrl,
				pricingEnabled: settings.pricingEnabled,
				pricing: {
					bwRate: settings.bwRate,
					colourRate: settings.colourRate,
					minimumOrder: settings.minimumOrder,
				},
			};
			const next = asServerStatus(
				await startCloudBridge({
					apiBaseUrl: api,
					accessToken: token,
					shopName: settings.shopName.trim(),
					maxUploadBytes: maxMb * 1048576,
					brandingJson: JSON.stringify(branding),
				}),
			);
			return next;
		}
		return startServer(customerServerArgs(settings));
	}

	async function stopReceiving(current: ServerStatus | null) {
		if (current?.mode === "cloud")
			return asServerStatus(await stopCloudBridge());
		return stopServer();
	}

	async function toggle() {
		if (!inTauri) {
			c.flash("Install the desktop app to turn on customer QR uploads.");
			return;
		}
		try {
			if (srv?.running) setSrv(await stopReceiving(srv));
			else {
				const next = await startReceiving(s);
				setSrv(next);
				c.flash(
					next.mode === "cloud"
						? `Customer QR ready — ${next.slug ? `/${next.slug}` : "cloud"} · files stay on this PC`
						: next.url?.startsWith("https://")
							? "Customer QR ready — works without shop Wi‑Fi (internet required)."
							: "Customer QR on — shop Wi‑Fi only.",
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
	publicLink,
}: {
	settings: Settings;
	qr: string;
	publicLink?: boolean;
}) {
	const shop = settings.shopName.trim() || "Your print shop";
	const tagline =
		settings.qrTagline.trim() || "Scan to send your file for printing";
	const preset = settings.qrStandeeBgPreset || "lavender";
	const offWifi = Boolean(publicLink || settings.publicHostname?.trim());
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
			<p className="qr-standee-wifi">
				{offWifi
					? "Internet required · No app or login"
					: "Same shop Wi‑Fi · No app or login"}
			</p>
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

function ReceiveQrPanel({
	c,
	onOpenWorkspace,
}: {
	c: Ctx;
	onOpenWorkspace?: () => void;
}) {
	const { srv, qr, toggle, saveBranding, copyUrl } = useCustomerQr(c);
	const [customize, setCustomize] = useState(false);
	const on = Boolean(srv?.running);
	const cloudOn = srv?.mode === "cloud";
	const publicQr = Boolean(
		cloudOn ||
			c.settings.publicHostname?.trim() ||
			srv?.tunnelRunning ||
			srv?.url?.startsWith("https://"),
	);
	return (
		<div className="receive-panel">
			<div className="receive-toolbar">
				<div className="receive-toolbar-row receive-toolbar-row--toggle">
					<SettingToggle
						title="Customer uploads"
						hint={
							on
								? cloudOn
									? `On — PrintHub Cloud · /s/${srv?.slug || "…"} · files stay on this PC`
									: publicQr
										? srv?.tunnelRunning
											? "On — public HTTPS; customers need internet (no shop Wi‑Fi)"
											: "On — public hostname set; check tunnel token or restart Customer QR"
										: "On — customers on shop Wi‑Fi can send files"
								: apiConfigured
									? "Off — sign in + shop name → PrintHub Cloud QR (no shop Wi‑Fi)"
									: "Off — turn on to show QR and accept uploads"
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
				{on && publicQr && (
					<p className="receive-lead receive-lead--compact muted" role="status">
						{cloudOn ? "Cloud QR: " : "Public QR: "}
						{srv?.url}
						{cloudOn
							? " · VPS relays only · retention on this PC"
							: srv?.tunnelRunning
								? " · Tunnel running"
								: c.settings.publicHostname?.trim()
									? c.settings.tunnelToken?.trim()
										? " · Tunnel not running"
										: " · Add tunnel token in Settings"
									: ""}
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
					<BrandedQrStandee
						settings={c.settings}
						qr={qr}
						publicLink={publicQr}
					/>
					<button
						type="button"
						className="btn secondary block"
						onClick={printStandee}
					>
						Print counter standee
					</button>
				</div>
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

const REQUEST_PAGE_SIZE = 10;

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

function HomePage({ c }: { c: Ctx }) {
	const { srv, qr, toggle, saveBranding, copyUrl } = useCustomerQr(c);
	const qrOnline = Boolean(srv?.running);
	const [qrView, setQrView] = useState<"preview" | "settings" | null>(null);
	const [drag, setDrag] = useState(false);
	const [requestQ, setRequestQ] = useState("");
	const [tab, setTab] = useState<RequestTab>("Waiting");
	const [oldestFirst, setOldestFirst] = useState(false);
	const [page, setPage] = useState(0);
	const [viewId, setViewId] = useState<string>();
	const input = useRef<HTMLInputElement>(null);
	const qrSettingsButton = useRef<HTMLButtonElement>(null);
	const backToQr = () => {
		setQrView("preview");
		qrSettingsButton.current?.focus();
	};
	const showStatus = tab !== "Waiting";
	useEffect(() => {
		void tab;
		void requestQ;
		void oldestFirst;
		setPage(0);
	}, [tab, requestQ, oldestFirst]);
	useEffect(() => {
		const id = sessionStorage.getItem("pb.focusRequest");
		if (!id) return;
		const request = c.jobs.find((job) => job.id === id);
		if (request && requestTab(request) !== tab) {
			setTab(requestTab(request));
			setRequestQ("");
			return;
		}
		const q = requestQ.trim().toLowerCase();
		const list = c.jobs
			.filter((job) => job.kind === "print" && requestTab(job) === tab)
			.filter(
				(j) =>
					!q ||
					j.token.toLowerCase().includes(q) ||
					j.title.toLowerCase().includes(q) ||
					(j.customerName?.toLowerCase().includes(q) ?? false),
			)
			.sort((a, b) =>
				oldestFirst ? a.createdAt - b.createdAt : b.createdAt - a.createdAt,
			);
		const idx = list.findIndex((j) => j.id === id);
		if (idx >= 0) {
			const next = Math.floor(idx / REQUEST_PAGE_SIZE);
			if (next !== page) {
				setPage(next);
				return;
			}
		}
		const row = document.getElementById(`request-${id}`);
		if (row) {
			sessionStorage.removeItem("pb.focusRequest");
			row.focus();
		}
	}, [tab, requestQ, oldestFirst, page, c.jobs]);
	const requests = c.jobs.filter((job) => job.kind === "print");
	const tabJobs = requests.filter((job) => requestTab(job) === tab);
	const q = requestQ.trim().toLowerCase();
	const jobMatchesQ = (j: Job) =>
		!q ||
		j.token.toLowerCase().includes(q) ||
		j.title.toLowerCase().includes(q) ||
		(j.customerName?.toLowerCase().includes(q) ?? false);
	const visibleJobs = tabJobs
		.filter(jobMatchesQ)
		.sort((a, b) =>
			oldestFirst ? a.createdAt - b.createdAt : b.createdAt - a.createdAt,
		);
	const pageCount = Math.max(
		1,
		Math.ceil(visibleJobs.length / REQUEST_PAGE_SIZE),
	);
	const pageSafe = Math.min(page, pageCount - 1);
	const pageJobs = visibleJobs.slice(
		pageSafe * REQUEST_PAGE_SIZE,
		(pageSafe + 1) * REQUEST_PAGE_SIZE,
	);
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
					<h1>Print requests</h1>
					<p className="home-sub">Manage and track your print requests</p>
				</div>
				<div className="home-header-actions">
					<div className="status-pill">
						<span
							className={qrOnline ? "online" : undefined}
							role="status"
							aria-label="Customer QR status"
						>
							{qrOnline ? "Online" : "Offline"}
						</span>
						<Toggle
							label="Customer QR uploads"
							on={qrOnline}
							onChange={() => void toggle()}
						/>
					</div>
					{qrOnline && qr && (
						<button
							type="button"
							className="btn secondary"
							aria-haspopup="dialog"
							onClick={() => setQrView("preview")}
						>
							Show QR
						</button>
					)}
					<button
						type="button"
						className="btn"
						onClick={() => input.current?.click()}
					>
						+ Add from PC
					</button>
				</div>
			</header>

			{qrOnline && qr && (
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
								<button type="button" className="btn" onClick={printStandee}>
									Print standee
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
						<BrandedQrStandee
							settings={c.settings}
							qr={qr}
							publicLink={Boolean(
								srv?.mode === "cloud" ||
									c.settings.publicHostname?.trim() ||
									srv?.tunnelRunning ||
									srv?.url?.startsWith("https://"),
							)}
						/>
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
						className={name === tab ? "on" : ""}
						aria-pressed={name === tab}
						onClick={() => setTab(name)}
					>
						{name}{" "}
						<span className="count-badge">
							{requests.filter((job) => requestTab(job) === name).length}
						</span>
					</button>
				))}
			</fieldset>

			{!tabJobs.length ? (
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
						<p className="home-empty-title">No {tab.toLowerCase()} requests</p>
						{tab === "Waiting" && (
							<>
								<p className="muted small">
									Drop a PDF or image here, add from this PC, or let customers
									scan your shop QR.
								</p>
								<div className="home-empty-actions">
									<button
										type="button"
										className="btn"
										onClick={() => input.current?.click()}
									>
										Add from PC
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
												{customerName && (
													<span className="request-meta request-file-name">
														{j.title}
													</span>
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
																	{quote(c.settings, pages, options).toFixed(2)}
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
														</>
													)}
												</div>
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
																disabled={!doc || actionsBusy}
																onClick={() => c.openPrintSettings(j.id)}
															>
																{j.status === "failed" ? "Retry" : "Fast print"}
															</button>
															<button
																type="button"
																className="btn small secondary"
																disabled={
																	!doc || !isToolMime(doc) || actionsBusy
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
																className="btn small secondary"
																aria-haspopup="dialog"
																onClick={() => setViewId(j.id)}
															>
																View
															</button>
															<button
																type="button"
																className="btn small secondary"
																onClick={() =>
																	void c.downloadCopy(doc.dataUrl, doc.name)
																}
															>
																Download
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
							<p className="request-total small muted">
								{visibleJobs.length}{" "}
								{visibleJobs.length === 1 ? "request" : "requests"}
							</p>
							{pageCount > 1 && (
								<nav className="request-pagination" aria-label="Request pages">
									<button
										type="button"
										className="btn secondary small"
										disabled={pageSafe <= 0}
										onClick={() => setPage(pageSafe - 1)}
									>
										Previous
									</button>
									<span
										className="request-page-label small muted"
										aria-live="polite"
									>
										Page {pageSafe + 1} of {pageCount}
									</span>
									<button
										type="button"
										className="btn secondary small"
										disabled={pageSafe >= pageCount - 1}
										onClick={() => setPage(pageSafe + 1)}
									>
										Next
									</button>
								</nav>
							)}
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

function PairingCode({ pair }: { pair: DevicePairing }) {
	return (
		<>
			{pair.qr && (
				<img
					className="device-pair-qr"
					src={pair.qr}
					alt="Device pairing QR"
					width={180}
					height={180}
				/>
			)}
			<p className="small muted">
				This pairing code expires in {pair.expiresInMinutes} minutes.
			</p>
			<code className="device-pair-code">{pair.code}</code>
			<p className="small muted">
				The desktop app can generate pairing codes but can’t redeem them yet.
			</p>
		</>
	);
}

function TransferPage({ c }: { c: Ctx }) {
	const [pair, setPair] = useState<DevicePairing | null>(null);
	const [pairing, setPairing] = useState(false);
	const [expired, setExpired] = useState<SessionExpiredError | null>(null);
	return (
		<Head title="Transfer" sub="Customer uploads and computer pairing codes.">
			<div className="grid two transfer-grid">
				<div className="card transfer-card">
					<h2 className="transfer-card-title">Customer upload (QR)</h2>
					<ReceiveQrPanel c={c} onOpenWorkspace={() => c.setPage("settings")} />
				</div>
				<div className="card transfer-card transfer-card--pair">
					<h2 className="transfer-card-title">Computer pairing</h2>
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
	const [tab, setTab] = useState<"services" | "billing">("services");
	return (
		<Head
			title="Shop mode"
			sub="Optional services and billing for printing shops — hidden when shop mode is off."
		>
			<div className="seg tabs-bar">
				<button
					type="button"
					className={tab === "services" ? "on" : ""}
					onClick={() => setTab("services")}
				>
					Services
				</button>
				<button
					type="button"
					className={tab === "billing" ? "on" : ""}
					onClick={() => setTab("billing")}
				>
					Billing
				</button>
			</div>
			{tab === "services" ? (
				<Services {...c} embedded />
			) : (
				<Pricing {...c} embedded />
			)}
		</Head>
	);
}

function DevicesPage(c: Ctx) {
	return (
		<Head
			title="Devices"
			sub="Printers on this computer and other PCs linked to your account."
		>
			<div className="devices-grid">
				<Printers {...c} embedded />
				<MyDevices c={c} />
			</div>
		</Head>
	);
}

function DocumentPreview({ doc, zoom = 100 }: { doc: DocItem; zoom?: number }) {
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
}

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

function PrintSettingsDialog({
	job,
	doc,
	onClose,
	onPrint,
	downloadCopy,
}: {
	job: Job;
	doc: DocItem;
	onClose: () => void;
	onPrint: (options: PrintOptions, printer: string) => Promise<void>;
	downloadCopy: Ctx["downloadCopy"];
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
							{inTauri && (
								<label>
									Printer
									<input
										value={printer}
										placeholder="System default"
										onChange={(e) => setPrinter(e.target.value)}
									/>
								</label>
							)}
							{!windowsPrinting && (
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
	const [sel, setSel] = useState<string>("");
	const [over, setOver] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	const doc = c.docs.find((d) => d.id === sel) ?? c.docs[0];
	return (
		<Head
			title="Files"
			sub="From customer QR or from this PC. Everything stays on this computer."
		>
			<section
				className={"drop-zone" + (over ? " over" : "")}
				aria-label="Drop PDF, JPG, or PNG files"
				onDragOver={(e) => {
					e.preventDefault();
					setOver(true);
				}}
				onDragLeave={() => setOver(false)}
				onDrop={(e) => {
					e.preventDefault();
					setOver(false);
					c.addFiles(e.dataTransfer.files);
				}}
			>
				<strong>Drop PDF / JPG / PNG here</strong>
				<div className="muted small">or</div>
				<button type="button" className="btn" onClick={() => input.current?.click()}>
					Choose files
				</button>
				<input
					ref={input}
					type="file"
					multiple
					accept=".pdf,.jpg,.jpeg,.png"
					hidden
					onChange={(e) => e.target.files && c.addFiles(e.target.files)}
				/>
				<div className="small muted" style={{ marginTop: 8 }}>
					Max {c.settings.maxUploadMb ?? 100} MB per file · auto-cleanup after{" "}
					{c.settings.retentionDays} day(s) · duplicates detected by hash
				</div>
			</section>
			<div className="grid doc-split">
				<div className="card section-card">
					<h2 className="card-title">Workspace ({c.docs.length})</h2>
					{c.docs.length === 0 && (
						<EmptyState
							title="No documents yet"
							hint="Drop files above or receive from customer QR on Home."
						/>
					)}
					<section className="files-cards" aria-label="Documents">
						{c.docs.map((d) => (
							<button
								key={d.id}
								type="button"
								className={"file-card" + (doc?.id === d.id ? " on" : "")}
								onClick={() => setSel(d.id)}
							>
								<div className="file-card-main">
									<strong>{d.name}</strong>
									{d.duplicate && <span className="pill amber">duplicate</span>}
									<div className="small muted">
										{d.pages} pg · {fmtSize(d.size)} · {d.source}
									</div>
								</div>
								<div className="file-card-actions">
									<button
										type="button"
										className="btn small danger"
										onClick={(e) => {
											e.stopPropagation();
											c.setDocs((x) => x.filter((y) => y.id !== d.id));
										}}
									>
										Delete
									</button>
								</div>
							</button>
						))}
					</section>
					<div className="table-wrap">
						<table className="data-table files-table-desktop">
							<thead>
								<tr>
									<th>File</th>
									<th>Pages</th>
									<th>Size</th>
									<th>Source</th>
									<th></th>
								</tr>
							</thead>
							<tbody>
								{c.docs.map((d) => (
									<tr
										key={d.id}
										onClick={() => setSel(d.id)}
										className={doc?.id === d.id ? "row-on" : ""}
									>
										<td>
											<strong>{d.name}</strong>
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
										<td>
											<button
												type="button"
												className="btn small danger"
												onClick={(e) => {
													e.stopPropagation();
													c.setDocs((x) => x.filter((y) => y.id !== d.id));
												}}
											>
												Delete
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</div>
				{doc && (
					<div className="card section-card">
						<h2 className="card-title">{doc.name}</h2>
						{doc.mime.startsWith("image") ? (
							<img className="preview" src={doc.dataUrl} alt={doc.name} />
						) : (
							<iframe className="preview" src={doc.dataUrl} title={doc.name} />
						)}
						<p className="small muted" style={{ marginTop: 14 }}>
							Set copies and colour, or send a file to print from{" "}
							<button
								type="button"
								className="linkish"
								onClick={() => c.setPage("home")}
							>
								Print requests
							</button>
							.
						</p>
						<div className="row" style={{ marginTop: 12 }}>
							<button
								type="button"
								className="btn"
								onClick={() => c.setPage("home")}
							>
								Review on Home
							</button>
							<button
								type="button"
								className="btn secondary"
								onClick={() => void c.downloadCopy(doc.dataUrl, doc.name)}
							>
								Download
							</button>
							<button
								type="button"
								className="btn secondary"
								onClick={() => c.setPage("pdf")}
							>
								PDF tools
							</button>
						</div>
					</div>
				)}
			</div>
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
	const { fail } = c;
	const [sel, setSel] = useState(
		() => sessionStorage.getItem("pb.editRequest") ?? "",
	);
	const [range, setRange] = useState("");
	const [reorder, setReorder] = useState("");
	const [watermark, setWatermark] = useState("DRAFT");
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
					<h1>PDF tools</h1>
					<p className="home-sub">
						Edit a waiting document, then send it to print.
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
			{toolDocs.length === 0 && (
				<div className="pdf-tools-empty card section-card">
					<p className="pdf-tools-empty-title">Nothing to edit</p>
					<p className="muted small pdf-tools-empty-hint">
						Open a file from <strong>Print requests</strong> or upload one to
						edit it here.
					</p>
					<div className="pdf-tools-empty-actions">
						<button
							type="button"
							className="btn"
							onClick={() => c.setPage("home")}
						>
							Open Print requests
						</button>
						<button
							type="button"
							className="btn secondary"
							onClick={() => uploadRef.current?.click()}
						>
							Upload from PC
						</button>
					</div>
				</div>
			)}
			{doc && (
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

function Services(c: Ctx & { embedded?: boolean }) {
	const qtyId = useId();
	const [qty, setQty] = useState<Record<string, number>>({});
	const [timerOn, setTimerOn] = useState(false);
	const [secs, setSecs] = useState(0);
	useEffect(() => {
		if (!timerOn) return;
		const t = setInterval(() => setSecs((s) => s + 1), 1000);
		return () => clearInterval(t);
	}, [timerOn]);
	const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
	function addJob(sid: string) {
		const s = c.settings.services.find((x) => x.id === sid)!;
		const q = Math.max(1, qty[sid] ?? 1);
		const job: Job = {
			id: uid(),
			requestNo: nextRequestNo(),
			token: newToken(),
			title: `${s.name} × ${q}`,
			kind: "service",
			serviceId: sid,
			status: "received",
			pages: q,
			amount: c.settings.pricingEnabled ? s.price * q : 0,
			createdAt: Date.now(),
		};
		void c
			.setJobs((j) => [job, ...j])
			.then(() => c.flash(`${s.name} job ${job.token} created.`))
			.catch(c.fail);
	}
	const serviceJobs = c.jobs.filter((job) => job.kind === "service");
	const body = (
		<>
			<div className="grid two">
				{c.settings.services.map((s) => (
					<div className="card section-card" key={s.id}>
						<div className="spread">
							<h3>{s.name}</h3>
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
						<p className="muted small">
							{s.hint}
							{c.settings.pricingEnabled ? ` · ₹${s.price} / ${s.unit}` : ""}
						</p>
						{s.id === "browsing" && s.enabled && (
							<div style={{ margin: "10px 0" }}>
								<div className="timer">{mmss}</div>
								<div className="row">
									<button
										type="button"
										className="btn small"
										onClick={() => setTimerOn(!timerOn)}
									>
										{timerOn ? "Pause" : secs ? "Resume" : "Start session"}
									</button>
									<button
										type="button"
										className="btn small secondary"
										disabled={!secs}
										onClick={() => {
											setQty({
												...qty,
												browsing: Math.max(1, Math.ceil(secs / 1800)),
											});
											setTimerOn(false);
										}}
									>
										Stop & bill ({Math.max(1, Math.ceil(secs / 1800))} × 30 min)
									</button>
									<button
										type="button"
										className="btn small secondary"
										onClick={() => {
											setSecs(0);
											setTimerOn(false);
										}}
									>
										Reset
									</button>
								</div>
							</div>
						)}
						{s.enabled && (
							<div className="row">
								<div style={{ width: 110 }}>
									<label htmlFor={`${qtyId}-${s.id}`}>Qty ({s.unit})</label>
									<input
										id={`${qtyId}-${s.id}`}
										type="number"
										min={1}
										value={qty[s.id] ?? 1}
										onChange={(e) =>
											setQty({
												...qty,
												[s.id]: Math.max(1, Number(e.target.value) || 1),
											})
										}
									/>
								</div>
								<button type="button" className="btn" onClick={() => addJob(s.id)}>
									New job
								</button>
								{c.settings.pricingEnabled && (
									<strong>₹{s.price * Math.max(1, qty[s.id] ?? 1)}</strong>
								)}
							</div>
						)}
					</div>
				))}
			</div>
			{serviceJobs.length > 0 && (
				<section className="section-card" aria-label="Service jobs">
					<h2>Service jobs</h2>
					<ul className="waiting-requests">
						{serviceJobs.map((job) => (
							<li key={job.id} className="waiting-request">
								<div className="waiting-request-info">
									<strong>{job.title}</strong>
									<span className="small muted">
										{job.token} · {STATUS[job.status].label}
										{c.settings.pricingEnabled && ` · ₹${job.amount}`}
									</span>
								</div>
								<fieldset
									className="waiting-request-actions"
									aria-label={`Actions for ${job.token}`}
								>
									{requestTab(job) === "Waiting" && (
										<>
											<button
												type="button"
												className="btn small"
												onClick={() =>
													void c.updateRequestStatus(job, "ready").catch(c.fail)
												}
											>
												Mark ready
											</button>
											<button
												type="button"
												className="btn small danger"
												onClick={() =>
													void c
														.updateRequestStatus(job, "cancelled")
														.catch(c.fail)
												}
											>
												Reject
											</button>
										</>
									)}
									{job.status === "ready" && (
										<button
											type="button"
											className="btn small"
											onClick={() =>
												void c
													.updateRequestStatus(job, "collected")
													.catch(c.fail)
											}
										>
											Collected
										</button>
									)}
									{job.status === "cancelled" && (
										<button
											type="button"
											className="btn small secondary"
											onClick={() =>
												void c
													.updateRequestStatus(job, "received")
													.catch(c.fail)
											}
										>
											Restore request
										</button>
									)}
								</fieldset>
							</li>
						))}
					</ul>
				</section>
			)}
		</>
	);
	return c.embedded ? (
		body
	) : (
		<Head
			title="Internet Shop Services"
			sub="Optional modules for cyber café / internet centre work. Enable only what your shop offers."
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
			<label htmlFor={`${priceId}-${k}`}>{label}</label>
			<input
				id={`${priceId}-${k}`}
				type="number"
				min={0}
				step="0.5"
				value={s[k]}
				onChange={(e) => c.patch({ [k]: Number(e.target.value) || 0 })}
			/>
		</div>
	);
	const today = c.jobs.filter(
		(j) =>
			new Date(j.createdAt).toDateString() === new Date().toDateString() &&
			j.status !== "cancelled",
	);
	const month = c.jobs.filter((j) => {
		const d = new Date(j.createdAt),
			n = new Date();
		return (
			d.getMonth() === n.getMonth() &&
			d.getFullYear() === n.getFullYear() &&
			j.status !== "cancelled"
		);
	});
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
				<>
					<div className="grid two">
						<div className="card">
							<h2>Print rates (₹)</h2>
							{num("bwRate", "B&W single-sided / page")}
							{num("bwDuplexRate", "B&W double-sided / sheet")}
							{num("colourRate", "Colour single-sided / page")}
							{num("colourDuplexRate", "Colour double-sided / sheet")}
							{num("minimumOrder", "Minimum order ₹")}
							<p className="small muted">
								A3 = 2× A4 · Legal = 1.5× · A5 = 0.6×. Restart the QR server
								after changing rates so the customer page updates.
							</p>
						</div>
						<div className="card">
							<h2>Service prices (₹)</h2>
							{s.services.map((sv) => (
								<div className="field" key={sv.id}>
									<label htmlFor={`${priceId}-${sv.id}`}>
										{sv.name} / {sv.unit}
									</label>
									<input
										id={`${priceId}-${sv.id}`}
										type="number"
										min={0}
										value={sv.price}
										onChange={(e) =>
											c.patch({
												services: s.services.map((x) =>
													x.id === sv.id
														? { ...x, price: Number(e.target.value) || 0 }
														: x,
												),
											})
										}
									/>
								</div>
							))}
						</div>
					</div>
					<div className="grid kpis" style={{ marginTop: 16 }}>
						<div className="card">
							<div className="muted small">Today</div>
							<div className="token">
								₹{today.reduce((a, j) => a + j.amount, 0)}
							</div>
							<div className="small muted">{today.length} jobs</div>
						</div>
						<div className="card">
							<div className="muted small">This month</div>
							<div className="token">
								₹{month.reduce((a, j) => a + j.amount, 0)}
							</div>
							<div className="small muted">{month.length} jobs</div>
						</div>
					</div>
				</>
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
	const [list, setList] = useState<PrinterInfo[]>([]);
	const [busy, setBusy] = useState(false);
	const detect = useCallback(async () => {
		setBusy(true);
		try {
			const p = await listPrinters();
			setList(p);
			c.flash(
				p.length
					? `${p.length} printer(s) detected.`
					: "No printers found. Check the printer is on and connected.",
			);
		} catch (e) {
			c.fail(e);
			setList([
				{
					name: "Sample LaserJet (browser review only)",
					status: "simulated",
					is_default: true,
				},
				{
					name: "Sample Colour InkTank (browser review only)",
					status: "simulated",
					is_default: false,
				},
			]);
		} finally {
			setBusy(false);
		}
	}, [c.flash, c.fail]);
	useEffect(() => {
		void detect();
	}, [detect]);
	const body = (
		<div className="card section-card">
			<div className="spread">
				<h2 className="card-title" style={{ margin: 0 }}>
					Connected printers
				</h2>
				<button type="button" className="btn secondary" disabled={busy} onClick={() => void detect()}>
					{busy ? "Detecting…" : "Detect again"}
				</button>
			</div>
			{!inTauri && (
				<div className="notice" style={{ margin: "12px 0" }}>
					Browser review mode — showing samples. Real detection runs in the
					installed Windows/macOS app.
				</div>
			)}
			<div className="table-wrap">
				<table className="data-table">
					<thead>
						<tr>
							<th>Name</th>
							<th>Status</th>
							<th>Default</th>
						</tr>
					</thead>
					<tbody>
						{list.map((p) => (
							<tr key={p.name}>
								<td>
									<strong>{p.name}</strong>
								</td>
								<td>
									<span
										className={
											"pill " +
											(/ready|idle|normal/i.test(p.status) ? "green" : "amber")
										}
									>
										{p.status}
									</span>
								</td>
								<td>
									{p.is_default ? (
										<span className="pill blue">Default</span>
									) : (
										""
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{list.length === 0 && <p className="muted">No printers detected yet.</p>}
			<p className="small muted">
				Test each printer with a real document before pilot.
				Submitted-to-spooler is not proof of physical output — always confirm
				pages came out.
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
							label: "Shop mode",
							browser: "If enabled in settings",
							app: "Billing",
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
							<dd>
								<code>demo@printhub.shop</code> / <code>PrintHub2025</code>
							</dd>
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

function SettingsPage(c: Ctx) {
	const s = c.settings;
	const [wsEdit, setWsEdit] = useState(false);
	const [wsDraft, setWsDraft] = useState<WorkspaceDraft>(() =>
		workspaceDraftFrom(s),
	);
	const [appEdit, setAppEdit] = useState(false);
	const [portDraft, setPortDraft] = useState(String(s.serverPort));
	const [tunnelEdit, setTunnelEdit] = useState(false);
	const [hostDraft, setHostDraft] = useState(s.publicHostname || "");
	const [tokenDraft, setTokenDraft] = useState(s.tunnelToken || "");

	useEffect(() => {
		if (!wsEdit) setWsDraft(workspaceDraftFrom(s));
	}, [s, wsEdit]);
	useEffect(() => {
		if (!appEdit) setPortDraft(String(s.serverPort));
	}, [s.serverPort, appEdit]);
	useEffect(() => {
		if (!tunnelEdit) {
			setHostDraft(s.publicHostname || "");
			setTokenDraft(s.tunnelToken || "");
		}
	}, [s.publicHostname, s.tunnelToken, tunnelEdit]);

	const saveWorkspace = () => {
		c.patch({
			deviceName: wsDraft.deviceName.trim(),
			shopName: wsDraft.shopName.trim(),
			qrTagline: wsDraft.qrTagline.trim(),
			ownerName: wsDraft.ownerName.trim(),
			phone: wsDraft.phone.trim(),
			address: wsDraft.address.trim(),
			retentionDays: Math.max(0, Number(wsDraft.retentionDays) || 0),
			maxUploadMb: Math.max(
				1,
				Math.min(500, Number(wsDraft.maxUploadMb) || 100),
			),
		});
		setWsEdit(false);
	};

	const patchWs = (p: Partial<WorkspaceDraft>) =>
		setWsDraft((d) => ({ ...d, ...p }));

	return (
		<Head title="Settings" sub="Profile, privacy, appearance and account." wide>
			<div className="settings-layout">
				<div className="settings-grid">
					<section className="card settings-card settings-workspace">
						<SettingsCardHead
							title="Workspace"
							editing={wsEdit}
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
						<div
							className={
								"settings-detail" + (wsEdit ? " settings-detail--editing" : "")
							}
						>
							<SettingsRow
								label="Computer name"
								value={s.deviceName}
								editing={wsEdit}
								draft={wsDraft.deviceName}
								onDraft={(v) => patchWs({ deviceName: v })}
							/>
							<SettingsRow
								label="Shop / workspace name"
								value={s.shopName}
								editing={wsEdit}
								draft={wsDraft.shopName}
								onDraft={(v) => patchWs({ shopName: v })}
							/>
							<SettingsRow
								label="QR tagline"
								value={s.qrTagline}
								placeholder="Scan to send your file for printing"
								editing={wsEdit}
								draft={wsDraft.qrTagline}
								onDraft={(v) => patchWs({ qrTagline: v })}
							/>
							<div className="settings-field settings-branding">
								<p className="settings-label">Shop logo (QR card)</p>
								{s.shopLogoDataUrl ? (
									<img
										className="settings-logo-preview"
										src={s.shopLogoDataUrl}
										alt=""
										width={56}
										height={56}
									/>
								) : (
									<p className="small muted">
										No logo — initials from shop name appear on the QR standee.
									</p>
								)}
								{wsEdit && (
									<div className="row" style={{ marginTop: 8 }}>
										<label className="btn small secondary">
											Upload logo
											<input
												type="file"
												hidden
												accept="image/png,image/jpeg,image/webp"
												onChange={(e) => {
													const file = e.target.files?.[0];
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
								)}
							</div>
							<SettingsRow
								label="Owner"
								value={s.ownerName}
								editing={wsEdit}
								draft={wsDraft.ownerName}
								onDraft={(v) => patchWs({ ownerName: v })}
							/>
							<SettingsRow
								label="Mobile"
								value={s.phone}
								placeholder="Add mobile"
								editing={wsEdit}
								draft={wsDraft.phone}
								onDraft={(v) => patchWs({ phone: v })}
							/>
							<SettingsRow
								label="Address"
								value={s.address}
								placeholder="Add address"
								editing={wsEdit}
								draft={wsDraft.address}
								onDraft={(v) => patchWs({ address: v })}
							/>
							<SettingToggle
								title="Printing shop mode"
								hint="Shop mode shows services and billing in the sidebar."
								label="Shop mode"
								on={s.shopMode}
								onChange={(v) => c.patch({ shopMode: v })}
							/>
							<SettingsRow
								label="Auto-delete files after (days)"
								type="number"
								value={s.retentionDays}
								editing={wsEdit}
								draft={wsDraft.retentionDays}
								onDraft={(v) => patchWs({ retentionDays: v })}
							/>
							<SettingsRow
								label="Max upload size (MB)"
								type="number"
								value={s.maxUploadMb ?? 100}
								editing={wsEdit}
								draft={wsDraft.maxUploadMb}
								onDraft={(v) => patchWs({ maxUploadMb: v })}
							/>
						</div>
						<p className="small muted settings-footnote">
							Customer QR (PrintHub Cloud when signed in):{" "}
							<button
								type="button"
								className="linkish"
								onClick={() => c.setPage("transfer")}
							>
								Transfer
							</button>{" "}
							or Counter → Receive files. Files never stored on the VPS;
							auto-delete uses retention days above.
						</p>
					</section>
					<div className="settings-rail">
						<section className="card settings-card settings-aside">
							<SettingsCardHead
								title="Appearance"
								editing={appEdit}
								onEdit={() => {
									setPortDraft(String(s.serverPort));
									setAppEdit(true);
								}}
								onCancel={() => {
									setPortDraft(String(s.serverPort));
									setAppEdit(false);
								}}
								onSave={() => {
									c.patch({ serverPort: Number(portDraft) || 8791 });
									setAppEdit(false);
								}}
							/>
							<div
								className={
									"settings-detail" +
									(appEdit ? " settings-detail--editing" : "")
								}
							>
								<SettingToggle
									title="Dark mode"
									label="Dark mode"
									on={s.darkMode}
									onChange={(v) => c.patch({ darkMode: v })}
								/>
								{s.shopMode && (
									<SettingToggle
										title="Enable pricing (₹)"
										label="Pricing"
										on={s.pricingEnabled}
										onChange={(v) => c.patch({ pricingEnabled: v })}
									/>
								)}
								<SettingsRow
									label="QR server port"
									type="number"
									value={s.serverPort}
									editing={appEdit}
									draft={portDraft}
									onDraft={setPortDraft}
								/>
							</div>
						</section>
						<section className="card settings-card settings-aside">
							<SettingsCardHead
								title="Public QR tunnel"
								editing={tunnelEdit}
								onEdit={() => {
									setHostDraft(s.publicHostname || "");
									setTokenDraft(s.tunnelToken || "");
									setTunnelEdit(true);
								}}
								onCancel={() => {
									setHostDraft(s.publicHostname || "");
									setTokenDraft(s.tunnelToken || "");
									setTunnelEdit(false);
								}}
								onSave={() => {
									c.patch({
										publicHostname: hostDraft
											.trim()
											.replace(/^https?:\/\//i, "")
											.replace(/\/+$/, ""),
										tunnelToken: tokenDraft.trim(),
									});
									setTunnelEdit(false);
									c.flash(
										"Tunnel settings saved. Restart Customer QR if it is already on.",
									);
								}}
							/>
							<div
								className={
									"settings-detail" +
									(tunnelEdit ? " settings-detail--editing" : "")
								}
							>
								<SettingsRow
									label="Public hostname"
									value={s.publicHostname}
									placeholder="andheri.example.com"
									editing={tunnelEdit}
									draft={hostDraft}
									onDraft={setHostDraft}
								/>
								<SettingsRow
									label="Cloudflare tunnel token"
									value={s.tunnelToken}
									placeholder="Paste tunnel token"
									editing={tunnelEdit}
									draft={tokenDraft}
									onDraft={setTokenDraft}
									type="password"
									secret
								/>
							</div>
							<p className="small muted settings-footnote">
								Fallback when not signed in. Prefer PrintHub Cloud
								(docs/BRIDGE.md). Leave blank for quick tunnel; hostname + token
								for a stable laminated QR — see docs/TUNNEL.md.
							</p>
						</section>
						<section className="card settings-card settings-account">
							<h2 className="card-title">Account</h2>
							<p className="small muted settings-account-line">
								Signed in as <strong>{c.email || "local test mode"}</strong>.
							</p>
							<p className="small muted">
								Works offline after first login; server holds account and linked
								devices only.
							</p>
							<div className="row settings-actions">
								<button
									type="button"
									className="btn secondary"
									onClick={c.onSignOut}
								>
									Sign out
								</button>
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
						</section>
						<section className="card settings-card settings-about">
							<h2 className="card-title">About</h2>
							<p className="small muted">
								PrintHub v0.1.0 — free, lightweight, local-first. Documents and
								jobs stay on this computer.
							</p>
							<button
								type="button"
								className="btn secondary block"
								style={{ marginTop: 14 }}
								onClick={() => c.setPage("portal")}
							>
								Open feature checklist
							</button>
						</section>
					</div>
				</div>
			</div>
		</Head>
	);
}

function MyDevices({ c }: { c: Ctx }) {
	const [devs, setDevs] = useState<DeviceInfo[] | null>(null);
	const [pair, setPair] = useState<DevicePairing | null>(null);
	const [listError, setListError] = useState<Error | null>(null);
	const [actionError, setActionError] = useState<Error | null>(null);
	const [attempt, setAttempt] = useState(0);
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState<"register" | "pair" | "disconnect" | null>(
		null,
	);
	const hasAccount = apiConfigured && Boolean(storedProfile());
	const error = actionError ?? listError;
	const expired = error instanceof SessionExpiredError;
	useEffect(() => {
		void attempt;
		if (!hasAccount) return;
		let active = true;
		listDevices()
			.then((items) => {
				if (active) setDevs(items);
			})
			.catch((e: Error) => {
				if (active) setListError(e);
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [hasAccount, attempt]);

	function reloadDevices() {
		setListError(null);
		setActionError(null);
		setLoading(true);
		setAttempt((n) => n + 1);
	}

	async function act(
		action: NonNullable<typeof busy>,
		run: () => Promise<void>,
	) {
		setBusy(action);
		setActionError(null);
		setPair(null);
		try {
			await run();
		} catch (e) {
			setActionError(e instanceof Error ? e : new Error(String(e)));
		} finally {
			setBusy(null);
		}
	}

	return (
		<section className="card section-card devices-linked">
			<h2 className="card-title">Linked computers</h2>
			<p className="small muted devices-lead">
				Manage computers linked to your account. Files stay on each machine.
			</p>
			{!apiConfigured && (
				<div className="notice">The account server is not configured.</div>
			)}
			{apiConfigured && (!hasAccount || error) && (
				<div className="notice devices-notice">
					<p role={error ? "alert" : undefined}>
						{error?.message ??
							"Sign in with your PrintHub account to link computers."}
					</p>
					{!hasAccount || expired ? (
						<button
							type="button"
							className="btn secondary"
							onClick={c.onSignOut}
						>
							{expired ? "Sign in again" : "Sign in"}
						</button>
					) : (
						listError && (
							<button
								type="button"
								className="btn secondary"
								disabled={Boolean(busy)}
								onClick={reloadDevices}
							>
								Retry
							</button>
						)
					)}
				</div>
			)}
			{hasAccount && loading && (
				<p className="small muted" role="status">
					Loading linked computers…
				</p>
			)}
			{hasAccount && devs && !expired && (
				<>
					{devs.length === 0 && !loading && !listError && (
						<EmptyState
							title="No linked computers"
							hint="Register this PC to add it to your linked computers."
						/>
					)}
					{devs.length > 0 && (
						<div className="devices-list">
							{devs.map((d) => (
								<div className="device-card" key={d.id}>
									<div className="device-card-main">
										<strong>{d.name}</strong>
										<span className="small muted">
											{d.platform} · {d.printers.length} printer(s)
										</span>
									</div>
									<div className="device-card-actions">
										<span className={"pill " + (d.online ? "green" : "muted")}>
											{d.online ? "Online" : "Offline"}
										</span>
										<button
											type="button"
											className="btn small danger"
											disabled={loading || Boolean(busy)}
											onClick={() => {
												if (confirm(`Disconnect ${d.name}?`))
													void act("disconnect", async () => {
														await revokeDevice(d.id);
														setDevs(
															(items) =>
																items?.filter((device) => device.id !== d.id) ??
																null,
														);
														reloadDevices();
													});
											}}
										>
											Disconnect
										</button>
									</div>
								</div>
							))}
						</div>
					)}
					<div className="devices-actions">
						<button
							type="button"
							className="btn secondary"
							disabled={loading || Boolean(busy)}
							onClick={() =>
								void act("register", async () => {
									const device = await registerThisDevice(
										c.settings.shopName || "This computer",
										navigator.platform,
									);
									setDevs((items) => [
										...(items ?? []).filter((item) => item.id !== device.id),
										device,
									]);
									c.flash("This computer registered.");
									reloadDevices();
								})
							}
						>
							{busy === "register" ? "Registering…" : "Register this computer"}
						</button>
						<button
							type="button"
							className="btn"
							disabled={loading || Boolean(busy)}
							onClick={() =>
								void act("pair", async () => {
									setPair(await newDevicePairing());
								})
							}
						>
							{busy === "pair" ? "Creating QR…" : "Generate pairing QR"}
						</button>
					</div>
					{pair && (
						<div className="device-pair-box">
							<PairingCode pair={pair} />
						</div>
					)}
				</>
			)}
		</section>
	);
}
