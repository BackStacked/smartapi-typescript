import { createLogger, format, transports } from "winston";

// Create a logger for error logs
export const errorLogger = createLogger({
  format: format.combine(
    format.timestamp(),
    format.printf((info: any) => {
      let logMessage = `${info.timestamp} [${info.level.toUpperCase()}] - ${
        info.message
      }`;
      if (info?.response?.config?.url) {
        logMessage += ` - Request URL : ${info.response.config.url}`;
      }
      if (info?.response?.config?.headers) {
        logMessage += ` - Request Headers : ${JSON.stringify(
          info.response.config.headers
        )}`;
      }
      if (info?.response?.config?.data) {
        logMessage += ` - Request Data : ${JSON.stringify(
          info.response.config.data
        )}`;
      }

      if (info?.response?.data) {
        logMessage += ` - Response Data : ${JSON.stringify(
          info.response.data
        )}`;
      } else {
        logMessage += ` - Response Data : ${info.response}`;
      }
      return logMessage;
    })
  ),
  transports: [new transports.File({ filename: "error.log", level: "error" })],
});
