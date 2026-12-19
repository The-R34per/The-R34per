import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONFIG = JSON.parse(readFileSync(path.join(HERE, 'config.json'), 'utf8'));
const OUT = path.join(HERE, 'data', 'github.json');

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set, so no GitHub data was fetched.');
  console.log('Cards will use sample data and be labelled "Sample data".');
  process.exit(0);
}

const QUERY = `
query ($login: String!) {
  user(login: $login) {
    login
    name
    followers { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount color } }
      }
    }
    pullRequests(first: 1) { totalCount }
    issues(first: 1) { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, orderBy: { field: STARGAZERS, direction: DESC }) {
      totalCount
      nodes {
        name
        url
        stargazerCount
        primaryLanguage { name color }
        languages(first: 30, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
  }
}`;

const login = CONFIG.username;
const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'profile-cards'
  },
  body: JSON.stringify({ query: QUERY, variables: { login } })
});

const json = await response.json();
if (!response.ok || json.errors || !json.data?.user) {
  console.error('GitHub API request failed:', JSON.stringify(json.errors ?? json, null, 2));
  process.exit(1);
}

const user = json.data.user;
const collection = user.contributionsCollection;
const repos = user.repositories.nodes;

const languageTotals = new Map();
for (const repo of repos) {
  for (const edge of repo.languages.edges) {
    const entry = languageTotals.get(edge.node.name) ?? { name: edge.node.name, color: edge.node.color, size: 0 };
    entry.size += edge.size;
    languageTotals.set(edge.node.name, entry);
  }
}

const days = collection.contributionCalendar.weeks
  .flatMap((week) => week.contributionDays)
  .map((day) => ({ date: day.date, count: day.contributionCount }));

const data = {
  fetchedAt: new Date().toISOString(),
  login: user.login,
  name: user.name,
  stats: {
    commits: collection.totalCommitContributions,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount
  },
  languages: [...languageTotals.values()].sort((a, b) => b.size - a.size),
  calendar: {
    total: collection.contributionCalendar.totalContributions,
    days
  }
};

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(data, null, 2) + '\n');
console.log(`Saved GitHub data for ${login} to profile/data/github.json`);
