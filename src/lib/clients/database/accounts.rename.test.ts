/** @jest-environment node */
import { AccountType, type Account } from "@/types";
import { AccountsTable } from "./accounts";

const table = new AccountsTable({ client: {} as never, trusts: {} as never });

describe("renameItems", () => {
  const person = {
    account_id: "ada",
    type: AccountType.INDIVIDUAL,
    identity_id: "ory-1",
  } as unknown as Account;
  const [create, archive] = table.renameItems(person, "ada-l", "admin", ["ada"]);

  it("creates the new account only if its ID is free or redirects here, keeping the sign-in identity", () => {
    expect(create.Put).toMatchObject({
      Item: { account_id: "ada-l", identity_id: "ory-1", renamed_from: ["ada"] },
      ConditionExpression: "attribute_not_exists(account_id) OR archived.redirect_to = :from",
      ExpressionAttributeValues: { ":from": "ada" },
    });
  });

  it("marks the old record renamed and takes it out of sign-in lookup", () => {
    expect(archive.Update).toMatchObject({
      Key: { account_id: "ada" },
      UpdateExpression: expect.stringContaining("REMOVE identity_id"),
      ExpressionAttributeValues: {
        ":archived": expect.objectContaining({ reason: "renamed", redirect_to: "ada-l", by: "admin" }),
      },
    });
  });
});

describe("redirectItem and deleteRenamedItem", () => {
  it("only repoint or delete a record that still redirects where expected", () => {
    expect(table.redirectItem("tge", "tge-labs", "tg").Update).toMatchObject({
      ConditionExpression: "archived.redirect_to = :from",
      ExpressionAttributeValues: { ":from": "tge-labs", ":to": "tg" },
    });
    expect(table.deleteRenamedItem("tge-labs", "tg").Delete).toMatchObject({
      Key: { account_id: "tge-labs" },
      ConditionExpression: "archived.redirect_to = :to",
    });
  });
});
