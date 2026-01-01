import WS from "ws";
import { WebSocketClientParams } from "./types";

type Callback = (...args: any[]) => void;

interface Triggers {
  connect: Callback[];
  tick: Callback[];
}

const triggers: Triggers = {
  connect: [],
  tick: [],
};

class WebSocketClient {
  private ws: WS | null = null;
  private readonly clientcode: string | null;
  private readonly jwttoken: string | null;
  private readonly apikey: string | null;
  private readonly feedtype: string | null;
  private readonly url: string;

  constructor(params: WebSocketClientParams) {
    this.clientcode = params.clientcode || null;
    this.jwttoken = params.jwttoken || null;
    this.apikey = params.apikey || null;
    this.feedtype = params.feedtype || null;

    this.url =
      params.url ||
      `wss://smartapisocket.angelbroking.com/websocket?jwttoken=${this.jwttoken}&&clientcode=${this.clientcode}&&apikey=${this.apikey}`;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (
        this.clientcode === null ||
        this.jwttoken === null ||
        this.apikey === null ||
        this.feedtype === null
      ) {
        reject(
          new Error(
            "client_code or jwt_token or api_key or feed_type is missing"
          )
        );
        return;
      }

      this.ws = new WS(this.url, { rejectUnauthorized: false });

      this.ws.onopen = () => {
        setInterval(() => {
          const _hb_req = JSON.stringify({
            actiontype: "heartbeat",
            feedtype: this.feedtype,
            jwttoken: this.jwttoken,
            clientcode: this.clientcode,
            apikey: this.apikey,
          });
          this.ws!.send(_hb_req);
        }, 60000);
        resolve();
      };

      this.ws.onmessage = (evt: WS.MessageEvent) => {
        const result = evt.data;
        const resultStr =
          typeof result === "string" ? result : JSON.stringify(result);
        trigger("tick", [JSON.parse(resultStr)]);
      };

      this.ws.onerror = (evt: WS.ErrorEvent) => {
        console.log("error::", evt.message);
        this.connect();
        reject(new Error(evt.message || "WebSocket error"));
      };

      this.ws.onclose = () => {
        console.log("Socket closed");
      };
    });
  }

  fetchData(actiontype: string, feedtype: string): string | void {
    if (actiontype === null) return "task is missing";
    if (actiontype === "subscribe" || actiontype === "unsubscribe") {
      const _req = JSON.stringify({
        actiontype: actiontype,
        feedtype: feedtype,
        jwttoken: this.jwttoken,
        clientcode: this.clientcode,
        apikey: this.apikey,
      });
      this.ws!.send(_req);
    } else {
      return "Invalid action_type provided";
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

export default WebSocketClient;
