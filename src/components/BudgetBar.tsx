interface BudgetBarProps {
  icon: string;
  name: string;
  spent: number;
  budget: number;
  color: string;
}

export function BudgetBar({ icon, name, spent, budget, color }: BudgetBarProps) {
  const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
  const over = spent > budget;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span>
          {icon} {name}
        </span>
        <span className={over ? "text-red-500 font-medium" : ""}>
          ${spent.toFixed(0)} / ${budget.toFixed(0)}
        </span>
      </div>
      <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-800">
        <div
          className="h-2 rounded-full transition-all"
          style={{
            width: `${pct}%`,
            backgroundColor: over ? "#ef4444" : color,
          }}
        />
      </div>
    </div>
  );
}
