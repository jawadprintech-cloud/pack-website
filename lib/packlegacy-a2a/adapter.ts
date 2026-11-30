// Runs the A2A server's Node request handler (app.ts) inside a Next.js route.
import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';

type NodeHandler = (req: IncomingMessage, res: ServerResponse) => Promise<unknown>;

/** The parts of Node's ServerResponse that app.ts uses. */
class CapturedResponse extends EventEmitter {
  statusCode = 200;
  writableEnded = false;
  destroyed = false;
  readonly headers = new Headers();
  constructor(private readonly done: (response: Response) => void, private readonly head: boolean) { super(); }
  setHeader(name: string, value: string | number) {
    // The server sets these itself.
    if (!/^(?:connection|content-length)$/i.test(name)) this.headers.set(name, String(value));
    return this;
  }
  end(body?: string) {
    if (this.writableEnded || this.destroyed) return;
    this.writableEnded = true;
    const empty = this.head || body === undefined || this.statusCode === 204;
    this.done(new Response(empty ? null : body, { status: this.statusCode, headers: this.headers }));
    this.emit('close');
  }
  /** The caller went away: lets app.ts stop waiting. */
  disconnect() {
    if (this.writableEnded || this.destroyed) return;
    this.destroyed = true;
    this.emit('close');
    this.done(new Response(null, { status: 499 }));
  }
}

/** `path` is the address app.ts knows, without the trailing slash this site adds. */
export function nextRoute(handle: () => NodeHandler, path: string) {
  return (request: Request) =>
    new Promise<Response>((resolve, reject) => {
      const body = request.body
        ? Readable.fromWeb(request.body as Parameters<typeof Readable.fromWeb>[0])
        : Readable.from([]);
      body.on('error', () => {}); // app.ts handles errors while it reads; this covers any after that
      const req = Object.assign(body, {
        method: request.method,
        url: path,
        headers: Object.fromEntries(request.headers),
      }) as unknown as IncomingMessage;
      const abort = () => res.disconnect();
      const finish = (response: Response) => {
        request.signal.removeEventListener('abort', abort);
        // Read and discard anything app.ts left unread. Stopping partway would close a connection the caller may reuse.
        if (res.destroyed) body.destroy();
        else body.resume();
        resolve(response);
      };
      const res = new CapturedResponse(finish, request.method === 'HEAD');
      if (request.signal.aborted) return res.disconnect();
      request.signal.addEventListener('abort', abort, { once: true });
      Promise.resolve()
        .then(() => handle()(req, res as unknown as ServerResponse))
        .catch((error) => { body.destroy(); reject(error); });
    });
}
