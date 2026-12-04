import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CalendarClock,
  CarFront,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  CircleDollarSign,
  CircleCheck,
  CircleX,
  CreditCard,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  House,
  LayoutDashboard,
  Moon,
  PawPrint,
  Pencil,
  Plane,
  Plus,
  Receipt,
  ReceiptText,
  Search,
  ShoppingBag,
  ShoppingCart,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  TrendingUp,
  Trash2,
  Utensils,
  Wallet,
  Wifi,
  Zap,
  RefreshCw,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FormEvent, InputHTMLAttributes, ReactNode } from "react";

const DistributionChart = lazy(() => import("./DistributionChart"));
const InvestmentAllocationChart = lazy(() => import("./InvestmentAllocationChart"));

type Category = {
  id: number;
  name: string;
  normal_percentage: number;
  extra_percentage: number;
  active: boolean;
};

type MonthlyBudget = {
  category: string;
  normal_percentage: number;
  extra_percentage: number;
  normal_amount: number;
  extra_amount: number;
  total_budget: number;
};

type MonthlyPlan = {
  id: number;
  month: string;
  normal_income: number;
  extra_income: number;
  budgets: MonthlyBudget[];
};

type Expense = {
  id: number;
  description: string;
  amount: number;
  paid: boolean;
  payment_method: "pix" | "credit_card";
  category_id: number;
  category: string;
  month: string;
  date: string;
  created_at: string;
  recurrence_type: "none" | "recurring" | "installment";
  repeat_every_months: number | null;
  installments_total: number | null;
  installment_number: number | null;
};

type Movement = {
  id: number;
  type: "deposit" | "withdrawal";
  amount: number;
  description: string | null;
  purchase_goal_id: number | null;
  purchase_goal: string | null;
  created_at: string;
};

type Goal = {
  id: number;
  name: string;
  balance_account_id: number;
  target_amount: number;
  priority: number;
  image_url: string | null;
  current_amount: number;
  active: boolean;
};

type Fund = {
  id: number;
  name: string;
  balance: number;
  movements: Movement[];
  goals: Goal[];
};

type InvestmentType = "acoes" | "caixa" | "stock" | "btc";

type Investment = {
  id: number;
  ticker: string;
  type: InvestmentType;
  quantity: number;
  quote_value: number;
  ideal_percentage: number;
  logo_url: string | null;
};

const investmentTypeLabels: Record<InvestmentType, string> = {
  acoes: "Ações",
  caixa: "Caixa",
  stock: "Stock",
  btc: "BTC",
};

type ApiResponse<T> = { data: T; message?: string };
type RecurringIncome = { normal_income: number };

const apiBase = import.meta.env.VITE_API_URL ?? "/api";
const categoryColors = ["#2563eb", "#8b5cf6", "#10b981", "#f59e0b", "#ec4899"];
const today = new Date();

