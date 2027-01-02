import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Modal } from "./Modal";
import type { ServiceDef, ServiceVariant } from "../lib/types";

type Row = { id: string; label: string; price: string };

const newId = () =>
	typeof crypto !== "undefined" && "randomUUID" in crypto
		? crypto.randomUUID().slice(0, 8)
		: Math.random().toString(36).slice(2, 10);

/** Add / edit a shop service, with optional types / sizes that each have their own price. */
export function ServiceEditorModal({
	service,
	onSave,
	onDelete,
	onClose,
}: {
	/** Existing service to edit, or null to add a new one. */
	service: ServiceDef | null;
	onSave: (service: ServiceDef) => void;
	onDelete?: (id: string) => void;
	onClose: () => void;
}) {
	const uidBase = useId();
	const editing = Boolean(service);
	const [name, setName] = useState(service?.name ?? "");
	const [hint, setHint] = useState(service?.hint ?? "");
	const [unit, setUnit] = useState(service?.unit ?? "");
	const [rate, setRate] = useState(service ? String(service.price) : "");
	const [rows, setRows] = useState<Row[]>(
		(service?.variants ?? []).map((v) => ({ id: v.id, label: v.label, price: String(v.price) })),
	);
	const [error, setError] = useState("");
	const [confirmDelete, setConfirmDelete] = useState(false);
	const hasRows = rows.length > 0;

	const setRow = (id: string, patch: Partial<Row>) =>
		setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

	const submit = () => {
		const cleanName = name.trim();
		if (!cleanName) {
			setError("Enter a service name.");
			return;
		}
		const variants: ServiceVariant[] = [];
		for (const r of rows) {
			const label = r.label.trim();
			if (!label && !r.price.trim()) continue; // ignore fully empty rows
			if (!label) {
				setError("Every type / size needs a name, like 4×6.");
				return;
			}
			const price = Number(r.price);
			if (!r.price.trim() || !Number.isFinite(price) || price < 0) {
				setError("Enter a price for " + label + ".");
				return;
			}
			variants.push({ id: r.id, label, price });
		}
		const base = Number(rate);
		if (!variants.length && rate.trim() && (!Number.isFinite(base) || base < 0)) {
			setError("Enter a valid base rate.");
			return;
		}
		const price = variants.length
			? Math.min(...variants.map((v) => v.price))
			: Number.isFinite(base)
				? Math.max(0, base)
				: 0;
		const next: ServiceDef = {
			...(service ?? { id: "custom-" + newId(), enabled: true, custom: true }),
			name: cleanName,
			hint: hint.trim(),
			unit: unit.trim() || "item",
			price,
		} as ServiceDef;
		if (variants.length) next.variants = variants;
		else delete next.variants;
		if (service && next.id === "dtp" && !next.custom) {
			const changed = next.price !== service.price || next.unit !== service.unit;
			if (changed) {
				const mode = next.unit === "page" ? "page" : "flat";
				const prev = service.typing ?? { defaultMode: mode, perPage: null, flat: null };
				const parsed = rate.trim() === "" && !variants.length ? null : next.price;
				next.typing = {
					...prev,
					defaultMode: mode,
					...(mode === "page" ? { perPage: parsed } : { flat: parsed }),
				};
			}
		}
		onSave(next);
	};

	return (
		<Modal
			open
			title={editing ? "Edit service" : "Add service"}
			onClose={onClose}
			footer={
				<>
					{service?.custom && onDelete && (
						<button
							type="button"
							className={"btn danger service-editor-delete"}
							onClick={() => {
								if (confirmDelete) onDelete(service.id);
								else setConfirmDelete(true);
							}}
						>
							{confirmDelete ? "Click again to delete" : "Delete service"}
						</button>
					)}
					<button type="button" className="btn secondary" onClick={onClose}>
						Cancel
					</button>
					<button type="button" className="btn" onClick={submit}>
						{editing ? "Save changes" : "Add service"}
					</button>
				</>
			}
		>
			<form
				className="service-editor"
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
			>
				<div className="field">
					<label htmlFor={uidBase + "-name"}>Service name</label>
					<input
						id={uidBase + "-name"}
						className="ui-input"
						value={name}
						maxLength={60}
						placeholder="e.g. Photo frames, Pillow customization"
						onChange={(e) => {
							setName(e.target.value);
							setError("");
						}}
						autoFocus
					/>
				</div>
				<div className="field">
					<label htmlFor={uidBase + "-hint"}>
						Short description <span className="muted">(optional)</span>
					</label>
					<input
						id={uidBase + "-hint"}
						className="ui-input"
						value={hint}
						maxLength={120}
						placeholder="e.g. Custom printed frames in matte or gloss"
						onChange={(e) => setHint(e.target.value)}
					/>
				</div>
				<div className="service-editor-pair">
					<div className="field">
						<label htmlFor={uidBase + "-unit"}>Unit</label>
						<input
							id={uidBase + "-unit"}
							className="ui-input"
							value={unit}
							maxLength={20}
							placeholder="item, piece, frame, page, sheet, book"
							onChange={(e) => setUnit(e.target.value)}
						/>
					</div>
					{!hasRows && (
						<div className="field">
							<label htmlFor={uidBase + "-rate"}>Base rate (₹)</label>
							<input
								id={uidBase + "-rate"}
								className="ui-input"
								type="number"
								min={0}
								step="0.5"
								inputMode="decimal"
								value={rate}
								placeholder="e.g. 50"
								onChange={(e) => {
									setRate(e.target.value);
									setError("");
								}}
							/>
						</div>
					)}
				</div>
				<div className="service-variants">
					<div className="service-variants-head">
						<div>
							<strong>Types / sizes (optional)</strong>
							<p className="muted small">
								Add sizes or types if this service has different prices (e.g. 4×6 ₹120, 8×12 ₹250).
								{hasRows ? " The base rate is not used once you add options." : ""}
							</p>
						</div>
						<button
							type="button"
							className="btn secondary small"
							onClick={() =>
								setRows((rs) => [...rs, { id: "v-" + newId(), label: "", price: "" }])
							}
						>
							<Plus size={14} aria-hidden="true" /> Add type / size
						</button>
					</div>
					{hasRows && (
						<ul className="service-variant-list">
							{rows.map((r, i) => (
								<li className="service-variant-row" key={r.id}>
									<input
										className="ui-input"
										aria-label={"Type / size " + (i + 1) + " name"}
										value={r.label}
										maxLength={40}
										placeholder={i === 0 ? "e.g. 4×6 or 12×12 Satin" : "Type / size name"}
										onChange={(e) => {
											setRow(r.id, { label: e.target.value });
											setError("");
										}}
									/>
									<div className="service-rate-input">
										<span aria-hidden="true">₹</span>
										<input
											type="number"
											min={0}
											step="0.5"
											inputMode="decimal"
											aria-label={"Type / size " + (i + 1) + " price"}
											value={r.price}
											placeholder="120"
											onChange={(e) => {
												setRow(r.id, { price: e.target.value });
												setError("");
											}}
										/>
									</div>
									<button
										type="button"
										className="service-icon-btn"
										aria-label={"Remove " + (r.label.trim() || "type / size " + (i + 1))}
										title="Remove"
										onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
									>
										<Trash2 size={16} aria-hidden="true" />
									</button>
								</li>
							))}
						</ul>
					)}
				</div>
				{error && (
					<p className="small service-editor-error" role="alert">
						{error}
					</p>
				)}
				{/* lets Enter submit the form */}
				<button type="submit" hidden tabIndex={-1} aria-hidden="true" />
			</form>
		</Modal>
	);
}
