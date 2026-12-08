"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, Link2, Printer } from "lucide-react";

export interface LedgerExportRow {
  code: string;
  name: string;
  sector: string;
  category: string;
  authority: string;
  status: string;
  allocatedBdt: number;
  reportedBdt: number;
  verifiedBdt: number | null;
  verifiedProgressPercent: number;
  overdueDays: number;
  linkedIssuesCount: number;
}

function escapeCsvCell(value: string | number | null): string {
  if (value === null) return '""';
  const str = String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export function LedgerCsvExportButton({ rows }: { rows: LedgerExportRow[] }) {
  const [downloaded, setDownloaded] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleDownload = () => {
    const headers = [
      "Code",
      "Project",
      "Sector",
      "Category",
      "Authority",
      "Status",
      "Allocated BDT",
      "Reported BDT",
      "Verified BDT",
      "Verified Progress %",
      "Overdue Days",
      "Linked Issues",
    ];
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((row) =>
        [
          row.code,
          row.name,
          row.sector,
          row.category,
          row.authority,
          row.status,
          row.allocatedBdt,
          row.reportedBdt,
          row.verifiedBdt === null ? "Missing verification" : row.verifiedBdt,
          row.verifiedProgressPercent,
          row.overdueDays,
          row.linkedIssuesCount,
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];

    const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "citytrace-public-money-ledger.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setDownloaded(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setDownloaded(false), 2200);
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      className={`print-hidden inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer active:scale-[0.98] ${
        downloaded
          ? "border-st-fixed/30 bg-st-fixed/[0.10] text-st-fixed"
          : "border-black/[0.08] bg-white text-ink hover:bg-paper-2"
      }`}
    >
      {downloaded ? (
        <Check className="h-3.5 w-3.5 text-st-fixed" />
      ) : (
        <Download className="h-3.5 w-3.5 text-ink" />
      )}
      {downloaded ? "CSV exported" : "Export CSV"}
    </button>
  );
}

export function PrintDossierButton({ label = "Export PDF / Print" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print-hidden inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-paper-2 cursor-pointer active:scale-[0.98]"
    >
      <Printer className="h-3.5 w-3.5 text-ink" />
      {label}
    </button>
  );
}

export function CopyLinkButton({ label = "Copy link" }: { label?: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard API may be blocked in restricted contexts.
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className={`print-hidden inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer active:scale-[0.98] ${
        copied
          ? "border-st-fixed/30 bg-st-fixed/[0.10] text-st-fixed"
          : "border-black/[0.08] bg-white text-ink hover:bg-paper-2"
      }`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-st-fixed" />
      ) : (
        <Link2 className="h-3.5 w-3.5 text-ink" />
      )}
      {copied ? "Link copied" : label}
    </button>
  );
}
