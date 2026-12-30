// B-05: the first-turn tour shows each tip once per profile, beside its element, honouring the setting.
import { describe, expect, it, vi } from "vitest";
import { COACH_SEEN_KEY, mountCoachTour } from "../src/coach-tour";

const memory = (init: Record<string, string> = {}) => {
  const data = new Map(Object.entries(init));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const layout = (): void => {
  document.body.innerHTML = `<nav class="topbar"><button>a</button><button>b</button><button>c</button><button data-coach="production">d</button><button data-coach="research">e</button></nav>
    <aside><div class="side-box stack-box" id="stack" data-coach="select-unit">units</div><p class="next-turn"><button id="end" data-coach="end-turn">End</button></p></aside>`;
  // happy-dom has no layout: give the anchors a size.
  for (const el of Array.from(document.querySelectorAll("button, .stack-box"))) {
    (el as HTMLElement).getBoundingClientRect = () => ({ left: 10, top: 10, right: 60, bottom: 40, width: 50, height: 30, x: 10, y: 10, toJSON: () => ({}) }) as DOMRect;
  }
};

describe("coach tour (B-05)", () => {
  it("walks through the tips, remembers them and does not repeat", () => {
    layout();
    const store = memory();
    const tour = mountCoachTour(document.body, () => ({ coach_marks: true }), store);
    tour.start();
    expect(tour.current()).toBe("select-unit");
    const box = document.querySelector<HTMLElement>(".coach-mark")!;
    expect(box.hidden).toBe(false);
    for (const id of ["production", "research", "end-turn"]) {
      box.querySelector<HTMLButtonElement>(".coach-mark-skip")!.click();
      expect(tour.current()).toBe(id);
    }
    box.querySelector<HTMLButtonElement>(".coach-mark-skip")!.click();
    expect(tour.current()).toBeUndefined();
    expect(JSON.parse(store.getItem(COACH_SEEN_KEY)!)).toHaveLength(4);
    document.body.innerHTML = "";
    layout();
    const again = mountCoachTour(document.body, () => ({ coach_marks: true }), store);
    again.start();
    expect(again.current()).toBeUndefined();
  });

  it("shows nothing when the setting is off", () => {
    layout();
    const store = memory();
    const tour = mountCoachTour(document.body, () => ({ coach_marks: false }), store);
    tour.start();
    expect(tour.current()).toBeUndefined();
    expect(store.getItem(COACH_SEEN_KEY)).toBeNull();
  });

  it("moves on when the pointed-at element is used", async () => {
    vi.useFakeTimers();
    layout();
    const tour = mountCoachTour(document.body, () => ({}), memory());
    tour.start();
    document.getElementById("stack")!.click();
    vi.runAllTimers();
    expect(tour.current()).toBe("production");
    vi.useRealTimers();
  });

  it("stays on the map until a unit is picked", async () => {
    layout();
    document.getElementById("stack")!.remove();
    const map = document.createElement("div");
    map.id = "map";
    const canvas = map.appendChild(document.createElement("canvas"));
    document.body.append(map);
    const box = () => ({ left: 0, top: 0, right: 90, bottom: 90, width: 90, height: 90, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    canvas.getBoundingClientRect = box;
    const tour = mountCoachTour(document.body, () => ({}), memory());
    tour.start();
    canvas.click();
    await new Promise((r) => setTimeout(r, 5));
    expect(tour.current()).toBe("select-unit");
    const orders = document.createElement("div");
    orders.dataset.coach = "select-unit";
    orders.getBoundingClientRect = box;
    document.body.append(orders);
    await new Promise((r) => setTimeout(r, 5));
    expect(tour.current()).toBe("production");
  });
});
