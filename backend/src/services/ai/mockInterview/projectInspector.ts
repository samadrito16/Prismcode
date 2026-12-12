import { randomUUID } from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { maskSecretsAndPii } from '../gates.js';
import { inspectGithubProfile, type GitHubProfileSummary } from './profileInspector.js';

const GITHUB_API = 'https://api.github.com';
const PROJECT_CONTEXT_TTL_MS = 30 * 60 * 1000;
const MAX_GITHUB_RESPONSE_BYTES = 1_000_000;
const MAX_PROJECT_HTML_BYTES = 512 * 1024;

export interface GitHubPullRequestEvidence {
  number: number;
  title: string;
  url: string;
  state: 'open' | 'closed';
  updatedAt: string;
  authorLogin: string;
  bodyExcerpt: string;
  changedFiles: Array<{
    path: string;
    status: string;
    additions: number;
    deletions: number;
    patchExcerpt: string;
  }>;
}

export interface GitHubProjectEvidence {
  url: string;
  fullName: string;
  description: string | null;
  language: string | null;
  defaultBranch: string;
  readmeExcerpt: string;
  candidateGithubUsername: string | null;
  authorship: 'matched_profile' | 'unverified' | 'no_matching_public_changes_found';
  authoredPullRequests: GitHubPullRequestEvidence[];
  architectureFiles: Array<{
    path: string;
    category: 'database_schema' | 'architecture' | 'api_contract' | 'configuration';
    accountAttributed: boolean;
    commitMessage?: string;
    excerpt: string;
  }>;
  note: string;
}

export interface PublicProjectEvidence {
  url: string;
  title: string | null;
  description: string | null;
  visibleText: string;
  linkedRepositories: string[];
  warning?: string;
}

export interface InterviewProjectEvidence {
  githubProfile: GitHubProfileSummary | null;
  repository: GitHubProjectEvidence | null;
  portfolio: PublicProjectEvidence | null;
}

export interface InterviewProjectEvidenceSummary {
  repository: null | {
    url: string;
    fullName: string;
    candidateGithubUsername: string | null;
    authorship: GitHubProjectEvidence['authorship'];
    authoredPullRequests: Array<{ number: number; title: string; url: string; changedPaths: string[] }>;
    architectureFiles: Array<{
      path: string;
      category: GitHubProjectEvidence['architectureFiles'][number]['category'];
      accountAttributed: boolean;
    }>;
    note: string;
  };
  portfolio: null | {
    url: string;
    title: string | null;
    description: string | null;
    linkedRepositories: string[];
    warning?: string;
  };
}

export function summarizeInterviewProjectEvidence(evidence: InterviewProjectEvidence): InterviewProjectEvidenceSummary {
  return {
    repository: evidence.repository ? {
      url: evidence.repository.url,
      fullName: evidence.repository.fullName,
      candidateGithubUsername: evidence.repository.candidateGithubUsername,
      authorship: evidence.repository.authorship,
      authoredPullRequests: evidence.repository.authoredPullRequests.map(pull => ({
        number: pull.number,
        title: pull.title,
        url: pull.url,
        changedPaths: pull.changedFiles.map(file => file.path),
      })),
      architectureFiles: evidence.repository.architectureFiles.map(file => ({
        path: file.path,
        category: file.category,
        accountAttributed: file.accountAttributed,
      })),
      note: evidence.repository.note,
    } : null,
    portfolio: evidence.portfolio ? {
      url: evidence.portfolio.url,
      title: evidence.portfolio.title,
      description: evidence.portfolio.description,
      linkedRepositories: evidence.portfolio.linkedRepositories,
      ...(evidence.portfolio.warning && { warning: evidence.portfolio.warning }),
    } : null,
  };
}

interface StoredProjectContext {
  userId: string;
  githubUrl: string;
  githubRepoUrl: string;
  projectUrl: string;
  evidence: InterviewProjectEvidence;
  expiresAt: number;
  timer: NodeJS.Timeout;
}

