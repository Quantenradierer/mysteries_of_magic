import { createRoot, type Root } from "react-dom/client";

const roots = new WeakMap<Element, Root>();

/** A new React root in `host`. A screen mounted there before is unmounted first, so its listeners and state go with it. */
export function freshRoot(host: Element): Root {
  roots.get(host)?.unmount();
  const root = createRoot(host);
  roots.set(host, root);
  return root;
}
