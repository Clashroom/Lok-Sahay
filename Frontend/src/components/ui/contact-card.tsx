import React from 'react';
import { cn } from '@/lib/utils';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';

export type ContactInfoItem = {
	icon: LucideIcon;
	label: string;
	value: string;
	hint?: string;
	href?: string;
	external?: boolean;
	actionText?: string;
	trailingAction?: React.ReactNode;
	className?: string;
};

type ContactCardProps = React.ComponentProps<'div'> & {
	title?: string;
	description?: string;
	contactInfo?: ContactInfoItem[];
	formSectionClassName?: string;
};

export function ContactCard({
	title,
	description,
	contactInfo,
	className,
	formSectionClassName,
	children,
	...props
}: ContactCardProps) {
	return (
		<div
			className={cn(
				'bg-card border border-slate-200/90 rounded-3xl relative grid h-full w-full shadow-sm overflow-hidden md:grid-cols-2 lg:grid-cols-12',
				className,
			)}
			{...props}
		>
			<div className="flex flex-col justify-start lg:col-span-7 p-4 sm:p-8 min-w-0">
				{(title || description) && (
					<div className="space-y-1 mb-4">
						{title && (
							<h3 className="text-base font-bold text-[#0B2545] tracking-tight">
								{title}
							</h3>
						)}
						{description && (
							<p className="text-slate-600 max-w-xl text-xs leading-relaxed">
								{description}
							</p>
						)}
					</div>
				)}
				<div className="grid gap-3 min-w-0">
					{contactInfo?.map((info, index) => (
						<ContactInfoRow key={index} {...info} />
					))}
				</div>
			</div>
			<div
				className={cn(
					'bg-slate-50/80 flex h-full w-full items-center border-t border-slate-200/90 p-4 sm:p-8 md:col-span-1 lg:col-span-5 md:border-t-0 md:border-l min-w-0',
					formSectionClassName,
				)}
			>
				{children}
			</div>
		</div>
	);
}

function ContactInfoRow({
	icon: Icon,
	label,
	value,
	hint,
	href,
	external,
	actionText,
	trailingAction,
	className,
}: ContactInfoItem) {
	const infoBlock = (
		<div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
			<div className="size-9 sm:size-11 shrink-0 rounded-xl sm:rounded-2xl bg-slate-100 text-[#0B2545] flex items-center justify-center transition-colors duration-200 group-hover/info:bg-[#C2410C] group-hover/info:text-white">
				<Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
			</div>
			<div className="min-w-0 flex-1">
				<p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
					{label}
				</p>
				<p className="text-sm sm:text-base font-bold text-[#0B2545] break-words sm:truncate group-hover/info:text-[#C2410C] transition-colors">
					{value}
				</p>
				{hint && (
					<p className="text-xs text-slate-500 break-words sm:truncate mt-0.5">{hint}</p>
				)}
			</div>
		</div>
	);

	const actionPill = href ? (
		<span className="inline-flex items-center justify-center gap-1 rounded-full bg-slate-100 group-hover/info:bg-[#0B2545] group-hover/info:text-white px-3 py-1.5 text-xs font-semibold text-[#0B2545] transition-colors duration-200 shrink-0 whitespace-nowrap">
			{actionText && <span>{actionText}</span>}
			<ArrowUpRight className="size-3.5 transition-transform duration-200 group-hover/info:translate-x-0.5 group-hover/info:-translate-y-0.5" aria-hidden="true" />
		</span>
	) : null;

	const mainContent = (
		<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 w-full min-w-0">
			{infoBlock}
			{actionPill && <div className="flex justify-end sm:justify-start shrink-0 pl-11.5 sm:pl-0">{actionPill}</div>}
		</div>
	);

	const containerClasses = cn(
		'group/info flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-2 min-w-0 w-full rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C2410C]/45 hover:shadow-sm',
		className,
	);

	if (href && trailingAction) {
		return (
			<div className={containerClasses}>
				<a
					href={href}
					target={external ? '_blank' : undefined}
					rel={external ? 'noopener noreferrer' : undefined}
					className="flex-1 min-w-0 w-full flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded-xl"
				>
					{infoBlock}
				</a>
				<div className="flex items-center justify-end gap-2 shrink-0 pl-11.5 sm:pl-0">
					{trailingAction}
					<a
						href={href}
						target={external ? '_blank' : undefined}
						rel={external ? 'noopener noreferrer' : undefined}
						className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded-full"
					>
						{actionPill}
					</a>
				</div>
			</div>
		);
	}

	if (href) {
		return (
			<a
				href={href}
				target={external ? '_blank' : undefined}
				rel={external ? 'noopener noreferrer' : undefined}
				className={containerClasses}
			>
				{mainContent}
			</a>
		);
	}

	return (
		<div className={containerClasses}>
			{mainContent}
			{trailingAction && <div className="shrink-0">{trailingAction}</div>}
		</div>
	);
}
