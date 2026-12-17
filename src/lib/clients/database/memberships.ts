import { Membership } from "@/types";
import {
  PutItemCommand,
  ResourceNotFoundException,
} from "@aws-sdk/client-dynamodb";
import { DeleteCommand, QueryCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { BaseTable, type TransactItem } from "./base";

/**
 * A stored membership names its product `repository_id`, as the table's
 * indexes do; everything above this module calls it `product_id`.
 */
export const fromItem = ({ repository_id, ...rest }: Record<string, any>) =>
  ({ ...rest, ...(repository_id ? { product_id: repository_id } : {}) }) as Membership;

export const toItem = ({ product_id, ...rest }: Membership) => ({
  ...rest,
  // DynamoDB doesn't allow an empty string as an index key.
  ...(product_id ? { repository_id: product_id } : {}),
});

/** A side of a membership that names an account. */
type MembershipSide = "membership_account_id" | "account_id";

/**
 * Class for managing membership operations in DynamoDB
 */
export class MembershipsTable extends BaseTable {
  model = "memberships";

  async fetchById(membershipId: string): Promise<Membership | null> {
    try {
      const result = await this.cachedSend(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "membership_id = :membership_id",
          ExpressionAttributeValues: {
            ":membership_id": membershipId,
          },
        })
      );
      return result.Items?.[0] ? fromItem(result.Items[0]) : null;
    } catch (error) {
      if (error instanceof ResourceNotFoundException) return null;

      this.logError("fetchById", error, { membershipId });
      throw error;
    }
  }

  async listByUser(accountId: string): Promise<Membership[]> {
    try {
      const result = await this.cachedSend(
        new QueryCommand({
          TableName: this.table,
          IndexName: "account_id",
          KeyConditionExpression: "account_id = :account_id",
          ExpressionAttributeValues: {
            ":account_id": accountId,
          },
        })
      );
      return result.Items?.map(fromItem) ?? [];
    } catch (error) {
      this.logError("listByUser", error, { accountId });
      throw error;
    }
  }

  /**
   * Fetches all memberships for a given organization account.
   *
   * @param membershipAccountId The account ID of the organization.
   * @param repositoryId Optional repository ID to filter by.
   * @returns A list of memberships.
   */
  // TODO: support pagination
  // TODO: support filtering by state
  async listByAccount(
    membershipAccountId: string,
    repositoryId?: string,
    all: boolean = false,
    bypassCache: boolean = false
  ): Promise<Membership[]> {
    try {
      const query = repositoryId
        ? {
            IndexName: "membership_account_id_repository_id",
            KeyConditionExpression:
              "membership_account_id = :membership_account_id AND repository_id = :repository_id",
            ExpressionAttributeValues: {
              ":membership_account_id": membershipAccountId,
              ":repository_id": repositoryId,
            },
          }
        : all
        ? // If we want all memberships for an org, return records regardless of repository_id
          {
            IndexName: "membership_account_id",
            KeyConditionExpression:
              "membership_account_id = :membership_account_id",
            ExpressionAttributeValues: {
              ":membership_account_id": membershipAccountId,
            },
          }
        : // Otherwise, return only org-level memberships (no repository_id)
          {
            IndexName: "membership_account_id",
            KeyConditionExpression:
              "membership_account_id = :membership_account_id",
            ExpressionAttributeValues: {
              ":membership_account_id": membershipAccountId,
            },
            FilterExpression: "attribute_not_exists(repository_id)",
          };
      const command = new QueryCommand({
        TableName: this.table,
        ...query,
      });
      // Destructive callers pass bypassCache to avoid acting on a stale
      // request-scoped read that could miss recently-created memberships.
      const result = bypassCache
        ? await this.client.send(command)
        : await this.cachedSend(command);
      return result.Items?.map(fromItem) ?? [];
    } catch (error) {
      this.logError("listByAccount", error, {
        membershipAccountId,
        repositoryId,
      });
      throw error;
    }
  }

  async create(membership: Membership): Promise<Membership> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.table,
          Item: toItem(membership),
        })
      );
      return membership;
    } catch (error) {
      this.logError("create", error, {
        membershipId: membership.membership_id,
      });
      throw error;
    }
  }

  async update(membership: Membership): Promise<Membership> {
    try {
      // Build UpdateExpression - only include repository_id if it exists
      const updateParts = [
        "account_id = :account_id",
        "membership_account_id = :membership_account_id",
        "#role = :role",
        "#state = :state",
        "state_changed = :state_changed",
      ];

      const expressionAttributeValues: Record<string, any> = {
        ":account_id": membership.account_id,
        ":membership_account_id": membership.membership_account_id,
        ":role": membership.role,
        ":state": membership.state,
        ":state_changed": membership.state_changed,
      };

      // Only include repository_id if it exists
      if (membership.product_id !== undefined) {
        updateParts.push("repository_id = :repository_id");
        expressionAttributeValues[":repository_id"] = membership.product_id;
      }

      const result = await this.client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: {
            membership_id: membership.membership_id,
          },
          UpdateExpression: `SET ${updateParts.join(", ")}`,
          ExpressionAttributeNames: {
            "#role": "role", // role is a reserved word in DynamoDB
            "#state": "state", // state is also a reserved word in DynamoDB
          },
          ExpressionAttributeValues: expressionAttributeValues,
          ReturnValues: "ALL_NEW",
        })
      );
      return fromItem(result.Attributes ?? {});
    } catch (error) {
      this.logError("update", error, {
        membershipId: membership.membership_id,
      });
      throw error;
    }
  }

  /**
   * Moves sides of a membership from account `from` to `to`: the account it
   * is of (`membership_account_id`), the member (`account_id`), or both, for
   * a person who is a member of their own product. Both go in one write,
   * because a transaction may not touch an item twice.
   */
  moveItem(
    membership_id: string,
    from: string,
    to: string,
    sides: MembershipSide | MembershipSide[] = "membership_account_id"
  ): TransactItem {
    const names = [sides].flat().map((side, i) => [`#side${i}`, side] as const);
    return {
      Update: {
        TableName: this.table,
        Key: { membership_id },
        UpdateExpression: `SET ${names.map(([n]) => `${n} = :to`).join(", ")}`,
        ConditionExpression: names.map(([n]) => `${n} = :from`).join(" AND "),
        ExpressionAttributeNames: Object.fromEntries(names),
        ExpressionAttributeValues: { ":from": from, ":to": to },
      },
    };
  }

  async delete(membershipId: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteCommand({
          TableName: this.table,
          Key: { membership_id: membershipId },
        })
      );
    } catch (error) {
      this.logError("delete", error, { membershipId });
      throw error;
    }
  }

  async deleteByProduct(account_id: string, product_id: string): Promise<void> {
    try {
      const memberships = await this.listByAccount(
        account_id,
        product_id,
        false,
        true
      );
      await Promise.all(memberships.map((m) => this.delete(m.membership_id)));
    } catch (error) {
      this.logError("deleteByProduct", error, { account_id, product_id });
      throw error;
    }
  }
}
export const membershipsTable = new MembershipsTable({});
