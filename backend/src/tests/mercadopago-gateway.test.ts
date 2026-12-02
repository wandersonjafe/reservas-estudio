import "dotenv/config";
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { MercadoPagoGatewayService } from "../services/mercadopago-gateway.service";
import { PaymentGatewayError } from "../services/payment-gateway.service";

const realToken = process.env.MP_ACCESS_TOKEN;

function buildInput(overrides: Record<string, unknown> = {}) {
  return {
    amountInCents: 25000,
    description: "Reserva Retrato Essencial",
    customerName: "Maria da Silva",
    customerEmail: "maria@exemplo.com",
    reference: `teste-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    paymentMethod: "PIX" as const,
    ...overrides,
  };
}

describe("MercadoPagoGatewayService (sem mocks)", () => {
  afterEach(() => {
    if (realToken === undefined) {
      delete process.env.MP_ACCESS_TOKEN;
    } else {
      process.env.MP_ACCESS_TOKEN = realToken;
    }
  });

  it("rejeita valor zero ou negativo com statusCode 400", async () => {
    await assert.rejects(
      () => new MercadoPagoGatewayService().createPayment(buildInput({ amountInCents: 0 })),
      (err: unknown) =>
        err instanceof PaymentGatewayError && err.statusCode === 400
    );
  });

  it("rejeita métodos que não sejam PIX com statusCode 400", async () => {
    await assert.rejects(
      () =>
        new MercadoPagoGatewayService().createPayment(
          buildInput({ paymentMethod: "BOLETO" })
        ),
      (err: unknown) =>
        err instanceof PaymentGatewayError && err.statusCode === 400
    );
  });

  it("falha com statusCode 500 quando o token não está configurado", async () => {
    delete process.env.MP_ACCESS_TOKEN;

    await assert.rejects(
      () => new MercadoPagoGatewayService().createPayment(buildInput()),
      (err: unknown) =>
        err instanceof PaymentGatewayError && err.statusCode === 500
    );
  });

  it("converte a recusa real do Mercado Pago a um token inválido em erro 502", async () => {
    process.env.MP_ACCESS_TOKEN = "TOKEN-INVALIDO-PARA-TESTE";

    await assert.rejects(
      () => new MercadoPagoGatewayService().createPayment(buildInput()),
      (err: unknown) =>
        err instanceof PaymentGatewayError && err.statusCode === 502
    );
  });

  it(
    "integração real: cria um Pix no sandbox e consulta a mesma ordem",
    { skip: realToken ? false : "MP_ACCESS_TOKEN não configurado" },
    async () => {
      const service = new MercadoPagoGatewayService();

      // Primeiro nome "APRO" faz o sandbox simular pagamento aprovado.
      const created = await service.createPayment(
        buildInput({ customerName: "APRO Teste" })
      );

      assert.ok(created.externalPaymentId.startsWith("ORD"));
      assert.ok(created.pixCopyPaste && created.pixCopyPaste.length > 0);
      assert.ok(["PENDING", "PAID"].includes(created.status));

      const fetched = await service.getPayment(created.externalPaymentId, "PIX");

      assert.equal(fetched.externalPaymentId, created.externalPaymentId);
      assert.ok(["PENDING", "PAID"].includes(fetched.status));
    }
  );
});