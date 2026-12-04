"use client";

import {
  Box,
  Heading,
  Text,
  Link as RadixLink,
  Flex,
  Grid,
  Callout,
} from "@radix-ui/themes";
import { ExclamationTriangleIcon, PlusIcon } from "@radix-ui/react-icons";
import Link from "next/link";
import type { AccountDomain, PublicAccount } from "@/types/account";
import type { Product } from "@/types";
import type { CatalogEntry } from "@/types/catalog";
import { ProductsList } from "@/components/features/products/ProductsList";
import { OrganizationMembers } from "./OrganizationMembers";
import { ProfileAvatar } from "./ProfileAvatar";
import { WebsiteLink } from "./WebsiteLink";
import { ProfileLocation } from "./ProfileLocation";
import { editAccountProfileUrl, newProductUrl } from "@/lib/urls";
import { EditButton } from "@/components/core";

interface OrganizationProfileProps {
  account: PublicAccount;
  /** The organization's primary address, which its profile shows as a contact. */
  email?: string;
  products: Product[];
  /** Object statistics by `account/product`, for the products listed. */
  catalog?: Record<string, CatalogEntry>;
  owners: PublicAccount[];
  admins: PublicAccount[];
  members: PublicAccount[];
  canEdit: boolean;
  canCreateProduct: boolean;
}

export function OrganizationProfile({
  account,
  email,
  products,
  catalog,
  owners,
  admins,
  members,
  canEdit,
  canCreateProduct,
}: OrganizationProfileProps) {
  const rorId =
    "ror_id" in account.metadata_public ? account.metadata_public.ror_id : undefined;
  return (
    <Box>
      {/* Only members and admins reach a disabled organization's page; to
          everyone else it does not exist. */}
      {account.disabled && (
        <Callout.Root color="amber" role="alert" mb="6">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>
            This organization is disabled. It is hidden from everyone except
            its members and administrators, and it can&apos;t be used: its
            products are disabled too and can only be deleted, and no new
            products can be created under it.
          </Callout.Text>
        </Callout.Root>
      )}
      <Flex gap="4" mb="6" justify="between" align="start">
        <Flex gap="4">
          <ProfileAvatar account={account} size="8" />
          <Box>
            <Heading as="h1" size="8">
              {account.name}
            </Heading>
            <Text as="p" size="3" color="gray" mt="1">
              {account.metadata_public.bio}
            </Text>
          </Box>
        </Flex>
        {canEdit && (
          <EditButton href={editAccountProfileUrl(account.account_id)} />
        )}
      </Flex>

      <Grid columns={{ initial: "1", md: "2" }} gap="6" mb="6">
        <Box>
          <Heading as="h2" size="4" mb="2">
            Organization Details
          </Heading>

          {account.metadata_public.location && (
            <Text as="div" size="2" color="gray">
              <ProfileLocation location={account.metadata_public.location} />
            </Text>
          )}

          {account.metadata_public.domains?.map(
            (domain: AccountDomain, index: number) => (
              <Text as="div" size="2" key={index}>
                <WebsiteLink url={domain.domain} />
              </Text>
            )
          )}
          {email && (
            <Text as="p" size="2">
              Email: <RadixLink href={`mailto:${email}`}>{email}</RadixLink>
            </Text>
          )}
          {rorId && (
            <Text as="p" size="2">
              ROR ID:{" "}
              <RadixLink href={`https://ror.org/${rorId}`}>{rorId}</RadixLink>
            </Text>
          )}
        </Box>

        <Box>
          <Heading as="h2" size="4" mb="2">
            Members
          </Heading>
          <OrganizationMembers
            owners={owners}
            admins={admins}
            members={members}
          />
        </Box>
      </Grid>

      <Box>
        <Flex justify="between" align="center" mb="2">
          <Heading as="h2" size="4">
            Products
          </Heading>
          {canCreateProduct && (
            <RadixLink asChild size="1">
              <Link href={newProductUrl(account.account_id)}>
                <Flex as="span" align="center" gap="1">
                  <PlusIcon width="12" height="12" /> New product
                </Flex>
              </Link>
            </RadixLink>
          )}
        </Flex>
        {products.length > 0 ? (
          <ProductsList products={products} catalog={catalog} />
        ) : (
          <Text as="p" size="2">
            No products available.
          </Text>
        )}
      </Box>
    </Box>
  );
}
