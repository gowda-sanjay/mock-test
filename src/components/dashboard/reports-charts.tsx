import { EmptyState, Panel } from "@/components/dashboard/dashboard-ui";
import type { ReportsAnalytics } from "@/lib/validations/reports";
import { BarChart3, Building2, CircleHelp, TrendingUp } from "lucide-react";

function formatMonth(month: string) {
  const [year, value] = month.split("-");
  return new Intl.DateTimeFormat("en", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(year), Number(value) - 1, 1)));
}

function MetricBars({
  rows,
  valueKey,
  valueLabel,
  color = "bg-[#3B82F6]",
}: {
  rows: { name: string; [key: string]: string | number | null }[];
  valueKey: string;
  valueLabel: string;
  color?: string;
}) {
  const maxValue = Math.max(100, ...rows.map((row) => Number(row[valueKey] ?? 0)));
  if (!rows.length) {
    return (
      <EmptyState
        title="No data for this selection"
        description="Results will appear here when matching records are available."
        icon={BarChart3}
      />
    );
  }
  return (
    <div className="space-y-4">
      {rows.map((row) => {
        const value = Number(row[valueKey] ?? 0);
        const width = Math.min(100, Math.max(0, (value / maxValue) * 100));
        return (
          <div key={row.name}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="max-w-[70%] truncate font-medium text-slate-700">
                {row.name}
              </span>
              <span className="shrink-0 font-semibold text-[#0A1F44]">
                {value.toLocaleString()} {valueLabel}
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-slate-100"
              role="img"
              aria-label={`${row.name}: ${value} ${valueLabel}`}
            >
              <div
                className={`h-full rounded-full ${color}`}
                style={{ width: `${width}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RegistrationTrend({
  rows,
}: {
  rows: ReportsAnalytics["monthly_registrations"];
}) {
  if (!rows.length) {
    return (
      <EmptyState
        title="No registrations in this range"
        description="Change the filters or check again after students register."
        icon={TrendingUp}
      />
    );
  }
  const width = 640;
  const height = 220;
  const padX = 34;
  const padY = 24;
  const maxValue = Math.max(1, ...rows.map((row) => row.registrations));
  const points = rows.map((row, index) => {
    const x =
      rows.length === 1
        ? width / 2
        : padX + (index * (width - padX * 2)) / (rows.length - 1);
    const y = height - padY - (row.registrations / maxValue) * (height - padY * 2);
    return `${x},${y}`;
  });
  return (
    <div>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Monthly student registrations line chart"
          className="min-w-[520px] w-full"
        >
          {[0, 1, 2, 3].map((line) => {
            const y = padY + (line * (height - padY * 2)) / 3;
            return (
              <line
                key={line}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="4 5"
              />
            );
          })}
          <polyline
            points={points.join(" ")}
            fill="none"
            stroke="#3B82F6"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {rows.map((row, index) => {
            const [x, y] = points[index].split(",").map(Number);
            return (
              <g key={row.month}>
                <circle cx={x} cy={y} r="4" fill="#0A1F44" />
                <text
                  x={x}
                  y={height - 2}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748b"
                >
                  {formatMonth(row.month)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-1 text-right text-[11px] text-slate-400">
        Registrations per month
      </p>
    </div>
  );
}

function PassFailChart({
  passPercentage,
  completedCount,
}: {
  passPercentage: number;
  completedCount: number;
}) {
  if (completedCount === 0) {
    return (
      <EmptyState
        title="No completed exams in this selection"
        description="Pass and fail rates are shown after matching examinations are submitted."
        icon={TrendingUp}
      />
    );
  }
  const pass = Math.min(100, Math.max(0, passPercentage));
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const passedLength = (pass / 100) * circumference;
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label={`Pass rate ${pass.toFixed(1)} percent; fail rate ${(100 - pass).toFixed(1)} percent`}
        className="size-40 -rotate-90"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#fee2e2"
          strokeWidth="17"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#06b6d4"
          strokeWidth="17"
          strokeDasharray={`${passedLength} ${circumference - passedLength}`}
          strokeLinecap="round"
        />
        <text
          x="60"
          y="60"
          textAnchor="middle"
          dominantBaseline="middle"
          transform="rotate(90 60 60)"
          fill="#0A1F44"
          fontSize="19"
          fontWeight="700"
        >
          {pass.toFixed(1)}%
        </text>
      </svg>
      <div className="space-y-3 text-sm">
        <p className="flex items-center gap-2 text-slate-700">
          <span className="size-3 rounded-sm bg-cyan-500" />
          Pass <strong className="ml-auto">{pass.toFixed(2)}%</strong>
        </p>
        <p className="flex items-center gap-2 text-slate-700">
          <span className="size-3 rounded-sm bg-red-200" />
          Fail <strong className="ml-auto">{(100 - pass).toFixed(2)}%</strong>
        </p>
      </div>
    </div>
  );
}

export function ReportsCharts({ report }: { report: ReportsAnalytics }) {
  const collegeBars = report.college_performance.slice(0, 8).map((row) => ({
    name: row.college_name,
    average: row.average_score ?? 0,
    pass: row.pass_percentage,
  }));
  const participationBars = report.test_performance.slice(0, 8).map((row) => ({
    name: row.test_name,
    participation: row.participation_rate,
  }));
  const categoryBars = report.category_performance.map((row) => ({
    name: row.name,
    accuracy: row.accuracy ?? 0,
  }));

  return (
    <>
      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Panel
          title="Monthly registrations"
          description="Students registered in each month within the selected cohort filters."
        >
          <RegistrationTrend rows={report.monthly_registrations} />
        </Panel>
        <Panel
          title="Pass and fail"
          description="Pass rate is calculated from scoped submissions and each test's configured passing percentage."
        >
          <PassFailChart
            passPercentage={report.overview.overall_pass_percentage}
            completedCount={report.overview.completed_examinations}
          />
        </Panel>
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Panel
          title="College performance"
          description="Average percentage and pass rate for colleges with matching submissions."
        >
          {collegeBars.length ? (
            <div className="space-y-5">
              <MetricBars
                rows={collegeBars.map((row) => ({
                  name: `${row.name} · average`,
                  value: row.average,
                }))}
                valueKey="value"
                valueLabel="%"
              />
              <MetricBars
                rows={collegeBars.map((row) => ({
                  name: `${row.name} · pass rate`,
                  value: row.pass,
                }))}
                valueKey="value"
                valueLabel="%"
                color="bg-cyan-500"
              />
            </div>
          ) : (
            <EmptyState
              title="No college performance yet"
              description="College comparisons appear after matching examinations are submitted."
              icon={Building2}
            />
          )}
        </Panel>
        <Panel
          title="Test participation"
          description="Submitted students as a percentage of active students eligible for each test."
        >
          <MetricBars
            rows={participationBars.map((row) => ({
              name: row.name,
              value: row.participation,
            }))}
            valueKey="value"
            valueLabel="%"
            color="bg-indigo-500"
          />
        </Panel>
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Panel
          title="Category accuracy"
          description="Correct answers divided by all assigned question opportunities, including unanswered questions."
        >
          <MetricBars
            rows={categoryBars.map((row) => ({
              name: row.name,
              value: row.accuracy,
            }))}
            valueKey="value"
            valueLabel="%"
            color="bg-cyan-500"
          />
        </Panel>
        <Panel
          title="Difficulty performance"
          description="Accuracy by question difficulty; only submitted answer/evaluation data is used."
        >
          <MetricBars
            rows={report.difficulty_performance.map((row) => ({
              name: row.name,
              value: row.accuracy ?? 0,
            }))}
            valueKey="value"
            valueLabel="%"
            color="bg-violet-500"
          />
        </Panel>
      </div>
      <Panel
        title="Most frequently answered questions"
        description="No answer key or selected option is exposed. Percentages use all submitted attempts that included the question."
      >
        {report.question_performance.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Question</th>
                  <th className="px-3 py-2 font-semibold">Category</th>
                  <th className="px-3 py-2 font-semibold">Difficulty</th>
                  <th className="px-3 py-2 text-right font-semibold">Answered</th>
                  <th className="px-3 py-2 text-right font-semibold">Correct</th>
                  <th className="px-3 py-2 text-right font-semibold">Incorrect</th>
                  <th className="px-3 py-2 text-right font-semibold">Unanswered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.question_performance.map((row) => (
                  <tr key={row.question_id}>
                    <td className="max-w-sm px-3 py-3 font-medium text-[#0A1F44]">
                      <span className="line-clamp-2">{row.question_text}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{row.category}</td>
                    <td className="px-3 py-3 capitalize text-slate-600">
                      {row.difficulty}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {row.answered.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-emerald-700">
                      {row.correct_percentage?.toFixed(1) ?? "0.0"}%
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-red-700">
                      {row.incorrect_percentage?.toFixed(1) ?? "0.0"}%
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-500">
                      {row.unanswered_percentage?.toFixed(1) ?? "0.0"}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No evaluated questions yet"
            description="Question-level analytics become available after an examination has been submitted."
            icon={CircleHelp}
          />
        )}
      </Panel>
    </>
  );
}
