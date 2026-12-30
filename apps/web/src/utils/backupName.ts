export function backupFilename(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return "postfire-plan-" + date.getFullYear() + "-" + month + "-" + day + ".fire-backup";
}
