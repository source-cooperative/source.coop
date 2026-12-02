import { Text } from "@radix-ui/themes";
import { DisplayNameLink } from "@/components/core/AccountLinks";
import type { PublicAccount } from "@/types";

/**
 * Who made a change: an account, shown with its card on hover, or the
 * catalog pipeline, or an id that no longer resolves, as plain text.
 */
export function ActorName({
  id,
  accounts,
}: {
  id: string;
  accounts: Record<string, PublicAccount>;
}) {
  const account = accounts[id];
  if (account) return <DisplayNameLink account={account} />;
  return <Text>{id.startsWith("pipeline:") ? "Catalog pipeline" : id}</Text>;
}
