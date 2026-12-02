import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createBooking,
  fetchBookings,
  fetchPackages,
  getBookingById,
  loginAdmin,
  updateBookingSchedule,
} from "./services/api";
import type {
  Booking,
  BookingStatusFilter,
  PaymentMethod,
  PhotoPackage,
} from "./types/booking";

const AUTH_TOKEN_STORAGE_KEY = "wj_photography_admin_token";

function formatCurrency(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateTimeBR(dateValue: string): string {
  if (!dateValue) return "";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return dateValue;

  const dateStr = parsed.toLocaleDateString("pt-BR");
  const timeStr = parsed.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dateStr} às ${timeStr}`;
}

function extractLocalDateAndTime(dateValue: string): {
  date: string;
  time: string;
} {
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return { date: "2026-12-15", time: "14:00" };
  }
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  const hours = String(parsed.getHours()).padStart(2, "0");
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
}

function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case "PIX":
      return "PIX";
    case "CREDIT_CARD":
      return "Cartão de crédito";
    case "BOLETO":
      return "Boleto";
  }
}

function formatStatusLabel(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized === "PAID" || normalized === "APPROVED") return "Pago";
  if (normalized === "PENDING") return "Pendente";
  if (normalized === "CANCELED" || normalized === "CANCELLED")
    return "Cancelado";
  if (normalized === "EXPIRED") return "Expirado";
  if (normalized === "FAILED" || normalized === "DECLINED")
    return "Recusado / Falhou";
  return status;
}

function getStatusBadgeClasses(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized.includes("PAID") || normalized.includes("APPROVED")) {
    return "border-emerald-400 bg-emerald-600 text-white";
  }
  if (
    normalized.includes("DECLIN") ||
    normalized.includes("CANCEL") ||
    normalized.includes("EXPIRED") ||
    normalized.includes("FAILED")
  ) {
    return "border-rose-400 bg-rose-600 text-white";
  }
  return "border-amber-400 bg-amber-500 text-slate-950";
}

function getBookingCardClasses(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized.includes("PAID") || normalized.includes("APPROVED")) {
    return "border-emerald-300 border-l-8 border-l-emerald-600 bg-emerald-50/95 shadow-sm";
  }
  if (
    normalized.includes("DECLIN") ||
    normalized.includes("CANCEL") ||
    normalized.includes("EXPIRED") ||
    normalized.includes("FAILED")
  ) {
    return "border-rose-300 border-l-8 border-l-rose-600 bg-rose-50/95 shadow-sm";
  }
  return "border-amber-300 border-l-8 border-l-amber-500 bg-amber-50/95 shadow-sm";
}

export function App() {
  const [viewMode, setViewMode] = useState<"client" | "admin">("client");

  // Sessão administrativa (JWT)
  const [authToken, setAuthToken] = useState<string | null>(() =>
    localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
  );
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  // Listagem administrativa e edição de horário
  const [adminBookings, setAdminBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(
    null
  );
  const [editDate, setEditDate] = useState<string>("");
  const [editTime, setEditTime] = useState<string>("");

  // Fluxo público do cliente
  const [packages, setPackages] = useState<PhotoPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>("");
  const [loadingPackages, setLoadingPackages] = useState<boolean>(true);

  const [sessionDate, setSessionDate] = useState<string>("2026-12-15");
  const [sessionTime, setSessionTime] = useState<string>("14:00");
  // No momento, a integração com o Mercado Pago aceita apenas PIX.
  const paymentMethod: PaymentMethod = "PIX";
  const [locationNotes, setLocationNotes] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [customerDocument, setCustomerDocument] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  const resolvePackageName = useCallback(
    (item: Booking): string => {
      if (item.package?.name) return item.package.name;
      const found = packages.find((pkg) => pkg.id === item.packageId);
      return found ? found.name : item.packageId;
    },
    [packages]
  );

  const handleUnauthorized = useCallback((message?: string) => {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    setAuthToken(null);
    setAdminBookings([]);
    setErrorMessage(
      message || "Sessão expirada ou inválida. Faça login novamente."
    );
  }, []);

  const loadAdminBookings = useCallback(
    async (
      tokenToUse: string,
      filters?: { status?: BookingStatusFilter; date?: string }
    ) => {
      try {
        setLoadingBookings(true);
        const list = await fetchBookings(tokenToUse, filters);
        setAdminBookings(list);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Falha ao carregar reservas.";
        if (
          msg.toLowerCase().includes("token") ||
          msg.toLowerCase().includes("não autorizado") ||
          msg.toLowerCase().includes("unauthorized") ||
          msg.includes("401")
        ) {
          handleUnauthorized(msg);
        } else {
          setErrorMessage(msg);
        }
      } finally {
        setLoadingBookings(false);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        setLoadingPackages(true);
        const data = await fetchPackages();
        if (!active) return;
        setPackages(data);
        if (data.length > 0) {
          setSelectedPackageId(data[0].id);
        }
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Falha ao carregar pacotes."
        );
      } finally {
        if (active) setLoadingPackages(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (viewMode === "admin" && authToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- busca de dados ao mudar filtros; o estado de loading é definido dentro da função
      loadAdminBookings(authToken, {
        status: statusFilter,
        date: dateFilter || undefined,
      });
    }
  }, [viewMode, authToken, statusFilter, dateFilter, loadAdminBookings]);

  async function handleAdminLogin(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    try {
      setLoggingIn(true);
      const result = await loginAdmin({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, result.token);
      setAuthToken(result.token);
      setLoginPassword("");
      setFeedbackMessage("Login realizado com sucesso.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Falha ao autenticar."
      );
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    setAuthToken(null);
    setAdminBookings([]);
    setLoginPassword("");
    setErrorMessage(null);
    setFeedbackMessage("Sessão encerrada.");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!selectedPackageId) {
      setErrorMessage("Selecione um pacote antes de reservar.");
      return;
    }

    if (!sessionDate || !sessionTime) {
      setErrorMessage("Selecione a data e o horário do ensaio.");
      return;
    }

    const combinedIsoDate = new Date(`${sessionDate}T${sessionTime}:00`).toISOString();

    try {
      setSubmitting(true);
      const created = await createBooking({
        packageId: selectedPackageId,
        sessionDate: combinedIsoDate,
        paymentMethod,
        locationNotes: locationNotes.trim() || undefined,
        customer: {
          name: customerName.trim(),
          email: customerEmail.trim(),
          document: customerDocument.trim(),
        },
      });
      const matchedPkg = packages.find((p) => p.id === created.packageId);
      setBooking({
        ...created,
        package: created.package ?? matchedPkg,
      });
      setFeedbackMessage("Reserva criada e cobrança gerada com sucesso.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Não foi possível criar a reserva."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncBooking(targetId: string) {
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      setActionLoadingId(targetId);
      const synced = await getBookingById(targetId, true);
      if (booking?.id === targetId) {
        setBooking((prev) => ({
          ...synced,
          package: synced.package ?? prev?.package,
        }));
      }
      setAdminBookings((prev) =>
        prev.map((item) =>
          item.id === targetId
            ? { ...synced, package: synced.package ?? item.package }
            : item
        )
      );
      setFeedbackMessage(
        `Status atualizado pelo gateway: ${formatStatusLabel(synced.status)}`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Falha ao consultar o gateway."
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  function startEditingSchedule(item: Booking) {
    const { date, time } = extractLocalDateAndTime(item.sessionDate);
    setEditingScheduleId(item.id);
    setEditDate(date);
    setEditTime(time);
  }

  async function handleSaveSchedule(targetId: string) {
    if (!authToken || !editDate || !editTime) return;
    setErrorMessage(null);
    setFeedbackMessage(null);

    try {
      setActionLoadingId(targetId);
      const newIsoDate = new Date(`${editDate}T${editTime}:00`).toISOString();
      const updated = await updateBookingSchedule(
        targetId,
        newIsoDate,
        authToken
      );

      setAdminBookings((prev) =>
        prev.map((item) =>
          item.id === targetId
            ? { ...updated, package: updated.package ?? item.package }
            : item
        )
      );
      if (booking?.id === targetId) {
        setBooking((prev) => ({
          ...updated,
          package: updated.package ?? prev?.package,
        }));
      }
      setEditingScheduleId(null);
      setFeedbackMessage(
        `Horário atualizado para ${formatDateTimeBR(updated.sessionDate)}.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Falha ao alterar horário."
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleCopyPix() {
    if (!booking?.pixCopyPaste) return;
    await navigator.clipboard.writeText(booking.pixCopyPaste);
    setFeedbackMessage("Código PIX Copia e Cola copiado.");
  }

  const selectedPackage = packages.find((p) => p.id === selectedPackageId);

  return (
    <div
      className="min-h-screen bg-stone-100 bg-cover bg-fixed bg-[center_20%] text-slate-900"
      style={{ backgroundImage: "url('/studio-bg.jpg')" }}
    >
      <div className="min-h-screen bg-stone-100/35">
        <header className="border-b-4 border-amber-500 bg-slate-900/95 text-white shadow-md">
          <div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
                {viewMode === "client"
                  ? "Agendamento & Pagamento"
                  : "Área do Fotógrafo"}
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
                WJ Photography
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setFeedbackMessage(null);
                  setViewMode("client");
                }}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                  viewMode === "client"
                    ? "bg-amber-500 text-slate-950 shadow-xs"
                    : "border border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500"
                }`}
              >
                Agendamento
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setFeedbackMessage(null);
                  setViewMode("admin");
                }}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                  viewMode === "admin"
                    ? "bg-amber-500 text-slate-950 shadow-xs"
                    : "border border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500"
                }`}
              >
                {authToken ? "Painel do Estúdio" : "Login do Fotógrafo"}
              </button>
              {authToken && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-rose-400 hover:text-rose-200"
                >
                  Sair
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-6 py-10">
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-950 shadow-xs"
            >
              {errorMessage}
            </div>
          )}

          {feedbackMessage && (
            <div
              role="status"
              className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 shadow-xs"
            >
              {feedbackMessage}
            </div>
          )}

          {viewMode === "admin" ? (
            !authToken ? (
              <section className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm">
                <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
                  <h2 className="text-sm font-bold tracking-wider text-slate-800 uppercase">
                    Acesso administrativo
                  </h2>
                </div>

                <form onSubmit={handleAdminLogin} className="space-y-4 p-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      E-mail do administrador
                    </label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="admin@estudio.com"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Senha
                    </label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Digite sua senha"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loggingIn}
                    className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-amber-400 shadow-xs transition hover:bg-slate-800 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loggingIn ? "Entrando..." : "Entrar no painel"}
                  </button>
                </form>
              </section>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm">
                <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-bold tracking-wider text-slate-900 uppercase">
                      Reservas e pagamentos
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Gerencie status de pagamento, datas e horários dos ensaios.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label="Filtrar por status"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as BookingStatusFilter)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="ALL">Todos os status</option>
                      <option value="PENDING">Pendente</option>
                      <option value="PAID">Pago</option>
                      <option value="CANCELED">Cancelado</option>
                      <option value="EXPIRED">Expirado</option>
                      <option value="FAILED">Recusado / Falhou</option>
                    </select>

                    <input
                      type="date"
                      aria-label="Filtrar por data"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                    />

                    {(statusFilter !== "ALL" || dateFilter) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("ALL");
                          setDateFilter("");
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        Limpar
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={loadingBookings}
                      onClick={() =>
                        loadAdminBookings(authToken, {
                          status: statusFilter,
                          date: dateFilter || undefined,
                        })
                      }
                      className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-50"
                    >
                      {loadingBookings ? "Atualizando..." : "Atualizar"}
                    </button>
                  </div>
                </div>

                <div className="p-6">
                  {loadingBookings ? (
                    <p className="text-sm text-slate-500">
                      Carregando reservas...
                    </p>
                  ) : adminBookings.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                      Nenhuma reserva encontrada para os filtros selecionados.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {adminBookings.map((item) => {
                        const isRowBusy = actionLoadingId === item.id;
                        const isEditing = editingScheduleId === item.id;

                        return (
                          <div
                            key={item.id}
                            className={`rounded-xl border p-5 transition-colors duration-300 ${getBookingCardClasses(
                              item.status
                            )}`}
                          >
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                              <div className="space-y-1.5 text-xs text-slate-700">
                                <p className="text-base font-bold text-slate-950">
                                  {item.customerName}
                                </p>
                                <p>
                                  <strong className="text-slate-900">
                                    Pacote:
                                  </strong>{" "}
                                  {resolvePackageName(item)}
                                </p>
                                <p>
                                  <strong className="text-slate-900">
                                    Data e horário:
                                  </strong>{" "}
                                  {formatDateTimeBR(item.sessionDate)} ·{" "}
                                  <strong className="text-slate-900">
                                    Valor:
                                  </strong>{" "}
                                  {formatCurrency(item.amountInCents)} (
                                  {formatPaymentMethodLabel(item.paymentMethod)})
                                </p>
                                <p>
                                  <strong className="text-slate-900">
                                    E-mail:
                                  </strong>{" "}
                                  {item.customerEmail} ·{" "}
                                  <strong className="text-slate-900">
                                    ID:
                                  </strong>{" "}
                                  <span className="font-mono">{item.id}</span>
                                </p>
                                {item.locationNotes && (
                                  <p>
                                    <strong className="text-slate-900">
                                      Local / Observações:
                                    </strong>{" "}
                                    {item.locationNotes}
                                  </p>
                                )}
                              </div>

                              <span
                                className={`shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold tracking-wide uppercase shadow-2xs ${getStatusBadgeClasses(
                                  item.status
                                )}`}
                              >
                                {formatStatusLabel(item.status)}
                              </span>
                            </div>

                            {isEditing && (
                              <div className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-black/10 bg-white/90 p-3.5">
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700">
                                    Nova data
                                  </label>
                                  <input
                                    type="date"
                                    value={editDate}
                                    onChange={(e) =>
                                      setEditDate(e.target.value)
                                    }
                                    className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700">
                                    Novo horário
                                  </label>
                                  <input
                                    type="time"
                                    value={editTime}
                                    onChange={(e) =>
                                      setEditTime(e.target.value)
                                    }
                                    className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => handleSaveSchedule(item.id)}
                                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-50"
                                >
                                  Salvar horário
                                </button>
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => setEditingScheduleId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Cancelar
                                </button>
                              </div>
                            )}

                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-black/10 pt-3.5">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => startEditingSchedule(item)}
                                className="rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
                              >
                                Alterar horário
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => handleSyncBooking(item.id)}
                                className="rounded-lg border border-sky-400 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 transition hover:bg-sky-700 hover:text-white disabled:opacity-50"
                              >
                                Verificar no gateway
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            )
          ) : (
            <>
              <section className="mb-10">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-bold tracking-wider text-slate-800 uppercase">
                    1. Pacotes disponíveis
                  </h2>
                  {selectedPackage && (
                    <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
                      Selecionado: {selectedPackage.name}
                    </span>
                  )}
                </div>

                {loadingPackages ? (
                  <div className="grid gap-5 md:grid-cols-3">
                    {[0, 1, 2].map((skeleton) => (
                      <div
                        key={skeleton}
                        className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-5 md:grid-cols-3">
                    {packages.map((pkg) => {
                      const isSelected = pkg.id === selectedPackageId;
                      const metaItems = [
                        pkg.durationMins ? `${pkg.durationMins} min` : null,
                        pkg.photosCount ? `${pkg.photosCount} fotos` : null,
                      ].filter(Boolean);

                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => setSelectedPackageId(pkg.id)}
                          className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                            isSelected
                              ? "border-slate-900 bg-gradient-to-br from-white to-amber-50/90 shadow-md ring-2 ring-amber-500"
                              : "border-slate-200 bg-white/95 shadow-xs hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-sm"
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="text-base font-bold text-slate-900">
                                {pkg.name}
                              </h3>
                              <span
                                className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                                  isSelected
                                    ? "border-amber-400 bg-amber-500 text-slate-950"
                                    : "border-slate-200 bg-slate-100 text-slate-800"
                                }`}
                              >
                                {formatCurrency(pkg.priceInCents)}
                              </span>
                            </div>
                            <p className="mt-3 text-xs leading-relaxed text-slate-600">
                              {pkg.description}
                            </p>
                          </div>

                          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                            <span className="font-medium text-slate-500">
                              {metaItems.length > 0
                                ? metaItems.join(" · ")
                                : "Pacote de estúdio"}
                            </span>
                            <span
                              className={`font-bold ${
                                isSelected ? "text-amber-700" : "text-slate-400"
                              }`}
                            >
                              {isSelected ? "Selecionado" : "Escolher"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <div className="grid gap-8 lg:grid-cols-2">
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm">
                  <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
                    <h2 className="text-sm font-bold tracking-wider text-slate-800 uppercase">
                      2. Dados da reserva
                    </h2>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4 p-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Data da sessão
                        </label>
                        <input
                          type="date"
                          required
                          value={sessionDate}
                          onChange={(e) => setSessionDate(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Horário do ensaio
                        </label>
                        <input
                          type="time"
                          required
                          value={sessionTime}
                          onChange={(e) => setSessionTime(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Forma de pagamento
                      </label>
                      <div className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">
                        PIX
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Nome completo
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Nome do cliente"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          E-mail
                        </label>
                        <input
                          type="email"
                          required
                          value={customerEmail}
                          onChange={(e) => setCustomerEmail(e.target.value)}
                          placeholder="cliente@exemplo.com"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Documento (CPF)
                        </label>
                        <input
                          type="text"
                          required
                          value={customerDocument}
                          onChange={(e) => setCustomerDocument(e.target.value)}
                          placeholder="12345678909"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Observações / local (opcional)
                      </label>
                      <input
                        type="text"
                        value={locationNotes}
                        onChange={(e) => setLocationNotes(e.target.value)}
                        placeholder="Estúdio principal ou locação externa"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || loadingPackages}
                      className="mt-2 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-amber-400 shadow-xs transition hover:bg-slate-800 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting
                        ? "Criando reserva..."
                        : "Confirmar reserva e gerar cobrança"}
                    </button>
                  </form>
                </section>

                <section
                  className={`overflow-hidden rounded-2xl border shadow-sm transition-colors duration-300 ${
                    booking
                      ? getBookingCardClasses(booking.status)
                      : "border-slate-200 bg-white/95"
                  }`}
                >
                  <div className="border-b border-black/10 bg-white/75 px-6 py-4">
                    <h2 className="text-sm font-bold tracking-wider text-slate-800 uppercase">
                      3. Status e pagamento
                    </h2>
                  </div>

                  <div className="p-6">
                    {!booking ? (
                      <div className="flex h-72 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/80 px-6 text-center">
                        <p className="text-sm font-semibold text-slate-700">
                          Nenhuma reserva criada nesta sessão
                        </p>
                        <p className="mt-1.5 text-xs text-slate-500">
                          Preencha o formulário ao lado para gerar a cobrança e
                          acompanhar o status.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4 text-sm">
                        <div className="flex items-center justify-between rounded-xl border border-black/10 bg-white/90 px-4 py-3">
                          <span className="text-xs font-semibold text-slate-700">
                            Status atual
                          </span>
                          <span
                            className={`rounded-full border px-3.5 py-1 text-xs font-bold uppercase ${getStatusBadgeClasses(
                              booking.status
                            )}`}
                          >
                            {formatStatusLabel(booking.status)}
                          </span>
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-black/10 bg-white/90 p-4 text-xs text-slate-700">
                          <p>
                            <strong className="font-semibold text-slate-900">
                              Pacote:
                            </strong>{" "}
                            {resolvePackageName(booking)}
                          </p>
                          <p>
                            <strong className="font-semibold text-slate-900">
                              Data e horário:
                            </strong>{" "}
                            {formatDateTimeBR(booking.sessionDate)}
                          </p>
                          <p>
                            <strong className="font-semibold text-slate-900">
                              Valor:
                            </strong>{" "}
                            <span className="font-semibold text-slate-950">
                              {formatCurrency(booking.amountInCents)}
                            </span>
                          </p>
                          <p>
                            <strong className="font-semibold text-slate-900">
                              Pagamento:
                            </strong>{" "}
                            {formatPaymentMethodLabel(booking.paymentMethod)} (
                            {booking.gatewayProvider})
                          </p>
                          <p>
                            <strong className="font-semibold text-slate-900">
                              Reserva ID:
                            </strong>{" "}
                            <span className="font-mono">{booking.id}</span>
                          </p>
                          {booking.externalPaymentId && (
                            <p>
                              <strong className="font-semibold text-slate-900">
                                ID externo:
                              </strong>{" "}
                              <span className="font-mono">
                                {booking.externalPaymentId}
                              </span>
                            </p>
                          )}
                        </div>

                        {booking.pixCopyPaste && (
                          <div className="rounded-xl border border-amber-300 bg-white/95 p-3.5">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-xs font-bold text-amber-950">
                                PIX Copia e Cola
                              </span>
                              <button
                                type="button"
                                onClick={handleCopyPix}
                                className="rounded-md bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400"
                              >
                                Copiar código
                              </button>
                            </div>
                            <textarea
                              readOnly
                              rows={3}
                              value={booking.pixCopyPaste}
                              className="w-full rounded-lg border border-amber-200 bg-slate-50 p-2 font-mono text-xs text-slate-700"
                            />
                          </div>
                        )}

                        {booking.paymentUrl && (
                          <div>
                            <a
                              href={booking.paymentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-900 px-4 py-2 text-xs font-bold text-amber-400 transition hover:bg-slate-800"
                            >
                              Abrir checkout em sandbox
                            </a>
                          </div>
                        )}

                        <div className="border-t border-black/10 pt-4">
                          <button
                            type="button"
                            disabled={actionLoadingId === booking.id}
                            onClick={() => handleSyncBooking(booking.id)}
                            className="rounded-lg border border-sky-400 bg-white px-3.5 py-2 text-xs font-semibold text-sky-900 transition hover:bg-sky-700 hover:text-white disabled:opacity-50"
                          >
                            Verificar no gateway
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;