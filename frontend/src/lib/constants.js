export const ROLE_LABELS = {
  org_admin: "Org Admin",
  viewer: "Viewer",
  auditor: "Auditor",
  expense_manager: "Expense Manager",
  income_manager: "Income Manager",
  accounts_manager: "Accounts Manager",
  cost_center_admin: "Cost Center Admin",
};

export const ROLE_COLORS = {
  org_admin: "text-[#10B981]",
  viewer: "text-[#94A3B8]",
  auditor: "text-[#A855F7]",
  expense_manager: "text-[#F59E0B]",
  income_manager: "text-[#06B6D4]",
  accounts_manager: "text-[#3B82F6]",
  cost_center_admin: "text-[#14B8A6]",
};

export const PAYMENT_METHODS = [
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "credit_card", label: "Credit Card" },
  { value: "ach", label: "ACH" },
  { value: "wire", label: "Wire" },
  { value: "cash", label: "Cash" },
];

export const ROLES = [
  { value: "org_admin", label: "Org Admin" },
  { value: "cost_center_admin", label: "Cost Center Admin" },
  { value: "accounts_manager", label: "Accounts Manager" },
  { value: "expense_manager", label: "Expense Manager" },
  { value: "income_manager", label: "Income Manager" },
  { value: "auditor", label: "Auditor" },
  { value: "viewer", label: "Viewer" },
];

export const CHART_COLORS = [
  "#10B981", "#14B8A6", "#06B6D4", "#A855F7",
  "#F59E0B", "#F97316", "#EF4444", "#EC4899",
  "#3B82F6", "#8B5CF6", "#64748B", "#22D3EE",
];
