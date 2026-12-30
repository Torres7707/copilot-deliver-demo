import type { Reporter } from '@playwright/test';

export interface CopilotDeliverReporterOptions {
  outputFile?: string;
  screenshotsDir?: string;
}

export declare const CopilotDeliverPlaywrightReporter: new (
  options?: CopilotDeliverReporterOptions,
) => Reporter;
