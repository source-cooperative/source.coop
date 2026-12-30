import type { ReactNode } from "react";
import { Flex, Grid } from "@radix-ui/themes";

interface ProductPageColumnsProps {
  /** Summary, contents and readme: two thirds of the width from `md` up. */
  main: ReactNode;
  /** Details and analytics, stacked in the remaining third. */
  aside: ReactNode;
}

/**
 * The product page's two columns, shared by the page and its loading state so
 * the skeleton occupies the same space as the content that replaces it.
 */
export function ProductPageColumns({ main, aside }: ProductPageColumnsProps) {
  return (
    <Grid
      mt="4"
      columns={{ initial: "1", md: "3" }}
      gap={{ initial: "4", md: "6" }}
    >
      {/* Spans two columns only where there are three: on the one-column
          mobile grid a span of two adds an implicit second column and squeezes
          the aside into a narrow first one. */}
      <Flex
        direction="column"
        gap="4"
        className="product-summary"
        gridColumn={{ initial: "auto", md: "span 2" }}
      >
        {main}
      </Flex>
      <Flex width="100%" className="product-meta" direction="column" gap="4">
        {aside}
      </Flex>
    </Grid>
  );
}
