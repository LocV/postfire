export function fmtUsd(n: number): string {
  const sign = n < 0 ? "-" : "";
  return sign + "$" + Math.abs(Math.round(n)).toLocaleString("en-US");
}

export function fmtCompact(n: number): string {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return sign + "$" + (abs / 1_000_000).toFixed(2) + "M";
  if (abs >= 1_000) return sign + "$" + Math.round(abs / 1_000) + "k";
  return sign + "$" + Math.round(abs);
}

export function fmtSignedCompact(n: number): string {
  if (Math.round(n) === 0) return "$0";
  return (n > 0 ? "+" : "") + fmtCompact(n);
}

export function fmtSignedUsd(n: number): string {
  if (Math.round(n) === 0) return "$0";
  return (n > 0 ? "+" : "") + fmtUsd(n);
}

export function rmdAgeForBirthYear(birthYear: number): number {
  return birthYear <= 1959 ? 73 : 75;
}
