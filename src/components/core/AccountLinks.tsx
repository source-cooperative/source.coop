import { Text, Flex, Link as RadixLink } from "@radix-ui/themes";
import { AccountInfoHoverCard } from "./AccountInfoHoverCard";
import { accountUrl } from "@/lib/urls";
import type { PublicAccount } from "@/types";
import Link from "next/link";
// Deep import, not the `../features/profiles` barrel: that barrel also
// re-exports EditProfileForm and OrganizationMembers, which reach server-only
// modules. Pulling the whole barrel in for one avatar drags those into any
// browser bundle that renders an account name.
import { ProfileAvatar } from "../features/profiles/ProfileAvatar";

interface AccountDisplayProps {
  account: PublicAccount;
  showHoverCard?: boolean;
  size?: React.ComponentProps<typeof ProfileAvatar>["size"];
}

export function AvatarLinkCompact({
  link = true,
  size = "2",
  ...props
}: AccountDisplayProps & {
  showHoverCard?: boolean;
  link?: boolean;
}) {
  const content = (
    <Flex gap="2" align="center" minWidth="0" asChild>
      <span>
        <ProfileAvatar account={props.account} size={size} />
        <Text size="2" truncate>
          {props.account.name}
        </Text>
      </span>
    </Flex>
  );

  return (
    <Flex gap="2" align="center" minWidth="0">
      <AccountInfoHoverCard {...props} isLink={link}>
        {link ? (
          <RadixLink asChild>
            {/* min-width 0 lets the link shrink below its name's width, so the
                name truncates instead of spilling into the next grid cell. */}
            <Link
              href={accountUrl(props.account.account_id)}
              style={{ display: "block", minWidth: 0 }}
            >
              {content}
            </Link>
          </RadixLink>
        ) : (
          content
        )}
      </AccountInfoHoverCard>
    </Flex>
  );
}

export function DisplayNameLink(props: AccountDisplayProps) {
  return (
    <AccountInfoHoverCard {...props}>
      <RadixLink asChild>
        <Link href={accountUrl(props.account.account_id)}>
          {props.account.name}
        </Link>
      </RadixLink>
    </AccountInfoHoverCard>
  );
}
