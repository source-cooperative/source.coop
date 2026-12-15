/**
 * @fileoverview Type definitions and schemas for User Session entities.
 *
 * This module defines the core data structures, enums, and Zod schemas used for
 * user session management in the Source Cooperative application.
 *
 * @module types/session
 * @requires zod
 * @requires @asteasolutions/zod-to-openapi
 */

import { Account } from "./account";
import { Membership } from "./membership";
import type { Session } from "@ory/client-fetch";

/**
 * The bearer token a session was verified from (ADR-017). Authorization never
 * reads it: every credential acts with the account's memberships alone. It
 * says which key or which workload acted, for the log of each write.
 */
export type SessionCredential =
  | { kind: "ory"; subject: string }
  | { kind: "proxy"; subject: string }
  | { kind: "api_key"; key_id: string }
  | { kind: "platform"; issuer: string; subject: string };

export interface UserSession {
  identity_id: string | null;
  account?: Account;
  memberships?: Membership[];
  orySession?: Session;
  /** Absent for a cookie session. */
  credential?: SessionCredential;
}
