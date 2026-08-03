#!/usr/bin/env node
import {
  OBSERVER_CLIENT_VERSION,
  ensureMiniWorldChangeRules,
  fetchObserverMiniWorldChanges,
  fetchObserverStatus,
  fetchObserverWorlds,
  loginWithAccessToken,
  parseObserverMwcWorlds,
} from './client'

function usage(): void {
  console.log(`tibia-observer — Tibia Observer API client

Usage:
  tibia-observer status
  tibia-observer login --token <5char> [--device <model>] [--client-version <ver>]
  tibia-observer configure-mwc --bearer <token> --worlds A,B,C
  tibia-observer mwc --bearer <token>
  tibia-observer worlds --bearer <token>
`)
  process.exit(1)
}

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name)
  if (i < 0) return undefined
  return args[i + 1]
}

function requireBearer(args: string[]): string {
  const token = (argValue(args, '--bearer') ?? '').trim()
  if (!token) {
    console.error('Missing --bearer')
    process.exit(1)
  }
  return token
}

async function main(): Promise<void> {
  const [, , cmd, ...args] = process.argv
  if (!cmd || cmd === '-h' || cmd === '--help') usage()

  if (cmd === 'status') {
    const s = await fetchObserverStatus()
    console.log(JSON.stringify(s.raw, null, 2))
    return
  }

  if (cmd === 'login') {
    const tokenArg = argValue(args, '--token')?.trim()
    if (!tokenArg) {
      console.error('Missing --token')
      process.exit(1)
    }
    const device = argValue(args, '--device') ?? 'M2007J20CG'
    const clientVersion = argValue(args, '--client-version') ?? OBSERVER_CLIENT_VERSION
    const result = await loginWithAccessToken({
      accessToken: tokenArg,
      deviceIdentification: device,
      clientVersion,
    })
    if (result.status !== 'success' || !result.bearerToken) {
      console.error(JSON.stringify({ status: result.status }, null, 2))
      process.exit(1)
    }
    console.log(result.bearerToken)
    return
  }

  if (cmd === 'configure-mwc') {
    const bearer = requireBearer(args)
    const worldsRaw = argValue(args, '--worlds') ?? ''
    const worlds = parseObserverMwcWorlds(worldsRaw)
    if (worlds.length === 0) {
      console.error('Missing --worlds')
      process.exit(1)
    }
    const result = await ensureMiniWorldChangeRules({ bearerToken: bearer, worlds })
    console.log(
      JSON.stringify(
        {
          worlds: result.worlds,
          catalogIds: result.catalogIds.length,
          truncated: result.truncated,
          rules: result.rules,
          bearerHint: `••••${result.bearerToken.slice(-4)}`,
        },
        null,
        2,
      ),
    )
    return
  }

  if (cmd === 'mwc') {
    const bearer = requireBearer(args)
    const items = await fetchObserverMiniWorldChanges({ bearerToken: bearer })
    console.log(JSON.stringify(items, null, 2))
    return
  }

  if (cmd === 'worlds') {
    const bearer = requireBearer(args)
    const worlds = await fetchObserverWorlds({ bearerToken: bearer })
    console.log(JSON.stringify(worlds, null, 2))
    return
  }

  usage()
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
