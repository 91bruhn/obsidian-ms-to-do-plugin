function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

/** Local wall-clock time in the format Obsidian stores for "date & time" properties. */
export function formatLocalDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Ungültiger Erstellungszeitpunkt: ${value}`);
  }
  return [
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  ].join("");
}
