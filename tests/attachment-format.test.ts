import { describe, expect, it } from "vitest";
import { attachmentFileNames, formatAttachmentLine, getLinkAlias, parseAttachmentLinks } from "../src/attachment-format";
import type { AttachmentNaming, TaskAttachment } from "../src/types";

const photo: TaskAttachment = { id: "1", name: "IMG 1.JPG" };

function firstNames(naming: AttachmentNaming, position: number, total: number, count = 2): string[] {
  const names = attachmentFileNames(photo, "exch", naming, position, total);
  return Array.from({ length: count }, () => names.next().value);
}

describe("attachment format", () => {
  it("names files after the note and counts only several attachments", () => {
    expect(firstNames("note", 1, 1)).toEqual(["exch.JPG", "exch_1.JPG"]);
    expect(firstNames("note", 2, 3)).toEqual(["exch_2.JPG", "exch_3.JPG"]);
  });

  it("keeps original names when configured", () => {
    expect(firstNames("original", 2, 3)).toEqual(["IMG 1.JPG", "IMG 1_1.JPG"]);
  });

  it("shows the original name when the file is named differently", () => {
    expect(getLinkAlias(photo, "exch.JPG")).toBe("IMG 1.JPG");
    expect(getLinkAlias(photo, "IMG 1.JPG")).toBeUndefined();
    expect(getLinkAlias({ id: "1", name: "a|b].pdf" }, "exch.pdf")).toBe("a-b-.pdf");
  });

  it("embeds images and links other files", () => {
    expect(formatAttachmentLine("[[exch.JPG|a]]", "exch.JPG", "abc")).toBe(
      "![[exch.JPG|a]] <!-- ms-todo-attachment: abc -->"
    );
    expect(formatAttachmentLine("![[exch.pdf|a]]", "exch.pdf", "abc")).toBe(
      "[[exch.pdf|a]] <!-- ms-todo-attachment: abc -->"
    );
  });

  it("reads wiki and Markdown links back", () => {
    const content = [
      formatAttachmentLine("[[Ordner/exch_1.jpg|a.jpg]]", "exch_1.jpg", "k1"),
      formatAttachmentLine("[[exch_2.pdf]]", "exch_2.pdf", "k2"),
      formatAttachmentLine("[a (1).pdf](../__Attachements/exch%20(x).pdf)", "exch (x).pdf", "k3"),
      "[[fremd.pdf]]"
    ].join("\r\n");
    expect([...parseAttachmentLinks(content)]).toEqual([
      ["k1", "Ordner/exch_1.jpg"],
      ["k2", "exch_2.pdf"],
      ["k3", "../__Attachements/exch (x).pdf"]
    ]);
  });
});
