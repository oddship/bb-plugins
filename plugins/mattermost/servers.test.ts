import { expect, test } from "vitest";
import {
  DEFAULT_SERVER_ID,
  expandConfigPath,
  parseServers,
  scope,
  serverEnv,
  serversSettingSchema,
} from "./servers";

test("a valid multi-server list parses with ids, labels, urls and config paths", () => {
  const servers = parseServers(
    JSON.stringify([
      { id: "alg", label: "Algoritmika", url: "https://chat.alg.team" },
      {
        id: "itech",
        url: "https://chat.hrstalker.com",
        configPath: "~/.config/mm/itech.json",
      },
    ]),
    "",
  );
  expect(servers).toEqual([
    { id: "alg", label: "Algoritmika", url: "https://chat.alg.team" },
    {
      id: "itech",
      url: "https://chat.hrstalker.com",
      configPath: "~/.config/mm/itech.json",
    },
  ]);
});

test("duplicate ids, bad urls and bad config paths are rejected", () => {
  expect(() =>
    parseServers(
      JSON.stringify([
        { id: "alg", url: "https://chat.alg.team" },
        { id: "alg", url: "https://chat.example.com" },
      ]),
      "",
    ),
  ).toThrow();
  expect(() =>
    parseServers(
      JSON.stringify([{ id: "alg", url: "ftp://chat.alg.team" }]),
      "",
    ),
  ).toThrow();
  expect(() =>
    parseServers(
      JSON.stringify([{ id: "alg", url: "https://user:pass@chat.alg.team" }]),
      "",
    ),
  ).toThrow();
  expect(() =>
    parseServers(
      JSON.stringify([
        {
          id: "alg",
          url: "https://chat.alg.team",
          configPath: "relative.json",
        },
      ]),
      "",
    ),
  ).toThrow();
  expect(() =>
    parseServers(
      JSON.stringify([{ id: "Alg", url: "https://chat.alg.team" }]),
      "",
    ),
  ).toThrow();
});

test("an empty setting yields one implicit default server from the legacy url", () => {
  const servers = parseServers("", "https://chat.example.com");
  expect(servers).toEqual([
    {
      id: DEFAULT_SERVER_ID,
      label: "Mattermost",
      url: "https://chat.example.com",
    },
  ]);
  expect(parseServers("", "")).toEqual([]);
});

test("the setting schema accepts empty values and valid arrays only", () => {
  expect(serversSettingSchema.safeParse("").success).toBe(true);
  expect(
    serversSettingSchema.safeParse(
      JSON.stringify([{ id: "alg", url: "https://chat.alg.team" }]),
    ).success,
  ).toBe(true);
  expect(serversSettingSchema.safeParse("[oops").success).toBe(false);
  expect(
    serversSettingSchema.safeParse(
      JSON.stringify([{ id: "alg", url: "not-a-url" }]),
    ).success,
  ).toBe(false);
});

test("scope keeps single-server rows on the plain host key", () => {
  expect(scope("host_a", DEFAULT_SERVER_ID)).toBe("host_a");
  expect(scope("host_a", "alg")).toBe("host_a#alg");
  expect(scope("host_a", "alg")).not.toBe(scope("host_a", "itech"));
  expect(scope("host_a", "alg")).not.toBe(scope("host_b", "alg"));
});

test("the implicit default server adds no mm environment", () => {
  expect(serverEnv(undefined)).toEqual({});
  expect(
    serverEnv({
      id: DEFAULT_SERVER_ID,
      label: "Mattermost",
      url: "https://chat.example.com",
    }),
  ).toEqual({});
});

test("configured servers pass their url and expanded config path to mm", () => {
  expect(
    serverEnv({
      id: "alg",
      label: "Algoritmika",
      url: "https://chat.alg.team",
    }),
  ).toEqual({ MATTERMOST_URL: "https://chat.alg.team" });
  expect(
    serverEnv({
      id: "itech",
      url: "https://chat.hrstalker.com",
      configPath: "/etc/mm/itech.json",
    }),
  ).toEqual({
    MATTERMOST_URL: "https://chat.hrstalker.com",
    MM_CONFIG_PATH: "/etc/mm/itech.json",
  });
  expect(
    serverEnv({
      id: "itech",
      url: "https://chat.hrstalker.com",
      configPath: "~/.config/mm/itech.json",
    }).MM_CONFIG_PATH,
  ).toBe(expandConfigPath("~/.config/mm/itech.json"));
});

test("expandConfigPath only rewrites a leading ~/ and keeps other paths", () => {
  expect(expandConfigPath("~/.config/mm/itech.json")).toMatch(
    /^\/.+\/\.config\/mm\/itech\.json$/,
  );
  expect(expandConfigPath("/etc/mm/itech.json")).toBe("/etc/mm/itech.json");
  expect(expandConfigPath("relative.json")).toBe("relative.json");
});
