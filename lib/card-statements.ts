import { API_BASE_URL, ApiError } from "@/lib/api"
import type { ApiCardStatement, StatementPreview } from "@/lib/finance-types"
import { toNumber } from "@/lib/finance-utils"

/** Envia o PDF (multipart) e recebe a prévia categorizada. `code` = "PDF_PASSWORD" quando o PDF pede senha. */
export async function previewStatement(token: string, file: File, password?: string): Promise<StatementPreview> {
  const body = new FormData()
  body.append("file", file)
  if (password) body.append("password", password)
  const response = await fetch(`${API_BASE_URL}/card-statements/preview`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 402 && typeof window !== "undefined") window.dispatchEvent(new Event("pit:billing-required"))
    const error = new ApiError(data?.message ?? "Não foi possível ler a fatura.", response.status) as ApiError & { code?: string }
    error.code = data?.code
    throw error
  }
  return data as StatementPreview
}

export type CategorySlice<T> = { name: string; total: number; items: T[] }

/** Agrupa por categoria, maiores primeiro. Estornos entram negativos no grupo da compra. */
export function groupByCategory<T extends { amount: number | string }>(items: T[], categoryOf: (item: T) => string): CategorySlice<T>[] {
  const groups = new Map<string, CategorySlice<T>>()
  for (const item of items) {
    const name = categoryOf(item)
    const g = groups.get(name) ?? { name, total: 0, items: [] }
    g.total += toNumber(item.amount)
    g.items.push(item)
    groups.set(name, g)
  }
  return [...groups.values()]
    .map((g) => ({ ...g, total: Math.round(g.total * 100) / 100 }))
    .sort((a, b) => b.total - a.total)
}

/** expenseId => fatura, para trocar a despesa única pelo detalhe por categoria. */
export function statementsByExpense(statements: ApiCardStatement[]): Map<string, ApiCardStatement> {
  return new Map(statements.map((s) => [s.expenseId, s]))
}
