import WS from "ws";
import { Parser } from "binary-parser";
import { CONSTANTS, ACTION, MODE, EXCHANGES } from "../config/constant";
import { WebSocketV2Params, FetchDataRequest } from "./types";

type Callback = (...args: any[]) => void;

interface Triggers {
  connect: Callback[];
  tick: Callback[];
}

const triggers: Triggers = {
  connect: [],
  tick: [],
};

class WebSocketV2 {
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
  private subscribeData: FetchDataRequest[] = [];
  private reset: NodeJS.Timeout | null = null;
  private readonly open: number = 1;
  private customErrorHandler: boolean = false;
  private reconnectionTime: number = 0;
  private reconnectionType: string | null = null;
  private expMultiplier: number = 0;
  private isReconnect: boolean = false;

  constructor(params: WebSocketV2Params) {
    const { clientcode, jwttoken, apikey, feedtype } = params;

    this.headers = {
      "x-client-code": clientcode,
      Authorization: jwttoken,
      "x-api-key": apikey,
      "x-feed-token": feedtype,
    };

    this.url = CONSTANTS.websocketURL;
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
        if (this.subscribeData.length > 0) {
          const reSubscribe = this.subscribeData;
          this.subscribeData = [];
          reSubscribe.forEach((data) => {
            this.fetchData(data);
          });
        }
        this.reset = setInterval(() => {
          this.ws!.send("ping");
        }, this.ping_Interval);
        resolve();
      };

      this.ws.onmessage = (evt: WS.MessageEvent) => {
        const result = evt.data;
        this.timeStamp = Math.floor(Date.now() / 1000);
        const buf = Buffer.from(result as Buffer);
        const receivedData = setResponse(buf, result);
        trigger("tick", [receivedData]);
        const resultStr =
          typeof result === "string" ? result : JSON.stringify(result);
        resolve(resultStr);
      };

      this.stopInterval = setInterval(() => {
        const currentTimeStamp = Math.floor(Date.now() / 1000);
        const lastMessageTimeStamp = currentTimeStamp - this.timeStamp;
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
        if (this.customErrorHandler) {
          reject(new Error(evt.message || "WebSocket error"));
        } else {
          const statusMatch = /\d{3}/.exec(evt.message ?? "");
          if (statusMatch?.[0] === "401") {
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
        }
      };

      this.ws.onclose = () => {
        if (this.isReconnect) {
          if (this.reconnectionType === "simple") {
            setTimeout(() => {
              if (this.reset) clearInterval(this.reset);
              if (this.stopInterval) clearInterval(this.stopInterval);
              this.connect();
            }, this.reconnectionTime);
          } else if (this.reconnectionType === "exponential") {
            setTimeout(() => {
              if (this.reset) clearInterval(this.reset);
              if (this.stopInterval) clearInterval(this.stopInterval);
              this.connect();
              this.reconnectionTime *= this.expMultiplier;
            }, this.reconnectionTime);
          }
        }
      };
    });
  }

  fetchData(json_req: FetchDataRequest): void {
    this.subscribeData.push(json_req);
    const { correlationID, action, mode, exchangeType, tokens } = json_req;

    if (action !== ACTION.Subscribe && action !== ACTION.Unsubscribe) {
      throw new Error("Invalid Action value passed");
    }

    if (
      mode !== MODE.LTP &&
      mode !== MODE.Quote &&
      mode !== MODE.SnapQuote &&
      mode !== MODE.Depth
    ) {
      throw new Error("Invalid Mode value passed");
    }

    if (
      exchangeType !== EXCHANGES.bse_cm &&
      exchangeType !== EXCHANGES.bse_fo &&
      exchangeType !== EXCHANGES.cde_fo &&
      exchangeType !== EXCHANGES.mcx_fo &&
      exchangeType !== EXCHANGES.ncx_fo &&
      exchangeType !== EXCHANGES.nse_cm &&
      exchangeType !== EXCHANGES.nse_fo
    ) {
      throw new Error("Invalid Exchange type passed");
    }

    if (mode === MODE.Depth) {
      if (tokens.length > 50) {
        throw new Error(
          "Quota exceeded: You can subscribe to a maximum of 50 tokens"
        );
      }
      if (mode === MODE.Depth && exchangeType !== EXCHANGES.nse_cm) {
        throw new Error(
          "Invalid exchange type: Please check the exchange type and try again"
        );
      }
    }

    const reqBody: any = {
      action,
      params: {
        mode,
        tokenList: [
          {
            exchangeType,
            tokens,
          },
        ],
      },
    };

    if (correlationID) {
      reqBody.correlationID = correlationID;
    }

    if (this.ws?.readyState === this.open) {
      this.ws.send(JSON.stringify(reqBody));
    }
  }

  on(e: keyof Triggers, callback: Callback): void {
    if (triggers.hasOwnProperty(e)) {
      triggers[e].push(callback);
    }
  }

  close(): void {
    this.isReconnect = false;
    if (this.stopInterval) clearInterval(this.stopInterval);
    if (this.ws) this.ws.close();
  }

  customError(): void {
    this.customErrorHandler = true;
  }

  reconnection(type: string, delTime: number, multiplier: number): void {
    this.isReconnect = true;
    this.reconnectionType = type;
    if (this.reconnectionType === "simple") {
      this.reconnectionTime = delTime;
    }
    if (this.reconnectionType === "exponential") {
      this.reconnectionTime = delTime * multiplier;
      this.expMultiplier = multiplier;
    }
  }
}

