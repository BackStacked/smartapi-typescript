import axios, { AxiosInstance, AxiosRequestConfig } from "axios";
import querystring from "node:querystring";
import address from "address";
import publicIp from "public-ip";
import https from "node:https";
import { API } from "../config/api";
import { errorLogger } from "./winston_log";
import {
  SmartAPIParams,
  OrderParams,
  ModifyOrderParams,
  CancelOrderParams,
  ConvertPositionParams,
  GTTRuleParams,
  ModifyGTTRuleParams,
  CancelGTTRuleParams,
  GTTRuleDetailsParams,
  GTTRuleListParams,
  CandleDataParams,
  SessionExpiryHook,
} from "./types";

class SmartApi {
  public totp?: string;
  public api_key: string;
  public client_code: string | null;
  public root: string;
  public timeout: number;
  public debug: boolean;
  public access_token: string | null;
  public refresh_token: string | null;
  public default_login_uri: string;
  public session_expiry_hook: SessionExpiryHook | null;
  public local_ip: string | null;
  public mac_addr: string | null;
  public public_ip: string | null;

  private readonly requestInstance: AxiosInstance;

  constructor(params: SmartAPIParams) {
    this.totp = params.totp;
    this.api_key = params.api_key;
    this.client_code = params.client_code || null;
    this.root = params.root || API.root;
    this.timeout = params.timeout || API.timeout;
    this.debug = params.debug || API.debug;
    this.access_token = params.access_token || null;
    this.refresh_token = params.refresh_token || null;
    this.default_login_uri = API.login;
    this.session_expiry_hook = null;

    this.local_ip = null;
    this.mac_addr = null;
    this.public_ip = null;

    address((err, addrs) => {
      if (!err && addrs) {
        this.local_ip = addrs.ip;
        this.mac_addr = addrs.mac;
      }
    });

    this.requestInstance = axios.create({
      baseURL: this.root,
      timeout: this.timeout,
      headers: {
        "X-ClientLocalIP": this.local_ip,
        "X-ClientPublicIP": this.public_ip,
        "X-MACAddress": this.mac_addr,
      },
      paramsSerializer: (params) => querystring.stringify(params),
      httpsAgent: new https.Agent({
        minVersion: "TLSv1.2",
        maxVersion: "TLSv1.3",
      }),
    });

    // Set content type as form encoded for PUT and POST
    this.requestInstance.defaults.headers.post["Content-Type"] =
      "application/json";
    this.requestInstance.defaults.headers.put["Content-Type"] =
      "application/json";

    // Add a request interceptor
    this.requestInstance.interceptors.request.use((request) => {
      return request;
    });

    // Add a response interceptor
    this.requestInstance.interceptors.response.use(
      (response) => {
        const contentType = response.headers["content-type"];
        if (contentType === "application/json") {
          if (response.data?.status === false) {
            if (
              response.data.errorcode === "AG8001" ||
              response.data.errorcode === "AG8002"
            ) {
              if (this.session_expiry_hook) {
                this.session_expiry_hook();
              }
            }
          }
          return response.data;
        } else if (contentType === "text/csv") {
          return response.data;
        } else {
          return response.data;
        }
      },
      (error) => {
        let errorObj = {
          status: "error",
          error: error,
          message: "",
        };

        if (error.response) {
          errorObj.message = error.response.statusText;
          errorLogger.error(errorObj.message, error);
        } else if (error.request) {
          errorObj.message = "No response received from server";
          errorLogger.error(errorObj.message, error);
        } else {
          errorObj.message = error.message;
          errorLogger.error(errorObj.message, error);
        }

        return Promise.reject(new Error(errorObj.message));
      }
    );
  }

  public async initPublicIp(): Promise<void> {
    try {
      this.public_ip = await publicIp.v4();
    } catch (error) {}
  }

  setAccessToken(access_token: string): void {
    this.access_token = access_token;
  }

  setPublicToken(refresh_token: string): void {
    this.refresh_token = refresh_token;
  }

