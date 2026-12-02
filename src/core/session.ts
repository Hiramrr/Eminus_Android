import { signIn, type Grant } from "./api"
import { secure } from "./storage"

interface Saved {
  username: string
  grant?: Grant
  password?: string
}

const KEY = "eminus.session"
const RENEW_MARGIN = 5 * 60_000

export class Session {
  username = ""
  grant?: Grant
  private password?: string
  private timer?: ReturnType<typeof setTimeout>
  private renewing?: Promise<string | undefined>
  onChange?: (grant: Grant | undefined) => void

  get token() {
    return this.grant?.token
  }
  get account() {
    return this.grant?.account ?? this.username
  }
  get keepsSignedIn() {
    return !!this.password
  }

  retainedCredentials(account: string): { user: string; password: string } | undefined {
    if (this.grant && this.account === account && this.username && this.password) {
      return { user: this.username, password: this.password }
    }
  }

  async restore(): Promise<boolean> {
    const saved = await secure.get<Saved>(KEY)
    if (!saved?.grant?.token) return false
    this.username = saved.username
    this.password = saved.password
    this.grant = saved.grant
    if (this.expired(saved.grant)) {
      const token = await this.renew()
      if (!token) return false
    }
    this.schedule()
    return true
  }

  async signIn(username: string, password: string, keep: boolean): Promise<Grant> {
    const grant = await signIn(username, password)
    this.username = username.trim()
    this.password = keep ? password : undefined
    this.grant = grant
    await this.save()
    this.schedule()
    this.onChange?.(grant)
    return grant
  }

  // Signs in again with the stored credentials. Concurrent callers share one attempt.
  renew(): Promise<string | undefined> {
    if (!this.password || !this.username) return Promise.resolve(undefined)
    this.renewing ??= (async () => {
      try {
        const grant = await signIn(this.username, this.password!)
        if (this.grant?.account && grant.account && grant.account !== this.grant.account) return undefined
        this.grant = grant
        await this.save()
        this.schedule()
        this.onChange?.(grant)
        return grant.token
      } catch {
        return undefined
      } finally {
        this.renewing = undefined
      }
    })()
    return this.renewing
  }

  async signOut(): Promise<void> {
    clearTimeout(this.timer)
    this.grant = undefined
    this.password = undefined
    await secure.remove(KEY)
    this.onChange?.(undefined)
  }

  private expired(grant: Grant) {
    return grant.exp != null && grant.exp * 1000 <= Date.now()
  }

  private schedule() {
    clearTimeout(this.timer)
    if (!this.password || !this.grant?.exp) return
    const wait = Math.max(this.grant.exp * 1000 - Date.now() - RENEW_MARGIN, 10_000)
    this.timer = setTimeout(() => void this.renew(), Math.min(wait, 2_147_000_000))
  }

  private save() {
    return secure.set(KEY, { username: this.username, grant: this.grant, password: this.password } satisfies Saved)
  }
}

export const session = new Session()
