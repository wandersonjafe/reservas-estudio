import type {
  Booking,
  BookingStatusFilter,
  CreateBookingPayload,
  LoginPayload,
  LoginResponse,
  PhotoPackage,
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

export async function loginAdmin(payload: LoginPayload): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<LoginResponse>(response);
}

export async function fetchBookings(
  token: string,
  filters?: { status?: BookingStatusFilter; date?: string }
): Promise<Booking[]> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== "ALL") {
    params.set("status", filters.status);
  }
  if (filters?.date) {
    params.set("date", filters.date);
  }

  const queryString = params.toString();
  const url = `${API_BASE_URL}/bookings${queryString ? `?${queryString}` : ""}`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseResponse<Booking[]>(response);
}

export async function updateBookingSchedule(
  id: string,
  sessionDate: string,
  token: string
): Promise<Booking> {
  const response = await fetch(`${API_BASE_URL}/bookings/${id}/schedule`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ sessionDate }),
  });
  return parseResponse<Booking>(response);
}