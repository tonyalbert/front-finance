"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2, Undo2 } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { formatBRL, formatDateDisplay, toNumber } from "@/lib/finance-utils"
import type { ApiCardStatement, ApiTag } from "@/lib/finance-types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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
import { CategoryGroups, type CategoryRow } from "./category-groups"

export const UNCATEGORIZED = "Sem categoria"

/** Detalhe de uma fatura importada: gastos por categoria, troca de categoria e desfazer importação. */
export function StatementDetailsDialog({
  statement,
  onOpenChange,
  tags,
  token,
  onChanged,
}: {
  statement: ApiCardStatement | null
  onOpenChange: (open: boolean) => void
  tags: ApiTag[]
  token: string | null
  /** Recarregar faturas/tags/despesas depois de uma mudança. */
  onChanged: () => Promise<void> | void
}) {
  const [busy, setBusy] = React.useState(false)
  const [confirmUndo, setConfirmUndo] = React.useState(false)
  const tagName = React.useMemo(() => new Map(tags.map((t) => [t.id, t.name])), [tags])
  const categories = React.useMemo(
    () => tags.filter((t) => t.type === "EXPENSE").map((t) => t.name).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [tags],
  )

  const rows: CategoryRow[] = React.useMemo(
    () =>
      (statement?.transactions ?? []).map((t) => ({
        id: t.id,
        date: t.date,
        description: t.description,
        amount: toNumber(t.amount),
        kind: t.kind,
        installmentNumber: t.installmentNumber,
        installmentTotal: t.installmentTotal,
        category: (t.tagId && tagName.get(t.tagId)) || UNCATEGORIZED,
      })),
    [statement, tagName],
  )

  async function changeCategory(row: CategoryRow, category: string) {
    if (!token) return
    setBusy(true)
    try {
      const r = await apiFetch<{ updated: number }>(`/card-statements/transactions/${row.id}`, {
        method: "PUT",
        token,
        body: JSON.stringify({ category }),
      })
      await onChanged()
      toast.success(r.updated > 1 ? `${r.updated} lançamentos movidos para ${category}.` : `Movido para ${category}.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao mudar a categoria.")
    } finally {
      setBusy(false)
    }
  }

  async function undo() {
    if (!token || !statement) return
    setBusy(true)
    try {
      await apiFetch(`/card-statements/${statement.id}`, { method: "DELETE", token })
      await onChanged()
      toast.success("Importação desfeita.")
      setConfirmUndo(false)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao desfazer a importação.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Dialog open={!!statement} onOpenChange={(o) => !busy && onOpenChange(o)}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl">
          <DialogHeader className="border-b px-5 py-4 text-left">
            <div className="flex flex-wrap items-end justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-lg">Fatura {statement?.issuer}</DialogTitle>
                <DialogDescription>
                  Vence {statement ? formatDateDisplay(statement.dueDate) : ""} · {rows.length} lançamentos
                </DialogDescription>
              </div>
              <p className="num text-2xl font-semibold">{formatBRL(toNumber(statement?.total))}</p>
            </div>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <CategoryGroups rows={rows} categories={categories} onChange={(r, c) => void changeCategory(r, c)} disabled={busy} />
            <p className="mt-3 text-xs text-muted-foreground">
              Trocar a categoria muda todos os lançamentos iguais desta fatura e vale para as próximas.
            </p>
          </div>
          <DialogFooter className="flex-row justify-between gap-2 border-t px-5 py-3">
            <Button variant="ghost" className="text-expense hover:text-expense" onClick={() => setConfirmUndo(true)} disabled={busy}>
              <Undo2 /> Desfazer importação
            </Button>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmUndo} onOpenChange={(o) => !busy && setConfirmUndo(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desfazer a importação?</AlertDialogTitle>
            <AlertDialogDescription>
              {statement?.createdExpense
                ? "Os lançamentos e a despesa criada pela importação serão apagados."
                : "Os lançamentos serão apagados. A despesa que você já tinha continua na lista."}{" "}
              As categorias aprendidas continuam valendo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => void undo()} disabled={busy}>
              {busy ? "Desfazendo…" : "Desfazer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
