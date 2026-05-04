import { resolveNextDevMode } from '@tibia-true-face/core-web-next/next-dev-mode'
import { startNextApp } from '@tibia-true-face/core-web-next/run-next-app'

await startNextApp(resolveNextDevMode())
