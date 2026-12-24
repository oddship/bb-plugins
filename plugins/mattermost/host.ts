import { experimental_defineHostEntry } from "@get-bb/plugin-sdk";
import { hostContract } from "./contract";
import { readMm } from "./mm";
import { AttachmentHost } from "./attachment-host";
const attachments = new AttachmentHost();
/** The host receives url/configPath only; rebuild a server for mm env. */
const hostServer = (server?: { url: string; configPath?: string }) =>
  server
    ? {
        id: "configured",
        label: "",
        url: server.url,
        configPath: server.configPath,
      }
    : undefined;
export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    read: ({ request, server }, context) =>
      readMm(request, context.signal, hostServer(server)),
    attachment: async ({ fileId, server }, context) =>
      (
        await attachments.prepare(
          fileId,
          context.experimental_paths.tempDir,
          context.signal,
          hostServer(server),
        )
      ).file,
    attachmentChunk: ({ fileId, offset, length, server }, context) =>
      attachments.chunk(
        fileId,
        offset,
        length,
        context.experimental_paths.tempDir,
        context.signal,
        hostServer(server),
      ),
  },
});
