import WS from "ws";
import { CONSTANTS } from "../config/constant";
import { WSOrderUpdatesParams } from "./types";

type Callback = (...args: any[]) => void;

interface Triggers {
  connect: Callback[];
  tick: Callback[];
}

const triggers: Triggers = {
  connect: [],
  tick: [],
};

class WSOrderUpdates {
  private ws: WS | null = null;
  private readonly headers: {
    "x-client-code": string;
    Authorization: string;
    "x-api-key": string;
    "x-feed-token": string;
  };
  private readonly url: string;
  private readonly ping_Interval: number;
  private timeStamp: number = 0;
  private stopInterval: NodeJS.Timeout | null = null;
  private reset: NodeJS.Timeout | null = null;
  private readonly open: number = 1;

  constructor(params: WSOrderUpdatesParams) {
    const { clientcode, jwttoken, apikey, feedtype } = params;

    this.headers = {
      "x-client-code": clientcode,
      Authorization: `Bearer ${jwttoken}`,
      "x-api-key": apikey,
      "x-feed-token": feedtype,
    };

    this.url = CONSTANTS.wsclientupdatesURL;
    this.ping_Interval = CONSTANTS.Interval;
  }

  connect(): Promise<void | string> {
    return new Promise((resolve, reject) => {
      if (
        !this.headers["x-client-code"] ||
        !this.headers["x-feed-token"] ||
        !this.headers["x-api-key"] ||
        !this.headers.Authorization
      ) {
        reject(
          new Error(
            "client_code or jwt_token or api_key or feed_token is missing"
          )
        );
        return;
      }

      this.ws = new WS(this.url, { headers: this.headers });

      this.ws.onopen = () => {
        this.reset = setInterval(() => {
          this.ws!.send("ping");
        }, this.ping_Interval);
        resolve();
      };

      this.ws.onmessage = (evt: WS.MessageEvent) => {
        const result = evt.data;
        this.timeStamp = Math.floor(Date.now() / 1000);
        trigger("tick", [result]);
        const resultStr =
          typeof result === "string" ? result : JSON.stringify(result);
        resolve(resultStr);
      };

      this.stopInterval = setInterval(() => {
        const currentTimeStamp = Math.floor(Date.now() / 1000);
        const lastMessageTimeStamp = currentTimeStamp - this.timeStamp;
        // Detecting the stale connection
        if (lastMessageTimeStamp > 20) {
          if (this.ws?.readyState === this.open) {
            this.ws.close();
          }
          if (this.reset) clearInterval(this.reset);
          if (this.stopInterval) clearInterval(this.stopInterval);
          this.connect();
        }
      }, 5000);

      this.ws.onerror = (evt: WS.ErrorEvent) => {
        const statusMatch = /\d{3}/.exec(evt.message ?? "");
        if (statusMatch?.[0] === "404") {
          throw new Error(evt.message);
        }
        try {
          if (this.ws?.readyState === this.open) {
            this.ws.close();
          }
          if (this.reset) clearInterval(this.reset);
        } catch (error) {
          throw new Error(
            error instanceof Error ? error.message : String(error)
          );
        }
      };

      this.ws.onclose = () => {
        // Socket closed
      };
    });
  }

  on(e: keyof Triggers, callback: Callback): void {
    if (triggers.hasOwnProperty(e)) {
      triggers[e].push(callback);
    }
  }

  close(): void {
    if (this.stopInterval) clearInterval(this.stopInterval);
    if (this.ws) this.ws.close();
  }
}

function trigger(e: keyof Triggers, args?: any[]): void {
  if (!triggers[e]) return;
  for (const callback of triggers[e]) {
    callback.apply(callback, args ?? []);
  }
}

export default WSOrderUpdates;
