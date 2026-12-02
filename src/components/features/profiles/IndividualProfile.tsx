import {
  Box,
  Text,
  Grid,
  Heading,
  Flex,
  Link as RadixLink,
} from "@radix-ui/themes";
import { PlusIcon } from "@radix-ui/react-icons";
import Link from "next/link";
import type { IndividualAccount, Product, PublicAccount } from "@/types";
import { publicView } from "@/types";
import type { CatalogEntry } from "@/types/catalog";
import { editAccountProfileUrl, newProductUrl } from "@/lib/urls";
import { ProfileAvatar } from "./ProfileAvatar";
import { ProductsList } from "../products/ProductsList";
import { WebsiteLink } from "./WebsiteLink";
import { EmailVerificationStatus } from "./EmailVerificationStatus";
import { AvatarLinkCompact, EditButton } from "@/components/core";
import { WelcomeCallout } from "./WelcomeCallout";

interface IndividualProfileProps {
  account: IndividualAccount;
  isOwner: boolean; // Whether the current user is the owner of the account
  ownedProducts: Product[];
  contributedProducts: Product[];
  /** Object statistics by `account/product`, for the products listed. */
  catalog?: Record<string, CatalogEntry>;
  organizations: PublicAccount[];
  showWelcome?: boolean;
  canEdit: boolean;
  canCreateProduct: boolean;
}

export function IndividualProfile({
  account,
  isOwner,
  ownedProducts,
  contributedProducts,
  catalog,
  organizations,
  showWelcome = false,
  canEdit,
  canCreateProduct,
}: IndividualProfileProps) {
  const primaryEmail = account.emails?.find((email) => email.is_primary);
  return (
    <Box>
      {isOwner && showWelcome && (
        <WelcomeCallout accountId={account.account_id} />
      )}

      <Box mb="6">
        <Flex gap="4" align="center" justify="between">
          <Flex gap="4" align="center">
            <ProfileAvatar account={publicView(account)} size="6" />
            <Box>
              <Flex gap="2" align="center">
                <Heading size="8">{account.name}</Heading>
                <EmailVerificationStatus email={primaryEmail} />
              </Flex>
              {account.metadata_public.bio && (
                <Text size="3" color="gray">
                  {account.metadata_public.bio}
                </Text>
              )}
            </Box>
          </Flex>
          {canEdit && (
            <EditButton href={editAccountProfileUrl(account.account_id)} />
          )}
        </Flex>
      </Box>

      <Box mb="6">
        <Grid columns={{ initial: "1", xs: "2", sm: "3" }} gap="4">
          {account.metadata_public.domains &&
            account.metadata_public.domains.length > 0 && (
              <Box>
                <Text as="div" size="2" color="gray" mb="2">
                  {account.metadata_public.domains.length === 1
                    ? "Website"
                    : "Websites"}
                </Text>
                {account.metadata_public.domains.map((domain, index) => (
                  <Box key={index} mb="2">
                    <WebsiteLink url={domain.domain} />
                  </Box>
                ))}
              </Box>
            )}
          {account.metadata_public.orcid && (
            <Box>
              <Text as="div" size="2" color="gray" mb="2">
                ORCID
              </Text>
              <RadixLink asChild>
                <a
                  href={`https://orcid.org/${account.metadata_public.orcid}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {account.metadata_public.orcid}
                </a>
              </RadixLink>
            </Box>
          )}
        </Grid>
      </Box>

      {organizations.length > 0 && (
        <Box mb="6">
          <Heading size="4" mb="2">
            Organizations
          </Heading>
          <Grid columns={{ initial: "1", xs: "2", sm: "3" }} gap="4">
            {organizations.map((org) => (
              <AvatarLinkCompact account={org} key={org.account_id} />
            ))}
          </Grid>
        </Box>
      )}

      {(ownedProducts.length > 0 || canCreateProduct) && (
        <Box mb="6">
          <Flex justify="between" align="center" mb="2">
            <Heading size="4">Products</Heading>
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
          {ownedProducts.length > 0 ? (
            <ProductsList products={ownedProducts} catalog={catalog} />
          ) : (
            <Text as="p" size="2">
              No products available.
            </Text>
          )}
        </Box>
      )}

      {contributedProducts.length > 0 && (
        <Box>
          <Heading size="4" mb="2">
            Contributions
          </Heading>
          <ProductsList products={contributedProducts} catalog={catalog} />
        </Box>
      )}
    </Box>
  );
}