function trigger(e: keyof Triggers, args?: any[]): void {
  if (!triggers[e]) return;
  for (const callback of triggers[e]) {
    callback.apply(callback, args ?? []);
  }
}

function _atos(array: number[]): string {
  const newarray: string[] = [];
  try {
    for (const byte of array) {
      newarray.push(String.fromCodePoint(byte));
    }
  } catch (e) {
    throw new Error(e instanceof Error ? e.message : String(e));
  }

  const token = JSON.stringify(newarray.join(""));
  return token.replaceAll(String.raw`\u0000`, "");
}

function LTP(buf: Buffer): any {
  const ltp = new Parser()
    .endianness("little")
    .int8("subscription_mode", { formatter: toNumber })
    .int8("exchange_type", { formatter: toNumber })
    .array("token", {
      type: "uint8",
      length: 25,
      formatter: _atos,
    })
    .int64("sequence_number", { formatter: toNumber })
    .int64("exchange_timestamp", { formatter: toNumber })
    .int32("last_traded_price", { formatter: toNumber });

  return ltp.parse(buf);
}

function QUOTE(buf: Buffer): any {
  const quote = new Parser()
    .endianness("little")
    .uint8("subscription_mode", { formatter: toNumber, length: 1 })
    .uint8("exchange_type", { formatter: toNumber, length: 1 })
    .array("token", { type: "int8", length: 25, formatter: _atos })
    .uint64("sequence_number", { formatter: toNumber, length: 8 })
    .uint64("exchange_timestamp", { formatter: toNumber, length: 8 })
    .uint64("last_traded_price", { formatter: toNumber, length: 8 })
    .int64("last_traded_quantity", { formatter: toNumber, length: 8 })
    .int64("avg_traded_price", { formatter: toNumber, length: 8 })
    .int64("vol_traded", { formatter: toNumber, length: 8 })
    .doublele("total_buy_quantity", { formatter: toNumber, length: 8 })
    .doublele("total_sell_quantity", { formatter: toNumber, length: 8 })
    .int64("open_price_day", { formatter: toNumber, length: 8 })
    .int64("high_price_day", { formatter: toNumber, length: 8 })
    .int64("low_price_day", { formatter: toNumber, length: 8 })
    .int64("close_price", {
      formatter: toNumber,
      length: 8,
    });

  return quote.parse(buf);
}

