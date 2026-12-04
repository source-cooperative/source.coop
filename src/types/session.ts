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
 * A pipeline run that proved, with its GitHub Actions token, that it is the
 * one repository the catalog trusts. It has no account, so it may do what an
 * anonymous caller may, plus whatever an operation grants a pipeline by name.
 */
export interface Pipeline {
  /** `owner/repo`. */
  repository: string;
  /** What the audit log names: `pipeline:github:owner/repo`. */
  actor: string;
}

export interface UserSession {
  identity_id: string | null;
  pipeline?: Pipeline;
  account?: Account;
  memberships?: Membership[];
  orySession?: Session;
}