  setClientCode(client_code: string): void {
    this.client_code = client_code;
  }

  setSessionExpiryHook(cb: SessionExpiryHook): void {
    this.session_expiry_hook = cb;
  }

  async generateSession(
    client_code: string,
    password: string,
    totp: string
  ): Promise<any> {
    const params = {
      clientcode: client_code,
      password: password,
      totp: totp,
    };

    const token_data = this.postRequest("user_login", params);

    token_data
      .then((response) => {
        if (response.status) {
          this.setClientCode(client_code);
          if (response.data) {
            if (response.data.jwtToken) {
              this.setAccessToken(response.data.jwtToken);
            }
            if (response.data.refreshToken) {
              this.setPublicToken(response.data.refreshToken);
            }
          }
        }
      })
      .catch((err) => {
        throw err;
      });

    return token_data;
  }

  getLoginURL(): string {
    return this.default_login_uri + "?api_key=" + this.api_key;
  }

  async generateToken(refresh_token: string): Promise<any> {
    const token_data = this.postRequest("generate_token", {
      refreshToken: refresh_token,
    });

    token_data.then((response) => {
      if (response.status) {
        this.setAccessToken(response.data.jwtToken);
        this.setPublicToken(response.data.refreshToken);
      }
    });

    return token_data;
  }

  logout(
    client_code: string | null
  ): Promise<any> | { status: number; message: string } {
    if (client_code === null) {
      return {
        status: 500,
        message: "Client Code is required.",
      };
    }
    return this.postRequest("logout", { clientcode: client_code });
  }

  getProfile(): Promise<any> {
    return this.getRequest("get_profile");
  }

  placeOrder(params: OrderParams): Promise<any> {
    return this.postRequest("order_place", params);
  }

  modifyOrder(params: ModifyOrderParams): Promise<any> {
    return this.postRequest("order_modify", params);
  }

  cancelOrder(params: CancelOrderParams): Promise<any> {
    return this.postRequest("order_cancel", params);
  }

  getOrderBook(): Promise<any> {
    return this.getRequest("order_get_book");
  }

  getTradeBook(): Promise<any> {
    return this.getRequest("get_tradebook");
  }

  getRMS(): Promise<any> {
    return this.getRequest("get_rms");
  }

  getHolding(): Promise<any> {
    return this.getRequest("get_holding");
  }

  getPosition(): Promise<any> {
    return this.getRequest("get_position");
  }

  convertPosition(params: ConvertPositionParams): Promise<any> {
    return this.postRequest("convert_position", params);
  }

  createRule(params: GTTRuleParams): Promise<any> {
    return this.postRequest("create_rule", params);
  }

  modifyRule(params: ModifyGTTRuleParams): Promise<any> {
    return this.postRequest("modify_rule", params);
  }

  cancelRule(params: CancelGTTRuleParams): Promise<any> {
    return this.postRequest("cancel_rule", params);
  }

  ruleDetails(params: GTTRuleDetailsParams): Promise<any> {
    return this.postRequest("rule_details", params);
  }

  ruleList(
    params: GTTRuleListParams
  ): Promise<any> | { status: number; message: string } {
    if (Array.isArray(params.status)) {
      return this.postRequest("rule_list", params);
    } else {
      return {
        status: 500,
        message:
          "Invalid status. Please refer Smart API documentation for more details.",
      };
    }
  }

  marketData(params: any): Promise<any> {
    return this.postRequest("market_data", params);
  }

  async searchScrip(params: any): Promise<any> {
    return this.postRequest("search_scrip", params)
      .then((data) => {
        if (data?.status === true && data?.data?.length > 0) {
          const tradingSymbols = data.data.map((item: any, index: number) => {
            return `${index + 1}. exchange: ${item.exchange}, tradingsymbol: ${
              item.tradingsymbol
            }, symboltoken: ${item.symboltoken}`;
          });
          const searchData = `Search successful. Found ${
            data.data.length
          } trading symbols for the given query:\n${tradingSymbols.join("\n")}`;
          console.log(searchData);
          return data.data;
        } else if (data?.status === true && data?.data?.length === 0) {
          console.log(
            "Search successful. No matching trading symbols found for the given query."
          );
          return data.data;
        } else {
          return data;
        }
      })
      .catch((error) => {
        return error;
      });
  }

