# Feature request: structured policy-block errors

## Summary

When a policy blocks a tool in Agent Kit v4, the kit throws a plain string `Error`. `BaseTool` then re-wraps it into `{ raw: { error: string } }`. Apps that need different behavior per block reason (queue for admin, hard fail, retry) end up parsing substrings of the policy name. That is fragile and not documented.

I hit this building a headless grant treasury on testnet: amount-cap blocks should escalate to an admin queue; review-policy blocks should hard-fail. I ended up with `message.includes('Grant Amount Policy')`.

I checked `@hashgraph/hedera-agent-kit` **4.0.0**, the [hooks/policies docs](https://docs.hedera.com/solutions/ai/agent-kit/js/create-hooks-and-policies), and [`packages/core/src/shared/policy.ts`](https://github.com/hashgraph/hedera-agent-kit-js/blob/main/packages/core/src/shared/policy.ts). There is no `PolicyBlockedError`, no `isPolicyBlockedError()`, and no structured policy fields on tool results.

## Current behavior

**Policy throws a generic string** (`policy.ts`):

```typescript
throw new Error(
  `Action ${method} blocked by policy: ${this.name}${this.description ? ` (${this.description})` : ''}`,
);
```

**BaseTool catches and re-wraps** (`tools.ts`):

```typescript
} catch (error) {
  return this.handleError(error, context);
}

async handleError(error: unknown, _context: Context) {
  const message = `Failed to execute ${this.name}` + (error instanceof Error ? `: ${error.message}` : '');
  return { raw: { error: message }, humanMessage: message };
}
```

**What the caller receives** — no `policyName`, `stage`, `toolMethod`, or machine-readable `code`:

```json
{
  "raw": {
    "error": "Failed to execute Disburse Grant: Action disburse_grant blocked by policy: Grant Amount Policy (Blocks payouts above the configured auto-pay USD cap)"
  },
  "humanMessage": "..."
}
```

## What I had to do

I call `disburseTool.execute()` directly (server treasury, not a chat agent):

```typescript
function classifyPayoutError(message: string): PayoutFailureKind {
  if (message.includes('Grant Amount Policy')) return 'amount_cap_blocked';
  if (message.includes('Grant Review Policy')) return 'review_policy_blocked';
  return 'execution_error';
}
```

Then branch: cap block → admin queue; review block → hard error; everything else → execution failure.

## Why substring matching is brittle

| Scenario | Problem |
|----------|---------|
| Rename policy `name` (e.g. `"Grant Amount Policy"` → `"Auto Pay Cap"`) | Classifier misroutes silently |
| Built-in policies (`MaxRecipientsPolicy`, `RejectToolPolicy`) | Must hardcode their display names |
| Error format changes | All parsers break |
| Admin UI / metrics | Logs contain prose instead of stable codes |

Example I have not hit yet but expect: an admin dashboard showing *why* a payout was blocked should not parse `"Failed to execute Disburse Grant: Action disburse_grant blocked by policy: ..."`.

## Proposed API

**1. Export a typed error**

```typescript
export class PolicyBlockedError extends Error {
  readonly code = 'POLICY_BLOCKED' as const;
  constructor(
    public readonly policyName: string,
    public readonly toolMethod: string,
    public readonly stage:
      | 'pre_tool_execution'
      | 'post_params_normalization'
      | 'post_core_action'
      | 'post_secondary_action',
    public readonly description?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(`Action ${toolMethod} blocked by policy: ${policyName}`);
    this.name = 'PolicyBlockedError';
  }
}

export function isPolicyBlockedError(err: unknown): err is PolicyBlockedError { /* ... */ }
```

**2. `AbstractPolicy` throws `PolicyBlockedError` instead of plain `Error`.**

**3. `BaseTool.handleError` preserves structure** — either re-throw `PolicyBlockedError`, or return:

```typescript
{
  raw: {
    error: 'Action disburse_grant blocked by policy: Grant Amount Policy',
    policyBlocked: {
      code: 'POLICY_BLOCKED',
      policyName: 'Grant Amount Policy',
      toolMethod: 'disburse_grant',
      stage: 'post_params_normalization',
      details: { approvedUsd: 750, capUsd: 500 }
    }
  },
  humanMessage: '...'
}
```

**4. App code becomes**

```typescript
const toolResult = await disburseTool.execute(client, context, params);

if (isPolicyBlockedToolResult(toolResult)) {
  const { policyName, details } = toolResult.raw.policyBlocked;

  switch (policyName) {
    case 'Grant Amount Policy':
      return queueForAdminReview({ approvedUsd: details?.approvedUsd });
    case 'Grant Review Policy':
      throw new GrantPayoutError('Review metadata failed policy', 'review_policy_blocked');
    default:
      throw new GrantPayoutError(`Blocked by ${policyName}`, 'execution_error');
  }
}
```

Optional: a stable `policyId` separate from display `name` so renaming does not break callers.

## Docs gap

The [hooks/policies guide](https://docs.hedera.com/solutions/ai/agent-kit/js/create-hooks-and-policies) says policies throw, but not the error shape after `BaseTool.handleError`, or how orchestrator/server apps should branch on blocks (vs chat agents that just surface text to the LLM). A short "Handling policy blocks in application code" section would help.

## Environment

- `@hashgraph/hedera-agent-kit` 4.0.0
- `@hashgraph/hedera-agent-kit-ai-sdk` 1.0.0
- Custom `BaseTool` + custom policies, direct `tool.execute()` in AUTONOMOUS mode

## Suggested acceptance criteria

- [ ] `PolicyBlockedError` and `isPolicyBlockedError()` exported from core
- [ ] `AbstractPolicy` throws `PolicyBlockedError` with `policyName`, `toolMethod`, `stage`
- [ ] `BaseTool.handleError` preserves policy metadata (structured `raw.policyBlocked` or re-throw)
- [ ] Docs + example for non-chat branching (e.g. cap block → human review queue)
