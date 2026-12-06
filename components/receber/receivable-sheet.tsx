"use client"

import * as React from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { formatBRL } from "@/lib/finance-utils"
import type { ApiDebtor, ApiReceivable } from "@/lib/finance-types"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { DateField } from "@/components/finance/date-field"
import { MoneyInput } from "@/components/finance/money-input"

/** Valor do select que troca para "cadastrar devedor pelo nome". */
export const NEW_DEBTOR = "__new__"

const schema = z
  .object({
    debtorId: z.string().min(1, "Escolha quem te deve"),
    newDebtorName: z.string().trim(),
    description: z.string().trim().min(2, "Descreva (mínimo 2 caracteres)"),
    // Com parcelas, e o valor de CADA parcela (igual ao formulario de despesa).
    amount: z.number().positive("Informe um valor maior que zero"),
    dueDate: z.string().min(1, "Escolha a data"),
    installments: z.boolean(),
    installmentCount: z.number(),
  })
  .superRefine((v, ctx) => {
    if (v.debtorId === NEW_DEBTOR && v.newDebtorName.length < 2) {
      ctx.addIssue({ code: "custom", path: ["newDebtorName"], message: "Informe o nome (mínimo 2 caracteres)" })
    }
    if (v.installments && (!Number.isInteger(v.installmentCount) || v.installmentCount < 2 || v.installmentCount > 60)) {
      ctx.addIssue({ code: "custom", path: ["installmentCount"], message: "Use de 2 a 60 parcelas" })
    }
  })
export type ReceivableFormValues = z.infer<typeof schema>

/** Novo valor a receber (com parcelas opcionais) ou edição de um existente. */
export function ReceivableSheet({
  open,
  onOpenChange,
  receivable,
  debtors,
  defaultDebtorId,
  defaultDate,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  receivable: ApiReceivable | null
  debtors: Pick<ApiDebtor, "id" | "name">[]
  defaultDebtorId?: string
  defaultDate: string
  onSubmit: (values: ReceivableFormValues, receivable: ApiReceivable | null) => Promise<void>
}) {
  const isMobile = useIsMobile()
  const editing = !!receivable
  const form = useForm<ReceivableFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { debtorId: "", newDebtorName: "", description: "", amount: 0, dueDate: defaultDate, installments: false, installmentCount: 2 },
  })

  React.useEffect(() => {
    if (!open) return
    form.reset(
      receivable
        ? {
            debtorId: receivable.debtorId,
            newDebtorName: "",
            description: receivable.description,
            amount: Number(receivable.amount) || 0,
            dueDate: receivable.dueDate,
            installments: false,
            installmentCount: 2,
          }
        : {
            debtorId: defaultDebtorId ?? (debtors.length === 0 ? NEW_DEBTOR : ""),
            newDebtorName: "",
            description: "",
            amount: 0,
            dueDate: defaultDate,
            installments: false,
            installmentCount: 2,
          },
    )
  }, [open, receivable, debtors.length, defaultDebtorId, defaultDate, form])

  const isSubmitting = form.formState.isSubmitting
  const debtorId = useWatch({ control: form.control, name: "debtorId" })
  const amount = useWatch({ control: form.control, name: "amount" })
  const installments = useWatch({ control: form.control, name: "installments" })
  const count = useWatch({ control: form.control, name: "installmentCount" })

  async function submit(values: ReceivableFormValues) {
    try {
      await onSubmit(values, receivable)
      onOpenChange(false)
    } catch {
      // o chamador mostra o toast de erro; mantém o formulário aberto
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={cn("gap-0 p-0", isMobile ? "max-h-[92dvh] rounded-t-2xl" : "w-full sm:max-w-md")}
      >
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle className="text-lg">{editing ? "Editar valor a receber" : "Novo valor a receber"}</SheetTitle>
          <SheetDescription>Só entra nas receitas quando você marcar como recebido.</SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
              <FormField
                control={form.control}
                name="debtorId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Quem te deve <span className="text-expense" aria-hidden>*</span>
                    </FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="h-10 w-full">
                          <SelectValue placeholder="Escolher devedor" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {debtors.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                          </SelectItem>
                        ))}
                        {!editing && <SelectItem value={NEW_DEBTOR}>+ Novo devedor</SelectItem>}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {debtorId === NEW_DEBTOR && (
                <FormField
                  control={form.control}
                  name="newDebtorName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Nome do devedor <span className="text-expense" aria-hidden>*</span>
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Ex.: João" autoComplete="off" className="h-10" autoFocus {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Descrição <span className="text-expense" aria-hidden>*</span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="Ex.: Empréstimo, serviço prestado…" autoComplete="off" className="h-10" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>
                        {installments ? "Valor da parcela" : "Valor"} <span className="text-expense" aria-hidden>*</span>
                      </FormLabel>
                      <FormControl>
                        <MoneyInput
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          ref={field.ref}
                          aria-invalid={!!fieldState.error}
                          disabled={receivable?.isReceived}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dueDate"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel>{installments ? "1ª parcela vence em" : "Vencimento"}</FormLabel>
                      <FormControl>
                        <DateField value={field.value} onChange={field.onChange} ref={field.ref} invalid={!!fieldState.error} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {!editing && (
                <>
                  <FormField
                    control={form.control}
                    name="installments"
                    render={({ field }) => (
                      <FormItem className="flex-row items-center justify-between gap-3 rounded-[10px] border px-3.5 py-3">
                        <div className="space-y-0.5">
                          <FormLabel>Parcelado</FormLabel>
                          <FormDescription>Gera um valor a receber por mês, com a parcela no nome</FormDescription>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                  {installments && (
                    <FormField
                      control={form.control}
                      name="installmentCount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Número de parcelas</FormLabel>
                          <FormControl>
                            <Input
                              inputMode="numeric"
                              className="num h-10 max-w-[140px]"
                              value={field.value ? String(field.value) : ""}
                              onChange={(e) => field.onChange(Number(e.target.value.replace(/\D/g, "").slice(0, 2)) || 0)}
                              onBlur={field.onBlur}
                              ref={field.ref}
                            />
                          </FormControl>
                          <FormDescription>
                            {count >= 2 && amount > 0
                              ? `${count}x de ${formatBRL(amount)} · total ${formatBRL(amount * count)}`
                              : "De 2 a 60 parcelas"}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </>
              )}
              {receivable?.isReceived && (
                <p className="text-xs text-muted-foreground">Já recebido: desmarque o recebimento para alterar o valor.</p>
              )}
            </div>

            <SheetFooter className="flex-row justify-end gap-2 border-t px-5 py-3">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                {editing ? "Salvar alterações" : "Salvar"}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
