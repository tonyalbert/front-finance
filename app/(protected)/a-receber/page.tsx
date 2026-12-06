"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HandCoins,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Undo2,
  UserPlus,
  Wallet,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/hooks/use-auth"
import { apiFetch } from "@/lib/api"
import type { ApiDebtor, ApiReceivable } from "@/lib/finance-types"
import { MONTHS, formatBRL, formatDateDisplay, getExpenseStatus, isInMonth, toNumber, toUtcIso } from "@/lib/finance-utils"
import { usePeriod } from "@/components/dashboard/period-provider"
import { PageShell } from "@/components/dashboard/page-shell"
import { CreditorSheet, type CreditorFormValues } from "@/components/finance/creditor-sheet"
import { EmptyState } from "@/components/finance/empty-state"
import { KpiCard } from "@/components/finance/kpi-card"
import { KpiRowSkeleton, TableSkeleton } from "@/components/finance/skeletons"
import { StatusBadge } from "@/components/finance/status-badge"
import { NEW_DEBTOR, ReceivableSheet, type ReceivableFormValues } from "@/components/receber/receivable-sheet"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

type View = "pendentes" | "recebidos"
const ALL = "all"

export default function AReceberPage() {
  const { token } = useAuth()
  const { month, year } = usePeriod()

  const [debtors, setDebtors] = React.useState<ApiDebtor[]>([])
  const [receivables, setReceivables] = React.useState<ApiReceivable[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const [view, setView] = React.useState<View>("pendentes")
  const [debtorFilter, setDebtorFilter] = React.useState<string>(ALL)
  const [busyIds, setBusyIds] = React.useState<Set<string>>(() => new Set())

  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<ApiReceivable | null>(null)
  const [debtorSheetOpen, setDebtorSheetOpen] = React.useState(false)
  const [editingDebtor, setEditingDebtor] = React.useState<ApiDebtor | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<ApiReceivable | null>(null)
  const [pendingDebtorDelete, setPendingDebtorDelete] = React.useState<ApiDebtor | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const fetchAll = React.useCallback(async () => {
    if (!token) return
    try {
      const [d, r] = await Promise.all([
        apiFetch<ApiDebtor[]>("/debtors", { token }),
        apiFetch<ApiReceivable[]>("/receivables", { token }),
      ])
      setDebtors(d)
      setReceivables(r)
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Erro ao carregar os valores a receber.")
    }
  }, [token])

  React.useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    fetchAll().finally(() => {
      if (!cancelled) setIsLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [fetchAll])

  const periodLabel = `${MONTHS[month].label.toLowerCase()} de ${year}`

  const kpis = React.useMemo(() => {
    const pending = receivables.filter((r) => !r.isReceived)
    // O card principal segue o mes do periodo (como o dashboard); o total de todos os meses vai na nota.
    const dueInMonth = pending.filter((r) => isInMonth(r.dueDate, year, month))
    const late = pending.filter((r) => getExpenseStatus({ isPaid: false, date: r.dueDate }) === "late")
    const receivedInMonth = receivables.filter((r) => r.isReceived && r.receivedAt && isInMonth(r.receivedAt, year, month))
    const sum = (list: ApiReceivable[]) => list.reduce((s, r) => s + toNumber(r.amount), 0)
    return {
      dueInMonth: sum(dueInMonth),
      dueInMonthCount: dueInMonth.length,
      pending: sum(pending),
      pendingCount: pending.length,
      late: sum(late),
      lateCount: late.length,
      received: sum(receivedInMonth),
      receivedCount: receivedInMonth.length,
    }
  }, [receivables, year, month])

  const visible = React.useMemo(() => {
    const list = receivables.filter(
      (r) => (view === "pendentes" ? !r.isReceived : r.isReceived) && (debtorFilter === ALL || r.debtorId === debtorFilter),
    )
    // Pendentes: o que vence primeiro no topo. Recebidos: o mais recente no topo.
    return view === "pendentes"
      ? list
      : [...list].sort((a, b) => (b.receivedAt ?? "").localeCompare(a.receivedAt ?? ""))
  }, [receivables, view, debtorFilter])

  function newReceivableDate() {
    const today = new Date()
    return toUtcIso(today.getFullYear(), today.getMonth(), today.getDate())
  }

  function openNew(debtorId?: string) {
    setEditing(null)
    setDebtorFilter(debtorId ?? debtorFilter)
    setSheetOpen(true)
  }

  async function createDebtor(name: string, phone?: string | null, email?: string | null) {
    return apiFetch<ApiDebtor>("/debtors", { method: "POST", token, body: JSON.stringify({ name, phone, email }) })
  }

  async function submitReceivable(values: ReceivableFormValues, current: ApiReceivable | null) {
    if (!token) throw new Error("Sessão expirada.")
    try {
      let debtorId = values.debtorId
      if (debtorId === NEW_DEBTOR) debtorId = (await createDebtor(values.newDebtorName)).id
      const body = { debtorId, description: values.description, amount: values.amount, dueDate: values.dueDate.slice(0, 10) }
      if (current) {
        await apiFetch(`/receivables/${current.id}`, { method: "PUT", token, body: JSON.stringify(body) })
        toast.success("Valor atualizado.")
      } else {
        await apiFetch("/receivables", { method: "POST", token, body: JSON.stringify({ ...body, installments: values.installments }) })
        toast.success(values.installments > 1 ? `${values.installments} parcelas criadas.` : "Valor a receber criado.")
      }
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.")
      throw err
    }
  }

  async function submitDebtor(values: CreditorFormValues, current: { id: string } | null) {
    if (!token) throw new Error("Sessão expirada.")
    const body = { name: values.name, phone: values.phone || null, email: values.email || null }
    try {
      if (current) {
        await apiFetch(`/debtors/${current.id}`, { method: "PUT", token, body: JSON.stringify(body) })
        toast.success("Devedor atualizado.")
      } else {
        await createDebtor(body.name, body.phone, body.email)
        toast.success("Devedor criado.")
      }
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar o devedor.")
      throw err
    }
  }

  async function setReceived(r: ApiReceivable, received: boolean) {
    if (!token) return
    setBusyIds((prev) => new Set(prev).add(r.id))
    try {
      await apiFetch(`/receivables/${r.id}/${received ? "receive" : "unreceive"}`, { method: "POST", token, body: "{}" })
      await fetchAll()
      toast.success(received ? `${formatBRL(toNumber(r.amount))} lançado em Receitas.` : "Voltou para pendente e saiu de Receitas.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar.")
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev)
        next.delete(r.id)
        return next
      })
    }
  }

  async function confirmDelete(group: boolean) {
    if (!token || !pendingDelete) return
    setIsDeleting(true)
    try {
      await apiFetch(`/receivables/${pendingDelete.id}${group ? "?group=true" : ""}`, { method: "DELETE", token })
      await fetchAll()
      toast.success(group ? "Parcelas pendentes excluídas." : "Valor excluído.")
      setPendingDelete(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir.")
    } finally {
      setIsDeleting(false)
    }
  }

  async function confirmDebtorDelete() {
    if (!token || !pendingDebtorDelete) return
    setIsDeleting(true)
    try {
      await apiFetch(`/debtors/${pendingDebtorDelete.id}`, { method: "DELETE", token })
      if (debtorFilter === pendingDebtorDelete.id) setDebtorFilter(ALL)
      await fetchAll()
      toast.success("Devedor excluído.")
      setPendingDebtorDelete(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir o devedor.")
    } finally {
      setIsDeleting(false)
    }
  }

  const hasAnything = debtors.length > 0 || receivables.length > 0

  return (
    <PageShell
      title="A receber"
      subtitle="Quem te deve, quanto e quando. Só vira receita quando o dinheiro cai."
      headerActions={
        <>
          <Button
            variant="outline"
            onClick={() => {
              setEditingDebtor(null)
              setDebtorSheetOpen(true)
            }}
          >
            <UserPlus /> Novo devedor
          </Button>
          <Button onClick={() => openNew()}>
            <Plus /> Novo valor
          </Button>
        </>
      }
    >
      {isLoading ? (
        <KpiRowSkeleton count={3} />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
          <KpiCard
            hero
            label={`A receber em ${MONTHS[month].label.toLowerCase()}`}
            icon={Wallet}
            tone="primary"
            value={formatBRL(kpis.dueInMonth)}
            footnote={
              kpis.pendingCount === 0
                ? "Nada pendente"
                : `${formatBRL(kpis.pending)} no total · ${kpis.pendingCount} pendente${kpis.pendingCount !== 1 ? "s" : ""}`
            }
          />
          <KpiCard
            label="Atrasado"
            icon={AlertTriangle}
            tone="expense"
            value={formatBRL(kpis.late)}
            valueClassName={kpis.late > 0 ? "text-expense" : undefined}
            footnote={kpis.lateCount > 0 ? `${kpis.lateCount} com vencimento passado` : "Nada atrasado"}
          />
          <KpiCard
            label="Recebido"
            icon={CheckCircle2}
            tone="income"
            value={formatBRL(kpis.received)}
            footnote={`em ${periodLabel}`}
          />
        </div>
      )}

      {loadError && !isLoading ? (
        <div role="alert" className="flex items-start gap-3 rounded-[10px] border border-expense/40 bg-expense-soft px-3.5 py-3">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-expense" aria-hidden />
          <div className="min-w-0 flex-1 text-[13px]">
            <strong className="block text-sm font-semibold">Não foi possível carregar</strong>
            <span className="text-muted-foreground">{loadError}</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => void fetchAll()}>
            <RefreshCw /> Tentar novamente
          </Button>
        </div>
      ) : isLoading ? (
        <Card className="py-0">
          <TableSkeleton rows={4} cols={4} />
        </Card>
      ) : !hasAnything ? (
        <Card className="py-0">
          <EmptyState
            icon={HandCoins}
            title="Ninguém te deve (ainda)"
            description="Registre quem te deve e quando vai pagar. Ao marcar como recebido, o valor entra em Receitas sozinho."
            action={
              <Button onClick={() => openNew()}>
                <Plus /> Novo valor a receber
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Tabs value={view} onValueChange={(v) => setView(v as View)}>
                <TabsList>
                  <TabsTrigger value="pendentes" className="sm:px-4">
                    Pendentes
                  </TabsTrigger>
                  <TabsTrigger value="recebidos" className="sm:px-4">
                    Recebidos
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <Select value={debtorFilter} onValueChange={setDebtorFilter}>
                <SelectTrigger className="h-9 w-full sm:w-56" aria-label="Filtrar por devedor">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos os devedores</SelectItem>
                  {debtors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Card className="gap-0 py-0">
              {visible.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  {view === "pendentes" ? "Nada pendente por aqui." : "Nenhum valor recebido ainda."}
                </p>
              ) : (
                <ul className="divide-y">
                  {visible.map((r) => {
                    const status = getExpenseStatus({ isPaid: r.isReceived, date: r.dueDate })
                    const busy = busyIds.has(r.id)
                    return (
                      <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary"
                          aria-hidden
                        >
                          {r.debtor.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1 leading-tight">
                          <p className="truncate text-sm font-medium">{r.description}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {r.debtor.name} ·{" "}
                            {r.isReceived && r.receivedAt
                              ? `recebido em ${formatDateDisplay(r.receivedAt)}`
                              : `vence ${formatDateDisplay(r.dueDate)}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-end">
                          <span className={cn("num text-sm font-semibold", r.isReceived ? "text-income" : status === "late" && "text-expense")}>
                            {formatBRL(toNumber(r.amount))}
                          </span>
                          <StatusBadge status={status} paidLabel="Recebido" />
                          {!r.isReceived && (
                            <Button size="sm" onClick={() => void setReceived(r, true)} disabled={busy}>
                              {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Recebi
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-8 max-md:size-11" aria-label={`Ações de ${r.description}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuItem
                                onSelect={() => {
                                  setEditing(r)
                                  setSheetOpen(true)
                                }}
                              >
                                <Pencil /> Editar
                              </DropdownMenuItem>
                              {r.isReceived && (
                                <DropdownMenuItem onSelect={() => void setReceived(r, false)} disabled={busy}>
                                  <Undo2 /> Desfazer recebimento
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => setPendingDelete(r)}>
                                <Trash2 /> Excluir
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </section>

          {debtors.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold">Devedores</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-4">
                {debtors.map((d) => {
                  const t = d.totals
                  const pct = t.total > 0 ? Math.round((t.received / t.total) * 100) : 0
                  return (
                    <Card key={d.id} className="relative gap-0 py-0 transition-colors hover:border-input">
                      <button
                        type="button"
                        onClick={() => setDebtorFilter(d.id)}
                        className="flex w-full flex-col gap-3 rounded-xl p-4 text-left"
                        aria-label={`Ver valores de ${d.name}`}
                      >
                        <div className="flex items-start gap-3 pr-9">
                          <span
                            className={cn(
                              "grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold",
                              t.overdueCount > 0 ? "bg-expense-soft text-expense" : "bg-primary-soft text-primary",
                            )}
                            aria-hidden
                          >
                            {d.name.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1 leading-tight">
                            <h3 className="truncate text-sm font-semibold">{d.name}</h3>
                            <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                              {d.phone && (
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <Phone className="size-3 shrink-0" aria-hidden />
                                  {d.phone}
                                </span>
                              )}
                              {d.email && (
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <Mail className="size-3 shrink-0" aria-hidden />
                                  {d.email}
                                </span>
                              )}
                              {!d.phone && !d.email && <span>{t.count} valor{t.count !== 1 ? "es" : ""}</span>}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">
                              {t.overdueCount > 0 ? (
                                <span className="text-expense">{formatBRL(t.overdue)} atrasado</span>
                              ) : (
                                `${t.pendingCount} pendente${t.pendingCount !== 1 ? "s" : ""}`
                              )}
                            </span>
                            <span className="num text-muted-foreground">{pct}% recebido</span>
                          </div>
                          <div
                            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                            role="progressbar"
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${pct}% recebido`}
                          >
                            <div className="h-full rounded-full bg-income transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="leading-tight">
                          <p className="text-xs text-muted-foreground">Falta receber</p>
                          <p className={cn("num text-base font-semibold", t.pending === 0 && "text-income")}>{formatBRL(t.pending)}</p>
                          <p className="num text-xs text-muted-foreground">de {formatBRL(t.total)}</p>
                        </div>
                      </button>

                      <div className="absolute right-2 top-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-8 max-md:size-11" aria-label={`Ações de ${d.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onSelect={() => openNew(d.id)}>
                              <Plus /> Novo valor
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => {
                                setEditingDebtor(d)
                                setDebtorSheetOpen(true)
                              }}
                            >
                              <Pencil /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setPendingDebtorDelete(d)}>
                              <Trash2 /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      <ReceivableSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        receivable={editing}
        debtors={debtors}
        defaultDebtorId={debtorFilter !== ALL ? debtorFilter : undefined}
        defaultDate={newReceivableDate()}
        onSubmit={submitReceivable}
      />

      <CreditorSheet kind="debtor" open={debtorSheetOpen} onOpenChange={setDebtorSheetOpen} creditor={editingDebtor} onSubmit={submitDebtor} />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{pendingDelete?.description}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.isReceived
                ? "O registro sai daqui, mas a receita já lançada continua em Receitas."
                : "Esta ação não pode ser desfeita."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            {pendingDelete?.installmentGroupId && (
              <Button variant="outline" onClick={() => void confirmDelete(true)} disabled={isDeleting}>
                Excluir também as parcelas pendentes
              </Button>
            )}
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => void confirmDelete(false)} disabled={isDeleting}>
              {isDeleting ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingDebtorDelete} onOpenChange={(open) => !open && setPendingDebtorDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{pendingDebtorDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os valores a receber deste devedor serão apagados. O que já foi recebido continua em Receitas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => void confirmDebtorDelete()} disabled={isDeleting}>
              {isDeleting ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
