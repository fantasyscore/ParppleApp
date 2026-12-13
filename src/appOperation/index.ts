import admin from "./lib/admin";
import guest from "./lib/guest";
import customer from "./lib/customer";
import { ADMIN_TYPE, CUSTOMER_TYPE } from "./types";
import { config } from "../config/config";
import { reportApiErrorBody } from "../moderation/moderationState";

// A request that hangs (slow or dead network) must not keep a loader spinning forever; React Native's fetch has no
// timeout of its own. Uploads carry photos, so they get longer.
const REQUEST_TIMEOUT_MS = 30000;
const UPLOAD_TIMEOUT_MS = 120000;
const TIMEOUT_MESSAGE = "Request timed out. Please check your internet connection and try again.";
const NETWORK_MESSAGE = "No internet connection. Please check your network and try again.";
const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

export class ApiError extends Error {
  /** HTTP status of the failed response; 0 when no response arrived (timeout or network failure) */
  code: number;
  /** The `code` field of the error body (e.g. "ACCOUNT_BLOCKED"), when the server sent one */
  errorCode?: string;
  /** The `data` field of the error body, when the server sent one */
  errorData?: any;
  constructor(m: string, code: number = 0, errorCode?: string, errorData?: any) {
    super(m);
    this.code = code;
    this.errorCode = errorCode;
    this.errorData = errorData;
  }
}

export class AppOperation {
  base_url;
  root_path;
  admin;
  guest;
  customer;
  customerToken: string | null | undefined;
  /** Called when a signed-in request gets a 401 (the token stopped working); set once at app start */
  private unauthorizedHandler: (() => void) | null = null;
  constructor() {
    // Use centralized base URL from config
    this.base_url = config.BASE_URL;
    this.root_path = ``;
    this.admin = admin(this);
    this.guest = guest(this);
    this.customer = customer(this);
  }

  config(config: any) {
    if (config.url) {
      this.base_url = config.url;
    }
  }

  post(path: string, params: any, type: string = ADMIN_TYPE) {
    return this.send(path, "POST", null, params, type);
  }

  patch(path: string, params: any, type: string = ADMIN_TYPE) {
    return this.send(path, "PATCH", null, params, type);
  }

  put(path: string, params: any, type: string = ADMIN_TYPE) {
    return this.send(path, "PUT", null, params, type);
  }

  get(path: string, params?: any, data?: any, type: string = ADMIN_TYPE) {
    return this.send(path, "GET", params, data, type);
  }

  delete(path: string, params: any, type: string = ADMIN_TYPE) {
    return this.send(path, "DELETE", params, null, type);
  }

