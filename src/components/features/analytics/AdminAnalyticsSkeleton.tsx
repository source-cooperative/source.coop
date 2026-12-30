import { Card, Flex } from "@radix-ui/themes";
import { Skeleton } from "@/components/core";

/** Three blocks stand in for the page's filters, chart and ranking table. */
export function AdminAnalyticsSkeleton() {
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
