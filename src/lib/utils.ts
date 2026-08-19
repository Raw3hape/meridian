import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)} млрд`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)} млн`;
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1000)} тыс`;
  return `${sign}$${Math.round(abs).toLocaleString("ru-RU")}`;
}

export function formatMoneyFull(n: number): string {
  const sign = n < 0 ? "−" : "";
  return `${sign}$${Math.round(Math.abs(n)).toLocaleString("ru-RU")}`;
}

export function formatPax(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} млн`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)} тыс`;
  return Math.round(n).toLocaleString("ru-RU");
}
