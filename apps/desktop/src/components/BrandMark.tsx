export function BrandMark({
	className = "brand-mark",
	title,
}: {
	className?: string;
	title?: string;
}) {
	return (
		<img
			className={className}
			src="/printhub.svg"
			alt={title ?? ""}
			width={40}
			height={40}
		/>
	);
}
