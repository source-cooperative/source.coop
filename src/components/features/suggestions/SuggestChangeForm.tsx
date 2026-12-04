"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Box,
  Button,
  Flex,
  SegmentedControl,
  Text,
  TextArea,
  TextField,
} from "@radix-ui/themes";
import { suggestChange } from "@/lib/actions/suggestions";
import type { FormState } from "@/components/core/DynamicForm";
import { Diff } from "./Diff";

const idle: FormState<unknown> = {
  fieldErrors: {},
  data: new FormData(),
  message: "",
  success: false,
};

type Attribute = "title" | "description" | "doi" | "tags";

/** What the product has now, to start from and to compare with. */
export interface CurrentValues {
  title: string;
  description: string;
  doi: string | null;
  tags: string[];
}

const HINT: Record<Attribute, string> = {
  title: "The new title",
  description: "The new description",
  doi: "A bare DOI, such as 10.1234/foo.bar",
  tags: "A tag on Source's list, such as new-zealand",
};

const label = { fontSize: 14, fontWeight: 500 } as const;

/**
 * Proposes a change to a product's title, description, DOI or tags. It shows
 * what the product has now and draws your change against it as you type.
 * Nothing changes until someone who maintains the product accepts it.
 */
export function SuggestChangeForm({
  account_id,
  product_id,
  current,
  waiting = 0,
  limit = 5,
}: {
  account_id: string;
  product_id: string;
  current: CurrentValues;
  /** How many of this person's suggestions already wait on the product. */
  waiting?: number;
  /** How many may wait at once. */
  limit?: number;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(suggestChange, idle);
  const [attribute, setAttribute] = useState<Attribute>("title");
  const [mode, setMode] = useState<"set" | "remove">("set");
  const [value, setValue] = useState(current.title);
  const [reasoning, setReasoning] = useState("");

  useEffect(() => {
    if (state.success && state.redirectTo) router.push(state.redirectTo);
  }, [state.success, state.redirectTo, router]);

  const choose = (next: Attribute) => {
    setAttribute(next);
    setMode("set");
    setValue(
      next === "title"
        ? current.title
        : next === "description"
          ? current.description
          : next === "doi"
            ? (current.doi ?? "")
            : "",
    );
  };

  // The names the server action knows each choice by.
  const change =
    attribute === "tags"
      ? mode === "set"
        ? "tag-add"
        : "tag-remove"
      : attribute === "doi"
        ? mode === "set"
          ? "doi-set"
          : "doi-remove"
        : attribute;
  const removing = attribute === "doi" && mode === "remove";
  const text =
    attribute === "title" || attribute === "description" || attribute === "doi";
  const now =
    attribute === "title"
      ? current.title
      : attribute === "description"
        ? current.description
        : (current.doi ?? "");
  const full = waiting >= limit;
  const error =
    state.fieldErrors?.value?.[0] ?? (!state.success ? state.message : "");

  return (
    <form action={action}>
      <input type="hidden" name="account_id" value={account_id} />
      <input type="hidden" name="product_id" value={product_id} />
      <input type="hidden" name="change" value={change} />
      <Flex direction="column" gap="5">
        <Flex direction="column" gap="2">
          <Text style={label}>What would you change?</Text>
          <SegmentedControl.Root
            value={attribute}
            onValueChange={(v) => choose(v as Attribute)}
            aria-label="What would you change?"
          >
            <SegmentedControl.Item value="title">Title</SegmentedControl.Item>
            <SegmentedControl.Item value="description">
              Description
            </SegmentedControl.Item>
            <SegmentedControl.Item value="doi">DOI</SegmentedControl.Item>
            <SegmentedControl.Item value="tags">Tags</SegmentedControl.Item>
          </SegmentedControl.Root>
          {(attribute === "doi" || attribute === "tags") && (
            <SegmentedControl.Root
              size="1"
              value={mode}
              onValueChange={(v) => setMode(v as "set" | "remove")}
              aria-label="Add or remove"
            >
              <SegmentedControl.Item value="set">
                {attribute === "doi" ? "Set it" : "Add a tag"}
              </SegmentedControl.Item>
              <SegmentedControl.Item value="remove">
                {attribute === "doi" ? "Remove it" : "Remove a tag"}
              </SegmentedControl.Item>
            </SegmentedControl.Root>
          )}
        </Flex>

        <Flex direction="column" gap="1">
          <Text size="2" color="gray">
            Now
          </Text>
          <Box
            p="2"
            style={{ background: "var(--gray-3)", overflowWrap: "anywhere" }}
          >
            <Text>
              {attribute === "tags"
                ? current.tags.length
                  ? current.tags.join(", ")
                  : "No tags"
                : now || "Nothing"}
            </Text>
          </Box>
        </Flex>

        {!removing && (
          <Flex direction="column" gap="2">
            <Text as="label" htmlFor="suggest-value" style={label}>
              Your suggestion
            </Text>
            {attribute === "description" ? (
              <TextArea
                id="suggest-value"
                name="value"
                rows={6}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            ) : (
              <TextField.Root
                id="suggest-value"
                name="value"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            )}
            <Text size="1" color="gray">
              {HINT[attribute]}
            </Text>
            {text && value !== now && (
              <Flex
                gap="2"
                align="baseline"
                p="2"
                style={{
                  background: "var(--gray-2)",
                  border: "1px solid var(--gray-5)",
                }}
              >
                <Text
                  size="1"
                  weight="bold"
                  color="gray"
                  style={{ letterSpacing: "0.08em" }}
                >
                  PREVIEW
                </Text>
                <Diff from={now} to={value} />
              </Flex>
            )}
            {attribute === "tags" && value && (
              <Badge
                size="2"
                color={mode === "set" ? "green" : "red"}
                variant="soft"
                style={{ alignSelf: "start" }}
              >
                {mode === "set" ? "+" : "−"} {value}
              </Badge>
            )}
          </Flex>
        )}
        {error && (
          <Text size="2" color="red" role="alert">
            {error}
          </Text>
        )}

        <Flex direction="column" gap="2">
          <Text as="label" htmlFor="suggest-why" style={label}>
            Why?{" "}
            <Text color="gray" weight="regular">
              Optional. A link to a source helps most.
            </Text>
          </Text>
          <TextArea
            id="suggest-why"
            name="reasoning"
            rows={3}
            maxLength={2000}
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
          />
          <Text size="1" color="gray" align="right">
            {reasoning.length} / 2000
          </Text>
        </Flex>

        <Flex gap="3" align="center" wrap="wrap">
          <Button type="submit" disabled={pending || full}>
            Send suggestion
          </Button>
          <Text size="2" color={full ? "red" : "gray"}>
            {full
              ? `You already have ${limit} waiting here. Wait for a decision.`
              : `${waiting} of ${limit} waiting`}
          </Text>
        </Flex>
      </Flex>
    </form>
  );
}
