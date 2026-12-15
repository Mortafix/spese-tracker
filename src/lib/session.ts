import { SignJWT, jwtVerify } from "jose";
import {
  getConfiguredSessionSecret,
  getConfiguredUsername,
  validateProductionConfig,
} from "@/lib/config";

export const SESSION_COOKIE = "expense_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function getSecret() {
  return new TextEncoder().encode(getConfiguredSessionSecret());
}

export async function signSessionToken() {
  return new SignJWT({ sub: getConfiguredUsername() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getSecret());
}

export async function verifySessionToken(token?: string) {
  if (!token) {
    return null;
  }

  try {
    validateProductionConfig();
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
      requiredClaims: ["sub", "exp", "iat"],
    });
    return payload.sub === getConfiguredUsername() ? { username: payload.sub } : null;
  } catch {
    return null;
  }
}
