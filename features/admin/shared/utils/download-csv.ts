"use client"

export function downloadCSV(
  name: string,
  headings: string[],
  rows: (string | number)[][],
) {
  const cell = (value: string | number) => {
    const text = String(value)
    return `"${(/^[=+\-@\t\r]/.test(text) && typeof value === "string" ? "'" : "") + text.replaceAll('"', '""')}"`
  }
  const csv =
    "\uFEFF" +
    [headings, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
  )
  const a = document.createElement("a")
  a.href = url
  a.download = `${name}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
