/**
 * pnpm test:seed-thread
 *
 * Acceptance Test 0 + Test 2: load the seed Slack thread (no Slack credentials)
 * and verify the extracted LaunchSpec against the seed's embedded answer key.
 */

import { loadSeedThread } from '../services/ingest/seedThreadLoader.js';
import { extractRequirements } from '../services/ai/requirementExtractor.js';
import { Checker } from './_check.js';

function main(): void {
  const thread = loadSeedThread();
  const spec = extractRequirements(thread);
  const want = (thread.expected_extraction ?? {}) as Record<string, unknown>;

  const c = new Checker('test:seed-thread — requirement extraction (Test 0 + Test 2)');
  c.note(`Source: ${thread.source} · ${thread.messages.length} messages · NO Slack credentials used`);

  c.equal('project_name', spec.project_name, 'Goodwood Giveaway Agent');
  c.equal('event', spec.event, 'Goodwood Festival of Speed');
  c.equal('target_url', spec.target_url, want.target_url ?? 'https://staging.asi1.ai');
  c.equal(
    'raw_staging_url_mentioned',
    spec.raw_staging_url_mentioned,
    want.raw_staging_url_mentioned ?? 'staging.as1.ai',
  );
  c.ok('staging_url_normalized', spec.staging_url_normalized === true, 'typo normalized');
  c.equal('agent_handle', spec.agent_handle, want.agent_handle ?? '@ai-photo-hunt');
  c.equal(
    'shared_chat_reference_url',
    spec.shared_chat_reference_url,
    want.shared_chat_reference_url,
  );
  c.equal(
    'older_shared_chat_reference_url',
    spec.older_shared_chat_reference_url,
    want.older_shared_chat_reference_url,
  );
  c.equal(
    'google_doc_reference_url',
    spec.google_doc_reference_url,
    want.google_doc_reference_url,
  );
  c.equal('challenge_count', spec.challenge_count, want.challenge_count ?? 3);
  c.equal(
    'superseded_challenge_count',
    spec.superseded_challenge_count,
    want.superseded_challenge_count ?? 5,
  );
  c.equal(
    'selected_challenges',
    spec.selected_challenges,
    want.selected_challenges ?? ['1', '3', '5'],
  );
  c.equal('prize_framing', spec.prize_framing, want.prize_framing ?? 'win your dream holiday');
  c.ok('photo_upload_required', spec.photo_upload_required === true);
  c.ok('photo_verification_required', spec.photo_verification_required === true);
  c.ok('hints_supported', spec.hints_supported === true);
  c.equal('leaderboard_status', spec.leaderboard_status, want.leaderboard ?? 'optional');
  c.equal('completion_instruction', spec.completion_instruction, 'return to the Fetch.ai booth');

  c.ok(
    'superseded: 5 challenges → 3 challenges',
    spec.superseded_requirements.some(
      (s) => s.field === 'challenge_count' && Number(s.from) === 5 && Number(s.to) === 3,
    ),
  );
  c.ok(
    'known issue: staging can be slow',
    spec.known_issues.some((k) => /slow/i.test(k)),
    spec.known_issues.join('; '),
  );
  c.ok(
    'open question: holiday voucher amount',
    spec.open_questions.some((q) => /voucher/i.test(q)),
  );
  c.ok(
    'open question: Mission 1 reference images',
    spec.open_questions.some((q) => /Mission 1/i.test(q)),
  );

  c.ok(
    'does NOT keep 5 as the latest challenge count',
    spec.challenge_count !== 5,
    'latest decision wins',
  );
  c.ok(
    'does NOT treat leaderboard as required',
    spec.leaderboard_status !== 'required',
  );

  c.finish();
}

main();
