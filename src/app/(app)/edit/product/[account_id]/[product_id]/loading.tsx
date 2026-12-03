import { FormSkeleton } from "@/components/core";

// Sits under the product's layout, so the header, selectors and side menu stay
// on screen while a settings page loads.
export default function Loading() {
  return <FormSkeleton fieldCount={5} />;
}
