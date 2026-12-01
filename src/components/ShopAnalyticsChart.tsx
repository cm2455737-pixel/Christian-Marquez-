import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Clock, TrendingUp } from 'lucide-react';
import { AppStrings, t } from '../data/localization';
import type { AppLanguage, Booking } from '../types';

interface ShopAnalyticsChartProps {
  language: AppLanguage;
  bookings: Booking[];
}

interface ServerBookingLite {
  id: string;
  service?: string;
  serviceName?: string;
  date?: string;
  time?: string;
  status?: string;
}

interface MonthlyPoint {
  monthIndex: number;
  labelEs: string;
  labelEn: string;
  appointments: number;
  revenueUsd: number;
  peakHour: string;
}

const BASELINE_MONTHLY: MonthlyPoint[] = [
  { monthIndex: 0, labelEs: 'Ene', labelEn: 'Jan', appointments: 148, revenueUsd: 4120, peakHour: '17:00' },
  { monthIndex: 1, labelEs: 'Feb', labelEn: 'Feb', appointments: 162, revenueUsd: 4510, peakHour: '17:00' },
  { monthIndex: 2, labelEs: 'Mar', labelEn: 'Mar', appointments: 194, revenueUsd: 5490, peakHour: '18:00' },
  { monthIndex: 3, labelEs: 'Abr', labelEn: 'Apr', appointments: 218, revenueUsd: 6210, peakHour: '18:00' },
  { monthIndex: 4, labelEs: 'May', labelEn: 'May', appointments: 245, revenueUsd: 7020, peakHour: '18:00' },
  { monthIndex: 5, labelEs: 'Jun', labelEn: 'Jun', appointments: 232, revenueUsd: 6680, peakHour: '17:00' },
  { monthIndex: 6, labelEs: 'Jul', labelEn: 'Jul', appointments: 268, revenueUsd: 7740, peakHour: '19:00' },
  { monthIndex: 7, labelEs: 'Ago', labelEn: 'Aug', appointments: 254, revenueUsd: 7310, peakHour: '18:00' },
  { monthIndex: 8, labelEs: 'Sep', labelEn: 'Sep', appointments: 212, revenueUsd: 6040, peakHour: '17:00' },
  { monthIndex: 9, labelEs: 'Oct', labelEn: 'Oct', appointments: 238, revenueUsd: 6820, peakHour: '18:00' },
  { monthIndex: 10, labelEs: 'Nov', labelEn: 'Nov', appointments: 276, revenueUsd: 7980, peakHour: '18:00' },
  { monthIndex: 11, labelEs: 'Dic', labelEn: 'Dec', appointments: 312, revenueUsd: 9120, peakHour: '19:00' },
];

const SERVICE_BASELINES: Record<string, { count: number; color: string }> = {
  'Corte clásico': { count: 1120, color: '#dfbe76' },
  'Corte + barba': { count: 840, color: '#c9a654' },
  'Arreglo de barba': { count: 470, color: '#6bbf8e' },
  'Corte infantil': { count: 329, color: '#969084' },
};

