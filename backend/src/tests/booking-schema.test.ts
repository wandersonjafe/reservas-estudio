import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createBookingSchema, bookingIdParamSchema } from "../schemas/booking.schema";

describe("Validação de agendamento (booking.schema)", () => {
  it("deve aceitar dados válidos, converter sessionDate e limpar CPF com pontuação", () => {
    const futureDate = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();

    const parsed = createBookingSchema.safeParse({
      packageId: "550e8400-e29b-41d4-a716-446655440000",
      sessionDate: futureDate,
      locationNotes: "  Estúdio luz natural  ",
      paymentMethod: "PIX",
      customer: {
        name: "Wanderson Teste",
        email: "wanderson@exemplo.com",
        document: "123.456.789-01",
      },
    });

    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.ok(parsed.data.sessionDate instanceof Date);
      assert.equal(parsed.data.locationNotes, "Estúdio luz natural");
      assert.equal(parsed.data.customer.document, "12345678901");
    }
  });

  it("deve rejeitar data no passado, método inválido ou documento incorreto", () => {
    const pastDate = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();

    const parsed = createBookingSchema.safeParse({
      packageId: "nao-e-uuid",
      sessionDate: pastDate,
      paymentMethod: "CRYPTO",
      customer: {
        name: "A",
        email: "email-invalido",
        document: "123",
      },
    });

    assert.equal(parsed.success, false);
  });

  it("deve validar UUID no bookingIdParamSchema", () => {
    assert.equal(
      bookingIdParamSchema.safeParse({ id: "550e8400-e29b-41d4-a716-446655440000" }).success,
      true
    );
    assert.equal(bookingIdParamSchema.safeParse({ id: "123" }).success, false);
  });
});