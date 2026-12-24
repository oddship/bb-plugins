import { homedir } from "node:os";
import { z } from "zod";

export const serverIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, "Invalid Mattermost server id");
export const serverTargetSchema = z
  .object({
    url: z.string(),
    configPath: z.string().optional(),
  })
  .strict();

const serverUrl = (value: string) => {
  try {
    const u = new URL(value);
    return (
      ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash
    );
  } catch {
    return false;
  }
};
export const mattermostServerSchema = z
  .object({
    id: serverIdSchema,
    label: z.string().trim().min(1).max(40).optional(),
    url: z.string().refine(serverUrl, {
      message: "Use an HTTP(S) URL without credentials, query or fragment.",
    }),
    configPath: z
      .string()
      .refine((v) => v.startsWith("/") || v.startsWith("~/"), {
        message: "configPath must be absolute or start with ~/.",
      })
      .optional(),
  })
  .strict();
export const serversSchema = z
  .array(mattermostServerSchema)
  .refine(
    (servers) => new Set(servers.map((s) => s.id)).size === servers.length,
    "Mattermost server ids must be unique.",
  );
export type MattermostServer = z.infer<typeof mattermostServerSchema>;

export const serversSettingSchema = z.string().refine((raw) => {
  if (!raw) return true;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }
  return serversSchema.safeParse(parsed).success;
}, 'Provide a JSON array of servers: [{"id":"work","label":"Work","url":"https://chat.example.com"}].');

export const DEFAULT_SERVER_ID = "default";
export const implicitServer = (url: string): MattermostServer => ({
  id: DEFAULT_SERVER_ID,
  label: "Mattermost",
  url,
});

/** Empty setting → one implicit server from the legacy serverUrl setting. */
export function parseServers(
  raw: string,
  legacyUrl: string,
): MattermostServer[] {
  if (!raw) return legacyUrl ? [implicitServer(legacyUrl)] : [];
  return serversSchema.parse(JSON.parse(raw));
}

/** Expand a leading ~/ in a configured mm config path to the home directory. */
export function expandConfigPath(configPath: string) {
  return configPath.startsWith("~/")
    ? joinHome(homedir(), configPath.slice(2))
    : configPath;
}
function joinHome(home: string, rest: string) {
  return home + (home.endsWith("/") ? "" : "/") + rest;
}

/** Rows keyed by host+server keep single-server setups on their existing keys. */
export function scope(hostId: string, serverId: string) {
  return serverId === DEFAULT_SERVER_ID ? hostId : hostId + "#" + serverId;
}

/** mm environment per server; the implicit default server keeps env untouched. */
export function serverEnv(server?: MattermostServer): Record<string, string> {
  if (!server || server.id === DEFAULT_SERVER_ID) return {};
  const env: Record<string, string> = { MATTERMOST_URL: server.url };
  if (server.configPath)
    env.MM_CONFIG_PATH = expandConfigPath(server.configPath);
  return env;
}
