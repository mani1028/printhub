import { useEffect, useMemo, useState } from "react";
import { Check, MessageCircle } from "lucide-react";
import { useI18n } from "../i18n";
import { Modal } from "./Modal";
import { KhataPickerButton } from "./KhataPickerButton";
import { fmtRupee } from "../lib/khata";
import {
	canMovePickupToKhata,
	filterPendingPickups,
	isPendingPickup,
	pickupAge,
	pickupAmountDue,
	pickupContact,
	pickupReadyAt,
	type PickupAgeFilter,
} from "../lib/pickups";
import {
	formatIndianMobile,
	formatPickupReminderMessage,
	normalizeIndianMobile,
	openWhatsApp,
} from "../lib/whatsapp";
import type { Job, KhataAccount, KhataEntry, Settings } from "../lib/types";
import "./TypingPickup.css";

interface Props {
	jobs: Job[];
	settings: Settings;
	query: string;
	onQuery: (query: string) => void;
	accounts: KhataAccount[];
	entries: KhataEntry[];
	estimate: (job: Job) => number;
	onCollect: (job: Job) => Promise<void>;
	onSavePhone: (job: Job, phone: string) => void;
	onChargeKhata: (job: Job, accountId: string, amount: number) => void;
	onCreateKhata: (job: Job, input: { name: string; phone?: string }, amount: number) => void;
	onError: (error: unknown) => void;
}