const projectContexts = new Map<string, StoredProjectContext>();

function mask(value: unknown, max: number): string {
  return typeof value === 'string' ? maskSecretsAndPii(value).maskedText.slice(0, max) : '';
}

function cleanRepoUrl(input: string): { owner: string; repo: string; url: string } {
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    throw new Error('Enter a public GitHub repository URL such as https://github.com/owner/repo.');
  }
  const [owner, rawRepo, ...extra] = parsed.pathname.split('/').filter(Boolean);
  const repo = rawRepo?.replace(/\.git$/i, '');
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase().replace(/^www\./, '') !== 'github.com'
    || parsed.username || parsed.password || parsed.port || !owner || !repo || extra.length
    || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38}[A-Za-z0-9])?$/.test(owner)
    || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) {
    throw new Error('Enter a public GitHub repository URL such as https://github.com/owner/repo.');
  }
  return { owner, repo, url: `https://github.com/${owner}/${repo}` };
}

async function readLimitedBody(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxBytes) throw new Error('Public project evidence is too large to inspect.');
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error('Public project evidence is too large to inspect.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString('utf8');
}

async function githubJson<T>(path: string, maxBytes = MAX_GITHUB_RESPONSE_BYTES): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Codewise',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(`${GITHUB_API}/${path.replace(/^\//, '')}`, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) {
    if (response.status === 403) throw new Error('GitHub rate limit reached or repository access is unavailable.');
    if (response.status === 404) throw new Error('The GitHub repository is not public or could not be found.');
    throw new Error('GitHub project details could not be retrieved.');
  }
  return JSON.parse(await readLimitedBody(response, maxBytes)) as T;
}

function encodePath(path: string): string {
  return path.split('/').map(part => encodeURIComponent(part)).join('/');
}

function decodeGithubContent(content?: string, encoding?: string, max = 3000): string {
  if (!content || encoding !== 'base64') return '';
  return mask(Buffer.from(content.replace(/\s/g, ''), 'base64').toString('utf8'), max);
}

type GithubFile = { path: string; type?: string; size?: number };
type GithubPullRequest = {
  number: number;
  title: string;
  html_url: string;
  state: 'open' | 'closed';
  updated_at: string;
  body?: string | null;
  user?: { login?: string };
};
type GithubChangedFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
};

function categorizeFile(path: string): GitHubProjectEvidence['architectureFiles'][number]['category'] | null {
  const normalized = path.toLowerCase();
  if (/(?:^|\/)(?:schema\.(?:prisma|sql|ts|js)|db\/schema\.[^/]+)$/.test(normalized)
    || /(?:^|\/)(?:drizzle|schemas?)\/[^/]+\.(?:prisma|sql|ts|js)$/.test(normalized)
    || /(?:^|\/)(?:migrations?|prisma\/migrations)\/[^/]+\.(?:sql|prisma)$/.test(normalized)) return 'database_schema';
  if (/(?:^|\/)(?:architecture|system-design|design|adr|decisions)(?:\/|\.|$)/.test(normalized)
    || /(?:^|\/)(?:architecture|system-design|design|adr)[^/]*\.md$/.test(normalized)) return 'architecture';
  if (/(?:^|\/)(?:openapi|swagger)(?:\/|\.|$)|(?:^|\/)(?:openapi|swagger)\.[^/]+$/.test(normalized)) return 'api_contract';
  if (/(?:^|\/)(?:drizzle\.config\.[^/]+|package\.json|pyproject\.toml|go\.mod|Cargo\.toml|docker-compose\.ya?ml)$/.test(normalized)) return 'configuration';
  return null;
}

