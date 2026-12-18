/**
 * @fileoverview Type definitions and schemas for Account entities.
 *
 * This module defines the core data structures, enums, and Zod schemas used for
 * account management in the Source Cooperative application.
 *
 * @module types/account
 * @requires zod
 * @requires @asteasolutions/zod-to-openapi
 */

import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  MIN_ID_LENGTH,
  MAX_ID_LENGTH,
  ID_REGEX,
  MAX_SERVICE_ACCOUNT_ID_LENGTH,
  SERVICE_ACCOUNT_ID_REGEX,
  AccountFlagsSchema,
  MIN_NAME_LENGTH,
  MAX_NAME_LENGTH,
} from "./shared";
import { avatarUrl } from "@/lib/avatar";

extendZodWithOpenApi(z);

export enum AccountType {
  INDIVIDUAL = "individual",
  ORGANIZATION = "organization",
  SERVICE = "service",
}

export const AccountTypeSchema = z
  .nativeEnum(AccountType, {
    errorMap: () => ({ message: "Invalid account type" }),
  })
  .openapi("AccountType");

// Email interface for managing multiple emails per account
export const AccountEmailSchema = z
  .object({
    address: z.string().email(),
    verified: z.boolean(),
    verified_at: z.optional(z.string().datetime()),
    is_primary: z.boolean(),
    added_at: z.string().datetime(),
  })
  .openapi("AccountEmail");

export type AccountEmail = z.infer<typeof AccountEmailSchema>;

export const AccountDomainSchema = z.object({
  domain: z.string(),
  status: z.enum(["unverified", "pending", "verified"]),
  verification_method: z.enum(["dns", "html", "file"]).optional(),
  verification_token: z.string().optional(),
  verified_at: z.string().datetime().optional(),
  created_at: z.string().datetime(),
  expires_at: z.string().datetime().optional(),
});

// Export the type for use in other files
export type AccountDomain = z.infer<typeof AccountDomainSchema>;

// Exported so the edit form's character counter reads the same number the
// validator enforces, rather than a second one written into help text.
export const BIO_MAX_LENGTH = 1024;

const BaseAccountProfileSchema = z.object({
  bio: z
    .preprocess((bio) => {
      if (!bio || typeof bio !== "string") return undefined;
      return bio === "" ? undefined : bio;
    }, z.optional(
      z
        .string()
        .max(BIO_MAX_LENGTH, `Bio must not exceed ${BIO_MAX_LENGTH} characters`)
    ))
    .openapi({ example: "Software Engineer @radiantearth" }),
  location: z
    .preprocess((location) => {
      if (!location || typeof location !== "string") return undefined;
      return location === "" ? undefined : location;
    }, z.optional(z.string().max(128, "Location must not exceed 128 characters")))
    .openapi({ example: "Augsburg, Germany" }),
  profile_image: z.optional(z.string().url()),
  domains: z.optional(z.array(AccountDomainSchema)),
});

const IndividualAccountProfileSchema = BaseAccountProfileSchema.extend({
  orcid: z.optional(z.string()),
});

const OrganizationalAccountProfileSchema = BaseAccountProfileSchema.extend({
  ror_id: z.optional(z.string()),
});

export const AccountProfileSchema = z
  .union([IndividualAccountProfileSchema, OrganizationalAccountProfileSchema])
  .openapi("AccountProfile");

// Base account schema for shared properties
export const BaseAccountSchema = z.object({
  account_id: z
    .string()
    .min(
      MIN_ID_LENGTH,
      `Account ID must be at least ${MIN_ID_LENGTH} characters`
    )
    .max(
      MAX_ID_LENGTH,
      `Account ID must not exceed ${MAX_ID_LENGTH} characters`
    )
    .toLowerCase()
    .regex(
      ID_REGEX,
      "Account ID may not begin or end with a hyphen OR contain consecutive hyphens"
    )
    .openapi({ example: "account-id" }),
  type: z.nativeEnum(AccountType, {
    errorMap: () => ({ message: "Invalid account type" }),
  }),
  name: z.string({
    required_error: "Name is required",
    invalid_type_error: "Name must be a string",
  }),
  emails: z.optional(z.array(AccountEmailSchema)),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  disabled: z.boolean(),
  flags: AccountFlagsSchema,
  metadata_private: z.optional(z.record(z.any())),
  // ponytail: only the `renamed` reason of #694's archived state; the others
  // join the enum when archiving does.
  archived: z.optional(
    z
      .object({
        at: z.string().datetime(),
        by: z.string(),
        reason: z.enum(["renamed"]),
        redirect_to: z.string().optional(),
      })
      .openapi({
        description:
          "Set on an account that no longer exists under this ID. A renamed account names its new ID in `redirect_to`.",
      })
  ),
  renamed_from: z.optional(z.array(z.string())).openapi({
    description:
      "The old IDs that redirect to this account. Renaming it again points them at the new ID, so a redirect is always one step.",
  }),
});
// Individual account schema
export const IndividualAccountSchema = BaseAccountSchema.extend({
  type: z.literal(AccountType.INDIVIDUAL),
  identity_id: z.string().openapi({ example: "identity-id" }),
  metadata_public: IndividualAccountProfileSchema,
}).openapi("IndividualAccount");

