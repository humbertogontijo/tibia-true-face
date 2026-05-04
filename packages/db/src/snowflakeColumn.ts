import { customType } from 'drizzle-orm/pg-core'
import {
  snowflakeBase64UrlToBigInt,
  snowflakeBigIntToBase64Url,
} from '@tibia-true-face/shared/snowflakeCodec'

/**
 * Maps Postgres `bigint` (snowflake_id()) ↔ base64url string in application code.
 * Avoids JS number precision issues and keeps a stable wire format for JSON and URLs.
 */
export const snowflakeColumn = customType<{ data: string; driverData: bigint }>({
  dataType() {
    return 'bigint'
  },
  fromDriver(value) {
    const n =
      typeof value === 'bigint'
        ? value
        : BigInt(String(value))
    return snowflakeBigIntToBase64Url(n)
  },
  toDriver(value: string) {
    return snowflakeBase64UrlToBigInt(value)
  },
})
