import { counterpartyLabel } from "./case-counterparties.mjs";
import type { CounterpartyValue } from "./platform-types";

export type FinancialCase = {
  id: string;
  type: string;
  counterparty: CounterpartyValue;
  fees: string;
  paid: string;
};

export type FinancialPayment = { caseId: string; amount: number };

export const amountValue = (value: string) => Number(value.replace(/[^\d]/g, "")) || 0;

export const hasDocumentedOpenStatus = (status: string) =>
  !["Cerrado", "Estado sin especificar", "Sin estado documentado", "Seguimiento de expediente", "Seguimiento judicial", "Seguimiento ejecutivo", "Seguimiento de costas"].includes(status) &&
  !status.startsWith("Etapa registrada:");

const copFormatter = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
export const formatCOP = (value: number) => copFormatter.format(value);

export function formatCaseAmount(value: string, fallback: string) {
  const amount = value.trim();
  return /^\d+$/.test(amount) ? formatCOP(Number(amount)) : amount || fallback;
}

export function outstandingFeeBalance(fees: string, paid: string) {
  return /\d/.test(fees) ? Math.max(0, amountValue(fees) - amountValue(paid)) : null;
}

export function summarizeCaseFinance<T extends FinancialCase>(
  cases: T[],
  payments: FinancialPayment[],
  key: "type" | "counterparty",
) {
  const paymentsByCase = new Map<string, number>();
  for (const payment of payments) {
    paymentsByCase.set(payment.caseId, (paymentsByCase.get(payment.caseId) ?? 0) + 1);
  }

  const groups = new Map<string, { name: string; count: number; fees: number; paid: number; balance: number | null; paymentCount: number }>();
  for (const item of cases) {
    const name = key === "type" ? item.type.trim() || "Sin tipo" : counterpartyLabel(item.counterparty) || "Sin contraparte";
    const group = groups.get(name) ?? { name, count: 0, fees: 0, paid: 0, balance: null, paymentCount: 0 };
    const balance = outstandingFeeBalance(item.fees, item.paid);
    group.count += 1;
    group.fees += amountValue(item.fees);
    group.paid += amountValue(item.paid);
    if (balance !== null) group.balance = (group.balance ?? 0) + balance;
    group.paymentCount += paymentsByCase.get(item.id) ?? 0;
    groups.set(name, group);
  }

  return [...groups.values()]
    .map((group) => ({ ...group, averagePaid: group.paid / group.count }))
    .sort((a, b) => b.paid - a.paid || b.count - a.count || a.name.localeCompare(b.name, "es"));
}
