import WS from "ws";
import atob from "atob";
import * as pako from "pako";
import { WebSocketParams } from "./types";

type Callback = (...args: any[]) => void;

interface Triggers {
  connect: Callback[];
  tick: Callback[];
}

const triggers: Triggers = {
  connect: [],
  tick: [],
};

class WebSocket {
  private ws: WS | null = null;
  private readonly client_code: string | null;
  private readonly feed_token: string | null;
  private readonly script: string | null;
  private readonly task: string | null;
  private readonly url: string;

  constructor(params: WebSocketParams) {
    this.client_code = params.client_code || null;
    this.feed_token = params.feed_token || null;
    this.script = params.script || null;
    this.task = params.task || null;
    this.url =
      params.url ||
      "wss://wsfeeds.angelbroking.com/NestHtml5Mobile/socket/stream";
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.client_code === null || this.feed_token === null) {
        reject(new Error("client_code or feed_token or task is missing"));
        return;
      }

      this.ws = new WS(this.url, { rejectUnauthorized: false });

      this.ws.onopen = () => {
        const _req = JSON.stringify({
          task: "cn",
          channel: "",
          token: this.feed_token,
          user: this.client_code,
          acctid: this.client_code,
        });
        this.ws!.send(_req);

        setInterval(() => {
          const _hb_req = JSON.stringify({
            task: "hb",
            channel: "",
            token: this.feed_token,
            user: this.client_code,
            acctid: this.client_code,
          });
          this.ws!.send(_hb_req);
        }, 60000);
        resolve();
      };

      this.ws.onmessage = (evt: WS.MessageEvent) => {
        const dataStr =
          typeof evt.data === "string" ? evt.data : JSON.stringify(evt.data);
        const strData = atob(dataStr);

        // Convert binary string to character-number array
        const charData = Array.from(strData, (x) => x.codePointAt(0) ?? 0);

        // Turn number array into byte-array
        const binData = new Uint8Array(charData);

        // Pako magic
        const result = _atos(pako.inflate(binData));

        trigger("tick", [JSON.parse(result)]);
      };

      this.ws.onerror = (evt: WS.ErrorEvent) => {
        console.log("error::", evt);
        this.connect();
        reject(new Error(evt.message || "WebSocket error"));
      };

      this.ws.onclose = () => {
        console.log("Socket closed");
      };
    });
  }

  runScript(script: string, task: string): string | void {
    if (task === null) return "task is missing";
    if (task === "mw" || task === "sfi" || task === "dp") {
      const strwatchlistscrips = script;
      const _req = JSON.stringify({
        task: task,
        channel: strwatchlistscrips,
        token: this.feed_token,
        user: this.client_code,
        acctid: this.client_code,
      });
      this.ws!.send(_req);
    } else {
      return "Invalid task provided";
    }
  }

  on(e: keyof Triggers, callback: Callback): void {
    if (triggers.hasOwnProperty(e)) {
      triggers[e].push(callback);
    }
  }

  close(): void {
    if (this.ws) {
      this.ws.close();
    }
  }
}

function _atos(array: Uint8Array): string {
  const newarray: string[] = [];
  for (const byte of array) {
    newarray.push(String.fromCodePoint(byte));
  }
  return newarray.join("");
}

// trigger event callbacks
function trigger(e: keyof Triggers, args?: any[]): void {
  if (!triggers[e]) return;
  for (const callback of triggers[e]) {
    callback.apply(callback, args ?? []);
  }
}

export default WebSocket;
