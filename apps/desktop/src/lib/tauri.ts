import { invoke } from "@tauri-apps/api/core";
import type { AutoDeletePolicy, PrintOptions } from "./types";

export const inTauri =
	typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type PrinterInfo = { name: string; status: string; is_default: boolean };
export type ServerStatus = {
	running: boolean;
	address: string;
	url: string;
	port: number;
	inbox: string;
	tunnelRunning?: boolean;
	/** cloud = PrintHub VPS bridge; local/tunnel otherwise */
	mode?: string;
	slug?: string;
	maxUploadBytes?: number;
	staffUrl?: string;
	staffKey?: string;
	status?: "connected" | "reconnecting" | "offline" | "auth_expired";
	lastError?: string;
	reconnectAttempt?: number;
	warning?: string;
};
export type PrintResult = {
	submitted: boolean;
	physical_confirmed: boolean;
	message: string;
};
export type CustomerUpload = {
	token: string;
	uploadId: string;
	filename: string;
	mime: string;
	customerName: string;
	options: Record<string, unknown>;
	savedPath: string;
	dataBase64: string;
	/** Shop-priced finishing add-ons the customer picked (Spiral binding, Lamination, ...). */
	addons?: CustomerAddon[];
	/** Original token when created via customer "Print again from history". */
	reprintOf?: string;
};
export type CustomerAddon = {
	id: string;
	name: string;
	variant?: string;
	/** "Photo frames · 8×12" — what to show the operator. */
	label?: string;
	price: number;
	unit?: string;
};
/** Branding / services / rates pushed to the running customer page with no restart. */
export type QrLiveConfig = {
	shopName: string;
	qrTagline: string;
	shopLogoDataUrl: string;
	shopPhone: string;
	qrBgPreset: string;
	qrBgColor: string;
	qrBgImageDataUrl: string;
	pricingEnabled: boolean;
	bwRate: number;
	colourRate: number;
	minimumOrder: number;
	bwDuplexRate: number;
	colourDuplexRate: number;
	shopMode: boolean;
	featuredServiceCount: 2 | 4;
	/** Show the sample ad placements on the customer page (live-toggleable). */
	sampleAdsPreview?: boolean;
	/** Auto-delete privacy timer policy ("off" | "1h" | "6h" | "eod"). */
	autoDeletePolicy?: AutoDeletePolicy;
	shopLanguage?: string;
	services: { id: string; name: string; hint: string; unit: string; price: number; featured?: boolean; variants?: { label: string; price: number }[] }[];
	/** Ads config (GET /config/app subset) for the TV queue display idle sponsor strip. */
	adsConfigJson?: string;
	/** Token queue display customization synced to the local /queue board. */
	queueDisplay?: {
		enabled: boolean;
		theme: "match" | "light" | "dark";
		showCustomerName: boolean;
		showWaitingList: boolean;
		footerMessage: string;
		appDark?: boolean;
	};
};

async function call<T>(
	cmd: string,
	args?: Record<string, unknown>,
): Promise<T> {
	if (!inTauri)
		throw new Error(
			"Install the desktop app on this computer to use this feature.",
		);
	return invoke<T>(cmd, args);
}

export const listPrinters = () => call<PrinterInfo[]>("list_printers");
export const getLocalIp = () => call<string>("get_local_ip");
export const startServer = (args: {
	port: number;
	token: string;
	shopName: string;
	qrTagline: string;
	shopLogoDataUrl: string;
	shopPhone: string;
	qrBgPreset: string;
	qrBgColor: string;
	qrBgImageDataUrl: string;
	pricingEnabled: boolean;
	bwRate: number;
	colourRate: number;
	minimumOrder: number;
	bwDuplexRate?: number;
	colourDuplexRate?: number;
	publicHostname?: string;
	tunnelToken?: string;
	shopMode?: boolean;
	services?: { id: string; name: string; hint: string; unit: string; price: number; featured?: boolean; variants?: { label: string; price: number }[] }[];
	featuredServiceCount?: 2 | 4;
	adsConfigJson?: string;
	staffKey?: string;
	lanOnly?: boolean;
	sampleAdsPreview?: boolean;
	autoDeletePolicy?: AutoDeletePolicy;
}) => call<ServerStatus>("start_local_server", args);

export type StaffJobSnapshot = {
	id: string;
	token: string;
	requestNo: number;
	title: string;
	customerName: string;
	pages: number;
	copies: number;
	colour: string;
	sides: string;
	paper: string;
	amount: number;
	status: string;
	paid: boolean;
	paymentMethod?: string | null;
	requestedServices: string[];
	savedPath?: string | null;
	createdAt: number;
	updatedAt?: number;
	actedByStaffId?: string | null;
	actedByStaffName?: string | null;
	stationName?: string | null;
};

export type StaffAction = {
	id: string;
	jobId: string;
	token: string;
	action: "print_pc" | "paid_cash" | "paid_upi" | "mark_ready" | "mark_done" | "cancel";
	createdAt: number;
	staffId?: string | null;
	staffName?: string | null;
};

export type HubInfo = {
	hubToken: string;
	lanIp: string;
	port: number;
	hubUrl: string;
	connectedCount: number;
	running: boolean;
	hubUpdatedAt: number;
};

export type BackupMeta = {
	filename: string;
	path: string;
	bytes: number;
	createdAt: number;
};

export const syncStaffBoard = (jobs: StaffJobSnapshot[]) =>
	call<void>("sync_staff_board", { jobs });
export const takeStaffActions = () =>
	call<StaffAction[]>("take_staff_actions");
export const rotateStaffKey = () =>
	call<ServerStatus>("rotate_staff_key");
