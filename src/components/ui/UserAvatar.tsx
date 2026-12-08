import type { UserRole } from "@/types/citytrace";
import { USER_ROLE_LABELS } from "@/types/citytrace";

const SIZE_CLASSES = {
  xs: "h-5 w-5 text-[9.5px]",
  sm: "h-7 w-7 text-[11px]",
  md: "h-9 w-9 text-[12px]",
  lg: "h-12 w-12 text-[15px]",
} as const;

export function UserAvatar({
  initials,
  color = "#007AFF",
  size = "sm",
  title,
  className = "",
}: {
  initials: string;
  color?: string;
  size?: keyof typeof SIZE_CLASSES;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      aria-hidden={title ? undefined : true}
      style={{ backgroundColor: color }}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-tight text-white ring-2 ring-white ${SIZE_CLASSES[size]} ${className}`}
    >
      {initials}
    </span>
  );
}

const ROLE_STYLES: Record<UserRole, string> = {
  citizen: "border-ink/20 bg-ink/[0.08] text-ink",
  verifier: "border-st-progress/25 bg-st-progress/[0.10] text-st-progress",
  official: "border-st-open/25 bg-st-open/[0.10] text-st-open",
};

export function RolePill({
  role,
  className = "",
}: {
  role: UserRole;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${ROLE_STYLES[role]} ${className}`}
    >
      {USER_ROLE_LABELS[role]}
    </span>
  );
}
