"use client"

import * as React from "react"
import { toast } from "sonner"
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Lock } from "lucide-react"
import { cn } from "@/lib/utils"
import { apiFetch } from "@/lib/api"
import { previewStatement } from "@/lib/card-statements"
import { formatBRL, formatDateDisplay } from "@/lib/finance-utils"
import type { StatementPreview } from "@/lib/finance-types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CategoryGroups, type CategoryRow } from "./category-groups"

const NEW_EXPENSE = "__new__"

/**
 * Importar fatura em PDF: envia → confere por categoria → salva.
 * A fatura vira UMA despesa (nova ou a que você já tinha lançado) com os lançamentos dentro.
 */
export function ImportStatementDialog({
  open,
  onOpenChange,
  token,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  token: string | null
  onImported: () => void
}) {
  const [file, setFile] = React.useState<File | null>(null)
  const [password, setPassword] = React.useState("")
  const [needsPassword, setNeedsPassword] = React.useState(false)
  const [reading, setReading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [preview, setPreview] = React.useState<StatementPreview | null>(null)
  // Escolhas do usuário por estabelecimento (merchantKey): vale para todos os lançamentos iguais.
  const [chosen, setChosen] = React.useState<Map<string, string>>(() => new Map())
  const [extraCategories, setExtraCategories] = React.useState<string[]>([])
  const [link, setLink] = React.useState(NEW_EXPENSE)
  const [saving, setSaving] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) return
    setFile(null)
    setPassword("")
    setNeedsPassword(false)
    setError(null)
    setPreview(null)
    setChosen(new Map())
    setExtraCategories([])
    setLink(NEW_EXPENSE)
  }, [open])

  async function read(f: File, pwd?: string) {
    if (!token) return
    setReading(true)
    setError(null)
    try {
      const p = await previewStatement(token, f, pwd)
      setPreview(p)
      setLink(p.candidates[0]?.id ?? NEW_EXPENSE)
      setNeedsPassword(false)
    } catch (err) {
      const code = (err as { code?: string }).code
      if (code === "PDF_PASSWORD") setNeedsPassword(true)
      setError(err instanceof Error ? err.message : "Não foi possível ler a fatura.")
    } finally {
      setReading(false)
    }
  }

  function pick(f: File | undefined) {
    if (!f) return
    setFile(f)
    setPassword("")
    setNeedsPassword(false)
    void read(f)
  }

  const rows: CategoryRow[] = React.useMemo(
    () =>
      (preview?.items ?? []).map((item, i) => ({
        id: String(i),
        date: item.date,
        description: item.description,
        amount: item.amount,
        kind: item.kind,
        installmentNumber: item.installmentNumber,
        installmentTotal: item.installmentTotal,
        category: chosen.get(item.merchantKey) ?? item.category,
        learned: item.learned && !chosen.has(item.merchantKey),
      })),
    [preview, chosen],
  )
  const categories = React.useMemo(
    () => [...new Set([...(preview?.categories ?? []), ...extraCategories])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [preview, extraCategories],
  )

  function changeCategory(row: CategoryRow, category: string) {
    if (!preview) return
    const key = preview.items[Number(row.id)].merchantKey
    setChosen((prev) => new Map(prev).set(key, category))
    if (!categories.includes(category)) setExtraCategories((prev) => [...prev, category])
  }

  async function save() {
    if (!token || !preview) return
    setSaving(true)
    try {
      const items = preview.items.map((item) => ({
        date: item.date.slice(0, 10),
        description: item.description,
        amount: item.amount,
        kind: item.kind,
        installmentNumber: item.installmentNumber,
        installmentTotal: item.installmentTotal,
        category: chosen.get(item.merchantKey) ?? item.category,
        learn: chosen.has(item.merchantKey),
      }))
      await apiFetch("/card-statements", {
        method: "POST",
        token,
        body: JSON.stringify({
          issuer: preview.issuer,
          dueDate: preview.dueDate.slice(0, 10),
          total: preview.total,
          linkExpenseId: link === NEW_EXPENSE ? undefined : link,
          items,
        }),
      })
      toast.success(`Fatura ${preview.issuer} importada com ${items.length} lançamentos.`)
      onImported()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao importar a fatura.")
    } finally {
      setSaving(false)
    }
  }

  const blocked = !!preview?.alreadyImportedId

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle className="text-lg">Importar fatura do cartão</DialogTitle>
          <DialogDescription>
            {preview
              ? "Confira as categorias. Na lista de despesas a fatura continua sendo uma linha só."
              : "Envie o PDF da fatura. Por enquanto: Nubank."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {!preview ? (
            <>
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  pick(e.dataTransfer.files[0])
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors hover:border-primary hover:bg-primary-soft/40",
                  reading && "pointer-events-none opacity-70",
                )}
              >
                {reading ? <Loader2 className="size-7 animate-spin text-primary" aria-hidden /> : <FileUp className="size-7 text-primary" aria-hidden />}
                <span className="text-sm font-semibold">{reading ? "Lendo a fatura…" : file ? file.name : "Escolher o PDF da fatura"}</span>
                <span className="text-xs text-muted-foreground">ou arraste o arquivo para cá · até 5 MB</span>
                <input
                  ref={inputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    pick(e.target.files?.[0])
                    e.target.value = ""
                  }}
                />
              </label>

              {needsPassword && file && (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void read(file, password)
                  }}
                >
                  <Label htmlFor="pdf-password" className="inline-flex items-center gap-1.5">
                    <Lock className="size-3.5" aria-hidden /> Senha do PDF
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="pdf-password"
                      type="password"
                      autoComplete="off"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10"
                      placeholder="Ex.: os primeiros dígitos do CPF"
                    />
                    <Button type="submit" disabled={!password || reading}>
                      {reading && <Loader2 className="animate-spin" />} Abrir
                    </Button>
                  </div>
                </form>
              )}

              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-[10px] border border-expense/40 bg-expense-soft px-3 py-2.5 text-[13px]">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-expense" aria-hidden />
                  {error}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="leading-tight">
                  <p className="text-sm font-semibold">
                    {preview.issuer} · vence {formatDateDisplay(preview.dueDate)}
                  </p>
                  <p className="text-xs text-muted-foreground">{preview.items.length} lançamentos</p>
                </div>
                <p className="num text-2xl font-semibold">{formatBRL(preview.total)}</p>
              </div>

              {blocked ? (
                <p role="alert" className="flex items-start gap-2 rounded-[10px] border border-warning/40 bg-warning-soft px-3 py-2.5 text-[13px]">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                  Esta fatura já foi importada. Para importar de novo, desfaça a importação na despesa da fatura.
                </p>
              ) : preview.difference === 0 ? (
                <p className="flex items-center gap-2 text-[13px] text-income">
                  <CheckCircle2 className="size-4" aria-hidden /> A soma dos lançamentos bate com o total da fatura.
                </p>
              ) : (
                <p className="flex items-start gap-2 rounded-[10px] border border-warning/40 bg-warning-soft px-3 py-2.5 text-[13px]">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                  Os lançamentos somam {formatBRL(preview.itemsTotal)}. A diferença de {formatBRL(preview.difference)} (saldo anterior,
                  juros…) entra como “Diferença” em Taxas e encargos.
                </p>
              )}

              <div className="flex flex-col gap-1.5">
                <Label>Na lista de despesas</Label>
                <Select value={link} onValueChange={setLink} disabled={blocked}>
                  <SelectTrigger className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {preview.candidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        Usar “{c.item}” ({formatBRL(c.amount)} → {formatBRL(preview.total)})
                      </SelectItem>
                    ))}
                    <SelectItem value={NEW_EXPENSE}>Criar a despesa “Fatura {preview.issuer}”</SelectItem>
                  </SelectContent>
                </Select>
                {preview.candidates.length > 0 && (
                  <p className="text-xs text-muted-foreground">Achamos uma despesa que parece ser esta fatura. Usar ela evita lançar duas vezes.</p>
                )}
              </div>

              <CategoryGroups
                rows={rows}
                categories={categories}
                onChange={changeCategory}
                defaultOpen={["Outros"]}
                disabled={blocked}
              />
              <p className="text-xs text-muted-foreground">
                Ao trocar a categoria de um lançamento, os iguais mudam juntos e o sistema lembra nas próximas faturas.
              </p>
            </>
          )}
        </div>

        <DialogFooter className="flex-row justify-end gap-2 border-t px-5 py-3">
          {preview && !saving && (
            <Button variant="ghost" className="mr-auto" onClick={() => setPreview(null)}>
              Trocar arquivo
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          {preview && (
            <Button onClick={() => void save()} disabled={saving || blocked}>
              {saving && <Loader2 className="animate-spin" />}
              Importar {preview.items.length} lançamentos
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
