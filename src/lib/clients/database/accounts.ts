import { isIndividualAccount, isOrganizationalAccount, isServiceAccount } from "@/types";
import { isConditionalCheckFailed } from "./errors";
import {
  QueryCommand,
  ScanCommand,
  type ScanCommandOutput,
  UpdateCommand,
  TransactWriteCommand,
  PutCommand,
  BatchGetCommand,
} from "@aws-sdk/lib-dynamodb";
import { ResourceNotFoundException } from "@aws-sdk/client-dynamodb";
import {
  type Account,
  AccountType,
  type IndividualAccount,
  type Membership,
  type ServiceAccount,
} from "@/types";

import { BaseTable, type TransactItem } from "./base";
import { AccountTrustsTable, accountTrustsTable, identityKey } from "./account-trusts";
import { membershipsTable, toItem } from "./memberships";
import { LOGGER } from "@/lib/logging";

/**
 * What a type-ahead picker needs to introduce an account: enough to render the
 * same identity block the profile hover card shows. Public fields only.
 */
export interface AccountSuggestion {
  account_id: string;
  name: string;
  /** So a picker can say which of its suggestions are machines. */
  type: AccountType;
  profile_image?: string;
  /** Present only when the search asked for disabled accounts. */
  disabled?: true;
}

export class AccountsTable extends BaseTable {
  model = "accounts";
  private readonly trusts: AccountTrustsTable;

  constructor({
    trusts,
    ...base
  }: {
    trusts?: AccountTrustsTable;
  } & ConstructorParameters<typeof BaseTable>[0] = {}) {
    super(base);
    this.trusts = trusts ?? accountTrustsTable;
  }

  async fetchById(account_id: string): Promise<Account | null> {
    try {
      LOGGER.debug(`Trying to fetch account for ID`, {
        operation: "AccountsTable.fetchById",
        context: "database operation",
        metadata: { account_id },
      });
      const result = await this.cachedSend(
        new QueryCommand({
          TableName: this.table,
          ExpressionAttributeValues: {
            ":account_id": account_id,
          },
          KeyConditionExpression: "account_id = :account_id",
        })
      );

      // Non-mutating last-item access: the response may be a shared, request-
      // cached object, so we must not `.pop()` (which would empty it).
      const account = result.Items?.at(-1);

      if (!account) return null;

      LOGGER.debug(`Found account by ID`, {
        operation: "AccountsTable.fetchById",
        context: "database operation",
        metadata: { account_id, account },
      });
      return account as Account;
    } catch (error) {
      if (error instanceof ResourceNotFoundException) return null;

      this.logError("fetchById", error, { account_id });
      throw error;
    }
  }

  async fetchManyByIds(
    account_ids: string[],
    batchSize = 100
  ): Promise<Account[]> {
    const accountBatches: Account[] = [];

    // Remove duplicates
    account_ids = [...new Set(account_ids)];

    for (let i = 0; i < account_ids.length; i += batchSize) {
      const batch = account_ids.slice(i, i + batchSize);
      const batchRequest = {
        RequestItems: {
          [this.table]: {
            Keys: batch.map((account_id) => ({ account_id })),
          },
        },
      };

      LOGGER.debug(
        `DB: Fetching ${batch.length} accounts: ${batch.join(", ")}`,
        {
          operation: "AccountsTable.fetchManyByIds",
          context: "database operation",
          metadata: { batch },
        }
      );
      const result = await this.cachedSend(new BatchGetCommand(batchRequest));
      if (result.Responses?.[this.table]) {
        accountBatches.push(...(result.Responses[this.table] as Account[]));
      }
    }

    return accountBatches;
  }

  async fetchByOryId(identity_id: string): Promise<IndividualAccount | null> {
    try {
      LOGGER.debug(`Trying to fetch account by Ory ID`, {
        operation: "AccountsTable.fetchByOryId",
        context: "database operation",
        metadata: { identity_id },
      });
      const result = await this.cachedSend(
        new QueryCommand({
          TableName: this.table,
          IndexName: "identity_id",
          KeyConditionExpression: "identity_id = :identity_id",
          ExpressionAttributeValues: {
            ":identity_id": identity_id,
          },
        })
      );

      const account = result.Items?.filter((item) =>
        isIndividualAccount(item as Account)
      )?.at(-1);

      if (!account) return null;

      LOGGER.debug(`Found account by Ory ID`, {
        operation: "AccountsTable.fetchByOryId",
        context: "database operation",
        metadata: { identity_id, account },
      });
      return account as IndividualAccount;
    } catch (error) {
      if (error instanceof ResourceNotFoundException) return null;

      this.logError("fetchByOryId", error, { identity_id });
      throw error;
    }
  }

