import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jwt from "jsonwebtoken";
import { Request, Response } from "express";
import { ensureAuthenticated } from "../middlewares/ensure-authenticated";

function createMockResponse() {
  let statusCode = 200;
  let body: unknown;

  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe("Middleware ensureAuthenticated", () => {
  const secret = "test-jwt-secret";

  it("deve retornar 401 se o cabeçalho Authorization estiver ausente", () => {
    process.env.JWT_SECRET = secret;
    const req = {
      header: () => undefined,
    } as unknown as Request;
    const { res, getStatus } = createMockResponse();
    let nextCalled = false;

    ensureAuthenticated(req, res, () => {
      nextCalled = true;
    });

    assert.equal(getStatus(), 401);
    assert.equal(nextCalled, false);
  });

  it("deve retornar 401 se o token JWT for inválido", () => {
    process.env.JWT_SECRET = secret;
    const req = {
      header: () => "Bearer token-invalido",
    } as unknown as Request;
    const { res, getStatus } = createMockResponse();
    let nextCalled = false;

    ensureAuthenticated(req, res, () => {
      nextCalled = true;
    });

    assert.equal(getStatus(), 401);
    assert.equal(nextCalled, false);
  });

  it("deve preencher req.user e chamar next() quando o token JWT for válido", () => {
    process.env.JWT_SECRET = secret;
    const token = jwt.sign(
      { sub: "admin", email: "admin@estudio.com", role: "ADMIN" },
      secret,
      { expiresIn: "1h" }
    );
    const req = {
      header: () => `Bearer ${token}`,
    } as unknown as Request;
    const { res, getStatus } = createMockResponse();
    let nextCalled = false;

    ensureAuthenticated(req, res, () => {
      nextCalled = true;
    });

    assert.equal(getStatus(), 200);
    assert.equal(nextCalled, true);
    assert.deepEqual(req.user, {
      id: "admin",
      email: "admin@estudio.com",
      role: "ADMIN",
    });
  });
});