export type IndividualAccount = z.infer<typeof IndividualAccountSchema>;

// Only a person signs in. `not: {}` is OpenAPI for a property that is never
// present (the generator insists on a `type`, which `not` makes moot).
const NoIdentitySchema = z.undefined().openapi({ type: "string", not: {} });

// Organizational account schema
export const OrganizationalAccountSchema = BaseAccountSchema.extend({
  type: z.literal(AccountType.ORGANIZATION),
  identity_id: NoIdentitySchema,
  metadata_public: OrganizationalAccountProfileSchema,
}).openapi("OrganizationalAccount");

export type OrganizationalAccount = z.infer<typeof OrganizationalAccountSchema>;

// Service account schema. A machine principal owned by another account: it
// has no Ory identity (it authenticates as a subject it trusts, or with an
// API key) and no
// profile beyond the shared fields.
export const ServiceAccountSchema = BaseAccountSchema.extend({
  account_id: z
    .string()
    .max(MAX_SERVICE_ACCOUNT_ID_LENGTH)
    .regex(SERVICE_ACCOUNT_ID_REGEX, "A service account id is `{owner}--{id}`")
    .openapi({ example: "acme--nightly-sync" }),
  type: z.literal(AccountType.SERVICE),
  identity_id: NoIdentitySchema,
  owner_account_id: z.string().openapi({ example: "owner-account-id" }),
  metadata_public: BaseAccountProfileSchema,
}).openapi("ServiceAccount");

export type ServiceAccount = z.infer<typeof ServiceAccountSchema>;

export const AccountSchema = z
  .discriminatedUnion("type", [
    IndividualAccountSchema,
    OrganizationalAccountSchema,
    ServiceAccountSchema,
  ])
  .openapi("Account");

export type Account = z.infer<typeof AccountSchema>;

export type AccountProfile = z.infer<typeof AccountProfileSchema>;

export const PublicAccountSchema = z
  .object({
    account_id: z.string(),
    type: z.nativeEnum(AccountType),
    name: z.string(),
    disabled: z.boolean(),
    metadata_public: AccountProfileSchema,
    profile_image: z.optional(z.string()).openapi({
      description: "The uploaded profile image, or else a Gravatar.",
    }),
  })
  .openapi("PublicAccount", {
    description:
      "The part of an account anyone may read: no emails, flags, sign-in identity or private metadata.",
  });

// The private keys are typed `never` so a full `Account` doesn't satisfy
// `PublicAccount` structurally: wherever an account crosses to the browser,
// the compiler demands `publicView()`.
export type PublicAccount = z.infer<typeof PublicAccountSchema> & {
  emails?: never;
  flags?: never;
  identity_id?: never;
  metadata_private?: never;
};

export const AccountCreationRequestSchema = z
  .object({
    account_id: z
      .string()
      .min(
        MIN_ID_LENGTH,
        `Account ID must be at least ${MIN_ID_LENGTH} characters`
      )
      .max(
        MAX_ID_LENGTH,
        `Account ID must not exceed ${MAX_ID_LENGTH} characters`
      )
      .toLowerCase()
      .regex(
        ID_REGEX,
        "Account ID may not begin or end with a hyphen OR contain consecutive hyphens"
      )
      .openapi({ example: "account-id" }),
    type: z.nativeEnum(AccountType, {
      errorMap: () => ({ message: "Invalid account type" }),
    }),
    name: z
      .string()
      .min(
        MIN_NAME_LENGTH,
        `Name must be at least ${MIN_NAME_LENGTH} characters`
      )
      .max(
        MAX_NAME_LENGTH,
        `Name must not exceed ${MAX_NAME_LENGTH} characters`
      ),
  })
  .openapi("AccountCreationRequest");

export type AccountCreationRequest = z.infer<
  typeof AccountCreationRequestSchema
>;

/**
 * What the create form posts: the display name, the owner, and the service
 * account's own short id, which the action joins to the owner's id.
 */
export const ServiceAccountCreationRequestSchema =
  AccountCreationRequestSchema.pick({ name: true }).extend({
    local_id: AccountCreationRequestSchema.shape.account_id,
    owner_account_id: z.string(),
  });

export type ServiceAccountCreationRequest = z.infer<
  typeof ServiceAccountCreationRequestSchema
>;

// Type guards
export const isIndividualAccount = (acc: Account): acc is IndividualAccount =>
  acc.type === AccountType.INDIVIDUAL;

export const isOrganizationalAccount = (acc: Account): acc is OrganizationalAccount =>
  acc.type === AccountType.ORGANIZATION;

export const isServiceAccount = (acc: Account): acc is ServiceAccount =>
  acc.type === AccountType.SERVICE;

/**
 * The part of an account anyone may read. Anything that hands an account to
 * the browser hands it this, since a client component's props are serialized
 * into the page whether or not they are rendered.
 */
export function publicView(account: Account): PublicAccount {
  const { account_id, type, name, disabled, metadata_public } = account;
  return { account_id, type, name, disabled, metadata_public, profile_image: avatarUrl(account) };
}