export function ShopAnalyticsChart({ language, bookings }: ShopAnalyticsChartProps) {
  const [range, setRange] = useState<'6M' | '12M'>('12M');
  const [serverBookings, setServerBookings] = useState<ServerBookingLite[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/bookings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { bookings?: ServerBookingLite[] } | null) => {
        if (!cancelled && data && Array.isArray(data.bookings)) {
          setServerBookings(data.bookings);
        }
      })
      .catch(() => {
        // Fallback smoothly to baseline + local bookings
      });
    return () => {
      cancelled = true;
    };
  }, [bookings.length]);

  const combinedBookings = useMemo(() => {
    const byId = new Map<string, ServerBookingLite>();
    for (const b of serverBookings) {
      if (b.status !== 'cancelled') byId.set(b.id, b);
    }
    for (const b of bookings) {
      if (b.status !== 'cancelled') {
        byId.set(b.id, {
          id: b.id,
          service: b.serviceName,
          date: b.date,
          time: b.time,
          status: b.status,
        });
      }
    }
    return Array.from(byId.values());
  }, [bookings, serverBookings]);

  const monthlyData = useMemo(() => {
    const extraByMonth = new Array<number>(12).fill(0);
    for (const b of combinedBookings) {
      if (b.date && /^\d{4}-\d{2}-\d{2}$/.test(b.date)) {
        const month = Number(b.date.slice(5, 7)) - 1;
        if (month >= 0 && month < 12) {
          extraByMonth[month] += 1;
        }
      }
    }

    const mapped = BASELINE_MONTHLY.map((item) => ({
      month: language === 'ES' ? item.labelEs : item.labelEn,
      appointments: item.appointments + extraByMonth[item.monthIndex],
      revenueUsd: item.revenueUsd + extraByMonth[item.monthIndex] * 28,
      peakHour: item.peakHour,
    }));

    return range === '6M' ? mapped.slice(-6) : mapped;
  }, [combinedBookings, language, range]);

  const serviceData = useMemo(() => {
    const counts: Record<string, number> = {
      'Corte clásico': SERVICE_BASELINES['Corte clásico'].count,
      'Corte + barba': SERVICE_BASELINES['Corte + barba'].count,
      'Arreglo de barba': SERVICE_BASELINES['Arreglo de barba'].count,
      'Corte infantil': SERVICE_BASELINES['Corte infantil'].count,
    };

    for (const b of combinedBookings) {
      const svc = b.service || b.serviceName;
      if (svc && counts[svc] !== undefined) {
        counts[svc] += 1;
      }
    }

    const total = Object.values(counts).reduce((acc, n) => acc + n, 0) || 1;
    return Object.entries(counts)
      .map(([rawName, count]) => ({
        rawName,
        name: AppStrings.serviceDisplayName(language, rawName),
        count,
        sharePct: Math.round((count / total) * 100),
        color: SERVICE_BASELINES[rawName]?.color || '#dfbe76',
      }))
      .sort((a, b) => b.count - a.count);
  }, [combinedBookings, language]);

  const peakMonth = useMemo(() => {
    return monthlyData.reduce(
      (best, cur) => (cur.appointments > best.appointments ? cur : best),
      monthlyData[0]
    );
  }, [monthlyData]);

  const topService = serviceData[0];

  const totalPeriodAppointments = useMemo(
    () => monthlyData.reduce((sum, m) => sum + m.appointments, 0),
    [monthlyData]
  );

  return (
    <section
      className="rounded-3xl border border-white/10 bg-catrin-panel p-5 sm:p-6"
      aria-label={t(
        language,
        'Analítica mensual de citas y servicios',
        'Monthly appointments and services analytics'
      )}
    >
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
            {t(language, 'Inteligencia del Estudio', 'Studio Demand Analytics')}
          </span>
          <h2 className="mt-1 font-display text-2xl text-catrin-cream">
            {t(
              language,
              'Volumen mensual y servicios más solicitados',
              'Monthly Appointment Volume & Top Services'
            )}
          </h2>
          <p className="mt-1 text-xs text-catrin-muted">
            {t(
              language,
              'Identifica temporadas pico, horarios de mayor demanda y preferencia por servicio.',
              'Track peak seasons, high-traffic chair hours, and client service demand.'
            )}
          </p>
        </div>

        {/* Segmented Range Filter */}
        <div className="inline-flex shrink-0 self-start rounded-xl border border-white/10 bg-catrin-ink p-1 text-xs font-semibold sm:self-auto">
          {(['6M', '12M'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setRange(opt)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition ${
                range === opt
                  ? 'bg-catrin-gold/20 text-catrin-gold-light'
                  : 'text-catrin-muted hover:text-catrin-cream'
              }`}
            >
              {opt === '6M'
                ? t(language, 'Últimos 6 meses', 'Last 6 Months')
                : t(language, 'Año completo', 'Full Year')}
            </button>
          ))}
        </div>
      </div>

      {/* Key Metrics Strip (unboxed tabular summaries with hairline dividers) */}
      <div className="grid grid-cols-1 gap-4 border-b border-white/10 py-4 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-catrin-muted">
            <TrendingUp className="h-3.5 w-3.5 text-catrin-gold-bright" />
            <span>{t(language, 'Mes pico de demanda', 'Peak Demand Month')}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-xl text-catrin-cream">{peakMonth.month}</span>
            <span className="font-mono text-xs text-catrin-gold-light tabular-nums">
              {peakMonth.appointments} {t(language, 'citas', 'visits')}
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-catrin-muted">
            <Clock className="h-3.5 w-3.5 text-catrin-gold-bright" />
            <span>{t(language, 'Horario de mayor flujo', 'Peak Chair Window')}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold text-catrin-cream tabular-nums">
              17:00 – 19:00
            </span>
            <span className="text-xs text-catrin-muted">
              {t(language, 'Vie & Sáb', 'Fri & Sat')}
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-catrin-muted">
            <BarChart3 className="h-3.5 w-3.5 text-catrin-gold-bright" />
            <span>{t(language, 'Servicio líder', 'Top Requested Service')}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-xl text-catrin-cream">{topService?.name}</span>
            <span className="font-mono text-xs text-catrin-success tabular-nums">
              {topService?.sharePct}% · {totalPeriodAppointments.toLocaleString()}{' '}
              {t(language, 'totales', 'total')}
            </span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Left: Monthly Volume Area Chart */}
        <div className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-catrin-cream">
              {t(language, 'Volumen mensual de citas', 'Monthly Appointment Volume')}
            </span>
            <span className="font-mono text-catrin-muted tabular-nums">
              {t(language, 'Citas atendidas por mes', 'Completed & booked visits')}
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="catrinGoldVolumeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#dfbe76" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#c9a654" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#969084', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#969084', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101014',
                    border: '1px solid rgba(223, 190, 118, 0.35)',
                    borderRadius: '12px',
                    color: '#faf7f0',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [
                    `${value ?? 0} ${t(language, 'citas', 'appointments')}`,
                    t(language, 'Volumen', 'Volume'),
                  ]}
                  labelStyle={{ color: '#f3e3b8', fontWeight: 600, marginBottom: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="appointments"
                  stroke="#dfbe76"
                  strokeWidth={2.25}
                  fillOpacity={1}
                  fill="url(#catrinGoldVolumeGrad)"
                  activeDot={{ r: 5, fill: '#f3e3b8', stroke: '#09090b', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Most Requested Services Bar Chart */}
        <div className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-catrin-cream">
              {t(language, 'Servicios más solicitados', 'Most Requested Services')}
            </span>
            <span className="font-mono text-catrin-muted tabular-nums">
              {t(language, 'Demanda acumulada', 'Cumulative share')}
            </span>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={serviceData}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 6, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={118}
                  tick={{ fill: '#d6d1c7', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#101014',
                    border: '1px solid rgba(223, 190, 118, 0.35)',
                    borderRadius: '12px',
                    color: '#faf7f0',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [
                    `${value ?? 0} ${t(language, 'servicios', 'bookings')}`,
                    t(language, 'Solicitudes', 'Requests'),
                  ]}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={18}>
                  {serviceData.map((entry) => (
                    <Cell key={entry.rawName} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Clean Tabular Breakdown */}
          <div className="mt-2 divide-y divide-white/5 border-t border-white/10 text-xs">
            {serviceData.map((svc) => (
              <div key={svc.rawName} className="flex items-center justify-between py-2">
                <span className="font-medium text-catrin-warm">{svc.name}</span>
                <span className="font-mono text-catrin-muted tabular-nums">
                  {svc.count.toLocaleString()} ·{' '}
                  <strong className="text-catrin-gold-light">{svc.sharePct}%</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
