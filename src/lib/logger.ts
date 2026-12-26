import pino from 'pino'
import config from '../config'

// Structured JSON logs to stdout; the runtime (Docker, systemd, ...) decides where they go.
// Redaction is a safety net: code should never pass secrets to the logger in the first place.
const logger = pino({
  level: config.LOG_LEVEL,
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'password',
      '*.password',
      'password_hash',
      '*.password_hash',
      'refresh_token',
      '*.refresh_token',
      'access_token',
      '*.access_token',
      'authorization',
      '*.authorization',
      '*.headers.authorization',
      '*.headers.cookie',
    ],
    censor: '[REDACTED]',
  },
})

export default logger
