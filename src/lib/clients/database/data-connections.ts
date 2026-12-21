import { DataConnection } from "@/types";
import { isConditionalCheckFailed } from "./errors";
import {
  PutItemCommand,
  ResourceNotFoundException,
} from "@aws-sdk/client-dynamodb";
import {
  QueryCommand,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { BaseTable, type TransactItem } from "./base";

/**
 * Class for managing data connection operations in DynamoDB
 */
export class DataConnectionsTable extends BaseTable {
  model = "data-connections";

  async fetchById(dataConnectionId: string): Promise<DataConnection | null> {
    try {
      const result = await this.cachedSend(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "data_connection_id = :data_connection_id",
          ExpressionAttributeValues: {
            ":data_connection_id": dataConnectionId,
          },
        })
      );
      return (result.Items?.[0] as DataConnection) ?? null;
    } catch (error) {
      if (error instanceof ResourceNotFoundException) return null;

      this.logError("fetchById", error, { dataConnectionId });
      throw error;
    }
  }

  /**
   * One page of the table, in its own order. With `owner`, only that account's
   * connections, and the unowned ones too when `withUnowned`. DynamoDB applies
   * `limit` before the filter, so a page can hold fewer, even none, while
   * `lastEvaluatedKey` still says where the next one starts.
   */
  async listPage(
    limit: number,
    start?: Record<string, unknown>,
    owner?: string,
    withUnowned = false
  ): Promise<{ connections: DataConnection[]; lastEvaluatedKey?: Record<string, unknown> }> {
    try {
      const result = await this.cachedSend(
        new ScanCommand({
          TableName: this.table,
          ConsistentRead: true,
          Limit: limit,
          ExclusiveStartKey: start,
          // OWNER is a DynamoDB reserved word.
          ...(owner && {
            FilterExpression: withUnowned
              ? "attribute_not_exists(#owner) OR #owner = :owner"
              : "#owner = :owner",
            ExpressionAttributeNames: { "#owner": "owner" },
            ExpressionAttributeValues: { ":owner": owner },
          }),
        })
      );
      return {
        connections: (result.Items ?? []) as DataConnection[],
        lastEvaluatedKey: result.LastEvaluatedKey,
      };
    } catch (error) {
      this.logError("listPage", error);
      throw error;
    }
  }

  // Unsorted: callers order as they need (e.g. the admin page sorts by
  // provider then name). Sorting here would express no useful intent.
  async listAll(): Promise<DataConnection[]> {
    const all: DataConnection[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const page = await this.listPage(1000, start);
      all.push(...page.connections);
      start = page.lastEvaluatedKey;
    } while (start);
    return all;
  }

  async create(dataConnection: DataConnection): Promise<DataConnection> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.table,
          Item: dataConnection,
          // Guard against a concurrent create racing the caller's existence
          // check and silently overwriting a live connection.
          ConditionExpression: "attribute_not_exists(data_connection_id)",
        })
      );
      return dataConnection;
    } catch (error) {
      this.logError("create", error, {
        dataConnectionId: dataConnection.data_connection_id,
      });
      throw error;
    }
  }

  async update(dataConnection: DataConnection): Promise<DataConnection> {
    try {
      // `name` is a DynamoDB reserved word, so it must be aliased. Optional
      // fields that are `undefined` are REMOVEd rather than SET: the document
      // client strips undefined values (removeUndefinedValues), which would
      // otherwise leave the SET expression referencing a missing value.
      const names: Record<string, string> = { "#name": "name" };
      const values: Record<string, unknown> = {
        ":name": dataConnection.name,
        ":read_only": dataConnection.read_only,
        ":allowed_visibilities": dataConnection.allowed_visibilities,
        ":details": dataConnection.details,
      };
      const setClauses = [
        "#name = :name",
        "read_only = :read_only",
        "allowed_visibilities = :allowed_visibilities",
        "details = :details",
      ];
      const removeClauses: string[] = [];

      const optionalFields: Array<[string, unknown]> = [
        ["prefix_template", dataConnection.prefix_template],
        ["required_flag", dataConnection.required_flag],
        ["authentication", dataConnection.authentication],
      ];
      for (const [field, value] of optionalFields) {
        if (value === undefined) {
          removeClauses.push(field);
        } else {
          setClauses.push(`${field} = :${field}`);
          values[`:${field}`] = value;
        }
      }

      let updateExpression = `SET ${setClauses.join(", ")}`;
      if (removeClauses.length > 0) {
        updateExpression += ` REMOVE ${removeClauses.join(", ")}`;
      }

      const result = await this.client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: {
            data_connection_id: dataConnection.data_connection_id,
          },
          // Guard against UpdateItem's upsert semantics resurrecting a row that
          // was deleted concurrently (would otherwise write a partial ghost).
          ConditionExpression: "attribute_exists(data_connection_id)",
          UpdateExpression: updateExpression,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: "ALL_NEW",
        })
      );
      return result.Attributes as DataConnection;
    } catch (error) {
      this.logError("update", error, {
        dataConnectionId: dataConnection.data_connection_id,
      });
      throw error;
    }
  }

  /**
   * Hands a connection to the account `to`, if `from` still owns it. Only the
   * owner changes: the ID is in the subject customers' roles trust.
   */
  ownerItem(data_connection_id: string, from: string, to: string): TransactItem {
    return {
      Update: {
        TableName: this.table,
        Key: { data_connection_id },
        UpdateExpression: "SET #owner = :to",
        ConditionExpression: "#owner = :from",
        ExpressionAttributeNames: { "#owner": "owner" },
        ExpressionAttributeValues: { ":from": from, ":to": to },
      },
    };
  }

  async delete(dataConnectionId: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteCommand({
          TableName: this.table,
          Key: {
            data_connection_id: dataConnectionId,
          },
        })
      );
    } catch (error) {
      this.logError("delete", error, { dataConnectionId });
      throw error;
    }
  }

  // Legacy method for backward compatibility - renamed to upsert
  async upsert(
    dataConnection: DataConnection,
    checkIfExists: boolean = false
  ): Promise<[DataConnection, boolean]> {
    try {
      const command = new PutItemCommand({
        TableName: this.table,
        Item: marshall(dataConnection),
        ConditionExpression: checkIfExists
          ? "attribute_not_exists(data_connection_id)"
          : undefined,
      });

      await this.client.send(command);
      return [dataConnection, true];
    } catch (error) {
      if (isConditionalCheckFailed(error)) {
        return [dataConnection, false];
      }
      this.logError("upsert", error, {
        dataConnectionId: dataConnection.data_connection_id,
      });
      throw error;
    }
  }
}
export const dataConnectionsTable = new DataConnectionsTable({});
