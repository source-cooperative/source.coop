"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  Badge,
  Box,
  Button,
  Callout,
  Code,
  Flex,
  IconButton,
  Link as RadixLink,
  Text,
  TextField,
} from "@radix-ui/themes";
import { ArrowDownIcon, ArrowUpIcon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { DisplayNameLink } from "@/components/core/AccountLinks";
import { ProductVisibility, type ProductWithAccount } from "@/types";
import { saveFeaturedOrder, searchProductsToFeature } from "@/lib/actions/products";
import { productUrl } from "@/lib/urls";

interface FeaturedProductsOrderProps {
  /** The featured products, first to last. */
  products: ProductWithAccount[];
}

const keyOf = (p: ProductWithAccount) => `${p.account_id}/${p.product_id}`;

/** Orders the featured products, adds to them and takes them off the list. */
export function FeaturedProductsOrder({ products }: FeaturedProductsOrderProps) {
  const [saved, setSaved] = useState(products);
  const [items, setItems] = useState(products);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<ProductWithAccount[]>([]);
  const [status, setStatus] = useState<{ error?: string; done?: boolean }>({});
  const [isPending, startTransition] = useTransition();
  const latest = useRef("");

  const dirty = items.map(keyOf).join() !== saved.map(keyOf).join();
  const edit = (next: ProductWithAccount[]) => {
    setItems(next);
    setStatus({});
  };
  const move = (i: number, by: number) => {
    const next = items.slice();
    [next[i], next[i + by]] = [next[i + by], next[i]];
    edit(next);
  };

  const search = async (q: string) => {
    setQuery(q);
    latest.current = q;
    const found = q.trim() ? await searchProductsToFeature(q.trim()) : [];
    // Only the answer to the latest query counts.
    if (latest.current === q) setMatches(found);
  };
  const listed = new Set(items.map(keyOf));
  const addable = matches.filter((p) => !listed.has(keyOf(p)));

  const save = () =>
    startTransition(async () => {
      const result = await saveFeaturedOrder(
        items.map(({ account_id, product_id }) => ({ account_id, product_id }))
      );
      if (!result.success) return setStatus({ error: result.error });
      setSaved(items);
      setStatus({ done: true });
    });

  return (
    <Flex direction="column" gap="5">
      <Flex align="center" justify="end" gap="3" wrap="wrap">
        {dirty && (
          <>
            <Text size="2" color="amber">
              Unsaved changes
            </Text>
            <Button variant="soft" color="gray" onClick={() => edit(saved)} disabled={isPending}>
              Discard
            </Button>
          </>
        )}
        {status.done && (
          <Text size="2" color="green" role="status">
            Order saved.
          </Text>
        )}
        <Button onClick={save} disabled={!dirty} loading={isPending}>
          Save order
        </Button>
      </Flex>

      {status.error && (
        <Callout.Root color="red">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>{status.error}</Callout.Text>
        </Callout.Root>
      )}

      {items.length === 0 ? (
        <Text size="2" color="gray">
          No product is featured. Add one below, or from a product&apos;s Manage page.
        </Text>
      ) : (
        <Box asChild style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--gray-6)" }}>
          <ol>
            {items.map((p, i) => (
              <Flex
                asChild
                key={keyOf(p)}
                align="center"
                gap="4"
                p="3"
                style={{ borderTop: i ? "1px solid var(--gray-6)" : undefined }}
              >
                <li>
                  <Text size="2" weight="bold" color="gray" style={{ minWidth: 24, textAlign: "right" }}>
                    {i + 1}
                  </Text>
                  <Box flexGrow="1" minWidth="0">
                    <Flex align="center" gap="2" wrap="wrap">
                      <RadixLink asChild size="2" weight="medium">
                        <Link href={productUrl(p.account_id, p.product_id)}>{p.title}</Link>
                      </RadixLink>
                      {p.visibility !== ProductVisibility.Public && (
                        <Badge color="amber">Not public: never listed</Badge>
                      )}
                    </Flex>
                    <Text as="div" size="1" color="gray" mt="1">
                      <DisplayNameLink account={p.account} /> · <Code variant="ghost">{p.product_id}</Code>
                    </Text>
                  </Box>
                  <Flex gap="1">
                    <IconButton
                      variant="outline"
                      color="gray"
                      aria-label={`Move ${p.title} up`}
                      disabled={i === 0 || isPending}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUpIcon />
                    </IconButton>
                    <IconButton
                      variant="outline"
                      color="gray"
                      aria-label={`Move ${p.title} down`}
                      disabled={i === items.length - 1 || isPending}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDownIcon />
                    </IconButton>
                    <Button
                      variant="soft"
                      color="red"
                      ml="2"
                      aria-label={`Remove ${p.title}`}
                      disabled={isPending}
                      onClick={() => edit(items.filter((_, j) => j !== i))}
                    >
                      Remove
                    </Button>
                  </Flex>
                </li>
              </Flex>
            ))}
          </ol>
        </Box>
      )}

      <Box maxWidth="560px">
        <Text as="label" htmlFor="feature-search" size="2" weight="medium">
          Add a product
        </Text>
        <Text as="p" size="1" color="gray" mt="1" mb="2">
          It goes to the bottom of the list. Search finds public products.
        </Text>
        <TextField.Root
          id="feature-search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search products by title or ID"
          autoComplete="off"
        />
        {addable.length > 0 && (
          <Flex direction="column" mt="1" style={{ border: "1px solid var(--gray-6)" }}>
            {addable.map((p) => (
              <Flex key={keyOf(p)} align="center" justify="between" gap="3" px="3" py="2">
                <Box minWidth="0">
                  <Text as="div" size="2">
                    {p.title}
                  </Text>
                  <Text as="div" size="1" color="gray">
                    <DisplayNameLink account={p.account} /> · <Code variant="ghost">{p.product_id}</Code>
                  </Text>
                </Box>
                <Button
                  variant="soft"
                  aria-label={`Add ${p.title}`}
                  onClick={() => {
                    edit([...items, p]);
                    setQuery("");
                    setMatches([]);
                  }}
                >
                  Add
                </Button>
              </Flex>
            ))}
          </Flex>
        )}
      </Box>
    </Flex>
  );
}
