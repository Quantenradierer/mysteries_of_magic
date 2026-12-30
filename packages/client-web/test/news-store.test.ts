// B-11: the news of a saved game comes back when it is loaded.
import { beforeEach, describe, expect, it } from "vitest";
import type { StoredNews } from "ui";
import { newsOf, storeNews } from "../src/news-store";

const news = (turn: number): StoredNews => ({ turn, entries: [{ id: 1, turn, key: "ui/report/city-grew", args: {}, text: `Turn ${turn}` }] });

describe("the news beside a save (B-11)", () => {
  beforeEach(() => localStorage.clear());

  it("comes back for the same game and for no other", () => {
    storeNews("aa", news(80));
    storeNews("bb", news(12));
    expect(newsOf("aa")).toEqual(news(80));
    expect(newsOf("cc")).toBeUndefined();
  });

  it("keeps the latest games only, and one list a game", () => {
    for (let i = 0; i < 30; i++) storeNews(String(i), news(i));
    storeNews("29", news(99));
    expect(newsOf("29")).toEqual(news(99));
    expect(newsOf("6")).toEqual(news(6));
    expect(newsOf("5")).toBeUndefined();
  });

  it("does without storage that is broken or full", () => {
    localStorage.setItem("mysteries.news", "{not json");
    expect(newsOf("aa")).toBeUndefined();
    const full = { getItem: () => null, setItem: () => { throw new Error("full"); } } as unknown as Storage;
    expect(() => storeNews("aa", news(1), full)).not.toThrow();
  });
});
