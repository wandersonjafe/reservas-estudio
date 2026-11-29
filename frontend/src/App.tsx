import { useEffect, useState, type FormEvent } from "react";
import {
  createBooking,
  fetchPackages,
  getBookingById,
  simulateBookingAction,
} from "./services/api";
import type {
  Booking,
  PaymentMethod,
  PhotoPackage,
  SimulationAction,
} from "./types/booking";

function formatCurrency(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function getStatusBadgeClasses(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized.includes("PAID") || normalized.includes("APPROVED")) {
    return "border-emerald-300 bg-emerald-100 text-emerald-900";
  }
  if (
    normalized.includes("DECLIN") ||
    normalized.includes("CANCEL") ||
    normalized.includes("EXPIRED") ||
    normalized.includes("FAILED")
  ) {
    return "border-rose-300 bg-rose-100 text-rose-900";
  }
  return "border-amber-300 bg-amber-100 text-amber-950";
}

function getSimulateButtonClasses(action: SimulationAction): string {
  switch (action) {
    case "approve":
      return "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-600 hover:text-white";
    case "decline":
      return "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-600 hover:text-white";
    case "cancel":
      return "border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-700 hover:text-white";
    case "expire":
      return "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-600 hover:text-white";
  }
}

export function App() {
  const [packages, setPackages] = useState<PhotoPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>("");
  const [loadingPackages, setLoadingPackages] = useState<boolean>(true);

  const [sessionDate, setSessionDate] = useState<string>("2026-12-15");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PIX");
  const [locationNotes, setLocationNotes] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [customerDocument, setCustomerDocument] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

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

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!selectedPackageId) {
      setErrorMessage("Selecione um pacote antes de reservar.");
      return;
    }

    try {
      setSubmitting(true);
      const created = await createBooking({
        packageId: selectedPackageId,
        sessionDate,
        paymentMethod,
        locationNotes: locationNotes.trim() || undefined,
        customer: {
          name: customerName.trim(),
          email: customerEmail.trim(),
          document: customerDocument.trim(),
        },
      });
      setBooking(created);
      setFeedbackMessage("Reserva criada e cobrança gerada com sucesso.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Não foi possível criar a reserva."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSync() {
    if (!booking) return;
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      setActionLoading(true);
      const synced = await getBookingById(booking.id, true);
      setBooking(synced);
      setFeedbackMessage(`Status sincronizado: ${synced.status}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Falha ao sincronizar status."
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSimulate(action: SimulationAction) {
    if (!booking) return;
    setErrorMessage(null);
    setFeedbackMessage(null);
    try {
      setActionLoading(true);
      const updated = await simulateBookingAction(booking.id, action);
      setBooking(updated);
      setFeedbackMessage(`Ação "${action}" aplicada. Novo status: ${updated.status}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Falha ao simular pagamento."
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCopyPix() {
    if (!booking?.pixCopyPaste) return;
    await navigator.clipboard.writeText(booking.pixCopyPaste);
    setFeedbackMessage("Código PIX Copia e Cola copiado.");
  }

  const selectedPackage = packages.find((p) => p.id === selectedPackageId);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 via-slate-50 to-amber-50/40 text-slate-900">
      <header className="border-b-4 border-amber-500 bg-slate-900 text-white shadow-md">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-6 py-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
              Agendamento & Pagamento
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
              WJ Photography
            </h1>
          </div>
          <p className="text-sm text-slate-300">
            Selecione o pacote, agende a data e acompanhe a cobrança.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900 shadow-xs"
          >
            {errorMessage}
          </div>
        )}

        {feedbackMessage && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950 shadow-xs"
          >
            {feedbackMessage}
          </div>
        )}

        <section className="mb-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-wider text-slate-800 uppercase">
              1. Pacotes disponíveis
            </h2>
            {selectedPackage && (
              <span className="rounded-full border border-amber-300 bg-amber-100/80 px-3 py-1 text-xs font-semibold text-amber-950">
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
                        ? "border-slate-900 bg-gradient-to-br from-white to-amber-50/70 shadow-lg ring-2 ring-amber-500"
                        : "border-slate-200 bg-white shadow-sm hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-md"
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
                        {metaItems.length > 0 ? metaItems.join(" · ") : "Pacote de estúdio"}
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
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-slate-900/5 px-6 py-4">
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
                    Forma de pagamento
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:outline-none"
                  >
                    <option value="PIX">PIX</option>
                    <option value="CARD">Cartão</option>
                    <option value="BOLETO">Boleto</option>
                  </select>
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
                className="mt-2 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-amber-400 shadow-sm transition hover:bg-slate-800 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Criando reserva..." : "Confirmar reserva e gerar cobrança"}
              </button>
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-slate-900/5 px-6 py-4">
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
                    Preencha o formulário ao lado para gerar a cobrança e acompanhar o status.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 text-sm">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <span className="text-xs font-semibold text-slate-600">Status atual</span>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${getStatusBadgeClasses(
                        booking.status
                      )}`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs text-slate-600">
                    <p>
                      <strong className="font-semibold text-slate-800">Reserva ID:</strong>{" "}
                      <span className="font-mono">{booking.id}</span>
                    </p>
                    <p>
                      <strong className="font-semibold text-slate-800">Valor:</strong>{" "}
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(booking.amountInCents)}
                      </span>
                    </p>
                    <p>
                      <strong className="font-semibold text-slate-800">Gateway:</strong>{" "}
                      {booking.gatewayProvider} ({booking.paymentMethod})
                    </p>
                    {booking.externalPaymentId && (
                      <p>
                        <strong className="font-semibold text-slate-800">ID externo:</strong>{" "}
                        <span className="font-mono">{booking.externalPaymentId}</span>
                      </p>
                    )}
                  </div>

                  {booking.pixCopyPaste && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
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
                        className="w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-xs text-slate-700"
                      />
                    </div>
                  )}

                 {booking.paymentUrl && (
                <div>
                  {booking.paymentUrl.includes("mock_") ||
                  booking.paymentUrl.includes("sandbox.transfersmile.com") ? (
                    <span className="inline-flex items-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950">
                      Checkout simulado (sem página externa em sandbox)
                    </span>
                  ) : (
                    <a
                      href={booking.paymentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-900 px-4 py-2 text-xs font-bold text-amber-400 transition hover:bg-slate-800"
                    >
                      Abrir checkout em sandbox
                    </a>
                  )}
                </div>
              )}

                  <div className="border-t border-slate-100 pt-4">
                    <p className="mb-2.5 text-xs font-bold text-slate-700">
                      Simular transição no gateway (sandbox)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(["approve", "decline", "cancel", "expire"] as SimulationAction[]).map(
                        (act) => (
                          <button
                            key={act}
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleSimulate(act)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${getSimulateButtonClasses(
                              act
                            )}`}
                          >
                            {act}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={handleSync}
                        className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 transition hover:bg-sky-600 hover:text-white disabled:opacity-50"
                      >
                        Sincronizar (?sync=true)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;