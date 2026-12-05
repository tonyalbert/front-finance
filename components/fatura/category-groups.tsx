"use client"

import * as React from "react"
import { ChevronRight, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatBRL, formatDateDisplay } from "@/lib/finance-utils"
import { groupByCategory } from "@/lib/card-statements"
import type { CardTransactionKind } from "@/lib/finance-types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { InstallmentBadge } from "@/components/finance/installment-badge"

export type CategoryRow = {
  id: string
  date: string
  description: string
  amount: number
  kind: CardTransactionKind
  installmentNumber: number | null
  installmentTotal: number | null
  category: string
  /** Categoria veio de uma regra aprendida. */
  learned?: boolean
}

const NEW = "__new__"

/**
 * Lançamentos agrupados por categoria (maior total primeiro), com barra de participação.
 * Cada grupo abre a lista; trocar a categoria de um lançamento chama `onChange`.
 */
export function CategoryGroups({
  rows,
  categories,
  onChange,
  defaultOpen = [],
  disabled,
}: {
  rows: CategoryRow[]
  categories: string[]
  onChange: (row: CategoryRow, category: string) => void
  defaultOpen?: string[]
  disabled?: boolean
}) {
  const groups = React.useMemo(() => groupByCategory(rows, (r) => r.category), [rows])
  const max = Math.max(...groups.map((g) => g.total), 0)
  const [open, setOpen] = React.useState<Set<string>>(() => new Set(defaultOpen))
  const toggle = (name: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  return (
    <ul className="divide-y rounded-xl border">
      {groups.map((g) => {
        const isOpen = open.has(g.name)
        const pct = max > 0 ? Math.max(2, Math.round((Math.max(g.total, 0) / max) * 100)) : 0
        return (
          <li key={g.name}>
            <button
              type="button"
              onClick={() => toggle(g.name)}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-muted/40"
            >
              <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-semibold">{g.name}</span>
                  <span className="num shrink-0 text-sm font-semibold">{formatBRL(g.total)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {g.items.length} lançamento{g.items.length !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </button>
            {isOpen && (
              <ul className="border-t bg-muted/20">
                {g.items.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3.5 py-2 pl-10 text-[13px]">
                    <span className="num w-11 shrink-0 text-xs text-muted-foreground">{formatDateDisplay(row.date).slice(0, 5)}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="truncate">{row.description}</span>
                      <InstallmentBadge number={row.installmentNumber} total={row.installmentTotal} />
                      {row.learned && (
                        <Sparkles className="size-3.5 shrink-0 text-primary" aria-label="Categoria aprendida" />
                      )}
                    </span>
                    <span className={cn("num shrink-0 font-medium", row.amount < 0 && "text-income")}>{formatBRL(row.amount)}</span>
                    {row.kind !== "ADJUSTMENT" && (
                      <CategorySelect
                        value={row.category}
                        categories={categories}
                        disabled={disabled}
                        onChange={(c) => onChange(row, c)}
                        label={`Categoria de ${row.description}`}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function CategorySelect({
  value,
  categories,
  onChange,
  disabled,
  label,
}: {
  value: string
  categories: string[]
  onChange: (category: string) => void
  disabled?: boolean
  label: string
}) {
  const [creating, setCreating] = React.useState(false)
  const [name, setName] = React.useState("")
  const options = categories.includes(value) ? categories : [value, ...categories]

  if (creating) {
    const submit = () => {
      const trimmed = name.trim()
      if (trimmed) onChange(trimmed)
      setCreating(false)
      setName("")
    }
    return (
      <form
        className="flex w-full items-center gap-1.5 sm:w-auto"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nova categoria"
          aria-label="Nome da nova categoria"
          maxLength={60}
          className="h-8 w-full sm:w-40"
          onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
        />
        <Button type="submit" size="sm" className="h-8">
          OK
        </Button>
      </form>
    )
  }

  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(v) => (v === NEW ? setCreating(true) : onChange(v))}
    >
      <SelectTrigger className="h-8 w-full text-xs sm:w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
        <SelectSeparator />
        <SelectItem value={NEW}>+ Nova categoria…</SelectItem>
      </SelectContent>
    </Select>
  )
}