  send(url: string, method: string, params: any, data: any, type: string) {
    let uri = `${this.base_url}${this.root_path}${url}`;

    if (params) {
      let separator = "?";
      Object.keys(params).forEach((key) => {
        uri += `${separator}${key}=${params[key]}`;
        separator = "&";
      });
    }

    // check if there's any missing parameters
    const missingFields = uri.match(/(\{[a-zA-Z0-9_]+\})/g);
    if (missingFields && missingFields.length > 0) {
      return Promise.reject(
        `URL missing parameters: ${missingFields.join(", ")}`,
      );
    }

    const headers: any = {
      "Content-Type": "application/json",
    };

    if (this.customerToken && type === CUSTOMER_TYPE) {

      headers["Authorization"] = `${this.customerToken}`;
    }

    return new Promise((resolve, reject) => {
      console.log({
        uri,
        method,
        headers,
        data,
        ...params,
      });

      let bodyData = null;
      if (data instanceof FormData) {
        bodyData = data;
        headers["Content-Type"] = "multipart/form-data";
      } else {
        bodyData = JSON.stringify(data);
      }

      const controller = new AbortController();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, data instanceof FormData ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS);

      fetch(uri, { method, headers, body: bodyData, signal: controller.signal })
        .then((response) => {
          let status = response.status;
          if (response.ok) {
            return response
              .text()
              .then((responseData) => {
                let jsonData: any = JSON.parse(responseData);
                resolve({ ...jsonData, code: status });
              })
              .catch((errorResponse) =>
                Promise.reject({ code: status, data: errorResponse }),
              );
          }
          // Possible 401 or other network error
          return response
            .text()
            .then((errorResponse) =>
              Promise.reject({ code: status, data: errorResponse }),
            );
        })
        .catch((error) => {
          // console.log({ error });
          const status = typeof error?.code === "number" ? error.code : 0;
          if (status === 0) {
            // No HTTP response at all: either our timeout fired or the network request itself failed
            reject(new ApiError(timedOut ? TIMEOUT_MESSAGE : NETWORK_MESSAGE, 0));
            return;
          }
          const customError = this.getErrorMessageForResponse(error);
          let body: any = null;
          try {
            body = typeof error?.data === "string" ? JSON.parse(error.data) : null;
          } catch {
            // not JSON
          }
          // A blocked account or an open photo warning locks the whole app, whichever request found out first
          if (type === CUSTOMER_TYPE) reportApiErrorBody(status, body);
          // The token no longer works: log out on the phone. Only 401, and only for requests that carried the token
          // (a late answer to a request sent before logging out finds no token and is ignored by the handler).
          if (status === 401 && type === CUSTOMER_TYPE) {
            try {
              this.unauthorizedHandler?.();
            } catch (e) {
              console.warn("[AppOperation] unauthorized handler failed:", e);
            }
          }
          reject(new ApiError(customError || FALLBACK_MESSAGE, status, body?.code, body?.data));
        })
        .finally(() => clearTimeout(timeoutId));
    });
  }

  getErrorMessageForResponse(data:any) {
    // console.log("data:::::::::", data);
    let message = undefined;
    try {
      const body = JSON.parse(data.data);
      // Validation errors carry the text in `msg`, the others in `message`
      message = body?.message || body?.msg;
    } catch (e) {
      console.log(e);
    }

    switch (data.code) {
      // 100  Informational

      case 100: {
        message = message ? message : "Continue";
        break;
      }

      case 101: {
        message = message ? message : "Switching Protocols";
        break;
      }

      case 102: {
        message = message ? message : "Processing";
        break;
      }

      //Success

      case 201: {
        message = message ? message : "Created";
        break;
      }
      case 202: {
        message = message ? message : "Accepted";
        break;
      }
      case 203: {
        message = message ? message : "Non-authoritative Information";
        break;
      }
      case 204: {
        message = message ? message : "No Content";
        break;
      }
      case 205: {
        message = message ? message : "Reset Content";
        break;
      }
      case 206: {
        message = message ? message : "Partial Content";
        break;
      }
      case 207: {
        message = message ? message : "Multi-Status";
        break;
      }
      case 208: {
        message = message ? message : "Already Reported";
        break;
      }
      case 226: {
        message = message ? message : "IM Used";
        break;
      }

      // 300 Redirection

      case 300: {
        message = message ? message : "Multiple Choices";
        break;
      }
      case 301: {
        message = message ? message : "Moved Permanently";
        break;
      }
      case 302: {
        message = message ? message : "Found";
        break;
      }
      case 303: {
        message = message ? message : "See Other";
        break;
      }
      case 304: {
        message = message ? message : "Not Modified";
        break;
      }
      case 305: {
        message = message ? message : "Use Proxy";
        break;
      }
      case 307: {
        message = message ? message : "Temporary Redirect";
        break;
      }
      case 308: {
        message = message ? message : "Permanent Redirect";
        break;
      }

      // 400 Client Error

      case 400: {
        message = message ? message : "Bad Request";
        break;
      }
      case 401: {
        message = message ? message : "Unauthorized";
        break;
      }
      case 402: {
        message = message ? message : "Payment Required";
        break;
      }
      case 403: {
        message = message ? message : "Forbidden";
        break;
      }
      case 404: {
        message = message ? message : "Not Found";
        break;
      }
      case 405: {
        message = message ? message : "Method Not Allowed";
        break;
      }
      case 406: {
        message = message ? message : "Not Acceptable";
        break;
      }
      case 407: {
        message = message ? message : "Proxy Authentication Required";
        break;
      }
      case 408: {
        message = message ? message : "Request Timeout";
        break;
      }
      case 409: {
        message = message ? message : "Conflict";
        break;
      }
      case 410: {
        message = message ? message : "Gone";
        break;
      }
      case 411: {
        message = message ? message : "Length Required";
        break;
      }
      case 412: {
        message = message ? message : "Precondition Failed";
        break;
      }
      case 413: {
        message = message ? message : "Payload Too Large";
        break;
      }
      case 414: {
        message = message ? message : "Request-URI Too Long";
        break;
      }
      case 415: {
        message = message ? message : "Unsupported Media Type";
        break;
      }
      case 416: {
        message = message ? message : "Requested Range Not Satisfiable";
        break;
      }
      case 417: {
        message = message ? message : "Expectation Failed";
        break;
      }
      case 418: {
        message = message ? message : "I'm a teapot";
        break;
      }
      case 421: {
        message = message ? message : "Misdirected Request";
        break;
      }
      case 422: {
        message = message ? message : "Unprocessable Entity";
        break;
      }
      case 423: {
        message = message ? message : "Locked";
        break;
      }
      case 424: {
        message = message ? message : " Failed Dependency";
        break;
      }
      case 426: {
        message = message ? message : "Upgrade Required";
        break;
      }
      case 428: {
        message = message ? message : "Precondition Required";
        break;
      }
      case 429: {
        message = message ? message : "Too Many Requests";
        break;
      }
      case 431: {
        message = message ? message : "Request Header Fields Too Large";
        break;
      }
      case 444: {
        message = message ? message : "Connection Closed Without Response";
        break;
      }
      case 451: {
        message = message ? message : "Unavailable For Legal Reasons";
        break;
      }
      case 499: {
        message = message ? message : "Client Closed Request";
        break;
      }

      // 500 Server Error

      case 500: {
        message = message ? message : "Internal Server Error";
        break;
      }
      case 501: {
        message = message ? message : "Not Implemented";
        break;
      }
      case 502: {
        message = message ? message : "Internal Server Error";
        break;
      }
      case 503: {
        message = message ? message : "Service Unavailable";
        break;
      }
      case 504: {
        message = message ? message : "Gateway Timeout";
        break;
      }
      case 505: {
        message = message ? message : "HTTP Version Not Supported";
        break;
      }
      case 506: {
        message = message ? message : "Variant Also Negotiates";
        break;
      }
      case 507: {
        message = message ? message : "Insufficient Storage";
        break;
      }
      case 508: {
        message = message ? message : "Loop Detected";
        break;
      }
      case 510: {
        message = message ? message : "Not Extended";
        break;
      }
      case 511: {
        message = message ? message : "Network Authentication Required";
        break;
      }
      case 599: {
        message = message ? message : "Network Connect Timeout Error";
        break;
      }
    }

    return message;
  }

  setUnauthorizedHandler(handler: (() => void) | null) {
    this.unauthorizedHandler = handler;
  }

  /** The token was refused somewhere else (the chat socket): log out, the same as a 401 from the API */
  reportUnauthorized() {
    try {
      this.unauthorizedHandler?.();
    } catch (e) {
      console.warn("[AppOperation] unauthorized handler failed:", e);
    }
  }

  setCustomerToken(token: string) {
    this.customerToken = token;
  }
}

export const appOperation = new AppOperation();
