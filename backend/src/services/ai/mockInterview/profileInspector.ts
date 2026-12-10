import { maskSecretsAndPii } from '../gates.js';

export type GitHubProfileSummary = {
  username: string;
  bio: string | null;
  company: string | null;
  publicRepos: number;
  repos: Array<{
    name: string;
    description: string | null;
    language: string | null;
    stars: number;
    topics: string[];
    readmeExcerpt: string;
  }>;
  status: 'ok' | 'unavailable';
  warning?: string;
};

export type LinkedInProfileSummary = {
  status: 'ok' | 'blocked';
  url: string;
  summary: string | null;
  message: string;
};

function githubUsername(input: string): string {
  const value = input.trim();
  let username = '';
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname.toLowerCase().replace(/^www\./, '') !== 'github.com') {
      throw new Error('Enter a valid public GitHub profile URL.');
    }
    username = url.pathname.split('/').filter(Boolean)[0] || '';
  } else {
    username = value.replace(/^@/, '').replace(/[/?#].*$/, '');
  }
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38}[A-Za-z0-9])?$/.test(username)) {
    throw new Error('Enter a valid GitHub username or github.com profile URL.');
  }
  return username;
}

export async function inspectGithubProfile(urlOrUsername: string): Promise<GitHubProfileSummary> {
  const username = githubUsername(urlOrUsername);
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CodeArena',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  try {
    const controller = AbortSignal.timeout(8000);
    const [profileResponse, reposResponse] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers, signal: controller }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=10`, { headers, signal: controller }),
    ]);
    if (!profileResponse.ok || !reposResponse.ok) {
      const warning = profileResponse.status === 403 || reposResponse.status === 403
        ? 'GitHub rate limit reached or access unavailable.'
        : 'GitHub profile could not be retrieved.';
      return { username, bio: null, company: null, publicRepos: 0, repos: [], status: 'unavailable', warning };
    }

    const profile = await profileResponse.json() as { bio?: string | null; company?: string | null; public_repos?: number };
    const repoList = await reposResponse.json() as Array<{
      name: string; fork?: boolean; archived?: boolean; description?: string | null;
      language?: string | null; stargazers_count?: number; topics?: string[]; updated_at?: string;
    }>;
    const topRepos = repoList
      .filter((repo) => !repo.fork && !repo.archived)
      .sort((a, b) => (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0)
        || String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))
      .slice(0, 4);

    const repos = await Promise.all(topRepos.map(async (repo) => {
      let readmeExcerpt = '';
      try {
        const response = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(repo.name)}/readme`,
          { headers, signal: AbortSignal.timeout(5000) },
        );
        if (response.ok) {
          const readme = await response.json() as { content?: string; encoding?: string };
          if (readme.content && readme.encoding === 'base64') {
            readmeExcerpt = Buffer.from(readme.content.replace(/\n/g, ''), 'base64').toString('utf8').slice(0, 1200);
            readmeExcerpt = maskSecretsAndPii(readmeExcerpt).maskedText;
          }
        }
      } catch {
        // README data is optional.
      }
      return {
        name: repo.name,
        description: repo.description ? maskSecretsAndPii(repo.description).maskedText : null,
        language: repo.language ?? null,
        stars: repo.stargazers_count ?? 0,
        topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 12) : [],
        readmeExcerpt,
      };
    }));

    return {
      username,
      bio: profile.bio ? maskSecretsAndPii(profile.bio).maskedText : null,
      company: profile.company ? maskSecretsAndPii(profile.company).maskedText : null,
      publicRepos: profile.public_repos ?? repoList.length,
      repos,
      status: 'ok',
    };
  } catch {
    return { username, bio: null, company: null, publicRepos: 0, repos: [], status: 'unavailable', warning: 'GitHub profile is currently unreachable.' };
  }
}

export async function inspectLinkedinProfile(url: string): Promise<LinkedInProfileSummary> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error('Enter a valid LinkedIn profile URL.');
  }
  if (parsed.protocol !== 'https:' || !/^([a-z0-9-]+\.)?linkedin\.com$/i.test(parsed.hostname)
    || !/^\/in\/[^/]+\/?$/.test(parsed.pathname)) {
    throw new Error('Enter a valid https://linkedin.com/in/<slug> profile URL.');
  }

  try {
    const response = await fetch(parsed.toString(), {
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CodeArena/1.0)', Accept: 'text/html' },
    });
    if (!response.ok || response.status === 999 || response.status === 403) {
      return { status: 'blocked', url: parsed.toString(), summary: null, message: 'LinkedIn blocked automated access. Paste your About/Experience text below or rely on your uploaded resume.' };
    }
    if (response.status >= 300 && response.status < 400) {
      return { status: 'blocked', url: parsed.toString(), summary: null, message: 'LinkedIn blocked automated access. Paste your About/Experience text below or rely on your uploaded resume.' };
    }
    const html = (await response.text()).slice(0, 512 * 1024);
    if (/authwall|captcha|sign in|security verification|http status 999/i.test(html)) {
      return { status: 'blocked', url: parsed.toString(), summary: null, message: 'LinkedIn blocked automated access. Paste your About/Experience text below or rely on your uploaded resume.' };
    }
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, '').trim();
    const description = html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([\s\S]*?)["']/i)?.[1]
      || html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+(?:name|property)=["'](?:description|og:description)["']/i)?.[1];
    const summary = maskSecretsAndPii(`${title || ''}${description ? `\n${description}` : ''}`.trim()).maskedText;
    return {
      status: 'ok',
      url: parsed.toString(),
      summary: summary || null,
      message: summary ? 'Public LinkedIn profile details fetched.' : 'No public LinkedIn profile details were available.',
    };
  } catch {
    return { status: 'blocked', url: parsed.toString(), summary: null, message: 'LinkedIn could not be accessed automatically. Paste your About/Experience text below or rely on your uploaded resume.' };
  }
}
