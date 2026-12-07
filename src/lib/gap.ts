import type { Project } from "@/types/citytrace";

/**
 * "The gap": how much of a project's budget is reported as spent, against how
 * much of the work an independent check has confirmed was built.
 *
 * This is the one number CityTrace is built around, so it is worked out in one
 * place. Both sides are whole percentages, and the gap is their difference, so
 * the arithmetic a reader sees always adds up (97% − 35% = 62 points).
 */
export interface Gap {
  /** Share of the allocated budget reported as spent, 0–100, whole number. */
  spent: number;
  /** Share of the work independently verified as built, 0–100, whole number. */
  built: number;
  /** spent − built in percentage points; 0 when the work keeps up with the money. */
  points: number;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function gapOf(spentPercent: number, builtPercent: number): Gap {
  const spent = clampPercent(spentPercent);
  const built = clampPercent(builtPercent);
  return { spent, built, points: Math.max(0, spent - built) };
}

export function projectGap(project: Pick<Project, "allocatedBudgetBdt" | "reportedExpenditureBdt" | "verifiedProgressPercent">): Gap {
  const spent =
    project.allocatedBudgetBdt > 0
      ? (project.reportedExpenditureBdt / project.allocatedBudgetBdt) * 100
      : 0;
  return gapOf(spent, project.verifiedProgressPercent);
}

/** Projects with the widest gap first (ties: more money reported first). */
export function byWidestGap<T extends Pick<Project, "allocatedBudgetBdt" | "reportedExpenditureBdt" | "verifiedProgressPercent">>(
  projects: readonly T[]
): T[] {
  return [...projects].sort((a, b) => {
    const diff = projectGap(b).points - projectGap(a).points;
    return diff !== 0 ? diff : b.reportedExpenditureBdt - a.reportedExpenditureBdt;
  });
}
