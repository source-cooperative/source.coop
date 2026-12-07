import { render } from "@testing-library/react";
import { MarkdownViewer } from "./MarkdownViewer";

describe("MarkdownViewer", () => {
  it("namespaces heading ids and the in-document links that point at them", () => {
    const { container } = render(
      <MarkdownViewer
        content={"## Contents\n\n[jump](#contents) [top](#) [out](https://x.test/#a)"}
      />,
    );
    expect(container.querySelector("h1")?.id).toBe("user-content-contents");
    const hrefs = [...container.querySelectorAll("p a")].map((a) =>
      a.getAttribute("href"),
    );
    expect(hrefs).toEqual(["#user-content-contents", "#", "https://x.test/#a"]);
  });

  it("plain shows formatting as text and keeps links", () => {
    const { container } = render(
      <MarkdownViewer content={"# Title\n\n**bold** [x](https://x.test)"} plain />,
    );
    expect(container.querySelector("h1,strong")).toBeNull();
    expect(container.textContent).toContain("Title");
    expect(container.textContent).toContain("bold");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://x.test");
  });
});
