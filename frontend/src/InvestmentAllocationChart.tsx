import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

type InvestmentAllocation = {
  type: string;
  name: string;
  value: number;
  percentage: number;
  color: string;
};

export default function InvestmentAllocationChart({
  data,
}: {
  data: InvestmentAllocation[];
}) {
  const totalValue = data.reduce((total, item) => total + item.value, 0);

  return (
    <div className="relative h-96">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={96}
            outerRadius={154}
            paddingAngle={3}
            label={({ percent }) =>
              `${(Number(percent) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
            }
            labelLine={false}
          >
            {data.map((item) => (
              <Cell key={item.type} fill={item.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(_value, _name, item) => [
              `${item.payload.percentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% (${Number(item.payload.value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })})`,
              item.payload.name,
            ]}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6">
        <span className="text-sm text-slate-500">Total da carteira</span>
        <span className="text-center text-xl font-bold text-slate-900">
          {totalValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
        </span>
      </div>
    </div>
  );
}
