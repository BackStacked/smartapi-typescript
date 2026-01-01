# SmartAPI TypeScript Migration

This project has been migrated from JavaScript to TypeScript for improved type safety and developer experience.

## Installation

```bash
npm install
```

## Building the project

To compile TypeScript to JavaScript:

```bash
npm run build
```

This will compile all TypeScript files from `lib/` and `config/` directories into the `dist/` folder.

## Usage

### Getting started with API

```typescript
import { SmartAPI, WebSocket, WebSocketV2 } from "smartapi-javascript";

const smart_api = new SmartAPI({
  api_key: "smartapi_key", // PROVIDE YOUR API KEY HERE
  // OPTIONAL : If user has valid access token and refresh token then it can be directly passed to the constructor.
  // access_token: "YOUR_ACCESS_TOKEN",
  // refresh_token: "YOUR_REFRESH_TOKEN"
});

// If user does not have valid access token and refresh token then use generateSession method
smart_api
  .generateSession("CLIENT_CODE", "PASSWORD", "TOTP")
  .then((data) => {
    return smart_api.getProfile();
  })
  .then((data) => {
    console.log("Profile:", data);
  })
  .catch((ex) => {
    console.error("Error:", ex);
  });

// TO HANDLE SESSION EXPIRY, USERS CAN PROVIDE A CUSTOM FUNCTION AS PARAMETER TO setSessionExpiryHook METHOD
smart_api.setSessionExpiryHook(() => {
  console.log("User loggedout");
  // NEW AUTHENTICATION CAN TAKE PLACE HERE
});
```

### Getting started with SmartAPI WebSockets

```typescript
// Old websocket
import { WebSocket } from "smartapi-javascript";

const web_socket = new WebSocket({
  client_code: "CLIENT_CODE",
  feed_token: "FEED_TOKEN",
});

web_socket.connect().then(() => {
  web_socket.runScript("SCRIPT", "TASK"); // SCRIPT: nse_cm|2885, mcx_fo|222900  TASK: mw|sfi|dp

  setTimeout(() => {
    web_socket.close();
  }, 3000);
});

web_socket.on("tick", (data) => {
  console.log("receiveTick:", data);
});
```

```typescript
// New websocket
import { WebSocketClient } from "smartapi-javascript";

const web_socket = new WebSocketClient({
  clientcode: "CLIENT_CODE",
  jwttoken: "jwt_token",
  apikey: "smartapi_key",
  feedtype: "order_feed",
});

web_socket.connect().then(() => {
  web_socket.fetchData("subscribe", "order_feed");

  setTimeout(() => {
    web_socket.close();
  }, 60000);
});

web_socket.on("tick", (data) => {
  console.log("receiveTick:", data);
});
```

```typescript
// WebSocket V2
import { WebSocketV2 } from "smartapi-javascript";
import { ACTION, MODE, EXCHANGES } from "smartapi-javascript";

const web_socket = new WebSocketV2({
  jwttoken: "JWT_TOKEN",
  apikey: "API_KEY",
  clientcode: "Client_code",
  feedtype: "FEED_TYPE",
});

web_socket.connect().then(() => {
  const json_req = {
    correlationID: "correlation_id",
    action: ACTION.Subscribe,
    mode: MODE.LTP,
    exchangeType: EXCHANGES.nse_cm,
    tokens: ["123"],
  };

  web_socket.fetchData(json_req);
  web_socket.on("tick", (data) => {
    console.log("receiveTick:", data);
  });
});
```

## TypeScript Support

This package now includes full TypeScript support with:

- Type definitions for all classes and methods
- Interfaces for all parameter objects
- IntelliSense support in compatible IDEs
- Compile-time type checking

## Development

1. Install dependencies: `npm install`
2. Make changes to TypeScript files in `lib/` or `config/`
3. Build the project: `npm run build`
4. Test your changes: `npm test`

## Migration Notes

All JavaScript files have been converted to TypeScript:

- `lib/*.js` → `lib/*.ts`
- `config/*.js` → `config/*.ts`

The compiled JavaScript output will be in the `dist/` directory after running `npm run build`.

## Version History

### Version 1.0.1

- Full TypeScript migration
- Added comprehensive type definitions
- Improved type safety across all modules
- Updated build process with TypeScript compiler
