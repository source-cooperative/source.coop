import { AdminAnalyticsSkeleton } from "@/components/features/analytics/AdminAnalyticsSkeleton";

// The page awaits the Analytics Engine query, so without this, clicking
// Analytics in the admin menu stays on the previous page until it resolves.
export default function AdminAnalyticsLoading() {
  return <AdminAnalyticsSkeleton />;
}
