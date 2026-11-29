import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { PagsmileGatewayService, PaymentGatewayError } from "../services/payment-gateway.service";

describe("PagsmileGatewayService", () => {
  beforeEach(() => {
    process.env.PAYMENT_GATEWAY_MOCK = "true";
    process.env.PAYMENT_GATEWAY_URL = "https://sandbox.transfersmile.com";
  });

  it("deve criar cobrança PIX em modo mock com status PENDING e código copia e cola", async () => {
    const service = new PagsmileGatewayService();
    const result = await service.createPayment({
      amountInCents: 45000,
      description: "Ensaio Retrato Essencial",
      customerName: "Wanderson Teste",
      customerEmail: "wanderson@exemplo.com",
      reference: "BOOKING-123",
      paymentMethod: "PIX",
    });

    assert.equal(result.status, "PENDING");
    assert.ok(result.externalPaymentId.startsWith("mock_"));
    assert.ok(typeof result.pixCopyPaste === "string" && result.pixCopyPaste.length > 0);
  });

  it("deve lançar PaymentGatewayError com statusCode 400 se amountInCents for zero ou negativo", async () => {
    const service = new PagsmileGatewayService();

    await assert.rejects(
      () =>
        service.createPayment({
          amountInCents: 0,
          description: "Teste inválido",
          customerName: "Cliente",
          customerEmail: "cliente@exemplo.com",
          reference: "BOOKING-0",
          paymentMethod: "PIX",
        }),
      (err: unknown) =>
        err instanceof PaymentGatewayError && err.statusCode === 400
    );
  });

  it("deve mapear corretamente as ações de simulação (approve, decline, cancel, expire)", async () => {
    const service = new PagsmileGatewayService();

    const approved = await service.simulateAction("pay_1", "PIX", "approve");
    const declined = await service.simulateAction("pay_2", "CREDIT_CARD", "decline");
    const canceled = await service.simulateAction("pay_3", "BOLETO", "cancel");
    const expired = await service.simulateAction("pay_4", "PIX", "expire");

    assert.equal(approved.status, "PAID");
    assert.equal(declined.status, "FAILED");
    assert.equal(canceled.status, "CANCELED");
    assert.equal(expired.status, "EXPIRED");
  });
});