async function inspectAuthoredPullRequests(
  owner: string,
  repo: string,
  username: string | undefined,
): Promise<GitHubPullRequestEvidence[]> {
  if (!username) return [];
  const pulls = await githubJson<GithubPullRequest[]>(
    `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=all&sort=updated&direction=desc&per_page=100`,
  );
  const matching = pulls.filter(pull => pull.user?.login?.toLowerCase() === username.toLowerCase()).slice(0, 2);
  return Promise.all(matching.map(async pull => {
    let files: GithubChangedFile[] = [];
    try {
      files = await githubJson<GithubChangedFile[]>(
        `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${pull.number}/files?per_page=10`,
      );
    } catch {
      // A public PR can still be useful when GitHub withholds or truncates its diff.
    }
    return {
      number: pull.number,
      title: mask(pull.title, 240),
      url: pull.html_url,
      state: pull.state,
      updatedAt: pull.updated_at,
      authorLogin: pull.user?.login ?? username,
      bodyExcerpt: mask(pull.body ?? '', 1000),
      changedFiles: files.slice(0, 6).map(file => ({
        path: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        patchExcerpt: mask(file.patch ?? '', 1000),
      })),
    };
  }));
}

export async function inspectGithubRepository(
  input: string,
  profileUsername?: string,
): Promise<GitHubProjectEvidence> {
  const { owner, repo, url } = cleanRepoUrl(input);
  const base = `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const details = await githubJson<{
    full_name: string;
    html_url: string;
    description?: string | null;
    language?: string | null;
    default_branch: string;
    private?: boolean;
  }>(base);
  if (details.private) throw new Error('Only public GitHub repositories can be inspected.');

  let readmeExcerpt = '';
  try {
    const readme = await githubJson<{ content?: string; encoding?: string }>(`${base}/readme`, 300_000);
    readmeExcerpt = decodeGithubContent(readme.content, readme.encoding, 1800);
  } catch {
    // Repository source files and PRs remain useful without a README.
  }

  let tree: GithubFile[] = [];
  try {
    const treeResult = await githubJson<{ tree?: GithubFile[] }>(
      `${base}/git/trees/${encodeURIComponent(details.default_branch)}?recursive=1`,
      1_500_000,
    );
    tree = treeResult.tree ?? [];
  } catch {
    // Branch names and large repositories can make the tree endpoint unavailable.
  }
  const selectedFiles = tree
    .filter(file => file.type === 'blob' && (file.size ?? 0) <= 40_000)
    .map(file => ({ ...file, category: categorizeFile(file.path) }))
    .filter((file): file is GithubFile & { category: NonNullable<ReturnType<typeof categorizeFile>> } => Boolean(file.category))
    .sort((left, right) => {
      const rank = (category: string) => category === 'database_schema' ? 0 : category === 'architecture' ? 1 : category === 'api_contract' ? 2 : 3;
      return rank(left.category) - rank(right.category) || left.path.localeCompare(right.path);
    })
    .slice(0, 5);

  const authoredPullRequests: GitHubPullRequestEvidence[] = await inspectAuthoredPullRequests(owner, repo, profileUsername).catch(() => []);
  const fileContents = await Promise.all(selectedFiles.map(async file => {
      let content = '';
      try {
        const response = await githubJson<{ content?: string; encoding?: string }>(
          `${base}/contents/${encodePath(file.path)}?ref=${encodeURIComponent(details.default_branch)}`,
          250_000,
        );
        content = decodeGithubContent(response.content, response.encoding, 2600);
      } catch {
        // File names can still direct a clarifying question when content is unavailable.
      }
      let accountAttributed: boolean = authoredPullRequests.some(pull =>
        pull.changedFiles.some(change => change.path === file.path));
      let commitMessage: string | undefined;
      if (!accountAttributed && profileUsername) {
        try {
          const commits = await githubJson<Array<{
            commit?: { message?: string };
            author?: { login?: string } | null;
          }>>(`${base}/commits?path=${encodeURIComponent(file.path)}&author=${encodeURIComponent(profileUsername)}&per_page=5`, 250_000);
          const attributedCommit = commits.find(commit => commit.author?.login?.toLowerCase() === profileUsername.toLowerCase());
          accountAttributed = Boolean(attributedCommit);
          if (attributedCommit) commitMessage = mask(attributedCommit.commit?.message ?? '', 240);
        } catch {
          // Do not infer authorship when the account-filtered history is unavailable.
        }
      }
      return {
        path: file.path,
        category: file.category,
        accountAttributed,
        ...(commitMessage && { commitMessage }),
        excerpt: content,
      };
    }));

  const anyAttributed = authoredPullRequests.length > 0 || fileContents.some(file => file.accountAttributed);
  const authorship: GitHubProjectEvidence['authorship'] = !profileUsername
    ? 'unverified'
    : anyAttributed ? 'matched_profile' : 'no_matching_public_changes_found';
  const note = authorship === 'matched_profile'
    ? `GitHub attributes the matching public contribution to @${profileUsername}; confirm the candidate's personal role before treating every changed line as theirs.`
    : authorship === 'unverified'
      ? 'No GitHub profile was supplied, so repository ownership and authorship are unverified. Ask what the candidate personally contributed before probing implementation details.'
      : `No matching account-attributed pull request in the latest public sample or selected-file commit was found for @${profileUsername}. Do not claim authorship; ask the candidate to identify their contribution first.`;

  return {
    url,
    fullName: details.full_name,
    description: details.description ? mask(details.description, 500) : null,
    language: details.language ?? null,
    defaultBranch: details.default_branch,
    readmeExcerpt,
    candidateGithubUsername: profileUsername ?? null,
    authorship,
    authoredPullRequests,
    architectureFiles: fileContents,
    note,
  };
}

