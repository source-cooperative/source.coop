"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Code, Dialog, Flex, Text, TextField } from "@radix-ui/themes";
import { ExclamationTriangleIcon, LockClosedIcon } from "@radix-ui/react-icons";
import { DangerZone } from "@/components/core/DangerZone";
import { Count } from "@/components/core/Hint";
import { renameAccount } from "@/lib/actions/account";
import { editAccountManageUrl } from "@/lib/urls";
import type { RenamePlan } from "@/lib/operations/accounts";

interface RenameAccountProps {
  accountId: string;
  /** What the rename would move, and why it can't happen, if it can't. */
  plan: RenamePlan;
}

const plural = (n: number, one: string) => (
  <>
    <Count n={n} /> {n === 1 ? one : `${one}s`}
  </>
);

/** Gives an organization a new ID, after the admin types the old one to confirm. */
export function RenameAccount({ accountId, plan }: RenameAccountProps) {
  const [open, setOpen] = useState(false);
  const [newId, setNewId] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const ready = newId.trim() !== "" && confirmText === accountId;

  const onOpenChange = (next: boolean) => {
    if (isPending) return;
    setOpen(next);
    if (!next) {
      setNewId("");
      setConfirmText("");
      setError(null);
    }
  };

  const rename = () => {
    setError(null);
    startTransition(async () => {
      const result = await renameAccount(accountId, newId.trim().toLowerCase());
      if (result.success) router.push(editAccountManageUrl(result.account_id));
      else setError(result.error);
    });
  };

  return (
    <DangerZone
      title="Rename this account"
      description={
        <>
          Moves the account to a new ID with its {plural(plan.products, "product")},{" "}
          {plural(plan.memberships, "membership")} and {plural(plan.data_connections, "data connection")}.
          No object in storage moves. The old ID stays taken, and its pages and API URLs redirect to
          the new one.
        </>
      }
      note={
        plan.blocked && (
          <Flex align="center" gap="1">
            <LockClosedIcon width="14" height="14" color="var(--red-11)" />
            <Text size="1" color="red">
              {plan.blocked}
            </Text>
          </Flex>
        )
      }
      action={
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
          <Dialog.Trigger>
            <Button color="red" variant="soft" disabled={!!plan.blocked}>
              Rename account
            </Button>
          </Dialog.Trigger>
          <Dialog.Content maxWidth="520px">
            <Dialog.Title>Rename {accountId}</Dialog.Title>
            <Dialog.Description size="2" mb="4">
              Links to <Code>{accountId}</Code> keep working. Only an admin can take the old ID
              back.
            </Dialog.Description>
            <Flex direction="column" gap="4">
              <label>
                <Text as="div" size="2" mb="1" weight="medium">
                  New account ID
                </Text>
                <TextField.Root
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                  disabled={isPending}
                  autoComplete="off"
                />
              </label>
              <label>
                <Text as="div" size="2" mb="1">
                  To confirm, type <Code>{accountId}</Code>
                </Text>
                <TextField.Root
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={accountId}
                  disabled={isPending}
                  autoComplete="off"
                />
              </label>
              {error && (
                <Callout.Root color="red">
                  <Callout.Icon>
                    <ExclamationTriangleIcon />
                  </Callout.Icon>
                  <Callout.Text>{error}</Callout.Text>
                </Callout.Root>
              )}
            </Flex>
            <Flex gap="3" mt="5" justify="end">
              <Dialog.Close>
                <Button variant="soft" color="gray" disabled={isPending}>
                  Cancel
                </Button>
              </Dialog.Close>
              <Button color="red" onClick={rename} disabled={!ready} loading={isPending}>
                Rename
              </Button>
            </Flex>
          </Dialog.Content>
        </Dialog.Root>
      }
    />
  );
}
