// Gedeelde testgegevens (geen tests in dit bestand).
export const KOP = 'a'.repeat(40);

export function codexReactie({ sha = KOP, status = 'completed', any = false, open = false, login = 'chatgpt-codex-connector[bot]', type = 'Bot', security = null } = {}) {
  const staat = {
    code_review: { commit_sha: sha, has_any_findings: any, has_unresolved_findings: open, status },
    security_review: security ?? { commit_sha: null, has_any_findings: null, has_unresolved_findings: null, status: null },
  };
  return {
    id: 1,
    user: { login, type },
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:05:00Z',
    body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify(staat)} -->\nCodex Review Summary`,
  };
}
