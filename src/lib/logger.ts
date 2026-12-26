import pino from 'pino'
import config from '../config'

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
