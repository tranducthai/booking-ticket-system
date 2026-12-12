import type { Paginated } from "../api/types";

export type CsvValue = string | number | boolean | null | undefined;

/** One CSV field: quoted when it holds a comma, quote or line break. */
export const csvCell = (v: CsvValue) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Date + time as a plain Vietnamese string for a CSV cell ("" when missing). */
export const csvDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("vi-VN") : "");

/**
 * Builds a CSV and makes the browser download it as `<name>-<YYYY-MM-DD>.csv`.
 * Starts with a BOM so Excel opens the Vietnamese text as UTF-8.
 */
export function downloadCsv(name: string, header: string[], rows: CsvValue[][]) {
  const text = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Every row of a paginated list, page by page (100 per request: the most the event-service admin list accepts).
 * Lets an export cover the whole filtered list, not just the page on screen.
 */
export async function fetchAllPages<T>(fetchPage: (page: number, limit: number) => Promise<Paginated<T> | T[]>): Promise<T[]> {
  const limit = 100;
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const res = await fetchPage(page, limit);
    // Some endpoints answer a bare array (no pagination): that is the whole list.
    if (Array.isArray(res)) return res;
    all.push(...res.data);
    if (res.data.length < limit || all.length >= res.total) return all;
  }
}
