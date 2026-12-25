import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Droplets, TrendingUp } from 'lucide-react';
import { api } from '../api';
import { getTheme } from '../utils/colors';
import { formatShortDate, formatWeekdayShort } from '../utils/time';

export default function HistoryView({ endDate, refreshKey, onSelectDate }) {
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getHistory(days, endDate)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days, endDate, refreshKey]);

  const rows = data ? [...data.history].reverse() : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Daily History</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any day to view or edit its drop entries.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {[7, 14, 30].map((val) => (
            <button
              key={val}
              onClick={() => setDays(val)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                days === val
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {val} days
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading history...
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Droplets className="h-3.5 w-3.5 text-teal-500" />
                Total Drops
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                {data.totals.totalDropsLogged}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Calendar className="h-3.5 w-3.5 text-sky-500" />
                Days Logged
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                {data.totals.activeDays}
                <span className="text-sm font-medium text-slate-400"> / {data.days}</span>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                Target Met Days
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                {data.totals.completedDays}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <TrendingUp className="h-3.5 w-3.5 text-indigo-500" />
                Avg Completion
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                {data.totals.avgAdherence}%
              </p>
            </div>
          </div>

          {/* Bar Chart */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Daily Completion ({data.days} Days)
            </h3>
            <div className="mt-5 flex h-44 items-end gap-1.5 sm:gap-2 overflow-x-auto pb-1">
              {data.history.map((day) => {
                const heightPct = day.totalTaken === 0 ? 4 : Math.max(10, day.percent);
                return (
                  <button
                    key={day.dateKey}
                    onClick={() => onSelectDate(day.dateKey)}
                    title={`${day.dateKey}: ${day.totalTaken}/${day.totalTarget} drops (${day.percent}%)`}
                    className="group flex flex-1 min-w-[22px] flex-col items-center gap-1.5 h-full justify-end"
                  >
                    <span className="text-[10px] font-bold text-slate-500 opacity-0 transition group-hover:opacity-100 tabular-nums dark:text-slate-300">
                      {day.totalTaken}
                    </span>
                    <div className="relative flex w-full max-w-[34px] flex-1 items-end rounded-lg bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
                      <div
                        className={`w-full rounded-t-md transition-all duration-300 ${
                          day.completed
                            ? 'bg-emerald-500 group-hover:bg-emerald-400'
                            : day.totalTaken > 0
                            ? 'bg-teal-500 group-hover:bg-teal-400'
                            : 'bg-slate-300/60 dark:bg-slate-700/60'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {data.days <= 7
                        ? formatWeekdayShort(day.dateKey)
                        : day.dateKey.slice(8)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Breakdown Table */}
          <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    {data.medications.map((med) => (
                      <th key={med._id} className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${getTheme(med.color).dot}`}
                          />
                          {med.name}
                        </span>
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((day) => (
                    <tr
                      key={day.dateKey}
                      onClick={() => onSelectDate(day.dateKey)}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        {formatShortDate(day.dateKey)}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          {formatWeekdayShort(day.dateKey)}
                        </span>
                      </td>
                      {day.breakdown.map((b) => (
                        <td
                          key={String(b.medicationId)}
                          className="px-4 py-3 tabular-nums whitespace-nowrap"
                        >
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold ${
                              b.completed
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : b.count > 0
                                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300'
                                : 'text-slate-400'
                            }`}
                          >
                            {b.count} / {b.dailyTarget}
                          </span>
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                        {day.totalTaken}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          / {day.totalTarget}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
