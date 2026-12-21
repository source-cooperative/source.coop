"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Checkbox, Code, Dialog, Flex, Text, TextField } from "@radix-ui/themes";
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

/** Gives an account a new ID, after the admin types the old one to confirm. */
export function RenameAccount({ accountId, plan }: RenameAccountProps) {
  return (
    <DangerZone
      title="Rename this account"
      description={
        <>
          Moves the account to a new ID with its {plural(plan.products, "product")},{" "}
          {plural(plan.memberships, "membership")} and {plural(plan.data_connections, "data connection")}.
          No object in storage moves. The old ID is freed, unless you keep it as a redirect.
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
        <Dialog.Root>
          <Dialog.Trigger>
            <Button color="red" variant="soft" disabled={!!plan.blocked}>
              Rename account
            </Button>
          </Dialog.Trigger>
          <RenameForm accountId={accountId} keepRequired={plan.keep_required} />
        </Dialog.Root>
      }
    />
  );
}

/**
 * The dialog's contents. Radix unmounts them on close, so each opening starts
 * empty; while a rename runs, the dialog won't close.
 */
function RenameForm({ accountId, keepRequired }: { accountId: string; keepRequired: boolean }) {
  const [newId, setNewId] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [keepRedirect, setKeepRedirect] = useState(keepRequired);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const ready = newId.trim() !== "" && confirmText === accountId;

  const rename = () => {
    setError(null);
    startTransition(async () => {
      const result = await renameAccount(accountId, newId.trim().toLowerCase(), keepRedirect);
      if (result.success) router.push(editAccountManageUrl(result.account_id));
      else setError(result.error);
    });
  };

  return (
    <Dialog.Content
      maxWidth="520px"
      onEscapeKeyDown={(e) => isPending && e.preventDefault()}
      onInteractOutside={(e) => isPending && e.preventDefault()}
    >
      <Dialog.Title>Rename {accountId}</Dialog.Title>
      <Dialog.Description size="2" mb="4">
        Anything that names <Code>{accountId}</Code> must use the new ID, unless you keep the
        old one as a redirect.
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
        <Text as="label" size="2">
          <Flex gap="2" align="start">
            <Checkbox
              mt="1"
              checked={keepRedirect}
              onCheckedChange={(checked) => setKeepRedirect(checked === true)}
              disabled={isPending || keepRequired}
            />
            <span>
              <Text as="div" weight="medium">
                Keep <Code>{accountId}</Code> as a redirect
              </Text>
              <Text as="div" size="1" color="gray">
                Its pages, API URLs and data paths keep working, and nobody else can take the ID.
                {keepRequired ? (
                  <>
                    {" "}It has to stay: products keep their objects under <Code>{accountId}/</Code>,
                    and whoever took the ID could reach them.
                  </>
                ) : (
                  " Leave it off to free the ID, for an organization to use, say."
                )}
              </Text>
            </span>
          </Flex>
        </Text>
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
  );
}
