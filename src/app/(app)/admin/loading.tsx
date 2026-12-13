import { FormSkeleton } from "@/components/core";

// Sits under the admin layout, so the header and side menu stay on screen
// while a tool loads. analytics has its own, shaped like its page.
export default function Loading() {
  return <FormSkeleton fieldCount={4} />;
}