function SNAP_QUOTE(buf: Buffer): any {
  const bestFiveData = new Parser()
    .endianness("little")
    .int16("flag", { formatter: toNumber, length: 2 })
    .int64("quantity", { formatter: toNumber, length: 8 })
    .int64("price", { formatter: toNumber, length: 8 })
    .int16("no_of_orders", { formatter: toNumber, length: 2 });

  const snapQuote = new Parser()
    .endianness("little")
    .uint8("subscription_mode", { formatter: toNumber, length: 1 })
    .uint8("exchange_type", { formatter: toNumber, length: 1 })
    .array("token", { type: "int8", length: 25, formatter: _atos })
    .uint64("sequence_number", { formatter: toNumber, length: 8 })
    .uint64("exchange_timestamp", { formatter: toNumber, length: 8 })
    .uint64("last_traded_price", { formatter: toNumber, length: 8 })
    .int64("last_traded_quantity", { formatter: toNumber, length: 8 })
    .int64("avg_traded_price", { formatter: toNumber, length: 8 })
    .int64("vol_traded", { formatter: toNumber, length: 8 })
    .doublele("total_buy_quantity", { formatter: toNumber, length: 8 })
    .doublele("total_sell_quantity", { formatter: toNumber, length: 8 })
    .int64("open_price_day", { formatter: toNumber, length: 8 })
    .int64("high_price_day", { formatter: toNumber, length: 8 })
    .int64("low_price_day", { formatter: toNumber, length: 8 })
    .int64("close_price", {
      formatter: toNumber,
      length: 8,
    })
    .int64("last_traded_timestamp", { formatter: toNumber, length: 8 })
    .int64("open_interest", { formatter: toNumber, length: 8 })
    .doublele("open_interest_change", {
      formatter: toNumber,
      length: 8,
    })
    .array("best_5_buy_data", { type: bestFiveData, lengthInBytes: 100 })
    .array("best_5_sell_data", { type: bestFiveData, lengthInBytes: 100 })
    .int64("upper_circuit", { formatter: toNumber, length: 8 })
    .int64("lower_circuit", { formatter: toNumber, length: 8 })
    .int64("fiftytwo_week_high", {
      formatter: toNumber,
      length: 8,
    })
    .int64("fiftytwo_week_low", { formatter: toNumber, length: 8 });

  return snapQuote.parse(buf);
}

function DEPTH(buf: Buffer): any {
  const depthTwenty = new Parser()
    .endianness("little")
    .int32("quantity", { formatter: toNumber, length: 4 })
    .int32("price", { formatter: toNumber, length: 4 })
    .int16("no_of_orders", { formatter: toNumber, length: 2 });

  const depth = new Parser()
    .endianness("little")
    .uint8("subscription_mode", { formatter: toNumber, length: 1 })
    .uint8("exchange_type", { formatter: toNumber, length: 1 })
    .array("token", { type: "int8", length: 25, formatter: _atos })
    .uint64("exchange_timestamp", { formatter: toNumber, length: 8 })
    .int64("packet_received_time", { formatter: toNumber, length: 8 })
    .array("depth_twenty_buy_data", { type: depthTwenty, lengthInBytes: 200 })
    .array("depth_twenty_sell_data", {
      type: depthTwenty,
      lengthInBytes: 200,
    });

  return depth.parse(buf);
}

function toNumber(number: number | bigint): string {
  return number.toString();
}

function setResponse(buf: Buffer, result: any): any {
  const subscription_mode = new Parser().uint8("subscription_mode");

  switch (subscription_mode.parse(buf)?.subscription_mode) {
    case MODE.LTP:
      return LTP(buf);
    case MODE.Quote:
      return QUOTE(buf);
    case MODE.SnapQuote:
      return SNAP_QUOTE(buf);
    case MODE.Depth:
      return DEPTH(buf);
    default:
      return result;
  }
}

export default WebSocketV2;
