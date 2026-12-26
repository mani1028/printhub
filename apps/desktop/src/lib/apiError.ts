export function apiErrorMessage(detail: unknown, status: number): string {
	if (typeof detail === "string") return detail;
	if (Array.isArray(detail)) {
		return detail
			.map((x) =>
				typeof x === "object" && x && "msg" in x
					? String((x as { msg: string }).msg)
					: String(x),
			)
			.join(" ");
	}
	return `Request failed (${status})`;
}
