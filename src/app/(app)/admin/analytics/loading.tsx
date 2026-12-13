import { Card, Flex } from "@radix-ui/themes";
import { Skeleton } from "@/components/core";

/**
 * The page awaits the Analytics Engine query, so without this, clicking
 * Analytics in the admin menu stays on the previous page until it resolves.
 * Three blocks stand in for its filters, chart and ranking table.
 */
export default function AdminAnalyticsLoading() {
  return (
    <Flex direction="column" gap="4">
      <Skeleton height="120px" />
      <Card size="2">
        <Skeleton height="260px" />
      </Card>
      <Skeleton height="200px" />
    </Flex>
  );
}