function ipv4IsPublic(address: string): boolean {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 0 || b === 168))
    || (a === 192 && b === 88 && c === 99)
    || (a === 198 && (b === 18 || b === 19 || b === 51))
    || (a === 203 && b === 0 && c === 113));
}

function addressIsPublic(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return ipv4IsPublic(address);
  if (family !== 6) return false;
  const normalized = address.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (isIP(mapped) === 4) return ipv4IsPublic(mapped);
    const mappedParts = mapped.split(':');
    if (mappedParts.length === 2 && mappedParts.every(part => /^[a-f0-9]{1,4}$/.test(part))) {
      const first = Number.parseInt(mappedParts[0], 16);
      const second = Number.parseInt(mappedParts[1], 16);
      return ipv4IsPublic(`${first >> 8}.${first & 255}.${second >> 8}.${second & 255}`);
    }
    return false;
  }
  const firstHextet = Number.parseInt(normalized.split(':')[0] || '0', 16);
  if (firstHextet < 0x2000 || firstHextet > 0x3fff) return false;
  const secondHextet = Number.parseInt(normalized.split(':')[1] || '0', 16);
  if (firstHextet === 0x2001 && secondHextet <= 0x01ff) return false;
  return !(normalized.startsWith('2001:db8:')
    || normalized.startsWith('2001:0000:')
    || normalized.startsWith('2002:')
    || normalized.startsWith('3fff:'));
}

