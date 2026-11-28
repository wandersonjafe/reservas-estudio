import { z } from "zod";

export const createBookingSchema = z.object({
    packageId: z.string().uuid("Selecione um pacote de ensaio válido"),
    sessionDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Data e horário do ensaio inválidos",
    })
    .transform((val) => new Date(val))
    .refine((date) => date > new Date(), {
      message: "A data do ensaio deve ser futura",
    }),
    locationNotes: z
    .string()
    .trim()
    .max(250, "As observações devem ter no máximo 250 caracteres")
    .optional(),
    paymentMethod: z.enum(["PIX", "CREDIT_CARD", "BOLETO"], {
        message: "Selecione um método de pagamento válido",
    }),
customer: z.object({
    name: z.string().trim().min(2, "Nome completo é obrigatório"),
    email: z.string().trim().email("E-mail inválido"),
    document: z
      .string()
      .trim()
      .transform((value) => value.replace(/\D/g, ""))
      .refine((digits) => digits.length === 11 || digits.length === 14, {
        message: "Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido",
      }),
  }),
});

export const bookingIdParamSchema = z.object({
  id: z.string().uuid("ID do agendamento inválido"),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;