  getAllHolding(): Promise<any> {
    return this.getRequest("get_all_holding");
  }

  indOrderDetails(qParams: string): Promise<any> {
    return this.getRequestQParams("ind_order_details", qParams);
  }

  marginApi(params: any): Promise<any> {
    return this.postRequest("margin_api", params);
  }

  getCandleData(params: CandleDataParams): Promise<any> {
    return this.postRequest("candle_data", params);
  }

  getOIData(params: any): Promise<any> {
    return this.postRequest("oi_data", params);
  }

  estimateCharges(params: any): Promise<any> {
    return this.postRequest("estimateCharges", params);
  }

  verifyDis(params: any): Promise<any> {
    return this.postRequest("verifyDis", params);
  }

  generateTPIN(params: any): Promise<any> {
    return this.postRequest("generateTPIN", params);
  }

  getTranStatus(params: any): Promise<any> {
    return this.postRequest("getTranStatus", params);
  }

  optionGreek(params: any): Promise<any> {
    return this.postRequest("optionGreek", params);
  }

  gainersLosers(params: any): Promise<any> {
    return this.postRequest("gainersLosers", params);
  }

  putCallRatio(): Promise<any> {
    return this.getRequest("putCallRatio");
  }

  nseIntraday(): Promise<any> {
    return this.getRequest("nseIntraday");
  }

  bseIntraday(): Promise<any> {
    return this.getRequest("bseIntraday");
  }

  oIBuildup(params: any): Promise<any> {
    return this.postRequest("OIBuildup", params);
  }

  private getRequest(
    route: string,
    params?: any,
    responseType?: string,
    responseTransformer?: any
  ): Promise<any> {
    return this.requestUtil(
      route,
      "GET",
      params || {},
      responseType,
      responseTransformer
    );
  }

  private postRequest(
    route: string,
    params?: any,
    responseType?: string,
    responseTransformer?: any
  ): Promise<any> {
    return this.requestUtil(
      route,
      "POST",
      params || {},
      responseType,
      responseTransformer
    );
  }

  private getRequestQParams(route: string, qParams: string): Promise<any> {
    return this.requestUtilQParams(route, "GET", qParams);
  }

  private requestUtil(
    route: string,
    method: string,
    params: any,
    responseType?: string,
    responseTransformer?: any
  ): Promise<any> {
    const url = (API as any)[route];
    let payload = null;

    if (method !== "GET" && method !== "DELETE") {
      payload = params;
    }

    const options: AxiosRequestConfig = {
      method: method as any,
      url: url,
      data: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-UserType": "USER",
        "X-SourceID": "WEB",
        "X-PrivateKey": this.api_key,
      },
    };

    if (this.access_token) {
      options.headers!["Authorization"] = "Bearer " + this.access_token;
    }

    if (responseTransformer) {
      options.transformResponse = (
        axios.defaults.transformResponse as any[]
      ).concat(responseTransformer);
    }

    return this.requestInstance.request(options);
  }

  private requestUtilQParams(
    route: string,
    method: string,
    qParams: string
  ): Promise<any> {
    let url = (API as any)[route];
    const payload = null;

    if (qParams) {
      url = `${url}/${qParams}`;
    }

    const options: AxiosRequestConfig = {
      method: method as any,
      url: url,
      data: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-UserType": "USER",
        "X-SourceID": "WEB",
        "X-PrivateKey": this.api_key,
      },
    };

    if (this.access_token) {
      options.headers!["Authorization"] = "Bearer " + this.access_token;
    }

    return this.requestInstance.request(options);
  }
}

export default SmartApi;
