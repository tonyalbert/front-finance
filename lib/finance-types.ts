export type ApiIncome = {
  id: string
  source: string
  amount: unknown
  date: string
  tagId: string | null
  fixedIncomeCompetence?: string | null
}

export type ApiExpense = {
  id: string
  item: string
  amount: unknown
  date: string
  isPaid: boolean
  tagId: string | null
  creditorId: string | null
  installmentGroupId?: string | null
  installmentNumber?: number | null
  installmentTotal?: number | null
  fixedExpenseCompetence?: string | null
}

export type ApiTag = {
  id: string
  name: string
  type: "INCOME" | "EXPENSE"
}

export type ApiCreditor = {
  id: string
  name: string
  phone: string | null
  email: string | null
  totalAmount: number
  paidAmount: number
  unpaidAmount: number
  isPaidOff: boolean
  expenseCount: number
}

export type ApiCreditorDetails = {
  id: string
  name: string
  phone: string | null
  email: string | null
  expenses: ApiExpense[]
}

export type ApiFixedExpense = {
  id: string
  name: string
  amount: string
  dayOfMonth: number
  startDate: string
  endDate: string | null
  isActive: boolean
  tagId: string | null
  creditorId: string | null
  tag: { id: string; name: string; type: string } | null
  creditor: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
}

export type ApiFixedIncomeAdjustment = {
  id: string
  amount: string
  /** Competência "YYYY-MM" a partir da qual o valor vale. */
  effectiveFrom: string
}

export type ApiFixedIncome = {
  id: string
  name: string
  /** Valor desde o início; reajustes em `adjustments`. */
  amount: string
  dayOfMonth: number
  startDate: string
  endDate: string | null
  isActive: boolean
  tagId: string | null
  tag: { id: string; name: string; type: string } | null
  adjustments: ApiFixedIncomeAdjustment[]
  createdAt: string
  updatedAt: string
}

export type MonthCardData = {
  key: string
  label: string
  quarter: 1 | 2 | 3 | 4
  year: number
  income: number
  expense: number
  dotColor: string
  isCurrentMonth?: boolean
}

export type ApiSavingsMovement = {
  id: string
  type: "DEPOSIT" | "WITHDRAW"
  amount: string
  date: string
  createdAt: string
}

export type SavingsGoalStatus = "completed" | "on_track" | "behind" | "overdue"

/** Calculado no back (mês corrente em APP_TIMEZONE). Valores em reais. */
export type ApiGoalProgress = {
  saved: number
  remaining: number
  /** Parcelas de empréstimo ainda não pagas (a caminho da meta). */
  pendingRepayment: number
  percent: number
  monthsLeft: number
  /** Primeiro mês de aporte ("YYYY-MM") quando ainda não chegou; null = plano em andamento. */
  startsAt: string | null
  monthlySuggested: number
  savedThisMonth: number
  leftThisMonth: number
  plannedMonthly: number
  status: SavingsGoalStatus
}

/** Empréstimo da própria meta: parcelas são despesas parceladas (installmentGroupId). */
export type ApiSavingsLoan = {
  id: string
  goalId: string
  principal: string
  /** % ao mês */
  monthlyRate: string
  installments: number
  installmentAmount: string
  firstDueDate: string
  installmentGroupId: string
  createdAt: string
  paidCount: number
  remainingCount: number
  paidAmount: number
  pendingAmount: number
  nextInstallment: { expenseId: string; number: number | null; date: string; amount: number } | null
}

export type ApiSavingsGoal = {
  id: string
  name: string
  targetAmount: string
  targetDate: string
  initialAmount: string
  isEmergencyFund: boolean
  startMonth: string | null
  movements: ApiSavingsMovement[]
  loans: ApiSavingsLoan[]
  progress: ApiGoalProgress
  createdAt: string
  updatedAt: string
}

export type ApiReceivableTotals = {
  total: number
  received: number
  pending: number
  pendingCount: number
  /** Pendentes com vencimento já passado. */
  overdue: number
  overdueCount: number
  count: number
}

/** Quem te deve dinheiro (espelho de credor). */
export type ApiDebtor = {
  id: string
  name: string
  phone: string | null
  email: string | null
  totals: ApiReceivableTotals
}

/** Valor a receber. Só vira receita (incomeId) quando marcado como recebido. */
export type ApiReceivable = {
  id: string
  description: string
  amount: string
  dueDate: string
  isReceived: boolean
  receivedAt: string | null
  debtorId: string
  debtor: { id: string; name: string }
  incomeId: string | null
  installmentGroupId: string | null
  installmentNumber: number | null
  installmentTotal: number | null
}

export type CardTransactionKind = "PURCHASE" | "FEE" | "REFUND" | "ADJUSTMENT"

/** Lançamento de uma fatura importada. Negativo = estorno. */
export type ApiCardTransaction = {
  id: string
  date: string
  description: string
  amount: string
  kind: CardTransactionKind
  installmentNumber: number | null
  installmentTotal: number | null
  tagId: string | null
}

/** Fatura importada: continua sendo UMA despesa (expenseId); os lançamentos detalham por categoria. */
export type ApiCardStatement = {
  id: string
  issuer: string
  dueDate: string
  total: string
  expenseId: string
  createdExpense: boolean
  transactions: ApiCardTransaction[]
}

export type StatementPreviewItem = {
  date: string
  description: string
  merchantKey: string
  amount: number
  kind: Exclude<CardTransactionKind, "ADJUSTMENT">
  installmentNumber: number | null
  installmentTotal: number | null
  /** Categoria sugerida (regra aprendida ou palavra-chave). */
  category: string
  learned: boolean
}

export type StatementPreview = {
  issuer: string
  dueDate: string
  total: number
  itemsTotal: number
  /** total − soma dos lançamentos (saldo anterior, juros…). 0 = bate. */
  difference: number
  alreadyImportedId: string | null
  /** Despesas do mês que parecem ser esta fatura (ordenadas pela mais próxima do total). */
  candidates: { id: string; item: string; amount: number; date: string; isPaid: boolean }[]
  categories: string[]
  items: StatementPreviewItem[]
}