export default function PendingPickupsPanel(p: Props) {
	const { t, lang } = useI18n();
	const [now, setNow] = useState(() => Date.now());
	const [age, setAge] = useState<PickupAgeFilter>("all");
	const [busy, setBusy] = useState<string | null>(null);
	const [dialog, setDialog] = useState<{ ids: string[]; bulk: boolean } | null>(null);
	const [phones, setPhones] = useState<Record<string, string>>({});
	const [messages, setMessages] = useState<Record<string, string>>({});
	const [opened, setOpened] = useState<Set<string>>(() => new Set());
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [sending, setSending] = useState<string | null>(null);
	const [limit, setLimit] = useState(30);

	useEffect(() => {
		const id = window.setInterval(() => setNow(Date.now()), 60000);
		return () => window.clearInterval(id);
	}, []);

	const rows = useMemo(
		() => filterPendingPickups(p.jobs, { now, query: p.query, age, accounts: p.accounts }),
		[p.jobs, now, p.query, age, p.accounts],
	);

	const due = (j: Job) => pickupAmountDue(j, j.amount > 0 || j.paid ? 0 : p.estimate(j));
	const khataAllowed = p.settings.paymentTrackingEnabled !== false;

	const ageText = (j: Job) => {
		const a = pickupAge(j, now);
		if (a.unit === "minutes") return t("pickup.minutes", { count: a.value });
		if (a.unit === "hours") return t("pickup.hours", { count: a.value });
		return t("pickup.days", { count: a.value });
	};

	const openReminders = (jobs: Job[], bulk: boolean) => {
		const initial: Record<string, string> = {};
		const msgs: Record<string, string> = {};
		for (const j of jobs) {
			const c = pickupContact(j, p.accounts);
			initial[j.id] = c.phone;
			msgs[j.id] = formatPickupReminderMessage(p.settings, j, c, due(j), lang);
		}
		setPhones(initial);
		setMessages(msgs);
		setOpened(new Set());
		setErrors({});
		setDialog({ ids: jobs.map((j) => j.id), bulk });
	};

	const collect = async (j: Job) => {
		setBusy(j.id);
		try {
			await p.onCollect(j);
		} catch (e) {
			p.onError(e);
		} finally {
			setBusy(null);
		}
	};

	const send = async (j: Job) => {
		if (sending) return;
		const live = p.jobs.find((x) => x.id === j.id);
		if (!live || !isPendingPickup(live)) return;
		const norm = normalizeIndianMobile(phones[j.id] ?? "");
		if (!norm) {
			setErrors((prev) => ({ ...prev, [j.id]: t("pickup.invalidPhone") }));
			return;
		}
		setErrors((prev) => ({ ...prev, [j.id]: "" }));
		setSending(j.id);
		try {
			const res = await openWhatsApp(norm, messages[j.id] ?? "");
			if (!res.ok) {
				setErrors((prev) => ({ ...prev, [j.id]: res.error }));
				return;
			}
			if (normalizeIndianMobile(pickupContact(live, p.accounts).phone) !== norm) {
				p.onSavePhone(live, norm.slice(2));
			}
			setOpened((prev) => new Set(prev).add(j.id));
		} finally {
			setSending(null);
		}
	};

	const dialogJobs = dialog
		? dialog.ids
				.map((id) => p.jobs.find((j) => j.id === id))
				.filter((j): j is Job => Boolean(j && isPendingPickup(j)))
		: [];
	const nextId = dialogJobs.find((j) => !opened.has(j.id) && normalizeIndianMobile(phones[j.id]))?.id
		?? dialogJobs.find((j) => !opened.has(j.id))?.id;

	return (
		<section className="card section-card tp-pickups" id="pending-pickups" aria-label={t("pickup.title")}>
			<div className="tp-pickups-head">
				<div>
					<h2>{t("pickup.title")}</h2>
					<p className="small muted">{t("pickup.subtitle", { count: rows.length })}</p>
				</div>
				<div className="tp-actions">
					<input
						className="tp-input tp-search"
						type="search"
						aria-label={t("requests.searchPlaceholder")}
						placeholder={t("requests.searchPlaceholder")}
						value={p.query}
						onChange={(e) => p.onQuery(e.target.value)}
					/>
					<select
						className="tp-select"
						aria-label={t("pickup.waiting")}
						value={age}
						onChange={(e) => setAge(e.target.value as PickupAgeFilter)}
					>
						<option value="all">{t("pickup.allAges")}</option>
						<option value="hour">{t("pickup.ageHour")}</option>
						<option value="day">{t("pickup.ageDay")}</option>
						<option value="3days">{t("pickup.age3Days")}</option>
						<option value="week">{t("pickup.ageWeek")}</option>
					</select>
					<button
						type="button"
						className="btn small wa-btn tp-inline"
						disabled={rows.length === 0}
						onClick={() => openReminders(rows, true)}
					>
						<MessageCircle size={14} aria-hidden="true" />
						{t("pickup.remindAll")}
					</button>
				</div>
			</div>

			{rows.length === 0 ? (
				<p className="tp-empty muted">{t("pickup.empty")}</p>
			) : (
				<div className="tp-table-wrap">
					<table className="data-table tp-table">
						<thead>
							<tr>
								<th scope="col">{t("pickup.token")}</th>
								<th scope="col">{t("common.customer")}</th>
								<th scope="col">{t("pickup.item")}</th>
								<th scope="col">{t("pickup.due")}</th>
								<th scope="col">{t("pickup.waiting")}</th>
								<th scope="col">{t("pickup.actions")}</th>
							</tr>
						</thead>
						<tbody>
							{rows.slice(0, limit).map((j) => {
								const c = pickupContact(j, p.accounts);
								const amount = due(j);
								const services = (j.requestedServices ?? []).map((s) => s.name).filter(Boolean);
								const isKhata = j.paymentMethod === "khata";
								return (
									<tr key={j.id} data-pickup-id={j.id}>
										<td><strong className="tp-token">{j.token}</strong></td>
										<td>
											{c.name || c.phone ? (
												<>
													{c.name && <div>{c.name}</div>}
													{c.phone && <div className="small muted">{formatIndianMobile(c.phone)}</div>}
												</>
											) : (
												<span className="muted">{t("pickup.unknownCustomer")}</span>
											)}
										</td>
										<td className="tp-item">
											<div>{j.title}</div>
											<div className="small muted">
												{t("pickup.pages", { count: j.pages || 0 })}
												{services.length ? " · " + services.join(", ") : ""}
											</div>
										</td>
										<td>
											{isKhata ? (
												<span className="pill amber">
													{t("common.khata")}{j.khataAccountName ? " · " + j.khataAccountName : ""}
												</span>
											) : j.paid ? (
												<span className="muted">{t("common.paid")}</span>
											) : amount > 0 ? (
												<div>
													<strong>{fmtRupee(amount)}</strong>
													<div className="small muted">{t("common.unpaid")}</div>
												</div>
											) : (
												<span className="muted">{fmtRupee(0)}</span>
											)}
										</td>
										<td>
											<span
												className={"tp-age" + (pickupAge(j, now).unit === "days" ? " old" : "")}
												title={new Date(pickupReadyAt(j)).toLocaleString()}
											>
												{ageText(j)}
											</span>
										</td>
										<td>
											<div className="tp-row-actions">
												<button
													type="button"
													className="btn small tp-inline"
													disabled={busy === j.id}
													onClick={() => void collect(j)}
												>
													<Check size={13} aria-hidden="true" />
													{t("pickup.markCollected")}
												</button>
												<button
													type="button"
													className="btn small wa-btn-outline tp-inline"
													title={t("pickup.waLabel")}
													aria-label={t("pickup.remindOne", { token: j.token })}
													onClick={() => openReminders([j], false)}
												>
													<MessageCircle size={13} aria-hidden="true" />
													{t("requests.whatsApp")}
												</button>
												{khataAllowed && canMovePickupToKhata({ ...j, amount }, 0) && (
													<div className="tp-khata" title={t("pickup.toKhata")}>
														<KhataPickerButton
															accounts={p.accounts}
															entries={p.entries}
															amount={amount}
															token={j.token}
															variant="request"
															label={t("pickup.toKhata")}
															onCharge={(accId) => p.onChargeKhata(j, accId, amount)}
															onQuickCreateAndCharge={(input) => p.onCreateKhata(j, input, amount)}
														/>
													</div>
												)}
											</div>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
					{rows.length > limit && (
						<button type="button" className="btn small secondary" onClick={() => setLimit((n) => n + 30)}>
							{t("pickup.showMore", { count: rows.length - limit })}
						</button>
					)}
				</div>
			)}

			{dialog && (
				<Modal
					open
					title={dialog.bulk ? t("pickup.bulkTitle", { count: dialogJobs.length }) : t("pickup.waLabel")}
					onClose={() => setDialog(null)}
					wide={dialog.bulk}
				>
					<p className="small muted">{t("pickup.bulkDesc")}</p>
					<div className="wa-bulk-list tp-bulk-list">
						{dialogJobs.map((j) => {
							const c = pickupContact(j, p.accounts);
							const done = opened.has(j.id);
							const active = !dialog.bulk || nextId === j.id;
							return (
								<div key={j.id} className={"tp-bulk-row" + (active ? " active" : "")}>
									<div className="tp-bulk-info">
										<strong>{j.token} · {c.name || t("pickup.unknownCustomer")}</strong>
										<input
											className="tp-input"
											inputMode="tel"
											aria-label={t("common.phone")}
											placeholder={t("common.phone")}
											value={phones[j.id] ?? ""}
											onChange={(e) => setPhones((prev) => ({ ...prev, [j.id]: e.target.value }))}
										/>
									</div>
									{active && (
										<textarea
											className="ui-input wa-textarea tp-bulk-message"
											aria-label={t("pickup.message")}
											rows={3}
											value={messages[j.id] ?? ""}
											onChange={(e) => setMessages((prev) => ({ ...prev, [j.id]: e.target.value }))}
										/>
									)}
									<div className="tp-actions">
										<button
											type="button"
											className={"btn small tp-inline " + (done ? "secondary" : "wa-btn")}
											disabled={sending !== null || (dialog.bulk && !active && !done)}
											onClick={() => void send(j)}
										>
											{done ? <Check size={13} aria-hidden="true" /> : <MessageCircle size={13} aria-hidden="true" />}
											{done ? t("pickup.opened") : t("whatsapp.openWhatsApp")}
										</button>
										{dialog.bulk && active && dialogJobs.length > 1 && (
											<button
												type="button"
												className="btn small secondary"
												onClick={() => setOpened((prev) => new Set(prev).add(j.id))}
											>
												{t("pickup.skip")}
											</button>
										)}
									</div>
									{errors[j.id] && <p className="walkin-err" role="alert">{errors[j.id]}</p>}
								</div>
							);
						})}
					</div>
					<div className="row" style={{ marginTop: 14 }}>
						<button type="button" className="btn secondary" onClick={() => setDialog(null)}>
							{t("common.done")}
						</button>
					</div>
				</Modal>
			)}
		</section>
	);
}