async function resolvePublicHost(hostname: string) {
  if (!hostname || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Enter a publicly accessible HTTPS project URL.');
  }
  let timeout: NodeJS.Timeout | undefined;
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await Promise.race([
      dnsLookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Project host lookup timed out.')), 3000); }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  if (!addresses.length || addresses.some(({ address }) => !addressIsPublic(address))) {
    throw new Error('Project URLs must resolve only to public internet addresses.');
  }
  return addresses;
}

interface HtmlResponse {
  status: number;
  location?: string;
  contentType: string;
  body: string;
}

function requestProjectHtml(url: URL, address: { address: string; family: number }): Promise<HtmlResponse> {
  return new Promise((resolve, reject) => {
    const request = httpsRequest(url, {
      method: 'GET',
      headers: { Accept: 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity', 'User-Agent': 'Codewise/1.0' },
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
    }, response => {
      const status = response.statusCode ?? 0;
      const location = response.headers.location;
      const contentType = String(response.headers['content-type'] ?? '');
      if (status >= 300 && status < 400 && location) {
        response.resume();
        resolve({ status, location, contentType, body: '' });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_PROJECT_HTML_BYTES) {
          request.destroy(new Error('The public project page is too large to inspect.'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({ status, location, contentType, body: Buffer.concat(chunks).toString('utf8') }));
      response.on('error', reject);
    });
    request.setTimeout(7000, () => request.destroy(new Error('The public project page timed out.')));
    request.on('error', reject);
    request.end();
  });
}

function decodeHtml(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_match, value: string) => String.fromCodePoint(Number(value)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, value: string) => String.fromCodePoint(Number.parseInt(value, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function htmlAttribute(tag: string, attribute: string): string | null {
  const match = tag.match(new RegExp(`\\b${attribute}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i'));
  return match?.[2] ? decodeHtml(match[2]) : null;
}

function inspectHtml(html: string, pageUrl: string): Pick<PublicProjectEvidence, 'title' | 'description' | 'visibleText' | 'linkedRepositories'> {
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  let description: string | null = null;
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (htmlAttribute(tag, 'name') ?? htmlAttribute(tag, 'property') ?? '').toLowerCase();
    if (key === 'description' || key === 'og:description') {
      description = htmlAttribute(tag, 'content');
      if (description) break;
    }
  }
  const sourceLinks = new Set<string>();
  for (const tag of html.match(/<a\b[^>]*>/gi) ?? []) {
    const href = htmlAttribute(tag, 'href');
    if (!href) continue;
    try {
      const linked = new URL(href, pageUrl);
      const [owner, repo, ...extra] = linked.pathname.split('/').filter(Boolean);
      if (linked.protocol === 'https:' && linked.hostname.toLowerCase() === 'github.com' && owner && repo && !extra.length) {
        sourceLinks.add(`https://github.com/${owner}/${repo.replace(/\.git$/i, '')}`);
      }
    } catch {
      // Ignore malformed links in public page content.
    }
  }
  const visible = html
    .replace(/<(script|style|svg|noscript|template|head)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(?:h[1-6]|p|li|main|section|article|div|br|tr|td)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title: title ? mask(decodeHtml(title.replace(/<[^>]+>/g, ' ')), 240) || null : null,
    description: description ? mask(description, 700) || null : null,
    visibleText: mask(decodeHtml(visible), 3000),
    linkedRepositories: [...sourceLinks].slice(0, 5),
  };
}

export async function inspectPublicProject(input: string): Promise<PublicProjectEvidence> {
  let current: URL;
  try {
    current = new URL(input.trim());
  } catch {
    throw new Error('Enter a valid public HTTPS project URL.');
  }
  if (current.protocol !== 'https:' || current.username || current.password || current.port && current.port !== '443'
    || isIP(current.hostname)) {
    throw new Error('Enter a public HTTPS project URL on the standard HTTPS port.');
  }
  current.search = '';
  current.hash = '';
  let response: HtmlResponse | undefined;
  for (let redirects = 0; redirects <= 3; redirects++) {
    const addresses = await resolvePublicHost(current.hostname);
    response = await requestProjectHtml(current, addresses[0]);
    if (!(response.status >= 300 && response.status < 400 && response.location)) break;
    if (redirects === 3) throw new Error('The public project page redirected too many times.');
    const next = new URL(response.location, current);
    if (next.protocol !== 'https:' || next.username || next.password || next.port && next.port !== '443' || isIP(next.hostname)) {
      throw new Error('Project page redirects must remain on public HTTPS hosts.');
    }
    next.search = '';
    next.hash = '';
    current = next;
  }
  if (!response || response.status < 200 || response.status >= 300) {
    throw new Error('The public project page could not be opened.');
  }
  if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.contentType)) {
    throw new Error('The project URL did not return a public HTML page.');
  }
  const extracted = inspectHtml(response.body, current.toString());
  if (!extracted.title && !extracted.description && !extracted.visibleText) {
    throw new Error('No readable public project details were available at this URL.');
  }
  return { url: current.toString(), ...extracted };
}

export async function inspectInterviewProject(input: {
  userId: string;
  githubUrl?: string;
  githubRepoUrl?: string;
  projectUrl?: string;
}): Promise<{ contextId: string; evidence: InterviewProjectEvidence }> {
  const profilePromise = input.githubUrl
    ? inspectGithubProfile(input.githubUrl).catch(error => ({
      username: '', bio: null, company: null, publicRepos: 0, repos: [], status: 'unavailable' as const,
      warning: error instanceof Error ? error.message : 'GitHub profile is unavailable.',
    }))
    : Promise.resolve(null);
  const portfolioPromise = input.projectUrl
    ? inspectPublicProject(input.projectUrl).catch(error => ({
      url: input.projectUrl!, title: null, description: null, visibleText: '', linkedRepositories: [],
      warning: error instanceof Error ? error.message : 'Public project details are unavailable.',
    }))
    : Promise.resolve(null);
  const [githubProfile, portfolio] = await Promise.all([profilePromise, portfolioPromise]);
  const profileUsername = githubProfile?.status === 'ok' ? githubProfile.username : undefined;
  const discoveredFromProfile = githubProfile?.status === 'ok' && githubProfile.repos[0]
    ? `https://github.com/${githubProfile.username}/${githubProfile.repos[0].name}`
    : undefined;
  const repositoryUrl = input.githubRepoUrl || portfolio?.linkedRepositories[0] || discoveredFromProfile;
  const repository = repositoryUrl
    ? await inspectGithubRepository(repositoryUrl, profileUsername).catch(error => ({
      url: repositoryUrl, fullName: repositoryUrl, description: null, language: null, defaultBranch: '',
      readmeExcerpt: '', candidateGithubUsername: profileUsername ?? null,
      authorship: profileUsername ? 'no_matching_public_changes_found' as const : 'unverified' as const,
      authoredPullRequests: [], architectureFiles: [],
      note: error instanceof Error ? error.message : 'GitHub repository details are unavailable.',
    }))
    : null;
  const evidence = { githubProfile, repository, portfolio };
  const contextId = randomUUID();
  const timer = setTimeout(() => projectContexts.delete(contextId), PROJECT_CONTEXT_TTL_MS);
  timer.unref();
  projectContexts.set(contextId, {
    userId: input.userId,
    githubUrl: input.githubUrl?.trim() ?? '',
    githubRepoUrl: input.githubRepoUrl?.trim() ?? '',
    projectUrl: input.projectUrl?.trim() ?? '',
    evidence,
    expiresAt: Date.now() + PROJECT_CONTEXT_TTL_MS,
    timer,
  });
  return { contextId, evidence };
}

export function getInterviewProjectEvidence(
  contextId: string,
  userId: string,
  urls: { githubUrl?: string; githubRepoUrl?: string; projectUrl?: string },
): InterviewProjectEvidence | undefined {
  const context = projectContexts.get(contextId);
  if (!context) return undefined;
  if (context.expiresAt <= Date.now()) {
    clearTimeout(context.timer);
    projectContexts.delete(contextId);
    return undefined;
  }
  if (context.userId !== userId
    || context.githubUrl !== (urls.githubUrl?.trim() ?? '')
    || context.githubRepoUrl !== (urls.githubRepoUrl?.trim() ?? '')
    || context.projectUrl !== (urls.projectUrl?.trim() ?? '')) return undefined;
  return context.evidence;
}