export const getHubInfo = (port?: number) =>
	call<HubInfo>("get_hub_info", port ? { port } : undefined);
export const syncHubSnapshot = (snapshot: {
	shopName?: string;
	hubName?: string;
	jobs?: unknown[];
	services?: unknown[];
	staff?: unknown[];
}) => call<number>("sync_hub_snapshot", { snapshot });
export const getHubSnapshot = () =>
	call<{
		ok: boolean;
		shopName: string;
		hubName: string;
		jobs: unknown[];
		services: unknown[];
		staff: { id: string; name: string; role: string; active: boolean }[];
		hubUpdatedAt: number;
		connectedCount: number;
	}>("get_hub_snapshot");
export const storeHubFile = (docId: string, dataBase64: string) =>
	call<number>("store_hub_file", { docId, dataBase64 });
export const saveDataBackup = (label: string, snapshotJson: string) =>
	call<BackupMeta>("save_data_backup", { label, snapshotJson });
export const listDataBackups = () =>
	call<BackupMeta[]>("list_data_backups");
export const setPayBoard = (args: {
	enabled: boolean;
	upiId: string;
	shopName: string;
	pricingEnabled?: boolean;
	bills: { token: string; amount: number; paid: boolean; cancelled: boolean }[];
}) => call<void>("set_pay_board", args);
/** Updates the running local customer page in place. Resolves false when it is not running. */
export const updateQrServerConfig = (update: QrLiveConfig) =>
	call<boolean>("update_qr_server_config", { update });
export const stopServer = () => call<ServerStatus>("stop_local_server");
export const serverStatus = () => call<ServerStatus>("local_server_status");
export const startCloudBridge = (args: {
	apiBaseUrl: string;
	accessToken: string;
	shopName: string;
	maxUploadBytes?: number;
	brandingJson?: string;
	/** Preferred permanent /b/{slug}; must match persisted serverToken when possible. */
	customerSlug?: string;
}) => call<ServerStatus>("start_cloud_bridge", args);
export const stopCloudBridge = () => call<ServerStatus>("stop_cloud_bridge");
export const cloudBridgeStatus = () =>
	call<ServerStatus>("cloud_bridge_status");
export const updateBridgeToken = (accessToken: string) =>
	call<void>("update_bridge_token", { accessToken });
export const saveDocument = (name: string, dataBase64: string) =>
	call<string>("save_document", { name, dataBase64 });
export const convertFileToPrintable = (name: string, dataBase64: string) =>
	call<{ filename: string; mime: string; dataBase64: string }>(
		"convert_file_to_printable",
		{ name, dataBase64 },
	);
export const readOriginalDocument = (path: string) =>
	call<{ name: string; dataBase64: string }>("read_original_document", {
		path,
	});
export const deleteDocument = (path: string) =>
	call<void>("delete_document", { path });

export type AutoDeleteStatus = {
	policy: AutoDeletePolicy;
	deletedCount: number;
	lastRunAt: number;
	deletedJobIds: string[];
};

export const setAutoDeletePolicy = (policy: AutoDeletePolicy, tzOffsetMinutes?: number) =>
	call<AutoDeleteStatus>("set_auto_delete_policy", { policy, tzOffsetMinutes });
export const runAutoDeleteNow = () =>
	call<AutoDeleteStatus>("run_auto_delete_now");
export const getAutoDeleteStatus = () =>
	call<AutoDeleteStatus>("get_auto_delete_status");
export const openLocalUrl = (url: string) =>
	call<void>("open_local_url", { url });
export const openExternalUrl = (url: string) =>
	inTauri
		? call<void>("open_external_url", { url })
		: Promise.resolve(void window.open(url, "_blank", "noopener,noreferrer"));
export const takeCustomerUploads = (retentionDays?: number) =>
	call<CustomerUpload[]>("take_customer_uploads", {
		retentionDays: retentionDays ?? 1,
	});
export const acknowledgeCustomerUpload = (
	uploadId: string,
	savedPath: string,
) => call<void>("acknowledge_customer_upload", { uploadId, savedPath });
export const printFile = (args: {
	path: string;
	printer: string;
	copies: number;
	duplex: boolean;
	shortEdge?: boolean;
	colour: PrintOptions["colour"];
	pageRange?: string;
}) => call<PrintResult>("print_file", args);
export const exportDocument = (name: string, dataBase64: string) =>
	call<boolean>("export_document", { name, dataBase64 });

// ------------------------------------------------------------ reliability
/** Restarts the whole desktop app cleanly. In browser dev mode, reloads the page. */
export async function restartApp(): Promise<void> {
	if (!inTauri) {
		window.location.reload();
		return;
	}
	await invoke("restart_app");
}
export const uiHeartbeat = () =>
	inTauri ? invoke<void>("ui_heartbeat") : Promise.resolve();
export const getWatchdogEnabled = () =>
	inTauri ? invoke<boolean>("get_watchdog_enabled") : Promise.resolve(true);
export const setWatchdogEnabled = (enabled: boolean) =>
	call<boolean>("set_watchdog_enabled", { enabled });
export const getKeepInTray = () =>
	inTauri ? invoke<boolean>("get_keep_in_tray") : Promise.resolve(true);
export const setKeepInTray = (enabled: boolean) =>
	call<boolean>("set_keep_in_tray", { enabled });
export const isTrayAvailable = () =>
	inTauri ? invoke<boolean>("tray_available") : Promise.resolve(true);
export const getLaunchOnStartup = () =>
	inTauri ? invoke<boolean>("get_launch_on_startup") : Promise.resolve(false);
export const setLaunchOnStartup = (enabled: boolean) =>
	call<boolean>("set_launch_on_startup", { enabled });
