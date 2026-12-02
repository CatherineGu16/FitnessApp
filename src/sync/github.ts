/**
 * Minimal GitHub REST client for the Contents API, called directly from the browser.
 * The token is only ever sent in the Authorization header to api.github.com — never logged,
 * never put in URLs, and never included in error messages.
 */

const API = 'https://api.github.com'

export class AuthError extends Error {}
export class ConflictError extends Error {}
export class NetworkError extends Error {}
export class HttpError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export interface RepoInfo {
  fullName: string
  isPrivate: boolean
  canPush: boolean | undefined
}

export interface RemoteFile {
  text: string
  sha: string
}

const enc = new TextEncoder()
const dec = new TextDecoder()

export function toBase64(text: string): string {
  const bytes = enc.encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

export function fromBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return dec.decode(bytes)
}

const NAME = /^[A-Za-z0-9_.-]{1,100}$/

export class GitHubClient {
  readonly owner: string
  readonly repo: string
  #token: string
  #fetch: typeof fetch

  constructor(token: string, owner: string, repo: string, fetchImpl: typeof fetch = (...a) => fetch(...a)) {
    this.#token = token
    this.owner = owner
    this.repo = repo
    this.#fetch = fetchImpl
    if (!NAME.test(owner) || !NAME.test(repo)) throw new Error('Owner and repo may only contain letters, numbers, "-", "_" and "."')
  }

  private async request(method: string, path: string, init: { body?: unknown; accept?: string } = {}) {
    let res: Response
    try {
      res = await this.#fetch(`${API}${path}`, {
        method,
        cache: 'no-store',
        headers: {
          Accept: init.accept ?? 'application/vnd.github+json',
          Authorization: `Bearer ${this.#token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
      })
    } catch {
      throw new NetworkError('Could not reach GitHub')
    }
    if (res.status === 401) throw new AuthError('GitHub rejected the access key. It may have expired or been deleted.')
    if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
      throw new HttpError('GitHub rate limit reached — will retry', 403)
    }
    if (res.status === 403) throw new AuthError('This access key doesn\'t have permission for the repo. It needs Contents set to Read and write.')
    return res
  }

  private contentsPath(path: string) {
    return `/repos/${this.owner}/${this.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`
  }

  async getRepo(): Promise<RepoInfo> {
    const res = await this.request('GET', `/repos/${this.owner}/${this.repo}`)
    if (res.status === 404) throw new HttpError('Repo not found, or the token cannot access it', 404)
    if (!res.ok) throw new HttpError(`GitHub error ${res.status}`, res.status)
    const j = await res.json()
    return { fullName: j.full_name, isPrivate: j.private === true, canPush: j.permissions?.push }
  }

  /** Files in a directory with their blob shas. A missing directory is empty. */
  async listDir(path: string): Promise<Map<string, string>> {
    const res = await this.request('GET', this.contentsPath(path))
    if (res.status === 404) return new Map()
    if (!res.ok) throw new HttpError(`GitHub error ${res.status} listing ${path}`, res.status)
    const items = (await res.json()) as { type: string; path: string; sha: string }[]
    if (!Array.isArray(items)) return new Map()
    return new Map(items.filter((i) => i.type === 'file').map((i) => [i.path, i.sha]))
  }

  async getFile(path: string): Promise<RemoteFile | null> {
    const res = await this.request('GET', this.contentsPath(path))
    if (res.status === 404) return null
    if (!res.ok) throw new HttpError(`GitHub error ${res.status} reading ${path}`, res.status)
    const j = (await res.json()) as { sha: string; content?: string; encoding?: string }
    if (j.encoding === 'base64' && j.content !== undefined) return { text: fromBase64(j.content), sha: j.sha }
    // Files over 1 MB come back without content; fetch the raw bytes instead.
    const raw = await this.request('GET', this.contentsPath(path), { accept: 'application/vnd.github.raw+json' })
    if (!raw.ok) throw new HttpError(`GitHub error ${raw.status} reading ${path}`, raw.status)
    return { text: await raw.text(), sha: j.sha }
  }

  /** Create or update a file. `sha` must be the current blob sha when updating. Returns the new sha. */
  async putFile(path: string, text: string, sha: string | undefined, message: string): Promise<string> {
    const res = await this.request('PUT', this.contentsPath(path), {
      body: { message, content: toBase64(text), ...(sha ? { sha } : {}) },
    })
    if (res.status === 409 || res.status === 422) throw new ConflictError(`${path} changed on GitHub`)
    if (!res.ok) throw new HttpError(`GitHub error ${res.status} writing ${path}`, res.status)
    const j = (await res.json()) as { content: { sha: string } }
    return j.content.sha
  }
}
