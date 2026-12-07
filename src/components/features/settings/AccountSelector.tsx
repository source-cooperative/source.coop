"use client";

import { useState } from "react";
import { Flex, DropdownMenu } from "@radix-ui/themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PublicAccount } from "@/types";
import { AvatarLinkCompact } from "@/components/core/AccountLinks";
import { editAccountViewUrl } from "@/lib/urls";
import { ChevronIcon } from "@/components/icons";
import { dropdownMenuLinkStyle } from "@/components/layout/DropdownSection";

interface AccountSelectorProps {
  currentAccount: PublicAccount;
  manageableAccounts: PublicAccount[];
  linkToSameView?: boolean;
}

export function AccountSelector({
  currentAccount,
  manageableAccounts,
  linkToSameView = false,
}: AccountSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  return (
    <DropdownMenu.Root open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenu.Trigger>
        <Flex
          align="center"
          gap="2"
          minWidth="0"
          // Keeps its room (up to half the bar) so a long product name,
          // not the account, is what gives way on a narrow screen.
          style={{ cursor: "pointer", flexShrink: 0, maxWidth: "50%" }}
        >
          <AvatarLinkCompact
            account={currentAccount}
            link={false}
            showHoverCard={false}
          />
          <ChevronIcon isOpen={isOpen} />
        </Flex>
      </DropdownMenu.Trigger>

      <DropdownMenu.Content variant="soft">
        {manageableAccounts.map((account) => {
          const href = editAccountViewUrl(
            account.account_id,
            // We want to send user to the same view they are in, but for different account
            linkToSameView ? pathname.split("/").pop()! : "",
          );
          return (
            <DropdownMenu.Item key={account.account_id} asChild>
              <Link href={href} style={dropdownMenuLinkStyle}>
                <AvatarLinkCompact
                  account={account}
                  link={false}
                  showHoverCard={false}
                  size="1"
                />
              </Link>
            </DropdownMenu.Item>
          );
        })}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}
