import type {
  Booking,
  CreateBookingPayload,
  PhotoPackage,
  SimulationAction,
} from "../types/booking";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3333/api";

async function parseResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = Array.isArray(data.errors)
      ? data.errors.map((e: { message: string }) => e.message).join(" | ")
      : "";
    throw new Error(detail || data.message || "Erro na comunicação com a API.");
  }

  return data as T;
}

export async function fetchPackages(): Promise<PhotoPackage[]> {
  const response = await fetch(`${API_BASE_URL}/packages`);
  return parseResponse<PhotoPackage[]>(response);
}

export async function createBooking(
  payload: CreateBookingPayload
): Promise<Booking> {
  const response = await fetch(`${API_BASE_URL}/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<Booking>(response);
}

export async function getBookingById(
  id: string,
  sync = false
): Promise<Booking> {
  const query = sync ? "?sync=true" : "";
  const response = await fetch(`${API_BASE_URL}/bookings/${id}${query}`);
  return parseResponse<Booking>(response);
}

export async function simulateBookingAction(
  id: string,
  action: SimulationAction
): Promise<Booking> {
  const response = await fetch(`${API_BASE_URL}/bookings/${id}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  return parseResponse<Booking>(response);
}