  /**
   * Creates an account, failing if `account_id` is already taken.
   *
   * `account_id` is the table's partition key, so an unconditioned `PutCommand`
   * would *replace* an existing row rather than fail. `account_id` is chosen by
   * the caller at signup and never checked for availability beforehand, so the
   * conditional write is what keeps one account from being written over another
   * -- including one bound to a different `identity_id`.
   *
   * Throws `ConditionalCheckFailedException` when the id is taken; callers that
   * accept a user-supplied id should catch it and report the collision rather
   * than surfacing a server error.
   */
  /**
   * Substring match over the accounts that can be made a member: individuals,
   * plus the service accounts owned by `memberOf` when it is given. For
   * type-ahead pickers. Returns only publicly visible identity fields --
   * `profile_image` comes from `metadata_public` and is what profile pages
   * already render. Deliberately no email: the Gravatar fallback used elsewhere
   * would leak an address hash for every account a search happens to match.
   *
   * ponytail: full table scan filtered app-side. DynamoDB has no
   * case-insensitive `contains()` and this table has no search index, so
   * matching on `name` any other way means denormalizing a lowercased
   * `search_text` field (as `products` does) and backfilling it. Fine at the
   * current account count; do that — or move to a search service — if the
   * scans start to hurt.
   */
  async searchMemberCandidates(
    query: string,
    memberOf?: string,
    { limit = 10, includeDisabled = false } = {}
  ): Promise<AccountSuggestion[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const matches: AccountSuggestion[] = [];
    let lastEvaluatedKey: Record<string, any> | undefined = undefined;

    do {
      // Annotated because the paging assignment below otherwise makes the
      // inferred type of `result` depend on itself.
      const result: ScanCommandOutput = await this.cachedSend(
        new ScanCommand({
          TableName: this.table,
          ProjectionExpression:
            "account_id, #name, #type, disabled, archived, owner_account_id, metadata_public.profile_image",
          ExpressionAttributeNames: { "#name": "name", "#type": "type" },
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );

      for (const item of (result.Items ?? []) as Account[]) {
        const eligible =
          isIndividualAccount(item) ||
          (isServiceAccount(item) &&
            memberOf !== undefined &&
            item.owner_account_id === memberOf);
        // A renamed account's old ID is no one to invite.
        if (!eligible || item.archived) continue;
        if (item.disabled && !includeDisabled) continue;
        const name = item.name ?? "";
        if (!item.account_id.includes(q) && !name.toLowerCase().includes(q))
          continue;
        matches.push({
          account_id: item.account_id,
          name,
          type: item.type,
          profile_image: item.metadata_public?.profile_image,
          ...(item.disabled && { disabled: true }),
        });
        if (matches.length >= limit) return matches;
      }

      lastEvaluatedKey = result.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    return matches;
  }

  async create(account: Account): Promise<Account> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.table,
          Item: account,
          ConditionExpression: "attribute_not_exists(account_id)",
        })
      );
    } catch (error) {
      if (!isConditionalCheckFailed(error)) {
        this.logError("create", error, { account_id: account.account_id });
      }
      throw error;
    }

    return account;
  }

  /**
   * Creates an account with the membership that makes someone its owner, in
   * one transaction. Written apart, an owner row could outlive a failed
   * account write and make its person an owner of whoever takes the ID next.
   * The membership's ID is the idempotency token, so the SDK's retry of a
   * write that landed but timed out replays it rather than failing on the
   * now-taken ID.
   */
  async createWithOwner(account: Account, owner: Membership): Promise<Account> {
    try {
      await this.client.send(
        new TransactWriteCommand({
          ClientRequestToken: owner.membership_id,
          TransactItems: [
            {
              Put: {
                TableName: this.table,
                Item: account,
                ConditionExpression: "attribute_not_exists(account_id)",
              },
            },
            { Put: { TableName: membershipsTable.table, Item: toItem(owner) } },
          ],
        })
      );
    } catch (error) {
      if (!isConditionalCheckFailed(error)) {
        this.logError("createWithOwner", error, { account_id: account.account_id });
      }
      throw error;
    }
    return account;
  }

  async update(account: Account): Promise<Account> {
    const updateParts: string[] = [];
    const expressionAttributeValues: Record<string, any> = {};

    // Always update these core fields
    updateParts.push("#type = :type", "updated_at = :updated_at");
    expressionAttributeValues[":type"] = account.type;
    expressionAttributeValues[":updated_at"] = new Date().toISOString();
    const expressionAttributeNames: Record<string, string> = {
      "#type": "type", // type is a reserved word in DynamoDB
    };

    // Conditionally add fields that might be undefined
    if (account.name !== undefined) {
      updateParts.push("#name = :name");
      expressionAttributeValues[":name"] = account.name;
      expressionAttributeNames["#name"] = "name"; // name is a reserved word in DynamoDB
    }

    if (account.emails !== undefined) {
      updateParts.push("emails = :emails");
      expressionAttributeValues[":emails"] = account.emails;
    }

    if (account.disabled !== undefined) {
      updateParts.push("disabled = :disabled");
      expressionAttributeValues[":disabled"] = account.disabled;
    }

    if (account.flags !== undefined) {
      updateParts.push("flags = :flags");
      expressionAttributeValues[":flags"] = account.flags;
    }

    if (account.metadata_public !== undefined) {
      updateParts.push("metadata_public = :metadata_public");
      expressionAttributeValues[":metadata_public"] = account.metadata_public;
    }

    if (account.metadata_private !== undefined) {
      updateParts.push("metadata_private = :metadata_private");
      expressionAttributeValues[":metadata_private"] = account.metadata_private;
    }

    // Only include identity_id if it exists (for Individual accounts)
    const identityId =
      account.identity_id || account.metadata_private?.identity_id;
    if (identityId) {
      updateParts.push("identity_id = :identity_id");
      expressionAttributeValues[":identity_id"] = identityId;
    }

    const result = await this.client.send(
      new UpdateCommand({
        TableName: this.table,
        Key: {
          account_id: account.account_id,
        },
        UpdateExpression: `SET ${updateParts.join(", ")}`,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        ReturnValues: "ALL_NEW",
      })
    );

    return result.Attributes as Account;
  }

  /**
   * The two writes that start a rename: the account under its new ID, which
   * must be free, and the old record marked as renamed to it. The old record
   * loses `identity_id`, so a person's sign-in finds only the new one. The new
   * record lists `renamed_from`, the old IDs that redirect to it.
   */
  renameItems(
    account: Account,
    new_account_id: string,
    by: string,
    renamed_from: string[]
  ): TransactItem[] {
    const at = new Date().toISOString();
    return [
      {
        Put: {
          TableName: this.table,
          Item: {
            ...account,
            account_id: new_account_id,
            updated_at: at,
            renamed_from: renamed_from.length ? renamed_from : undefined,
          },
          // A record that only redirects here is an old ID of this account,
          // which it may take back.
          ConditionExpression: "attribute_not_exists(account_id) OR archived.redirect_to = :from",
          ExpressionAttributeValues: { ":from": account.account_id },
        },
      },
      {
        Update: {
          TableName: this.table,
          Key: { account_id: account.account_id },
          UpdateExpression: "SET archived = :archived, updated_at = :at REMOVE identity_id",
          ConditionExpression: "attribute_exists(account_id) AND attribute_not_exists(archived)",
          ExpressionAttributeValues: {
            ":archived": { at, by, reason: "renamed", redirect_to: new_account_id },
            ":at": at,
          },
        },
      },
    ];
  }

  /** Points an old ID that redirected to `from` at `to` instead. */
  redirectItem(account_id: string, from: string, to: string): TransactItem {
    return {
      Update: {
        TableName: this.table,
        Key: { account_id },
        UpdateExpression: "SET archived.redirect_to = :to",
        ConditionExpression: "archived.redirect_to = :from",
        ExpressionAttributeValues: { ":from": from, ":to": to },
      },
    };
  }

  /** Deletes a record renamed to `to`, which frees its ID. */
  deleteRenamedItem(account_id: string, to: string): TransactItem {
    return {
      Delete: {
        TableName: this.table,
        Key: { account_id },
        ConditionExpression: "archived.redirect_to = :to",
        ExpressionAttributeValues: { ":to": to },
      },
    };
  }

  /** The service accounts owned by `owner_account_id`. */
  async listByOwner(owner_account_id: string): Promise<ServiceAccount[]> {
    const result = await this.cachedSend(
      new QueryCommand({
        TableName: this.table,
        IndexName: "owner_account_id",
        KeyConditionExpression: "owner_account_id = :owner_account_id",
        ExpressionAttributeValues: { ":owner_account_id": owner_account_id },
      })
    );
    return (result.Items ?? []).filter((item) =>
      isServiceAccount(item as Account)
    ) as ServiceAccount[];
  }

  /**
   * Removes the account and its trusts together. A trust that outlived its
   * account would be a dangling grant, so the row goes in the same transaction
   * as its trusts — the last one, when there are more than a transaction
   * holds, so a failure part-way leaves an account with fewer trusts and never
   * trusts without an account. The trusts are read fresh: a memoized list from
   * earlier in the request could predate one of them.
   */
  async delete(account_id: string): Promise<void> {
    const trusts = await this.trusts.listByAccount(account_id, true);
    const deletes = [
      ...trusts.map((t) => ({
        Delete: {
          TableName: this.trusts.table,
          Key: { account_id, identity: identityKey(t.issuer, t.subject) },
        },
      })),
      { Delete: { TableName: this.table, Key: { account_id } } },
    ];
    const TRANSACTION_ITEMS = 100; // DynamoDB's ceiling per TransactWriteItems
    for (let i = 0; i < deletes.length; i += TRANSACTION_ITEMS) {
      await this.client.send(
        new TransactWriteCommand({ TransactItems: deletes.slice(i, i + TRANSACTION_ITEMS) })
      );
    }
  }
}

export { isIndividualAccount, isOrganizationalAccount, isServiceAccount };

// Export a singleton instance
export const accountsTable = new AccountsTable({});
