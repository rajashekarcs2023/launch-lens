/**
 * Tiny assertion/reporting helper for the Phase 1 test scripts.
 * No test framework needed — these scripts print a readable checklist and exit
 * non-zero if any required check fails.
 */

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

export class Checker {
  private passed = 0;
  private failed = 0;

  constructor(private readonly title: string) {
    console.log(`\n${'='.repeat(64)}`);
    console.log(this.title);
    console.log('='.repeat(64));
  }

  private norm(v: unknown): string {
    return typeof v === 'string' ? v : JSON.stringify(v);
  }

  /** Assert deep equality (via JSON) between got and want. */
  equal(label: string, got: unknown, want: unknown): void {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    this.record(ok, label, ok ? this.norm(got) : `got ${this.norm(got)} · want ${this.norm(want)}`);
  }

  /** Assert a boolean condition. */
  ok(label: string, condition: boolean, detail = ''): void {
    this.record(condition, label, detail);
  }

  private record(ok: boolean, label: string, detail: string): void {
    if (ok) {
      this.passed += 1;
      console.log(`  ${GREEN}✓${RESET} ${label}${detail ? ` ${DIM}— ${detail}${RESET}` : ''}`);
    } else {
      this.failed += 1;
      console.log(`  ${RED}✗${RESET} ${label}${detail ? ` ${DIM}— ${detail}${RESET}` : ''}`);
    }
  }

  note(message: string): void {
    console.log(`  ${YELLOW}•${RESET} ${DIM}${message}${RESET}`);
  }

  /** Print summary and exit non-zero if anything failed. */
  finish(): void {
    console.log('-'.repeat(64));
    const color = this.failed === 0 ? GREEN : RED;
    console.log(
      `${color}${this.passed} passed, ${this.failed} failed${RESET}\n`,
    );
    if (this.failed > 0) process.exitCode = 1;
  }
}
