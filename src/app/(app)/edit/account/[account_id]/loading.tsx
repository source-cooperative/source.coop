import { FormSkeleton } from "@/components/core";

// Sits under the account's layout, so the header, selector and side menu stay
// on screen while a settings page loads. Pages with their own loading.tsx keep
// it.
export default function Loading() {
  return <FormSkeleton fieldCount={5} />;
}
