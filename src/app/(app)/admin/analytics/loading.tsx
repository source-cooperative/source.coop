import { Card, Flex } from "@radix-ui/themes";
import { Skeleton } from "@/components/core";

/**
 * The page awaits the Analytics Engine query, so without this, clicking
 * Analytics in the admin menu stays on the previous page until it resolves.
 * Mirrors the page: heading, filter card, chart card, ranking table.
 */
export default function AdminAnalyticsLoading() {
  return (
    <Flex direction="column" gap="4">
      <Skeleton height="28px" width="120px" />
      <Card size="2">
        <Flex gap="5" wrap="wrap">
          <Flex
            direction="column"
            gap="3"
            style={{ flexGrow: 3, flexBasis: 0, minWidth: "min(300px, 100%)" }}
          >
            <Skeleton height="28px" width="70%" />
            <Skeleton height="64px" />
          </Flex>
          <Flex
            direction="column"
            gap="3"
            style={{ flexGrow: 2, flexBasis: 0, minWidth: "min(260px, 100%)" }}
          >
            <Skeleton height="28px" />
            <Skeleton height="28px" />
          </Flex>
        </Flex>
      </Card>
      <Card size="2">
        <Skeleton height="260px" />
      </Card>
      <Skeleton height="200px" />
    </Flex>
  );
}
