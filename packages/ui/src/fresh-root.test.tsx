// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { expect, it, vi } from "vitest";
import { freshRoot } from "./fresh-root";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("unmounts the screen mounted before in the same host", async () => {
  const gone = vi.fn();
  const warned = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const Screen = ({ name }: { name: string }) => {
    useEffect(() => gone, []);
    return <p>{name}</p>;
  };
  const host = document.createElement("div");
  await act(async () => freshRoot(host).render(<Screen name="a" />));
  await act(async () => freshRoot(host).render(<Screen name="b" />));
  expect(host.textContent).toBe("b");
  expect(gone).toHaveBeenCalledTimes(1);
  expect(warned).not.toHaveBeenCalled();
  warned.mockRestore();
});
