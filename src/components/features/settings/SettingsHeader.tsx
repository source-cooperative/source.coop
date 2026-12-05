import { ReactNode } from "react";
import { Box, Flex } from "@radix-ui/themes";

interface SettingsHeaderProps {
  children: ReactNode;
}

export function SettingsHeader({ children }: SettingsHeaderProps) {
  return (
    <Box
      style={{
        borderBottom: "1px solid var(--gray-6)",
        paddingBottom: "16px",
        marginBottom: "24px",
      }}
    >
      {/* Wraps so a long account or product name pushes the trailing link onto
          its own line instead of squeezing all three. */}
      <Flex justify="between" align="center" wrap="wrap" gap="2 4">
        {children}
      </Flex>
    </Box>
  );
}
