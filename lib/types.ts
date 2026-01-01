export interface SmartAPIParams {
  api_key: string;
  client_code?: string;
  root?: string;
  timeout?: number;
  debug?: boolean;
  access_token?: string;
  refresh_token?: string;
  totp?: string;
}

export interface OrderParams {
  variety: string;
  tradingsymbol: string;
  symboltoken: string;
  transactiontype: string;
  exchange: string;
  ordertype: string;
  producttype: string;
  duration: string;
  price: string;
  squareoff: string;
  stoploss: string;
  quantity: string;
  disclosedquantity?: string;
}

export interface ModifyOrderParams extends OrderParams {
  orderid: string;
}

export interface CancelOrderParams {
  variety: string;
  orderid: string;
}

export interface ConvertPositionParams {
  exchange: string;
  oldproducttype: string;
  newproducttype: string;
  tradingsymbol: string;
  transactiontype: string;
  quantity: number;
  type: string;
}

export interface GTTRuleParams {
  tradingsymbol: string;
  symboltoken: string;
  exchange: string;
  producttype: string;
  transactiontype: string;
  price: number;
  qty: number;
  disclosedqty: number;
  triggerprice: number;
  timeperiod: number;
}

export interface ModifyGTTRuleParams {
  id: number;
  symboltoken: string;
  exchange: string;
  qty: number;
}

export interface CancelGTTRuleParams {
  id: number;
  symboltoken: string;
  exchange: string;
}

export interface GTTRuleDetailsParams {
  id: number;
}

export interface GTTRuleListParams {
  status: string[];
  page: number;
  count: number;
}

export interface CandleDataParams {
  exchange: string;
  symboltoken: string;
  interval: string;
  fromdate: string;
  todate: string;
}

export interface WebSocketParams {
  client_code?: string;
  feed_token?: string;
  script?: string;
  task?: string;
  url?: string;
}

export interface WebSocketClientParams {
  clientcode: string;
  jwttoken: string;
  apikey: string;
  feedtype: string;
  url?: string;
}

export interface WebSocketV2Params {
  clientcode: string;
  jwttoken: string;
  apikey: string;
  feedtype: string;
}

export interface WSOrderUpdatesParams {
  clientcode: string;
  jwttoken: string;
  apikey: string;
  feedtype: string;
}

export interface FetchDataRequest {
  correlationID: string;
  action: number;
  mode: number;
  exchangeType: number;
  tokens: string[];
}

export type SessionExpiryHook = () => void;