function expenseIconFor(expense: Pick<Expense, "description" | "category">): LucideIcon {
  const text = `${expense.description} ${expense.category}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (/\b(uber|taxi|gasolina|combustivel|onibus|metro|estacionamento|transporte|carro)\b/.test(text)) return CarFront;
  if (/\b(internet|wifi|wi-fi|telefone|celular)\b/.test(text)) return Wifi;
  if (/\b(energia|eletricidade|luz|agua|gas|conta|aluguel|condominio|casa|moradia)\b/.test(text)) return House;
  if (/\b(farmacia|medico|consulta|saude|dentista|hospital|exame)\b/.test(text)) return HeartPulse;
  if (/\b(escola|faculdade|curso|material escolar|mensalidade escolar)\b/.test(text)) return GraduationCap;
  if (/\b(mercado|supermercado|feira|hortifruti|mercearia)\b/.test(text)) return ShoppingCart;
  if (/\b(restaurante|almoco|jantar|lanche|cafe|padaria|comida|delivery)\b/.test(text)) return Utensils;
  if (/\b(roupa|sapato|vestuario|loja|compra)\b/.test(text)) return ShoppingBag;
  if (/\b(pet|animal|veterinario|racao)\b/.test(text)) return PawPrint;
  if (/\b(viagem|hotel|passagem|aeroporto|ferias)\b/.test(text)) return Plane;
  if (/\b(academia|esporte|treino|fitness)\b/.test(text)) return Dumbbell;
  if (/\b(cinema|streaming|netflix|spotify|show|ingresso|assinatura)\b/.test(text)) return Clapperboard;
  if (/\b(investimento|investimentos|aplicacao|reserva)\b/.test(text)) return Zap;

  if (/estilo de vida/.test(text)) return ShoppingBag;
  if (/investimento/.test(text)) return Zap;
  if (/essenciais/.test(text)) return Receipt;

  return ReceiptText;
}

function moveMonth(
  current: { year: number; month: number },
  offset: number,
): { year: number; month: number } {
  const totalMonths = current.year * 12 + current.month - 1 + offset;

  return {
    year: Math.floor(totalMonths / 12),
    month: (totalMonths % 12) + 1,
  };
}

class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResponse<T>> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers,
  });
  const result = (await response.json().catch(() => null)) as
    | ApiResponse<T> & { errors?: Record<string, string[]> }
    | null;

  if (!response.ok) {
    const validationMessage = result?.errors
      ? Object.values(result.errors).flat().join(" ")
      : undefined;
    throw new ApiError(
      validationMessage ??
        result?.message ??
        `A API respondeu com o erro ${response.status}.`,
      response.status,
    );
  }

  if (!result || !("data" in result)) {
    throw new Error("A API retornou uma resposta inválida.");
  }

  return result;
}

const currency = (value: number) =>
  Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

function App() {
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("financeiro-theme") === "dark",
  );
  const [selectedMonth, setSelectedMonth] = useState({
    year: today.getFullYear(),
    month: today.getMonth() + 1,
  });
  const [activePage, setActivePage] = useState("Visão geral");
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [recurringNormalIncome, setRecurringNormalIncome] = useState(0);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [investmentsLoading, setInvestmentsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<{
    message: string;
    resolve: (confirmed: boolean) => void;
  } | null>(null);

  function requestConfirmation(message: string): Promise<boolean> {
    return new Promise((resolve) => setConfirmation({ message, resolve }));
  }

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("financeiro-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  const month = `${selectedMonth.year}-${String(selectedMonth.month).padStart(2, "0")}-01`;
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(selectedMonth.year, selectedMonth.month - 1, 1));

  function changeMonth(offset: number) {
    setSelectedMonth((current) => moveMonth(current, offset));
    setLoading(true);
    setError("");
    setNotice("");
    setPlan(null);
    setExpenses([]);
  }

  async function loadFunds() {
    const result = await apiRequest<Fund[]>("/funds");
    setFunds(result.data);
  }

  useEffect(() => {
    let active = true;

    apiRequest<Category[]>("/categories")
      .then((result) => {
        if (active) setCategories(result.data);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      });

    apiRequest<Fund[]>("/funds")
      .then((result) => {
        if (active) setFunds(result.data);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      });

    apiRequest<RecurringIncome>("/recurring-income")
      .then((result) => {
        if (active) setRecurringNormalIncome(Number(result.data.normal_income));
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      });

    apiRequest<Investment[]>("/investments")
      .then((result) => {
        if (active) setInvestments(result.data);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      })
      .finally(() => {
        if (active) setInvestmentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    apiRequest<MonthlyPlan>("/monthly-plans/ensure", {
        method: "POST",
        body: JSON.stringify({ month }),
      })
      .then((result) => {
        if (active) setPlan(result.data);
        return apiRequest<Expense[]>(`/expenses?month=${month}`).then(
          (expensesResult) => [result.data, expensesResult.data] as const,
        );
      })
      .then(([loadedPlan, loadedExpenses]) => {
        if (!active) return;
        setPlan(loadedPlan);
        setExpenses(loadedExpenses);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month]);

  const totalIncome = plan
    ? Number(plan.normal_income) + Number(plan.extra_income)
    : 0;
  const totalExpenses = expenses.reduce(
    (total, expense) => total + Number(expense.amount),
    0,
  );
  const totalFunds = funds.reduce((total, fund) => total + fund.balance, 0);
  const budgets = useMemo(
    () =>
      (plan?.budgets ?? []).map((budget) => ({
        ...budget,
        normal_percentage: Number(budget.normal_percentage),
        extra_percentage: Number(budget.extra_percentage),
        normal_amount: Number(budget.normal_amount),
        extra_amount: Number(budget.extra_amount),
        total_budget: Number(budget.total_budget),
        color: categoryColors[
          Math.max(0, categories.findIndex((category) => category.name === budget.category)) %
            categoryColors.length
        ],
        spent: expenses
          .filter((expense) => expense.category === budget.category)
          .reduce((total, expense) => total + Number(expense.amount), 0),
      })),
    [categories, expenses, plan],
  );

  async function handleUpdatePlan(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!plan) return false;

    setError("");
    setNotice("");
    const values = new FormData(event.currentTarget);

    try {
      const result = await apiRequest<MonthlyPlan>(`/monthly-plans/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          normal_income: Number(values.get("normal_income")),
          extra_income: Number(values.get("extra_income")),
        }),
      });
      setPlan(result.data);
      setNotice("Planejamento mensal atualizado.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o planejamento.");
      return false;
    }
  }

  async function handleSaveRecurringIncome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const values = new FormData(event.currentTarget);

    try {
      const result = await apiRequest<RecurringIncome>("/recurring-income", {
        method: "PUT",
        body: JSON.stringify({
          normal_income: Number(values.get("normal_income")),
        }),
      });
      setRecurringNormalIncome(Number(result.data.normal_income));

      if (month > `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`) {
        const updatedPlan = await apiRequest<MonthlyPlan | null>(`/monthly-plans/${month}`);
        setPlan(updatedPlan.data);
      }

      setNotice("Renda normal recorrente atualizada. Os planejamentos futuros também foram ajustados.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a renda recorrente.");
    }
  }

  async function handleSaveExpense(
    event: FormEvent<HTMLFormElement>,
    editingExpense: Expense | null,
  ) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const values = new FormData(form);

    try {
      const result = await apiRequest<Expense>(
        editingExpense ? `/expenses/${editingExpense.id}` : "/expenses",
        {
          method: editingExpense ? "PATCH" : "POST",
          body: JSON.stringify({
            ...(!editingExpense ? { month } : {}),
            category_id: Number(values.get("category_id")),
            description: values.get("description"),
            amount: Number(values.get("amount")),
            payment_method: values.get("payment_method"),
            recurrence_type: values.get("recurrence_type"),
            repeat_every_months: Number(values.get("repeat_every_months") ?? 1),
            installments_total: values.get("installments_total")
              ? Number(values.get("installments_total"))
              : null,
          }),
        },
      );
      if (editingExpense) {
        const expensesResult = await apiRequest<Expense[]>(`/expenses?month=${month}`);
        setExpenses(expensesResult.data);
      } else {
        setExpenses((current) => [result.data, ...current]);
      }
      if (!editingExpense) form.reset();
      setNotice(editingExpense ? "Despesa atualizada." : "Despesa cadastrada.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a despesa.");
      return false;
    }
  }

  async function handleDeleteExpense(expense: Expense) {
    setError("");
    setNotice("");

    try {
      await apiRequest<null>(`/expenses/${expense.id}`, { method: "DELETE" });
      setExpenses((current) => current.filter((item) => item.id !== expense.id));
      setNotice("Despesa removida.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível remover a despesa.");
    }
  }

  async function handleSaveInvestment(
    event: FormEvent<HTMLFormElement>,
    editingInvestment: Investment | null,
  ): Promise<boolean> {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const values = new FormData(form);
    const logo = values.get("logo");

    if (logo instanceof File && logo.size === 0) {
      values.delete("logo");
    }

    if (editingInvestment) {
      values.append("_method", "PATCH");
    }

    try {
      const result = await apiRequest<Investment>(
        editingInvestment ? `/investments/${editingInvestment.id}` : "/investments",
        {
          method: "POST",
          body: values,
        },
      );
      setInvestments((current) =>
        editingInvestment
          ? current.map((investment) =>
              investment.id === result.data.id ? result.data : investment,
            )
          : [...current, result.data].sort((first, second) =>
              first.ticker.localeCompare(second.ticker),
            ),
      );
      if (!editingInvestment) form.reset();
      setNotice(editingInvestment ? "Ativo atualizado." : "Ativo cadastrado.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar o ativo.");
      return false;
    }
  }

  async function handleDeleteInvestment(investment: Investment) {
    if (!(await requestConfirmation(`Deseja excluir o ativo "${investment.ticker}"?`))) return;

    setError("");
    setNotice("");

    try {
      await apiRequest<null>(`/investments/${investment.id}`, { method: "DELETE" });
      setInvestments((current) =>
        current.filter((item) => item.id !== investment.id),
      );
      setNotice("Ativo excluído.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível excluir o ativo.");
    }
  }

  async function handleToggleExpensePaid(expense: Expense, paid: boolean) {
    setError("");
    setNotice("");

    try {
      const result = await apiRequest<Expense>(`/expenses/${expense.id}/paid`, {
        method: "PATCH",
        body: JSON.stringify({ paid }),
      });
      setExpenses((current) =>
        current.map((item) => item.id === result.data.id ? result.data : item),
      );
      setNotice(paid ? "Despesa marcada como paga." : "Despesa marcada como não paga.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o pagamento da despesa.");
    }
  }

  async function handleMovement(
    event: FormEvent<HTMLFormElement>,
    fund: Fund,
  ) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const values = new FormData(form);

    try {
      await apiRequest<Movement>(`/funds/${fund.id}/movements`, {
        method: "POST",
        body: JSON.stringify({
          type: values.get("type"),
          amount: Number(values.get("amount")),
        }),
      });
      await loadFunds();
      form.reset();
      setNotice("Movimentação registrada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível registrar a movimentação.");
    }
  }

  async function handleCreateGoal(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const values = new FormData(form);
    const image = values.get("image");
    if (image instanceof File && image.size === 0) {
      values.delete("image");
    }

    try {
      await apiRequest<Goal>("/goals", {
        method: "POST",
        body: values,
      });
      await loadFunds();
      form.reset();
      setNotice("Meta criada.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível criar a meta.");
      return false;
    }
  }

  async function handleUpdateGoal(
    event: FormEvent<HTMLFormElement>,
    goal: Goal,
  ): Promise<boolean> {
    event.preventDefault();
    setError("");
    setNotice("");
    const values = new FormData(event.currentTarget);
    const image = values.get("image");
    if (image instanceof File && image.size === 0) {
      values.delete("image");
    }

    try {
      await apiRequest<Goal>(`/goals/${goal.id}`, {
        method: "PATCH",
        body: values,
      });
      await loadFunds();
      setNotice("Meta atualizada.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a meta.");
      return false;
    }
  }

  async function handleChangeGoalPriority(goal: Goal, priority: number) {
    setError("");
    setNotice("");

    try {
      await apiRequest<Goal>(`/goals/${goal.id}`, {
        method: "PATCH",
        body: JSON.stringify({ priority }),
      });
      await loadFunds();
      setNotice("Prioridade da meta atualizada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a prioridade.");
    }
  }

  async function handleCompleteGoal(goal: Goal) {
    if (!(await requestConfirmation(`Concluir "${goal.name}" e descontar ${currency(goal.current_amount)} do saldo?`))) return;

    setError("");
    setNotice("");

    try {
      await apiRequest<null>(`/goals/${goal.id}/complete`, { method: "POST" });
      await loadFunds();
      setNotice("Meta concluída e valor descontado do saldo.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir a meta.");
    }
  }

  async function handleDeleteGoal(goal: Goal) {
    if (!(await requestConfirmation(`Deseja excluir a meta "${goal.name}"?`))) return;

    setError("");
    setNotice("");

    try {
      await apiRequest<null>(`/goals/${goal.id}`, { method: "DELETE" });
      await loadFunds();
      setNotice("Meta excluída.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível excluir a meta.");
    }
  }

  async function handleSaveDistribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const values = new FormData(event.currentTarget);
    const activeCategories = categories.filter((category) => category.active);

    try {
      const result = await apiRequest<Category[]>("/categories/distribution", {
        method: "PUT",
        body: JSON.stringify({
          categories: activeCategories.map((category) => ({
            id: category.id,
            normal_percentage: Number(values.get(`normal-${category.id}`)),
            extra_percentage: Number(values.get(`extra-${category.id}`)),
          })),
        }),
      });
      setCategories(result.data);
      const updatedPlan = await apiRequest<MonthlyPlan | null>(`/monthly-plans/${month}`);
      setPlan(updatedPlan.data);
      setNotice(
        "Distribuição atualizada. Os planejamentos do mês atual e dos meses futuros foram recalculados.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar as categorias.");
    }
  }

  const navItems = [
    { name: "Visão geral", icon: LayoutDashboard },
    { name: "Despesas", icon: ReceiptText },
    { name: "Fundos e metas", icon: Wallet },
    { name: "Configurações", icon: Settings },
    { name: "Investimentos", icon: ChartPie },
    { name: "Estratégia", icon: Target },
  ];

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white px-5 py-6 lg:flex">
        <div className="mb-10 flex items-center gap-3 px-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white">
            <CircleDollarSign size={25} />
          </div>
          <div>
            <h1 className="text-lg font-bold">Financeiro</h1>
            <p className="text-xs text-slate-500">Sua vida em equilíbrio</p>
          </div>
        </div>
        <nav className="space-y-1">
          {navItems.map(({ name, icon: Icon }) => (
            <button
              key={name}
              type="button"
              onClick={() => setActivePage(name)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${
                activePage === name
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Icon size={19} />
              {name}
            </button>
          ))}
        </nav>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex min-h-[76px] flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-5 py-3 backdrop-blur sm:px-8">
          <div>
            <p className="text-xs text-slate-500">Planejamento financeiro</p>
            <h2 className="text-lg font-bold">{activePage}</h2>
          </div>
          <nav className="flex gap-1 overflow-x-auto lg:hidden">
            {navItems.map(({ name, icon: Icon }) => (
              <button
                key={name}
                type="button"
                aria-label={name}
                title={name}
                onClick={() => setActivePage(name)}
                className={`rounded-xl p-2 ${
                  activePage === name ? "bg-blue-50 text-blue-700" : "text-slate-500"
                }`}
              >
                <Icon size={20} />
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1">
            <CalendarDays size={17} className="ml-2 text-slate-400" />
            <button
              type="button"
              aria-label="Mês anterior"
              onClick={() => changeMonth(-1)}
              className="rounded-lg p-2 hover:bg-slate-100"
            >
              <ChevronLeft size={17} />
            </button>
            <span className="min-w-28 text-center text-sm font-semibold capitalize">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Próximo mês"
              onClick={() => changeMonth(1)}
              className="rounded-lg p-2 hover:bg-slate-100"
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <button
            type="button"
            aria-label={darkMode ? "Ativar modo claro" : "Ativar modo escuro"}
            aria-pressed={darkMode}
            title={darkMode ? "Ativar modo claro" : "Ativar modo escuro"}
            onClick={() => setDarkMode((current) => !current)}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            {darkMode ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </header>

        <main className="mx-auto max-w-[1500px] space-y-6 p-5 sm:p-8">
          {confirmation ? (
            <PopupDialog
              tone="confirm"
              title="Confirmar ação"
              message={confirmation.message}
              onDismiss={() => {
                confirmation.resolve(false);
                setConfirmation(null);
              }}
              onConfirm={() => {
                confirmation.resolve(true);
                setConfirmation(null);
              }}
            />
          ) : error ? (
            <PopupDialog
              tone="error"
              title="Não foi possível concluir"
              message={error}
              onDismiss={() => setError("")}
            />
          ) : notice ? (
            <PopupDialog
              tone="success"
              title="Sucesso"
              message={notice}
              onDismiss={() => setNotice("")}
            />
          ) : null}

          {activePage === "Visão geral" && (
            <Dashboard
              monthLabel={monthLabel}
              loading={loading}
              plan={plan}
              expenses={expenses}
              budgets={budgets}
              funds={funds}
              totalIncome={totalIncome}
              totalExpenses={totalExpenses}
              totalFunds={totalFunds}
              onUpdatePlan={handleUpdatePlan}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "Despesas" && (
            <ExpensesPage
              key={month}
              monthLabel={monthLabel}
              loading={loading}
              plan={plan}
              expenses={expenses}
              categories={categories}
              onSave={handleSaveExpense}
              onDelete={handleDeleteExpense}
              onTogglePaid={handleToggleExpensePaid}
            />
          )}

          {activePage === "Fundos e metas" && (
            <FundsPage
              funds={funds}
              onMovement={handleMovement}
              onCreateGoal={handleCreateGoal}
              onUpdateGoal={handleUpdateGoal}
              onChangeGoalPriority={handleChangeGoalPriority}
              onCompleteGoal={handleCompleteGoal}
              onDeleteGoal={handleDeleteGoal}
            />
          )}

          {activePage === "Configurações" && (
            <SettingsPage
              categories={categories}
              recurringNormalIncome={recurringNormalIncome}
              onSave={handleSaveDistribution}
              onSaveRecurringIncome={handleSaveRecurringIncome}
            />
          )}

          {activePage === "Investimentos" && (
            <InvestmentsPage
              investments={investments}
              loading={investmentsLoading}
              onSave={handleSaveInvestment}
              onDelete={handleDeleteInvestment}
            />
          )}

          {activePage === "Estratégia" && <InvestmentStrategyPage />}
        </main>
      </div>
    </div>
  );
}

function InvestmentsPage({
  investments,
  loading,
  onSave,
  onDelete,
}: {
  investments: Investment[];
  loading: boolean;
  onSave: (
    event: FormEvent<HTMLFormElement>,
    editingInvestment: Investment | null,
  ) => Promise<boolean>;
  onDelete: (investment: Investment) => void;
}) {
  const [editingInvestment, setEditingInvestment] = useState<Investment | null>(null);
  const [isInvestmentFormOpen, setIsInvestmentFormOpen] = useState(false);
  const [isSavingInvestment, setIsSavingInvestment] = useState(false);
  const [investmentTypeFilter, setInvestmentTypeFilter] = useState<InvestmentType | "all">("all");
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  const [simulationAmount, setSimulationAmount] = useState("");

  const allocation = useMemo(() => {
    const classValues = new Map<InvestmentType, number>();
    const idealPercentages: Record<InvestmentType, number> = {
      acoes: 30,
      stock: 40,
      caixa: 20,
      btc: 10,
    };
    const allocationTypes: InvestmentType[] = ["acoes", "stock", "caixa", "btc"];
    const allocationLabels: Record<InvestmentType, string> = {
      acoes: "Ações",
      stock: "Stocks",
      caixa: "Caixa",
      btc: "Cripto",
    };
    let totalValue = 0;

    for (const investment of investments) {
      const value = Number(investment.quantity) * Number(investment.quote_value);
      totalValue += value;
      classValues.set(
        investment.type,
        (classValues.get(investment.type) ?? 0) + value,
      );
    }

    const colors: Record<InvestmentType, string> = {
      acoes: "#2563eb",
      caixa: "#10b981",
      stock: "#8b5cf6",
      btc: "#f59e0b",
    };
    const classes = allocationTypes.map((type) => {
      const value = classValues.get(type) ?? 0;
      const percentage = totalValue > 0 ? (value / totalValue) * 100 : 0;
      const differencePercentage = percentage - idealPercentages[type];
      const differenceValue = value - (totalValue * idealPercentages[type]) / 100;

      return {
        type,
        name: allocationLabels[type],
        value,
        percentage,
        idealPercentage: idealPercentages[type],
        differencePercentage,
        differenceValue,
        color: colors[type],
      };
    });

    return { totalValue, classes };
  }, [investments]);

  const filteredInvestments = useMemo(
    () => investmentTypeFilter === "all"
      ? investments
      : investments.filter((investment) => investment.type === investmentTypeFilter),
    [investmentTypeFilter, investments],
  );
  const filteredTotals = useMemo(() => {
    const quantity = filteredInvestments.reduce(
      (total, investment) => total + Number(investment.quantity),
      0,
    );
    const quoteValue = filteredInvestments.reduce(
      (total, investment) => total + Number(investment.quote_value),
      0,
    );
    const totalValue = filteredInvestments.reduce(
      (total, investment) => total + Number(investment.quantity) * Number(investment.quote_value),
      0,
    );
    const idealPercentage = filteredInvestments.reduce(
      (total, investment) => total + Number(investment.ideal_percentage),
      0,
    );

    return {
      quantity,
      quoteValue,
      totalValue,
      idealPercentage,
      currentPercentage: allocation.totalValue > 0
        ? (totalValue / allocation.totalValue) * 100
        : 0,
    };
  }, [allocation.totalValue, filteredInvestments]);
  const simulation = useMemo(() => {
    const amount = Number(simulationAmount);
    const amountInCents = Number.isFinite(amount) && amount > 0
      ? Math.round(amount * 100)
      : 0;
    const belowIdealInvestments = investments.flatMap((investment) => {
      const value = Number(investment.quantity) * Number(investment.quote_value);
      const idealPercentage = Number(investment.ideal_percentage);
      const currentPercentage = allocation.totalValue > 0
        ? (value / allocation.totalValue) * 100
        : 0;
      const deficit = allocation.totalValue > 0
        ? Math.max(0, (allocation.totalValue * idealPercentage) / 100 - value)
        : Math.max(0, idealPercentage);

      return currentPercentage < idealPercentage && deficit > 0
        ? [{ investment, currentPercentage, deficit }]
        : [];
    });
    const totalDeficit = belowIdealInvestments.reduce((total, item) => {
      return total + (allocation.totalValue > 0
        ? Math.round(item.deficit * 100)
        : Number(item.investment.ideal_percentage));
    }, 0);
    const totalDeficitInCents = allocation.totalValue > 0
      ? belowIdealInvestments.reduce((total, item) => total + Math.round(item.deficit * 100), 0)
      : amountInCents;
    const allocatedInCents = Math.min(amountInCents, totalDeficitInCents);
    const weightedAllocations = belowIdealInvestments.map((item) => {
      const weight = allocation.totalValue > 0
        ? Math.round(item.deficit * 100)
        : Number(item.investment.ideal_percentage);
      const exactAmount = totalDeficit > 0 ? allocatedInCents * (weight / totalDeficit) : 0;

      return {
        ...item,
        weight,
        exactAmount,
        amountInCents: allocation.totalValue > 0 && allocatedInCents === totalDeficitInCents
          ? Math.round(item.deficit * 100)
          : Math.floor(exactAmount),
      };
    });
    let remainingCents = allocatedInCents - weightedAllocations.reduce(
      (total, item) => total + item.amountInCents,
      0,
    );
    const remainderOrder = [...weightedAllocations].sort(
      (left, right) => (right.exactAmount - Math.floor(right.exactAmount))
        - (left.exactAmount - Math.floor(left.exactAmount)),
    );
    for (const item of remainderOrder) {
      if (remainingCents <= 0) break;
      const capacityInCents = allocation.totalValue > 0
        ? Math.round(item.deficit * 100)
        : allocatedInCents;
      if (item.amountInCents < capacityInCents) {
        item.amountInCents += 1;
        remainingCents -= 1;
      }
    }
    const allocations = weightedAllocations
      .map(({ weight: _weight, exactAmount: _exactAmount, amountInCents, ...item }) => {
        const allocatedBudget = amountInCents / 100;
        const quoteValue = Number(item.investment.quote_value);
        const quantityStep = item.investment.type === "btc" || item.investment.type === "stock"
          ? 0.1
          : 1;
        const quantity = quoteValue > 0
          ? Math.floor((allocatedBudget / quoteValue) / quantityStep + 1e-8) * quantityStep
          : 0;

        return {
          ...item,
          quantity,
          amount: quantity * quoteValue,
        };
      })
      .filter((item) => item.quantity > 0);
    const actualAllocatedAmount = allocations.reduce(
      (total, item) => total + item.amount,
      0,
    );

    return {
      amount: amountInCents / 100,
      allocations,
      belowIdealCount: belowIdealInvestments.length,
      allocatedAmount: actualAllocatedAmount,
      unallocatedAmount: Math.max(0, amountInCents / 100 - actualAllocatedAmount),
    };
  }, [allocation.totalValue, investments, simulationAmount]);

  function closeInvestmentForm() {
    setIsInvestmentFormOpen(false);
    setEditingInvestment(null);
  }

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <PageIntro
          title="Investimentos"
          subtitle="Acompanhe seus ativos e a distribuição da carteira."
        />
        <button
          type="button"
          onClick={() => {
            setEditingInvestment(null);
            setIsInvestmentFormOpen(true);
          }}
          className="self-start rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:self-auto"
        >
          <Plus size={16} className="mr-1 inline" />
          Cadastrar ativo
        </button>
      </div>

      <Card title="Alocação por classe" subtitle="Distribuição atual comparada com a alocação ideal padrão">
        {loading ? (
          <EmptyState message="Carregando investimentos..." />
        ) : allocation.totalValue <= 0 ? (
          <EmptyState message="Cadastre ativos com quantidade e valor de cota para visualizar a alocação." />
        ) : (
          <div className="grid items-center gap-5 md:grid-cols-2">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-slate-100" />}>
              <InvestmentAllocationChart data={allocation.classes} />
            </Suspense>
            <div className="space-y-4">
              {allocation.classes.map((item) => (
                <div key={item.type} className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-sm font-medium">{item.name}</span>
                    </div>
                    <p className="text-sm font-semibold">{item.percentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</p>
                  </div>
                  <div
                    role="img"
                    aria-label={`${item.name}: ${item.percentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% atual; ideal ${item.idealPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`}
                    className="relative h-2 overflow-hidden rounded-full bg-slate-100"
                  >
                    <span
                      className={`absolute inset-y-0 left-0 rounded-full ${
                        item.differencePercentage < 0
                          ? "bg-red-500"
                          : item.differencePercentage > 0
                            ? "bg-blue-600"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
                    />
                    <span
                      className="absolute inset-y-0 w-0.5 bg-slate-900"
                      style={{ left: `${item.idealPercentage}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span>{currency(item.value)}</span>
                    <span>Ideal {item.idealPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</span>
                  </div>
                  <div className="text-right">
                    <p className="mt-1 text-xs text-slate-500">
                      <span className={`${
                      item.differencePercentage < 0
                        ? "font-bold text-red-600"
                        : item.differencePercentage > 0
                          ? "font-medium text-blue-600"
                          : "font-medium text-slate-500"
                      }`}>
                      {
                        item.differencePercentage > 0
                          ? `${item.differencePercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} p.p. acima`
                          : item.differencePercentage < 0
                            ? `${Math.abs(item.differencePercentage).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} p.p. abaixo`
                            : "no percentual ideal"
                      }
                      </span>
                    </p>
                    <p className={`text-xs font-medium ${
                      item.differenceValue > 0
                        ? "font-medium text-blue-600"
                        : item.differenceValue < 0
                          ? "font-bold text-red-600"
                          : "font-medium text-slate-500"
                    }`}>
                      {item.differenceValue > 0
                        ? `${currency(item.differenceValue)} acima do ideal`
                        : item.differenceValue < 0
                          ? `${currency(Math.abs(item.differenceValue))} abaixo do ideal`
                          : "Valor no ideal"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card title="Ativos cadastrados" subtitle={`${filteredInvestments.length} de ${investments.length} ativo(s)`}>
        {loading ? <EmptyState message="Carregando ativos..." /> : investments.length === 0 ? (
          <EmptyState message="Nenhum ativo cadastrado." />
        ) : (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label className="flex max-w-xs items-center gap-3 text-sm font-medium text-slate-700">
                Filtrar por tipo
                <select
                  value={investmentTypeFilter}
                  onChange={(event) => setInvestmentTypeFilter(event.target.value as InvestmentType | "all")}
                  className={inputClass}
                >
                  <option value="all">Todos os tipos</option>
                  {(Object.entries(investmentTypeLabels) as [InvestmentType, string][]).map(
                    ([type, label]) => <option key={type} value={type}>{label}</option>,
                  )}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  setSimulationAmount("");
                  setIsSimulationOpen(true);
                }}
                className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <CircleDollarSign size={16} className="mr-1 inline" />
                Simular aporte
              </button>
            </div>
            {filteredInvestments.length === 0 ? (
              <EmptyState message="Nenhum ativo encontrado para este tipo." />
            ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-3 pl-3">Ativo</th>
                  <th className="pb-3">Tipo</th>
                  <th className="pb-3 text-right">Quantidade</th>
                  <th className="pb-3 text-right">Valor da cota</th>
                  <th className="pb-3 text-right">Valor total</th>
                  <th className="pb-3 text-right">% ideal</th>
                  <th className="pb-3 text-right">% da carteira</th>
                  <th className="pb-3 text-right">Diferença</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvestments.map((investment) => {
                  const currentPercentage = allocation.totalValue > 0
                    ? (Number(investment.quantity) * Number(investment.quote_value) / allocation.totalValue) * 100
                    : 0;
                  const difference = currentPercentage - Number(investment.ideal_percentage);

                  return (
                  <tr key={investment.id} className="transition-colors">
                    <td className="py-3 pl-3">
                      <div className="flex items-center gap-3 font-semibold">
                        {investment.logo_url ? (
                          <img
                            src={investment.logo_url}
                            alt={`Logo de ${investment.ticker}`}
                            className="size-9 rounded-full border border-slate-200 object-contain p-1"
                          />
                        ) : (
                          <span className="flex size-9 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                            <ChartPie size={17} aria-hidden="true" />
                          </span>
                        )}
                        {investment.ticker}
                      </div>
                    </td>
                    <td className="py-3 text-slate-600">{investmentTypeLabels[investment.type]}</td>
                    <td className="py-3 text-right text-slate-600">
                      {Number(investment.quantity).toLocaleString("pt-BR", { maximumFractionDigits: 8 })}
                    </td>
                    <td className="py-3 text-right text-slate-600">{currency(Number(investment.quote_value))}</td>
                    <td className="py-3 text-right font-semibold">
                      {currency(Number(investment.quantity) * Number(investment.quote_value))}
                    </td>
                    <td className="py-3 text-right text-slate-600">
                      {Number(investment.ideal_percentage).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
                    </td>
                    <td className="py-3 text-right text-slate-600">
                      {currentPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
                    </td>
                    <td className={`py-3 text-right ${
                      difference < 0
                        ? "font-bold text-red-600"
                        : difference > 0
                          ? "font-medium text-blue-600"
                          : "font-medium text-slate-500"
                    }`}>
                      {difference > 0 ? "+" : ""}
                      {difference.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} p.p.
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInvestment(investment);
                          setIsInvestmentFormOpen(true);
                        }}
                        aria-label={`Editar ${investment.ticker}`}
                        className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(investment)}
                        aria-label={`Excluir ${investment.ticker}`}
                        className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                <tr>
                  <td className="py-3 pl-3">{filteredInvestments.length} ativo(s)</td>
                  <td className="py-3 text-slate-600">Soma</td>
                  <td className="py-3 text-right">
                    {filteredTotals.quantity.toLocaleString("pt-BR", { maximumFractionDigits: 8 })}
                  </td>
                  <td className="py-3 text-right">{currency(filteredTotals.quoteValue)}</td>
                  <td className="py-3 text-right">{currency(filteredTotals.totalValue)}</td>
                  <td className="py-3 text-right">
                    <span className="block">
                      {filteredTotals.idealPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% ideal
                    </span>
                    <span className="block text-xs font-medium text-slate-500">
                      {filteredTotals.currentPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% atual
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    {filteredTotals.currentPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
                  </td>
                  <td className={`py-3 text-right ${
                    filteredTotals.currentPercentage - filteredTotals.idealPercentage < 0
                      ? "font-bold text-red-600"
                      : filteredTotals.currentPercentage - filteredTotals.idealPercentage > 0
                        ? "font-medium text-blue-600"
                        : "font-medium text-slate-500"
                  }`}>
                    {filteredTotals.currentPercentage - filteredTotals.idealPercentage > 0 ? "+" : ""}
                    {(filteredTotals.currentPercentage - filteredTotals.idealPercentage)
                      .toLocaleString("pt-BR", { maximumFractionDigits: 2 })} p.p.
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
            )}
          </>
        )}
      </Card>

      {isInvestmentFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (!isSavingInvestment && event.target === event.currentTarget) closeInvestmentForm();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="investment-form-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="investment-form-title" className="font-bold">
                  {editingInvestment ? "Editar ativo" : "Cadastrar ativo"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Os valores cadastrados são usados apenas para visualizar a carteira.
                </p>
              </div>
              <button
                type="button"
                onClick={closeInvestmentForm}
                disabled={isSavingInvestment}
                aria-label="Fechar formulário do ativo"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <form
              key={editingInvestment?.id ?? "new-investment"}
              onSubmit={async (event) => {
                event.preventDefault();
                if (isSavingInvestment) return;
                setIsSavingInvestment(true);
                try {
                  if (await onSave(event, editingInvestment)) closeInvestmentForm();
                } finally {
                  setIsSavingInvestment(false);
                }
              }}
              encType="multipart/form-data"
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Ticket
                <input
                  name="ticker"
                  type="text"
                  maxLength={20}
                  required
                  defaultValue={editingInvestment?.ticker}
                  className={inputClass}
                  placeholder="Ex.: PETR4"
                  disabled={isSavingInvestment}
                  autoFocus
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Tipo
                <select
                  name="type"
                  required
                  defaultValue={editingInvestment?.type ?? "acoes"}
                  className={inputClass}
                  disabled={isSavingInvestment}
                >
                  {(Object.entries(investmentTypeLabels) as [InvestmentType, string][]).map(
                    ([type, label]) => <option key={type} value={type}>{label}</option>,
                  )}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Quantidade
                <input
                  name="quantity"
                  type="number"
                  min="0"
                  step="0.00000001"
                  required
                  defaultValue={editingInvestment?.quantity}
                  className={inputClass}
                  disabled={isSavingInvestment}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Valor da cota (R$)
                <input
                  name="quote_value"
                  type="number"
                  min="0"
                  step="0.0001"
                  required
                  defaultValue={editingInvestment?.quote_value}
                  className={inputClass}
                  disabled={isSavingInvestment}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                % ideal
                <input
                  name="ideal_percentage"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  required
                  defaultValue={editingInvestment?.ideal_percentage}
                  className={inputClass}
                  disabled={isSavingInvestment}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Logo (opcional)
                <input
                  name="logo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className={inputClass}
                  disabled={isSavingInvestment}
                />
              </label>
              {editingInvestment?.logo_url && (
                <div className="flex items-center gap-3 text-sm text-slate-500 sm:col-span-2 xl:col-span-3">
                  <img
                    src={editingInvestment.logo_url}
                    alt={`Logo de ${editingInvestment.ticker}`}
                    className="size-10 rounded-full border border-slate-200 object-contain p-1"
                  />
                  Selecione uma nova imagem para substituir o logo atual.
                </div>
              )}
              <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-3">
                <button
                  disabled={isSavingInvestment}
                  className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSavingInvestment ? (
                    <RefreshCw size={16} className="mr-1 inline animate-spin" aria-hidden="true" />
                  ) : editingInvestment ? (
                    <Pencil size={16} className="mr-1 inline" />
                  ) : (
                    <Plus size={16} className="mr-1 inline" />
                  )}
                  {isSavingInvestment ? "Salvando..." : editingInvestment ? "Salvar edição" : "Adicionar ativo"}
                </button>
                <button
                  type="button"
                  onClick={closeInvestmentForm}
                  disabled={isSavingInvestment}
                  className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  Fechar
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {isSimulationOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsSimulationOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="investment-simulation-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="investment-simulation-title" className="text-lg font-bold">
                  Simular aporte
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  O valor será distribuído proporcionalmente entre os ativos abaixo do ideal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSimulationOpen(false)}
                aria-label="Fechar simulação"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <label className="mt-5 grid gap-1.5 text-sm font-medium text-slate-700">
              Valor do aporte (R$)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={simulationAmount}
                onChange={(event) => setSimulationAmount(event.target.value)}
                className={inputClass}
                placeholder="Ex.: 1000,00"
                autoFocus
              />
            </label>
            <p className="mt-2 text-xs text-slate-500">
              A simulação considera todos os ativos da carteira e não altera os valores cadastrados.
            </p>

            {simulation.amount > 0 && (
              <div className="mt-5 space-y-3">
                {simulation.allocations.length > 0 ? (
                  <>
                    <h3 className="text-sm font-semibold text-slate-800">Distribuição sugerida</h3>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {simulation.allocations.map(({ investment, amount, currentPercentage, quantity }) => (
                        <div key={investment.id} className="flex items-center justify-between gap-4 p-3">
                          <div>
                            <p className="text-sm font-semibold">{investment.ticker}</p>
                            <p className="text-xs text-slate-500">
                              {investmentTypeLabels[investment.type]} · atual{" "}
                              {currentPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% · ideal{" "}
                              {Number(investment.ideal_percentage).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
                            </p>
                            <p className="mt-1 text-xs text-slate-600">
                              Comprar {quantity.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} un. ×{" "}
                              lote de {investment.type === "btc" || investment.type === "stock" ? "0,1" : "1"} ·{" "}
                              {currency(Number(investment.quote_value))} cada
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-bold text-slate-900">{currency(amount)}</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1 border-t border-slate-200 pt-3 text-sm">
                      <p className="flex justify-between gap-4">
                        <span className="text-slate-600">Alocado</span>
                        <span className="font-semibold">{currency(simulation.allocatedAmount)}</span>
                      </p>
                      {simulation.unallocatedAmount > 0 && (
                        <p className="flex justify-between gap-4">
                          <span className="text-slate-600">Valor restante sem alocação</span>
                          <span className="font-semibold">{currency(simulation.unallocatedAmount)}</span>
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                    {simulation.belowIdealCount > 0
                      ? "O valor do aporte não é suficiente para comprar uma unidade mínima dos ativos abaixo do ideal."
                      : "Não há ativos abaixo do ideal para receber este aporte."}
                  </p>
                )}
              </div>
            )}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setIsSimulationOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function InvestmentStrategyPage() {
  const strategyItems = [
    "Crescimento de patrimônio",
    "Longo prazo",
    "Simples e consistente",
    "Sem giro desnecessário",
  ];
  const allocations = [
    { name: "Ações BR", percentage: "30%", icon: ChartPie, color: "blue" },
    { name: "Stocks", percentage: "40%", icon: TrendingUp, color: "violet" },
    { name: "Caixa", percentage: "20%", icon: ShieldCheck, color: "emerald" },
    { name: "Cripto", percentage: "10%", icon: CircleDollarSign, color: "amber" },
  ];
  const allocationColors = {
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    violet: "bg-violet-50 text-violet-700 ring-violet-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
  };

  return (
    <>
      <PageIntro
        title="Estratégia de investimentos"
        subtitle="Um guia simples para manter consistência e acompanhar as decisões da carteira."
      />

      <div className="grid gap-6 xl:grid-cols-5">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Target size={22} />
            </span>
            <div>
              <h3 className="font-bold">Objetivo</h3>
              <p className="text-sm text-slate-500">A direção da carteira</p>
            </div>
          </div>
          <ul className="mt-5 space-y-3">
            {strategyItems.map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm text-slate-700">
                <CircleCheck size={17} className="shrink-0 text-blue-600" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-3">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <ChartPie size={22} />
            </span>
            <div>
              <h3 className="font-bold">Alocação da carteira</h3>
              <p className="text-sm text-slate-500">Distribuição alvo por classe</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {allocations.map(({ name, percentage, icon: Icon, color }) => (
              <div key={name} className="rounded-xl border border-slate-200 bg-white p-3">
                <span className={`mb-3 flex size-9 items-center justify-center rounded-lg ring-1 ${allocationColors[color as keyof typeof allocationColors]}`}>
                  <Icon size={18} />
                </span>
                <p className="text-xs font-medium text-slate-500">{name}</p>
                <p className="mt-0.5 text-xl font-bold text-slate-900">{percentage}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Card title="Quantidade de ativos" subtitle="Diversificação sugerida para cada classe">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { title: "Ações", icon: ChartPie, amount: "6 a 8 ações", detail: "3% a 5% cada", tone: "blue" },
            { title: "Stocks", icon: TrendingUp, amount: "6 a 8 stocks", detail: "4% a 8% cada", tone: "violet" },
            { title: "Cripto", icon: CircleDollarSign, amount: "Máx. 10–12%", detail: "BTC + ETH", tone: "amber" },
            { title: "Caixa", icon: ShieldCheck, amount: "2 produtos", detail: "D+0 / D+1", tone: "emerald" },
          ].map(({ title, icon: Icon, amount, detail, tone }) => (
            <div key={title} className="flex items-start gap-3 rounded-xl border border-slate-100 p-4">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                tone === "blue" ? "bg-blue-50 text-blue-700"
                  : tone === "violet" ? "bg-violet-50 text-violet-700"
                    : tone === "amber" ? "bg-amber-50 text-amber-700"
                      : "bg-emerald-50 text-emerald-700"
              }`}>
                <Icon size={19} />
              </span>
              <div>
                <h4 className="text-sm font-semibold">{title}</h4>
                <p className="mt-1 text-sm text-slate-700">{amount}</p>
                <p className="text-xs text-slate-500">{detail}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Quando comprar" subtitle="Critérios para novos aportes">
          <ul className="space-y-3">
            {[
              "Quando está abaixo do peso",
              "Quando entrou na carteira recomendada",
              "Quando o mercado caiu",
              "Usando aporte",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm text-slate-700">
                <CircleCheck size={17} className="shrink-0 text-emerald-600" />
                {item}
              </li>
            ))}
          </ul>
          <div className="mt-5 rounded-xl bg-red-50 p-4">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-red-700">
              <CircleX size={17} />
              Evite comprar
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>Só porque “subiu”</li>
              <li>Só porque “indicaram”</li>
              <li>Se virar posição &lt; 2%</li>
            </ul>
          </div>
        </Card>

        <Card title="Quando vender" subtitle="Reavalie a posição quando">
          <ul className="space-y-3">
            {[
              "A tese quebrou",
              "Há um problema grave",
              "Ocorreu uma mudança estrutural",
              "Está abaixo de 2% e perdeu sentido",
              "Há rebalanceamento estratégico",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm text-slate-700">
                <span className="size-2 shrink-0 rounded-full bg-red-400" />
                {item}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Rebalanceamento" subtitle="Uma rotina para acompanhar a carteira sem excesso de movimentações">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { period: "Mensal", icon: CalendarDays, action: "Só olhar", detail: "Decidir onde aportar" },
            { period: "Trimestral", icon: CalendarClock, action: "Máx. 1 troca", detail: "Ajuste leve" },
            { period: "Anual", icon: RefreshCw, action: "Rebalancear tudo", detail: "Limpar posições pequenas" },
          ].map(({ period, icon: Icon, action, detail }, index) => (
            <div key={period} className="relative rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <span className={`flex size-10 items-center justify-center rounded-xl ${
                  index === 0 ? "bg-blue-50 text-blue-700"
                    : index === 1 ? "bg-violet-50 text-violet-700"
                      : "bg-emerald-50 text-emerald-700"
                }`}>
                  <Icon size={19} />
                </span>
                <div>
                  <h4 className="text-sm font-semibold">{period}</h4>
                  <p className="text-sm text-slate-700">{action}</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{detail}</p>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function Dashboard({
  monthLabel,
  loading,
  plan,
  expenses,
  budgets,
  funds,
  totalIncome,
  totalExpenses,
  totalFunds,
  onUpdatePlan,
  onNavigate,
}: {
  monthLabel: string;
  loading: boolean;
  plan: MonthlyPlan | null;
  expenses: Expense[];
  budgets: (MonthlyBudget & { color: string; spent: number })[];
  funds: Fund[];
  totalIncome: number;
  totalExpenses: number;
  totalFunds: number;
  onUpdatePlan: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onNavigate: (page: string) => void;
}) {
  const [editingPlan, setEditingPlan] = useState(false);
  const [isSavingPlan, setIsSavingPlan] = useState(false);

  return (
    <>
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-sm font-medium text-blue-600">
            SEU PLANEJAMENTO FINANCEIRO
          </p>
          <h1 className="text-2xl font-bold sm:text-3xl">Seu dinheiro, sob controle.</h1>
          <p className="mt-2 text-sm text-slate-500">
            Acompanhe as entradas, despesas e objetivos de {monthLabel}.
          </p>
        </div>
      </section>

      {loading && <p className="text-sm text-slate-500">Carregando dados do mês...</p>}
      {!loading && !plan && (
        <p className="text-sm text-slate-500">
          Não foi possível carregar o planejamento deste mês.
        </p>
      )}

      {plan && (
        <button
          type="button"
          onClick={() => setEditingPlan(true)}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Editar planejamento do mês
        </button>
      )}
      {plan && editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (!isSavingPlan && event.target === event.currentTarget) setEditingPlan(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="monthly-plan-edit-title"
            className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="monthly-plan-edit-title" className="font-bold">
                  Editar planejamento do mês
                </h2>
                <p className="mt-1 text-sm text-slate-500">{monthLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(false)}
                disabled={isSavingPlan}
                aria-label="Fechar edição do planejamento"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <form
              onSubmit={async (event) => {
                if (isSavingPlan) return;
                setIsSavingPlan(true);
                try {
                  if (await onUpdatePlan(event)) setEditingPlan(false);
                } finally {
                  setIsSavingPlan(false);
                }
              }}
              className="grid gap-4 sm:grid-cols-3"
            >
              <Field
                label="Renda normal"
                name="normal_income"
                type="number"
                min="0"
                step="0.01"
                defaultValue={plan.normal_income}
                required
                autoFocus
                disabled={isSavingPlan}
              />
              <Field
                label="Renda extra"
                name="extra_income"
                type="number"
                min="0"
                step="0.01"
                defaultValue={plan.extra_income}
                required
                disabled={isSavingPlan}
              />
              <div className="flex items-end gap-2">
                <button
                  disabled={isSavingPlan}
                  className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSavingPlan && <RefreshCw size={16} className="mr-2 inline animate-spin" aria-hidden="true" />}
                  {isSavingPlan ? "Salvando..." : "Salvar"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPlan(false)}
                  disabled={isSavingPlan}
                  className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  Fechar
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard title="Entradas do mês" value={currency(totalIncome)} detail="Renda normal + extra" icon={ArrowDownRight} color="blue" valueTone="positive" />
        <SummaryCard title="Despesas realizadas" value={currency(totalExpenses)} detail={`${expenses.length} lançamento(s)`} icon={ReceiptText} color="violet" valueTone="negative" />
        <SummaryCard
          title="Despesas no cartão"
          value={currency(expenses
            .filter((expense) => expense.payment_method === "credit_card")
            .reduce((total, expense) => total + Number(expense.amount), 0))}
          detail="Total no cartão de crédito"
          icon={CreditCard}
          color="amber"
        />
        <SummaryCard title="Saldo após despesas" value={currency(totalIncome - totalExpenses)} detail="Entradas menos despesas" icon={ArrowUpRight} color="emerald" />
        <SummaryCard title="Saldo dos fundos" value={currency(totalFunds)} detail="Saldo acumulado" icon={Wallet} color="amber" />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card title="Distribuição da renda" subtitle="Orçamento mensal por categoria">
          {budgets.length === 0 ? (
            <EmptyState message="Crie o planejamento mensal para visualizar a distribuição." />
          ) : (
            <div className="grid items-center gap-3 md:grid-cols-2">
              <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-slate-100" />}>
                <DistributionChart budgets={budgets} />
              </Suspense>
              <div className="space-y-4">
                {budgets.map((budget) => (
                  <div key={budget.category}>
                    <div className="flex justify-between gap-2 text-sm">
                      <span>{budget.category}</span>
                      <strong>{budget.normal_percentage}%</strong>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Normal {currency(Number(budget.normal_amount))} · Extra {currency(Number(budget.extra_amount))}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card title="Orçamento por categoria" subtitle="Gasto real comparado ao valor planejado">
          {budgets.length === 0 ? (
            <EmptyState message="As categorias aparecerão aqui após criar o planejamento." />
          ) : (
            <div className="space-y-5">
              {budgets.map((budget) => {
                const limit = Number(budget.total_budget);
                const remaining = limit - budget.spent;
                const percentage = limit > 0 ? Math.min(100, (budget.spent / limit) * 100) : 0;

                return (
                  <div key={budget.category}>
                    <div className="mb-2 flex justify-between gap-2 text-sm">
                      <span>{budget.category}</span>
                      <span className="text-slate-500">{Math.round(percentage)}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full" style={{ width: `${percentage}%`, backgroundColor: budget.color }} />
                    </div>
                    <div className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>Gasto: {currency(budget.spent)}</span>
                      <span>Limite: {currency(limit)}</span>
                      <span className={remaining < 0 ? "font-semibold text-red-600" : "font-semibold text-emerald-600"}>
                        Restante: {currency(remaining)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card title="Últimas despesas" subtitle="Lançamentos reais deste mês">
          {expenses.length === 0 ? (
            <EmptyState message="Nenhuma despesa lançada neste mês." action="Despesas" onAction={onNavigate} />
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.slice(0, 5).map((expense) => {
                const Icon = expenseIconFor(expense);

                return (
                  <div key={expense.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Icon size={17} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{expense.description}</p>
                        <p className="text-xs text-slate-500">{expense.category}</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-red-600">− {currency(Number(expense.amount))}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card title="Fundos e metas" subtitle="Saldos e objetivos cadastrados">
          <p className="mb-3 text-sm text-slate-600">
            Saldo disponível nos fundos: <strong>{currency(totalFunds)}</strong>
          </p>
          {funds.length === 0 ? (
            <EmptyState message="Nenhum fundo cadastrado." />
          ) : (
            <div className="mb-5 space-y-4">
              {funds.map((fund) => {
                const priorityGoal = fund.goals
                  .filter((goal) => goal.active)
                  .sort((first, second) => first.priority - second.priority)[0];

                if (!priorityGoal) {
                  return (
                    <div key={fund.id} className="rounded-xl border border-slate-200 p-4">
                      <p className="font-semibold">{fund.name}</p>
                      <p className="mt-1 text-sm text-slate-500">Nenhuma meta ativa neste fundo.</p>
                    </div>
                  );
                }

                const progress = Math.min(
                  100,
                  (fund.balance / priorityGoal.target_amount) * 100,
                );

                return (
                  <div key={fund.id} className="flex gap-4 rounded-xl border border-slate-200 p-4">
                    {priorityGoal.image_url ? (
                      <img
                        src={priorityGoal.image_url}
                        alt={`Imagem da meta ${priorityGoal.name}`}
                        className="h-24 w-24 shrink-0 rounded-xl bg-slate-100 object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-center text-sm text-slate-500">
                        Sem foto
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm text-slate-500">{fund.name} · 1ª prioridade</p>
                          <p className="truncate text-base font-semibold">{priorityGoal.name}</p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-emerald-600">
                          {Math.round(progress)}%
                        </span>
                      </div>
                      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <p className="mt-2 text-sm text-slate-500">
                        {currency(fund.balance)} de {currency(priorityGoal.target_amount)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" onClick={() => onNavigate("Fundos e metas")} className="text-sm font-semibold text-blue-700 hover:underline">
            Gerenciar fundos e metas
          </button>
        </Card>
      </section>
    </>
  );
}

function ExpensesPage({
  monthLabel,
  loading,
  plan,
  expenses,
  categories,
  onSave,
  onDelete,
  onTogglePaid,
}: {
  monthLabel: string;
  loading: boolean;
  plan: MonthlyPlan | null;
  expenses: Expense[];
  categories: Category[];
  onSave: (
    event: FormEvent<HTMLFormElement>,
    editingExpense: Expense | null,
  ) => Promise<boolean>;
  onDelete: (expense: Expense) => void;
  onTogglePaid: (expense: Expense, paid: boolean) => Promise<void>;
}) {
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isExpenseFormOpen, setIsExpenseFormOpen] = useState(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState<Expense["recurrence_type"]>("none");
  const [updatingPaidIds, setUpdatingPaidIds] = useState<Set<number>>(() => new Set());
  const [expenseSearch, setExpenseSearch] = useState("");
  const filteredExpenses = useMemo(() => {
    const query = expenseSearch.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const matches = query ? expenses.filter((expense) => {
      const amount = Number(expense.amount);
      const searchableFields = [
        expense.description,
        expense.date,
        new Date(`${expense.date}T12:00:00`).toLocaleDateString("pt-BR"),
        currency(amount),
        amount.toFixed(2),
        amount.toFixed(2).replace(".", ","),
      ];

      return searchableFields.some((field) =>
        field.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(query),
      );
    }) : expenses;

    return [...matches].sort((left, right) => {
      const paymentOrder = {
        credit_card: 0,
        pix: 1,
      };
      const paymentDifference = paymentOrder[left.payment_method] - paymentOrder[right.payment_method];
      if (paymentDifference !== 0) return paymentDifference;

      const categoryDifference = left.category.localeCompare(right.category, "pt-BR", { sensitivity: "base" });
      if (categoryDifference !== 0) return categoryDifference;

      return new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
    });
  }, [expenseSearch, expenses]);
  const availableCategories = plan
    ? categories.filter((category) => plan.budgets.some((budget) => budget.category === category.name))
    : [];
  const colorForCategory = (categoryId: number) => {
    const index = categories.findIndex((category) => category.id === categoryId);
    return categoryColors[Math.max(0, index) % categoryColors.length];
  };

  function startEditing(expense: Expense) {
    setEditingExpense(expense);
    setRecurrenceType(expense.recurrence_type);
    setIsExpenseFormOpen(true);
  }

  function startCreating() {
    setEditingExpense(null);
    setRecurrenceType("none");
    setIsExpenseFormOpen(true);
  }

  function cancelEditing() {
    setEditingExpense(null);
    setRecurrenceType("none");
    setIsExpenseFormOpen(false);
  }

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <PageIntro title="Despesas" subtitle={`Lançamentos de ${monthLabel}`} />
        {plan && (
          <button
            type="button"
            onClick={startCreating}
            className="self-start rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:self-auto"
          >
            <Plus size={16} className="mr-1 inline" />
            Nova despesa
          </button>
        )}
      </div>
      {!plan ? (
        <EmptyState message="Crie o planejamento mensal antes de lançar despesas." />
      ) : null}
      {plan && isExpenseFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (!isSavingExpense && event.target === event.currentTarget) cancelEditing();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-form-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="expense-form-title" className="font-bold">
                  {editingExpense ? "Editar despesa" : "Nova despesa"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingExpense && editingExpense.recurrence_type !== "none"
                    ? "A edição também será aplicada às próximas ocorrências da série."
                    : editingExpense
                      ? "Atualize os dados deste lançamento."
                      : "O lançamento será vinculado ao orçamento da categoria"}
                </p>
              </div>
              <button
                type="button"
                onClick={cancelEditing}
                disabled={isSavingExpense}
                aria-label="Fechar formulário de despesa"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <form
              key={editingExpense?.id ?? "new-expense"}
              onSubmit={async (event) => {
                event.preventDefault();
                if (isSavingExpense) return;
                setIsSavingExpense(true);
                try {
                  if (await onSave(event, editingExpense)) cancelEditing();
                } finally {
                  setIsSavingExpense(false);
                }
              }}
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
            <Field
              label="Descrição"
              name="description"
              required
              maxLength={255}
              defaultValue={editingExpense?.description}
              disabled={isSavingExpense}
              autoFocus
            />
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Categoria
              <select
                name="category_id"
                required
                className={inputClass}
                defaultValue={editingExpense?.category_id ?? availableCategories[0]?.id}
                disabled={isSavingExpense}
              >
                {availableCategories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>
            <Field
              label="Valor"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              required
              defaultValue={editingExpense?.amount}
              disabled={isSavingExpense}
            />
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Tipo de lançamento
              <select
                name="recurrence_type"
                className={inputClass}
                value={recurrenceType}
                disabled={isSavingExpense}
                onChange={(event) => setRecurrenceType(event.target.value as Expense["recurrence_type"])}
              >
                <option value="none">Não recorrente</option>
                <option value="recurring">Recorrente</option>
                <option value="installment">Parcelado</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Forma de pagamento
              <select
                name="payment_method"
                className={inputClass}
                defaultValue={editingExpense?.payment_method ?? "pix"}
                disabled={isSavingExpense}
              >
                <option value="pix">PIX</option>
                <option value="credit_card">Cartão de Crédito</option>
              </select>
            </label>
            {recurrenceType === "recurring" && (
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Frequência
                <select
                  name="repeat_every_months"
                  className={inputClass}
                  defaultValue={editingExpense?.repeat_every_months ?? 1}
                  disabled={isSavingExpense}
                >
                  <option value="1">Mensal</option>
                  <option value="3">A cada três meses</option>
                </select>
              </label>
            )}
            {recurrenceType === "installment" && (
              <Field
                label="Total de parcelas"
                name="installments_total"
                type="number"
                min="2"
                max="120"
                step="1"
                required
                defaultValue={editingExpense?.installments_total ?? 2}
                disabled={isSavingExpense}
              />
            )}
            <div className="flex items-end gap-2">
              <button
                disabled={isSavingExpense}
                className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSavingExpense ? (
                  <RefreshCw size={16} className="mr-1 inline animate-spin" aria-hidden="true" />
                ) : editingExpense ? (
                  <Pencil size={16} className="mr-1 inline" />
                ) : (
                  <Plus size={16} className="mr-1 inline" />
                )}
                {isSavingExpense ? "Salvando..." : editingExpense ? "Salvar" : "Adicionar"}
              </button>
              <button
                type="button"
                onClick={cancelEditing}
                disabled={isSavingExpense}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70"
              >
                Fechar
              </button>
            </div>
            </form>
          </section>
        </div>
      )}

      <Card
        title="Despesas do mês"
        subtitle={
          expenseSearch.trim()
            ? `${filteredExpenses.length} de ${expenses.length} lançamento(s)`
            : `${expenses.length} lançamento(s)`
        }
      >
        <label className="relative mb-4 block">
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={expenseSearch}
            onChange={(event) => setExpenseSearch(event.target.value)}
            placeholder="Pesquisar por descrição, data ou valor"
            aria-label="Pesquisar despesas por descrição, data ou valor"
            className={`${inputClass} pl-10`}
          />
        </label>
        {loading ? <EmptyState message="Carregando despesas..." /> : expenses.length === 0 ? (
          <EmptyState message="Nenhuma despesa cadastrada para este mês." />
        ) : filteredExpenses.length === 0 ? (
          <EmptyState message="Nenhuma despesa encontrada para esta pesquisa." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-3 pl-3">Descrição</th>
                  <th className="pb-3">Categoria</th>
                  <th className="pb-3">Recorrência</th>
                  <th className="pb-3">Parcelado</th>
                  <th className="pb-3">Forma de Pagamento</th>
                  <th className="pb-3">Data</th>
                  <th className="pb-3 text-right">Valor</th>
                  <th className="pb-3 text-center">Pago</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((expense) => {
                  const Icon = expenseIconFor(expense);

                  return (
                    <tr
                      key={expense.id}
                      className="transition-colors"
                      style={{
                        borderLeft: `4px solid ${colorForCategory(expense.category_id)}`,
                        outline: expense.paid ? "1px solid #16a34a" : undefined,
                        outlineOffset: "-1px",
                      }}
                    >
                      <td className="py-3 pl-3">
                        <div className="flex items-center gap-3 font-medium">
                          <span
                            className="flex size-9 shrink-0 items-center justify-center rounded-full"
                            style={{
                              color: colorForCategory(expense.category_id),
                              backgroundColor: `${colorForCategory(expense.category_id)}1a`,
                            }}
                          >
                            <Icon size={17} aria-hidden="true" />
                          </span>
                          <span>{expense.description}</span>
                        </div>
                      </td>
                      <td className="py-3">
                        <span
                          className="rounded-full px-2.5 py-1 text-xs font-semibold"
                          style={{
                            color: colorForCategory(expense.category_id),
                            backgroundColor: `${colorForCategory(expense.category_id)}1a`,
                          }}
                        >
                          {expense.category}
                        </span>
                      </td>
                      <td className="py-3 text-slate-600">
                        {expense.recurrence_type === "recurring"
                          ? expense.repeat_every_months === 3 ? "A cada 3 meses" : "Mensal"
                          : "—"}
                      </td>
                      <td className="py-3 text-slate-600">
                        {expense.recurrence_type === "installment"
                          ? `${expense.installment_number}/${expense.installments_total}`
                          : "—"}
                      </td>
                      <td className="py-3 text-slate-600">
                        {expense.payment_method === "credit_card" ? "Cartão de Crédito" : "PIX"}
                      </td>
                      <td className="py-3 text-slate-500">{new Date(`${expense.date}T12:00:00`).toLocaleDateString("pt-BR")}</td>
                      <td className="py-3 text-right font-semibold">{currency(Number(expense.amount))}</td>
                      <td className="py-3 text-center">
                        <label className={`inline-flex items-center gap-2 text-xs font-semibold ${expense.paid ? "text-green-700" : "text-slate-500"}`}>
                          <input
                            type="checkbox"
                            checked={expense.paid}
                            disabled={updatingPaidIds.has(expense.id)}
                            onChange={(event) => {
                              const paid = event.target.checked;
                              setUpdatingPaidIds((current) => new Set(current).add(expense.id));
                              void onTogglePaid(expense, paid).finally(() => {
                                setUpdatingPaidIds((current) => {
                                  const next = new Set(current);
                                  next.delete(expense.id);
                                  return next;
                                });
                              });
                            }}
                            aria-label={`${expense.paid ? "Marcar como não paga" : "Marcar como paga"}: ${expense.description}`}
                            className="size-4 accent-green-600"
                          />
                          Paga
                        </label>
                      </td>
                      <td className="py-3 text-right">
                        <button type="button" onClick={() => startEditing(expense)} aria-label={`Editar ${expense.description}`} className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600">
                          <Pencil size={16} />
                        </button>
                        <button type="button" onClick={() => onDelete(expense)} aria-label={`Excluir ${expense.description}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function FundsPage({
  funds,
  onMovement,
  onCreateGoal,
  onUpdateGoal,
  onChangeGoalPriority,
  onCompleteGoal,
  onDeleteGoal,
}: {
  funds: Fund[];
  onMovement: (event: FormEvent<HTMLFormElement>, fund: Fund) => void;
  onCreateGoal: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onUpdateGoal: (event: FormEvent<HTMLFormElement>, goal: Goal) => Promise<boolean>;
  onChangeGoalPriority: (goal: Goal, priority: number) => void;
  onCompleteGoal: (goal: Goal) => void;
  onDeleteGoal: (goal: Goal) => void;
}) {
  const [goalFundId, setGoalFundId] = useState<number | null>(null);
  const [editingGoalId, setEditingGoalId] = useState<number | null>(null);
  const [isGoalFormOpen, setIsGoalFormOpen] = useState(false);
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const selectedGoalFund = funds.find((fund) => fund.id === goalFundId) ?? funds[0];
  const editingGoal = funds.flatMap((fund) => fund.goals).find((goal) => goal.id === editingGoalId);
  const editingGoalFund = funds.find((fund) => fund.goals.some((goal) => goal.id === editingGoalId));
  const activeGoals = funds.flatMap((fund) => fund.goals.filter((goal) => goal.active));

  function closeGoalForm() {
    setIsGoalFormOpen(false);
    setEditingGoalId(null);
  }

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <PageIntro title="Fundos e metas" subtitle="Organize saldos, depósitos e objetivos de compra." />
        {funds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setEditingGoalId(null);
              setIsGoalFormOpen(true);
            }}
            className="self-start rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:self-auto"
          >
            <Plus size={16} className="mr-1 inline" />
            Nova meta
          </button>
        )}
      </div>
      {funds.length === 0 && <EmptyState message="Crie um fundo antes de cadastrar uma meta." />}

      {funds.length > 0 && (
        <section className="grid gap-5 xl:grid-cols-2">
          {funds.map((fund) => (
            <Card key={fund.id} title={fund.name}>
              <div className="mb-5">
                <p className="text-sm font-medium text-slate-500">Saldo atual</p>
                <p className="mt-1 text-3xl font-bold text-emerald-600">{currency(fund.balance)}</p>
              </div>
              <form onSubmit={(event) => onMovement(event, fund)} className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                  Tipo
                  <select name="type" className={inputClass}>
                    <option value="deposit">Depósito</option>
                    <option value="withdrawal">Resgate</option>
                  </select>
                </label>
                <Field label="Valor" name="amount" type="number" min="0.01" step="0.01" required />
                <button className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:col-span-2">Registrar movimentação</button>
              </form>

              {fund.goals.length > 0 && (
                <div className="mt-6 space-y-3">
                  <h4 className="text-sm font-bold">Metas</h4>
                  {fund.goals.map((goal) => {
                    const progress = goal.target_amount > 0
                      ? Math.min(100, (fund.balance / goal.target_amount) * 100)
                      : 0;
                    return (
                      <div key={goal.id} className="rounded-xl border border-slate-100 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            {goal.image_url && (
                              <img
                                src={goal.image_url}
                                alt={`Imagem da meta ${goal.name}`}
                                className="h-24 w-24 shrink-0 rounded-xl bg-slate-100 object-contain p-1"
                              />
                            )}
                            <div>
                              <p className="font-semibold">{goal.name} {!goal.active && <span className="text-xs font-normal text-slate-400">(arquivada)</span>}</p>
                              <p className="text-xs text-slate-500">{currency(fund.balance)} de {currency(goal.target_amount)}</p>
                              <label className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                                Prioridade
                                <select
                                  aria-label={`Prioridade de ${goal.name}`}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                                  value={goal.priority}
                                  onChange={(event) => onChangeGoalPriority(goal, Number(event.target.value))}
                                >
                                  {fund.goals.map((_, index) => (
                                    <option key={index + 1} value={index + 1}>{index + 1}ª</option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGoalId(goal.id);
                                setIsGoalFormOpen(true);
                              }}
                              aria-label={`Editar meta ${goal.name}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                            >
                              <Pencil size={14} />
                              Editar
                            </button>
                            <button type="button" onClick={() => onDeleteGoal(goal)} className="text-xs font-semibold text-red-600 hover:underline">
                              Excluir
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                        </div>
                        <p className="mt-1 text-right text-xs font-semibold text-emerald-600">
                          {Math.round(progress)}% do objetivo
                        </p>
                        {goal.active && progress >= 100 && (
                          <button
                            type="button"
                            onClick={() => onCompleteGoal(goal)}
                            className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                          >
                            Concluir Meta
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

            </Card>
          ))}
        </section>
      )}
      {isGoalFormOpen && (editingGoalId === null || editingGoal) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (!isSavingGoal && event.target === event.currentTarget) closeGoalForm();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="goal-form-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="goal-form-title" className="font-bold">
                  {editingGoal ? "Editar meta" : "Criar meta"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingGoal
                    ? "Atualize os dados da meta. A nova imagem é opcional."
                    : "Cada meta acompanha depósitos e resgates próprios."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeGoalForm}
                disabled={isSavingGoal}
                aria-label="Fechar formulário da meta"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <form
              key={editingGoal?.id ?? "new-goal"}
              onSubmit={async (event) => {
                event.preventDefault();
                if (isSavingGoal) return;
                setIsSavingGoal(true);
                try {
                  const saved = editingGoal
                    ? await onUpdateGoal(event, editingGoal)
                    : await onCreateGoal(event);
                  if (saved) closeGoalForm();
                } finally {
                  setIsSavingGoal(false);
                }
              }}
              encType="multipart/form-data"
              className="grid gap-4 sm:grid-cols-2"
            >
              <Field
                label="Nome da meta"
                name="name"
                defaultValue={editingGoal?.name}
                required
                maxLength={255}
                disabled={isSavingGoal}
                autoFocus
              />
              {!editingGoal && (
                <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                  Fundo
                  <select
                    name="balance_account_id"
                    required
                    className={inputClass}
                    value={selectedGoalFund?.id ?? ""}
                    onChange={(event) => setGoalFundId(Number(event.target.value))}
                    disabled={isSavingGoal}
                  >
                    {funds.map((fund) => (
                      <option key={fund.id} value={fund.id}>{fund.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <Field
                label="Valor desejado"
                name="target_amount"
                type="number"
                min="0.01"
                step="0.01"
                defaultValue={editingGoal?.target_amount}
                required
                disabled={isSavingGoal}
              />
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Prioridade no fundo
                <select
                  key={editingGoal
                    ? `${editingGoalFund?.id ?? "no-fund"}-${editingGoalFund?.goals.length ?? 0}`
                    : `${selectedGoalFund?.id ?? "no-fund"}-${selectedGoalFund?.goals.length ?? 0}`}
                  name="priority"
                  required
                  className={inputClass}
                  defaultValue={editingGoal?.priority ?? (selectedGoalFund ? selectedGoalFund.goals.length + 1 : "")}
                  disabled={isSavingGoal}
                >
                  {(editingGoalFund?.goals ?? selectedGoalFund?.goals ?? []).map((_, index) => (
                    <option key={index + 1} value={index + 1}>{index + 1}ª prioridade</option>
                  ))}
                  {!editingGoal && (
                    <option value={(selectedGoalFund?.goals.length ?? 0) + 1}>
                      {(selectedGoalFund?.goals.length ?? 0) + 1}ª prioridade
                    </option>
                  )}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                {editingGoal ? "Nova imagem (opcional)" : "Imagem da meta"}
                <input
                  name="image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className={inputClass}
                  disabled={isSavingGoal}
                />
                {!editingGoal && (
                  <span className="text-xs font-normal text-slate-500">
                    JPEG, PNG, WebP ou GIF; até 5 MB.
                  </span>
                )}
              </label>
              <div className="flex items-end gap-2 sm:col-span-2">
                <button
                  disabled={isSavingGoal}
                  className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSavingGoal ? (
                    <RefreshCw size={16} className="mr-1 inline animate-spin" aria-hidden="true" />
                  ) : editingGoal ? (
                    <Pencil size={16} className="mr-1 inline" />
                  ) : (
                    <Plus size={16} className="mr-1 inline" />
                  )}
                  {isSavingGoal ? "Salvando..." : editingGoal ? "Salvar alterações" : "Criar meta"}
                </button>
                <button
                  type="button"
                  onClick={closeGoalForm}
                  disabled={isSavingGoal}
                  className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  Fechar
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      <p className="text-sm text-slate-500">{activeGoals.length} meta(s) ativa(s).</p>
    </>
  );
}

function SettingsPage({
  categories,
  recurringNormalIncome,
  onSave,
  onSaveRecurringIncome,
}: {
  categories: Category[];
  recurringNormalIncome: number;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onSaveRecurringIncome: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const activeCategories = categories.filter((category) => category.active);

  return (
    <>
      <PageIntro title="Configurações" subtitle="Defina como as entradas mensais serão distribuídas." />
      <Card
        title="Renda normal recorrente"
        subtitle="Este valor será sugerido ao criar um planejamento e atualizado nos meses futuros já planejados."
      >
        <form onSubmit={onSaveRecurringIncome} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Field
            key={recurringNormalIncome}
            label="Valor mensal padrão"
            name="normal_income"
            type="number"
            min="0"
            step="0.01"
            defaultValue={recurringNormalIncome}
            required
          />
          <button className="self-end rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700">
            Salvar renda recorrente
          </button>
        </form>
      </Card>
      <Card title="Distribuição por categoria" subtitle="A soma de cada coluna deve ser exatamente 100%.">
        {activeCategories.length === 0 ? <EmptyState message="Nenhuma categoria ativa foi cadastrada." /> : (
          <form onSubmit={onSave}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr><th className="pb-3">Categoria</th><th className="pb-3">Renda normal (%)</th><th className="pb-3">Renda extra (%)</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeCategories.map((category) => (
                    <tr key={category.id}>
                      <td className="py-3 font-medium">{category.name}</td>
                      <td className="py-3"><input className={inputClass} name={`normal-${category.id}`} type="number" min="0" max="100" step="0.01" defaultValue={category.normal_percentage} required /></td>
                      <td className="py-3"><input className={inputClass} name={`extra-${category.id}`} type="number" min="0" max="100" step="0.01" defaultValue={category.extra_percentage} required /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="mt-5 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700">Salvar distribuição</button>
          </form>
        )}
      </Card>
    </>
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function Field({
  label,
  name,
  type = "text",
  ...props
}: {
  label: string;
  name: string;
  type?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700">
      {label}
      <input name={name} type={type} className={inputClass} {...props} />
    </label>
  );
}

function PageIntro({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <section>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
    </section>
  );
}

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h3 className="font-bold">{title}</h3>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function SummaryCard({
  title,
  value,
  detail,
  icon: Icon,
  color,
  valueTone,
}: {
  title: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  color: "blue" | "violet" | "emerald" | "amber";
  valueTone?: "positive" | "negative";
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    violet: "bg-violet-50 text-violet-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className={`mt-3 text-2xl font-bold ${valueTone === "positive" ? "text-emerald-600" : valueTone === "negative" ? "text-red-600" : ""}`}>{value}</p>
        </div>
        <div className={`rounded-xl p-3 ${colors[color]}`}><Icon size={21} /></div>
      </div>
      <p className="mt-4 text-xs text-slate-400">{detail}</p>
    </div>
  );
}

function EmptyState({
  message,
  action,
  onAction,
}: {
  message: string;
  action?: string;
  onAction?: (page: string) => void;
}) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
      {message}
      {action && onAction && (
        <button type="button" onClick={() => onAction(action)} className="ml-1 font-semibold text-blue-700 hover:underline">
          Abrir {action.toLowerCase()}
        </button>
      )}
    </div>
  );
}

function PopupDialog({
  tone,
  title,
  message,
  onDismiss,
  onConfirm,
}: {
  tone: "error" | "success" | "confirm";
  title: string;
  message: string;
  onDismiss: () => void;
  onConfirm?: () => void;
}) {
  const Icon = tone === "success" ? CircleCheck : tone === "error" ? CircleX : ShieldCheck;
  const iconColor = tone === "success"
    ? "bg-emerald-100 text-emerald-600"
    : tone === "error"
      ? "bg-red-100 text-red-600"
      : "bg-blue-100 text-blue-600";

  return (
    <div className="popup-overlay fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="popup-dialog-title"
        aria-describedby="popup-dialog-message"
        className="popup-dialog w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl dark:bg-slate-800"
      >
        <div
          className={`mx-auto mb-4 flex size-20 items-center justify-center rounded-full ${iconColor} ${
            tone === "confirm" ? "" : "popup-feedback-icon"
          }`}
        >
          <Icon size={44} aria-hidden="true" />
        </div>
        <h2 id="popup-dialog-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        <p id="popup-dialog-message" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          {message}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {tone === "confirm" && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={tone === "confirm" ? onConfirm : onDismiss}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {tone === "confirm" ? "Confirmar" : "OK"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default App;
